<script lang="ts">
  import Icon from './Icon.svelte';

  let { isOpen = false, onClose } = $props<{
    isOpen: boolean;
    onClose: () => void;
  }>();

  const features = [
    { icon: 'file-text', title: 'Flexible editor', text: 'Write rich notes, change text size and colors, insert images, and organize content with reusable blocks.' },
    { icon: 'sparkles', title: 'Muse AI beside your work', text: 'Ask about the current page, follow the live progress, analyze files or images, and turn an answer into a note.' },
    { icon: 'folder', title: 'Portable workspaces', text: 'Save or open a complete workspace as a shareable .muse file and move it between computers.' },
    { icon: 'cloud', title: 'Google Drive sync', text: 'Push a local workspace to Drive, pull it on another device, and share access with another Google account.' },
    { icon: 'database', title: 'Pages and databases', text: 'Build nested pages and manage structured information with table, board, calendar, gallery, list, and feed views.' },
    { icon: 'bot', title: 'Reusable AI agents', text: 'Save analysis profiles, run them against active workspace pages, and receive a concise report with next actions.' },
  ];
</script>

{#if isOpen}
  <div class="architecture-backdrop modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <section class="architecture-panel glass-panel muse-architecture animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="flex items-center justify-between pb-3 border-b border-white/10">
        <div class="flex items-center gap-2">
          <span class="preferences-icon"><Icon name="sparkles" size={18} /></span>
          <div>
            <h2 class="text-base font-semibold">Muse — App Introduction</h2>
            <p class="text-xs text-muted">A focused workspace for notes, structured data, AI, and cross-device sharing.</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
          <Icon name="x" size={17} />
        </button>
      </header>

      <div class="architecture-grid grid grid-cols-1 md:grid-cols-2 gap-3.5 my-4">
        {#each features as feature}
          <article class="introduction-feature p-3 rounded-xl flex items-start gap-3">
            <div class="text-accent mt-0.5"><Icon name={feature.icon} size={19} /></div>
            <div>
              <h3 class="text-xs font-semibold">{feature.title}</h3>
              <p class="text-xs text-muted mt-0.5 leading-relaxed">{feature.text}</p>
            </div>
          </article>
        {/each}
      </div>

      <div class="introduction-tip p-3 rounded-xl text-xs">
        <strong>Tip</strong>
        <span>Hide the folder panel when you want more room, then drag the divider between Editor and Muse AI to choose the layout that fits your task.</span>
      </div>
    </section>
  </div>
{/if}
