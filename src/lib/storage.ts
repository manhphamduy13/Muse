import { Page, AppSettings } from '../types';

const STORAGE_KEY = 'muse_workspace_v1';
const SETTINGS_KEY = 'muse_settings_v1';

export const MUSE_COVER = '/cover.png?v=320';

export const migratePageAssets = (pages: Page[]): Page[] => pages.map(page => ({
  ...page,
  coverImage: (page.id === 'muse-welcome' && !page.coverImage) || page.coverImage === '/muse-icon.png' || page.coverImage === '/cover.png'
    ? MUSE_COVER
    : page.coverImage,
}));

export const DEFAULT_PAGES: Page[] = [
  {
    id: 'muse-welcome', title: 'Welcome to Muse', icon: '✦', coverImage: MUSE_COVER, parentId: null,
    content: `<h2>Your calm space for ideas</h2><p>Muse is a local-first knowledge workspace with a flexible block editor, AI writing tools, and optional GitHub or Google Drive sync.</p><ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked><div>Type <code>/</code> to insert a block</div></label></li><li data-checked="false"><label><input type="checkbox"><div>Select text to ask Muse AI</div></label></li><li data-checked="false"><label><input type="checkbox"><div>Choose a template when creating a page</div></label></li></ul><blockquote>Collect your thoughts. Shape what matters.</blockquote>`,
    createdAt: Date.now() - 86400000, updatedAt: Date.now(), isFavorite: true,
  },
  {
    id: 'muse-project', title: 'Product Roadmap', icon: '🚀', coverImage: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1600&q=85', parentId: null,
    content: `<h2>Vision</h2><p>Build a thoughtful product without losing sight of the people using it.</p><h3>Current priorities</h3><ol><li>Interview early users</li><li>Ship the smallest useful workflow</li><li>Measure, learn, and iterate</li></ol><hr><h3>Next milestone</h3><p>Add owners, dates, and decisions below.</p>`,
    createdAt: Date.now() - 72000000, updatedAt: Date.now() - 3600000,
  },
  {
    id: 'muse-journal', title: 'Daily Journal', icon: '☀️', coverImage: 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1600&q=85', parentId: null,
    content: `<h2>Today</h2><h3>What is on my mind?</h3><p></p><h3>Three things I am grateful for</h3><ol><li></li><li></li><li></li></ol><h3>One thing to move forward</h3><ul data-type="taskList"><li data-checked="false"><label><input type="checkbox"><div></div></label></li></ul>`,
    createdAt: Date.now() - 36000000, updatedAt: Date.now() - 1800000,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system', aiProvider: 'gemini', autoSyncToDrive: true, syncIntervalSeconds: 2,
  accentColor: '#7c5cff', glassOpacity: 0.52, fontScale: 1, density: 'comfortable', effectsMode: 'balanced', reduceMotion: false,
  autoCheckUpdates: true, updateRepository: '', googleOAuthClientId: '',
  githubRepository: '', githubBranch: 'main', githubDatabasePath: 'muse/database.json',
};

const workspaceKey = (accountId?: string | null) => accountId ? `${STORAGE_KEY}:${accountId}` : `${STORAGE_KEY}:local`;

export function loadLocalPages(accountId?: string | null): Page[] {
  try { const raw = localStorage.getItem(workspaceKey(accountId)); if (!raw) { saveLocalPages(DEFAULT_PAGES, accountId); return DEFAULT_PAGES; } const parsed = JSON.parse(raw); return Array.isArray(parsed) && parsed.length ? migratePageAssets(parsed) : DEFAULT_PAGES; }
  catch { return DEFAULT_PAGES; }
}
export function saveLocalPages(pages: Page[], accountId?: string | null) { localStorage.setItem(workspaceKey(accountId), JSON.stringify(pages)); void window.electronAPI?.saveLocalDatabase(pages, accountId || 'local'); }
export function loadSettings(): AppSettings { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return DEFAULT_SETTINGS; } }
export function saveSettings(settings: AppSettings) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
export function getPageHierarchy(pages: Page[], parentId: string | null = null) { return pages.filter(page => !page.isTrash && page.parentId === parentId); }
export function getBreadcrumbTrail(pages: Page[], pageId: string) { const trail: Page[] = []; let current = pages.find(page => page.id === pageId); while (current) { trail.unshift(current); if (!current.parentId) break; current = pages.find(page => page.id === current?.parentId); } return trail; }
export function findSubPageIds(pages: Page[], parentId: string): string[] { return pages.filter(page => page.parentId === parentId).flatMap(page => [page.id, ...findSubPageIds(pages, page.id)]); }
