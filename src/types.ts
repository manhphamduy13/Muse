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
}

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
  density: 'compact' | 'comfortable';
  effectsMode: 'balanced' | 'full' | 'low-power';
  reduceMotion: boolean;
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

declare global {
  interface Window {
    electronAPI?: {
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      isMaximized: () => Promise<boolean>;
      getVersion: () => Promise<string>;
      checkForUpdates: (repository: string) => Promise<UpdateInfo>;
      openUpdate: (url: string) => Promise<boolean>;
      googleSignIn: (clientId: string) => Promise<{ accessToken: string; profile: UserProfile }>;
      restoreGoogleAuth: () => Promise<{ accessToken: string; profile: UserProfile } | null>;
      googleLogout: () => Promise<boolean>;
      saveGitHubToken: (token: string) => Promise<boolean>;
      hasGitHubToken: () => Promise<boolean>;
      githubPushDatabase: (config: { repository: string; branch: string; path: string; pages: Page[] }) => Promise<{ commitSha: string; url: string }>;
      githubPullDatabase: (config: { repository: string; branch: string; path: string }) => Promise<{ pages: Page[]; commitSha: string }>;
      saveLocalDatabase: (pages: Page[], accountId?: string) => Promise<boolean>;
      restoreLocalDatabase: (accountId?: string) => Promise<Page[] | null>;
      platform: string;
      onMaximizeChange: (callback: (isMaximized: boolean) => void) => () => void;
    };
  }
}

export interface SlashMenuItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: 'basic' | 'ai' | 'advanced';
  action: () => void;
}

export interface AIActionOption {
  id: string;
  label: string;
  icon: string;
  action: 'continue' | 'summarize' | 'improve' | 'fix_spelling' | 'change_tone' | 'brainstorm' | 'translate' | 'custom';
  tone?: string;
  language?: string;
}
