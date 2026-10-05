import React, { useEffect, useRef, useState } from 'react';
import { Check, Cloud, CloudOff, CloudUpload, HardDrive, PanelLeft, Search, Settings2, SunMoon, UserRound } from 'lucide-react';
import { DriveSyncState, Page, UserProfile } from '../types';
import { useDismissableLayer } from '../hooks/useDismissableLayer';

interface WindowsTitleBarProps {
  currentTrail: Page[]; openTabs: Page[]; currentPageId: string; syncState: DriveSyncState; user: UserProfile | null; theme: 'dark' | 'light' | 'system'; onToggleTheme: () => void; onOpenSearch: () => void; onOpenArchitectureGuide: () => void; onOpenSettings: () => void; onOpenConnections: () => void; onGoogleSignIn: () => void; onGoogleLogout: () => void; onManualSync: () => void; onToggleSidebar: () => void; onSelectTab: (id: string) => void; onCloseTab: (id: string) => void; onNewTab: () => void; onReorderTabs: (sourceId: string, targetId: string) => void;
}

const controlWindow = (action: 'minimize' | 'maximize' | 'close') => { if (window.electronAPI) window.electronAPI[action](); else if (action === 'close') window.close(); };

export const WindowsTitleBar: React.FC<WindowsTitleBarProps> = ({ currentTrail, openTabs, syncState, user, theme, onToggleTheme, onOpenSearch, onOpenArchitectureGuide, onOpenSettings, onOpenConnections, onGoogleSignIn, onGoogleLogout, onManualSync, onToggleSidebar }) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [showStorage, setShowStorage] = useState(false);
  const storageRef = useRef<HTMLDivElement>(null);
  useDismissableLayer(storageRef, showStorage, () => setShowStorage(false));
  useEffect(() => { window.electronAPI?.isMaximized().then(setIsMaximized).catch(() => undefined); return window.electronAPI?.onMaximizeChange(setIsMaximized); }, []);
  const title = currentTrail[currentTrail.length - 1]?.title || 'Untitled';
  const syncLabel = syncState === 'synced' ? 'Synced' : syncState === 'syncing' ? 'Syncing' : syncState === 'error' ? 'Sync error' : 'Local';

  return <header className="mac-window-chrome mac-titlebar window-drag">
    <div className="mac-traffic-lights window-no-drag" aria-label="Window controls">
      <button className="traffic-light traffic-close" onClick={() => controlWindow('close')} title="Quit Muse"><span>×</span></button>
      <button className="traffic-light traffic-minimize" onClick={() => controlWindow('minimize')} title="Minimize"><span>−</span></button>
      <button className="traffic-light traffic-maximize" onClick={() => controlWindow('maximize')} title={isMaximized ? 'Restore' : 'Zoom'}><span>{isMaximized ? '↙' : '↗'}</span></button>
    </div>

    <div className="mac-window-title" aria-label="Current document"><span>{title}</span></div>

    <div className="mac-toolbar-actions window-no-drag">
      <button className="icon-button" onClick={onToggleSidebar} title="Toggle sidebar" aria-label="Toggle sidebar"><PanelLeft size={16}/></button>
      <div className="storage-menu-anchor" ref={storageRef}>
        <button className={`icon-button toolbar-status sync-${syncState}`} onClick={() => setShowStorage(value => !value)} title="Storage status" aria-label="Storage status">{syncState === 'synced' ? <Check size={16}/> : syncState === 'syncing' ? <CloudUpload size={16}/> : user ? <Cloud size={16}/> : <HardDrive size={16}/>}</button>
        {showStorage && <div className="storage-popover glass-popover"><div className="popover-heading"><span className="popover-icon">{user ? <Cloud size={17}/> : <HardDrive size={17}/>}</span><div><strong>{user ? 'Google Drive + Local' : 'Local database'}</strong><small>{user ? user.email : 'Saved automatically on this computer'}</small></div></div><div className="storage-meter"><span style={{ width: '34%' }}/><small>{syncLabel} · {openTabs.length} open document{openTabs.length === 1 ? '' : 's'}</small></div>{user ? <><button className="popover-action primary" onClick={() => { setShowStorage(false); onManualSync(); }}><CloudUpload size={14}/>Sync now</button><button className="popover-action" onClick={() => { setShowStorage(false); onOpenSettings(); }}><Settings2 size={14}/>Configure sync</button><button className="popover-action danger" onClick={() => { setShowStorage(false); onGoogleLogout(); }}><CloudOff size={14}/>Disconnect account</button></> : <><button className="popover-action primary" onClick={() => { setShowStorage(false); onGoogleSignIn(); }}><Cloud size={14}/>Connect Google Drive</button><button className="popover-action" onClick={() => { setShowStorage(false); onOpenSettings(); }}><Settings2 size={14}/>Configure OAuth & sync</button></>}</div>}
      </div>
      <button className="icon-button" onClick={onOpenSearch} title="Search (Ctrl+K)" aria-label="Search"><Search size={16}/></button>
      <button className="icon-button" onClick={onOpenArchitectureGuide} title="Architecture" aria-label="Architecture"><span className="code-glyph">&lt;/&gt;</span></button>
      <button className="icon-button" onClick={onToggleTheme} title={`Theme: ${theme}`} aria-label="Change theme"><SunMoon size={16}/></button>
      <button className="icon-button" onClick={onOpenSettings} title="Settings" aria-label="Settings"><Settings2 size={16}/></button>
      {user ? <button className="user-avatar" onClick={onOpenConnections} title={user.email || 'Google account'}><img src={user.photoURL || '/avatar.png?v=320'} alt={user.displayName || 'Muse account'} referrerPolicy="no-referrer" /></button> : <button className="icon-button" onClick={onOpenConnections} title="Accounts and connections" aria-label="Accounts and connections"><UserRound size={16}/></button>}
    </div>
  </header>;
};
