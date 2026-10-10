<script lang="ts">
  import type { Page } from '../types';
  import Icon from './Icon.svelte';

  let {
    isOpen = false,
    pages = [],
    onSelectPage,
    onClose,
  } = $props<{
    isOpen: boolean;
    pages: Page[];
    onSelectPage: (id: string) => void;
    onClose: () => void;
  }>();

  let query = $state('');
  let selectedIndex = $state(0);
  let inputEl = $state<HTMLInputElement | null>(null);

  $effect(() => {
    if (isOpen) {
      query = '';
      selectedIndex = 0;
      setTimeout(() => inputEl?.focus(), 50);
    }
  });

  let activePages = $derived(pages.filter((p) => !p.isTrash));
  let filtered = $derived(
    activePages.filter((p) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      const titleMatch = (p.title || '').toLowerCase().includes(q);
      const contentMatch = (p.content || '').toLowerCase().includes(q);
      return titleMatch || contentMatch;
    })
  );

  $effect(() => {
    query;
    selectedIndex = 0;
  });

  function handleKeydown(e: KeyboardEvent) {
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = (selectedIndex + 1) % (filtered.length || 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = (selectedIndex - 1 + (filtered.length || 1)) % (filtered.length || 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        onSelectPage(filtered[selectedIndex].id);
        onClose();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
  <!-- Backdrop -->
  <div
    class="search-modal-backdrop fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/50 backdrop-blur-xs p-4"
    onclick={onClose}
    role="presentation"
  >
    <!-- Modal panel -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="search-modal-panel w-full max-w-xl glass-panel rounded-2xl shadow-2xl overflow-hidden flex flex-col text-[var(--text)] animate-scale-in"
      onclick={(e) => e.stopPropagation()}
    >
      <div class="flex items-center gap-3 px-4 py-3.5 border-b border-white/10">
        <div class="text-muted">
          <Icon name="search" size={16} />
        </div>
        <input
          bind:this={inputEl}
          type="text"
          bind:value={query}
          placeholder="Search pages by title or content… (Esc to close)"
          class="flex-1 bg-transparent text-sm text-[var(--text)] placeholder:text-muted focus:outline-none"
        />
        <button
          onclick={onClose}
          class="text-muted hover:text-[var(--text)]"
          aria-label="Close"
        >
          <Icon name="x" size={16} />
        </button>
      </div>

      <div class="max-h-80 overflow-y-auto p-2">
        {#if filtered.length === 0}
          <div class="py-8 text-center text-xs text-muted">
            No pages match “{query}”
          </div>
        {:else}
          {#each filtered as page, idx (page.id)}
            {@const isSelected = idx === selectedIndex}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
              onclick={() => {
                onSelectPage(page.id);
                onClose();
              }}
              onmouseenter={() => (selectedIndex = idx)}
              class="flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-xs transition {isSelected
                ? 'bg-accent/15 text-accent font-semibold shadow-xs'
                : 'text-[var(--text)] hover:bg-white/5'}"
            >
              <div class="flex items-center gap-2.5 overflow-hidden">
                <span class="text-base shrink-0">{page.icon || '📄'}</span>
                <div class="overflow-hidden">
                  <div class="font-medium text-[var(--text)] truncate">{page.title || 'Untitled'}</div>
                  <div class="text-[10px] text-muted truncate">
                    Updated {new Date(page.updatedAt).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div class="text-muted {isSelected ? 'text-accent translate-x-0.5' : ''} transition">
                <Icon name="arrow-right" size={14} />
              </div>
            </div>
          {/each}
        {/if}
      </div>

      <div class="px-4 py-2 border-t border-white/10 text-[11px] text-muted flex items-center justify-between bg-white/5">
        <span>Use ↑ ↓ to move, Enter to open</span>
        <span>{filtered.length} result{filtered.length === 1 ? '' : 's'}</span>
      </div>
    </div>
  </div>
{/if}
