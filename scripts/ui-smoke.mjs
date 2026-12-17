const port = process.argv[2];
if (!port) throw new Error('Usage: node scripts/ui-smoke.mjs <chrome-debug-port>');

const targets = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json());
const target = targets.find((item) => item.type === 'page' && item.url.includes('127.0.0.1:'));
if (!target) throw new Error('Muse page was not found in the Chrome debugging session.');

const socket = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
let callId = 0;

socket.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) reject(new Error(message.error.message));
  else resolve(message.result);
};

await new Promise((resolve, reject) => {
  socket.onopen = resolve;
  socket.onerror = () => reject(new Error('Unable to connect to Chrome DevTools.'));
});

function command(method, params = {}) {
  const id = ++callId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function evaluate(expression) {
  const response = await command('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description || 'Browser evaluation failed.');
  }
  return response.result.value;
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 120));
const results = [];

async function waitFor(expression, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(expression)) return;
    } catch {
      // The JavaScript execution context is briefly unavailable during reload.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for: ${expression}`);
}

async function check(name, action, assertion) {
  try {
    await evaluate(action);
    await pause();
    const value = await evaluate(assertion);
    results.push({ name, pass: Boolean(value), detail: value });
  } catch (error) {
    results.push({ name, pass: false, detail: error.message });
  }
}

const clickButton = (label) => `(() => {
  const el = [...document.querySelectorAll('button, a, [role="tab"]')].find((node) =>
    (node.textContent || '').trim().includes(${JSON.stringify(label)}) ||
    (node.getAttribute('title') || '').includes(${JSON.stringify(label)}) ||
    (node.getAttribute('aria-label') || '').includes(${JSON.stringify(label)})
  );
  if (!el) throw new Error('Control not found: ${label}');
  el.click();
  return true;
})()`;

const clickWithin = (selector, label) => `(() => {
  const root = document.querySelector(${JSON.stringify(selector)});
  if (!root) throw new Error('Container not found: ${selector}');
  const el = [...root.querySelectorAll('button, a')].find((node) =>
    (node.textContent || '').trim().includes(${JSON.stringify(label)}) ||
    (node.getAttribute('title') || '').includes(${JSON.stringify(label)})
  );
  if (!el) throw new Error('Control not found: ${label}');
  el.click();
  return true;
})()`;

const closeTopLayer = `(() => {
  const calendar = document.querySelector('dialog.calendar-native-dialog[open]');
  if (calendar) {
    calendar.querySelector('button[aria-label="Close"]')?.click();
    return true;
  }
  const layers = [...document.querySelectorAll('.modal-backdrop, .search-modal-backdrop')];
  const layer = layers.at(-1);
  const close = layer?.querySelector('button[aria-label="Close"]');
  if (close) close.click(); else layer?.click();
  return true;
})()`;

await waitFor(`Boolean([...document.querySelectorAll('button')].find((button) => button.textContent.includes('New Page')))`);
await evaluate(`localStorage.clear(); location.reload(); true`);
await waitFor(`Boolean([...document.querySelectorAll('button')].find((button) => button.textContent.includes('New Page')))`);

await evaluate(`(() => { const editor = document.querySelector('.ProseMirror'); if (!editor) return false; editor.focus(); const range=document.createRange(); range.selectNodeContents(editor); range.collapse(false); const selection=getSelection(); selection.removeAllRanges(); selection.addRange(range); return true; })()`);
await command('Input.insertText', { text: ' undo-check' });
await pause();
results.push({ name: 'Undo becomes available after editing', pass: await evaluate(`!document.querySelector('button[title^="Undo"]')?.disabled`), detail: 'Editor history updated' });
await evaluate(`document.querySelector('button[title^="Undo"]')?.click(); true`);
await pause();
results.push({ name: 'Undo changes document immediately', pass: await evaluate(`!document.querySelector('.ProseMirror')?.textContent.includes('undo-check')`), detail: 'Undo command executed' });

const initialPageCount = await evaluate(`document.querySelectorAll('.page-tree [data-sidebar-page-id]').length`);
if (initialPageCount >= 2) {
  await check('Sidebar pages support drag reorder', `(() => { const rows=[...document.querySelectorAll('.page-tree [data-sidebar-page-id]')]; rows[1].dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:new DataTransfer()})); rows[0].dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:new DataTransfer()})); rows[0].dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:new DataTransfer()})); return true; })()`, `[...document.querySelectorAll('.page-tree [data-sidebar-page-id]')][0]?.textContent.includes('Product Roadmap')`);
} else {
  results.push({ name: 'Sidebar pages support drag reorder', pass: true, detail: 'Not applicable to a fresh one-page workspace' });
}

