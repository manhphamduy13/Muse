<script lang="ts">
  import Icon from './Icon.svelte';
  import { tauriControlWindow } from '../lib/tauriBridge';
  import { clickOutside } from '../lib/clickOutside';
  import type { Page, DriveSyncState, UserProfile } from '../types';

  let {
    currentTrail = [],
    currentPage,
    syncState = 'idle',
    user = null,
    theme = 'system',
    unreadCommentsCount = 0,
    onToggleTheme,
    onOpenSearch,
    onOpenArchitectureGuide,
    onOpenSettings,
    onGoogleSignIn,
    onGoogleLogout,
    onManualSync,
    onToggleSidebar,
    onOpenShare,
    onOpenComments,
    onOpenAI,
    onOpenAgents,
    onOpenCalendar,
    onOpenAuditLog,
    onToggleLockPage,
    onToggleVerifyPage,
    onExportPage,
    onUndo,
    onRedo,
    canUndo = false,
    canRedo = false,
    onSelectPage,
    onDeletePage,
    onNewPage,
    onOpenFile,
    onOpenWorkspace,
    onSaveWorkspace,
    onCloseWorkspace,
  } = $props<{
    currentTrail: Page[];
    currentPage: Page | undefined;
    syncState: DriveSyncState;
    user: UserProfile | null;
    theme: 'dark' | 'light' | 'system';
    unreadCommentsCount: number;
    onToggleTheme: () => void;
    onOpenSearch: () => void;
    onOpenArchitectureGuide: () => void;
    onOpenSettings: () => void;
    onGoogleSignIn: () => void;
    onGoogleLogout: () => void;
    onManualSync: () => void;
    onToggleSidebar: () => void;
    onOpenShare: () => void;
    onOpenComments: () => void;
    onOpenAI: () => void;
    onOpenAgents: () => void;
    onOpenCalendar: () => void;
    onOpenAuditLog: () => void;
    onToggleLockPage: () => void;
    onToggleVerifyPage: () => void;
    onExportPage: (format: 'markdown' | 'json') => void;
    onUndo: () => void;
    onRedo: () => void;
    canUndo: boolean;
    canRedo: boolean;
    onSelectPage: (id: string) => void;
    onDeletePage: () => void;
    onNewPage: () => void;
    onOpenFile: () => void;
    onOpenWorkspace: () => void;
    onSaveWorkspace: () => void;
    onCloseWorkspace: () => void;
  }>();

  let showStorage = $state(false);
  let showMoreMenu = $state(false);
  let activeAppMenu = $state<string | null>(null);

  function runMenu(action: () => void) {
    activeAppMenu = null;
    action();
  }

  function controlWindow(action: 'minimize' | 'maximize' | 'close') {
    void tauriControlWindow(action);
  }

  let syncLabel = $derived(
    syncState === 'synced' ? 'Synced to Cloud' : syncState === 'syncing' ? 'Syncing…' : syncState === 'error' ? 'Sync error' : 'Local SQLite'
  );
</script>

