const port = process.argv[2];
if (!port) throw new Error('Usage: node scripts/verify-editor-sidebar.mjs <chrome-debug-port>');

const targets = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json());
const target = targets.find((item) => item.type === 'page' && item.url.includes('127.0.0.1:'));
if (!target) throw new Error('Muse page was not found.');
const socket = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
let id = 0;
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  const job = pending.get(message.id);
  if (!job) return;
  pending.delete(message.id);
  message.error ? job.reject(new Error(message.error.message)) : job.resolve(message.result);
};
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
const command = (method, params = {}) => new Promise((resolve, reject) => {
  const callId = ++id;
  pending.set(callId, { resolve, reject });
  socket.send(JSON.stringify({ id: callId, method, params }));
});
const evaluate = async (expression) => {
  const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || 'Evaluation failed');
  return result.result.value;
};
const pause = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

await evaluate(`localStorage.clear(); location.reload(); true`);
await pause(1000);
await evaluate(`document.querySelector('button[title="Add New Page"]')?.click(); true`);
await pause(450);
await evaluate(`document.querySelector('.template-card')?.click(); true`);
await pause(300);
await evaluate(`document.querySelector('button[title="Add New Page"]')?.click(); true`);
await pause(150);
await evaluate(`document.querySelector('.template-card')?.click(); true`);
await pause(300);

const drag = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('[data-sidebar-page-id]')];
  if (rows.length < 2) return { pass: false, reason: 'Need two private pages', count: rows.length, sidebarRows: document.querySelectorAll('.sidebar-page').length, title: document.title, text: document.body.innerText.slice(0, 300) };
  const before = rows.map(row => row.dataset.sidebarPageId);
  const source = rows.at(-1);
  const target = rows[0];
  source.scrollIntoView({ block: 'center' });
  const a = source.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const from = { x: a.left + 110, y: a.top + a.height / 2 };
  return { before, from, rect: { a: [a.left,a.top,a.right,a.bottom], b: [b.left,b.top,b.right,b.bottom], viewport: [innerWidth,innerHeight] }, fromTarget: document.elementFromPoint(from.x, from.y)?.outerHTML.slice(0, 180), to: { x: b.left + 110, y: b.top + 2 } };
})()`);

if (drag.reason) {
  socket.close();
  console.log(JSON.stringify(drag, null, 2));
  process.exit(1);
}
await command('Input.dispatchMouseEvent', { type: 'mousePressed', x: drag.from.x, y: drag.from.y, button: 'left', buttons: 1, clickCount: 1 });
await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: drag.to.x, y: drag.to.y, button: 'left', buttons: 1 });
await pause(80);
const dragState = await evaluate(`({ rootClass: document.documentElement.className, marked: [...document.querySelectorAll('.drag-over')].map(el => el.dataset.sidebarPageId || el.className) })`);
await command('Input.dispatchMouseEvent', { type: 'mouseReleased', x: drag.to.x, y: drag.to.y, button: 'left', buttons: 0, clickCount: 1 });
await pause(150);
const caretPoint = await evaluate(`(() => { const editor=document.querySelector('.ProseMirror'); editor.scrollIntoView({block:'center'}); editor.focus(); const range=document.createRange(); range.selectNodeContents(editor.lastElementChild||editor); range.collapse(false); const selection=getSelection(); selection.removeAllRanges(); selection.addRange(range); document.dispatchEvent(new Event('selectionchange',{bubbles:true})); return { viewport:[innerWidth,innerHeight] }; })()`);
await pause(150);
const handleBeforeMouseMove = await evaluate(`(() => { const r=document.querySelector('.editor-block-handle')?.getBoundingClientRect(); return r?[r.left,r.top,r.right,r.bottom]:null; })()`);
await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 350, y: 430, button: 'none', buttons: 0 });
await pause(100);

const result = await evaluate(`(async () => {
  const after = [...document.querySelectorAll('[data-sidebar-page-id]')].map(row => row.dataset.sidebarPageId);
  const handle = document.querySelector('.editor-block-handle')?.getBoundingClientRect();
  document.querySelector('.editor-block-handle')?.click();
  await new Promise(resolve => setTimeout(resolve, 100));
  const menu = document.querySelector('.block-actions-menu')?.getBoundingClientRect();
  document.querySelector('.mac-font-trigger')?.click();
  await new Promise(resolve => setTimeout(resolve, 50));
  return {
    pass: ${JSON.stringify(drag.before)}[0] === after[1] && ${JSON.stringify(drag.before)}.at(-1) === after[0],
    before: ${JSON.stringify(drag.before)},
    dragState: ${JSON.stringify(dragState)},
    fromTarget: ${JSON.stringify(drag.fromTarget)},
    rect: ${JSON.stringify(drag.rect)},
    caretPoint: ${JSON.stringify(caretPoint)},
    after,
    handleAnchoredToSelection: Boolean(handle && ${JSON.stringify(handleBeforeMouseMove)}),
    handleIgnoresMouseMove: Boolean(handle && ${JSON.stringify(handleBeforeMouseMove)} && Math.abs(handle.left-${JSON.stringify(handleBeforeMouseMove)}[0])<1 && Math.abs(handle.top-${JSON.stringify(handleBeforeMouseMove)}[1])<1),
    handleRect: handle ? [handle.left,handle.top,handle.right,handle.bottom] : null,
    handleStyle: document.querySelector('.editor-block-handle-container')?.getAttribute('style'),
    positionedAncestors: (() => { let el=document.querySelector('.editor-block-handle-container')?.parentElement; const out=[]; while(el){ const c=getComputedStyle(el); if(c.transform!=='none'||c.filter!=='none'||c.backdropFilter!=='none'||c.contain!=='none'){const r=el.getBoundingClientRect();out.push({tag:el.tagName,class:el.className,top:r.top,left:r.left,transform:c.transform,filter:c.filter,backdrop:c.backdropFilter,contain:c.contain});} el=el.parentElement;} return out; })(),
    handleInsideViewport: Boolean(handle && handle.right <= innerWidth - 8),
    menuInsideViewport: Boolean(menu && menu.left >= 0 && menu.top >= 0 && menu.right <= innerWidth && menu.bottom <= innerHeight),
    fontControl: (() => { const box=document.querySelector('.mac-font-popover'); const rect=box?.getBoundingClientRect(); return Boolean(box && rect && rect.left>=0 && rect.top>=0 && rect.right<=innerWidth && rect.bottom<=innerHeight && box.scrollWidth<=box.clientWidth && document.querySelector('.mac-font-slider')); })(),
  };
})()`);

socket.close();
console.log(JSON.stringify(result, null, 2));
if (!result.handleAnchoredToSelection || !result.handleIgnoresMouseMove || !result.handleInsideViewport || !result.menuInsideViewport || !result.fontControl) process.exitCode = 1;