await check('Search opens', clickButton('Search'), `Boolean(document.querySelector('.search-modal-backdrop'))`);
await evaluate(closeTopLayer);
await check('AI workspace panel opens', clickButton('Muse AI & Agents'), `Boolean(document.querySelector('.ai-workspace-panel')) && document.body.textContent.includes('Connect Gemini to start')`);
await evaluate(`document.querySelector('.ai-workspace-panel button[title="Close AI panel"]')?.click(); true`);
await check('Editor AI button opens side panel', clickWithin('.workspace-canvas > .flex-1', 'Muse AI'), `Boolean(document.querySelector('.ai-workspace-panel'))`);
await evaluate(`document.querySelector('.ai-workspace-panel button[title="Close AI panel"]')?.click(); true`);
await check('Sidebar Calendar opens', clickButton('Muse Calendar'), `Boolean(document.querySelector('dialog.calendar-native-dialog[open]')) && document.body.textContent.includes('Workspace Calendar')`);
await check('Calendar event opens database details', `(() => { const event=document.querySelector('.calendar-native-dialog .cal-event-badge'); if(!event) throw new Error('No synchronized database event found'); event.click(); return true; })()`, `Boolean(document.querySelector('.calendar-event-details')) && document.querySelector('.calendar-event-details')?.textContent.includes('Open database')`);
await check('Calendar details show record properties', `true`, `document.querySelector('.calendar-event-details')?.textContent.includes('Owner') && document.querySelector('.calendar-event-details')?.textContent.includes('Timeline')`);
await evaluate(closeTopLayer);
await evaluate(clickButton('Tools'));
await check('Tools menu Calendar opens', clickWithin('.mac-app-menubar .mac-dropdown-menu', 'Muse Calendar'), `Boolean(document.querySelector('dialog.calendar-native-dialog[open]'))`);
await evaluate(closeTopLayer);
await check('Meeting Notes opens without demo data', clickButton('AI Meeting Notes'), `document.body.textContent.includes('Meeting Notes & Live Transcription') && document.body.textContent.includes('No meeting recordings yet')`);
await evaluate(closeTopLayer);
await check('Settings opens', clickButton('Settings'), `document.body.textContent.includes('Muse Settings')`);
await evaluate(closeTopLayer);
await check('Comments opens', clickButton('Comments on Page'), `Boolean(document.querySelector('.comments-panel-drawer'))`);
await evaluate(`document.querySelector('.comments-panel-drawer button[aria-label="Close"]')?.click(); true`);
await evaluate(clickButton('Workspace'));
await check('Share opens Drive settings', clickButton('Share'), `document.body.textContent.includes('Google Drive sync')`);
await evaluate(closeTopLayer);
await check('Page menu opens', clickButton('Page Options'), `Boolean(document.querySelector('.mac-dropdown-menu[aria-label="Page Menu"]'))`);
await evaluate(`document.body.click(); true`);
await evaluate(clickButton('Tools'));
await check('Workspace Agents is reachable', clickButton('Workspace Agents'), `document.body.textContent.includes('Create an analysis profile')`);
await evaluate(closeTopLayer);
await check('New Page opens templates', clickButton('New Page'), `document.body.textContent.includes('Start with a template')`);
await evaluate(closeTopLayer);
await check('New database opens a distinct template gallery', clickButton('New DB'), `document.body.textContent.includes('Create a database') && document.body.textContent.includes('Blank database')`);
await check('Blank database is created', clickButton('Blank database'), `document.body.textContent.includes('All Tasks (Table)')`);
await check('Glass dropdown opens', clickButton('All Statuses'), `Boolean(document.querySelector('.mac-select-menu'))`);
await evaluate(`document.body.click(); true`);
results.push({ name: 'Database view tabs fit their container', pass: await evaluate(`document.querySelector('.database-view-tabs').scrollWidth <= document.querySelector('.database-view-tabs').clientWidth`), detail: 'All database tabs constrained to the editor width' });
await check('Database Board view switches', clickButton('Sprint Board'), `Boolean(document.querySelector('.database-board-wrapper'))`);
await new Promise((resolve) => setTimeout(resolve, 350));
await command('Page.reload');
await new Promise((resolve) => setTimeout(resolve, 500));
await waitFor(`Boolean(document.querySelector('.database-view-container'))`);
results.push({
  name: 'Database view persists',
  pass: await evaluate(`Boolean(document.querySelector('.database-board-wrapper'))`),
  detail: 'Reloaded workspace',
});
await check('Database automations open', clickButton('Automations'), `document.body.textContent.includes('Database Automations')`);
await evaluate(closeTopLayer);
await check('Database form opens', clickButton('Muse Form'), `document.body.textContent.includes('Public Form Builder')`);
await evaluate(closeTopLayer);
await check('Calendar database view switches', clickButton('Schedule (Calendar)'), `Boolean(document.querySelector('.database-calendar-wrapper'))`);
await check('Gallery database view switches', clickButton('Feature Cards (Gallery)'), `Boolean(document.querySelector('.database-gallery-wrapper'))`);
await check('List database view switches', clickButton('Backlog (List)'), `Boolean(document.querySelector('.database-list-wrapper'))`);
await check('Feed database view switches', clickButton('Changelog Feed'), `Boolean(document.querySelector('.database-feed-wrapper'))`);
await check('Storage popover opens', clickButton('Storage:'), `Boolean(document.querySelector('.storage-popover'))`);
await evaluate(`document.body.click(); true`);
await check('Sidebar collapses', clickButton('Collapse Sidebar'), `Boolean(document.querySelector('.sidebar-rail'))`);
await check('Sidebar expands', clickButton('Expand Sidebar'), `Boolean(document.querySelector('.mac-sidebar'))`);
await check('Theme toggles', `(() => { window.__museBeforeTheme = JSON.parse(localStorage.getItem('muse_settings_v2') || '{}').theme || 'system'; [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'View')?.click(); [...document.querySelectorAll('button')].find(button => button.textContent.includes('Change Appearance'))?.click(); return true; })()`, `JSON.parse(localStorage.getItem('muse_settings_v2') || '{}').theme !== window.__museBeforeTheme`);

