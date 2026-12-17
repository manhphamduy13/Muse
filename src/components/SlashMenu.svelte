<script lang="ts">
  import Icon from './Icon.svelte';
  import { clickOutside } from '../lib/clickOutside';

  export interface SlashActionItem {
    id: string;
    title: string;
    description: string;
    category: 'basic' | 'lists' | 'ai' | 'advanced' | 'media';
    iconName: string;
    keywords: string[];
    execute: () => void;
  }

  let {
    isOpen = false,
    position = { top: 0, left: 0 },
    query = '',
    onSelect,
    onClose,
    onTriggerAI,
    onInsertBlock,
  } = $props<{
    isOpen: boolean;
    position: { top: number; left: number };
    query: string;
    onSelect?: (item: SlashActionItem) => void;
    onClose: () => void;
    onTriggerAI: () => void;
    onInsertBlock: (blockType: string, meta?: any) => void;
  }>();

  let selectedIndex = $state(0);
  let panelElement = $state<HTMLDivElement | null>(null);
  let adjustedPosition = $state({ top: 12, left: 12 });
  let positionReady = $state(false);

  const items: SlashActionItem[] = [
    {
      id: 'ai-prompt',
      title: 'Ask Muse AI',
      description: 'Draft, brainstorm, summarize, or translate',
      category: 'ai',
      iconName: 'sparkles',
      keywords: ['ai', 'copilot', 'generate', 'ask', 'gemini'],
      execute: () => onTriggerAI(),
    },
    {
      id: 'text',
      title: 'Text',
      description: 'Just plain text',
      category: 'basic',
      iconName: 'type',
      keywords: ['text', 'paragraph', 'p'],
      execute: () => onInsertBlock('paragraph'),
    },
    {
      id: 'heading-1',
      title: 'Heading 1',
      description: 'Big section heading',
      category: 'basic',
      iconName: 'heading-1',
      keywords: ['h1', 'heading', 'title'],
      execute: () => onInsertBlock('heading-1'),
    },
    {
      id: 'heading-2',
      title: 'Heading 2',
      description: 'Medium section heading',
      category: 'basic',
      iconName: 'heading-2',
      keywords: ['h2', 'heading'],
      execute: () => onInsertBlock('heading-2'),
    },
    {
      id: 'heading-3',
      title: 'Heading 3',
      description: 'Small section heading',
      category: 'basic',
      iconName: 'heading-3',
      keywords: ['h3', 'heading'],
      execute: () => onInsertBlock('heading-3'),
    },
    {
      id: 'todo',
      title: 'To-do list',
      description: 'Track tasks with interactive checkboxes',
      category: 'lists',
      iconName: 'check-square',
      keywords: ['todo', 'task', 'checkbox'],
      execute: () => onInsertBlock('todo'),
    },
    {
      id: 'bullet-list',
      title: 'Bulleted list',
      description: 'Create a simple bulleted list',
      category: 'lists',
      iconName: 'list',
      keywords: ['bullet', 'ul', 'list'],
      execute: () => onInsertBlock('bullet-list'),
    },
    {
      id: 'numbered-list',
      title: 'Numbered list',
      description: 'Create an ordered sequence',
      category: 'lists',
      iconName: 'list-ordered',
      keywords: ['numbered', 'ol', 'order'],
      execute: () => onInsertBlock('numbered-list'),
    },
    {
      id: 'callout',
      title: 'Callout',
      description: 'Make writing stand out with an icon',
      category: 'advanced',
      iconName: 'message-square',
      keywords: ['callout', 'note', 'box', 'alert'],
      execute: () => onInsertBlock('callout'),
    },
    {
      id: 'toggle-list',
      title: 'Toggle list',
      description: 'Toggles hide and show content',
      category: 'advanced',
      iconName: 'chevron-right',
      keywords: ['toggle', 'accordion', 'collapse', 'details'],
      execute: () => onInsertBlock('toggle'),
    },
    {
      id: 'math-equation',
      title: 'Math equation',
      description: 'Display mathematical formula (KaTeX)',
      category: 'advanced',
      iconName: 'sigma',
      keywords: ['math', 'equation', 'katex', 'latex', 'formula'],
      execute: () => onInsertBlock('math'),
    },
    {
      id: 'inline-math-equation',
      title: 'Inline equation',
      description: 'Insert LaTeX within the current text line',
      category: 'advanced',
      iconName: 'sigma',
      keywords: ['inline', 'math', 'equation', 'katex', 'latex', 'formula'],
      execute: () => onInsertBlock('inline-math'),
    },
    {
      id: 'mermaid-diagram',
      title: 'Mermaid diagram',
      description: 'Flowchart or architecture diagram',
      category: 'advanced',
      iconName: 'git-branch',
      keywords: ['mermaid', 'diagram', 'flowchart', 'architecture', 'graph'],
      execute: () => onInsertBlock('mermaid'),
    },
    {
      id: 'synced-block',
      title: 'Synced block',
      description: 'Sync content across multiple pages',
      category: 'advanced',
      iconName: 'refresh-cw',
      keywords: ['sync', 'synced', 'block', 'shared'],
      execute: () => onInsertBlock('synced-block'),
    },
    {
      id: 'action-button',
      title: 'Action button',
      description: 'Multi-step interactive workflow button',
      category: 'advanced',
      iconName: 'play',
      keywords: ['button', 'action', 'workflow', 'automate'],
      execute: () => onInsertBlock('action-button'),
    },
    {
      id: 'database-inline',
      title: 'Database view',
      description: 'Embed relational database with 6 views',
      category: 'advanced',
      iconName: 'database',
      keywords: ['database', 'table', 'board', 'calendar', 'gallery', 'records'],
      execute: () => onInsertBlock('database'),
    },
    {
      id: 'quote',
      title: 'Quote',
      description: 'Capture a memorable quote',
      category: 'basic',
      iconName: 'quote',
      keywords: ['quote', 'trich dan'],
      execute: () => onInsertBlock('quote'),
    },
    {
      id: 'code',
      title: 'Code block',
      description: 'Capture code snippet with syntax formatting',
      category: 'advanced',
      iconName: 'code',
      keywords: ['code', 'snippet', 'rust', 'ts', 'js'],
      execute: () => onInsertBlock('code'),
    },
    {
      id: 'divider',
      title: 'Divider',
      description: 'Visually divide blocks',
      category: 'basic',
      iconName: 'minus',
      keywords: ['divider', 'hr', 'line'],
      execute: () => onInsertBlock('divider'),
    },
  ];

  let filteredItems = $derived(
    items.filter((item) => {
      if (!query) return true;
      const clean = query.toLowerCase().trim();
      return (
        item.title.toLowerCase().includes(clean) ||
        item.description.toLowerCase().includes(clean) ||
        item.keywords.some((k) => k.includes(clean))
      );
    })
  );

  $effect(() => {
    // Reset selection when query changes
    query;
    selectedIndex = 0;
  });

  function handleKeydown(e: KeyboardEvent) {
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = (selectedIndex + 1) % (filteredItems.length || 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = (selectedIndex - 1 + (filteredItems.length || 1)) % (filteredItems.length || 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = filteredItems[selectedIndex];
      if (item) {
        item.execute();
        onSelect?.(item);
        onClose();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  }

  function handleSelect(item: SlashActionItem) {
    item.execute();
    onSelect?.(item);
    onClose();
  }

  $effect(() => {
    isOpen;
    position.top;
    position.left;
    const panel = panelElement;
    if (!isOpen || !panel || typeof window === 'undefined') {
      positionReady = false;
      return;
    }
    positionReady = false;
    const frame = requestAnimationFrame(() => {
      const rect = panel.getBoundingClientRect();
      const left = Math.max(12, Math.min(position.left, window.innerWidth - rect.width - 12));
      const belowTop = position.top;
      const aboveTop = position.top - rect.height - 12;
      const top = belowTop + rect.height <= window.innerHeight - 12 ? belowTop : Math.max(12, aboveTop);
      adjustedPosition = { top: Math.min(top, window.innerHeight - rect.height - 12), left };
      positionReady = true;
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
  <div
    bind:this={panelElement}
    role="menu"
    tabindex="-1"
    style="top: {adjustedPosition.top}px; left: {adjustedPosition.left}px; visibility: {positionReady ? 'visible' : 'hidden'};"
    class="slash-menu-panel glass-popover fixed z-50 w-80 max-h-96 overflow-y-auto rounded-2xl p-2 select-none border border-white/10 shadow-2xl animate-scale-in"
    onpointerdown={(event) => event.stopPropagation()}
    use:clickOutside={onClose}
  >
    <div class="px-3 py-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">
      {query ? `Matching "/${query}"` : 'Basic blocks & advanced'}
    </div>

    {#if filteredItems.length === 0}
      <div class="px-3 py-4 text-xs text-muted text-center">
        No matching blocks found
      </div>
    {:else}
      {#each filteredItems as item, index}
        {@const isSelected = index === selectedIndex}
        <button
          onclick={() => handleSelect(item)}
          onmouseenter={() => (selectedIndex = index)}
          class="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition {isSelected
            ? 'bg-white/10 text-white font-medium shadow-sm'
            : 'hover:bg-white/5 text-neutral-300'} {item.category === 'ai' ? 'border border-purple-500/30 bg-purple-500/10' : ''}"
        >
          <div class="p-2 rounded-lg bg-white/5 border border-white/10 shrink-0 text-neutral-300">
            <Icon name={item.iconName} size={15} />
          </div>
          <div class="overflow-hidden">
            <div class="text-xs font-medium truncate flex items-center gap-1.5">
              <span>{item.title}</span>
              {#if item.category === 'ai'}
                <span class="text-[9px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-semibold">
                  AI
                </span>
              {/if}
            </div>
            <div class="text-[11px] text-muted truncate">{item.description}</div>
          </div>
        </button>
      {/each}
    {/if}
  </div>
{/if}
