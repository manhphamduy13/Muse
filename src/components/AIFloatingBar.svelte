<script lang="ts">
  import Icon from './Icon.svelte';
  import { streamAIResponse } from '../lib/aiStream';

  let {
    isOpen = false,
    selectedText = '',
    contextText = '',
    position = { top: 0, left: 0 },
    customApiKey,
    onReplaceSelection,
    onInsertBelow,
    onClose,
  } = $props<{
    isOpen: boolean;
    selectedText: string;
    contextText: string;
    position: { top: number; left: number };
    customApiKey?: string;
    onReplaceSelection: (newText: string) => void;
    onInsertBelow: (newText: string) => void;
    onClose: () => void;
  }>();

  let prompt = $state('');
  let isStreaming = $state(false);
  let generatedText = $state('');
  let error = $state<string | null>(null);
  let currentAction = $state<string>('custom');
  let inputEl = $state<HTMLInputElement | null>(null);
  let cancelStreamFn = $state<(() => void) | null>(null);

  $effect(() => {
    if (isOpen) {
      generatedText = '';
      error = null;
      isStreaming = false;
      prompt = '';
      setTimeout(() => inputEl?.focus(), 100);
    } else {
      cancelStreamFn?.();
      cancelStreamFn = null;
    }
  });

  function executeAction(
    action: any,
    extraParams: { tone?: string; language?: string; customPrompt?: string } = {}
  ) {
    if (isStreaming) {
      cancelStreamFn?.();
    }

    isStreaming = true;
    error = null;
    generatedText = '';
    currentAction = action;

    cancelStreamFn = streamAIResponse({
      action,
      prompt: extraParams.customPrompt || prompt,
      context: selectedText || contextText,
      tone: extraParams.tone,
      language: extraParams.language,
      customApiKey,
      onChunk: (_chunk, accumulated) => {
        generatedText = accumulated;
      },
      onDone: (full) => {
        isStreaming = false;
        generatedText = full;
      },
      onError: (err) => {
        isStreaming = false;
        error = err.message || 'The AI request failed.';
      },
    });
  }

  function handleCustomSubmit(e: Event) {
    e.preventDefault();
    if (!prompt.trim()) return;
    executeAction('custom', { customPrompt: prompt });
  }

  function stopGenerating() {
    cancelStreamFn?.();
    isStreaming = false;
  }
</script>