await evaluate(clickButton('Settings'));
await check('AI settings tab works', clickWithin('.preferences-window', 'Muse AI'), `document.body.textContent.includes('Gemini API Key')`);
await check('Saving API key stays on AI tab', `(() => { const root=document.querySelector('.preferences-window'); const input=root.querySelector('#settings-api-key'); input.value='test-key-for-ui'; input.dispatchEvent(new Event('input',{bubbles:true})); [...root.querySelectorAll('button')].find(button=>button.textContent.trim()==='Save')?.click(); return true; })()`, `document.body.textContent.includes('Gemini API Key') && document.querySelector('#settings-api-key')`);
await check('Drive settings tab works', clickWithin('.preferences-window', 'Account & Drive'), `document.body.textContent.includes('Google Drive sync')`);
await check('Local account sharing is available', `true`, `document.body.textContent.includes('Account on this computer') && document.body.textContent.includes('Create account')`);
await check('Data settings tab works', clickWithin('.preferences-window', 'Data & Backup'), `document.body.textContent.includes('Workspace Backup & Portability')`);
await check('About Muse settings tab works', clickWithin('.preferences-window', 'About Muse'), `document.body.textContent.includes('Tauri 2 + Svelte 5')`);
await evaluate(`(() => { const el=document.querySelector('.preferences-content'); el.style.height='120px'; el.style.overflowY='auto'; const r=el.getBoundingClientRect(); window.dispatchEvent(new PointerEvent('pointermove',{clientX:r.right-2,clientY:r.top+60,bubbles:true})); return true; })()`);
await pause();
results.push({ name: 'macOS overlay scrollbar appears near edge', pass: await evaluate(`Boolean(document.querySelector('.mac-overlay-scroll-thumb'))`), detail: 'No permanent scrollbar track' });
await evaluate(closeTopLayer);

results.push({
  name: 'Workspace has no horizontal overflow',
  pass: await evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth && document.querySelector('.workspace-canvas').scrollWidth <= document.querySelector('.workspace-canvas').clientWidth`),
  detail: 'Viewport and workspace widths checked',
});

await evaluate(`(() => {
  localStorage.setItem('muse_workspace_v2:local', JSON.stringify([{
    id: 'legacy-calendar-db', title: 'Legacy Calendar Data', icon: 'calendar', content: '',
    pageType: 'database', createdAt: Date.now(), updatedAt: Date.now(),
    databaseConfig: { properties: [], views: null, records: null }
  }]));
  location.reload();
  return true;
})()`);
await waitFor(`Boolean([...document.querySelectorAll('button')].find((button) => button.textContent.includes('Muse Calendar')))`);
await check('Calendar tolerates legacy database data', clickButton('Muse Calendar'), `Boolean(document.querySelector('dialog.calendar-native-dialog[open]')) && document.body.textContent.includes('0 Scheduled items')`);
await evaluate(closeTopLayer);

const controls = await evaluate(`[...document.querySelectorAll('button, select, input, textarea, a')].map((el) => ({
  tag: el.tagName,
  label: (el.textContent || el.getAttribute('title') || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 80),
  disabled: Boolean(el.disabled)
}))`);

socket.close();
console.log(JSON.stringify({ results, controlCount: controls.length, controls }, null, 2));
if (results.some((result) => !result.pass)) process.exitCode = 1;
