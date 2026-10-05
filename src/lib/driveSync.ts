import { Page } from '../types';
import { getAccessToken } from './auth';

const DRIVE_FILE_NAME = 'muse_workspace_db.json';

export interface DriveFileInfo {
  id: string;
  name: string;
  modifiedTime?: string;
}

export interface WorkspaceDriveData {
  version: number;
  appName: string;
  updatedAt: string;
  pages: Page[];
}

/**
 * Searches for the workspace file in user's Google Drive
 */
export async function findDriveWorkspaceFile(): Promise<DriveFileInfo | null> {
  const token = await getAccessToken();
  if (!token) throw new Error('Google Drive is not connected.');

  const query = encodeURIComponent(`name = '${DRIVE_FILE_NAME}' and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime)`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Unable to find the Google Drive database (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  if (data.files && data.files.length > 0) {
    return data.files[0];
  }
  return null;
}

/**
 * Downloads workspace pages from Google Drive
 */
export async function downloadFromDrive(fileId: string): Promise<Page[]> {
  const token = await getAccessToken();
  if (!token) throw new Error('Google Drive is not connected.');

  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Unable to download the Google Drive database (${response.status}).`);
  }

  const data: WorkspaceDriveData = await response.json();
  return data.pages || [];
}

/**
 * Uploads (create or update) workspace pages to Google Drive
 */
export async function uploadToDrive(pages: Page[], existingFileId?: string | null): Promise<DriveFileInfo> {
  const token = await getAccessToken();
  if (!token) throw new Error('Google Drive is not connected.');

  const payload: WorkspaceDriveData = {
    version: 1,
    appName: 'Muse',
    updatedAt: new Date().toISOString(),
    pages,
  };

  const fileContent = JSON.stringify(payload, null, 2);

  // If we already know the fileId, perform a PATCH update
  let targetFileId = existingFileId;
  if (!targetFileId) {
    const existing = await findDriveWorkspaceFile();
    if (existing) {
      targetFileId = existing.id;
    }
  }

  if (targetFileId) {
    // Update existing file content
    const patchUrl = `https://www.googleapis.com/upload/drive/v3/files/${targetFileId}?uploadType=media`;
    const response = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: fileContent,
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Unable to update the Google Drive database: ${err}`);
    }

    const updated = await response.json();
    return {
      id: updated.id || targetFileId,
      name: DRIVE_FILE_NAME,
      modifiedTime: new Date().toISOString(),
    };
  } else {
    // Create new file via multipart upload
    const metadata = {
      name: DRIVE_FILE_NAME,
      mimeType: 'application/json',
      description: 'Muse Workspace Database',
    };

    const boundary = '-------314159265358979323846';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const multipartRequestBody =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      fileContent +
      closeDelimiter;

    const createUrl = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
    const response = await fetch(createUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartRequestBody,
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Unable to create the Google Drive database: ${err}`);
    }

    const created = await response.json();
    return {
      id: created.id,
      name: created.name || DRIVE_FILE_NAME,
      modifiedTime: new Date().toISOString(),
    };
  }
}

/**
 * Permanently deletes workspace file from Google Drive (with explicit confirmation requirement)
 */
export async function deleteWorkspaceFileFromDrive(fileId: string): Promise<boolean> {
  const token = await getAccessToken();
  if (!token) throw new Error('Google Drive is not connected.');

  const deleteUrl = `https://www.googleapis.com/drive/v3/files/${fileId}`;
  const response = await fetch(deleteUrl, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  return response.ok;
}
