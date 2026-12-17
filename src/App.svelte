<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import type {
    Page,
    DriveSyncState,
    UserProfile,
    AppSettings,
    Teamspace,
    NotionAgent,
    MeetingNote,
    AuditLogEntry,
    UpdateInfo,
  } from './types';
  import {
    loadLocalPages,
    saveLocalPages,
    loadSettings,
    saveSettings,
    loadTeamspaces,
    saveTeamspaces,
    loadAgents,
    saveAgents,
    loadMeetings,
    saveMeetings,
    loadAuditLogs,
    recordAuditLog,
    getBreadcrumbTrail,
    migratePageAssets,
    DEFAULT_PAGES,
    DEFAULT_ROADMAP_DATABASE,
  } from './lib/storage';
  import { googleSignIn, logout } from './lib/auth';
  import { downloadFromDrive, findDriveWorkspaceFile, shareDriveWorkspace, uploadToDrive } from './lib/driveSync';
  import { tauriControlWindow, tauriGetLaunchWorkspace, tauriGetPages, tauriSavePage, tauriDeletePage, tauriSaveWorkspaceFile } from './lib/tauriBridge';
  import { renderMarkdown } from './lib/markdown';
  import { checkForUpdates, openUpdatePage } from './lib/updater';
  import { createWorkspaceDocument, parseWorkspaceDocument } from './lib/workspaceFile';
  import type { WorkspaceDocument } from './lib/workspaceFile';
  import { convertFileToNote } from './lib/fileToNote';

  import MacOSTitleBar from './components/MacOSTitleBar.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import BlockEditor from './components/BlockEditor.svelte';
  import AIWorkspacePanel from './components/AIWorkspacePanel.svelte';
  import MacOverlayScrollbar from './components/MacOverlayScrollbar.svelte';
  import SearchModal from './components/SearchModal.svelte';
  import FindReplaceBar from './components/FindReplaceBar.svelte';
  import AppContextMenu from './components/AppContextMenu.svelte';
  import SettingsModal from './components/SettingsModal.svelte';
  import DesktopArchitectureModal from './components/DesktopArchitectureModal.svelte';
  import ConfirmationDialog from './components/ConfirmationDialog.svelte';
  import TemplateGallery from './components/TemplateGallery.svelte';
  import DatabaseTemplateGallery from './components/DatabaseTemplateGallery.svelte';
  import type { MuseTemplate } from './lib/templates';

  import AIMeetingNotesModal from './components/ai/AIMeetingNotesModal.svelte';
  import CustomAgentsModal from './components/ai/CustomAgentsModal.svelte';
  import NotionCalendarModal from './components/ecosystem/NotionCalendarModal.svelte';
  import CommentsPanel from './components/collaboration/CommentsPanel.svelte';
  import AuditLogModal from './components/admin/AuditLogModal.svelte';
  import DatabaseAutomationModal from './components/database/DatabaseAutomationModal.svelte';
  import NotionFormModal from './components/database/NotionFormModal.svelte';

  const INITIAL_LOCAL_PAGES = loadLocalPages();
  const LAST_PAGE_KEY = 'muse_last_page_v1';
  const storedPageId = localStorage.getItem(LAST_PAGE_KEY);
  const INITIAL_PAGE_ID =
    INITIAL_LOCAL_PAGES.find((page) => page.id === storedPageId && !page.isTrash)?.id ||
    INITIAL_LOCAL_PAGES.find((page) => !page.isTrash)?.id ||
    'muse-welcome';

  let pages = $state<Page[]>(INITIAL_LOCAL_PAGES);
  let currentPageId = $state<string>(INITIAL_PAGE_ID);
  let openTabIds = $state<string[]>(INITIAL_PAGE_ID ? [INITIAL_PAGE_ID] : []);
  let settings = $state<AppSettings>(loadSettings());
  let resolvedDarkTheme = $state(false);
  let user = $state<UserProfile | null>(null);
  let localAccount = $state<{ id: string; name: string; email?: string; avatar?: string } | null>(
    JSON.parse(localStorage.getItem('muse_local_profile_v1') || 'null')
  );
  let syncState = $state<DriveSyncState>('idle');
  let driveFileId = $state<string | null>(null);
  let lastSyncedTime = $state<string | null>(null);
  let isSidebarCollapsed = $state(false);
  let toast = $state<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);
  let toastTimer: any = null;
  let updateInfo = $state<UpdateInfo | null>(null);
  let updateDismissed = $state(false);
  let workspaceClosed = $state(false);
  let workspaceMenuInput = $state<HTMLInputElement | null>(null);
  let documentMenuInput = $state<HTMLInputElement | null>(null);
  let workspaceFileHandle: any = null;
  let workspaceFileName = $state<string | null>(null);
  let workspaceNativePath: string | null = null;

  // Stores
  let teamspaces = $state<Teamspace[]>(loadTeamspaces());
  let activeTeamspaceId = $state<string | null>(null);
  let agents = $state<NotionAgent[]>(loadAgents());
  let meetings = $state<MeetingNote[]>(loadMeetings());
  let auditLogs = $state<AuditLogEntry[]>(loadAuditLogs());

  // Navigation History
  let navHistory = $state<string[]>([INITIAL_PAGE_ID]);
  let navIndex = $state(0);

  // Modals & Drawers
  let isSearchOpen = $state(false);
  let isFindReplaceOpen = $state(false);
  let isSettingsOpen = $state(false);
  let settingsInitialTab = $state<'appearance' | 'advanced' | 'drive' | 'ai' | 'data' | 'opensource'>('appearance');
  let isArchGuideOpen = $state(false);
  let isTemplateGalleryOpen = $state(false);
  let isDatabaseTemplateGalleryOpen = $state(false);
  let newPageParentId = $state<string | null>(null);
  let newPageTeamspaceId = $state<string | null>(null);

  // Advanced Transformation Modals
  let isAIWorkspaceOpen = $state(false);
  let isMeetingNotesOpen = $state(false);
  let isAgentsOpen = $state(false);
  let canEditorUndo = $state(false);
  let canEditorRedo = $state(false);
  let isCalendarOpen = $state(false);
  let isCommentsOpen = $state(false);
  let isAuditLogOpen = $state(false);
  let isAutomationModalOpen = $state(false);
  let isFormModalOpen = $state(false);

  // Confirmation Dialog State
  let confirmDialog = $state<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  let syncTimer: any = null;
  let localSaveTimer: any = null;
  let localSaveIdle: number | null = null;
  let nativeSaveTimer: any = null;
  let windowCloseInProgress = false;
  let allowWindowClose = false;
  const pendingNativePages = new Map<string, Page>();

  function flushActiveEditor() {
    window.dispatchEvent(new CustomEvent('muse:flush-editor'));
  }

  function flushPendingNativeSaves() {
    if (nativeSaveTimer) clearTimeout(nativeSaveTimer);
    nativeSaveTimer = null;
    const pending = [...pendingNativePages.values()];
    pendingNativePages.clear();
    return Promise.all(pending.map((page) => tauriSavePage(page)));
  }

  function scheduleNativePageSave(page: Page) {
    pendingNativePages.set(page.id, page);
    if (nativeSaveTimer) clearTimeout(nativeSaveTimer);
    nativeSaveTimer = setTimeout(() => void flushPendingNativeSaves(), 800);
  }

  function notify(message: string, type: 'info' | 'success' | 'error' = 'info') {
    if (toastTimer) clearTimeout(toastTimer);
    toast = { message, type };
    toastTimer = setTimeout(() => (toast = null), 4200);
  }

  async function openCalendar() {
    // Close competing overlays first and remount the calendar so every entry
    // point behaves identically, including repeated opens in WebView2.
    isSearchOpen = false;
    isSettingsOpen = false;
    isArchGuideOpen = false;
    isTemplateGalleryOpen = false;
    isDatabaseTemplateGalleryOpen = false;
    isAIWorkspaceOpen = false;
    isMeetingNotesOpen = false;
    isAgentsOpen = false;
    isCommentsOpen = false;
    isAuditLogOpen = false;
    isAutomationModalOpen = false;
    isFormModalOpen = false;
    isCalendarOpen = false;
    await tick();
    isCalendarOpen = true;
  }

  function addAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) {
    auditLogs = recordAuditLog(entry);
  }

  function openPage(id: string) {
    if (!pages.some((page) => page.id === id && !page.isTrash)) return;
    currentPageId = id;
    workspaceClosed = false;
    if (!openTabIds.includes(id)) {
      openTabIds = [...openTabIds, id];
    }
    const next = navHistory.slice(0, navIndex + 1);
    next.push(id);
    navHistory = next;
    navIndex = next.length - 1;
  }

  function handleNavigateBack() {
    if (navIndex > 0) {
      navIndex -= 1;
      currentPageId = navHistory[navIndex];
    }
  }

  function handleNavigateForward() {
    if (navIndex < navHistory.length - 1) {
      navIndex += 1;
      currentPageId = navHistory[navIndex];
    }
  }

  // Keyboard Shortcuts
  function handleGlobalKeydown(e: KeyboardEvent) {
    const isCmdOrCtrl = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (isCmdOrCtrl && key === 'n') {
      e.preventDefault();
      handleCreatePage(null, 'document', activeTeamspaceId);
    } else if (isCmdOrCtrl && key === 'o') {
      e.preventDefault();
      documentMenuInput?.click();
    } else if (isCmdOrCtrl && e.shiftKey && key === 's') {
      e.preventDefault();
      void handleSaveFileAs();
    } else if (isCmdOrCtrl && key === 's') {
      e.preventDefault();
      void handleSaveWorkspace();
    } else if (isCmdOrCtrl && key === 'k') {
      e.preventDefault();
      isSearchOpen = true;
    } else if (isCmdOrCtrl && (key === 'f' || key === 'h')) {
      e.preventDefault();
      isFindReplaceOpen = true;
    } else if (isCmdOrCtrl && key === 'j') {
      e.preventDefault();
      isAIWorkspaceOpen = !isAIWorkspaceOpen;
    } else if (isCmdOrCtrl && e.key === ',') {
      e.preventDefault();
      isSettingsOpen = true;
    } else if (isCmdOrCtrl && e.key === '\\') {
      e.preventDefault();
      isSidebarCollapsed = !isSidebarCollapsed;
    } else if (isCmdOrCtrl && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      handleToggleLockPage();
    } else if (isCmdOrCtrl && e.altKey && e.key === '0') {
      e.preventDefault();
      settings = { ...settings, customCss: '', sidebarWidth: 260, editorMaxWidth: 820, editorFontSize: 15, workspaceBackground: '', editorBackground: '', aiPanelWidth: 380, cornerRadius: 18, blurStrength: 32 };
      saveSettings(settings);
      notify('Custom UI overrides were reset.', 'info');
    }
  }

  // The edited page is persisted to SQLite by handleUpdatePage. Keep the
  // workspace snapshot in localStorage without rewriting every SQLite row.
  $effect(() => {
    pages;
    if (localSaveTimer) clearTimeout(localSaveTimer);
    if (localSaveIdle !== null && 'cancelIdleCallback' in window) (window as any).cancelIdleCallback(localSaveIdle);
    localSaveTimer = setTimeout(() => {
      const persist = () => {
        localSaveIdle = null;
        saveLocalPages(pages, 'local', false);
      };
      if ('requestIdleCallback' in window) localSaveIdle = (window as any).requestIdleCallback(persist, { timeout: 1400 });
      else persist();
    }, 300);
  });

  $effect(() => {
    if (currentPageId) localStorage.setItem(LAST_PAGE_KEY, currentPageId);
  });

  // Apply theme & glass tokens
  $effect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
    const customEditorColor = settings.editorBackground.trim();
    let editorSurfaceIsDark = dark;
    const hexMatch = customEditorColor.match(/^#([\da-f]{6})$/i);
    if (hexMatch) {
      const channels = [0, 2, 4].map((offset) => parseInt(hexMatch[1].slice(offset, offset + 2), 16) / 255);
      const [red, green, blue] = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
      editorSurfaceIsDark = (0.2126 * red + 0.7152 * green + 0.0722 * blue) < 0.42;
    }
    resolvedDarkTheme = dark;
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.editorSurface = editorSurfaceIsDark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    document.documentElement.style.setProperty('--accent', settings.accentColor);
    document.documentElement.style.setProperty('--glass-opacity', String(settings.glassOpacity));
    document.documentElement.style.setProperty('--font-scale', String(settings.fontScale));
    document.documentElement.style.setProperty('--editor-font-size', `${settings.editorFontSize}px`);
    if (settings.workspaceBackground) document.documentElement.style.setProperty('--workspace-custom-bg', settings.workspaceBackground);
    else document.documentElement.style.removeProperty('--workspace-custom-bg');
    if (settings.editorBackground) document.documentElement.style.setProperty('--editor-custom-bg', settings.editorBackground);
    else document.documentElement.style.removeProperty('--editor-custom-bg');
    document.documentElement.toggleAttribute('data-custom-workspace-bg', Boolean(settings.workspaceBackground));
    document.documentElement.toggleAttribute('data-custom-editor-bg', Boolean(settings.editorBackground));
    document.documentElement.style.setProperty('--sidebar-width', `${settings.sidebarWidth}px`);
    document.documentElement.style.setProperty('--editor-max-width', `${settings.editorMaxWidth}px`);
    document.documentElement.style.setProperty('--ai-panel-width', `${settings.aiPanelWidth}px`);
    document.documentElement.style.setProperty('--panel-radius', `${settings.cornerRadius}px`);
    document.documentElement.style.setProperty('--user-blur', `${settings.blurStrength}px`);
    document.documentElement.dataset.density = settings.density;
    document.documentElement.dataset.effects = settings.effectsMode;
    document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion);
    let customStyle = document.getElementById('muse-custom-css') as HTMLStyleElement | null;
    if (!customStyle) {
      customStyle = document.createElement('style');
      customStyle.id = 'muse-custom-css';
      document.head.appendChild(customStyle);
    }
    customStyle.textContent = settings.customCss || '';
  });

  onMount(() => {
    document.documentElement.classList.add('effects-ready');
    const onBlur = () => document.documentElement.classList.add('window-inactive');
    const onFocus = () => document.documentElement.classList.remove('window-inactive');
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    const onLocalProfileUpdated = () => {
      localAccount = JSON.parse(localStorage.getItem('muse_local_profile_v1') || 'null');
    };
    window.addEventListener('muse:local-profile-updated', onLocalProfileUpdated);
    const onVisibilityChange = () => {
      if (document.hidden) {
        flushActiveEditor();
        saveLocalPages(pages, 'local', false);
        void flushPendingNativeSaves();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    let unlistenCloseRequested: (() => void) | null = null;
    void import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
      if (!('__TAURI_INTERNALS__' in window || '__TAURI__' in window)) return;
      unlistenCloseRequested = await getCurrentWindow().onCloseRequested(async (event) => {
        if (allowWindowClose) return;
        event.preventDefault();
        await handleRequestWindowClose();
      });
    }).catch((error) => console.warn('Unable to install the safe-close handler:', error));
    // Resolve the launch file before hydrating SQLite. Running both requests in
    // parallel allowed a large .muse import and native hydration to race, which
    // could leave the canvas showing an unrelated or unavailable page.
    void (async () => {
      try {
        const launchWorkspace = await tauriGetLaunchWorkspace();
        if (launchWorkspace) {
          const imported = parseWorkspaceDocument(JSON.parse(launchWorkspace.content));
          handleImportLocalWorkspace(imported);
          workspaceNativePath = launchWorkspace.path;
          workspaceFileName = launchWorkspace.name;
          workspaceFileHandle = null;
          notify(`Opened ${launchWorkspace.name}.`, 'success');
          return;
        }
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Unable to open the workspace file.', 'error');
      }

      // Hydrate native workspaces from SQLite. Older rows did not contain
      // databaseConfig, so retain the local copy once and immediately migrate it
      // into SQLite rather than making calendar events disappear.
      try {
        const nativePages = await tauriGetPages();
        if (!nativePages?.length) {
          pages.forEach((page) => void tauriSavePage(page));
          return;
        }
        const localById = new Map(pages.map((page) => [page.id, page]));
        const nativeById = new Map(nativePages.map((page) => [page.id, page]));
        const merged = nativePages.map((nativePage) => {
          const localPage = localById.get(nativePage.id);
          const localIsNewer = localPage && Number(localPage.updatedAt || 0) > Number(nativePage.updatedAt || 0);
          if (localIsNewer) {
            return {
              ...nativePage,
              ...localPage,
              databaseConfig: localPage.databaseConfig ?? nativePage.databaseConfig,
            } as Page;
          }
          return {
            ...localPage,
            ...nativePage,
            databaseConfig: nativePage.databaseConfig ?? localPage?.databaseConfig,
          } as Page;
        });
        for (const localPage of pages) {
          if (!nativeById.has(localPage.id)) merged.push(localPage);
        }
        pages = restoreWelcomePage(migratePageAssets(merged));
        const selected = selectWorkspaceLandingPage(pages);
        if (selected) {
          currentPageId = selected.id;
          activeTeamspaceId = selected.teamspaceId || null;
          openTabIds = [selected.id];
          navHistory = [selected.id];
          navIndex = 0;
        }
        saveLocalPages(pages, 'local', false);
        pages.forEach((page) => void tauriSavePage(page));
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Unable to load the local workspace database.', 'error');
      }
    })();
    if (settings.autoCheckUpdates && settings.updateRepository) {
      void checkForUpdates(settings.updateRepository)
        .then((info) => { updateInfo = info; })
        .catch((error) => console.warn('Muse update check:', error));
    }
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('muse:local-profile-updated', onLocalProfileUpdated);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unlistenCloseRequested?.();
    };
  });

  onDestroy(() => {
    if (syncTimer) clearTimeout(syncTimer);
    if (localSaveTimer) clearTimeout(localSaveTimer);
    if (localSaveIdle !== null && 'cancelIdleCallback' in window) (window as any).cancelIdleCallback(localSaveIdle);
    if (nativeSaveTimer) clearTimeout(nativeSaveTimer);
    flushActiveEditor();
    saveLocalPages(pages, 'local', false);
    void flushPendingNativeSaves();
    if (toastTimer) clearTimeout(toastTimer);
  });

  function triggerDebouncedDriveSync(latestPages: Page[]) {
    if (!user || !settings.autoSyncToDrive) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncState = 'syncing';
    syncTimer = setTimeout(async () => {
      try {
        const result = await uploadToDrive(latestPages, teamspaces, driveFileId);
        if (result?.id) {
          driveFileId = result.id;
          lastSyncedTime = new Date().toISOString();
          syncState = 'synced';
        }
      } catch (err) {
        console.error('Drive auto-sync failed:', err);
        syncState = 'error';
      }
    }, Math.max(5, settings.syncIntervalSeconds) * 1000);
  }

  function handleUpdatePage(updatedFields: Partial<Page>) {
    pages = pages.map((p) => {
      if (p.id === (updatedFields.id || currentPageId)) {
        const updated = { ...p, ...updatedFields };
        scheduleNativePageSave(updated);
        return updated;
      }
      return p;
    });
    triggerDebouncedDriveSync(pages);
  }

  function handleCreatePage(parentId: string | null = null, type: 'document' | 'database' = 'document', teamspaceId: string | null = null) {
    workspaceClosed = false;
    newPageTeamspaceId = parentId ? (pages.find((page) => page.id === parentId)?.teamspaceId || null) : teamspaceId;
    if (type === 'database') {
      newPageParentId = parentId;
      isDatabaseTemplateGalleryOpen = true;
      return;
    }

    newPageParentId = parentId;
    isTemplateGalleryOpen = true;
  }

  function createDatabaseFromPreset(preset: 'blank' | 'roadmap' | 'tasks') {
    const config = structuredClone(DEFAULT_ROADMAP_DATABASE);
    if (preset === 'blank') config.records = [];
    if (preset === 'tasks') {
      config.records = [];
      config.views = config.views.filter((view) => view.type === 'table' || view.type === 'board');
      config.currentViewId = config.views[0]?.id;
    }
    const names = { blank: 'Untitled Database', tasks: 'Task Tracker', roadmap: 'Product Roadmap' };
    const newPage: Page = {
      id: `db-${Date.now()}`, title: names[preset], icon: '📊', parentId: newPageParentId,
      teamspaceId: newPageTeamspaceId, content: '', pageType: 'database', databaseConfig: config, createdAt: Date.now(), updatedAt: Date.now(),
    };
    pages = [...pages, newPage];
    void tauriSavePage(newPage);
    isDatabaseTemplateGalleryOpen = false;
    openPage(newPage.id);
    addAuditLog({ action: 'DATABASE_CREATED', user: 'You', target: newPage.title, details: `Created ${preset} database` });
    notify(`${newPage.title} created.`, 'success');
  }

  function createPageFromTemplate(template: MuseTemplate) {
    const newId = `page-${Date.now()}`;
    const newPage: Page = {
      id: newId,
      title: template.id === 'blank' ? 'Untitled' : template.name,
      icon: template.icon,
      coverImage: template.coverImage,
      parentId: newPageParentId,
      teamspaceId: newPageTeamspaceId,
      content: template.content,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    pages = [...pages, newPage];
    void tauriSavePage(newPage);
    openPage(newId);
    isTemplateGalleryOpen = false;
    addAuditLog({
      action: 'PAGE_CREATED',
      user: 'You',
      target: newPage.title,
      details: `Created from template "${template.name}"`,
    });
  }

  function handleDuplicatePage(id: string) {
    const source = pages.find((p) => p.id === id);
    if (!source) return;

    const newId = `page-${Date.now()}`;
    const copy: Page = {
      ...source,
      id: newId,
      title: `${source.title} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    pages = [...pages, copy];
    void tauriSavePage(copy);
    openPage(newId);
    notify('Page duplicated.', 'info');
  }

  function handleCreateAINote(title: string, markdown: string) {
    const newPage: Page = {
      id: `ai-note-${Date.now()}`,
      title,
      icon: '📝',
      parentId: null,
      content: renderMarkdown(markdown),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    pages = [...pages, newPage];
    void tauriSavePage(newPage);
    openPage(newPage.id);
    addAuditLog({ action: 'AI_FILE_NOTE_CREATED', user: 'You', target: title });
  }

  function handleCloseTab(id: string) {
    const index = openTabIds.indexOf(id);
    openTabIds = openTabIds.filter((tabId) => tabId !== id);
    if (currentPageId !== id) return;
    const nextId = openTabIds[Math.min(index, openTabIds.length - 1)] || activePages.find((page) => page.id !== id)?.id;
    if (nextId) currentPageId = nextId;
  }

  function handleReorderTabs(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    const next = [...openTabIds];
    const sourceIndex = next.indexOf(sourceId);
    const targetIndex = next.indexOf(targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const [moved] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, moved);
    openTabIds = next;
  }

  function handleDeletePage(id: string) {
    const ids = new Set<string>([id]);
    let foundChild = true;
    while (foundChild) {
      foundChild = false;
      for (const page of pages) {
        if (page.parentId && ids.has(page.parentId) && !ids.has(page.id)) {
          ids.add(page.id);
          foundChild = true;
        }
      }
    }
    const changed: Page[] = [];
    pages = pages.map((p) => {
      if (!ids.has(p.id)) return p;
      const updated = { ...p, isTrash: true, updatedAt: Date.now() };
      changed.push(updated);
      return updated;
    });
    changed.forEach((page) => void tauriSavePage(page));
    openTabIds = openTabIds.filter((tabId) => !ids.has(tabId));
    navHistory = navHistory.filter((pageId) => !ids.has(pageId));
    navIndex = Math.max(0, navHistory.length - 1);
    if (ids.has(currentPageId)) {
      const fallback = pages.find((page) => !page.isTrash);
      if (fallback) {
        currentPageId = fallback.id;
        if (!openTabIds.includes(fallback.id)) openTabIds = [...openTabIds, fallback.id];
      }
    }
    addAuditLog({ action: 'PAGE_TRASHED', user: 'You', target: changed[0]?.title || id });
    notify('Page moved to trash.', 'info');
  }

  function handleRestorePage(id: string) {
    const restored = pages.find((p) => p.id === id);
    pages = pages.map((p) => {
      if (p.id !== id) return p;
      const updated = { ...p, isTrash: false, updatedAt: Date.now() };
      void tauriSavePage(updated);
      return updated;
    });
    if (restored) addAuditLog({ action: 'PAGE_RESTORED', user: 'You', target: restored.title });
    notify('Page restored from trash.', 'success');
  }

  function handlePermanentDeletePage(id: string) {
    confirmDialog = {
      isOpen: true,
      title: 'Delete page permanently?',
      message: 'This cannot be undone. Nested pages will also be removed.',
      onConfirm: () => {
        const ids = new Set<string>([id]);
        let foundChild = true;
        while (foundChild) {
          foundChild = false;
          for (const page of pages) {
            if (page.parentId && ids.has(page.parentId) && !ids.has(page.id)) {
              ids.add(page.id);
              foundChild = true;
            }
          }
        }
        const deletedTitle = pages.find((p) => p.id === id)?.title || id;
        pages = pages.filter((p) => !ids.has(p.id));
        ids.forEach((pageId) => void tauriDeletePage(pageId));
        openTabIds = openTabIds.filter((tabId) => !ids.has(tabId));
        navHistory = navHistory.filter((pageId) => !ids.has(pageId));
        navIndex = Math.max(0, navHistory.length - 1);
        const fallback = pages.find((p) => !p.isTrash);
        if (fallback && ids.has(currentPageId)) currentPageId = fallback.id;
        addAuditLog({ action: 'PAGE_DELETED', user: 'You', target: deletedTitle });
        confirmDialog = { ...confirmDialog, isOpen: false };
        notify('Page permanently deleted.', 'info');
      },
    };
  }

  function handleToggleLockPage() {
    const cur = pages.find((p) => p.id === currentPageId);
    if (!cur) return;
    const nextLocked = !cur.isLocked;
    handleUpdatePage({ isLocked: nextLocked });
    notify(nextLocked ? 'Page locked. Edits disabled.' : 'Page unlocked.', 'info');
    addAuditLog({ action: nextLocked ? 'PAGE_LOCKED' : 'PAGE_UNLOCKED', user: 'You', target: cur.title });
  }

  function handleToggleVerifyPage() {
    const cur = pages.find((p) => p.id === currentPageId);
    if (!cur) return;
    const nextVerified = !cur.isVerified;
    handleUpdatePage({
      isVerified: nextVerified,
      verifiedBy: nextVerified ? 'Admin Lead' : undefined,
      verifiedAt: nextVerified ? Date.now() : undefined,
    });
    notify(nextVerified ? 'Marked as Verified official document!' : 'Verification removed.', 'success');
    addAuditLog({
      action: nextVerified ? 'PAGE_VERIFIED' : 'PAGE_UNVERIFIED',
      user: 'Admin Lead',
      target: cur.title,
    });
  }

  function handleExportPage(format: 'markdown' | 'json') {
    const cur = pages.find((p) => p.id === currentPageId);
    if (!cur) return;

    let contentStr = '';
    let mimeType = 'text/plain';
    let ext = 'md';

    if (format === 'markdown') {
      ext = 'md';
      mimeType = 'text/markdown';
      if (cur.pageType === 'database' && cur.databaseConfig) {
        const db = cur.databaseConfig;
        let md = `# ${cur.icon || '📊'} ${cur.title}\n\n`;
        md += `*Exported from Muse on ${new Date().toLocaleDateString()}*\n\n`;
        md += `| Task | Status | Priority | Assignee | Timeline | Progress |\n`;
        md += `| :--- | :--- | :--- | :--- | :--- | :--- |\n`;
        db.records.forEach((rec) => {
          const title = rec.values['prop-title'] || 'Untitled';
          const status = rec.values['prop-status'] || 'To Do';
          const priority = rec.values['prop-priority'] || 'Normal';
          const assignee = rec.values['prop-assignee'] || 'Unassigned';
          const date = rec.values['prop-date'] || '-';
          const progress = `${rec.values['prop-progress'] || 0}%`;
          md += `| ${title} | ${status} | ${priority} | ${assignee} | ${date} | ${progress} |\n`;
        });
        contentStr = md;
      } else {
        let md = `# ${cur.icon || '📄'} ${cur.title}\n\n`;
        let text = cur.content || '';
        text = text
          .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '\n# $1\n')
          .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '\n## $1\n')
          .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '\n### $1\n')
          .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
          .replace(/<blockquote[^>]*>(.*?)<\/blockquote>/gi, '\n> $1\n')
          .replace(/<code[^>]*>(.*?)<\/code>/gi, '`$1`')
          .replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, '\n```\n$1\n```\n')
          .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n\n')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<hr\s*\/?>/gi, '\n---\n')
          .replace(/<[^>]+>/g, '');
        md += text.trim();
        contentStr = md;
      }
    } else {
      contentStr = JSON.stringify(cur, null, 2);
      mimeType = 'application/json';
      ext = 'json';
    }

    const blob = new Blob([contentStr], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cur.title.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}.${ext}`;
    a.click();
    URL.revokeObjectURL(a);
    notify(`Exported "${cur.title}" as ${format.toUpperCase()}`, 'success');
  }

  async function handleGoogleSignIn() {
    try {
      const res = await googleSignIn(settings.googleOAuthClientId);
      user = res.profile;
      notify(`Connected to Google Drive as ${res.profile.email}`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Google sign-in cancelled.', 'error');
    }
  }

  async function handleGoogleLogout() {
    await logout();
    user = null;
    notify('Disconnected from Google Drive.', 'info');
  }

  async function handleManualSync() {
    if (!user) {
      saveLocalPages(pages, 'local');
      notify('Local SQLite database saved.', 'success');
      return;
    }
    syncState = 'syncing';
    try {
      const res = await uploadToDrive(pages, teamspaces, driveFileId);
      if (res?.id) driveFileId = res.id;
      syncState = 'synced';
      notify('Workspace synced to Google Drive!', 'success');
    } catch {
      syncState = 'error';
      notify('Sync failed. Please check network.', 'error');
    }
  }

  async function handleShareWorkspace(email: string) {
    if (!user) throw new Error('Connect Google Drive before sharing this workspace.');
    syncState = 'syncing';
    const uploaded = await uploadToDrive(pages, teamspaces, driveFileId);
    driveFileId = uploaded.id;
    await shareDriveWorkspace(uploaded.id, email);
    lastSyncedTime = new Date().toISOString();
    syncState = 'synced';
    addAuditLog({ action: 'WORKSPACE_SHARED', user: user.displayName || user.email, target: email });
    notify(`Workspace shared with ${email}.`, 'success');
  }

  function handleReorderPages(sourceId: string, targetId: string, placement: 'before' | 'inside' | 'after' = 'before') {
    if (sourceId === targetId) return;
    const sourcePage = pages.find((page) => page.id === sourceId);
    const target = pages.find((page) => page.id === targetId);
    if (!sourcePage || !target) return;
    let ancestorId: string | null = target.id;
    while (ancestorId) {
      if (ancestorId === sourceId) return;
      ancestorId = pages.find((page) => page.id === ancestorId)?.parentId || null;
    }
    const reordered = [...pages];
    const sourceIndex = reordered.findIndex((page) => page.id === sourceId);
    const [removedPage] = reordered.splice(sourceIndex, 1);
    const targetIndex = reordered.findIndex((page) => page.id === targetId);
    const moved = {
      ...removedPage,
      parentId: placement === 'inside' ? target.id : target.parentId,
      teamspaceId: target.teamspaceId || null,
      updatedAt: Date.now(),
    };
    const insertIndex = Math.max(0, Math.min(targetIndex + (placement === 'after' ? 1 : 0), reordered.length));
    reordered.splice(insertIndex, 0, moved);
    pages = reordered;
    void tauriSavePage(moved);
    saveLocalPages(pages, 'local');
    notify(`Moved "${sourcePage.title || 'Untitled'}" ${placement} "${target.title || 'Untitled'}".`, 'info');
  }

  function handleMovePageToTeamspace(pageId: string, teamspaceId: string | null) {
    const page = pages.find((item) => item.id === pageId);
    if (!page) return;
    const changedIds = new Set([pageId]);
    let added = true;
    while (added) {
      added = false;
      for (const item of pages) {
        if (item.parentId && changedIds.has(item.parentId) && !changedIds.has(item.id)) {
          changedIds.add(item.id);
          added = true;
        }
      }
    }
    const changed: Page[] = [];
    pages = pages.map((item) => {
      if (!changedIds.has(item.id)) return item;
      const updated = { ...item, teamspaceId, parentId: item.id === pageId ? null : item.parentId, updatedAt: Date.now() };
      changed.push(updated);
      return updated;
    });
    changed.forEach((item) => void tauriSavePage(item));
    notify(teamspaceId ? 'Page moved to teamspace.' : 'Page moved to private pages.', 'success');
  }

  function handleCreateTeamspace(name: string, icon: string) {
    const teamspace: Teamspace = {
      id: `ts-${crypto.randomUUID()}`,
      name,
      icon: icon || '🏢',
      description: `${name} teamspace`,
      access: 'open',
      memberCount: 1,
    };
    teamspaces = [...teamspaces, teamspace];
    activeTeamspaceId = teamspace.id;
    saveTeamspaces(teamspaces);
    triggerDebouncedDriveSync(pages);
    notify(`Teamspace “${name}” created.`, 'success');
  }

  function handleUpdateTeamspace(teamspaceId: string, name: string, icon: string) {
    const current = teamspaces.find((item) => item.id === teamspaceId);
    if (!current) return;
    const cleanName = name.trim() || current.name;
    teamspaces = teamspaces.map((item) => item.id === teamspaceId
      ? { ...item, name: cleanName, icon: icon || item.icon || '🏢' }
      : item
    );
    saveTeamspaces(teamspaces);
    triggerDebouncedDriveSync(pages);
    notify(`Teamspace “${cleanName}” updated.`, 'success');
  }

  function handleDeleteTeamspace(teamspaceId: string) {
    const teamspace = teamspaces.find((item) => item.id === teamspaceId);
    if (!teamspace) return;
    const changed: Page[] = [];
    pages = pages.map((page) => {
      if (page.teamspaceId !== teamspaceId) return page;
      const updated = { ...page, teamspaceId: null, updatedAt: Date.now() };
      changed.push(updated);
      return updated;
    });
    changed.forEach((page) => void tauriSavePage(page));
    teamspaces = teamspaces.filter((item) => item.id !== teamspaceId);
    if (activeTeamspaceId === teamspaceId) activeTeamspaceId = null;
    saveTeamspaces(teamspaces);
    triggerDebouncedDriveSync(pages);
    notify(`Teamspace “${teamspace.name}” deleted. Its pages are now private.`, 'info');
  }

  function handleCalendarRecordDate(pageId: string, recordId: string, propertyId: string, date: string) {
    const databasePage = pages.find((page) => page.id === pageId);
    const config = databasePage?.databaseConfig;
    if (!databasePage || !config) return;
    const records = config.records.map((record) => {
      if (record.id !== recordId) return record;
      const previous = String(record.values[propertyId] || '');
      const dates = [...previous.matchAll(/\d{4}-\d{2}-\d{2}/g)].map((match) => match[0]);
      let replacementIndex = 0;
      let shiftedEnd = '';
      if (dates.length > 1) {
        const duration = Date.parse(`${dates[1]}T00:00:00Z`) - Date.parse(`${dates[0]}T00:00:00Z`);
        const end = new Date(Date.parse(`${date}T00:00:00Z`) + Math.max(0, duration));
        shiftedEnd = end.toISOString().slice(0, 10);
      }
      const nextDate = dates.length
        ? previous.replace(/\d{4}-\d{2}-\d{2}/g, () => replacementIndex++ === 0 ? date : shiftedEnd || date)
        : date;
      return { ...record, values: { ...record.values, [propertyId]: nextDate }, updatedAt: Date.now() };
    });
    handleUpdatePage({ id: pageId, databaseConfig: { ...config, records }, updatedAt: Date.now() });
    notify('Calendar date updated in the database.', 'success');
  }

  function handleCreateCalendarRecord(pageId: string, values: Record<string, unknown>) {
    const databasePage = pages.find((page) => page.id === pageId);
    const config = databasePage?.databaseConfig;
    if (!databasePage || !config) return;
    const now = Date.now();
    const record = { id: `rec-${now}-${crypto.randomUUID().slice(0, 8)}`, values, createdAt: now, updatedAt: now };
    handleUpdatePage({ id: pageId, databaseConfig: { ...config, records: [record, ...config.records] }, updatedAt: now });
    notify('Calendar event created and saved to SQLite.', 'success');
  }

  function handleUpdateCalendarRecord(pageId: string, recordId: string, values: Record<string, unknown>) {
    const databasePage = pages.find((page) => page.id === pageId);
    const config = databasePage?.databaseConfig;
    if (!databasePage || !config) return;
    const records = config.records.map((record) => record.id === recordId
      ? { ...record, values: { ...values }, updatedAt: Date.now() }
      : record);
    handleUpdatePage({ id: pageId, databaseConfig: { ...config, records }, updatedAt: Date.now() });
    notify('Calendar event updated in SQLite.', 'success');
  }

  function handleDeleteCalendarRecord(pageId: string, recordId: string) {
    const databasePage = pages.find((page) => page.id === pageId);
    const config = databasePage?.databaseConfig;
    if (!databasePage || !config) return;
    handleUpdatePage({ id: pageId, databaseConfig: { ...config, records: config.records.filter((record) => record.id !== recordId) }, updatedAt: Date.now() });
    notify('Calendar event deleted from the database.', 'info');
  }

  function editorCommand(command: 'undo' | 'redo') {
    window.dispatchEvent(new CustomEvent('muse:editor-command', { detail: command }));
  }

  async function handlePullFromDrive() {
    if (!user) {
      notify('Connect a Google account before pulling from Drive.', 'error');
      return;
    }

    confirmDialog = {
      isOpen: true,
      title: 'Replace local workspace?',
      message: 'This will replace local pages with the latest Muse workspace stored in Google Drive.',
      onConfirm: async () => {
        confirmDialog = { ...confirmDialog, isOpen: false };
        syncState = 'syncing';
        try {
          const file = driveFileId
            ? { id: driveFileId, name: 'muse_workspace_db.json' }
            : await findDriveWorkspaceFile();
          if (!file) throw new Error('No Muse workspace backup was found in Google Drive.');
          const downloaded = await downloadFromDrive(file.id);
          if (!downloaded.pages.length) {
            throw new Error('The Drive backup does not contain any valid pages.');
          }
          pages = downloaded.pages;
          if (downloaded.teamspaces.length) {
            teamspaces = downloaded.teamspaces;
            saveTeamspaces(teamspaces);
          }
          driveFileId = file.id;
          currentPageId = downloaded.pages.find((page) => !page.isTrash)?.id || downloaded.pages[0].id;
          openTabIds = [currentPageId];
          navHistory = [currentPageId];
          navIndex = 0;
          lastSyncedTime = new Date().toISOString();
          saveLocalPages(downloaded.pages, 'local');
          syncState = 'synced';
          addAuditLog({ action: 'WORKSPACE_RESTORED_DRIVE', user: user.displayName || user.email || 'You', target: file.name });
          notify(`Restored ${downloaded.pages.length} pages from Google Drive.`, 'success');
        } catch (err: any) {
          syncState = 'error';
          notify(err?.message || 'Unable to pull workspace from Google Drive.', 'error');
        }
      },
    };
  }

  function handleResetWorkspace() {
    confirmDialog = {
      isOpen: true,
      title: 'Reset the workspace?',
      message: 'All local page changes will be replaced by the original starter workspace.',
      onConfirm: () => {
        pages = migratePageAssets(structuredClone(DEFAULT_PAGES));
        currentPageId = pages[0]?.id || '';
        openTabIds = currentPageId ? [currentPageId] : [];
        navHistory = currentPageId ? [currentPageId] : [];
        navIndex = 0;
        saveLocalPages(pages, 'local');
        addAuditLog({ action: 'WORKSPACE_RESET', user: 'You', target: 'Local workspace' });
        confirmDialog = { ...confirmDialog, isOpen: false };
        notify('Workspace reset to defaults.', 'success');
      },
    };
  }

  function selectWorkspaceLandingPage(workspacePages: Page[]) {
    const available = workspacePages.filter((page) => !page.isTrash);
    const welcome = available.find((page) => page.id === 'muse-welcome');
    if (welcome) return welcome;
    const previousId = localStorage.getItem(LAST_PAGE_KEY);
    const previous = available.find((page) => page.id === previousId);
    if (previous && (previous.content?.length || 0) <= 250_000) return previous;
    return available.find((page) => page.parentId === null && (page.content?.length || 0) <= 250_000)
      || available.find((page) => (page.content?.length || 0) <= 250_000)
      || available[0];
  }

  function restoreWelcomePage(workspacePages: Page[]) {
    return workspacePages.map((page) => page.id === 'muse-welcome' && page.isTrash
      ? { ...page, isTrash: false, deletedAt: undefined }
      : page);
  }

  function handleImportLocalWorkspace(imported: Pick<WorkspaceDocument, 'pages' | 'teamspaces'>) {
    const valid = imported.pages.filter((page) => page && typeof page.id === 'string' && typeof page.title === 'string');
    if (!valid.length) { notify('The selected file has no valid pages.', 'error'); return; }
    pages = restoreWelcomePage(migratePageAssets(valid));
    workspaceClosed = false;
    if (imported.teamspaces.length) {
      teamspaces = imported.teamspaces;
      saveTeamspaces(teamspaces);
    }
    const selected = selectWorkspaceLandingPage(pages) || pages[0];
    currentPageId = selected.id;
    activeTeamspaceId = selected.teamspaceId || null;
    openTabIds = [currentPageId];
    navHistory = [currentPageId];
    navIndex = 0;
    saveLocalPages(pages, 'local');
    notify(`Imported ${pages.length} pages into the local workspace.`, 'success');
  }

  async function saveAsFile(content: string, suggestedName: string, mimeType: string, extension: string, description: string) {
    const picker = (window as any).showSaveFilePicker as undefined | ((options: any) => Promise<any>);
    if (picker) {
      try {
        const handle = await picker({
          suggestedName,
          types: [{ description, accept: { [mimeType]: [extension] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        return true;
      } catch (error: any) {
        if (error?.name === 'AbortError') return false;
        console.warn('Native save picker unavailable, using download fallback.', error);
      }
    }
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = suggestedName;
    anchor.click();
    URL.revokeObjectURL(url);
    return true;
  }

  function pageToMarkdown(cur: Page) {
    if (cur.pageType === 'database' && cur.databaseConfig) {
      const db = cur.databaseConfig;
      let md = `# ${cur.icon || '📊'} ${cur.title}\n\n`;
      md += `*Exported from Muse on ${new Date().toLocaleDateString()}*\n\n`;
      md += '| Task | Status | Priority | Assignee | Timeline | Progress |\n';
      md += '| :--- | :--- | :--- | :--- | :--- | :--- |\n';
      db.records.forEach((rec) => {
        md += `| ${rec.values['prop-title'] || 'Untitled'} | ${rec.values['prop-status'] || 'To Do'} | ${rec.values['prop-priority'] || 'Normal'} | ${rec.values['prop-assignee'] || 'Unassigned'} | ${rec.values['prop-date'] || '-'} | ${rec.values['prop-progress'] || 0}% |\n`;
      });
      return md;
    }
    let text = cur.content || '';
    text = text
      .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '\n# $1\n')
      .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '\n## $1\n')
      .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '\n### $1\n')
      .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
      .replace(/<blockquote[^>]*>(.*?)<\/blockquote>/gi, '\n> $1\n')
      .replace(/<code[^>]*>(.*?)<\/code>/gi, '`$1`')
      .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<hr\s*\/?>/gi, '\n---\n')
      .replace(/<img[^>]*src=["']([^"']*)["'][^>]*alt=["']([^"']*)["'][^>]*>/gi, '![$2]($1)\n')
      .replace(/<[^>]+>/g, '');
    return `# ${cur.icon || '📄'} ${cur.title}\n\n${text.trim()}`;
  }

  async function persistWorkspaceState() {
    flushActiveEditor();
    saveLocalPages(pages, 'local', false);
    saveTeamspaces(teamspaces);
    pendingNativePages.clear();
    await Promise.all(pages.map((page) => tauriSavePage(page)));
  }

  async function handleRequestWindowClose() {
    if (windowCloseInProgress) return;
    windowCloseInProgress = true;
    try {
      await persistWorkspaceState();
      allowWindowClose = true;
      await tauriControlWindow('close');
    } catch (error) {
      windowCloseInProgress = false;
      notify(error instanceof Error ? error.message : 'Unable to save before closing.', 'error');
    }
  }

  async function handleSaveWorkspace(forceSaveAs = false) {
    try {
      await persistWorkspaceState();
      notify('Saved successfully.', 'success');
      const document = createWorkspaceDocument(pages, teamspaces);
      const content = JSON.stringify(document, null, 2);
      const picker = (window as any).showSaveFilePicker as undefined | ((options: any) => Promise<any>);
      if (workspaceNativePath && !forceSaveAs) {
        const saved = await tauriSaveWorkspaceFile(workspaceNativePath, content);
        if (!saved) throw new Error('Unable to save the workspace file.');
      } else if ((forceSaveAs || !workspaceFileHandle) && picker) {
        workspaceFileHandle = await picker({
          suggestedName: workspaceFileName || `muse-workspace-${new Date().toISOString().slice(0, 10)}.muse`,
          types: [{ description: 'Muse portable workspace', accept: { 'application/json': ['.muse'] } }],
        });
        workspaceFileName = workspaceFileHandle.name || null;
      }
      if (workspaceNativePath && !forceSaveAs) {
        // The native backend already wrote the associated workspace file.
      } else if (workspaceFileHandle) {
        const writable = await workspaceFileHandle.createWritable();
        await writable.write(content);
        await writable.close();
      } else {
        const saved = await saveAsFile(content, `muse-workspace-${new Date().toISOString().slice(0, 10)}.muse`, 'application/json', '.muse', 'Muse portable workspace');
        if (!saved) return;
      }
      notify(`Saved successfully${workspaceFileName ? ` to ${workspaceFileName}` : ''}.`, 'success');
    } catch (error: any) {
      if (error?.name !== 'AbortError') notify(error instanceof Error ? error.message : 'Unable to save workspace.', 'error');
    }
  }

  function replaceInCurrentPage(query: string, replacement: string, replaceAll: boolean) {
    const cur = pages.find((page) => page.id === currentPageId);
    if (!cur || cur.isLocked || !query) return 0;
    const root = document.createElement('div');
    root.innerHTML = cur.content || '';
    const lowerQuery = query.toLocaleLowerCase();
    let count = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode() as Text | null;
    while (node) {
      const original = node.data;
      const lower = original.toLocaleLowerCase();
      let cursor = 0;
      let index = lower.indexOf(lowerQuery);
      if (index >= 0) {
        let next = '';
        while (index >= 0) {
          next += original.slice(cursor, index) + replacement;
          cursor = index + query.length;
          count += 1;
          if (!replaceAll) break;
          index = lower.indexOf(lowerQuery, cursor);
        }
        node.data = next + original.slice(cursor);
        if (!replaceAll) break;
      }
      node = walker.nextNode() as Text | null;
    }
    if (count) handleUpdatePage({ id: cur.id, content: root.innerHTML, updatedAt: Date.now() });
    return count;
  }

  async function handleSaveFileAs() {
    const cur = pages.find((page) => page.id === currentPageId);
    if (!cur) return;
    const safeName = cur.title.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'untitled';
    const saved = await saveAsFile(pageToMarkdown(cur), `${safeName}.md`, 'text/markdown', '.md', 'Markdown note');
    if (saved) notify(`Saved “${cur.title}” as a Markdown file.`, 'success');
  }

  async function handleWorkspaceFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      handleImportLocalWorkspace(parseWorkspaceDocument(JSON.parse(await file.text())));
      workspaceFileName = file.name;
      workspaceFileHandle = null;
      workspaceNativePath = null;
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to open workspace.', 'error');
    }
    input.value = '';
  }

  async function handleDocumentFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      let markdown = '';
      if (file.type.startsWith('text/') || /\.(md|txt|csv|json|html)$/i.test(file.name)) markdown = await file.text();
      else markdown = await convertFileToNote(file, settings.customGeminiApiKey || '');
      const title = file.name.replace(/\.[^.]+$/, '') || 'Imported File';
      const page: Page = {
        id: `file-${Date.now()}`,
        title,
        icon: '📄',
        parentId: null,
        content: renderMarkdown(markdown),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      pages = [...pages, page];
      workspaceClosed = false;
      void tauriSavePage(page);
      openPage(page.id);
      notify(`Opened ${file.name} as a new page.`, 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to open file.', 'error');
    }
    input.value = '';
  }

  function handleCloseWorkspace() {
    workspaceClosed = true;
    currentPageId = '';
    openTabIds = [];
    workspaceFileHandle = null;
    workspaceFileName = null;
    workspaceNativePath = null;
    notify('Workspace closed. Your saved local data was not deleted.', 'info');
  }

  function setAIPanelWidth(width: number, persist = false) {
    const nextWidth = Math.max(300, Math.min(620, Math.round(width)));
    settings = { ...settings, aiPanelWidth: nextWidth };
    if (persist) saveSettings(settings);
  }

  function startAIPanelResize(event: PointerEvent) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = settings.aiPanelWidth;
    document.documentElement.classList.add('resizing-workspace-panes');
    const move = (next: PointerEvent) => setAIPanelWidth(startWidth - (next.clientX - startX));
    const end = () => {
      document.documentElement.classList.remove('resizing-workspace-panes');
      saveSettings(settings);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end, { once: true });
  }

  function resizeAIPanelWithKeyboard(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setAIPanelWidth(settings.aiPanelWidth + (event.key === 'ArrowLeft' ? 20 : -20), true);
  }

  let activePages = $derived(pages.filter((p) => !p.isTrash));
  let currentPage = $derived(workspaceClosed ? undefined : activePages.find((p) => p.id === currentPageId) || activePages[0]);
  let openTabs = $derived(
    openTabIds.map((id) => activePages.find((p) => p.id === id)).filter((p): p is Page => Boolean(p))
  );
  let breadcrumbTrail = $derived(currentPage ? getBreadcrumbTrail(pages, currentPage.id) : []);
  let sidebarUser = $derived(localAccount ? {
    uid: localAccount.id,
    displayName: localAccount.name,
    email: localAccount.email || null,
    photoURL: localAccount.avatar || null,
  } satisfies UserProfile : user);
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div class="app-shell">
  {#if updateInfo?.available && !updateDismissed}
    <div class="update-banner" role="status">
      <button class="update-banner-main" onclick={() => openUpdatePage(updateInfo?.releaseUrl)}>
        <span>New version <strong>v{updateInfo.latestVersion}</strong> is ready</span>
        <span>Download &amp; upgrade</span>
      </button>
      <button onclick={() => (updateDismissed = true)} aria-label="Dismiss update">×</button>
    </div>
  {/if}
  <MacOverlayScrollbar />
  <!-- Desktop titlebar with navigation, actions, and presence -->
  <MacOSTitleBar
    currentTrail={breadcrumbTrail}
    currentPage={currentPage}
    syncState={syncState}
    user={user}
    unreadCommentsCount={currentPage?.comments?.filter((c) => !c.resolved).length || 0}
    isDark={resolvedDarkTheme}
    onToggleTheme={() => {
      const next = resolvedDarkTheme ? 'light' : 'dark';
      settings = { ...settings, theme: next as AppSettings['theme'] };
      saveSettings(settings);
    }}
    onOpenSearch={() => (isSearchOpen = true)}
    onOpenArchitectureGuide={() => (isArchGuideOpen = true)}
    onOpenSettings={() => {
      settingsInitialTab = 'appearance';
      isSettingsOpen = true;
    }}
    onGoogleSignIn={handleGoogleSignIn}
    onGoogleLogout={handleGoogleLogout}
    onManualSync={handleManualSync}
    onToggleSidebar={() => (isSidebarCollapsed = !isSidebarCollapsed)}
    onOpenShare={() => {
      settingsInitialTab = 'drive';
      isSettingsOpen = true;
    }}
    onOpenComments={() => (isCommentsOpen = true)}
    onOpenAI={() => (isAIWorkspaceOpen = !isAIWorkspaceOpen)}
    onOpenAgents={() => (isAgentsOpen = true)}
    onOpenCalendar={openCalendar}
    onOpenAuditLog={() => (isAuditLogOpen = true)}
    onToggleLockPage={handleToggleLockPage}
    onToggleVerifyPage={handleToggleVerifyPage}
    onExportPage={handleExportPage}
    onUndo={() => editorCommand('undo')}
    onRedo={() => editorCommand('redo')}
    onOpenFind={() => (isFindReplaceOpen = true)}
    canUndo={canEditorUndo}
    canRedo={canEditorRedo}
    onSelectPage={openPage}
    onDeletePage={() => currentPage && handleDeletePage(currentPage.id)}
    onNewPage={() => handleCreatePage(null, 'document', activeTeamspaceId)}
    onOpenFile={() => documentMenuInput?.click()}
    onOpenWorkspace={() => workspaceMenuInput?.click()}
    onSaveWorkspace={handleSaveWorkspace}
    onSaveFileAs={handleSaveFileAs}
    onCloseWorkspace={handleCloseWorkspace}
    onCloseWindow={handleRequestWindowClose}
  />

  <input bind:this={workspaceMenuInput} class="hidden-file-input" type="file" accept="application/json,.json,.muse" onchange={handleWorkspaceFile} />
  <input bind:this={documentMenuInput} class="hidden-file-input" type="file" accept=".md,.txt,.csv,.json,.html,.pdf,.doc,.docx,text/*,application/pdf" onchange={handleDocumentFile} />

  <div class="workspace-canvas">
    <!-- Workspace sidebar with teamspaces and databases -->
    <Sidebar
      pages={workspaceClosed ? [] : pages}
      currentPageId={currentPage?.id || ''}
      syncState={syncState}
      user={sidebarUser}
      teamspaces={teamspaces}
      {activeTeamspaceId}
      onSelectPage={openPage}
      onCreatePage={handleCreatePage}
      onDuplicatePage={handleDuplicatePage}
      onDeletePage={handleDeletePage}
      onRestorePage={handleRestorePage}
      onPermanentDeletePage={handlePermanentDeletePage}
      onReorderPages={handleReorderPages}
      onMovePageToTeamspace={handleMovePageToTeamspace}
      onCreateTeamspace={handleCreateTeamspace}
      onUpdateTeamspace={handleUpdateTeamspace}
      onDeleteTeamspace={handleDeleteTeamspace}
      onSelectTeamspace={(teamspaceId) => (activeTeamspaceId = teamspaceId)}
      onOpenSearch={() => (isSearchOpen = true)}
      onOpenSettings={() => (isSettingsOpen = true)}
      onOpenProfile={() => { settingsInitialTab = 'drive'; isSettingsOpen = true; }}
      onOpenAI={() => (isAIWorkspaceOpen = !isAIWorkspaceOpen)}
      onOpenCalendar={openCalendar}
      onOpenMeetingNotes={() => (isMeetingNotesOpen = true)}
      onManualSync={handleManualSync}
      isCollapsed={isSidebarCollapsed}
      onToggleCollapse={() => (isSidebarCollapsed = !isSidebarCollapsed)}
    />

    <!-- Editor & Database Views Canvas -->
    {#if currentPage}
      {#key currentPage.id}
        <BlockEditor
          page={currentPage}
          customApiKey={settings.customGeminiApiKey}
          onUpdatePage={handleUpdatePage}
          onOpenAutomationModal={() => (isAutomationModalOpen = true)}
          onOpenFormModal={() => (isFormModalOpen = true)}
          onHistoryChange={(undo, redo) => { canEditorUndo = undo; canEditorRedo = redo; }}
          onOpenAI={() => (isAIWorkspaceOpen = true)}
          onOpenComments={() => (isCommentsOpen = true)}
        />
      {/key}
    {:else}
      <div class="flex-1 flex flex-col items-center justify-center text-neutral-500 gap-3">
        <p class="text-sm">No page selected</p>
        <button
          onclick={() => handleCreatePage(null, 'document', activeTeamspaceId)}
          class="mac-btn primary"
        >
          Create a page
        </button>
      </div>
    {/if}

    {#if currentPage && isAIWorkspaceOpen}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div
        class="workspace-pane-resizer"
        role="separator"
        aria-label="Resize editor and Muse AI panels"
        aria-orientation="vertical"
        tabindex="0"
        onpointerdown={startAIPanelResize}
        onkeydown={resizeAIPanelWithKeyboard}
        title="Drag to resize Editor and Muse AI"
      ><span></span></div>
      <AIWorkspacePanel
        page={currentPage}
        apiKey={settings.customGeminiApiKey}
        onClose={() => (isAIWorkspaceOpen = false)}
        onOpenSettings={() => { settingsInitialTab = 'ai'; isSettingsOpen = true; }}
        onNotify={notify}
        onCreateNote={handleCreateAINote}
      />
    {/if}

    <!-- Real-time Comments Drawer -->
    {#if currentPage}
      <CommentsPanel
        page={currentPage}
        isOpen={isCommentsOpen}
        onClose={() => (isCommentsOpen = false)}
        onUpdatePage={handleUpdatePage}
        onNotify={notify}
      />
    {/if}
  </div>

  <!-- Workspace feature modals -->
  <AIMeetingNotesModal
    isOpen={isMeetingNotesOpen}
    onClose={() => (isMeetingNotesOpen = false)}
    meetings={meetings}
    pages={pages}
    onUpdateMeetings={(updated) => {
      meetings = updated;
      saveMeetings(updated);
    }}
    onUpdatePage={handleUpdatePage}
    onNotify={notify}
  />

  <CustomAgentsModal
    isOpen={isAgentsOpen}
    onClose={() => (isAgentsOpen = false)}
    agents={agents}
    pages={pages}
    customApiKey={settings.customGeminiApiKey}
    onUpdateAgents={(updated) => {
      agents = updated;
      saveAgents(updated);
    }}
    onNotify={notify}
  />

  {#if isCalendarOpen}
    <NotionCalendarModal
      isOpen={true}
      onClose={() => (isCalendarOpen = false)}
      pages={pages}
      onSelectPage={openPage}
      onCreateRecord={handleCreateCalendarRecord}
      onUpdateRecord={handleUpdateCalendarRecord}
      onDeleteRecord={handleDeleteCalendarRecord}
      startOfWeek={settings.startOfWeek}
    />
  {/if}

  <AuditLogModal
    isOpen={isAuditLogOpen}
    onClose={() => (isAuditLogOpen = false)}
    logs={auditLogs}
    onNotify={notify}
  />

  {#if currentPage}
    <DatabaseAutomationModal
      page={currentPage}
      isOpen={isAutomationModalOpen}
      onClose={() => (isAutomationModalOpen = false)}
      onUpdatePage={handleUpdatePage}
      onNotify={notify}
    />
    <NotionFormModal
      page={currentPage}
      isOpen={isFormModalOpen}
      onClose={() => (isFormModalOpen = false)}
      onUpdatePage={handleUpdatePage}
      onNotify={notify}
    />
  {/if}

  <!-- Core Modals -->
  <SearchModal
    isOpen={isSearchOpen}
    pages={pages}
    onSelectPage={openPage}
    onClose={() => (isSearchOpen = false)}
  />

  <FindReplaceBar
    isOpen={isFindReplaceOpen}
    searchableText={currentPage?.content?.replace(/<[^>]+>/g, ' ') || ''}
    onReplace={replaceInCurrentPage}
    onClose={() => (isFindReplaceOpen = false)}
  />

  <AppContextMenu
    onNewPage={() => handleCreatePage(null, 'document', activeTeamspaceId)}
    onSave={() => void handleSaveWorkspace()}
    onFind={() => (isFindReplaceOpen = true)}
    onOpenSettings={() => (isSettingsOpen = true)}
  />

  <SettingsModal
    isOpen={isSettingsOpen}
    initialTab={settingsInitialTab}
    settings={settings}
    user={user}
    pages={pages}
    teamspaces={teamspaces}
    driveFileId={driveFileId}
    lastSyncedTime={lastSyncedTime}
    onUpdateSettings={(updated) => {
      settings = { ...settings, ...updated };
      saveSettings(settings);
    }}
    onGoogleSignIn={handleGoogleSignIn}
    onGoogleLogout={handleGoogleLogout}
    onForceSyncToDrive={handleManualSync}
    onForcePullFromDrive={handlePullFromDrive}
    onShareWorkspace={handleShareWorkspace}
    onImportLocalWorkspace={handleImportLocalWorkspace}
    onResetWorkspace={handleResetWorkspace}
    onClose={() => (isSettingsOpen = false)}
  />

  <TemplateGallery
    isOpen={isTemplateGalleryOpen}
    onSelect={createPageFromTemplate}
    onClose={() => (isTemplateGalleryOpen = false)}
  />

  <DatabaseTemplateGallery
    isOpen={isDatabaseTemplateGalleryOpen}
    onSelect={createDatabaseFromPreset}
    onClose={() => (isDatabaseTemplateGalleryOpen = false)}
  />

  <DesktopArchitectureModal
    isOpen={isArchGuideOpen}
    onClose={() => (isArchGuideOpen = false)}
  />

  <ConfirmationDialog
    isOpen={confirmDialog.isOpen}
    title={confirmDialog.title}
    message={confirmDialog.message}
    onConfirm={confirmDialog.onConfirm}
    onCancel={() => (confirmDialog = { ...confirmDialog, isOpen: false })}
  />

  {#if toast}
    <div class="app-toast {toast.type}" role="status">
      <span>{toast.message}</span>
      <button onclick={() => (toast = null)}>×</button>
    </div>
  {/if}
</div>
