<script lang="ts">
  import type { Page, NotionSiteConfig } from '../../types';
  import Icon from '../Icon.svelte';
  import MacSelect from '../MacSelect.svelte';

  let {
    page,
    isOpen = false,
    onClose,
    onUpdatePage,
    onNotify,
  } = $props<{
    page: Page;
    isOpen: boolean;
    onClose: () => void;
    onUpdatePage: (updated: Partial<Page>) => void;
    onNotify: (msg: string, type: 'info' | 'success' | 'error') => void;
  }>();

  let isPublished = $state(false);
  let slug = $state('');
  let seoTitle = $state('');
  let seoDesc = $state('');
  let allowSearch = $state(true);
  let siteTheme = $state<'auto' | 'light' | 'dark'>('auto');

  $effect(() => {
    if (page) {
      const cfg: NotionSiteConfig = page.siteConfig || {
        isPublished: false,
        customSlug: page.id.replace(/^muse-/, ''),
        seoTitle: page.title,
        seoDescription: page.content.replace(/<[^>]*>/g, '').slice(0, 150) || 'Published with Notion Sites',
        allowSearch: true,
        theme: 'auto',
      };
      isPublished = cfg.isPublished;
      slug = cfg.customSlug;
      seoTitle = cfg.seoTitle;
      seoDesc = cfg.seoDescription;
      allowSearch = cfg.allowSearch;
      siteTheme = cfg.theme;
    }
  });

  let siteUrl = $derived(`https://muse.site/p/${slug.trim() || page?.id || 'default'}`);

  function handleTogglePublish() {
    const nextPublished = !isPublished;
    isPublished = nextPublished;

    const updatedConfig: NotionSiteConfig = {
      isPublished: nextPublished,
      customSlug: slug.trim() || page.id,
      seoTitle,
      seoDescription: seoDesc,
      allowSearch,
      theme: siteTheme,
      publishedAt: nextPublished ? Date.now() : undefined,
    };

    onUpdatePage({ siteConfig: updatedConfig });
    onNotify(
      nextPublished ? `Published to web! Live at ${siteUrl}` : 'Site unpublished from web',
      nextPublished ? 'success' : 'info'
    );
  }

  function copyUrl() {
    navigator.clipboard.writeText(siteUrl);
    onNotify('Public website URL copied to clipboard!', 'success');
  }
</script>

{#if isOpen && page}
  <div class="modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="mac-modal glass-panel notion-sites-modal animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="modal-header">
        <div class="flex items-center gap-2">
          <span class="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500">
            <Icon name="globe" size={18} />
          </span>
          <div>
            <h3>Notion Sites — 1-Click Web Publishing</h3>
            <p class="text-xs text-muted">Instantly turn "{page.title}" into a responsive, SEO-ready public website</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
          <Icon name="x" size={15} />
        </button>
      </header>

      <div class="modal-body space-y-4">
        <!-- Main Publish Switch -->
        <div class="publish-banner flex items-center justify-between p-3.5 rounded-2xl bg-white/5 border border-white/10">
          <div>
            <div class="flex items-center gap-2">
              <span class="status-dot {isPublished ? 'bg-emerald-500' : 'bg-slate-400'}"></span>
              <strong>{isPublished ? 'Site is Live on Web' : 'Site is Private'}</strong>
            </div>
            <p class="text-xs text-muted mt-0.5">
              {isPublished
                ? 'Anyone with the link can view this document.'
                : 'Only members of this workspace can view this document.'}
            </p>
          </div>

          <button
            class="mac-btn {isPublished ? 'danger' : 'primary'}"
            onclick={handleTogglePublish}
          >
            {isPublished ? 'Unpublish' : 'Publish to Web'}
          </button>
        </div>

        <!-- Web URL & Domain Config -->
        {#if isPublished}
          <div class="url-config-box p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex items-center justify-between">
            <div class="flex items-center gap-2 overflow-hidden text-xs">
              <div class="text-emerald-500 flex-shrink-0">
                <Icon name="globe" size={14} />
              </div>
              <code class="text-emerald-400 font-mono truncate">{siteUrl}</code>
            </div>
            <div class="flex items-center gap-1.5 flex-shrink-0">
              <button class="mac-btn compact" onclick={copyUrl}>
                <Icon name="copy" size={12} /> Copy
              </button>
              <a
                href={siteUrl}
                target="_blank"
                rel="noreferrer"
                class="mac-btn compact flex items-center gap-1"
                onclick={(e) => {
                  e.preventDefault();
                  copyUrl();
                }}
              >
                <Icon name="external-link" size={12} /> View
              </a>
            </div>
          </div>
        {/if}

        <!-- SEO & Site Configuration -->
        <div class="seo-settings space-y-3 p-3.5 rounded-2xl bg-white/5 border border-white/10">
          <h4 class="text-xs font-semibold text-muted uppercase">SEO & Customization</h4>

          <div class="form-row">
            <label for="site-slug">Custom URL Slug</label>
            <div class="flex items-center">
              <span class="text-xs text-muted pr-2 font-mono">muse.site/p/</span>
              <input
                id="site-slug"
                type="text"
                bind:value={slug}
                placeholder="my-custom-notes"
              />
            </div>
          </div>

          <div class="form-row">
            <label for="site-title">SEO Title (Google / Social Cards)</label>
            <input
              id="site-title"
              type="text"
              bind:value={seoTitle}
            />
          </div>

          <div class="form-row">
            <label for="site-desc">SEO Meta Description</label>
            <textarea
              id="site-desc"
              rows={2}
              bind:value={seoDesc}
            ></textarea>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-1">
            <div class="form-row">
              <label>Theme</label>
              <MacSelect value={siteTheme} ariaLabel="Site theme" onChange={(value) => (siteTheme = value as typeof siteTheme)} options={[{ value: 'auto', label: 'System Default' }, { value: 'light', label: 'Light Mode' }, { value: 'dark', label: 'Dark Mode' }]} />
            </div>

            <div class="form-row">
              <span class="text-xs font-medium text-neutral-300">Search Indexing</span>
              <label class="flex items-center gap-2 text-xs text-secondary cursor-pointer mt-2">
                <input
                  type="checkbox"
                  bind:checked={allowSearch}
                />
                <span>Allow search engines to index</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}
