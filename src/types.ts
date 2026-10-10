export type DriveSyncState = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export interface AppSettings {
  theme: 'dark' | 'light' | 'system';
  customGeminiApiKey?: string;
  customOpenAiApiKey?: string;
  aiProvider: 'gemini' | 'openai';
  autoSyncToDrive: boolean;
  syncIntervalSeconds: number;
  accentColor: string;
  glassOpacity: number;
  fontScale: number;
  editorFontSize: number;
  workspaceBackground: string;
  editorBackground: string;
  density: 'compact' | 'comfortable';
  effectsMode: 'balanced' | 'full' | 'low-power';
  reduceMotion: boolean;
  sidebarWidth: number;
  editorMaxWidth: number;
  aiPanelWidth: number;
  cornerRadius: number;
  blurStrength: number;
  startOfWeek: 'monday' | 'sunday';
  customCss: string;
  autoCheckUpdates: boolean;
  updateRepository: string;
  googleOAuthClientId: string;
  githubRepository: string;
  githubBranch: string;
  githubDatabasePath: string;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  available: boolean;
  name?: string;
  releaseUrl?: string;
  publishedAt?: string;
  notes?: string;
}

// -------------------------------------------------------------
// Database & Relational System Types (Notion Spec Section 2)
// -------------------------------------------------------------
export type DatabasePropertyType =
  | 'title'
  | 'text'
  | 'number'
  | 'select'
  | 'multi-select'
  | 'status'
  | 'date'
  | 'person'
  | 'checkbox'
  | 'url'
  | 'email'
  | 'relation'
  | 'rollup'
  | 'formula'
  | 'ai_autofill';

export interface SelectOption {
  id: string;
  name: string;
  color: string;
}

export interface DatabaseProperty {
  id: string;
  name: string;
  type: DatabasePropertyType;
  options?: SelectOption[];
  numberFormat?: 'plain' | 'usd' | 'percent' | 'progress';
  formulaExpression?: string;
  aiAutofillPrompt?: 'summary' | 'action_items' | 'sentiment';
}

export interface DatabaseRecord {
  id: string;
  pageId?: string; // Each row can link or open as a nested page
  values: Record<string, any>;
  createdAt: number;
  updatedAt: number;
}

export type DatabaseViewType = 'table' | 'board' | 'calendar' | 'gallery' | 'list' | 'feed';

export interface DatabaseView {
  id: string;
  name: string;
  type: DatabaseViewType;
  groupByPropertyId?: string;
  filterPropertyId?: string;
  filterValue?: string;
  sortPropertyId?: string;
  sortDirection?: 'asc' | 'desc';
}

export interface DatabaseAutomation {
  id: string;
  name: string;
  trigger: 'page_added' | 'status_done' | 'priority_high';
  action: 'notify' | 'set_assignee' | 'create_followup' | 'trigger_webhook';
  actionParam?: string;
  active: boolean;
}

export interface DatabaseConfig {
  views: DatabaseView[];
  currentViewId: string;
  properties: DatabaseProperty[];
  records: DatabaseRecord[];
  automations?: DatabaseAutomation[];
}

// -------------------------------------------------------------
// Notion Sites (Publish to Web - Spec Section 5.1)
// -------------------------------------------------------------
export interface NotionSiteConfig {
  isPublished: boolean;
  customSlug: string;
  seoTitle: string;
  seoDescription: string;
  allowSearch: boolean;
  theme: 'light' | 'dark' | 'auto';
  publishedAt?: number;
}

// -------------------------------------------------------------
// Collaboration, Comments & Mentions (Spec Section 6)
// -------------------------------------------------------------
export interface CommentReply {
  id: string;
  author: string;
  avatar: string;
  content: string;
  timestamp: number;
}

export interface PageComment {
  id: string;
  author: string;
  avatar: string;
  content: string;
  timestamp: number;
  resolved: boolean;
  blockId?: string;
  replies?: CommentReply[];
}

export interface Collaborator {
  id: string;
  name: string;
  avatar: string;
  color: string;
  cursorPosition?: { x: number; y: number };
  currentPageId?: string;
  status: 'active' | 'idle';
}

export interface Teamspace {
  id: string;
  name: string;
  icon: string;
  description: string;
  access: 'open' | 'closed' | 'private';
  memberCount: number;
}

// -------------------------------------------------------------
// Autonomous Agents & AI (Spec Section 3)
// -------------------------------------------------------------
export interface NotionAgent {
  id: string;
  name: string;
  icon: string;
  description: string;
  systemPrompt: string;
  schedule: string;
  lastRun?: number;
  status: 'active' | 'idle' | 'running';
  runCount: number;
}

export interface MeetingTranscriptEntry {
  speaker: string;
  text: string;
  time: string;
}

export interface MeetingNote {
  id: string;
  title: string;
  timestamp: number;
  duration: string;
  transcript: MeetingTranscriptEntry[];
  summary: string;
  actionItems: string[];
}

export interface EnterpriseSearchCitation {
  pageId: string;
  pageTitle: string;
  pageIcon: string;
  snippet: string;
}

// -------------------------------------------------------------
// Security & Admin (Spec Section 7)
// -------------------------------------------------------------
export interface AuditLogEntry {
  id: string;
  action: string;
  user: string;
  target: string;
  timestamp: number;
  ip?: string;
  details?: string;
}

// -------------------------------------------------------------
// Page Specification (Core Spec Section 1)
// -------------------------------------------------------------
export interface Page {
  id: string;
  title: string;
  icon: string;
  coverImage?: string;
  parentId: string | null;
  content: string; // HTML or JSON string from Tiptap
  createdAt: number;
  updatedAt: number;
  isFavorite?: boolean;
  isTrash?: boolean;
  // Extended transformation specs:
  isLocked?: boolean;
  isVerified?: boolean;
  verifiedBy?: string;
  verifiedAt?: number;
  teamspaceId?: string | null;
  pageType?: 'document' | 'database';
  databaseConfig?: DatabaseConfig;
  siteConfig?: NotionSiteConfig;
  comments?: PageComment[];
  syncedBlocks?: Record<string, string>;
}

export interface SlashMenuItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: 'basic' | 'ai' | 'advanced' | 'media' | 'database';
  badge?: string;
  action: () => void;
}

export interface AIActionOption {
  id: string;
  label: string;
  icon: string;
  action: 'continue' | 'summarize' | 'improve' | 'fix_spelling' | 'change_tone' | 'brainstorm' | 'translate' | 'custom' | 'action_items';
  tone?: string;
  language?: string;
}
