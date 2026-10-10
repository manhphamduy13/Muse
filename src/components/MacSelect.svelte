<script lang="ts">
  import Icon from './Icon.svelte';
  import { clickOutside } from '../lib/clickOutside';
  let { value, options, onChange, ariaLabel = 'Select option' } = $props<{
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
    ariaLabel?: string;
  }>();
  let open = $state(false);
  let active = $state(0);
  let currentLabel = $derived(options.find((option) => option.value === value)?.label || value);
  function choose(next: string) { onChange(next); open = false; }
  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') open = false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); open = true;
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(options[active]?.value ?? value); else open = true;
    }
  }
</script>

<div class="mac-select" use:clickOutside={() => (open = false)}>
  <button class="mac-select-trigger" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} onclick={() => (open = !open)} onkeydown={keydown}>
    <span>{currentLabel}</span><Icon name="chevron-down" size={12} />
  </button>
  {#if open}
    <div class="mac-select-menu" role="listbox">
      {#each options as option, index (option.value)}
        <button role="option" aria-selected={value === option.value} class:active={value === option.value || active === index} onmouseenter={() => (active = index)} onclick={() => choose(option.value)}>
          <span>{option.label}</span>{#if value === option.value}<Icon name="check" size={12} />{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>
