<script lang="ts">
  import { untrack } from 'svelte';
  import type { AppSettings, Page, UserProfile, Teamspace } from '../types';
  import Icon from './Icon.svelte';
  import MacSelect from './MacSelect.svelte';
  import { APP_VERSION } from '../lib/updater';
  import { createWorkspaceDocument, parseWorkspaceDocument } from '../lib/workspaceFile';
  import type { WorkspaceDocument } from '../lib/workspaceFile';

  let {
    isOpen = false,
    initialTab = 'appearance',
    settings,
    user,
    pages = [],
    teamspaces = [],
    driveFileId = null,
    lastSyncedTime = null,
    onUpdateSettings,
    onGoogleSignIn,
    onGoogleLogout,
    onForceSyncToDrive,
    onForcePullFromDrive,
    onShareWorkspace,
    onImportLocalWorkspace,
    onResetWorkspace,
    onClose,
  } = $props<{
    isOpen: boolean;
    initialTab?: 'appearance' | 'advanced' | 'ai' | 'drive' | 'data' | 'opensource';
    settings: AppSettings;
    user: UserProfile | null;
    pages: Page[];
    teamspaces: Teamspace[];
    driveFileId?: string | null;
    lastSyncedTime?: string | null;
    onUpdateSettings: (value: Partial<AppSettings>) => void;
    onGoogleSignIn: () => void;
    onGoogleLogout: () => void;
    onForceSyncToDrive: () => void;
    onForcePullFromDrive: () => void;
    onShareWorkspace: (email: string) => Promise<void>;
    onImportLocalWorkspace: (workspace: Pick<WorkspaceDocument, 'pages' | 'teamspaces'>) => void;
    onResetWorkspace: () => void;
    onClose: () => void;
  }>();

  type Tab = 'appearance' | 'advanced' | 'ai' | 'drive' | 'data' | 'opensource';

  let activeTab = $state<Tab>('appearance');
  let apiKey = $state('');
  let oauthClientId = $state('');
  let message = $state('');
  let fileInputEl = $state<HTMLInputElement | null>(null);
  let shareEmail = $state('');
  let isSharing = $state(false);
  let localName = $state('');
  let localEmail = $state('');
  let localSignedIn = $state(false);
  let localAvatar = $state('');
  let avatarFileInput = $state<HTMLInputElement | null>(null);
  let workspaceFileInput = $state<HTMLInputElement | null>(null);
  let customCss = $state('');
  let updateRepository = $state('');

  $effect(() => {
    if (isOpen) {
      activeTab = initialTab;
      const snapshot = untrack(() => settings);
      apiKey = snapshot?.customGeminiApiKey || '';
      oauthClientId = snapshot?.googleOAuthClientId || '';
      customCss = snapshot?.customCss || '';
      updateRepository = snapshot?.updateRepository || '';
      const localProfile = JSON.parse(localStorage.getItem('muse_local_profile_v1') || 'null');
      localName = localProfile?.name || '';
      localEmail = localProfile?.email || '';
      localAvatar = localProfile?.avatar || '';
      localSignedIn = Boolean(localProfile?.id);
      message = '';
    }
  });

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'appearance', label: 'Appearance', icon: 'sun-moon' },
    { id: 'advanced', label: 'Advanced UI', icon: 'settings' },
    { id: 'ai', label: 'Muse AI', icon: 'sparkles' },
    { id: 'drive', label: 'Account & Drive', icon: 'cloud' },
    { id: 'data', label: 'Data & Backup', icon: 'download' },
    { id: 'opensource', label: 'About Muse', icon: 'sparkles' },
  ];
  const customCssPlaceholder = ':root { --accent: #7c5cff; }\n.mac-sidebar { /* your overrides */ }';

  function exportJson(value: unknown, filename: string) {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importPreferences(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      onUpdateSettings(JSON.parse(await file.text()));
      message = 'Preferences imported successfully.';
    } catch {
      message = 'Preferences file is not valid JSON.';
    }
    input.value = '';
  }

  async function importLocalWorkspace(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const workspace = parseWorkspaceDocument(JSON.parse(await file.text()));
      onImportLocalWorkspace(workspace);
      message = `Opened ${workspace.pages.length} pages from the workspace file.`;
    } catch (error) {
      message = error instanceof Error ? error.message : 'Unable to import the workspace file.';
    }
    input.value = '';
  }

  function saveLocalProfile() {
    const existing = JSON.parse(localStorage.getItem('muse_local_profile_v1') || 'null');
    const profile = {
      id: existing?.id || localEmail.trim().toLowerCase() || crypto.randomUUID(),
      name: localName.trim(),
      email: localEmail.trim(),
      avatar: localAvatar || undefined,
    };
    localStorage.setItem('muse_local_profile_v1', JSON.stringify(profile));
    localSignedIn = true;
    window.dispatchEvent(new CustomEvent('muse:local-profile-updated'));
    message = `Local account updated for this computer.`;
  }

  async function chooseAvatar(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      message = 'Choose an image smaller than 2 MB.';
      return;
    }
    localAvatar = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    saveLocalProfile();
    (event.target as HTMLInputElement).value = '';
  }
