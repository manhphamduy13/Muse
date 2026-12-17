const [port = '9339', imagePath] = process.argv.slice(2);
if (!imagePath) throw new Error('Usage: node scripts/verify-workspace-ai-image.mjs <port> <absolute-image-path>');

const targets = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json());
const target = targets.find((item) => item.type === 'page' && item.url.includes('127.0.0.1:'));
if (!target) throw new Error('Muse page not found');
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

await command('Runtime.evaluate', { expression: `document.querySelector('.mac-app-menu-item > button')?.click()` });
const menu = await command('Runtime.evaluate', {
  expression: `JSON.stringify([...document.querySelectorAll('.mac-menubar-dropdown .dropdown-item span')].map((node) => node.textContent?.trim()))`,
  returnByValue: true,
});
const menuItems = JSON.parse(menu.result.value || '[]');
await command('Runtime.evaluate', { expression: `document.querySelector('.ai-panel-actions button:last-child')?.click()` });
await new Promise((resolve) => setTimeout(resolve, 500));
const refreshedDocument = await command('DOM.getDocument');
const refreshedInput = await command('DOM.querySelector', {
  nodeId: refreshedDocument.root.nodeId,
  selector: '.editor-format-toolbar input[type="file"][accept="image/*"]',
});
if (!refreshedInput.nodeId) throw new Error('Editor image input not found after closing the AI tab');
await command('DOM.setFileInputFiles', { nodeId: refreshedInput.nodeId, files: [imagePath] });
await new Promise((resolve) => setTimeout(resolve, 1500));
const refreshedEditorImage = await command('Runtime.evaluate', {
  expression: `JSON.stringify((() => { const img=document.querySelector('.ProseMirror img.muse-editor-image'); return img ? { exists:true, embedded:img.src.startsWith('data:image/'), alt:img.alt } : { exists:false }; })())`,
  returnByValue: true,
});
const imageResult = JSON.parse(refreshedEditorImage.result.value || '{}');
const result = {
  saveFileAs: menuItems.includes('Save File As…'),
  saveWorkspaceAs: menuItems.includes('Save Workspace As…'),
  image: imageResult,
};
result.pass = result.saveFileAs && result.saveWorkspaceAs && imageResult.exists && imageResult.embedded;
socket.close();
console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;
