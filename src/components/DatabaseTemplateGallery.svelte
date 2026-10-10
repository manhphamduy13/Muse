<script lang="ts">
  import Icon from './Icon.svelte';
  let { isOpen = false, onSelect, onClose } = $props<{
    isOpen: boolean;
    onSelect: (preset: 'blank' | 'roadmap' | 'tasks') => void;
    onClose: () => void;
  }>();
  const presets = [
    { id: 'blank' as const, icon: 'table', title: 'Blank database', description: 'Start with database properties and no sample rows.' },
    { id: 'tasks' as const, icon: 'check-square', title: 'Task tracker', description: 'A focused table and board for tasks, owners, status, and progress.' },
    { id: 'roadmap' as const, icon: 'kanban', title: 'Product roadmap', description: 'The complete roadmap structure with six responsive views.' },
  ];
</script>

{#if isOpen}
  <div class="modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="database-template-gallery glass-panel animate-scale-in" onclick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Create database" tabindex="-1">
      <header class="modal-header"><div><h3>Create a database</h3><p class="text-xs text-muted">Choose a database structure, separate from document templates.</p></div><button class="mac-icon-btn" onclick={onClose} aria-label="Close"><Icon name="x" size={16} /></button></header>
      <div class="database-template-grid">
        {#each presets as preset (preset.id)}
          <button onclick={() => onSelect(preset.id)}><span><Icon name={preset.icon} size={20} /></span><strong>{preset.title}</strong><small>{preset.description}</small></button>
        {/each}
      </div>
    </div>
  </div>
{/if}
