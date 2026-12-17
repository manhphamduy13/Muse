import { writeFile } from 'node:fs/promises';

const [port, output, selector = '.mac-font-trigger'] = process.argv.slice(2);
if (!port || !output) throw new Error('Usage: node scripts/capture-debug-page.mjs <port> <output.png>');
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
await command('Page.reload', { ignoreCache: true });
await new Promise((resolve) => setTimeout(resolve, 2500));
for (const item of selector.split('|').filter(Boolean)) {
  await command('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(item)})?.click(); true` });
  await new Promise((resolve) => setTimeout(resolve, 120));
}
await new Promise((resolve) => setTimeout(resolve, 200));
const shot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile(output, Buffer.from(shot.data, 'base64'));
socket.close();
console.log(output);
