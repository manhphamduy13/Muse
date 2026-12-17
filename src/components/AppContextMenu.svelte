<script lang="ts">
  import Icon from './Icon.svelte';

  let { onNewPage, onSave, onFind, onOpenSettings } = $props<{
    onNewPage: () => void;
    onSave: () => void;
    onFind: () => void;
    onOpenSettings: () => void;
  }>();

  let open = $state(false);
  let x = $state(0);
  let y = $state(0);
  let editable = $state(false);
  let target = $state<HTMLElement | null>(null);

  function show(event: MouseEvent) {
    const element = event.target as HTMLElement | null;
    if (element?.closest('[role="menu"], .find-replace-bar')) return;
    event.preventDefault();
    target = element?.closest<HTMLElement>('input, textarea, [contenteditable="true"]') || element;
    editable = Boolean(target?.matches('input, textarea, [contenteditable="true"]'));
    x = Math.min(event.clientX, window.innerWidth - 210);
    y = Math.min(event.clientY, window.innerHeight - (editable ? 245 : 190));
    open = true;
  }

  function run(action: () => void) { open = false; action(); }
  function edit(command: 'cut' | 'copy' | 'selectAll') {
    target?.focus();
    document.execCommand(command);
    open = false;
  }
  async function paste() {
    target?.focus();
    try {
      const text = await navigator.clipboard.readText();
      document.execCommand('insertText', false, text);
    } catch {
      document.execCommand('paste');
    }
    open = false;
  }
</script>

<svelte:window oncontextmenu={show} onpointerdown={() => (open = false)} onblur={() => (open = false)} />

{#if open}
  <div class="app-context-menu mac-dropdown-menu" role="menu" tabindex="-1" style:left={`${x}px`} style:top={`${y}px`} onpointerdown={(event) => event.stopPropagation()}>
    {#if editable}
      <button class="dropdown-item" onclick={() => edit('cut')}><span>Cut</span><kbd>Ctrl X</kbd></button>
      <button class="dropdown-item" onclick={() => edit('copy')}><span>Copy</span><kbd>Ctrl C</kbd></button>
      <button class="dropdown-item" onclick={paste}><span>Paste</span><kbd>Ctrl V</kbd></button>
      <button class="dropdown-item" onclick={() => edit('selectAll')}><span>Select all</span><kbd>Ctrl A</kbd></button>
      <div class="dropdown-divider"></div>
    {/if}
    <button class="dropdown-item" onclick={() => run(onNewPage)}><Icon name="file-plus" size={13} /><span>New page</span></button>
    <button class="dropdown-item" onclick={() => run(onSave)}><Icon name="save" size={13} /><span>Save workspace</span><kbd>Ctrl S</kbd></button>
    <button class="dropdown-item" onclick={() => run(onFind)}><Icon name="search" size={13} /><span>Find &amp; replace</span><kbd>Ctrl F</kbd></button>
    <button class="dropdown-item" onclick={() => run(onOpenSettings)}><Icon name="settings" size={13} /><span>Settings</span></button>
  </div>
{/if}
