<script lang="ts">
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';

  let { isOpen, latex = '', onSave, onClose } = $props<{
    isOpen: boolean;
    latex: string;
    onSave: (latex: string) => void;
    onClose: () => void;
  }>();
  let textarea = $state<HTMLTextAreaElement | null>(null);
  let preview = $state<HTMLDivElement | null>(null);
  let draft = $state('');
  let error = $state('');
  const examples = [
    String.raw`E = mc^2`,
    String.raw`\frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`,
    String.raw`\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}`,
    String.raw`\sum_{n=1}^{\infty}\frac{1}{n^2}=\frac{\pi^2}{6}`,
  ];

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      },
    };
  }

  $effect(() => {
    if (!isOpen) return;
    draft = latex || examples[0];
    void tick().then(() => textarea?.focus());
  });

  $effect(() => {
    draft;
    const target = preview;
    if (!isOpen || !target) return;
    const source = draft || examples[0];
    let cancelled = false;
    void import('katex').then(({ default: katex }) => {
      if (cancelled || !target.isConnected) return;
      try {
        katex.render(source, target, { displayMode: true, throwOnError: true, strict: false, trust: false });
        error = '';
      } catch (reason) {
        target.replaceChildren();
        error = reason instanceof Error ? reason.message : 'Invalid LaTeX formula';
      }
    });
    return () => { cancelled = true; };
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!draft.trim() || error) return;
    onSave(draft.trim());
  }
</script>

{#if isOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div use:portal class="math-dialog-backdrop" role="presentation" onclick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form class="math-dialog" onsubmit={submit}>
      <header>
        <div class="math-dialog-icon"><Icon name="sigma" size={19} /></div>
        <div><h3>LaTeX equation</h3><p>Write a formula and preview it before inserting.</p></div>
        <button type="button" class="mac-icon-btn" onclick={onClose} aria-label="Close"><Icon name="x" size={15} /></button>
      </header>
      <label class="math-source-label" for="latex-source">LaTeX source</label>
      <textarea id="latex-source" bind:this={textarea} bind:value={draft} rows="4" spellcheck="false" placeholder="e.g. \frac{a}{b}"></textarea>
      <div class="math-example-list">
        {#each examples as example, index}
          <button type="button" onclick={() => (draft = example)}>Example {index + 1}</button>
        {/each}
      </div>
      <div class="math-preview" class:error={Boolean(error)}>
        {#if error}<span>{error}</span>{/if}
        <div bind:this={preview}></div>
      </div>
      <footer>
        <span>Double-click an equation later to edit it.</span>
        <button type="button" class="mac-btn" onclick={onClose}>Cancel</button>
        <button type="submit" class="mac-btn primary" disabled={Boolean(error) || !draft.trim()}>Insert equation</button>
      </footer>
    </form>
  </div>
{/if}