{#if isOpen}
  <!-- Backdrop click -->
  <div class="fixed inset-0 z-40" role="presentation" onclick={onClose}></div>

  <!-- Floating Bar -->
  <div
    style="top: {Math.max(12, Math.min(position.top, (typeof window !== 'undefined' ? window.innerHeight : 800) - 380))}px; left: {Math.max(12, Math.min(position.left, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 480))}px;"
    class="ai-floating-panel fixed z-50 w-[460px] glass-panel border border-purple-500/40 rounded-2xl shadow-2xl overflow-hidden text-neutral-200 animate-scale-in"
  >
    <!-- Header bar -->
    <div class="flex items-center justify-between px-3.5 py-2.5 bg-gradient-to-r from-purple-900/30 to-blue-900/20 border-b border-white/10 text-xs">
      <div class="flex items-center gap-1.5 font-medium text-purple-300">
        <Icon name="sparkles" size={14} className="text-purple-400" />
        <span>Muse AI Copilot</span>
      </div>
      <div class="flex items-center gap-2">
        {#if selectedText}
          <span class="text-[10px] text-muted truncate max-w-[150px]">
            "{selectedText.slice(0, 25)}..."
          </span>
        {/if}
        <button
          onclick={onClose}
          class="text-muted hover:text-white p-0.5 rounded transition"
          aria-label="Close"
        >
          <Icon name="x" size={14} />
        </button>
      </div>
    </div>

    <!-- Quick Action Chips -->
    {#if !generatedText && !isStreaming}
      <div class="p-2.5 flex flex-wrap gap-1.5 border-b border-white/10 text-xs">
        <button
          type="button"
          onclick={() => executeAction('continue')}
          class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-purple-900/40 hover:text-purple-300 text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-white/10"
        >
          <span>✍️ Continue writing</span>
        </button>

        <button
          type="button"
          onclick={() => executeAction('summarize')}
          class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-blue-900/40 hover:text-blue-300 text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-white/10"
        >
          <span>📝 Summarize</span>
        </button>

        <button
          type="button"
          onclick={() => executeAction('improve')}
          class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-emerald-900/40 hover:text-emerald-300 text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-white/10"
        >
          <span>✨ Improve phrasing</span>
        </button>

        <button
          type="button"
          onclick={() => executeAction('fix_spelling')}
          class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-amber-900/40 hover:text-amber-300 text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-white/10"
        >
          <span>🔍 Fix spelling</span>
        </button>

        <button
          type="button"
          onclick={() => executeAction('change_tone', { tone: 'professional and clear' })}
          class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-neutral-800 text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-white/10"
        >
          <span>👔 Professional tone</span>
        </button>

        <button
          type="button"
          onclick={() => executeAction('brainstorm')}
          class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-yellow-900/40 hover:text-yellow-300 text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-white/10"
        >
          <span>💡 Brainstorm ideas</span>
        </button>

        <button
          type="button"
          onclick={() => executeAction('translate', { language: 'English' })}
          class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-sky-900/40 hover:text-sky-300 text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-white/10"
        >
          <span>🌐 Translate to English</span>
        </button>
      </div>
    {/if}

    <!-- Prompt input field -->
    <form onsubmit={handleCustomSubmit} class="p-2.5 flex items-center gap-2 border-b border-white/10">
      <input
        bind:this={inputEl}
        type="text"
        bind:value={prompt}
        placeholder={selectedText ? 'Ask AI to edit or continue…' : 'Ask Muse AI anything…'}
        class="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500 transition"
      />
      {#if isStreaming}
        <button
          type="button"
          onclick={stopGenerating}
          class="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition text-xs flex items-center gap-1 shadow-sm"
          title="Stop generating"
        >
          <Icon name="x" size={14} />
        </button>
      {:else}
        <button
          type="submit"
          disabled={!prompt.trim()}
          class="p-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white transition text-xs flex items-center gap-1 shadow-sm"
          aria-label="Submit"
        >
          <Icon name="send" size={14} />
        </button>
      {/if}
    </form>

    <!-- Error state -->
    {#if error}
      <div class="p-3 text-xs bg-rose-950/40 text-rose-300 border-b border-rose-900/50 flex items-start gap-2">
        <span>⚠️ {error}</span>
      </div>
    {/if}

    <!-- Streaming result container -->
    {#if generatedText || isStreaming}
      <div class="ai-result p-3.5 max-h-56 overflow-y-auto bg-black/20 text-xs text-neutral-200 leading-relaxed font-sans space-y-2 border-b border-white/10">
        <div class="whitespace-pre-wrap">
          {generatedText}
          {#if isStreaming}
            <span class="inline-block w-1.5 h-3.5 bg-purple-400 ml-1 animate-pulse align-middle"></span>
          {/if}
        </div>
      </div>
    {/if}

    <!-- Action buttons after generation -->
    {#if generatedText && !isStreaming}
      <div class="p-2.5 bg-white/5 border-t border-white/10 flex items-center justify-between text-xs">
        <div class="flex items-center gap-1.5">
          <button
            onclick={() => onReplaceSelection(generatedText)}
            class="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-medium flex items-center gap-1 transition shadow-sm"
          >
            <Icon name="check" size={13} />
            <span>Replace selection</span>
          </button>
          <button
            onclick={() => onInsertBelow(generatedText)}
            class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-neutral-200 text-[11px] font-medium flex items-center gap-1 transition"
          >
            <Icon name="download" size={13} />
            <span>Insert below</span>
          </button>
        </div>

        <div class="flex items-center gap-1">
          <button
            onclick={() => executeAction(currentAction)}
            class="p-1.5 text-muted hover:text-white hover:bg-white/10 rounded-lg transition"
            title="Try again"
          >
            <Icon name="rotate-ccw" size={13} />
          </button>
          <button
            onclick={() => navigator.clipboard.writeText(generatedText)}
            class="p-1.5 text-muted hover:text-white hover:bg-white/10 rounded-lg transition"
            title="Copy result"
          >
            <Icon name="copy" size={13} />
          </button>
          <button
            onclick={onClose}
            class="p-1.5 text-muted hover:text-white hover:bg-white/10 rounded-lg transition"
            title="Cancel"
          >
            <Icon name="x" size={13} />
          </button>
        </div>
      </div>
    {/if}
  </div>
{/if}
