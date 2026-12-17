<script lang="ts">
  import Icon from './Icon.svelte';

  let {
    isOpen = false,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    isDestructive = true,
    onConfirm,
    onCancel,
  } = $props<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDestructive?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
  }>();
</script>

<svelte:window onkeydown={(event) => { if (isOpen && event.key === 'Escape') onCancel(); }} />

{#if isOpen}
  <div class="confirm-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4" onclick={onCancel} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="confirm-panel w-full max-w-md glass-panel text-neutral-100 rounded-2xl shadow-2xl border border-white/10 p-6 flex flex-col gap-4 animate-scale-in"
      onclick={(e) => e.stopPropagation()}
    >
      <div class="flex items-start gap-3">
        <div class="p-2.5 rounded-xl {isDestructive ? 'bg-red-500/15 text-red-400' : 'bg-blue-500/15 text-blue-400'}">
          <Icon name={isDestructive ? 'trash' : 'shield-check'} size={20} />
        </div>
        <div class="flex-1">
          <h3 class="text-base font-semibold text-white">{title}</h3>
          <p class="text-xs text-muted mt-1 leading-relaxed">{message}</p>
        </div>
        <button
          onclick={onCancel}
          class="text-muted hover:text-white p-1 rounded-md hover:bg-white/10 transition"
          aria-label="Close"
        >
          <Icon name="x" size={16} />
        </button>
      </div>

      <div class="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
        <button
          type="button"
          onclick={onCancel}
          class="mac-btn"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onclick={onConfirm}
          class="mac-btn {isDestructive ? 'danger' : 'primary'}"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
{/if}
