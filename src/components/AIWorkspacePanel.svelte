<script lang="ts">
  import type { Page } from '../types';
  import Icon from './Icon.svelte';
  import { streamAIResponse } from '../lib/aiStream';
  import { convertFileToNote } from '../lib/fileToNote';
  import { renderMarkdown } from '../lib/markdown';
  import { onDestroy } from 'svelte';

  let { page, apiKey = '', onClose, onOpenSettings, onNotify, onCreateNote } = $props<{
    page: Page;
    apiKey?: string;
    onClose: () => void;
    onOpenSettings: () => void;
    onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
    onCreateNote: (title: string, markdown: string) => void;
  }>();

  type Message = { id: string; role: 'user' | 'assistant'; content: string; noteTitle?: string };
  let messages = $state<Message[]>([]);
  let prompt = $state('');
  let isStreaming = $state(false);
  let isImporting = $state(false);
  let isDraggingFile = $state(false);
  let fileInput = $state<HTMLInputElement | null>(null);
  let cancelRequest: (() => void) | null = null;
  let thinkingSeconds = $state(0);
  let thinkingStep = $state(0);
  let thinkingMode = $state<'answer' | 'file'>('answer');
  let thinkingTimer: ReturnType<typeof setInterval> | null = null;
  const ANSWER_STEPS = ['Reading the current page', 'Understanding your request', 'Organizing the answer', 'Writing the response'];
  const FILE_STEPS = ['Uploading the attachment', 'Reading its contents', 'Finding key information', 'Preparing a reusable note'];
  let thinkingSteps = $derived(thinkingMode === 'file' ? FILE_STEPS : ANSWER_STEPS);

  function beginThinking(mode: 'answer' | 'file') {
    if (thinkingTimer) clearInterval(thinkingTimer);
    thinkingMode = mode;
    thinkingSeconds = 0;
    thinkingStep = 0;
    thinkingTimer = setInterval(() => {
      thinkingSeconds += 1;
      thinkingStep = Math.min(3, Math.floor(thinkingSeconds / 2));
    }, 1000);
  }

  function finishThinking() {
    if (thinkingTimer) clearInterval(thinkingTimer);
    thinkingTimer = null;
    thinkingStep = 0;
  }

  onDestroy(finishThinking);

  function plainText(html = '') {
    const node = document.createElement('div');
    node.innerHTML = html;
    return (node.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }

  function ask(text = prompt) {
    const question = text.trim();
    if (!question || isStreaming) return;
    if (!apiKey.trim()) {
      onNotify('Add your Gemini API key in Settings → Muse AI first.', 'error');
      return;
    }
    const userMessage: Message = { id: crypto.randomUUID(), role: 'user', content: question };
    const answerId = crypto.randomUUID();
    messages = [...messages, userMessage, { id: answerId, role: 'assistant', content: '' }];
    prompt = '';
    isStreaming = true;
    beginThinking('answer');
    const conversation = messages.slice(-8).map((item) => `${item.role}: ${item.content}`).join('\n');
    cancelRequest = streamAIResponse({
      action: 'custom',
      prompt: `${conversation}\nuser: ${question}`,
      context: `Page title: ${page.title}\n\n${plainText(page.content || '').slice(0, 24000)}`,
      customApiKey: apiKey,
      onChunk: (_chunk, accumulated) => {
        thinkingStep = 3;
        messages = messages.map((item) => item.id === answerId ? { ...item, content: accumulated } : item);
      },
      onDone: () => { isStreaming = false; cancelRequest = null; finishThinking(); },
      onError: (error) => {
        messages = messages.map((item) => item.id === answerId ? { ...item, content: `Could not answer: ${error.message}` } : item);
        isStreaming = false;
        cancelRequest = null;
        finishThinking();
      },
    });
  }

  async function copyAnswer(content: string) {
    await navigator.clipboard.writeText(content);
    onNotify('AI response copied.', 'success');
  }

  function createNoteFromAnswer(message: Message) {
    const title = message.noteTitle || `Muse AI - ${page.title || 'New note'}`;
    onCreateNote(title, message.content);
    onNotify(`Created note “${title}”.`, 'success');
  }

  async function processFile(file: File) {
    if (isImporting) return;
    if (!apiKey.trim()) {
      onNotify('Add your Gemini API key in Settings → Muse AI first.', 'error');
      return;
    }
    isImporting = true;
    beginThinking('file');
    const answerId = crypto.randomUUID();
    const kind = file.type.startsWith('image/') ? 'image' : 'file';
    messages = [
      ...messages,
      { id: crypto.randomUUID(), role: 'user', content: `Analyze ${kind}: ${file.name}` },
      { id: answerId, role: 'assistant', content: '' },
    ];
    try {
      const markdown = await convertFileToNote(file, apiKey);
      messages = messages.map((item) => item.id === answerId
        ? { ...item, content: markdown, noteTitle: file.name.replace(/\.[^.]+$/, '') || 'AI file note' }
        : item);
      onNotify(`Muse finished reading “${file.name}”. Review it before creating a note.`, 'success');
    } catch (error: any) {
      messages = messages.map((item) => item.id === answerId
        ? { ...item, content: `Could not analyze this file: ${error?.message || 'Unknown error'}` }
        : item);
      onNotify(error?.message || 'Could not analyze this file.', 'error');
    } finally {
      isImporting = false;
      finishThinking();
    }
  }

  async function importFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) await processFile(file);
  }

  function handleFileDrop(event: DragEvent) {
    event.preventDefault();
    isDraggingFile = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) void processFile(file);
  }
