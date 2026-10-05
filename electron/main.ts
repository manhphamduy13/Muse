import { app, BrowserWindow, ipcMain, net, safeStorage, shell } from 'electron';
import { createServer, IncomingMessage, ServerResponse } from 'http';
import { mkdir, readFile, stat, unlink, writeFile } from 'fs/promises';
import { createHash, randomBytes } from 'crypto';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

let mainWindow: BrowserWindow | null = null;
let localServer: ReturnType<typeof createServer> | null = null;

// Keep Chromium's GPU pipeline enabled for integrated Intel Xe graphics while
// avoiding unnecessary software rasterization on supported Windows systems.
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function buildPrompt(data: Record<string, unknown>) {
  const prompt = String(data.prompt || '');
  const context = String(data.context || '');
  const action = String(data.action || 'custom');

  switch (action) {
    case 'continue': return `Context before cursor:\n"${context}"\n\nContinue writing logically from this context.`;
    case 'summarize': return `Summarize the following text into key bullet points or a concise executive summary:\n\n"${context || prompt}"`;
    case 'improve': return `Improve the phrasing, clarity, and elegance of this text while preserving its core meaning:\n\n"${context || prompt}"`;
    case 'fix_spelling': return `Correct all grammar, spelling, and punctuation errors in the following text. Preserve original structure:\n\n"${context || prompt}"`;
    case 'change_tone': return `Rewrite the following text with a ${String(data.tone || 'professional')} tone:\n\n"${context || prompt}"`;
    case 'brainstorm': return `Brainstorm 6 creative, actionable ideas or angles for:\n\n"${prompt || context}"`;
    case 'translate': return `Translate the following text accurately into ${String(data.language || 'English')}:\n\n"${context || prompt}"`;
    default: return prompt || context || 'Generate a clear, useful Muse note';
  }
}

async function readJsonBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > 1_000_000) throw new Error('Request body is too large.');
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

async function handleAiRequest(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  try {
    const data = await readJsonBody(req);
    const apiKey = String(data.customApiKey || process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'No Gemini API key. Add one in Settings → Muse AI.' }));
      return;
    }

    const ai = new GoogleGenAI({ apiKey });
    const stream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      contents: buildPrompt(data),
      config: {
        systemInstruction: 'You are Muse AI, a focused writing and thinking assistant. Output direct, refined content matching the requested format. Do not add greetings or closing remarks. Provide only the requested text.',
      },
    });

    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Transfer-Encoding': 'chunked',
    });
    for await (const chunk of stream) {
      if (chunk.text) res.write(chunk.text);
    }
    res.end();
  } catch (error: any) {
    if (res.headersSent) {
      res.end();
      return;
    }
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: error?.message || 'Unable to reach Gemini AI.' }));
  }
}

async function serveRenderer(req: IncomingMessage, res: ServerResponse) {
  const distDir = path.resolve(__dirname, '../dist');
  const requestPath = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
  const relativePath = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '');
  let filePath = path.resolve(distDir, relativePath);

  if (!filePath.startsWith(distDir + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    if (!(await stat(filePath)).isFile()) throw new Error('Not a file');
  } catch {
    filePath = path.join(distDir, 'index.html');
  }

  try {
    const body = await readFile(filePath);
    res.writeHead(200, {
      'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': filePath.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
  }
}

function startLocalServer(): Promise<string> {
  return new Promise((resolve, reject) => {
    localServer = createServer((req, res) => {
      if (new URL(req.url || '/', 'http://127.0.0.1').pathname === '/api/ai/stream') {
        void handleAiRequest(req, res);
      } else {
        void serveRenderer(req, res);
      }
    });
    localServer.once('error', reject);
    localServer.listen(0, '127.0.0.1', () => {
      const address = localServer?.address();
      if (!address || typeof address === 'string') return reject(new Error('Could not start local app server.'));
      resolve(`http://127.0.0.1:${address.port}`);
    });
  });
}

function createWindow(appUrl?: string) {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 860,
    minHeight: 560,
    frame: false,
    titleBarStyle: 'hidden',
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      backgroundThrottling: true,
    },
    show: false,
  });

  // Graceful show when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Load URL
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
  if (!app.isPackaged && process.env.NODE_ENV !== 'production') {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadURL(appUrl || devUrl);
  }

  // Window state change notifications
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-change', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-change', false);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// App lifecycle
app.whenReady().then(async () => {
  const appUrl = app.isPackaged ? await startLocalServer() : undefined;
  createWindow(appUrl);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(appUrl);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    localServer?.close();
    app.quit();
  }
});

