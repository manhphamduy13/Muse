<script lang="ts">
  import Icon from './Icon.svelte';
  import { MUSE_TEMPLATES, type MuseTemplate } from '../lib/templates';

  let {
    isOpen = false,
    onSelect,
    onClose,
  } = $props<{
    isOpen: boolean;
    onSelect: (template: MuseTemplate) => void;
    onClose: () => void;
  }>();
</script>

{#if isOpen}
  <div class="modal-backdrop template-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <section class="template-gallery glass-panel animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="flex items-center justify-between pb-3 border-b border-white/10">
        <div class="flex items-center gap-2">
          <span class="preferences-icon">
            <Icon name="layout-grid" size={18} />
          </span>
          <div>
            <h2 class="text-base font-semibold text-white">Start with a template</h2>
            <p class="text-xs text-muted">Choose a pre-built structure for meetings, sprints, or wikis.</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
          <Icon name="x" size={17} />
        </button>
      </header>

      <div class="template-grid grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 my-4">
        {#each MUSE_TEMPLATES as template}
          <button
            class="template-card text-left p-2.5 rounded-xl bg-white/5 border border-white/10 hover:border-accent hover:bg-white/10 transition group"
            onclick={() => onSelect(template)}
          >
            <div
              class="template-cover h-24 rounded-lg bg-cover bg-center mb-2 flex items-center justify-center relative overflow-hidden"
              style="background-image: url({template.coverImage});"
            >
              <div class="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition"></div>
              <span class="text-2xl relative z-10">{template.icon}</span>
            </div>
            <div>
              <strong class="text-xs font-semibold text-white block truncate">{template.name}</strong>
              <p class="text-[11px] text-muted line-clamp-2 mt-0.5">{template.description}</p>
            </div>
          </button>
        {/each}
      </div>
    </section>
  </div>
{/if}
