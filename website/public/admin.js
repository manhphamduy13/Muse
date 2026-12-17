const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
let siteData = null;
const formatBytes = bytes => bytes > 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;

function message(element, text, error = false) { element.textContent = text; element.classList.toggle('error', error); }
async function api(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.body && !(options.body instanceof Blob) ? {'content-type':'application/json'} : {}), ...(options.headers || {}) } });
  if (response.status === 401) { showLogin(); throw new Error('Your session has expired.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}
function showLogin() { $('#login-view').classList.remove('hidden'); $('#dashboard').classList.add('hidden'); }
function showDashboard() { $('#login-view').classList.add('hidden'); $('#dashboard').classList.remove('hidden'); }

async function refresh() {
  siteData = await api('/api/admin/site');
  showDashboard();
  const form = $('#settings-form');
  Object.entries(siteData.settings).forEach(([key, value]) => { if (form.elements[key]) form.elements[key].value = value; });
  renderPosts(); renderReleases();
}
function renderPosts() {
  const root = $('#post-admin-list');
  root.innerHTML = siteData.posts.length ? siteData.posts.map(post => `<div class="post-admin-row"><div><h3>${escapeText(post.title)}</h3><p>${escapeText(post.summary || 'No summary')}</p></div><span class="status ${post.published ? '' : 'draft'}">${post.published ? 'Published' : 'Draft'}</span><button class="icon-button" data-edit="${post.id}">Edit</button><button class="icon-button danger" data-delete="${post.id}">Delete</button></div>`).join('') : '<p class="empty">No posts yet.</p>';
}
function renderReleases() {
  $('#current-releases').innerHTML = siteData.releases.length ? siteData.releases.map(item => `<div class="current-release"><b>${item.channel === 'setup' ? 'Setup' : 'Portable'} v${escapeText(item.version)}</b><code>${escapeText(item.file_name)} · ${formatBytes(item.size)}</code><span>${escapeText(item.sha256.slice(0, 12))}…</span></div>`).join('') : '<p class="empty">No releases uploaded.</p>';
  $$('.upload-card').forEach(form => { const found = siteData.releases.find(item => item.channel === form.dataset.channel); if (found) form.elements.version.value = found.version; });
}
function escapeText(value = '') { return String(value).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
function editPost(post = null) {
  const form = $('#post-form'); form.classList.remove('hidden');
  form.elements.id.value = post?.id || ''; form.elements.title.value = post?.title || ''; form.elements.summary.value = post?.summary || ''; form.elements.body.value = post?.body || ''; form.elements.published.checked = post?.published ?? true;
  form.scrollIntoView({ behavior:'smooth', block:'center' });
}

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  try { await api('/api/admin/login', { method:'POST', body:JSON.stringify({ password:$('#password').value }) }); $('#password').value=''; await refresh(); }
  catch (error) { message($('#login-message'), error.message, true); }
});
$('#logout').addEventListener('click', async () => { await api('/api/admin/logout', {method:'POST'}); showLogin(); });
$$('.admin-tabs button').forEach(button => button.addEventListener('click', () => { $$('.admin-tabs button').forEach(item => item.classList.toggle('active', item === button)); $$('[data-panel]').forEach(panel => panel.classList.toggle('hidden', panel.dataset.panel !== button.dataset.tab)); }));
$('#settings-form').addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget; const output = $('.form-message', form);
  try { const settings = Object.fromEntries(new FormData(form)); await api('/api/admin/settings', {method:'PUT', body:JSON.stringify(settings)}); message(output, 'Changes saved.'); await refresh(); }
  catch (error) { message(output, error.message, true); }
});
$('#new-post').addEventListener('click', () => editPost()); $('#cancel-post').addEventListener('click', () => $('#post-form').classList.add('hidden'));
$('#post-admin-list').addEventListener('click', async event => {
  const edit = event.target.closest('[data-edit]'); const remove = event.target.closest('[data-delete]');
  if (edit) editPost(siteData.posts.find(post => post.id === Number(edit.dataset.edit)));
  if (remove && confirm('Delete this post?')) { await api(`/api/admin/posts/${remove.dataset.delete}`, {method:'DELETE'}); await refresh(); }
});
$('#post-form').addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget; const output = $('.form-message', form); const values = Object.fromEntries(new FormData(form));
  const payload = { id: values.id ? Number(values.id) : null, title: values.title, summary: values.summary, body: values.body, published: form.elements.published.checked };
  try { await api('/api/admin/posts', {method:'POST', body:JSON.stringify(payload)}); form.classList.add('hidden'); await refresh(); }
  catch (error) { message(output, error.message, true); }
});
$$('.upload-card').forEach(form => form.addEventListener('submit', event => {
  event.preventDefault(); const file = form.elements.file.files[0]; const version = form.elements.version.value.trim(); const output = $('.form-message', form); const progress = $('progress', form);
  if (!file || !version) return message(output, 'Select a file and enter its version.', true);
  const xhr = new XMLHttpRequest(); xhr.open('PUT', `/api/admin/releases/${form.dataset.channel}`); xhr.setRequestHeader('x-file-name', file.name); xhr.setRequestHeader('x-version', version);
  xhr.upload.onprogress = e => { if (e.lengthComputable) progress.value = e.loaded / e.total * 100; };
  xhr.onload = async () => { let data={}; try{data=JSON.parse(xhr.responseText)}catch{} if(xhr.status>=200&&xhr.status<300){message(output,'Upload complete.');progress.value=100;form.elements.file.value='';await refresh();}else message(output,data.message||`Upload failed (${xhr.status}).`,true); };
  xhr.onerror = () => message(output, 'Connection lost during upload.', true); xhr.send(file);
}));

refresh().catch(() => showLogin());
