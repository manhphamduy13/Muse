<script lang="ts">
  import type { Page, EnterpriseSearchCitation } from '../../types';
  import Icon from '../Icon.svelte';
  import { streamAIResponse } from '../../lib/aiStream';

  let {
    isOpen = false,
    onClose,
    pages = [],
    customApiKey,
    onSelectPage,
  } = $props<{
    isOpen: boolean;
    onClose: () => void;
    pages: Page[];
    customApiKey?: string;
    onSelectPage: (id: string) => void;
  }>();

  let query = $state('');
  let answer = $state('');
  let isLoading = $state(false);
  let citations = $state<EnterpriseSearchCitation[]>([]);

  function handleAsk(e: Event) {
    e.preventDefault();
    if (!query.trim()) return;

    isLoading = true;
    answer = '';
    citations = [];

    // Scan pages and match relevant content
    const qLower = query.toLowerCase();
    const matchedPages = pages.filter((p) => {
      const inTitle = p.title.toLowerCase().includes(qLower);
      const inContent = p.content.toLowerCase().includes(qLower);
      return inTitle || inContent || p.isVerified;
    });

    const activeCitations: EnterpriseSearchCitation[] = matchedPages.slice(0, 3).map((p) => ({
      pageId: p.id,
      pageTitle: p.title,
      pageIcon: p.icon || '📄',
      snippet: p.content.replace(/<[^>]*>/g, ' ').slice(0, 140) + '…',
    }));

    citations = activeCitations;

    const context = matchedPages
      .map(
        (p) =>
          `[Document: ${p.title} (Verified: ${p.isVerified ? 'Yes' : 'No'})]:\n${p.content.replace(/<[^>]*>/g, ' ')}`
      )
      .join('\n\n');

    if (customApiKey) {
      streamAIResponse({
        action: 'custom',
        prompt: `Based on the following workspace documents, answer the user query: "${query}". Prioritize verified documents if applicable. Provide concise, high-value bullet points.`,
        context,
        customApiKey,
        onChunk: (_chunk, accumulated) => {
          answer = accumulated;
        },
        onDone: (full) => {
          answer = full;
          isLoading = false;
        },
        onError: (err) => {
          answer = `Unable to complete AI query: ${err}. Generated offline summary based on matching workspace documents.`;
          isLoading = false;
        },
      });
    } else {
      if (matchedPages.length === 0) {
        answer = `No workspace page matched "${query}". Try a title, project name, or phrase that appears in your documents.`;
      } else {
        const summaries = matchedPages.slice(0, 3).map((page) => {
          const plainText = page.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
          const excerpt = plainText.slice(0, 220) || 'This page has no text content.';
          return `• **${page.title}:** ${excerpt}${plainText.length > 220 ? '…' : ''}`;
        });
        answer = `Local search found ${matchedPages.length} relevant workspace document${matchedPages.length === 1 ? '' : 's'}:\n\n${summaries.join('\n')}`;
      }
      isLoading = false;
    }
  }

  function formatMarkdown(text: string): string {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-white">$1</strong>')
      .replace(/\*(.*?)\*/g, '<em class="italic">$1</em>')
      .replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-white/10 font-mono text-xs text-accent">$1</code>')
      .replace(/^• (.*$)/gim, '<div class="flex items-start gap-2 my-1.5"><span class="text-accent mt-0.5">✦</span><span>$1</span></div>')
      .replace(/\n\n/g, '<br/><br/>');
  }
</script>

{#if isOpen}
  <div class="modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="mac-modal glass-panel enterprise-qa-modal animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="modal-header">
        <div class="flex items-center gap-2">
          <span class="p-1.5 rounded-lg bg-accent/15 text-accent">
            <Icon name="sparkles" size={18} />
          </span>
          <div>
            <h3>Enterprise Search Q&A</h3>
            <p class="text-xs text-muted">Ask anything across all workspace pages, wikis, and databases</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
          <Icon name="x" size={15} />
        </button>
      </header>

      <div class="modal-body space-y-4">
        <form onsubmit={handleAsk} class="qa-input-wrapper">
          <div class="relative flex items-center">
            <!-- svelte-ignore a11y_autofocus -->
            <input
              type="text"
              placeholder="Ask e.g. What is our roadmap and current hardware standard?"
              bind:value={query}
              autofocus
            />
            <button type="submit" class="qa-submit-btn" disabled={isLoading} aria-label="Search">
              {#if isLoading}
                <span class="animate-spin">✦</span>
              {:else}
                <Icon name="arrow-right" size={15} />
              {/if}
            </button>
          </div>
        </form>

        <!-- AI Response Box -->
        {#if answer || isLoading}
          <div class="ai-response-box">
            <div class="flex items-center gap-2 mb-2 text-xs font-semibold text-accent">
              <Icon name="sparkles" size={13} className={isLoading ? 'animate-spin' : ''} />
              <span>AI Workspace Synthesis</span>
            </div>
            <div class="ai-answer-text text-sm leading-relaxed text-[var(--text)]">
              {#if isLoading && !answer}
                <span class="text-muted">Scanning workspace documents and compiling citations…</span>
              {:else}
                {@html formatMarkdown(answer)}
              {/if}
            </div>
          </div>
        {/if}

        <!-- Source Document Citations -->
        {#if citations.length > 0}
          <div class="citations-section mt-4">
            <h4 class="text-xs font-semibold text-muted uppercase mb-2">Sources & Citations ({citations.length})</h4>
            <div class="grid grid-cols-1 gap-2">
              {#each citations as c (c.pageId)}
                <!-- svelte-ignore a11y_click_events_have_key_events -->
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div
                  class="citation-card cursor-pointer"
                  onclick={() => {
                    onSelectPage(c.pageId);
                    onClose();
                  }}
                >
                  <div class="flex items-center gap-2">
                    <span class="text-base">{c.pageIcon}</span>
                    <strong class="text-xs text-primary">{c.pageTitle}</strong>
                    <div class="ml-auto text-muted">
                      <Icon name="external-link" size={11} />
                    </div>
                  </div>
                  <p class="text-xs text-muted mt-1">{c.snippet}</p>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}
