/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Page, DriveSyncState, UserProfile, AppSettings, UpdateInfo } from './types';
import {
  loadLocalPages,
  saveLocalPages,
  loadSettings,
  saveSettings,
  getBreadcrumbTrail,
  DEFAULT_PAGES,
  migratePageAssets
} from './lib/storage';
import {
  initAuth,
  googleSignIn,
  logout,
  getAccessToken
} from './lib/auth';
import {
  findDriveWorkspaceFile,
  uploadToDrive,
  downloadFromDrive,
  deleteWorkspaceFileFromDrive
} from './lib/driveSync';
import { WindowsTitleBar } from './components/WindowsTitleBar';
import { Sidebar } from './components/Sidebar';
import { BlockEditor } from './components/BlockEditor';
import { SearchModal } from './components/SearchModal';
import { SettingsModal } from './components/SettingsModal';
import { DesktopArchitectureModal } from './components/DesktopArchitectureModal';
import { ConfirmationDialog } from './components/ConfirmationDialog';
import { TemplateGallery } from './components/TemplateGallery';
import { MuseTemplate } from './lib/templates';

const INITIAL_LOCAL_PAGES = loadLocalPages();

export default function App() {
  const [pages, setPages] = useState<Page[]>(INITIAL_LOCAL_PAGES);
  const [currentPageId, setCurrentPageId] = useState<string>(INITIAL_LOCAL_PAGES[0]?.id || 'page-welcome');
  const [openTabIds, setOpenTabIds] = useState<string[]>(INITIAL_LOCAL_PAGES[0] ? [INITIAL_LOCAL_PAGES[0].id] : []);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [syncState, setSyncState] = useState<DriveSyncState>('idle');
  const [driveFileId, setDriveFileId] = useState<string | null>(null);
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState<UpdateInfo | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const accountIdRef = useRef('local');

  // Modals
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'appearance' | 'drive'>('appearance');
  const [isArchGuideOpen, setIsArchGuideOpen] = useState(false);
  const [isTemplateGalleryOpen, setIsTemplateGalleryOpen] = useState(false);
  const [newPageParentId, setNewPageParentId] = useState<string | null>(null);

  // Confirmation Dialog State
  const [confirmDialog, setConfirmDialog] = useState<{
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

  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPagesRef = useRef<Page[]>(pages);
  const isInitialMount = useRef(true);

  const notify = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const openPage = useCallback((id: string) => {
    setCurrentPageId(id);
    setOpenTabIds(ids => ids.includes(id) ? ids : [...ids, id]);
  }, []);

  // Stage expensive glass compositing until the initial React/database work is
  // complete. Visual effects remain fully enabled for normal app use.
  useEffect(() => {
    document.documentElement.classList.remove('effects-ready');
    let cancelled = false;
    const enableEffects = () => { if (!cancelled) document.documentElement.classList.add('effects-ready'); };
    const idleId = window.requestIdleCallback(enableEffects, { timeout: 700 });
    return () => {
      cancelled = true;
      window.cancelIdleCallback(idleId);
    };
  }, []);

  // Resolve theme and live customization tokens.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    document.documentElement.style.setProperty('--accent', settings.accentColor);
    document.documentElement.style.setProperty('--glass-opacity', String(settings.glassOpacity));
    document.documentElement.style.setProperty('--font-scale', String(settings.fontScale));
    document.documentElement.dataset.density = settings.density;
    document.documentElement.dataset.effects = settings.effectsMode;
    document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.theme, settings.accentColor, settings.glassOpacity, settings.fontScale, settings.density, settings.effectsMode, settings.reduceMotion]);

  useEffect(() => {
    const setActive = (active: boolean) => document.documentElement.classList.toggle('window-inactive', !active);
    const onBlur = () => setActive(false);
    const onFocus = () => setActive(true);
    window.addEventListener('blur', onBlur); window.addEventListener('focus', onFocus);
    return () => { window.removeEventListener('blur', onBlur); window.removeEventListener('focus', onFocus); };
  }, []);

  useEffect(() => {
    window.electronAPI?.restoreLocalDatabase().then(restored => {
      if (!restored?.length) return;
      const migrated = migratePageAssets(restored);
      setPages(migrated);
      saveLocalPages(migrated, accountIdRef.current);
      if (!restored.some(page => page.id === currentPageId)) {
        setCurrentPageId(restored[0].id);
        setOpenTabIds([restored[0].id]);
      }
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!settings.autoCheckUpdates || !settings.updateRepository || !window.electronAPI) return;
    window.electronAPI.checkForUpdates(settings.updateRepository)
      .then(info => setUpdateAvailable(info.available ? info : null))
      .catch(() => undefined);
  }, [settings.autoCheckUpdates, settings.updateRepository]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (firebaseUser, token) => {
        accountIdRef.current = firebaseUser.uid || 'local';
        const accountPages = loadLocalPages(accountIdRef.current);
        setPages(accountPages);
        setCurrentPageId(accountPages[0]?.id || 'muse-welcome');
        setOpenTabIds(accountPages[0] ? [accountPages[0].id] : []);
        setUser({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName,
          photoURL: firebaseUser.photoURL,
        });
        checkAndSyncDrive(accountPages);
      },
      () => {
        setUser(null);
        setSyncState('offline');
      }
    );

    return () => unsubscribe();
  }, []);

  // Keyboard shortcut listener (Ctrl+K for search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Check Drive file on login
  const checkAndSyncDrive = async (workspacePages: Page[] = pages) => {
    try {
      setSyncState('syncing');
      const fileInfo = await findDriveWorkspaceFile();
      if (fileInfo) {
        setDriveFileId(fileInfo.id);
        setLastSyncedTime(fileInfo.modifiedTime || new Date().toISOString());
        // Load latest from drive
        const drivePages = await downloadFromDrive(fileInfo.id);
        if (drivePages && drivePages.length > 0) {
          setPages(drivePages);
          saveLocalPages(drivePages, accountIdRef.current);
        }
        setSyncState('synced');
      } else {
        // First time on drive: push current local pages
        const created = await uploadToDrive(workspacePages);
        setDriveFileId(created.id);
        setLastSyncedTime(new Date().toISOString());
        setSyncState('synced');
      }
    } catch (e) {
      console.warn('Google Drive check error:', e);
      setSyncState('offline');
    }
  };

  // Debounced auto-save & sync
  const triggerDebouncedDriveSync = useCallback((latestPages: Page[]) => {
    latestPagesRef.current = latestPages;
    if (localSaveTimerRef.current) clearTimeout(localSaveTimerRef.current);
    localSaveTimerRef.current = setTimeout(() => {
      saveLocalPages(latestPagesRef.current, accountIdRef.current);
      localSaveTimerRef.current = null;
    }, 180);

    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
    }

    if (!user || !settings.autoSyncToDrive) {
      setSyncState('offline');
      return;
    }

    setSyncState('syncing');
    syncTimerRef.current = setTimeout(async () => {
      try {
        const result = await uploadToDrive(latestPages, driveFileId);
        if (result?.id) {
          setDriveFileId(result.id);
          setLastSyncedTime(new Date().toISOString());
          setSyncState('synced');
        }
      } catch (err) {
        console.error('Drive auto-sync failed:', err);
        setSyncState('error');
      }
    }, Math.max(1, settings.syncIntervalSeconds) * 1000);
  }, [user, driveFileId, settings.autoSyncToDrive, settings.syncIntervalSeconds]);

  useEffect(() => {
    const flushLocalSave = () => {
      if (!localSaveTimerRef.current) return;
      clearTimeout(localSaveTimerRef.current);
      localSaveTimerRef.current = null;
      saveLocalPages(latestPagesRef.current, accountIdRef.current);
    };
    window.addEventListener('beforeunload', flushLocalSave);
    return () => { window.removeEventListener('beforeunload', flushLocalSave); flushLocalSave(); };
  }, []);

  // Page mutation handlers
  const handleUpdatePage = (updatedFields: Partial<Page>) => {
    setPages(prevPages => {
      const nextPages = prevPages.map(p =>
        p.id === currentPageId ? { ...p, ...updatedFields } : p
      );
      triggerDebouncedDriveSync(nextPages);
      return nextPages;
    });
  };

  const handleCreatePage = (parentId: string | null = null) => {
    setNewPageParentId(parentId);
    setIsTemplateGalleryOpen(true);
  };

  const createPageFromTemplate = (template: MuseTemplate) => {
    const newId = `page-${Date.now()}`;
    const newPage: Page = {
      id: newId,
      title: template.id === 'blank' ? 'Untitled' : template.name,
      icon: template.icon,
      coverImage: template.coverImage,
      parentId: newPageParentId,
      content: template.content,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    setPages(prev => {
      const next = [...prev, newPage];
      triggerDebouncedDriveSync(next);
      return next;
    });
    openPage(newId);
    setIsTemplateGalleryOpen(false);
  };

  const handleDuplicatePage = (id: string) => {
    const source = pages.find(p => p.id === id);
    if (!source) return;

    const newId = `page-${Date.now()}`;
    const copy: Page = {
      ...source,
      id: newId,
      title: `${source.title} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    setPages(prev => {
      const next = [...prev, copy];
      triggerDebouncedDriveSync(next);
      return next;
    });
    openPage(newId);
  };

  const handleDeletePage = (id: string) => {
    // Move to Trash
    setPages(prev => {
      const next = prev.map(p => (p.id === id ? { ...p, isTrash: true } : p));
      triggerDebouncedDriveSync(next);
      return next;
    });

    if (currentPageId === id) {
      const remaining = pages.filter(p => p.id !== id && !p.isTrash);
      if (remaining.length > 0) {
        openPage(remaining[0].id);
      }
    }
    setOpenTabIds(ids => ids.filter(tabId => tabId !== id));
  };

  const handleRestorePage = (id: string) => {
    setPages(prev => {
      const next = prev.map(p => (p.id === id ? { ...p, isTrash: false } : p));
      triggerDebouncedDriveSync(next);
      return next;
    });
    openPage(id);
  };

  // Mandatory confirmation for permanent deletion per Workspace integration skill
  const handlePermanentDeletePage = (id: string) => {
    const target = pages.find(p => p.id === id);
    setConfirmDialog({
      isOpen: true,
      title: 'Delete this page permanently?',
      message: `"${target?.title || 'Untitled'}" and all of its content will be permanently removed. This action cannot be undone.`,
      onConfirm: () => {
        setPages(prev => {
          const next = prev.filter(p => p.id !== id);
          triggerDebouncedDriveSync(next);
          return next;
        });
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleResetWorkspace = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Reset the entire workspace?',
      message: 'This replaces your current notes with the built-in Muse starter pages. This action cannot be undone.',
      onConfirm: () => {
        setPages(DEFAULT_PAGES);
        openPage(DEFAULT_PAGES[0].id);
        setOpenTabIds([DEFAULT_PAGES[0].id]);
        triggerDebouncedDriveSync(DEFAULT_PAGES);
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setIsSettingsOpen(false);
      },
    });
  };

  // Manual Sync trigger
  const handleManualSync = async () => {
    if (!user) {
      const restored = await window.electronAPI?.restoreLocalDatabase(accountIdRef.current);
      const localPages = restored?.length ? migratePageAssets(restored) : loadLocalPages();
      setPages(localPages);
      saveLocalPages(localPages, accountIdRef.current);
      if (!localPages.some(page => page.id === currentPageId) && localPages[0]) openPage(localPages[0].id);
      notify('Local workspace reloaded.', 'success');
      return;
    }
    setSyncState('syncing');
    try {
      const res = await uploadToDrive(pages, driveFileId);
      setDriveFileId(res.id);
      setLastSyncedTime(new Date().toISOString());
      setSyncState('synced');
    } catch (e) {
      console.error(e);
      setSyncState('error');
    }
  };

  const handleForcePullFromDrive = async () => {
    if (!driveFileId) return;
    setSyncState('syncing');
    try {
      const drivePages = await downloadFromDrive(driveFileId);
      if (drivePages && drivePages.length > 0) {
        setPages(drivePages);
          saveLocalPages(drivePages, accountIdRef.current);
        if (!drivePages.some(p => p.id === currentPageId)) {
          openPage(drivePages[0].id);
        }
      }
      setSyncState('synced');
      setIsSettingsOpen(false);
    } catch (e) {
      console.error(e);
      setSyncState('error');
    }
  };

  // Google Sign-In with popup
  const handleGoogleSignIn = async () => {
    if (window.electronAPI && !settings.googleOAuthClientId.trim()) {
      setIsSettingsOpen(true);
      notify('Add a Desktop OAuth Client ID in Settings → Google Drive.', 'info');
      return;
    }
    try {
      notify('Opening your browser to connect Google…', 'info');
      const res = await googleSignIn(settings.googleOAuthClientId);
      if (res) {
        accountIdRef.current = res.profile.uid || 'local';
        const accountPages = loadLocalPages(accountIdRef.current);
        setPages(accountPages);
        setCurrentPageId(accountPages[0]?.id || 'muse-welcome');
        setOpenTabIds(accountPages[0] ? [accountPages[0].id] : []);
        setUser(res.profile);
        await checkAndSyncDrive(accountPages);
        notify('Google Drive connected.', 'success');
      }
    } catch (err: any) {
      console.error('Sign-in failed:', err);
      notify(err?.message || 'Unable to connect Google.', 'error');
    }
  };

  const handleGoogleLogout = async () => {
    await logout();
    accountIdRef.current = 'local';
    const localPages = loadLocalPages();
    setPages(localPages);
    setCurrentPageId(localPages[0]?.id || 'muse-welcome');
    setOpenTabIds(localPages[0] ? [localPages[0].id] : []);
    setUser(null);
    setSyncState('offline');
    notify('Google Drive disconnected.', 'success');
  };

  const handleGitHubPush = async () => {
    try {
      if (!window.electronAPI) throw new Error('GitHub sync is available in the desktop app.');
      await window.electronAPI.githubPushDatabase({ repository: settings.githubRepository, branch: settings.githubBranch, path: settings.githubDatabasePath, pages });
      notify('Database pushed to GitHub.', 'success');
    } catch (error: any) { notify(error?.message || 'GitHub push failed.', 'error'); throw error; }
  };

  const handleGitHubPull = async () => {
    try {
      if (!window.electronAPI) throw new Error('GitHub sync is available in the desktop app.');
      const result = await window.electronAPI.githubPullDatabase({ repository: settings.githubRepository, branch: settings.githubBranch, path: settings.githubDatabasePath });
      setPages(result.pages); saveLocalPages(result.pages, accountIdRef.current); if (result.pages[0]) openPage(result.pages[0].id);
      notify('GitHub database loaded into Muse.', 'success');
    } catch (error: any) { notify(error?.message || 'GitHub pull failed.', 'error'); throw error; }
  };

  const activePages = pages.filter(p => !p.isTrash);
  const currentPage = activePages.find(p => p.id === currentPageId) || activePages[0];
  const openTabs = openTabIds.map(id => activePages.find(page => page.id === id)).filter((page): page is Page => Boolean(page));
  const breadcrumbTrail = currentPage ? getBreadcrumbTrail(pages, currentPage.id) : [];

  return (
    <div className="app-shell">
      <WindowsTitleBar
        currentTrail={breadcrumbTrail}
        openTabs={openTabs.length ? openTabs : currentPage ? [currentPage] : []}
        currentPageId={currentPage?.id || ''}
        syncState={syncState}
        user={user}
        theme={settings.theme}
        onToggleTheme={() => {
          const next = settings.theme === 'dark' ? 'light' : 'dark';
          const updated = { ...settings, theme: next as AppSettings['theme'] };
          setSettings(updated);
          saveSettings(updated);
        }}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenArchitectureGuide={() => setIsArchGuideOpen(true)}
        onOpenSettings={() => { setSettingsInitialTab('appearance'); setIsSettingsOpen(true); }}
        onOpenConnections={() => { setSettingsInitialTab('drive'); setIsSettingsOpen(true); }}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleLogout={handleGoogleLogout}
        onManualSync={handleManualSync}
        onToggleSidebar={() => setIsSidebarCollapsed(value => !value)}
        onSelectTab={openPage}
        onCloseTab={id => {
          setOpenTabIds(ids => {
            if (ids.length <= 1) return ids;
            const index = ids.indexOf(id);
            const next = ids.filter(tabId => tabId !== id);
            if (id === currentPageId) setCurrentPageId(next[Math.min(index, next.length - 1)]);
            return next;
          });
        }}
        onNewTab={() => handleCreatePage(null)}
        onReorderTabs={(sourceId, targetId) => setOpenTabIds(ids => {
          const next = [...ids];
          const sourceIndex = next.indexOf(sourceId);
          const targetIndex = next.indexOf(targetId);
          if (sourceIndex < 0 || targetIndex < 0) return ids;
          next.splice(sourceIndex, 1);
          next.splice(targetIndex, 0, sourceId);
          return next;
        })}
      />

      {updateAvailable && (
        <div className="update-banner">
          <button className="update-banner-main" onClick={() => setIsSettingsOpen(true)}>
            <span>Muse {updateAvailable.latestVersion} is available</span>
            <strong>View update</strong>
          </button>
          <button aria-label="Dismiss" onClick={event => { event.stopPropagation(); setUpdateAvailable(null); }}>×</button>
        </div>
      )}

      <div className="workspace-canvas">
        <Sidebar
          pages={pages}
          currentPageId={currentPage?.id || ''}
          syncState={syncState}
          user={user}
          onSelectPage={openPage}
          onCreatePage={handleCreatePage}
          onDuplicatePage={handleDuplicatePage}
          onDeletePage={handleDeletePage}
          onRestorePage={handleRestorePage}
          onPermanentDeletePage={handlePermanentDeletePage}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenAI={() => {
            // Focus editor and trigger AI
            const aiBtn = document.querySelector('[title="Open Muse AI"]') as HTMLButtonElement;
            aiBtn?.click();
          }}
          onManualSync={handleManualSync}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        />

        {currentPage ? (
          <BlockEditor
            key={currentPage.id}
            page={currentPage}
            customApiKey={settings.customGeminiApiKey}
            onUpdatePage={handleUpdatePage}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-neutral-500 gap-3">
            <p className="text-sm">No page is open</p>
            <button
              onClick={() => handleCreatePage(null)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg font-medium transition"
            >
              Create a page
            </button>
          </div>
        )}
      </div>

      {/* Modals & Dialogs */}
      <SearchModal
        isOpen={isSearchOpen}
        pages={pages}
        onSelectPage={openPage}
        onClose={() => setIsSearchOpen(false)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        initialTab={settingsInitialTab}
        settings={settings}
        user={user}
        pages={pages}
        driveFileId={driveFileId}
        lastSyncedTime={lastSyncedTime}
        onUpdateSettings={updated => {
          const next = { ...settings, ...updated };
          setSettings(next);
          saveSettings(next);
        }}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleLogout={handleGoogleLogout}
        onForceSyncToDrive={handleManualSync}
        onForcePullFromDrive={handleForcePullFromDrive}
        onGitHubPush={handleGitHubPush}
        onGitHubPull={handleGitHubPull}
        onResetWorkspace={handleResetWorkspace}
        onClose={() => setIsSettingsOpen(false)}
      />

      <TemplateGallery isOpen={isTemplateGalleryOpen} onSelect={createPageFromTemplate} onClose={() => setIsTemplateGalleryOpen(false)} />

      <DesktopArchitectureModal
        isOpen={isArchGuideOpen}
        onClose={() => setIsArchGuideOpen(false)}
      />

      <ConfirmationDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
      />
      {toast && <div className={`app-toast ${toast.type}`} role="status"><span>{toast.message}</span><button onClick={() => setToast(null)}>×</button></div>}
    </div>
  );
}