// IPC Window Controls
ipcMain.on('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.on('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});

ipcMain.on('window:close', () => {
  mainWindow?.close();
});

ipcMain.handle('window:isMaximized', () => {
  return mainWindow?.isMaximized() || false;
});

ipcMain.handle('app:getVersion', () => app.getVersion());

function compareVersions(left: string, right: string) {
  const a = left.replace(/^v/, '').split('.').map(value => Number.parseInt(value, 10) || 0);
  const b = right.replace(/^v/, '').split('.').map(value => Number.parseInt(value, 10) || 0);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if ((a[index] || 0) > (b[index] || 0)) return 1;
    if ((a[index] || 0) < (b[index] || 0)) return -1;
  }
  return 0;
}

ipcMain.handle('updater:check', async (_event, repository: string) => {
  const normalized = String(repository || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(normalized)) {
    throw new Error('Repository must use owner/repository format or a valid GitHub URL.');
  }

  const response = await fetch(`https://api.github.com/repos/${normalized}/releases/latest`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': `Muse/${app.getVersion()}`,
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(response.status === 404 ? 'This repository has no public release yet.' : `Unable to check for updates (${response.status}).`);
  }

  const release: any = await response.json();
  const latestVersion = String(release.tag_name || release.name || '').replace(/^v/, '');
  const currentVersion = app.getVersion();
  return {
    currentVersion,
    latestVersion,
    available: compareVersions(latestVersion, currentVersion) > 0,
    name: release.name,
    releaseUrl: release.html_url,
    publishedAt: release.published_at,
    notes: String(release.body || '').slice(0, 1200),
  };
});

ipcMain.handle('updater:open', async (_event, url: string) => {
  if (!/^https:\/\/github\.com\//i.test(String(url || ''))) {
    throw new Error('The update URL is not valid.');
  }
  await shell.openExternal(url);
  return true;
});

const oauthStorePath = () => path.join(app.getPath('userData'), 'google-oauth.json');
const githubStorePath = () => path.join(app.getPath('userData'), 'github-token.bin');
const localDatabasePath = (rawAccountId?: string) => {
  const accountId = String(rawAccountId || 'local').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 128) || 'local';
  return path.join(app.getPath('userData'), 'database', accountId, 'muse-workspace.json');
};

ipcMain.handle('storage:save', async (_event, rawPages: any, accountId?: string) => {
  if (!Array.isArray(rawPages)) throw new Error('Invalid local database.');
  const databasePath = localDatabasePath(accountId);
  await mkdir(path.dirname(databasePath), { recursive: true });
  await writeFile(databasePath, JSON.stringify({ schema: 'muse.workspace.v1', version: 1, accountId: accountId || 'local', updatedAt: new Date().toISOString(), pages: rawPages }, null, 2), 'utf8');
  return true;
});

ipcMain.handle('storage:restore', async (_event, accountId?: string) => {
  try {
    const document: any = JSON.parse(await readFile(localDatabasePath(accountId), 'utf8'));
    return document?.schema === 'muse.workspace.v1' && Array.isArray(document.pages) ? document.pages : null;
  } catch { return null; }
});

const normalizeRepository = (value: unknown) => String(value || '').trim()
  .replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/$/, '');

async function readGitHubToken() {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is unavailable on this device.');
  try { return safeStorage.decryptString(await readFile(githubStorePath())); }
  catch { throw new Error('Add a GitHub fine-grained token in Settings first.'); }
}

