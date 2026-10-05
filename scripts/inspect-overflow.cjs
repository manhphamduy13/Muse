const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 720, frame: false, show: false, transparent: true });
  try {
    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    await new Promise(resolve => setTimeout(resolve, 1200));
    await win.webContents.executeJavaScript(`if (!document.querySelector('.settings-row')) document.querySelector('[aria-label="Toggle sidebar"]')?.click()`);
    await new Promise(resolve => setTimeout(resolve, 150));
    await win.webContents.executeJavaScript(`document.querySelector('.settings-row')?.click()`);
    await new Promise(resolve => setTimeout(resolve, 400));
    const overflow = await win.webContents.executeJavaScript(`(() => [...document.querySelectorAll('input,textarea,select,button,.key-field,.repository-field,.control-row,.preferences-window,.glass-popover,.editor-page-title')].map(el => { const r=el.getBoundingClientRect(); const p=el.parentElement?.getBoundingClientRect(); return {tag:el.tagName,cls:String(el.className),left:r.left,right:r.right,width:r.width,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,parentLeft:p?.left,parentRight:p?.right,overflow:Boolean((p&&(r.left<p.left-.5||r.right>p.right+.5))||el.scrollWidth>el.clientWidth+1)}; }).filter(x=>x.overflow))()`);
    await fs.writeFile(path.join(__dirname, '..', 'overflow-report.json'), JSON.stringify(overflow, null, 2));
    const image = await win.webContents.capturePage();
    await fs.writeFile(path.join(__dirname, '..', 'overflow-preview.png'), image.toPNG());
  } finally { app.quit(); }
});
