import {
  Page,
  AppSettings,
  Teamspace,
  NotionAgent,
  MeetingNote,
  AuditLogEntry,
  DatabaseConfig,
  Collaborator
} from '../types';
import { isTauri, tauriSavePage } from './tauriBridge';

const STORAGE_KEY = 'muse_workspace_v2';
const SETTINGS_KEY = 'muse_settings_v2';
const TEAMSPACES_KEY = 'muse_teamspaces_v1';
const AGENTS_KEY = 'muse_agents_v1';
const MEETINGS_KEY = 'muse_meetings_v1';
const AUDIT_LOGS_KEY = 'muse_audit_logs_v1';
const CALENDAR_RESET_KEY = 'muse_calendar_events_reset_1_0_0';
let localPageSnapshotDisabled = false;

export const MUSE_COVER = '/cover.png?v=320';

export const DEFAULT_TEAMSPACES: Teamspace[] = [
  { id: 'ts-general', name: 'General', icon: '🏢', description: 'Company-wide announcements and shared knowledge', access: 'open', memberCount: 18 },
  { id: 'ts-engineering', name: 'Engineering', icon: '⚡', description: 'Architecture, sprints, technical specs & APIs', access: 'open', memberCount: 12 },
  { id: 'ts-marketing', name: 'Marketing', icon: '📣', description: 'Product launches, campaigns, brand assets & social', access: 'closed', memberCount: 8 },
  { id: 'ts-design', name: 'Design & UX', icon: '🎨', description: 'Design system, Figma tokens, research & prototypes', access: 'private', memberCount: 5 },
];