function githubConfig(raw: any) {
  const repository = normalizeRepository(raw?.repository);
  const branch = String(raw?.branch || 'main').trim();
  const databasePath = String(raw?.path || 'muse/database.json').trim().replace(/^\/+/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Repository must use owner/repository format.');
  if (!branch || !databasePath || databasePath.includes('..')) throw new Error('Invalid branch or database path.');
  return { repository, branch, databasePath };
}

async function githubRequest(url: string, token: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': `Muse/${app.getVersion()}`, ...(init.headers || {}) },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const body: any = await response.json().catch(() => ({}));
    throw new Error(body?.message || `GitHub request failed (${response.status}).`);
  }
  return response;
}

ipcMain.handle('github:save-token', async (_event, rawToken: string) => {
  const token = String(rawToken || '').trim();
  if (!token) { await unlink(githubStorePath()).catch(() => undefined); return true; }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is unavailable on this device.');
  await mkdir(path.dirname(githubStorePath()), { recursive: true });
  await writeFile(githubStorePath(), safeStorage.encryptString(token));
  return true;
});

ipcMain.handle('github:has-token', async () => stat(githubStorePath()).then(() => true).catch(() => false));

ipcMain.handle('github:pull-database', async (_event, raw: any) => {
  const { repository, branch, databasePath } = githubConfig(raw);
  const token = await readGitHubToken();
  const encodedPath = databasePath.split('/').map(encodeURIComponent).join('/');
  const response = await githubRequest(`https://api.github.com/repos/${repository}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`, token);
  const file: any = await response.json();
  const document = JSON.parse(Buffer.from(String(file.content || '').replace(/\n/g, ''), 'base64').toString('utf8'));
  if (document?.schema !== 'muse.workspace.v1' || !Array.isArray(document.pages)) throw new Error('This file is not a Muse workspace database.');
  return { pages: document.pages, commitSha: file.sha };
});

ipcMain.handle('github:push-database', async (_event, raw: any) => {
  const { repository, branch, databasePath } = githubConfig(raw);
  const token = await readGitHubToken();
  const encodedPath = databasePath.split('/').map(encodeURIComponent).join('/');
  const apiUrl = `https://api.github.com/repos/${repository}/contents/${encodedPath}`;
  const existingResponse = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': `Muse/${app.getVersion()}` }, signal: AbortSignal.timeout(20_000) });
  const existing: any = existingResponse.ok ? await existingResponse.json() : null;
  if (!existingResponse.ok && existingResponse.status !== 404) throw new Error(`Unable to inspect GitHub database (${existingResponse.status}).`);
  const database = { schema: 'muse.workspace.v1', version: 1, exportedAt: new Date().toISOString(), pages: Array.isArray(raw.pages) ? raw.pages : [] };
  const response = await githubRequest(apiUrl, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `Muse database sync ${new Date().toISOString()}`, branch, content: Buffer.from(JSON.stringify(database, null, 2), 'utf8').toString('base64'), ...(existing?.sha ? { sha: existing.sha } : {}) }),
  });
  const result: any = await response.json();
  return { commitSha: result.commit.sha, url: result.commit.html_url };
});
const toBase64Url = (value: Buffer) => value.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

