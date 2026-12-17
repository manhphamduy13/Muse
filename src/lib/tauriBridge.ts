/**
 * Tauri 2.0 IPC Bridge & Hybrid Runtime
 * Bridges Frontend calls to Rust backend via Tauri IPC,
 * with seamless fallback when running in browser.
 */

import type { Page } from '../types';

export const isTauri = (): boolean => {
  return typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);
};

export async function tauriInvoke<T = any>(cmd: string, args?: Record<string, any>): Promise<T | null> {
  if (isTauri()) {
    try {
      // Dynamic import to avoid runtime errors when not in Tauri
      const { invoke } = await import('@tauri-apps/api/core');
      return await invoke<T>(cmd, args);
    } catch (err) {
      console.warn(`[Tauri IPC] ${cmd} fallback:`, err);
      return null;
    }
  }
  return null;
}

export async function tauriControlWindow(action: 'minimize' | 'maximize' | 'close') {
  if (isTauri()) {
    await tauriInvoke(`${action}_window`);
    return;
  }
  if (action === 'close') {
    window.close();
  }
}

export async function tauriGetPages(): Promise<Page[] | null> {
  const result = await tauriInvoke<any[]>('get_pages');
  if (result && Array.isArray(result)) {
    return result.map(p => {
      let metadata: Partial<Page> = {};
      try { metadata = p.metadata_json ? JSON.parse(p.metadata_json) : {}; } catch { metadata = {}; }
      return ({
      ...metadata,
      id: p.id,
      title: p.title,
      icon: p.icon,
      coverImage: p.cover,
      parentId: p.parent_id,
      content: p.content,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      isFavorite: p.is_favorite,
      isVerified: p.is_verified,
      isLocked: p.is_locked,
      pageType: p.page_type,
      databaseConfig: (() => {
        if (!p.database_config) return undefined;
        try { return JSON.parse(p.database_config); } catch { return undefined; }
      })(),
    });
    });
  }
  return null;
}

export async function tauriSavePage(page: Page): Promise<boolean> {
  const res = await tauriInvoke('save_page', {
    page: {
      id: page.id,
      title: page.title,
      parent_id: page.parentId,
      icon: page.icon || '📄',
      cover: page.coverImage || null,
      is_favorite: Boolean(page.isFavorite),
      is_verified: Boolean(page.isVerified),
      is_locked: Boolean(page.isLocked),
      page_type: page.pageType || 'document',
      content: page.content || '',
      database_config: page.databaseConfig ? JSON.stringify(page.databaseConfig) : null,
      metadata_json: JSON.stringify(page),
      created_at: page.createdAt,
      updated_at: page.updatedAt,
    },
  });
  return res !== null;
}

export async function tauriDeletePage(id: string): Promise<boolean> {
  const res = await tauriInvoke('delete_page', { id });
  return res !== null;
}

export type LaunchWorkspace = {
  path: string;
  name: string;
  content: string;
};

export async function tauriGetLaunchWorkspace(): Promise<LaunchWorkspace | null> {
  return await tauriInvoke<LaunchWorkspace>('get_launch_workspace');
}

export async function tauriSaveWorkspaceFile(path: string, content: string): Promise<boolean> {
  return (await tauriInvoke<boolean>('save_workspace_file', { path, content })) === true;
}
