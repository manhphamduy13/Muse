import type { Page, Teamspace } from '../types';

export const WORKSPACE_SCHEMA = 'muse.workspace.v2';

export interface WorkspaceDocument {
  schema: typeof WORKSPACE_SCHEMA;
  formatVersion: 2;
  app: 'Muse Notion';
  exportedAt: string;
  pages: Page[];
  teamspaces: Teamspace[];
}

export function createWorkspaceDocument(pages: Page[], teamspaces: Teamspace[]): WorkspaceDocument {
  return {
    schema: WORKSPACE_SCHEMA,
    formatVersion: 2,
    app: 'Muse Notion',
    exportedAt: new Date().toISOString(),
    pages,
    teamspaces,
  };
}

export function parseWorkspaceDocument(value: unknown): Pick<WorkspaceDocument, 'pages' | 'teamspaces'> {
  const input = value as { pages?: unknown; teamspaces?: unknown } | Page[];
  const pages = Array.isArray(input) ? input : input?.pages;
  if (!Array.isArray(pages) || !pages.length) throw new Error('This file does not contain a Muse workspace.');
  const validPages = pages.filter((page): page is Page => Boolean(page && typeof page.id === 'string' && typeof page.title === 'string'));
  if (!validPages.length) throw new Error('This workspace contains no valid pages.');
  const teamspaces = !Array.isArray(input) && Array.isArray(input?.teamspaces)
    ? input.teamspaces.filter((teamspace): teamspace is Teamspace => Boolean(teamspace && typeof teamspace.id === 'string' && typeof teamspace.name === 'string'))
    : [];
  return { pages: validPages, teamspaces };
}