export const DEFAULT_COLLABORATORS: Collaborator[] = [
  { id: 'collab-1', name: 'Minh Pham (You)', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80', color: '#7c5cff', status: 'active' },
  { id: 'collab-2', name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80', color: '#10b981', status: 'active' },
  { id: 'collab-3', name: 'Alex Rivera', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80', color: '#f59e0b', status: 'idle' },
];

export const DEFAULT_ROADMAP_DATABASE: DatabaseConfig = {
  currentViewId: 'view-table',
  views: [
    { id: 'view-table', name: 'All Tasks (Table)', type: 'table' },
    { id: 'view-board', name: 'Sprint Board (Kanban)', type: 'board', groupByPropertyId: 'prop-status' },
    { id: 'view-calendar', name: 'Schedule (Calendar)', type: 'calendar' },
    { id: 'view-gallery', name: 'Feature Cards (Gallery)', type: 'gallery' },
    { id: 'view-list', name: 'Backlog (List)', type: 'list' },
    { id: 'view-feed', name: 'Changelog Feed', type: 'feed' },
  ],
  properties: [
    { id: 'prop-title', name: 'Task Name', type: 'title' },
    {
      id: 'prop-status', name: 'Status', type: 'status',
      options: [
        { id: 'opt-backlog', name: 'Backlog', color: '#64748b' },
        { id: 'opt-todo', name: 'To Do', color: '#3b82f6' },
        { id: 'opt-in-progress', name: 'In Progress', color: '#eab308' },
        { id: 'opt-review', name: 'Review', color: '#a855f7' },
        { id: 'opt-done', name: 'Done', color: '#10b981' },
      ],
    },
    {
      id: 'prop-priority', name: 'Priority', type: 'select',
      options: [
        { id: 'opt-p0', name: 'P0 - Critical', color: '#ef4444' },
        { id: 'opt-p1', name: 'P1 - High', color: '#f97316' },
        { id: 'opt-p2', name: 'P2 - Medium', color: '#3b82f6' },
        { id: 'opt-p3', name: 'P3 - Low', color: '#94a3b8' },
      ],
    },
    { id: 'prop-assignee', name: 'Owner', type: 'person' },
    { id: 'prop-date', name: 'Timeline', type: 'date' },
    { id: 'prop-progress', name: 'Progress', type: 'number', numberFormat: 'progress' },
    { id: 'prop-verified', name: 'QA Verified', type: 'checkbox' },
    { id: 'prop-ai-summary', name: 'AI Summary', type: 'ai_autofill', aiAutofillPrompt: 'summary' },
  ],
  records: [],
  automations: [
    {
      id: 'auto-1',
      name: 'Auto-Assign QA when Status is Review',
      trigger: 'priority_high',
      action: 'notify',
      actionParam: 'QA Lead notified of priority item',
      active: true,
    },
    {
      id: 'auto-2',
      name: 'Create follow-up task on Completion',
      trigger: 'status_done',
      action: 'create_followup',
      actionParam: 'Post-launch documentation review',
      active: true,
    },
  ],
};

export const DEFAULT_PAGES: Page[] = [
  {
    id: 'muse-welcome',
    title: 'Welcome to Muse',
    icon: '✦',
    coverImage: MUSE_COVER,
    parentId: null,
    isFavorite: true,
    isVerified: true,
    verifiedBy: 'Engineering Lead',
    verifiedAt: Date.now() - 86400000,
    teamspaceId: 'ts-general',
    content: `<h2>Welcome to Muse</h2><p>Muse brings writing, structured knowledge, AI assistance, and workspace sharing into one focused desktop app.</p><div data-type="callout" class="notion-callout"><span class="callout-icon">💡</span><div class="callout-body"><strong>Start anywhere</strong><br>Type <code>/</code> for blocks, insert an image from the editor toolbar, or open Muse AI beside the current page.</div></div><h3>Key Features</h3><ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked><div><strong>Flexible editor:</strong> Rich text, adjustable type sizes, colors, images, and reusable blocks</div></label></li><li data-checked="true"><label><input type="checkbox" checked><div><strong>Databases:</strong> Table, Board, Calendar, Gallery, List, and Feed views</div></label></li><li data-checked="true"><label><input type="checkbox" checked><div><strong>Muse AI:</strong> Ask questions across pages, analyze files and images, and create notes from answers</div></label></li><li data-checked="true"><label><input type="checkbox" checked><div><strong>Portable workspaces:</strong> Save or open a shareable <code>.muse</code> workspace on another computer</div></label></li><li data-checked="true"><label><input type="checkbox" checked><div><strong>Google Drive:</strong> Back up, restore, and share workspace access</div></label></li><li data-checked="true"><label><input type="checkbox" checked><div><strong>Flexible layout:</strong> Hide the folder panel and resize Editor and AI side by side</div></label></li></ul><blockquote>Collect your thoughts. Shape what matters. Keep moving.</blockquote>`,
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now(),
    siteConfig: {
      isPublished: true,
      customSlug: 'welcome-architecture',
      seoTitle: 'Muse Workspace Architecture',
      seoDescription: 'Local-first knowledge workspace with AI assistance and portable files.',
      allowSearch: true,
      theme: 'auto',
      publishedAt: Date.now() - 86400000,
    },
    comments: [
      {
        id: 'comm-1',
        author: 'Sarah Chen',
        avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80',
        content: 'The new workspace layout feels focused and the scrolling is smooth.',
        timestamp: Date.now() - 3600000,
        resolved: false,
        replies: [
          {
            id: 'rep-1',
            author: 'Minh Pham',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
            content: 'Glad you like it! Acrylic blur is GPU-accelerated through Iris Xe.',
            timestamp: Date.now() - 1800000,
          },
        ],
      },
    ],
  },
  {
    id: 'muse-db-roadmap',
    title: 'Product Roadmap & Engineering Sprints',
    icon: '📊',
    coverImage: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1600&q=85',
    parentId: null,
    isFavorite: true,
    pageType: 'database',
    teamspaceId: 'ts-engineering',
    databaseConfig: DEFAULT_ROADMAP_DATABASE,
    content: `<p>Relational Database connecting engineering milestones, assignees, timelines, and automated progress calculation.</p>`,
    createdAt: Date.now() - 72000000,
    updatedAt: Date.now() - 3600000,
  },
  {
    id: 'muse-verified-wiki',
    title: 'Engineering SOP & Architecture Standards',
    icon: '🛡️',
    coverImage: 'https://images.unsplash.com/photo-1507842229451-7f01be7fe7ab?auto=format&fit=crop&w=1600&q=85',
    parentId: null,
    isFavorite: false,
    isVerified: true,
    isLocked: false,
    verifiedBy: 'VP of Technology',
    verifiedAt: Date.now() - 172800000,
    teamspaceId: 'ts-engineering',
    content: `<h2>Official Company Technical Standards</h2><p>This document is <strong>Verified</strong>. All AI Agents will prioritize references from this wiki when answering company queries.</p><div data-type="callout" class="notion-callout"><span class="callout-icon">⚡</span><div class="callout-body"><strong>Hardware Baseline:</strong> Intel i5-1135G7 (4 cores / 8 threads) with Iris Xe graphics. Keep idle CPU &lt; 2%.</div></div><h3>Database & Sync Protocol</h3><ol><li><strong>Local-First:</strong> All writes commit to SQLite in &lt; 2ms.</li><li><strong>Yjs CRDT:</strong> Conflict-free delta patches generated for offline/online synchronization.</li><li><strong>Memory Footprint:</strong> Webview2 renderer kept under 60MB RAM.</li></ol>`,
    createdAt: Date.now() - 172800000,
    updatedAt: Date.now() - 72000000,
  },
  {
    id: 'muse-journal',
    title: 'Daily Notes & Sprint Reflections',
    icon: '☀️',
    coverImage: 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1600&q=85',
    parentId: null,
    isFavorite: false,
    teamspaceId: 'ts-general',
    content: `<h2>Daily Reflection</h2><h3>What worked well today?</h3><p>Shipped the database views and refined the Muse workspace layout.</p><h3>Key Takeaways</h3><ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked><div>The editor and AI panes work well side by side</div></label></li><li data-checked="false"><label><input type="checkbox"><div>Refine saved agent profiles and reports</div></label></li></ul>`,
    createdAt: Date.now() - 36000000,
    updatedAt: Date.now() - 1800000,
  },
];

const LEGACY_DEMO_AGENTS: NotionAgent[] = [
  {
    id: 'agent-sprint',
    name: 'Sprint Health & Risk Agent',
    icon: '🤖',
    description: 'Scans roadmap database daily, detects blocked tasks, and flags delivery risks.',
    systemPrompt: 'Monitor all tasks in Product Roadmap. Identify blockers and overdue items.',
    schedule: 'Every morning at 09:00',
    lastRun: Date.now() - 14400000,
    status: 'idle',
    runCount: 28,
  },
  {
    id: 'agent-customer-voice',
    name: 'Customer Feedback Synthesizer',
    icon: '🎙️',
    description: 'Aggregates user requests and bug reports, summarizing top 3 feature requests.',
    systemPrompt: 'Summarize user inputs and sort by recurring sentiment and impact.',
    schedule: 'Weekly on Friday',
    lastRun: Date.now() - 86400000,
    status: 'idle',
    runCount: 12,
  },
  {
    id: 'agent-doc-auditor',
    name: 'Wiki Verification & Stale Doc Auditor',
    icon: '🔍',
    description: 'Finds wiki pages not updated in over 30 days and alerts owners.',
    systemPrompt: 'Scan company pages for stale information and missing verification stamps.',
    schedule: 'Monthly on 1st',
    lastRun: Date.now() - 259200000,
    status: 'idle',
    runCount: 4,
  },
];

export const DEFAULT_AGENTS: NotionAgent[] = [];

const LEGACY_DEMO_MEETINGS: MeetingNote[] = [
  {
    id: 'meet-1',
    title: 'Product Architecture & Roadmap Alignment',
    timestamp: Date.now() - 7200000,
    duration: '28m 40s',
    transcript: [
      { speaker: 'Minh Pham', time: '00:04', text: 'Let’s review the workspace experience and ensure every feature is clear and useful.' },
      { speaker: 'Sarah Chen', time: '00:45', text: 'The window controls need to remain easy to find. The database views must also support Kanban and Calendar.' },
      { speaker: 'Alex Rivera', time: '01:20', text: 'All writes are offline-first. SQLite latency is under 2ms. Ready to ship the autonomous AI agents.' },
    ],
    summary: 'Team aligned on the product roadmap, database views, workspace performance, and reusable AI analysis profiles.',
    actionItems: [
      'Finalize window controls and the draggable header.',
      'Deploy Kanban Board and Calendar views for Product Roadmap.',
      'Connect Enterprise Q&A search with document citation links.',
    ],
  },
];

export const DEFAULT_MEETINGS: MeetingNote[] = [];

const LEGACY_DEMO_AUDIT_LOGS: AuditLogEntry[] = [
  { id: 'log-1', action: 'PAGE_VERIFIED', user: 'VP of Technology', target: 'Engineering SOP & Architecture Standards', timestamp: Date.now() - 172800000, details: 'Verified document accuracy for AI search priority' },
  { id: 'log-2', action: 'SITE_PUBLISHED', user: 'Minh Pham', target: 'Welcome to Muse', timestamp: Date.now() - 86400000, details: 'Published to https://muse.site/p/welcome' },
  { id: 'log-3', action: 'DATABASE_AUTOMATION_TRIGGERED', user: 'System Agent', target: 'Product Roadmap & Engineering Sprints', timestamp: Date.now() - 14400000, details: 'Auto-assigned QA Lead for High Priority item' },
  { id: 'log-4', action: 'WORKSPACE_BACKUP_LOCAL', user: 'Minh Pham', target: 'Local SQLite Engine', timestamp: Date.now() - 1800000, details: 'Saved 4 pages and 1 relational database to local storage' },
];

export const DEFAULT_AUDIT_LOGS: AuditLogEntry[] = [];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  aiProvider: 'gemini',
  autoSyncToDrive: true,
  syncIntervalSeconds: 8,
  accentColor: '#7c5cff',
  glassOpacity: 0.52,
  fontScale: 1,
  editorFontSize: 15,
  workspaceBackground: '',
  editorBackground: '',
  density: 'comfortable',
  effectsMode: 'balanced',
  reduceMotion: false,
  sidebarWidth: 260,
  editorMaxWidth: 820,
  aiPanelWidth: 380,
  cornerRadius: 18,
  blurStrength: 32,
  startOfWeek: 'monday',
  customCss: '',
  autoCheckUpdates: true,
  updateRepository: '',
  googleOAuthClientId: '',
  githubRepository: '',
  githubBranch: 'main',
  githubDatabasePath: 'muse/database.json',
};

export const migratePageAssets = (pages: Page[]): Page[] => pages.map(page => ({
  ...page,
  title: (page.id === 'muse-welcome' && page.title === 'Workspace Architecture & macOS Specs'
    ? 'Welcome to Muse'
    : page.title || 'Untitled')
    .replace(/\s*&\s*202[56]\s+/gi, ' & ')
    .replace(/\b202[56]\s+(?:Roadmap|Specification|Spec)\b/gi, 'Roadmap'),
  databaseConfig: page.databaseConfig ? {
    ...page.databaseConfig,
    views: (Array.isArray(page.databaseConfig.views) ? page.databaseConfig.views : [])
      .filter(Boolean)
      .map(view => ({ ...view, name: String(view.name || 'View').replace(/\s*\(202[56]\)\s*/g, '') })),
    records: (Array.isArray(page.databaseConfig.records) ? page.databaseConfig.records : [])
      .filter(Boolean)
      .map(record => ({
      ...record,
      values: Object.fromEntries(Object.entries(record.values && typeof record.values === 'object' ? record.values : {}).map(([key, value]) => [key,
        value === 'Transform macOS Desktop UI & Frameless Window' ? 'Refine the Muse desktop workspace'
          : value === 'Refactored titlebar to macOS traffic lights, acrylic blur and SF Pro fonts.' ? 'Refined window controls, layered surfaces, and readable workspace typography.'
          : value,
      ])),
    })),
  } : undefined,
  content: (page.content || '')
    .replace(/Notion Workspace System\s*[—-]\s*20\d{2} Transformation/gi, 'Workspace System')
    .replace(/Notion\s+20\d{2}\s+(?:specification|spec)/gi, 'workspace plan')
    .replace(/(?:specification|spec)\s+20\d{2}/gi, 'workspace plan')
    .replace('press <code>Space</code> on a blank line to summon Notion AI', 'open the Muse AI side panel to ask about the current page')
    .replace('<strong>Autonomous AI & Enterprise Q&A:</strong> Ask anything across all pages with document citations', '<strong>Muse AI side panel:</strong> Ask questions about the open page without inserting generated text into the document')
    .replace('<strong>Notion Sites & 1-Click Web Publishing:</strong> Instant live preview, custom domain slug, SEO metadata', '<strong>Google Drive sharing:</strong> Sync a workspace and invite another Google account as an editor')
    .replace('Welcome to your all-in-one workspace engineered for high performance on Windows with an authentic macOS interface.', 'Welcome to Muse, a focused workspace for notes, structured data, AI, and sharing.')
    .replace('<strong>macOS Frameless Window:</strong> Traffic lights, soft shadows, and a dedicated window drag region', '<strong>Flexible workspace:</strong> Clear window controls, resizable panes, and a focused editor')
    .replace('Shipped the database engine and the macOS traffic lights window chrome.', 'Shipped the database views and refined the Muse workspace layout.'),
  comments: page.comments?.map(comment => ({
    ...comment,
    content: comment.content === 'The macOS traffic lights look stunning on Windows! Smooth 60fps scrolling.'
      ? 'The new workspace layout feels focused and the scrolling is smooth.'
      : comment.content,
  })),
  siteConfig: page.siteConfig ? {
    ...page.siteConfig,
    seoDescription: page.siteConfig.seoDescription === 'High-performance local-first knowledge base with macOS UI and AI agents.'
      ? 'Local-first knowledge workspace with AI assistance and portable files.'
      : page.siteConfig.seoDescription,
  } : undefined,
  coverImage: (page.id === 'muse-welcome' && !page.coverImage) || page.coverImage === '/muse-icon.png' || page.coverImage === '/cover.png'
    ? MUSE_COVER
    : page.coverImage,
}));

const workspaceKey = (accountId?: string | null) => accountId ? `${STORAGE_KEY}:${accountId}` : `${STORAGE_KEY}:local`;

export function loadLocalPages(accountId?: string | null): Page[] {
  try {
    const raw = localStorage.getItem(workspaceKey(accountId));
    if (!raw) {
      const initial = migratePageAssets(DEFAULT_PAGES);
      saveLocalPages(initial, accountId);
      return initial;
    }
    const parsed = JSON.parse(raw);
    let loaded = Array.isArray(parsed) && parsed.length ? migratePageAssets(parsed) : DEFAULT_PAGES;
    if (!localStorage.getItem(CALENDAR_RESET_KEY)) {
      loaded = loaded.map((page) => page.databaseConfig
        ? { ...page, databaseConfig: { ...page.databaseConfig, records: [] }, updatedAt: Date.now() }
        : page);
      localStorage.setItem(CALENDAR_RESET_KEY, '1');
      localStorage.setItem(workspaceKey(accountId), JSON.stringify(loaded));
    }
    return loaded;
  } catch {
    return migratePageAssets(DEFAULT_PAGES);
  }
}

export function saveLocalPages(pages: Page[], accountId?: string | null, persistToDatabase = true) {
  let localSnapshotSaved = false;
  if (!localPageSnapshotDisabled) {
    try {
      localStorage.setItem(workspaceKey(accountId), JSON.stringify(pages));
      localSnapshotSaved = true;
    } catch (error) {
      // Embedded images can exceed WebView localStorage's small quota. SQLite is
      // the authoritative desktop store, so a full localStorage mirror must not
      // prevent or report failure for an otherwise successful native save.
      if (!isTauri()) throw error;
      localPageSnapshotDisabled = true;
      try { localStorage.removeItem(workspaceKey(accountId)); } catch { /* no-op */ }
      console.warn('[Storage] localStorage workspace mirror disabled; SQLite remains active.', error);
    }
  }
  if (persistToDatabase && isTauri()) {
    pages.forEach(p => void tauriSavePage(p));
  }
  return localSnapshotSaved;
}

export function loadSettings(): AppSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadTeamspaces(): Teamspace[] {
  try {
    const raw = localStorage.getItem(TEAMSPACES_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_TEAMSPACES;
  } catch {
    return DEFAULT_TEAMSPACES;
  }
}

export function saveTeamspaces(teamspaces: Teamspace[]) {
  localStorage.setItem(TEAMSPACES_KEY, JSON.stringify(teamspaces));
}

export function loadAgents(): NotionAgent[] {
  try {
    const raw = localStorage.getItem(AGENTS_KEY);
    const parsed: NotionAgent[] = raw ? JSON.parse(raw) : DEFAULT_AGENTS;
    const demoIds = new Set(['agent-sprint', 'agent-customer-voice', 'agent-doc-auditor']);
    return Array.isArray(parsed) ? parsed.filter((agent) => !demoIds.has(agent.id)) : [];
  } catch {
    return DEFAULT_AGENTS;
  }
}

export function saveAgents(agents: NotionAgent[]) {
  localStorage.setItem(AGENTS_KEY, JSON.stringify(agents));
}

export function loadMeetings(): MeetingNote[] {
  try {
    const raw = localStorage.getItem(MEETINGS_KEY);
    const parsed: MeetingNote[] = raw ? JSON.parse(raw) : DEFAULT_MEETINGS;
    return Array.isArray(parsed) ? parsed.filter((meeting) => meeting.id !== 'meet-1') : [];
  } catch {
    return DEFAULT_MEETINGS;
  }
}

export function saveMeetings(meetings: MeetingNote[]) {
  localStorage.setItem(MEETINGS_KEY, JSON.stringify(meetings));
}

export function loadAuditLogs(): AuditLogEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_LOGS_KEY);
    const parsed: AuditLogEntry[] = raw ? JSON.parse(raw) : DEFAULT_AUDIT_LOGS;
    return Array.isArray(parsed) ? parsed.filter((entry) => !/^log-[1-4]$/.test(entry.id)) : [];
  } catch {
    return DEFAULT_AUDIT_LOGS;
  }
}

export function recordAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) {
  try {
    const logs = loadAuditLogs();
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    const updated = [newEntry, ...logs].slice(0, 200);
    localStorage.setItem(AUDIT_LOGS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return DEFAULT_AUDIT_LOGS;
  }
}

export function getBreadcrumbTrail(pages: Page[], pageId: string) {
  const trail: Page[] = [];
  let current = pages.find(page => page.id === pageId);
  while (current) {
    trail.unshift(current);
    if (!current.parentId) break;
    current = pages.find(page => page.id === current?.parentId);
  }
  return trail;
}

export function findSubPageIds(pages: Page[], parentId: string): string[] {
  return pages.filter(page => page.parentId === parentId).flatMap(page => [page.id, ...findSubPageIds(pages, page.id)]);
}
