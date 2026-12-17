<script lang="ts">
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    isOpen = false,
    searchableText = '',
    onReplace,
    onClose,
  } = $props<{
    isOpen: boolean;
    searchableText: string;
    onReplace: (query: string, replacement: string, replaceAll: boolean) => number;
    onClose: () => void;
  }>();

  let query = $state('');
  let replacement = $state('');
  let input = $state<HTMLInputElement | null>(null);
  let status = $state('');
  let currentMatch = $state(-1);
  let searchedQuery = $state('');
  let matchCount = $derived(query ? searchableText.toLocaleLowerCase().split(query.toLocaleLowerCase()).length - 1 : 0);

  $effect(() => {
    if (!isOpen) return;
    document.documentElement.classList.add('find-replace-active');
    window.getSelection()?.removeAllRanges();
    void tick().then(() => input?.focus({ preventScroll: true }));
    return () => document.documentElement.classList.remove('find-replace-active');
  });

  function resetSearch() {
    currentMatch = -1;
    searchedQuery = '';
    status = '';
  }

  function moveSelectionToBoundary(backwards: boolean) {
    const root = document.querySelector('.editor-canvas .ProseMirror') || document.querySelector('.editor-canvas');
    if (!root) return;
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(root);
    range.collapse(!backwards);
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  function scrollMatchIntoView() {
    requestAnimationFrame(() => {
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      const node = range.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement
        : range.startContainer as Element;
      node?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    });
  }

  function find(backwards = false) {
    const cleanQuery = query;
    if (!cleanQuery.trim()) {
      resetSearch();
      return;
    }
    if (matchCount === 0) {
      currentMatch = -1;
      searchedQuery = cleanQuery;
      status = 'No results found';
      return;
    }
    const isFirstSearch = searchedQuery !== cleanQuery || currentMatch < 0;
    if (isFirstSearch) moveSelectionToBoundary(backwards);
    let found = window.find(cleanQuery, false, backwards, true, false, false, false);
    const root = document.querySelector('.editor-canvas .ProseMirror') || document.querySelector('.editor-canvas');
    const selection = window.getSelection();
    if (found && root && selection?.anchorNode && !root.contains(selection.anchorNode)) {
      moveSelectionToBoundary(backwards);
      found = window.find(cleanQuery, false, backwards, true, false, false, false);
    }
    if (!found) {
      currentMatch = -1;
      status = 'No results found';
      return;
    }
    if (isFirstSearch) currentMatch = backwards ? matchCount - 1 : 0;
    else currentMatch = backwards
      ? (currentMatch - 1 + matchCount) % matchCount
      : (currentMatch + 1) % matchCount;
    searchedQuery = cleanQuery;
    status = `${currentMatch + 1} / ${matchCount}`;
    scrollMatchIntoView();
  }

  function replace(all: boolean) {
    if (!query) return;
    const changed = onReplace(query, replacement, all);
    status = changed ? `Replaced ${changed}` : 'No results found';
    currentMatch = -1;
    searchedQuery = '';
    if (changed) void tick().then(() => find(false));
  }

  function keydown(event: KeyboardEvent) {
    if (!isOpen) return;
    if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    else if (event.key === 'Enter') { event.preventDefault(); find(event.shiftKey); }
  }
</script>

<svelte:window onkeydowncapture={keydown} />

{#if isOpen}
  <div class="find-replace-bar" role="search" aria-label="Find and replace in current page">
    <div class="find-replace-fields">
      <label><span>Find</span><input bind:this={input} bind:value={query} oninput={resetSearch} placeholder="Text in this page" /></label>
      <label><span>Replace</span><input bind:value={replacement} placeholder="Replace with" /></label>
    </div>
    <span class="find-replace-status" aria-live="polite">{status}</span>
    <button onclick={() => find(true)} title="Previous match (Shift+Enter)"><Icon name="chevron-up" size={14} /></button>
    <button onclick={() => find(false)} title="Next match (Enter)"><Icon name="chevron-down" size={14} /></button>
    <button class="find-action" onclick={() => replace(false)}>Replace</button>
    <button class="find-action" onclick={() => replace(true)}>All</button>
    <button onclick={onClose} title="Close (Esc)" aria-label="Close find and replace"><Icon name="x" size={14} /></button>
  </div>
{/if}
