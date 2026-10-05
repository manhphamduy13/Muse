const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  const resultPath = path.join(__dirname, '..', 'renderer-test.json');
  const window = new BrowserWindow({ width: 1440, height: 900, frame: false, show: false, backgroundColor: '#10131b' });
  const evaluate = expression => window.webContents.executeJavaScript(expression, true);
  const state = {};

  try {
    await window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    await pause(900);

    state.browserTabsRemoved = await evaluate(`document.querySelectorAll('.browser-tab').length === 0`);
    state.titleCentered = await evaluate(`Boolean(document.querySelector('.mac-window-title'))`);
    state.toolbarActionsWork = await evaluate(`document.querySelectorAll('.mac-toolbar-actions > button, .mac-toolbar-actions .icon-button').length >= 5`);

    await evaluate(`document.querySelector('.toolbar-status')?.click()`); await pause(30);
    state.storageOpened = await evaluate(`Boolean(document.querySelector('.storage-popover'))`);
    await evaluate(`document.querySelector('.workspace-canvas')?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await pause(30);
    state.storageDismissed = await evaluate(`!document.querySelector('.storage-popover')`);

    await evaluate(`document.querySelector('.sidebar-nav > button:nth-child(3)')?.click()`); await pause(35);
    state.templateGalleryOpened = await evaluate(`Boolean(document.querySelector('.template-gallery'))`);
    await evaluate(`document.querySelector('.template-backdrop')?.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`); await pause(30);
    state.templateGalleryDismissed = await evaluate(`!document.querySelector('.template-gallery')`);

    await evaluate(`document.querySelector('.settings-row')?.click()`); await pause(40);
    state.preferencesOpened = await evaluate(`Boolean(document.querySelector('.preferences-window'))`);
    state.preferenceTabsWork = true;
    const settingsTabCount = await evaluate(`document.querySelectorAll('.preferences-tabs > button').length`);
    for (let index = 0; index < settingsTabCount; index += 1) {
      await evaluate(`document.querySelectorAll('.preferences-tabs > button')[${index}]?.click()`); await pause(20);
      const selected = await evaluate(`document.querySelectorAll('.preferences-tabs > button')[${index}]?.classList.contains('active')`);
      if (!selected) state.preferenceTabsWork = false;
    }
    await evaluate(`document.querySelector('.modal-backdrop')?.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`); await pause(30);
    state.preferencesDismissed = await evaluate(`!document.querySelector('.preferences-window')`);

    await evaluate(`document.querySelector('.mac-toolbar-actions [aria-label="Search"]')?.click()`); await pause(30);
    state.searchOpened = await evaluate(`Boolean(document.querySelector('.search-modal-panel'))`);
    await evaluate(`document.querySelector('.search-modal-backdrop')?.click()`); await pause(30);
    state.searchDismissed = await evaluate(`!document.querySelector('.search-modal-panel')`);

    await evaluate(`document.querySelector('.ai-nav')?.click()`); await pause(40);
    state.aiOpened = await evaluate(`Boolean(document.querySelector('.ai-floating-panel'))`);
    await evaluate(`document.querySelector('.workspace-canvas')?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await pause(30);
    state.aiDismissed = await evaluate(`!document.querySelector('.ai-floating-panel')`);

    await evaluate(`document.querySelector('.sidebar-page .page-actions button:last-child')?.click()`); await pause(30);
    state.pageMenuOpened = await evaluate(`Boolean(document.querySelector('.glass-menu'))`);
    await evaluate(`document.querySelector('.workspace-canvas')?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await pause(30);
    state.pageMenuDismissed = await evaluate(`!document.querySelector('.glass-menu')`);

    await evaluate(`document.querySelector('.page-icon-button')?.click()`); await pause(30);
    state.emojiOpened = await evaluate(`Boolean(document.querySelector('.emoji-picker-panel'))`);
    await evaluate(`document.querySelector('.workspace-canvas')?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await pause(30);
    state.emojiDismissed = await evaluate(`!document.querySelector('.emoji-picker-panel')`);

    const themeBefore = await evaluate(`document.querySelector('.mac-toolbar-actions [aria-label="Change theme"]')?.getAttribute('title')`);
    await evaluate(`document.querySelector('.mac-toolbar-actions [aria-label="Change theme"]')?.click()`); await pause(30);
    state.themeChanged = themeBefore !== await evaluate(`document.querySelector('.mac-toolbar-actions [aria-label="Change theme"]')?.getAttribute('title')`);

    await evaluate(`document.querySelector('.mac-toolbar-actions [aria-label="Architecture"]')?.click()`); await pause(40);
    state.architectureOpened = await evaluate(`Boolean(document.querySelector('.architecture-panel'))`);
    await evaluate(`document.querySelector('.architecture-backdrop')?.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`); await pause(30);
    state.architectureDismissed = await evaluate(`!document.querySelector('.architecture-panel')`);

    await evaluate(`document.querySelector('.mac-toolbar-actions [aria-label="Toggle sidebar"]')?.click()`); await pause(30);
    state.sidebarCollapsed = await evaluate(`Boolean(document.querySelector('.sidebar-rail'))`);
    await evaluate(`document.querySelector('.sidebar-rail .rail-button')?.click()`); await pause(30);
    state.sidebarRestored = await evaluate(`Boolean(document.querySelector('.mac-sidebar'))`);

    await window.webContents.capturePage().then(image => fs.writeFile(path.join(__dirname, '..', 'preview-muse.png'), image.toPNG()));

    const failed = Object.entries(state).filter(([, passed]) => !passed).map(([name]) => name);
    await fs.writeFile(resultPath, JSON.stringify({ passed: failed.length === 0, state, failed }, null, 2));
  } catch (error) {
    await fs.writeFile(resultPath, JSON.stringify({ passed: false, state, error: error.stack || String(error) }, null, 2));
  } finally {
    app.quit();
  }
});
