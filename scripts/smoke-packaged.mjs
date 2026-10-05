import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';

const executable = path.resolve(process.argv[2] || 'release/win-unpacked/Muse.exe');
const environment = { ...process.env };
delete environment.ELECTRON_RUN_AS_NODE;
const testProfile = await mkdtemp(path.join(os.tmpdir(), 'luma-smoke-'));

const child = spawn(executable, ['--remote-debugging-port=9333', '--remote-allow-origins=*', `--user-data-dir=${testProfile}`], {
  env: environment,
  windowsHide: true,
  stdio: 'ignore',
});

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function waitForDebugPage() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const pages = await fetch('http://127.0.0.1:9333/json/list').then(response => response.json());
      const page = pages.find(item => item.type === 'page' && item.url.startsWith('http://127.0.0.1:'));
      if (page) return page;
    } catch {}
    await delay(250);
  }
  throw new Error('Packaged renderer did not become ready.');
}

function evaluate(webSocketUrl, expression, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(webSocketUrl);
    const timer = setTimeout(() => reject(new Error('CDP evaluation timed out.')), timeout);
    socket.addEventListener('open', () => socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })));
    socket.addEventListener('message', event => {
      const message = JSON.parse(String(event.data));
      if (message.id !== 1) return;
      clearTimeout(timer);
      socket.close();
      resolve(message);
    });
    socket.addEventListener('error', reject);
  });
}

try {
  let page = await waitForDebugPage();
  await delay(5000);
  page = await waitForDebugPage();
  console.log('smoke: renderer ready');
  const rootResponse = await fetch(page.url);
  const html = await rootResponse.text();
  const aiResponse = await fetch(new URL('/api/ai/stream', page.url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'custom', prompt: 'smoke test' }),
  });

  let oauthValidation = { valid: true, message: 'skipped' };
  if (!process.env.SMOKE_SKIP_OAUTH) {
    const oauthResponse = await evaluate(page.webSocketDebuggerUrl, `window.electronAPI.googleSignIn('invalid-client').then(() => ({ valid: false, message: 'unexpected success' })).catch(error => ({ valid: error.message.includes('Desktop OAuth'), message: error.message }))`, 10000);
    oauthValidation = oauthResponse?.result?.result?.value;
    console.log('smoke: oauth validation evaluated');
    if (!oauthValidation?.valid) throw new Error(`Google OAuth IPC validation failed: ${oauthValidation?.message || 'no result'}`);
  }

  const githubResponse = await evaluate(page.webSocketDebuggerUrl, `window.electronAPI.githubPullDatabase({ repository: 'invalid', branch: 'main', path: 'muse/database.json' }).then(() => false).catch(error => error.message.includes('owner/repository'))`);
  const githubValidation = githubResponse?.result?.result?.value;
  if (!githubValidation) throw new Error('GitHub database IPC validation failed.');
  const localResponse = await evaluate(page.webSocketDebuggerUrl, `window.electronAPI.saveLocalDatabase([{ id: 'smoke', title: 'Smoke', parentId: null, content: '<p>ok</p>', icon: '✦', createdAt: 1, updatedAt: 1 }]).then(() => window.electronAPI.restoreLocalDatabase()).then(pages => Array.isArray(pages) && pages[0]?.id === 'smoke')`, 10000);
  const localDatabaseValidation = localResponse?.result?.result?.value;
  if (!localDatabaseValidation) throw new Error('Local database IPC validation failed.');

  let updater = 'skipped';
  if (process.env.SMOKE_UPDATE_REPO) {
    console.log('smoke: updater started');
    const result = await evaluate(page.webSocketDebuggerUrl, `window.electronAPI.checkForUpdates(${JSON.stringify(process.env.SMOKE_UPDATE_REPO)}).then(value => value).catch(error => ({ error: error.message }))`, 30000);
    const value = result?.result?.result?.value;
    if (value?.error) throw new Error(`Updater IPC failed: ${value.error}`);
    if (!value?.latestVersion || !value?.currentVersion) throw new Error(`Updater IPC did not return version information: ${JSON.stringify(result)}`);
    updater = `${value.currentVersion}->${value.latestVersion}`;
    console.log('smoke: updater complete');
  }

  console.log('smoke: closing app');
  await evaluate(page.webSocketDebuggerUrl, 'window.electronAPI.close()');
  const exitCode = await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    delay(5000).then(() => 'timeout'),
  ]);

  if (rootResponse.status !== 200 || !html.includes('<div id="root"></div>')) throw new Error('Renderer endpoint failed.');
  if (aiResponse.status !== 400) throw new Error(`AI route returned ${aiResponse.status} without a key.`);
  if (exitCode === 'timeout') throw new Error('Close IPC did not exit the application.');

  console.log(JSON.stringify({ renderer: 200, aiWithoutKey: 400, oauthValidation: process.env.SMOKE_SKIP_OAUTH ? 'skipped' : oauthValidation.valid, githubValidation, localDatabaseValidation, updater, closeIpc: 'ok', exitCode }));
} catch (error) {
  child.kill();
  console.error(error);
  process.exitCode = 1;
} finally {
  await rm(testProfile, { recursive: true, force: true }).catch(() => undefined);
}
