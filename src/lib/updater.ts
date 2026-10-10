import type { UpdateInfo } from '../types';
import { tauriInvoke } from './tauriBridge';

declare const __APP_VERSION__: string;

function compareVersions(a: string, b: string) {
  const left = a.replace(/^v/, '').split(/[.-]/).map((part) => Number(part) || 0);
  const right = b.replace(/^v/, '').split(/[.-]/).map((part) => Number(part) || 0);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    if ((left[index] || 0) !== (right[index] || 0)) return (left[index] || 0) - (right[index] || 0);
  }
  return 0;
}

export const APP_VERSION = __APP_VERSION__;

export async function checkForUpdates(repository: string): Promise<UpdateInfo | null> {
  const clean = repository.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(clean)) return null;
  const response = await fetch(`https://api.github.com/repos/${clean}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) throw new Error(`Update check failed (${response.status}).`);
  const release = await response.json();
  const latestVersion = String(release.tag_name || '').replace(/^v/, '');
  return {
    currentVersion: APP_VERSION,
    latestVersion,
    available: compareVersions(latestVersion, APP_VERSION) > 0,
    name: release.name,
    releaseUrl: release.html_url,
    publishedAt: release.published_at,
    notes: release.body,
  };
}

export async function openUpdatePage(url?: string) {
  if (!url) return;
  const opened = await tauriInvoke<boolean>('open_external_url', { url });
  if (opened === null) window.open(url, '_blank', 'noopener,noreferrer');
}
