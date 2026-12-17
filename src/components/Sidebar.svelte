<script lang="ts">
  import Icon from './Icon.svelte';
  import ConfirmationDialog from './ConfirmationDialog.svelte';
  import TeamspaceDialog from './TeamspaceDialog.svelte';
  import { clickOutside } from '../lib/clickOutside';
  import type { Page, DriveSyncState, UserProfile, Teamspace } from '../types';

  let {
    pages = [],
    currentPageId = '',
    syncState = 'idle',
    user = null,
    teamspaces = [],
    activeTeamspaceId = null,
    onSelectPage,
    onCreatePage,
    onDuplicatePage,
    onDeletePage,
    onRestorePage,
    onPermanentDeletePage,
    onReorderPages,
    onMovePageToTeamspace,
    onCreateTeamspace,
    onUpdateTeamspace,
    onDeleteTeamspace,
    onSelectTeamspace,
    onOpenSearch,
    onOpenSettings,
    onOpenProfile,
    onOpenAI,
    onOpenCalendar,
    onOpenMeetingNotes,
    onManualSync,
    isCollapsed = false,
    onToggleCollapse,
  } = $props<{
    pages: Page[];
    currentPageId: string;
    syncState: DriveSyncState;
    user: UserProfile | null;
    teamspaces: Teamspace[];
    activeTeamspaceId: string | null;
    onSelectPage: (id: string) => void;
    onCreatePage: (parentId?: string | null, type?: 'document' | 'database', teamspaceId?: string | null) => void;
    onDuplicatePage: (id: string) => void;
    onDeletePage: (id: string) => void;
    onRestorePage: (id: string) => void;
    onPermanentDeletePage: (id: string) => void;
    onReorderPages: (sourceId: string, targetId: string, placement?: 'before' | 'inside' | 'after') => void;
    onMovePageToTeamspace: (pageId: string, teamspaceId: string | null) => void;
    onCreateTeamspace: (name: string, icon: string) => void;
    onUpdateTeamspace: (teamspaceId: string, name: string, icon: string) => void;
    onDeleteTeamspace: (teamspaceId: string) => void;
    onSelectTeamspace: (teamspaceId: string | null) => void;
    onOpenSearch: () => void;
    onOpenSettings: () => void;
    onOpenProfile: () => void;
    onOpenAI: () => void;
    onOpenCalendar: () => void;
    onOpenMeetingNotes: () => void;
    onManualSync: () => void;
    isCollapsed: boolean;
    onToggleCollapse: () => void;
  }>();

  let expanded = $state<Record<string, boolean>>({
    'muse-welcome': true,
    'ts-engineering': true,
  });
  let menuFor = $state<string | null>(null);
  let moveMenuFor = $state<string | null>(null);
  let teamspaceMenuFor = $state<string | null>(null);
  let showTrash = $state(false);
  let showTeamspaces = $state(false);
  let isCreateTeamspaceOpen = $state(false);
  let teamspacePendingEdit = $state<Teamspace | null>(null);
  let teamspacePendingDelete = $state<Teamspace | null>(null);
  let draggedPageId = $state<string | null>(null);
  let dragOverPageId = $state<string | null>(null);
  let dragPlacement = $state<'before' | 'inside' | 'after'>('before');
  let dragOverTeamspaceId = $state<string | null>(null);
  let pointerPageId: string | null = null;
  let pointerStart = { x: 0, y: 0 };
  let pointerDragging = false;
  let suppressPageClick = false;

  let activePages = $derived(pages.filter(p => !p.isTrash));
  let trashedPages = $derived(pages.filter(p => p.isTrash));

  function toggleExpand(id: string, e: MouseEvent) {
    e.stopPropagation();
    expanded[id] = !expanded[id];
  }

  function dropPage(targetId: string, event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    const sourceId = draggedPageId || event.dataTransfer?.getData('text/plain') || event.dataTransfer?.getData('application/x-muse-sidebar-page');
    if (sourceId && sourceId !== targetId) {
      if (dragPlacement === 'inside') {
        expanded[targetId] = true;
      }
      onReorderPages(sourceId, targetId, dragPlacement);
    }
    draggedPageId = null;
    dragOverPageId = null;
  }

  function pageDragOver(targetId: string, event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (draggedPageId === targetId) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = (event.clientY - rect.top) / Math.max(rect.height, 1);
    // Vertical dragging allows natural reordering above or below.
    // Indenting significantly to the right (> 140px) nests into child.
    const isIndentedRight = event.clientX > rect.left + 140;
    if (ratio < 0.35) {
      dragPlacement = 'before';
    } else if (ratio > 0.65) {
      dragPlacement = 'after';
    } else {
      dragPlacement = isIndentedRight ? 'inside' : (ratio < 0.5 ? 'before' : 'after');
    }
    dragOverPageId = targetId;
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  function dropOnTeamspace(teamspaceId: string | null, event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    const pageId = draggedPageId || event.dataTransfer?.getData('text/plain') || event.dataTransfer?.getData('application/x-muse-sidebar-page');
    if (pageId) onMovePageToTeamspace(pageId, teamspaceId);
    draggedPageId = null;
    dragOverTeamspaceId = null;
  }

  function startPageDrag(pageId: string, event: DragEvent) {
    draggedPageId = pageId;
    event.dataTransfer?.setData('application/x-muse-sidebar-page', pageId);
    event.dataTransfer?.setData('text/plain', pageId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  function updatePointerDropTarget(clientX: number, clientY: number) {
    const hit = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
    const row = hit?.closest<HTMLElement>('[data-sidebar-page-id]');
    if (row?.dataset.sidebarPageId && row.dataset.sidebarPageId !== pointerPageId) {
      const rect = row.getBoundingClientRect();
      const ratio = (clientY - rect.top) / Math.max(rect.height, 1);
      const indented = clientX > rect.left + 140;
      dragPlacement = ratio < 0.35 ? 'before' : ratio > 0.65 ? 'after' : indented ? 'inside' : ratio < 0.5 ? 'before' : 'after';
      dragOverPageId = row.dataset.sidebarPageId;
      return;
    }
    const bottom = hit?.closest<HTMLElement>('.page-tree-bottom-dropzone');
    dragOverPageId = bottom ? '__bottom__' : null;
  }

  function handlePointerPageMove(event: PointerEvent) {
    if (!pointerPageId) return;
    if (!pointerDragging && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) < 5) return;
    pointerDragging = true;
    draggedPageId = pointerPageId;
    document.documentElement.classList.add('sidebar-pointer-dragging');
    event.preventDefault();
    updatePointerDropTarget(event.clientX, event.clientY);
  }

  function finishPointerPageDrag(event: PointerEvent) {
    if (!pointerPageId) return;
    if (pointerDragging) {
      event.preventDefault();
      updatePointerDropTarget(event.clientX, event.clientY);
      if (dragOverPageId === '__bottom__') {
        const rootPages = activePages.filter(p => p.parentId === null && (activeTeamspaceId ? p.teamspaceId === activeTeamspaceId : !p.teamspaceId));
        const lastPage = rootPages[rootPages.length - 1];
        if (lastPage && lastPage.id !== pointerPageId) onReorderPages(pointerPageId, lastPage.id, 'after');
      } else if (dragOverPageId && dragOverPageId !== pointerPageId) {
        if (dragPlacement === 'inside') expanded[dragOverPageId] = true;
        onReorderPages(pointerPageId, dragOverPageId, dragPlacement);
      }
      suppressPageClick = true;
      window.setTimeout(() => (suppressPageClick = false), 0);
    }
    pointerPageId = null;
    pointerDragging = false;
    draggedPageId = null;
    dragOverPageId = null;
    document.documentElement.classList.remove('sidebar-pointer-dragging');
    window.removeEventListener('pointermove', handlePointerPageMove);
    window.removeEventListener('pointerup', finishPointerPageDrag);
    window.removeEventListener('pointercancel', finishPointerPageDrag);
  }

  function startPointerPageDrag(pageId: string, event: PointerEvent) {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, input, a, [role="menu"]')) return;
    pointerPageId = pageId;
    pointerStart = { x: event.clientX, y: event.clientY };
    pointerDragging = false;
    window.addEventListener('pointermove', handlePointerPageMove, { passive: false });
    window.addEventListener('pointerup', finishPointerPageDrag, { once: true });
    window.addEventListener('pointercancel', finishPointerPageDrag, { once: true });
  }

  function selectPointerPage(pageId: string, event: MouseEvent) {
    if (suppressPageClick) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onSelectPage(pageId);
  }

  function createTeamspace(name: string, icon: string) {
    onCreateTeamspace(name, icon);
    isCreateTeamspaceOpen = false;
    showTeamspaces = true;
  }

  function saveTeamspace(name: string, icon: string) {
    if (teamspacePendingEdit) {
      onUpdateTeamspace(teamspacePendingEdit.id, name, icon);
      teamspacePendingEdit = null;
      return;
    }
    createTeamspace(name, icon);
  }

  function closeTeamspaceDialog() {
    isCreateTeamspaceOpen = false;
    teamspacePendingEdit = null;
  }

  function deleteTeamspace() {
    if (!teamspacePendingDelete) return;
    const id = teamspacePendingDelete.id;
    onDeleteTeamspace(id);
    if (activeTeamspaceId === id) onSelectTeamspace(null);
    teamspacePendingDelete = null;
  }
</script>

{#if isCollapsed}
  <aside class="sidebar-rail glass-panel">
    <button class="rail-button" onclick={onToggleCollapse} title="Expand Sidebar (⌘\)">
      <Icon name="panel-left" size={16} />
    </button>
    <button class="rail-button" onclick={onOpenSearch} title="Search (⌘K)">
      <Icon name="search" size={16} />
    </button>
    <button class="rail-button accent" onclick={onOpenAI} title="Muse AI (Ctrl+J)">
      <Icon name="sparkles" size={16} />
    </button>
    <button class="rail-button" onclick={onOpenCalendar} title="Muse Calendar">
      <Icon name="calendar" size={16} />
    </button>
    <button class="rail-button" onclick={() => onCreatePage(null, 'document', activeTeamspaceId)} title="New Page">
      <Icon name="plus" size={16} />
    </button>
    <button class="rail-button" onclick={() => onCreatePage(null, 'database', activeTeamspaceId)} title="New Database">
      <Icon name="database" size={16} />
    </button>
    <span class="rail-spacer"></span>
    <button class="rail-button" onclick={onOpenSettings} title="Settings (⌘,)">
      <Icon name="settings" size={16} />
    </button>
  </aside>
{:else}
  <aside class="mac-sidebar glass-panel">
    <!-- Workspace Header -->
    <div class="mac-workspace-header">
      <button class="workspace-avatar workspace-avatar-button" onclick={onOpenProfile} title="Account profile and avatar">
        <img src={user?.photoURL || '/avatar.png'} alt="Workspace" />
      </button>
      <div class="workspace-info">
        <strong>{user?.displayName || 'Muse Workspace'}</strong>
        <span>{user ? 'Drive Connected' : 'Offline-First (SQLite)'}</span>
      </div>
      <button class="mac-icon-btn subtle" onclick={onToggleCollapse} title="Collapse Sidebar (⌘\)">
        <Icon name="panel-left" size={14} className="rotate-180" />
      </button>
    </div>

    <!-- Quick Navigation Links -->
    <nav class="mac-sidebar-nav">
      <button onclick={onOpenSearch}>
        <Icon name="search" size={14} />
        <span>Search</span>
        <kbd>⌘ K</kbd>
      </button>
      <button class="ai-nav" onclick={onOpenAI}>
        <Icon name="sparkles" size={14} />
        <span>Muse AI &amp; Agents</span>
        <kbd>⌘ J</kbd>
      </button>
      <button onclick={onOpenCalendar}>
        <Icon name="calendar" size={14} />
        <span>Muse Calendar</span>
      </button>
      <button onclick={onOpenMeetingNotes}>
        <Icon name="mic" size={14} />
        <span>AI Meeting Notes</span>
      </button>
      <div class="nav-action-row">
        <button class="new-doc-btn" onclick={() => onCreatePage(null, 'document', activeTeamspaceId)}>
          <Icon name="file-plus" size={13} />
          <span>New Page</span>
        </button>
        <button class="new-db-btn" onclick={() => onCreatePage(null, 'database', activeTeamspaceId)} title="New Relational Database">
          <Icon name="database" size={13} />
          <span>New DB</span>
        </button>
      </div>
    </nav>

    <!-- Scrollable Tree Area -->
    <div class="sidebar-scroll">
      <!-- Favorites -->
      {#if activePages.some(p => p.isFavorite)}
        <section class="sidebar-section">
          <header class="sidebar-section-header">
            <span>Favorites</span>
            <Icon name="star" size={11} />
          </header>
          <div class="section-content">
            {#each activePages.filter(p => p.isFavorite) as page (page.id)}
              <button
                class="favorite-row {page.id === currentPageId ? 'active' : ''} {dragOverPageId === page.id ? 'drag-over' : ''}"
                draggable="true"
                title={page.title || 'Untitled'}
                ondragstart={(event) => startPageDrag(page.id, event)}
                ondragover={(event) => { event.preventDefault(); dragOverPageId = page.id; }}
                ondragleave={() => { if (dragOverPageId === page.id) dragOverPageId = null; }}
                ondrop={(event) => dropPage(page.id, event)}
                ondragend={() => { draggedPageId = null; dragOverPageId = null; }}
                onclick={() => onSelectPage(page.id)}
              >
                <span class="fav-emoji">{page.icon || '📄'}</span>
                <span class="fav-title">{page.title}</span>
                {#if page.pageType === 'database'}
                  <span class="ml-auto text-muted"><Icon name="database" size={11} /></span>
                {/if}
              </button>
            {/each}
          </div>
        </section>
      {/if}

      <!-- Teamspaces (Spec Section 6.2) -->
        <section class="sidebar-section">
          <header class="sidebar-section-header">
            <button class="section-toggle" onclick={() => (showTeamspaces = !showTeamspaces)} aria-expanded={showTeamspaces}>
              <span>Teamspaces</span>
              <Icon name={showTeamspaces ? 'chevron-down' : 'chevron-right'} size={12} />
            </button>
            <button class="teamspace-add-button" onclick={() => (isCreateTeamspaceOpen = true)} title="Create teamspace" aria-label="Create teamspace"><Icon name="plus" size={12} /></button>
          </header>
          {#if showTeamspaces}
            <div class="teamspaces-list">
            {#each teamspaces as ts (ts.id)}
              <!-- svelte-ignore a11y_click_events_have_key_events -->
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div
                class="teamspace-row {activeTeamspaceId === ts.id ? 'active' : ''} {dragOverTeamspaceId === ts.id ? 'drag-over' : ''} {teamspaceMenuFor === ts.id ? 'menu-open' : ''}"
                onclick={() => onSelectTeamspace(activeTeamspaceId === ts.id ? null : ts.id)}
                ondragover={(event) => { event.preventDefault(); dragOverTeamspaceId = ts.id; }}
                ondragleave={() => { if (dragOverTeamspaceId === ts.id) dragOverTeamspaceId = null; }}
                ondrop={(event) => dropOnTeamspace(ts.id, event)}
                title={ts.name}
              >
                <span class="ts-icon">{ts.icon}</span>
                <span class="ts-name">{ts.name}</span>
                <span class="ts-count">{activePages.filter(page => page.teamspaceId === ts.id).length}</span>
                <span class="ts-tag {ts.access}">{ts.access}</span>
                <button class="teamspace-delete-button" onpointerdown={(event) => event.stopPropagation()} onclick={(event) => { event.stopPropagation(); teamspaceMenuFor = teamspaceMenuFor === ts.id ? null : ts.id; }} title="Teamspace options" aria-label="Options for {ts.name}"><Icon name="more-horizontal" size={13} /></button>
                {#if teamspaceMenuFor === ts.id}
                  <div
                    class="mac-dropdown-menu sidebar-popover-menu teamspace-popover-menu"
                    role="menu"
                    tabindex="-1"
                    onpointerdown={(event) => event.stopPropagation()}
                    onclick={(event) => event.stopPropagation()}
                    use:clickOutside={() => (teamspaceMenuFor = null)}
                  >
                    <button class="dropdown-item" onclick={() => { onSelectTeamspace(ts.id); onCreatePage(null, 'document', ts.id); teamspaceMenuFor = null; }}><Icon name="file-plus" size={13} /><span>New Page</span></button>
                    <button class="dropdown-item" onclick={() => { onSelectTeamspace(ts.id); onCreatePage(null, 'database', ts.id); teamspaceMenuFor = null; }}><Icon name="database" size={13} /><span>New Database</span></button>
                    <button class="dropdown-item" onclick={() => { teamspacePendingEdit = ts; teamspaceMenuFor = null; }}><Icon name="edit-3" size={13} /><span>Rename &amp; Change Icon</span></button>
                    <div class="dropdown-divider"></div>
                    <button class="dropdown-item danger" onclick={() => { teamspacePendingDelete = ts; teamspaceMenuFor = null; }}><Icon name="trash" size={13} /><span>Delete Teamspace</span></button>
                  </div>
                {/if}
              </div>
            {/each}
            </div>
          {/if}
        </section>

      <!-- Private Pages Tree -->
      <section class="sidebar-section">
        <header
          role="presentation"
          class="sidebar-section-header {dragOverTeamspaceId === '__private__' ? 'drag-over' : ''}"
          ondragover={(event) => { event.preventDefault(); dragOverTeamspaceId = '__private__'; }}
          ondragleave={() => { if (dragOverTeamspaceId === '__private__') dragOverTeamspaceId = null; }}
          ondrop={(event) => dropOnTeamspace(null, event)}
        >
          <span>{activeTeamspaceId ? teamspaces.find(ts => ts.id === activeTeamspaceId)?.name : 'Private'} Pages</span>
          <div class="header-actions">
            <button onclick={() => onCreatePage(null, 'document', activeTeamspaceId)} title="Add New Page">
              <Icon name="plus" size={13} />
            </button>
          </div>
        </header>
        <div class="page-tree">
          {#each activePages.filter(p => p.parentId === null && (activeTeamspaceId ? p.teamspaceId === activeTeamspaceId : !p.teamspaceId)) as page (page.id)}
            <div class="sidebar-tree-node">
              <!-- svelte-ignore a11y_click_events_have_key_events -->
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div
                class="sidebar-page {page.id === currentPageId ? 'active' : ''} {dragOverPageId === page.id ? `drag-over drag-${dragPlacement}` : ''} {menuFor === page.id ? 'menu-open' : ''}"
                data-sidebar-page-id={page.id}
                title={page.title || 'Untitled'}
                onpointerdown={(event) => startPointerPageDrag(page.id, event)}
                onclick={(event) => selectPointerPage(page.id, event)}
                oncontextmenu={(event) => { event.preventDefault(); event.stopPropagation(); menuFor = page.id; moveMenuFor = null; }}
              >
                <button
                  class="page-disclosure"
                  onclick={(e) => toggleExpand(page.id, e)}
                  title={expanded[page.id] ? 'Collapse' : 'Expand'}
                >
                  {#if activePages.some(c => c.parentId === page.id)}
                    <Icon name={expanded[page.id] ? 'chevron-down' : 'chevron-right'} size={12} />
                  {:else}
                    <span class="disclosure-spacer"></span>
                  {/if}
                </button>

                <span class="page-emoji">{page.icon || (page.pageType === 'database' ? '📊' : '📄')}</span>
                <span class="page-title">{page.title || 'Untitled'}</span>

                {#if page.isVerified}
                  <span class="mini-badge verified" title="Verified"><Icon name="shield-check" size={11} /></span>
                {/if}
                {#if page.isLocked}
                  <span class="mini-badge locked" title="Locked"><Icon name="lock" size={10} /></span>
                {/if}

                <div class="page-actions">
                  <button
                    title="Add Subpage"
                    onclick={(e) => { e.stopPropagation(); onCreatePage(page.id, 'document'); expanded[page.id] = true; }}
                  >
                    <Icon name="plus" size={13} />
                  </button>
                  <button
                    title="Page Options"
                    onpointerdown={(e) => e.stopPropagation()}
                    onclick={(e) => { e.stopPropagation(); menuFor = menuFor === page.id ? null : page.id; }}
                  >
                    <Icon name="more-horizontal" size={14} />
                  </button>
                </div>

                {#if menuFor === page.id}
                  <!-- svelte-ignore a11y_click_events_have_key_events -->
                  <!-- svelte-ignore a11y_no_static_element_interactions -->
                  <div
                    class="mac-dropdown-menu sidebar-popover-menu"
                    role="menu"
                    tabindex="-1"
                    onpointerdown={(e) => e.stopPropagation()}
                    onclick={(e) => e.stopPropagation()}
                    use:clickOutside={() => (menuFor = null)}
                  >
                    <button class="dropdown-item" onclick={(e) => { e.stopPropagation(); onDuplicatePage(page.id); menuFor = null; }}>
                      <Icon name="copy" size={13} />
                      <span>Duplicate Page</span>
                    </button>
                    <button class="dropdown-item" onclick={(e) => { e.stopPropagation(); onCreatePage(page.id, 'document'); expanded[page.id] = true; menuFor = null; }}>
                      <Icon name="file-plus" size={13} />
                      <span>Add Subpage</span>
                    </button>
                    <button class="dropdown-item" onclick={(e) => { e.stopPropagation(); onCreatePage(page.id, 'database'); expanded[page.id] = true; menuFor = null; }}>
                      <Icon name="database" size={13} />
                      <span>Add Database</span>
                    </button>
                    <div class="dropdown-divider"></div>
                    <button class="dropdown-item" aria-expanded={moveMenuFor === page.id} onclick={(e) => { e.stopPropagation(); moveMenuFor = moveMenuFor === page.id ? null : page.id; }}>
                      <Icon name="folder" size={13} /><span>Move to</span><Icon name={moveMenuFor === page.id ? 'chevron-down' : 'chevron-right'} size={11} />
                    </button>
                    {#if moveMenuFor === page.id}
                      <div class="move-destination-list">
                        <button class="dropdown-item" disabled={!page.teamspaceId} onclick={(e) => { e.stopPropagation(); onMovePageToTeamspace(page.id, null); menuFor = null; moveMenuFor = null; }}>
                          <Icon name="user" size={13} /><span>Private Pages</span>{#if !page.teamspaceId}<Icon name="check" size={11} />{/if}
                        </button>
                        {#each teamspaces as space (space.id)}
                          <button class="dropdown-item" disabled={space.id === page.teamspaceId} onclick={(e) => { e.stopPropagation(); onMovePageToTeamspace(page.id, space.id); menuFor = null; moveMenuFor = null; }}>
                            <span class="dropdown-emoji">{space.icon}</span><span>{space.name}</span>{#if space.id === page.teamspaceId}<Icon name="check" size={11} />{/if}
                          </button>
                        {/each}
                      </div>
                    {/if}
                    <div class="dropdown-divider"></div>
                    <button class="dropdown-item danger" onclick={(e) => { e.stopPropagation(); onDeletePage(page.id); menuFor = null; }}>
                      <Icon name="trash" size={13} />
                      <span>Move to Trash</span>
                    </button>
                  </div>
                {/if}
              </div>

              <!-- Children pages -->
              {#if expanded[page.id]}
                {#each activePages.filter(c => c.parentId === page.id) as child (child.id)}
                  <!-- svelte-ignore a11y_click_events_have_key_events -->
                  <!-- svelte-ignore a11y_no_static_element_interactions -->
                  <div
                    class="sidebar-page child {child.id === currentPageId ? 'active' : ''} {dragOverPageId === child.id ? `drag-over drag-${dragPlacement}` : ''} {menuFor === child.id ? 'menu-open' : ''}"
                    data-sidebar-page-id={child.id}
                    title={child.title || 'Untitled'}
                    onpointerdown={(event) => startPointerPageDrag(child.id, event)}
                    style="padding-left: 24px;"
                    onclick={(event) => selectPointerPage(child.id, event)}
                    oncontextmenu={(event) => { event.preventDefault(); event.stopPropagation(); menuFor = child.id; moveMenuFor = null; }}
                  >
                    <span class="page-emoji">{child.icon || (child.pageType === 'database' ? '📊' : '📄')}</span>
                    <span class="page-title">{child.title || 'Untitled'}</span>

                    {#if child.isVerified}
                      <span class="mini-badge verified"><Icon name="shield-check" size={11} /></span>
                    {/if}
                    {#if child.isLocked}
                      <span class="mini-badge locked"><Icon name="lock" size={10} /></span>
                    {/if}

                    <div class="page-actions">
                      <button
                        title="Add Subpage"
                        onclick={(e) => { e.stopPropagation(); onCreatePage(child.id, 'document'); expanded[child.id] = true; }}
                      >
                        <Icon name="plus" size={13} />
                      </button>
                      <button
                        title="Page Options"
                        onpointerdown={(e) => e.stopPropagation()}
                        onclick={(e) => { e.stopPropagation(); menuFor = menuFor === child.id ? null : child.id; }}
                      >
                        <Icon name="more-horizontal" size={14} />
                      </button>
                    </div>

                    {#if menuFor === child.id}
                      <div
                        class="mac-dropdown-menu sidebar-popover-menu"
                        role="menu"
                        tabindex="-1"
                        onpointerdown={(e) => e.stopPropagation()}
                        onclick={(e) => e.stopPropagation()}
                        use:clickOutside={() => (menuFor = null)}
                      >
                        <button class="dropdown-item" onclick={(e) => { e.stopPropagation(); onDuplicatePage(child.id); menuFor = null; }}>
                          <Icon name="copy" size={13} />
                          <span>Duplicate</span>
                        </button>
                        <button class="dropdown-item" aria-expanded={moveMenuFor === child.id} onclick={(e) => { e.stopPropagation(); moveMenuFor = moveMenuFor === child.id ? null : child.id; }}>
                          <Icon name="folder" size={13} /><span>Move to</span><Icon name={moveMenuFor === child.id ? 'chevron-down' : 'chevron-right'} size={11} />
                        </button>
                        {#if moveMenuFor === child.id}
                          <div class="move-destination-list">
                            <button class="dropdown-item" disabled={!child.teamspaceId} onclick={(e) => { e.stopPropagation(); onMovePageToTeamspace(child.id, null); menuFor = null; moveMenuFor = null; }}>
                              <Icon name="user" size={13} /><span>Private Pages</span>{#if !child.teamspaceId}<Icon name="check" size={11} />{/if}
                            </button>
                            {#each teamspaces as space (space.id)}
                              <button class="dropdown-item" disabled={space.id === child.teamspaceId} onclick={(e) => { e.stopPropagation(); onMovePageToTeamspace(child.id, space.id); menuFor = null; moveMenuFor = null; }}>
                                <span class="dropdown-emoji">{space.icon}</span><span>{space.name}</span>{#if space.id === child.teamspaceId}<Icon name="check" size={11} />{/if}
                              </button>
                            {/each}
                          </div>
                        {/if}
                        <div class="dropdown-divider"></div>
                        <button class="dropdown-item danger" onclick={(e) => { e.stopPropagation(); onDeletePage(child.id); menuFor = null; }}>
                          <Icon name="trash" size={13} />
                          <span>Move to Trash</span>
                        </button>
                      </div>
                    {/if}
                  </div>
                {/each}
              {/if}
            </div>
          {/each}
          <!-- Drop target to move to bottom of list -->
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            class="page-tree-bottom-dropzone {dragOverPageId === '__bottom__' ? 'drag-over' : ''}"
            ondragover={(e) => { e.preventDefault(); e.stopPropagation(); dragOverPageId = '__bottom__'; }}
            ondragleave={() => { if (dragOverPageId === '__bottom__') dragOverPageId = null; }}
            ondrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const sourceId = draggedPageId || e.dataTransfer?.getData('text/plain') || e.dataTransfer?.getData('application/x-muse-sidebar-page');
              const rootPages = activePages.filter(p => p.parentId === null && (activeTeamspaceId ? p.teamspaceId === activeTeamspaceId : !p.teamspaceId));
              if (sourceId && rootPages.length > 0) {
                const lastPage = rootPages[rootPages.length - 1];
                if (lastPage && lastPage.id !== sourceId) {
                  onReorderPages(sourceId, lastPage.id, 'after');
                }
              }
              draggedPageId = null;
              dragOverPageId = null;
            }}
          ></div>
        </div>
      </section>

      <!-- Trash Section -->
      <section class="sidebar-section trash-section">
        <button class="trash-toggle" onclick={() => (showTrash = !showTrash)}>
          <Icon name="trash" size={13} />
          <span>Trash</span>
          <small>{trashedPages.length}</small>
          <Icon name={showTrash ? 'chevron-down' : 'chevron-right'} size={12} />
        </button>
        {#if showTrash}
          <div class="trash-list">
            {#if trashedPages.length === 0}
              <p class="trash-empty">Trash is empty</p>
            {:else}
              {#each trashedPages as page (page.id)}
                <div class="trash-item">
                  <span class="trash-item-title">{page.icon || '📄'} {page.title}</span>
                  <div class="trash-item-actions">
                    <button onclick={() => onRestorePage(page.id)} title="Restore Page">
                      <Icon name="rotate-ccw" size={12} />
                    </button>
                    <button class="danger" onclick={() => onPermanentDeletePage(page.id)} title="Delete Forever">
                      <Icon name="trash" size={12} />
                    </button>
                  </div>
                </div>
              {/each}
            {/if}
          </div>
        {/if}
      </section>
    </div>

    <!-- Sidebar Footer -->
    <div class="mac-sidebar-footer">
      <button class="sync-status-row {syncState === 'error' ? 'sync-status-error' : ''}" onclick={onManualSync} title="Click to Sync">
        <Icon name={user ? 'cloud' : 'hard-drive'} size={14} />
        <div class="sync-text">
          <strong>{user ? 'Google Drive' : 'Local SQLite'}</strong>
          <small>{syncState === 'syncing' ? 'Syncing…' : syncState === 'synced' ? 'Up to date' : syncState === 'error' ? 'Cannot connect to Google Drive' : 'Offline ready'}</small>
        </div>
      </button>

      <button class="settings-row" onclick={onOpenSettings} title="Settings (⌘,)">
        <Icon name="settings" size={14} />
        <span>Settings</span>
      </button>
    </div>
  </aside>
{/if}

<TeamspaceDialog
  isOpen={isCreateTeamspaceOpen || Boolean(teamspacePendingEdit)}
  teamspace={teamspacePendingEdit}
  onSave={saveTeamspace}
  onCancel={closeTeamspaceDialog}
/>
<ConfirmationDialog
  isOpen={Boolean(teamspacePendingDelete)}
  title="Delete teamspace?"
  message="Pages in this teamspace will be moved to Private. The pages themselves will not be deleted."
  confirmLabel="Delete teamspace"
  cancelLabel="Keep teamspace"
  onConfirm={deleteTeamspace}
  onCancel={() => (teamspacePendingDelete = null)}
/>
