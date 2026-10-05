import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, Cloud, CloudOff, Copy, FilePlus2, MoreHorizontal,
  PanelLeftOpen, Plus, RefreshCw, RotateCcw, Search, Settings2, Sparkles, Star, Trash2
} from 'lucide-react';
import { DriveSyncState, Page, UserProfile } from '../types';
import { useDismissableLayer } from '../hooks/useDismissableLayer';

interface SidebarProps {
  pages: Page[];
  currentPageId: string;
  syncState: DriveSyncState;
  user: UserProfile | null;
  onSelectPage: (id: string) => void;
  onCreatePage: (parentId?: string | null) => void;
  onDuplicatePage: (id: string) => void;
  onDeletePage: (id: string) => void;
  onRestorePage: (id: string) => void;
  onPermanentDeletePage: (id: string) => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onOpenAI: () => void;
  onManualSync: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  pages, currentPageId, syncState, user, onSelectPage, onCreatePage, onDuplicatePage,
  onDeletePage, onRestorePage, onPermanentDeletePage, onOpenSearch, onOpenSettings,
  onOpenAI, onManualSync, isCollapsed, onToggleCollapse,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ 'page-project-roadmap': true });
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useDismissableLayer(menuRef, Boolean(menuFor), () => setMenuFor(null));
  const activePages = useMemo(() => pages.filter(page => !page.isTrash), [pages]);
  const trashedPages = useMemo(() => pages.filter(page => page.isTrash), [pages]);

  const renderPage = (page: Page, depth = 0): React.ReactNode => {
    const children = activePages.filter(child => child.parentId === page.id);
    const isOpen = expanded[page.id];
    const selected = currentPageId === page.id;
    return (
      <div key={page.id}>
        <div className={`sidebar-page ${selected ? 'active' : ''}`} style={{ paddingLeft: 10 + depth * 14 }} onClick={() => onSelectPage(page.id)}>
          <button className="page-disclosure" onClick={event => { event.stopPropagation(); setExpanded(value => ({ ...value, [page.id]: !value[page.id] })); }}>
            {children.length ? (isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : <span />}
          </button>
          <span className="page-emoji">{page.icon || '📄'}</span>
          <span className="page-title">{page.title || 'Untitled'}</span>
          <div className="page-actions">
            <button onClick={event => { event.stopPropagation(); onCreatePage(page.id); setExpanded(value => ({ ...value, [page.id]: true })); }}><Plus size={13} /></button>
            <button onClick={event => { event.stopPropagation(); setMenuFor(menuFor === page.id ? null : page.id); }}><MoreHorizontal size={14} /></button>
          </div>
          {menuFor === page.id && (
            <div className="glass-menu" ref={menuRef} onClick={event => event.stopPropagation()}>
              <button onClick={() => { onDuplicatePage(page.id); setMenuFor(null); }}><Copy size={14} /> Duplicate</button>
              <button onClick={() => { onCreatePage(page.id); setMenuFor(null); }}><FilePlus2 size={14} /> Add subpage</button>
              <button className="danger" onClick={() => { onDeletePage(page.id); setMenuFor(null); }}><Trash2 size={14} /> Move to trash</button>
            </div>
          )}
        </div>
        {children.length > 0 && isOpen && children.map(child => renderPage(child, depth + 1))}
      </div>
    );
  };

  if (isCollapsed) {
    return (
      <aside className="sidebar-rail glass-panel">
        <button className="rail-button" onClick={onToggleCollapse}><PanelLeftOpen size={17} /></button>
        <button className="rail-button" onClick={onOpenSearch}><Search size={17} /></button>
        <button className="rail-button accent" onClick={onOpenAI}><Sparkles size={17} /></button>
        <button className="rail-button" onClick={() => onCreatePage(null)}><Plus size={17} /></button>
        <span className="rail-spacer" />
        <button className="rail-button" onClick={onOpenSettings}><Settings2 size={17} /></button>
      </aside>
    );
  }

  return (
    <aside className="mac-sidebar glass-panel">
      <div className="workspace-card">
        <div className="workspace-avatar"><img src={user?.photoURL || '/avatar.png?v=320'} alt={user?.displayName || 'Muse'} referrerPolicy="no-referrer" /></div>
        <div><strong>{user?.displayName || 'Muse Workspace'}</strong><span>{user ? 'Drive connected' : 'Private on this device'}</span></div>
        <button className="icon-button" onClick={onToggleCollapse}><PanelLeftOpen size={15} className="rotate-180" /></button>
      </div>

      <nav className="sidebar-nav">
        <button onClick={onOpenSearch}><Search size={16} /><span>Search</span><kbd>⌘ K</kbd></button>
        <button className="ai-nav" onClick={onOpenAI}><Sparkles size={16} /><span>Muse AI</span><em>AI</em></button>
        <button onClick={() => onCreatePage(null)}><FilePlus2 size={16} /><span>New page</span></button>
      </nav>

      <div className="sidebar-scroll">
        {activePages.some(page => page.isFavorite) && <section className="sidebar-section">
          <header><span>Favorites</span><Star size={11} /></header>
          {activePages.filter(page => page.isFavorite).map(page => (
            <button key={`favorite-${page.id}`} className={`favorite-row ${page.id === currentPageId ? 'active' : ''}`} onClick={() => onSelectPage(page.id)}>
              <span>{page.icon}</span><span>{page.title}</span>
            </button>
          ))}
        </section>}

        <section className="sidebar-section">
          <header><span>My workspace</span><button onClick={() => onCreatePage(null)}><Plus size={13} /></button></header>
          <div className="page-tree">{activePages.filter(page => page.parentId === null).map(page => renderPage(page))}</div>
        </section>

        <section className="sidebar-section trash-section">
          <button className="trash-toggle" onClick={() => setShowTrash(!showTrash)}><Trash2 size={14} /><span>Trash</span><small>{trashedPages.length}</small><ChevronRight size={13} className={showTrash ? 'rotate-90' : ''} /></button>
          {showTrash && <div className="trash-list">{trashedPages.length === 0 ? <p>Trash is empty</p> : trashedPages.map(page => (
            <div key={page.id}><span>{page.icon} {page.title}</span><button onClick={() => onRestorePage(page.id)}><RotateCcw size={12} /></button><button className="danger" onClick={() => onPermanentDeletePage(page.id)}><Trash2 size={12} /></button></div>
          ))}</div>}
        </section>
      </div>

      <div className="sidebar-footer">
        <button onClick={onManualSync} disabled={Boolean(user) && syncState === 'syncing'} title={user ? 'Sync Google Drive now' : 'Reload the local workspace'}>
          {user ? <Cloud size={15} /> : <CloudOff size={15} />}
          <span><strong>{user ? 'Google Drive' : 'Local first'}</strong><small>{syncState === 'syncing' ? 'Syncing…' : syncState === 'synced' ? 'Up to date' : 'Saved on this device'}</small></span>
          <RefreshCw size={13} className={syncState === 'syncing' ? 'animate-spin' : ''} />
        </button>
        <button className="settings-row" onClick={onOpenSettings}><Settings2 size={15} /> Settings</button>
      </div>
    </aside>
  );
};
