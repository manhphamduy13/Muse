<script lang="ts">
  import type { Page } from '../types';
  import Icon from './Icon.svelte';
  import { streamAIResponse } from '../lib/aiStream';
  import { convertFileToNote } from '../lib/fileToNote';
  import { renderMarkdown } from '../lib/markdown';

  let { page, apiKey = '', onClose, onOpenSettings, onNotify, onCreateNote } = $props<{
    page: Page;
    apiKey?: string;
    onClose: () => void;
    onOpenSettings: () => void;
    onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
    onCreateNote: (title: string, markdown: string) => void;
  }>();

  type Message = { id: string; role: 'user' | 'assistant'; content: string };
  let messages = $state<Message[]>([]);
  let prompt = $state('');
  let isStreaming = $state(false);
  let isImporting = $state(false);
  let fileInput = $state<HTMLInputElement | null>(null);
  let cancelRequest: (() => void) | null = null;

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
    const conversation = messages.slice(-8).map((item) => `${item.role}: ${item.content}`).join('\n');
    cancelRequest = streamAIResponse({
      action: 'custom',
      prompt: `${conversation}\nuser: ${question}`,
      context: `Page title: ${page.title}\n\n${plainText(page.content || '').slice(0, 24000)}`,
      customApiKey: apiKey,
      onChunk: (_chunk, accumulated) => {
        messages = messages.map((item) => item.id === answerId ? { ...item, content: accumulated } : item);
      },
      onDone: () => { isStreaming = false; cancelRequest = null; },
      onError: (error) => {
        messages = messages.map((item) => item.id === answerId ? { ...item, content: `Could not answer: ${error.message}` } : item);
        isStreaming = false;
        cancelRequest = null;
      },
    });
  }

  async function copyAnswer(content: string) {
    await navigator.clipboard.writeText(content);
    onNotify('AI response copied.', 'success');
  }

  async function importFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || isImporting) return;
    isImporting = true;
    try {
      const markdown = await convertFileToNote(file, apiKey);
      onCreateNote(file.name.replace(/\.[^.]+$/, '') || 'Imported note', markdown);
      onNotify(`Created a note from “${file.name}”.`, 'success');
    } catch (error: any) {
      onNotify(error?.message || 'Could not convert this file into a note.', 'error');
    } finally {
      isImporting = false;
    }
  }
</script>

<aside class="ai-workspace-panel glass-panel" aria-label="Muse AI workspace">
  <header class="ai-panel-header">
    <div><Icon name="sparkles" size={16} /><strong>Muse AI</strong></div>
    <div class="ai-panel-actions">
      <button onclick={() => (messages = [])} title="Clear conversation"><Icon name="trash" size={14} /></button>
      <button onclick={onClose} title="Close AI panel"><Icon name="x" size={16} /></button>
    </div>
  </header>

  <div class="ai-panel-context">
    <Icon name="file-text" size={13} /><span>Reading: {page.title || 'Untitled'}</span>
    <input bind:this={fileInput} class="hidden-file-input" type="file" accept=".pdf,.txt,.md,.csv,.json,.html,.doc,.docx,application/pdf,text/*,application/json" onchange={importFile} />
    <button class="ai-file-note" onclick={() => fileInput?.click()} disabled={isImporting} title="Turn a file up to 500 MB into a new AI note">
      <Icon name={isImporting ? 'refresh-cw' : 'file-plus'} size={12} />
      {isImporting ? 'Converting…' : 'File to note'}
    </button>
  </div>

  <div class="ai-panel-messages">
    {#if !apiKey.trim()}
      <div class="ai-panel-empty">
        <Icon name="settings" size={24} />
        <strong>Connect Gemini to start</strong>
        <p>Answers are generated only after you provide your own API key. No demo response is substituted.</p>
        <button class="primary-button" onclick={onOpenSettings}>Open AI settings</button>
      </div>
    {:else if messages.length === 0}
      <div class="ai-panel-empty">
        <Icon name="sparkles" size={24} />
        <strong>Ask about this page</strong>
        <p>Muse uses the open page as context and keeps its response here, separate from your document.</p>
        <div class="ai-suggestion-grid">
          <button onclick={() => ask('Summarize this page in concise bullet points.')}>Summarize this page</button>
          <button onclick={() => ask('Identify the key ideas, decisions, and open questions in this page.')}>Extract key ideas</button>
        </div>
      </div>
    {/if}

    {#each messages as message (message.id)}
      <article class="ai-chat-message {message.role}">
        <span>{message.role === 'user' ? 'You' : 'Muse'}</span>
        <div class="ai-markdown">{@html message.content ? renderMarkdown(message.content) : '<p>Thinking…</p>'}</div>
        {#if message.role === 'assistant' && message.content}
          <button class="ai-copy" onclick={() => copyAnswer(message.content)}><Icon name="copy" size={12} /> Copy</button>
        {/if}
      </article>
    {/each}
  </div>

  <div class="ai-panel-composer">
    <textarea bind:value={prompt} placeholder="Ask anything about this page…" rows="3" onkeydown={(event) => {
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); ask(); }
    }}></textarea>
    {#if isStreaming}
      <button class="ai-send stop" onclick={() => { cancelRequest?.(); isStreaming = false; }} title="Stop"><Icon name="x" size={14} /></button>
    {:else}
      <button class="ai-send" onclick={() => ask()} disabled={!prompt.trim()} title="Send"><Icon name="send" size={15} /></button>
    {/if}
  </div>
</aside>