async function fetchGoogleProfile(accessToken: string) {
  const response = await net.fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Unable to read the Google profile (${response.status}).`);
  const profile: any = await response.json();
  return {
    uid: String(profile.sub || ''),
    email: profile.email || null,
    displayName: profile.name || profile.email || 'Google User',
    photoURL: profile.picture || null,
  };
}

async function exchangeGoogleToken(parameters: URLSearchParams) {
  const response = await net.fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: parameters.toString(),
    signal: AbortSignal.timeout(20_000),
  });
  const data: any = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.error_description || data.error || 'Google did not provide an access token.');
  return data;
}

async function saveGoogleSession(clientId: string, refreshToken: string) {
  if (!refreshToken || !safeStorage.isEncryptionAvailable()) return;
  await mkdir(path.dirname(oauthStorePath()), { recursive: true });
  await writeFile(oauthStorePath(), JSON.stringify({
    clientId,
    refreshToken: safeStorage.encryptString(refreshToken).toString('base64'),
  }), 'utf8');
}

ipcMain.handle('auth:google-sign-in', async (_event, rawClientId: string) => {
  const clientId = String(rawClientId || '').trim();
  if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    throw new Error('Add a Desktop OAuth Client ID in Settings → Google Drive.');
  }

  const state = toBase64Url(randomBytes(24));
  const verifier = toBase64Url(randomBytes(48));
  const challenge = toBase64Url(createHash('sha256').update(verifier).digest());

  const authorizationCode = await new Promise<{ code: string; redirectUri: string }>((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error, code?: string, redirectUri?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callbackServer.close();
      if (error) reject(error);
      else resolve({ code: code!, redirectUri: redirectUri! });
    };
    const callbackServer = createServer((request, response) => {
      const address = callbackServer.address();
      if (!address || typeof address === 'string') return finish(new Error('The OAuth callback server is unavailable.'));
      const callback = new URL(request.url || '/', `http://127.0.0.1:${address.port}`);
      if (callback.pathname !== '/oauth/callback') {
        response.writeHead(404); response.end('Not Found'); return;
      }
      if (callback.searchParams.get('state') !== state) {
        response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Invalid OAuth state.');
        finish(new Error('The Google OAuth state is invalid.')); return;
      }
      const error = callback.searchParams.get('error');
      const code = callback.searchParams.get('code');
      if (error || !code) {
        response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Authorization cancelled.');
        finish(new Error(error === 'access_denied' ? 'Google sign-in was cancelled.' : `Google OAuth: ${error || 'missing code'}`)); return;
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><meta charset="utf-8"><title>Muse</title><style>body{font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0;background:#10131b;color:#f5f7fb}.card{padding:32px 40px;border-radius:20px;background:#202532;text-align:center}b{color:#8c7cff}</style><div class="card"><h2>Google Drive connected</h2><p>You can close this tab and return to <b>Muse</b>.</p></div>');
      finish(undefined, code, `http://127.0.0.1:${address.port}/oauth/callback`);
    });
    const timer = setTimeout(() => finish(new Error('Google sign-in timed out.')), 180_000);
    callbackServer.listen(0, '127.0.0.1', async () => {
      const address = callbackServer.address();
      if (!address || typeof address === 'string') return finish(new Error('Unable to start the OAuth callback server.'));
      const redirectUri = `http://127.0.0.1:${address.port}/oauth/callback`;
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile https://www.googleapis.com/auth/drive.file',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        access_type: 'offline',
        prompt: 'consent select_account',
        state,
      }).toString();
      try { await shell.openExternal(authUrl.toString()); } catch (error: any) { finish(error); }
    });
  });

  const token = await exchangeGoogleToken(new URLSearchParams({
    client_id: clientId,
    code: authorizationCode.code,
    code_verifier: verifier,
    redirect_uri: authorizationCode.redirectUri,
    grant_type: 'authorization_code',
  }));
  await saveGoogleSession(clientId, token.refresh_token);
  return { accessToken: token.access_token, profile: await fetchGoogleProfile(token.access_token) };
});

ipcMain.handle('auth:google-restore', async () => {
  try {
    const stored = JSON.parse(await readFile(oauthStorePath(), 'utf8'));
    if (!safeStorage.isEncryptionAvailable()) return null;
    const refreshToken = safeStorage.decryptString(Buffer.from(stored.refreshToken, 'base64'));
    const token = await exchangeGoogleToken(new URLSearchParams({
      client_id: stored.clientId,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }));
    return { accessToken: token.access_token, profile: await fetchGoogleProfile(token.access_token) };
  } catch {
    return null;
  }
});

ipcMain.handle('auth:google-logout', async () => {
  try { await unlink(oauthStorePath()); } catch {}
  return true;
});