</script>

{#if isOpen}
  <div class="modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="preferences-window glass-panel animate-scale-in"
      onclick={(e) => e.stopPropagation()}
    >
      <header class="preferences-header">
        <div>
          <span class="preferences-icon">
            <Icon name="settings" size={18} />
          </span>
          <div>
            <h2>Muse Settings</h2>
            <p>Your workspace, appearance, and connections.</p>
          </div>
        </div>
        <button class="icon-button" onclick={onClose} aria-label="Close">
          <Icon name="x" size={17} />
        </button>
      </header>

      <div class="preferences-body">
        <aside class="preferences-tabs">
          {#each tabs as tab}
            <button
              class={activeTab === tab.id ? 'active' : ''}
              onclick={() => {
                activeTab = tab.id;
                message = '';
              }}
            >
              <Icon name={tab.icon} size={15} />
              <span>{tab.label}</span>
            </button>
          {/each}
          <div class="preferences-version">
            Muse Workspace<br />
            <span>v{APP_VERSION} · Tauri 2 + Svelte 5</span>
          </div>
        </aside>

        <main class="preferences-content">
          {#if activeTab === 'appearance'}
            <section class="preference-section">
              <header>
                <h3>Color mode</h3>
                <p>Use Muse in light, dark, or system mode.</p>
              </header>
              <div class="section-content">
                <div class="theme-grid">
                  {#each [
                    { value: 'light', label: 'Light', icon: 'sun-moon' },
                    { value: 'dark', label: 'Dark', icon: 'sun-moon' },
                    { value: 'system', label: 'System', icon: 'sun-moon' }
                  ] as t}
                    <button
                      class={settings.theme === t.value ? 'selected' : ''}
                      onclick={() => onUpdateSettings({ theme: t.value as any })}
                    >
                      <Icon name={t.icon} size={19} />
                      <span>{t.label}</span>
                      {#if settings.theme === t.value}
                        <Icon name="check" size={13} />
                      {/if}
                    </button>
                  {/each}
                </div>
              </div>
            </section>

            <section class="preference-section">
              <header>
                <h3>Interface appearance</h3>
                <p>Adjust color, clarity, and text sizing for a comfortable workspace.</p>
              </header>
              <div class="section-content space-y-4">
                <div class="control-row">
                  <div>
                    <strong>Accent color</strong>
                    <span>Applied to focus, selection, and primary actions.</span>
                  </div>
                  <label class="color-picker-control" title="Choose accent color">
                    <span class="color-picker-swatch" style:background={settings.accentColor}></span>
                    <span>Choose color</span>
                    <input
                      type="color"
                      value={settings.accentColor}
                      onchange={(e) =>
                        onUpdateSettings({ accentColor: (e.target as HTMLInputElement).value })
                      }
                      aria-label="Choose accent color"
                    />
                  </label>
                </div>

                <div class="range-control">
                  <div>
                    <strong>Glass clarity</strong>
                    <span>{Math.round(settings.glassOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    value={settings.glassOpacity}
                    min="0.42"
                    max="0.86"
                    step="0.01"
                    oninput={(e) =>
                      onUpdateSettings({ glassOpacity: Number((e.target as HTMLInputElement).value) })
                    }
                  />
                </div>

                <div class="range-control">
                  <div>
                    <strong>Text scale</strong>
                    <span>{Math.round(settings.fontScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    value={settings.fontScale}
                    min="0.9"
                    max="1.15"
                    step="0.01"
                    oninput={(e) =>
                      onUpdateSettings({ fontScale: Number((e.target as HTMLInputElement).value) })
                    }
                  />
                </div>

                <div class="range-control">
                  <div>
                    <strong>Editor text size</strong>
                    <span>{settings.editorFontSize}px</span>
                  </div>
                  <input
                    type="range"
                    value={settings.editorFontSize}
                    min="12"
                    max="24"
                    step="1"
                    oninput={(e) => onUpdateSettings({ editorFontSize: Number((e.target as HTMLInputElement).value) })}
                  />
                </div>
              </div>
            </section>

            <section class="preference-section">
              <header><h3>Background colors</h3><p>Set colors for the application frame and document surface independently.</p></header>
              <div class="section-content space-y-3">
                <div class="control-row">
                  <div><strong>Workspace background</strong><span>{settings.workspaceBackground || 'Follow current theme'}</span></div>
                  <div class="color-setting-actions">
                    <label class="color-picker-control" title="Choose workspace background">
                      <span class="color-picker-swatch" style:background={settings.workspaceBackground || '#111827'}></span>
                      <span>Choose</span>
                      <input type="color" value={settings.workspaceBackground || '#111827'} onchange={(event) => onUpdateSettings({ workspaceBackground: (event.target as HTMLInputElement).value })} aria-label="Workspace background color" />
                    </label>
                    <button class="secondary-button" onclick={() => onUpdateSettings({ workspaceBackground: '' })}>Theme</button>
                  </div>
                </div>
                <div class="control-row">
                  <div><strong>Editor background</strong><span>{settings.editorBackground || 'Follow current theme'}</span></div>
                  <div class="color-setting-actions">
                    <label class="color-picker-control" title="Choose editor background">
                      <span class="color-picker-swatch" style:background={settings.editorBackground || '#171b25'}></span>
                      <span>Choose</span>
                      <input type="color" value={settings.editorBackground || '#171b25'} onchange={(event) => onUpdateSettings({ editorBackground: (event.target as HTMLInputElement).value })} aria-label="Editor background color" />
                    </label>
                    <button class="secondary-button" onclick={() => onUpdateSettings({ editorBackground: '' })}>Theme</button>
                  </div>
                </div>
              </div>
            </section>

            <section class="preference-section">
              <header><h3>Workspace layout</h3><p>Resize the core surfaces without editing application code.</p></header>
              <div class="section-content space-y-4">
                {#each [
                  { key: 'sidebarWidth', label: 'Sidebar width', value: settings.sidebarWidth, min: 200, max: 380, unit: 'px' },
                  { key: 'editorMaxWidth', label: 'Editor content width', value: settings.editorMaxWidth, min: 620, max: 1400, unit: 'px' },
                  { key: 'aiPanelWidth', label: 'AI panel width', value: settings.aiPanelWidth, min: 300, max: 620, unit: 'px' },
                  { key: 'cornerRadius', label: 'Panel corner radius', value: settings.cornerRadius, min: 4, max: 30, unit: 'px' },
                  { key: 'blurStrength', label: 'Glass blur', value: settings.blurStrength, min: 0, max: 60, unit: 'px' },
                ] as control}
                  <div class="range-control">
                    <div><strong>{control.label}</strong><span>{control.value}{control.unit}</span></div>
                    <input type="range" value={control.value} min={control.min} max={control.max} step="1" oninput={(event) => onUpdateSettings({ [control.key]: Number((event.target as HTMLInputElement).value) })} />
                  </div>
                {/each}
                <div class="button-row"><button class="secondary-button" onclick={() => onUpdateSettings({ sidebarWidth: 260, editorMaxWidth: 820, editorFontSize: 15, aiPanelWidth: 380, cornerRadius: 18, blurStrength: 32 })}>Restore layout defaults</button></div>
              </div>
            </section>
          {/if}

          {#if activeTab === 'advanced'}
            <section class="preference-section">
              <header><h3>Interface behavior</h3><p>Fine-tune navigation, density, motion, and calendar conventions.</p></header>
              <div class="section-content space-y-3">
                <div class="control-row"><div><strong>Reduce motion</strong><span>Disable transitions and spring animations.</span></div><button class="toggle {settings.reduceMotion ? 'on' : ''}" onclick={() => onUpdateSettings({ reduceMotion: !settings.reduceMotion })} aria-label="Toggle reduced motion"><span></span></button></div>
                <div class="control-row"><div><strong>Interface density</strong><span>Control spacing in navigation and toolbars.</span></div><div class="segmented"><button class:active={settings.density === 'compact'} onclick={() => onUpdateSettings({ density: 'compact' })}>Compact</button><button class:active={settings.density === 'comfortable'} onclick={() => onUpdateSettings({ density: 'comfortable' })}>Comfortable</button></div></div>
                <div class="control-row"><div><strong>Visual effects</strong><span>Balance transparency against GPU usage.</span></div><MacSelect value={settings.effectsMode} ariaLabel="Visual effects" onChange={(value) => onUpdateSettings({ effectsMode: value as AppSettings['effectsMode'] })} options={[{ value: 'low-power', label: 'Low power' }, { value: 'balanced', label: 'Balanced' }, { value: 'full', label: 'Full' }]} /></div>
                <div class="control-row"><div><strong>First day of week</strong><span>Used by Workspace Calendar.</span></div><MacSelect value={settings.startOfWeek} ariaLabel="First day of week" onChange={(value) => onUpdateSettings({ startOfWeek: value as AppSettings['startOfWeek'] })} options={[{ value: 'monday', label: 'Monday' }, { value: 'sunday', label: 'Sunday' }]} /></div>
              </div>
            </section>

            <section class="preference-section">
              <header><h3>System behavior</h3><p>Control background work and persistence policies.</p></header>
              <div class="section-content space-y-3">
                <div class="control-row"><div><strong>Automatic Drive sync</strong><span>Queue cloud updates after local edits.</span></div><button class="toggle {settings.autoSyncToDrive ? 'on' : ''}" onclick={() => onUpdateSettings({ autoSyncToDrive: !settings.autoSyncToDrive })} aria-label="Toggle automatic Drive sync"><span></span></button></div>
                <div class="range-control"><div><strong>Sync delay</strong><span>{settings.syncIntervalSeconds}s</span></div><input type="range" value={settings.syncIntervalSeconds} min="1" max="60" step="1" oninput={(event) => onUpdateSettings({ syncIntervalSeconds: Number((event.target as HTMLInputElement).value) })} /></div>
                <div class="control-row"><div><strong>Check for updates</strong><span>Allow automatic release checks at startup.</span></div><button class="toggle {settings.autoCheckUpdates ? 'on' : ''}" onclick={() => onUpdateSettings({ autoCheckUpdates: !settings.autoCheckUpdates })} aria-label="Toggle update checks"><span></span></button></div>
                <div class="drive-share-card">
                  <div><strong>Update source</strong><span>GitHub repository used to find newer signed releases (owner/repository).</span></div>
                  <div class="key-field">
                    <input bind:value={updateRepository} placeholder="owner/muse" aria-label="Update repository" />
                    <button class="secondary-button" onclick={() => { onUpdateSettings({ updateRepository: updateRepository.trim() }); message = 'Update source saved.'; }}>Save</button>
                  </div>
                </div>
              </div>
            </section>

            <section class="preference-section">
              <header><h3>Custom CSS</h3><p>Override any interface token or selector. Changes are stored locally and applied immediately.</p></header>
              <div class="section-content space-y-3">
                <textarea class="custom-css-editor" bind:value={customCss} spellcheck="false" placeholder={customCssPlaceholder}></textarea>
                <div class="button-row"><button class="primary-button" onclick={() => { onUpdateSettings({ customCss }); message = 'Custom CSS applied.'; }}>Apply CSS</button><button class="secondary-button" onclick={() => { customCss = ''; onUpdateSettings({ customCss: '' }); message = 'Custom CSS cleared.'; }}>Reset CSS</button></div>
                <div class="privacy-note"><Icon name="shield-check" size={14} /><span>Custom CSS can radically alter the interface. It stays on this device. Press Ctrl/⌘ + Alt + 0 at any time to recover the default layout.</span></div>
              </div>
            </section>
          {/if}

          {#if activeTab === 'ai'}
            <section class="preference-section">
              <header>
                <h3>Muse AI (Gemini Flash Latest)</h3>
                <p>Stored locally in your profile for workspace synthesis and editing.</p>
              </header>
              <div class="section-content">
                <label for="settings-api-key" class="field-label">Gemini API Key</label>
                <div class="key-field">
                  <input
                    id="settings-api-key"
                    type="password"
                    bind:value={apiKey}
                    placeholder="AIzaSy…"
                  />
                  <button
                    class="primary-button"
                    onclick={() => {
                      onUpdateSettings({ customGeminiApiKey: apiKey.trim() });
                      message = 'Gemini API key saved.';
                    }}
                  >
                    Save
                  </button>
                </div>
                <div class="feature-chips mt-3">
                  <span>Continue writing</span>
                  <span>Summarize</span>
                  <span>Improve phrasing</span>
                  <span>Translate</span>
                  <span>Workspace Agents</span>
                </div>
              </div>
            </section>
          {/if}

          {#if activeTab === 'drive'}
            <section class="preference-section">
              <header>
                <h3>Google Drive sync</h3>
                <p>Each Google account keeps its own Muse workspace with offline SQLite writes.</p>
              </header>
              <div class="section-content space-y-4">
                <div class="drive-share-card">
                  <div><strong>Google OAuth Desktop Client</strong><span>Use a Desktop app client ID. Sign-in opens in your default browser and returns securely to Muse.</span></div>
                  <div class="key-field">
                    <input bind:value={oauthClientId} placeholder="123456789.apps.googleusercontent.com" aria-label="Google OAuth Desktop Client ID" />
                    <button class="secondary-button" onclick={() => { onUpdateSettings({ googleOAuthClientId: oauthClientId.trim() }); message = 'Google OAuth Client ID saved.'; }}>Save</button>
                  </div>
                </div>

                <div class="account-card">
                  <div class="account-avatar">
                    {#if user?.photoURL}<img src={user.photoURL} alt="Account" referrerpolicy="no-referrer" />{:else}<span>{user?.displayName?.[0] || '?'}</span>{/if}
                  </div>
                  <div>
                    <strong>{user?.displayName || 'Cannot connect to Google Drive (Not connected)'}</strong>
                    <span>{user?.email || 'Connect a Google account for cloud backup and cross-device sync'}</span>
                  </div>
                </div>

                {#if user}
                  <div class="drive-share-card">
                    <div><strong>Share between computers</strong><span>Invite another Google account as an editor of this Drive workspace.</span></div>
                    <div class="key-field">
                      <input type="email" bind:value={shareEmail} placeholder="teammate@example.com" aria-label="Google account email" />
                      <button class="primary-button" disabled={isSharing || !shareEmail.trim()} onclick={async () => {
                        isSharing = true;
                        message = '';
                        try { await onShareWorkspace(shareEmail); shareEmail = ''; message = 'Workspace shared successfully.'; }
                        catch (error) { message = error instanceof Error ? error.message : 'Unable to share workspace.'; }
                        finally { isSharing = false; }
                      }}><Icon name="users" size={14} /> {isSharing ? 'Sharing…' : 'Share'}</button>
                    </div>
                    <small>The invited person connects that account in Muse, then chooses Pull from Drive.</small>
                  </div>
                {/if}

                <div class="button-row">
                  {#if user}
                    <button class="primary-button" onclick={onForceSyncToDrive} title="Upload the latest local workspace to Google Drive">
                      <Icon name="cloud" size={14} /> Push to Drive
                    </button>
                    <button class="secondary-button" onclick={onForcePullFromDrive} title="Replace local workspace data with the latest Drive copy">
                      <Icon name="download" size={14} /> Pull from Drive
                    </button>
                    <button class="secondary-button danger" onclick={onGoogleLogout} title="Disconnect this Google account without deleting local notes">
                      Disconnect
                    </button>
                  {:else}
                    <button class="primary-button connect-drive-btn" onclick={() => {
                      if (!oauthClientId.trim()) {
                        message = 'Please enter a Google OAuth Desktop Client ID above before connecting.';
                        return;
                      }
                      onUpdateSettings({ googleOAuthClientId: oauthClientId.trim() });
                      setTimeout(onGoogleSignIn, 0);
                    }}>
                      <Icon name="cloud" size={14} /> Connect Google Account
                    </button>
                  {/if}
                </div>

                {#if user}
                  <div class="drive-action-help">
                    <span><strong>Push</strong> uploads this device’s workspace.</span>
                    <span><strong>Pull</strong> downloads the Drive copy to this device.</span>
                    <span><strong>Disconnect</strong> signs out; local notes remain available.</span>
                  </div>
                {/if}

                <div class="metadata-list text-xs text-muted space-y-1">
                  <div>File: <code>muse_workspace_db.json</code></div>
                  <div>Sync ID: <code>{driveFileId || '—'}</code></div>
                  <div>
                    Last Sync: {lastSyncedTime ? new Date(lastSyncedTime).toLocaleString() : 'Never'}
                  </div>
                </div>

                <div class="local-share-card">
                  <div class="local-share-heading"><Icon name="hard-drive" size={16} /><div><strong>Account on this computer</strong><span>This profile and avatar appear in every local workspace, but are never embedded in workspace files.</span></div></div>
                  <div class="local-avatar-row">
                    <button class="local-avatar-button" onclick={() => avatarFileInput?.click()} title="Change account avatar">
                      <img src={localAvatar || '/avatar.png'} alt="Local account avatar" />
                      <span>Change</span>
                    </button>
                    <div><strong>Profile avatar</strong><small>Stored only on this computer. Maximum image size: 2 MB.</small></div>
                    {#if localAvatar}<button class="secondary-button" onclick={() => { localAvatar = ''; saveLocalProfile(); }}>Remove</button>{/if}
                    <input class="hidden-file-input" bind:this={avatarFileInput} type="file" accept="image/*" onchange={chooseAvatar} />
                  </div>
                  <div class="local-profile-fields">
                    <input bind:value={localName} placeholder="Display name" aria-label="Local display name" />
                    <input bind:value={localEmail} type="email" placeholder="Local account email" aria-label="Local account email" />
                    <button class="secondary-button" disabled={!localName.trim()} onclick={saveLocalProfile}>{localSignedIn ? 'Update account' : 'Create account'}</button>
                  </div>
                  <div class="button-row">
                    <button class="primary-button save-workspace-btn" onclick={() => exportJson(createWorkspaceDocument(pages, teamspaces), `muse-workspace-${new Date().toISOString().slice(0,10)}.muse`)}><Icon name="download" size={14} /> Save Workspace</button>
                    <button class="secondary-button" onclick={() => workspaceFileInput?.click()}><Icon name="folder" size={14} /> Open Workspace</button>
                    <input class="hidden-file-input" bind:this={workspaceFileInput} type="file" accept="application/json,.json,.muse" onchange={importLocalWorkspace} />
                  </div>
                  <small>The portable .muse format includes pages and teamspaces only. Account name, avatar, API keys, and device settings stay on this computer.</small>
                </div>
              </div>
            </section>
          {/if}

          {#if activeTab === 'data'}
            <section class="preference-section">
              <header>
                <h3>Workspace Backup & Portability</h3>
                <p>Save or open one portable workspace containing pages, databases, and teamspaces.</p>
              </header>
              <div class="section-content space-y-4">
                <div class="button-row">
                  <button
                    class="primary-button save-workspace-btn"
                    onclick={() =>
                      exportJson(createWorkspaceDocument(pages, teamspaces), `muse-workspace-${new Date().toISOString().slice(0, 10)}.muse`)
                    }
                  >
                    <Icon name="download" size={14} /> Save Workspace
                  </button>
                  <button class="secondary-button" onclick={() => workspaceFileInput?.click()}><Icon name="folder" size={14} /> Open Workspace</button>
                  <button
                    class="secondary-button"
                    onclick={() => exportJson(settings, 'muse-preferences.json')}
                  >
                    Export Settings
                  </button>
                  <button
                    class="secondary-button"
                    onclick={() => fileInputEl?.click()}
                  >
                    Import Settings
                  </button>
                </div>
                <input
                  bind:this={fileInputEl}
                  class="hidden"
                  type="file"
                  accept="application/json"
                  onchange={importPreferences}
                />
              </div>
            </section>

            <section class="preference-section">
              <header>
                <h3>Danger Zone</h3>
                <p>Reset workspace to original starter documents.</p>
              </header>
              <div class="section-content">
                <button class="danger-button" onclick={onResetWorkspace}>
                  <Icon name="trash" size={14} /> Reset Workspace
                </button>
              </div>
            </section>
          {/if}

          {#if activeTab === 'opensource'}
            <section class="preference-section">
              <header>
                <h3>How Muse protects your work</h3>
                <p>Local-first storage, responsive rendering, and optional cloud synchronization.</p>
              </header>
              <div class="section-content">
                <div class="opensource-grid">
                  <div class="opensource-feature">
                    <Icon name="shield-check" size={17} />
                    <div>
                      <strong>Local-first storage</strong>
                      <span>Pages and records are saved on this device before optional sync.</span>
                    </div>
                  </div>
                  <div class="opensource-feature">
                    <Icon name="sun-moon" size={17} />
                    <div>
                      <strong>Adaptive desktop interface</strong>
                      <span>Responsive panes, clear controls, and consistent themed surfaces.</span>
                    </div>
                  </div>
                  <div class="opensource-feature">
                    <Icon name="zap" size={17} />
                    <div>
                      <strong>Responsive performance</strong>
                      <span>Editing and navigation stay fast as the workspace grows.</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          {/if}

          {#if message}
            <div class="inline-alert mt-4 p-2.5 rounded-xl bg-accent/10 border border-accent/20 text-accent text-xs">
              {message}
            </div>
          {/if}
        </main>
      </div>
    </div>
  </div>
{/if}
