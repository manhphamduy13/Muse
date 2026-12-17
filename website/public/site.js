const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const formatBytes = (bytes) => bytes > 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
const formatDate = (unix) => new Intl.DateTimeFormat('en-US', { day:'2-digit', month:'short', year:'numeric' }).format(new Date(unix * 1000));

function releaseCard(channel, release) {
  const setup = channel === 'setup';
  const title = setup ? 'Installer' : 'Portable build';
  const description = setup ? 'Integrates with Windows, creates shortcuts, and supports version upgrades.' : 'Extract and run directly—ideal for a USB drive or multiple computers.';
  if (!release) return `<article class="download-card"><div class="download-icon">${setup ? '↓' : '↗'}</div><span>Windows ${setup ? 'Setup' : 'Portable'}</span><h3>${title}</h3><p>${description}</p><a class="button primary disabled" aria-disabled="true">No release available</a></article>`;
  return `<article class="download-card"><div class="download-icon">${setup ? '↓' : '↗'}</div><span>Windows ${setup ? 'Setup' : 'Portable'}</span><h3>${title} <small>v${escapeHtml(release.version)}</small></h3><p>${description}</p><a class="button primary" href="/download/${channel}">Download ${setup ? 'Setup' : 'Portable'} · ${formatBytes(release.size)}</a><div class="release-meta">SHA-256 · ${escapeHtml(release.sha256)}</div></article>`;
}

async function loadSite() {
  try {
    const response = await fetch('/api/site');
    if (!response.ok) throw new Error('Unable to load website data');
    const data = await response.json();
    document.documentElement.style.setProperty('--accent', data.settings.primary_color);
    document.title = `${data.settings.name} — A focused workspace for Windows`;
    document.querySelectorAll('[data-site-name]').forEach(el => el.textContent = data.settings.name);
    $('#eyebrow').textContent = data.settings.eyebrow;
    $('#headline').textContent = data.settings.headline;
    $('#description').textContent = data.settings.description;
    const support = $('#support-link');
    support.hidden = !data.settings.support_email;
    if (data.settings.support_email) support.href = `mailto:${data.settings.support_email}`;
    $('#post-grid').innerHTML = data.posts.length ? data.posts.map(post => `<article class="post-card reveal"><time>${formatDate(post.created_at)}</time><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.summary)}</p>${post.body ? `<details><summary>Read more</summary><p class="post-body">${escapeHtml(post.body)}</p></details>` : ''}</article>`).join('') : '<p class="empty">No updates yet.</p>';
    const byChannel = Object.fromEntries(data.releases.map(item => [item.channel, item]));
    $('#download-grid').innerHTML = releaseCard('setup', byChannel.setup) + releaseCard('portable', byChannel.portable);
  } catch (error) {
    console.error(error);
  }
}
loadSite();
