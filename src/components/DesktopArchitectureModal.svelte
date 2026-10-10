<script lang="ts">
  import Icon from './Icon.svelte';

  let { isOpen = false, onClose } = $props<{
    isOpen: boolean;
    onClose: () => void;
  }>();

  const features = [
    { icon: 'layers', title: 'Svelte 5 + Tiptap Core', text: 'Ultra-lightweight reactive DOM without virtual DOM overhead, achieving sub-millisecond input response.' },
    { icon: 'shield-check', title: 'Tauri 2.0 Rust Core', text: 'Native memory footprint under 40MB RAM and sub-1% idle CPU on Intel Core i5-1135G7.' },
    { icon: 'database', title: 'Embedded SQLite DB', text: 'Sub-millisecond ACID storage engine with WAL journal mode, preserving notes offline permanently.' },
    { icon: 'sun-moon', title: 'macOS HIG on Windows', text: 'Authentic macOS traffic lights, translucent acrylic vibrancy, sheet modals and typography.' },
    { icon: 'sparkles', title: 'Gemini 2.5 Flash + Agents', text: 'Direct streaming local AI, enterprise Q&A citations, autonomous background monitoring agents.' },
    { icon: 'cloud', title: 'Google Drive Sync', text: 'Two-way background synchronization with conflict-free offline change log tracking.' },
  ];
</script>

{#if isOpen}
  <div class="architecture-backdrop modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <section class="architecture-panel glass-panel muse-architecture animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="flex items-center justify-between pb-3 border-b border-white/10">
        <div class="flex items-center gap-2">
          <span class="preferences-icon">
            <Icon name="code" size={18} />
          </span>
          <div>
            <h2 class="text-base font-semibold text-white">Muse Architecture (Tauri 2.0 + Svelte 5)</h2>
            <p class="text-xs text-muted">Native Tauri 2.0 + Rust Core + Svelte 5 with macOS HIG styling.</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
          <Icon name="x" size={17} />
        </button>
      </header>

      <div class="architecture-grid grid grid-cols-1 md:grid-cols-2 gap-3.5 my-4">
        {#each features as f}
          <article class="p-3 rounded-xl bg-white/5 border border-white/10 flex items-start gap-3">
            <div class="text-accent mt-0.5">
              <Icon name={f.icon} size={19} />
            </div>
            <div>
              <h3 class="text-xs font-semibold text-white">{f.title}</h3>
              <p class="text-xs text-muted mt-0.5 leading-relaxed">{f.text}</p>
            </div>
          </article>
        {/each}
      </div>

      <div class="architecture-code p-3 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-muted">
        <strong class="text-white block mb-1">High-Performance Build Commands</strong>
        <code>npm run tauri:dev &nbsp; # Dev with Rust Tauri 2.0 backend<br />npm run tauri:build # Produce production binary with SQLite</code>
      </div>
    </section>
  </div>
{/if}
