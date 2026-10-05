import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  checkForUpdates: (repository: string) => ipcRenderer.invoke('updater:check', repository),
  openUpdate: (url: string) => ipcRenderer.invoke('updater:open', url),
  googleSignIn: (clientId: string) => ipcRenderer.invoke('auth:google-sign-in', clientId),
  restoreGoogleAuth: () => ipcRenderer.invoke('auth:google-restore'),
  googleLogout: () => ipcRenderer.invoke('auth:google-logout'),
  saveGitHubToken: (token: string) => ipcRenderer.invoke('github:save-token', token),
  hasGitHubToken: () => ipcRenderer.invoke('github:has-token'),
  githubPushDatabase: (config: unknown) => ipcRenderer.invoke('github:push-database', config),
  githubPullDatabase: (config: unknown) => ipcRenderer.invoke('github:pull-database', config),
  saveLocalDatabase: (pages: unknown, accountId?: string) => ipcRenderer.invoke('storage:save', pages, accountId),
  restoreLocalDatabase: (accountId?: string) => ipcRenderer.invoke('storage:restore', accountId),

  // Platform info
  platform: process.platform,

  // Event listeners for window state changes
  onMaximizeChange: (callback: (isMax: boolean) => void) => {
    const handler = (_: any, isMax: boolean) => callback(isMax);
    ipcRenderer.on('window:maximized-change', handler);
    return () => ipcRenderer.removeListener('window:maximized-change', handler);
  },
});