<header class="mac-titlebar-container window-drag" data-tauri-drag-region>
  <!-- LEFT: macOS Traffic Lights & Navigation -->
  <div class="mac-titlebar-left window-no-drag">
    <div class="mac-traffic-lights" aria-label="macOS Window Controls">
      <button class="traffic-light traffic-close" onclick={() => controlWindow('close')} title="Close (⌘W)">
        <span>×</span>
      </button>
      <button class="traffic-light traffic-minimize" onclick={() => controlWindow('minimize')} title="Minimize (⌘M)">
        <span>−</span>
      </button>
      <button class="traffic-light traffic-maximize" onclick={() => controlWindow('maximize')} title="Zoom">
        <span>+</span>
      </button>
    </div>

    <button class="mac-nav-btn" onclick={onToggleSidebar} title="Toggle Sidebar (⌘\)">
      <Icon name="panel-left" size={14} />
    </button>

    <nav class="mac-app-menubar" aria-label="Application menu" use:clickOutside={() => (activeAppMenu = null)}>
      <div class="mac-app-menu-item">
        <button class:active={activeAppMenu === 'file'} onclick={() => (activeAppMenu = activeAppMenu === 'file' ? null : 'file')}>File</button>
        {#if activeAppMenu === 'file'}
          <div class="mac-dropdown-menu mac-menubar-dropdown" role="menu">
            <button class="dropdown-item" onclick={() => runMenu(onNewPage)}><Icon name="file-plus" size={13} /><span>New Page</span><kbd>Ctrl N</kbd></button>
            <button class="dropdown-item" onclick={() => runMenu(onOpenFile)}><Icon name="file" size={13} /><span>Open File…</span><kbd>Ctrl O</kbd></button>
            <button class="dropdown-item" onclick={() => runMenu(onOpenWorkspace)}><Icon name="folder-open" size={13} /><span>Open Workspace…</span></button>
            <div class="dropdown-separator"></div>
            <button class="dropdown-item" onclick={() => runMenu(onSaveWorkspace)}><Icon name="save" size={13} /><span>Save Workspace</span><kbd>Ctrl S</kbd></button>
            <button class="dropdown-item danger" onclick={() => runMenu(onCloseWorkspace)}><Icon name="x" size={13} /><span>Close Workspace</span></button>
          </div>
        {/if}
      </div>

      <div class="mac-app-menu-item optional-menu">
        <button class:active={activeAppMenu === 'edit'} onclick={() => (activeAppMenu = activeAppMenu === 'edit' ? null : 'edit')}>Edit</button>
        {#if activeAppMenu === 'edit'}
          <div class="mac-dropdown-menu mac-menubar-dropdown" role="menu">
            <button class="dropdown-item" onclick={() => runMenu(onUndo)} disabled={!canUndo}><Icon name="rotate-ccw" size={13} /><span>Undo</span><kbd>Ctrl Z</kbd></button>
            <button class="dropdown-item" onclick={() => runMenu(onRedo)} disabled={!canRedo}><Icon name="refresh-cw" size={13} /><span>Redo</span><kbd>Ctrl Shift Z</kbd></button>
            <div class="dropdown-separator"></div>
            <button class="dropdown-item" onclick={() => runMenu(onOpenSearch)}><Icon name="search" size={13} /><span>Find in workspace</span><kbd>Ctrl K</kbd></button>
          </div>
        {/if}
      </div>

      <div class="mac-app-menu-item optional-menu">
        <button class:active={activeAppMenu === 'view'} onclick={() => (activeAppMenu = activeAppMenu === 'view' ? null : 'view')}>View</button>
        {#if activeAppMenu === 'view'}
          <div class="mac-dropdown-menu mac-menubar-dropdown" role="menu">
            <button class="dropdown-item" onclick={() => runMenu(onToggleSidebar)}><Icon name="panel-left" size={13} /><span>Toggle Sidebar</span></button>
            <button class="dropdown-item" onclick={() => runMenu(onToggleTheme)}><Icon name="sun" size={13} /><span>Change Appearance</span></button>
            <button class="dropdown-item" onclick={() => runMenu(onOpenSettings)}><Icon name="settings" size={13} /><span>Settings</span><kbd>Ctrl ,</kbd></button>
          </div>
        {/if}
      </div>

      <div class="mac-app-menu-item">
        <button class:active={activeAppMenu === 'workspace'} onclick={() => (activeAppMenu = activeAppMenu === 'workspace' ? null : 'workspace')}>Workspace</button>
        {#if activeAppMenu === 'workspace'}
          <div class="mac-dropdown-menu mac-menubar-dropdown" role="menu">
            <button class="dropdown-item" onclick={() => runMenu(onSaveWorkspace)}><Icon name="save" size={13} /><span>Save portable workspace</span></button>
            <button class="dropdown-item" onclick={() => runMenu(onManualSync)}><Icon name="refresh-cw" size={13} /><span>Sync now</span></button>
            <button class="dropdown-item" onclick={() => runMenu(onOpenShare)}><Icon name="share-2" size={13} /><span>Share</span></button>
            <div class="dropdown-separator"></div>
            <button class="dropdown-item danger" onclick={() => runMenu(onCloseWorkspace)}><Icon name="x" size={13} /><span>Close Workspace</span></button>
          </div>
        {/if}
      </div>

      <div class="mac-app-menu-item">
        <button class:active={activeAppMenu === 'tools'} onclick={() => (activeAppMenu = activeAppMenu === 'tools' ? null : 'tools')}>Tools</button>
        {#if activeAppMenu === 'tools'}
          <div class="mac-dropdown-menu mac-menubar-dropdown" role="menu">
            <button class="dropdown-item" onclick={() => runMenu(onOpenSearch)}><Icon name="search" size={13} /><span>Command Search</span><kbd>Ctrl K</kbd></button>
            <button class="dropdown-item" onclick={() => runMenu(onOpenAI)}><Icon name="sparkles" size={13} /><span>Ask Muse AI</span><kbd>Ctrl J</kbd></button>
            <button class="dropdown-item" onclick={() => runMenu(onOpenSettings)}><Icon name="settings" size={13} /><span>Workspace Settings</span></button>
            <div class="dropdown-separator"></div>
            <button class="dropdown-item" onclick={() => runMenu(onOpenArchitectureGuide)}><Icon name="network" size={13} /><span>Architecture Guide</span></button>
          </div>
        {/if}
      </div>
    </nav>

    <div class="mac-nav-arrows">
      <button class="mac-nav-arrow" onclick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
        <Icon name="rotate-ccw" size={12} />
      </button>
      <button class="mac-nav-arrow" onclick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">
        <Icon name="refresh-cw" size={12} />
      </button>
    </div>
  </div>

  <!-- CENTER: Breadcrumb Navigation & Official Badges (Auto-collapsing, never overlaps) -->
  <div class="mac-titlebar-center" data-tauri-drag-region title="Drag to move window">
    <div class="mac-breadcrumbs">
      {#each currentTrail as crumb, index (crumb.id)}
        {#if index > 0}
          <span class="crumb-separator">/</span>
        {/if}
        <button
          class="crumb-item window-no-drag {index === currentTrail.length - 1 ? 'current' : ''}"
          onclick={() => onSelectPage(crumb.id)}
          title={crumb.title || 'Untitled'}
        >
          <span class="crumb-icon">{crumb.icon || '📄'}</span>
          <span class="crumb-title">{crumb.title || 'Untitled'}</span>
        </button>
      {/each}
    </div>

    <div class="mac-titlebar-badges">
      {#if currentPage?.isVerified}
        <span class="mac-badge verified" title="Verified official document">
          <Icon name="shield-check" size={11} />
          <span>Verified</span>
        </span>
      {/if}
      {#if currentPage?.isLocked}
        <span class="mac-badge locked" title="Page is locked against edits">
          <Icon name="lock" size={10} />
          <span>Locked</span>
        </span>
      {/if}
    </div>
  </div>

  <!-- RIGHT: Action Controls (Consistent macOS spacing) -->
  <div class="mac-titlebar-right window-no-drag">
    <!-- Comments Button -->
    <button class="mac-action-pill discussion-action relative" onclick={onOpenComments} title="Comments on Page · Open discussion">
      <Icon name="message-square" size={14} />
      <span>Discussion</span>
      {#if unreadCommentsCount > 0}
        <span class="mac-badge-counter">{unreadCommentsCount}</span>
      {/if}
    </button>

    <!-- Notion AI Sparkles Button -->
    <button class="mac-icon-btn ai-sparkle" onclick={onOpenAI} title="Notion AI & Agents (⌘J)">
      <Icon name="sparkles" size={14} />
    </button>

    <!-- Quick Search -->
    <button class="mac-icon-btn" onclick={onOpenSearch} title="Quick Search (⌘K)">
      <Icon name="search" size={14} />
    </button>

    <!-- Storage / Drive Popover Anchor -->
    <div class="relative" use:clickOutside={() => (showStorage = false)}>
      <button
        class="mac-icon-btn toolbar-status sync-{syncState}"
        onclick={() => (showStorage = !showStorage)}
        title="Storage: {syncLabel}"
      >
        {#if syncState === 'synced'}
          <Icon name="check" size={14} />
        {:else if syncState === 'syncing'}
          <Icon name="cloud" size={14} />
        {:else if user}
          <Icon name="cloud" size={14} />
        {:else}
          <Icon name="hard-drive" size={14} />
        {/if}
      </button>

      {#if showStorage}
        <div class="mac-popover storage-popover" role="dialog" aria-label="Storage Status">
          <div class="popover-heading">
            <span class="popover-icon">
              <Icon name={user ? 'cloud' : 'hard-drive'} size={16} />
            </span>
            <div class="popover-text">
              <strong>{user ? 'Google Drive Cloud Sync' : 'Local SQLite Storage'}</strong>
              <small>{user ? user.email : 'Zero-latency local engine'}</small>
            </div>
          </div>

          <div class="storage-meter">
            <div class="meter-track">
              <div class="meter-bar" style="width: 100%;"></div>
            </div>
            <div class="meter-stats">
              <span>{syncLabel}</span>
              <span>{currentPage?.pageType === 'database' ? 'Database' : 'Page'}</span>
            </div>
          </div>

          <div class="popover-actions">
            {#if user}
              <button class="popover-btn primary" onclick={() => { showStorage = false; onManualSync(); }}>
                <Icon name="cloud" size={13} />
                <span>Sync to Drive now</span>
              </button>
              <button class="popover-btn danger" onclick={() => { showStorage = false; onGoogleLogout(); }}>
                <Icon name="cloud-off" size={13} />
                <span>Disconnect Account</span>
              </button>
            {:else}
              <button class="popover-btn primary" onclick={() => { showStorage = false; onGoogleSignIn(); }}>
                <Icon name="cloud" size={13} />
                <span>Connect Google Drive</span>
              </button>
              <button class="popover-btn" onclick={() => { showStorage = false; onManualSync(); }}>
                <Icon name="save" size={13} />
                <span>Save Local SQLite</span>
              </button>
            {/if}
            <button class="popover-btn" onclick={() => { showStorage = false; onOpenSettings(); }}>
              <Icon name="settings" size={13} />
              <span>Settings</span>
            </button>
          </div>
        </div>
      {/if}
    </div>

    <!-- More Menu Dropdown (...) with clickOutside -->
    <div class="relative" use:clickOutside={() => (showMoreMenu = false)}>
      <button class="mac-icon-btn" onclick={() => (showMoreMenu = !showMoreMenu)} title="Page Options">
        <Icon name="more-horizontal" size={15} />
      </button>

      {#if showMoreMenu}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <div class="mac-dropdown-menu page-options-dropdown" role="menu" tabindex="-1" aria-label="Page Menu" onclick={(e) => e.stopPropagation()}>
          <div class="menu-group-header">Page Security</div>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onToggleLockPage(); }}>
            <Icon name={currentPage?.isLocked ? 'unlock' : 'lock'} size={13} />
            <span>{currentPage?.isLocked ? 'Unlock Page' : 'Lock Page'}</span>
            <kbd class="menu-kbd">⌘L</kbd>
          </button>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onToggleVerifyPage(); }}>
            <Icon name="shield-check" size={13} />
            <span>{currentPage?.isVerified ? 'Remove Verification' : 'Mark as Verified'}</span>
          </button>

          <div class="dropdown-divider"></div>

          <div class="menu-group-header">Workflows</div>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onOpenCalendar(); }}>
            <Icon name="calendar" size={13} />
            <span>Notion Calendar</span>
          </button>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onOpenAgents(); }}>
            <Icon name="bot" size={13} />
            <span>Autonomous Agents</span>
          </button>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onOpenShare(); }}>
            <Icon name="users" size={13} />
            <span>Share workspace</span>
          </button>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onOpenAuditLog(); }}>
            <Icon name="file-text" size={13} />
            <span>Enterprise Audit Log</span>
          </button>

          <div class="dropdown-divider"></div>

          <div class="menu-group-header">Export</div>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onExportPage('markdown'); }}>
            <Icon name="download" size={13} />
            <span>Export Markdown (.md)</span>
          </button>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onExportPage('json'); }}>
            <Icon name="database" size={13} />
            <span>Export Database (.json)</span>
          </button>

          <div class="dropdown-divider"></div>

          <button class="dropdown-item danger" onclick={() => { showMoreMenu = false; onDeletePage(); }}>
            <Icon name="trash" size={13} />
            <span>Move Page to Trash</span>
          </button>

          <div class="dropdown-divider"></div>

          <div class="menu-group-header">System</div>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onToggleTheme(); }}>
            <Icon name="sun-moon" size={13} />
            <span>Toggle Theme ({theme === 'dark' ? 'Light' : 'Dark'})</span>
          </button>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onOpenSettings(); }}>
            <Icon name="settings" size={13} />
            <span>Preferences…</span>
            <kbd class="menu-kbd">⌘,</kbd>
          </button>
          <button class="dropdown-item" onclick={() => { showMoreMenu = false; onOpenArchitectureGuide(); }}>
            <Icon name="hard-drive" size={13} />
            <span>System architecture</span>
          </button>
        </div>
      {/if}
    </div>

  </div>

</header>