</script>

<aside class="ai-workspace-panel ai-workspace-tab glass-panel" aria-label="Muse AI workspace">
  <header class="ai-panel-header">
    <div><span class="ai-header-mark"><Icon name="sparkles" size={14} /></span><div><strong>Muse AI</strong><small>Knowledge studio</small></div></div>
    <div class="ai-panel-actions">
      <button onclick={() => (messages = [])} title="Clear conversation"><Icon name="trash" size={14} /></button>
      <button onclick={onClose} title="Close AI panel"><Icon name="x" size={16} /></button>
    </div>
  </header>

  <div class="ai-panel-context">
    <Icon name="file-text" size={13} /><span>Reading: {page.title || 'Untitled'}</span>
    <input bind:this={fileInput} class="hidden-file-input" type="file" accept="image/*,.pdf,.txt,.md,.csv,.json,.html,.doc,.docx,application/pdf,text/*,application/json" onchange={importFile} />
    <button class="ai-file-note" onclick={() => fileInput?.click()} disabled={isImporting} title="Upload a file or image for Muse to analyze">
      <Icon name={isImporting ? 'refresh-cw' : 'file-plus'} size={12} />
      {isImporting ? 'Reading…' : 'File / image'}
    </button>
  </div>

  <div class="ai-panel-messages" data-muse-scroll-region="ai-chat">
    {#if !apiKey.trim()}
      <div class="ai-panel-empty">
        <div class="ai-orb"><Icon name="sparkles" size={25} /></div>
        <strong>Connect Gemini to start</strong>
        <p>Answers are generated only after you provide your own API key. No demo response is substituted.</p>
        <button class="primary-button" onclick={onOpenSettings}>Open AI settings</button>
      </div>
    {:else if messages.length === 0}
      <div class="ai-panel-empty">
        <div class="ai-orb"><Icon name="sparkles" size={25} /></div>
        <span class="ai-eyebrow">MUSE INTELLIGENCE</span>
        <strong>Turn ideas and files into knowledge</strong>
        <p>Ask about this page, or upload a document or image. Review the answer and save it as a note when it is ready.</p>
        <button
          class="ai-upload-zone {isDraggingFile ? 'dragging' : ''}"
          type="button"
          onclick={() => fileInput?.click()}
          ondragover={(event) => { event.preventDefault(); isDraggingFile = true; }}
          ondragleave={() => (isDraggingFile = false)}
          ondrop={handleFileDrop}
        >
          <span><Icon name="paperclip" size={15} /></span>
          <div><strong>Drop a file or image</strong><small>PDF, Word, text and images · up to 500 MB</small></div>
        </button>
        <div class="ai-suggestion-grid">
          <button onclick={() => ask('Summarize this page in concise bullet points.')}><Icon name="file-text" size={14} /><span>Summarize page</span></button>
          <button onclick={() => ask('Identify the key ideas, decisions, and open questions in this page.')}><Icon name="sparkles" size={14} /><span>Extract key ideas</span></button>
        </div>
      </div>
    {/if}

    {#if isStreaming || isImporting}
      <section class="ai-thinking-card" aria-live="polite">
        <header><span class="ai-thinking-pulse"></span><strong>Muse activity</strong><time>{thinkingSeconds}s</time></header>
        <div class="ai-thinking-steps">
          {#each thinkingSteps as step, index}
            <div class:done={index < thinkingStep} class:active={index === thinkingStep}>
              <span>{index < thinkingStep ? '✓' : index + 1}</span><p>{step}</p>
            </div>
          {/each}
        </div>
        <small>Progress is shown while Muse processes your request. Text appears as soon as streaming begins.</small>
      </section>
    {/if}

    {#each messages as message (message.id)}
      <article class="ai-chat-message {message.role}">
        <span>{message.role === 'user' ? 'You' : 'Muse'}</span>
        <div class="ai-markdown">{@html message.content ? renderMarkdown(message.content) : '<p></p>'}</div>
        {#if message.role === 'assistant' && message.content}
          <div class="ai-message-actions">
            <button class="ai-copy" onclick={() => copyAnswer(message.content)}><Icon name="copy" size={12} /> Copy</button>
            <button class="ai-create-note" onclick={() => createNoteFromAnswer(message)}><Icon name="file-plus" size={12} /> Create note</button>
          </div>
        {/if}
      </article>
    {/each}
  </div>

  <div class="ai-panel-composer">
    <button class="ai-attach" onclick={() => fileInput?.click()} disabled={isImporting} title="Attach file or image"><Icon name="paperclip" size={15} /></button>
    <textarea bind:value={prompt} placeholder="Ask anything about this page…" rows="3" onkeydown={(event) => {
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); ask(); }
    }}></textarea>
    {#if isStreaming}
      <button class="ai-send stop" onclick={() => { cancelRequest?.(); isStreaming = false; finishThinking(); }} title="Stop"><Icon name="x" size={14} /></button>
    {:else}
      <button class="ai-send" onclick={() => ask()} disabled={!prompt.trim()} title="Send"><Icon name="send" size={15} /></button>
    {/if}
  </div>
</aside>
