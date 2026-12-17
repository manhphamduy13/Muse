<script lang="ts">
  import Icon from './Icon.svelte';
  import IconPicker from './IconPicker.svelte';
  import type { Teamspace } from '../types';

  let { isOpen = false, teamspace = null, onSave, onCancel } = $props<{
    isOpen: boolean;
    teamspace?: Teamspace | null;
    onSave: (name: string, icon: string) => void;
    onCancel: () => void;
  }>();

  let name = $state('');
  let icon = $state('🏢');
  let error = $state('');
  let initializedKey = $state('closed');

  $effect(() => {
    const nextKey = isOpen ? (teamspace?.id || 'create') : 'closed';
    if (initializedKey === nextKey) return;
    initializedKey = nextKey;
    name = teamspace?.name || '';
    icon = teamspace?.icon || '🏢';
    error = '';
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      error = 'Enter a teamspace name.';
      return;
    }
    onSave(cleanName, icon || '🏢');
  }
</script>

<svelte:window onkeydown={(event) => { if (isOpen && event.key === 'Escape') onCancel(); }} />

{#if isOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="confirm-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4" onclick={(event) => { if (event.target === event.currentTarget) onCancel(); }} role="presentation">
    <form class="confirm-panel teamspace-dialog icon-editor-dialog w-full glass-panel rounded-2xl shadow-2xl border border-white/10 p-6" onsubmit={submit}>
      <header class="teamspace-dialog-header">
        <span class="teamspace-dialog-icon teamspace-icon-preview">{icon}</span>
        <div>
          <h3>{teamspace ? 'Edit teamspace' : 'Create teamspace'}</h3>
          <p>Choose a name and icon that fit your team's work.</p>
        </div>
        <button type="button" class="mac-icon-btn subtle" onclick={onCancel} aria-label="Close"><Icon name="x" size={15} /></button>
      </header>
      <label class="teamspace-name-editor">
        <span>Teamspace name</span>
        <input bind:value={name} maxlength="60" placeholder="e.g. Finance" />
      </label>
      <div class="teamspace-icon-label"><span>Icon</span><small>{icon}</small></div>
      <IconPicker value={icon} onSelect={(selected) => (icon = selected)} />
      {#if error}<p class="calendar-form-error" role="alert">{error}</p>{/if}
      <footer>
        <button type="button" class="mac-btn" onclick={onCancel}>Cancel</button>
        <button type="submit" class="mac-btn primary">{teamspace ? 'Save changes' : 'Create teamspace'}</button>
      </footer>
    </form>
  </div>
{/if}
