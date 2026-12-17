<script lang="ts">
  import Icon from './Icon.svelte';
  import { ALL_ICONS, ICON_CATEGORIES } from '../lib/iconCatalog';

  let { value = '', onSelect } = $props<{ value?: string; onSelect: (icon: string) => void }>();
  let query = $state('');
  let categoryId = $state('popular');

  let visibleIcons = $derived.by(() => {
    const normalized = query.trim().toLocaleLowerCase('vi');
    if (!normalized) return ICON_CATEGORIES.find((category) => category.id === categoryId)?.icons || ALL_ICONS;
    const matchingCategories = ICON_CATEGORIES.filter((category) =>
      `${category.label} ${category.keywords}`.toLocaleLowerCase('vi').includes(normalized)
    );
    return matchingCategories.length ? [...new Set(matchingCategories.flatMap((category) => category.icons))] : ALL_ICONS;
  });
</script>

<div class="muse-icon-picker">
  <label class="icon-picker-search">
    <Icon name="search" size={14} />
    <input bind:value={query} placeholder="Search topics or industries…" aria-label="Search icons" />
  </label>
  <div class="icon-category-tabs" role="tablist" aria-label="Chủ đề icon">
    {#each ICON_CATEGORIES as category (category.id)}
      <button type="button" class:active={!query && categoryId === category.id} onclick={() => { categoryId = category.id; query = ''; }} role="tab">
        {category.label}
      </button>
    {/each}
  </div>
  <div class="icon-picker-grid" aria-label="Danh sách icon">
    {#each visibleIcons as icon (icon)}
      <button type="button" class:selected={value === icon} onclick={() => onSelect(icon)} title="Select {icon}" aria-label="Select icon {icon}">{icon}</button>
    {/each}
  </div>
</div>
