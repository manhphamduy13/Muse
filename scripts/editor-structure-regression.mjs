const port = process.argv[2] || '9444';
const targets = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json());
const target = targets.find((item) => item.type === 'page' && item.url.includes('127.0.0.1:3010'));
if (!target) throw new Error('Muse regression page was not found.');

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

await command('Page.navigate', { url: 'http://127.0.0.1:3010/' });
await new Promise((resolve) => setTimeout(resolve, 2200));
await command('Runtime.evaluate', { expression: 'localStorage.clear(); location.reload(); true' });
await new Promise((resolve) => setTimeout(resolve, 1300));
await command('Runtime.evaluate', { expression: `document.querySelector('button[title="Add New Page"]')?.click(); true` });
await new Promise((resolve) => setTimeout(resolve, 350));
await command('Runtime.evaluate', { expression: `document.querySelector('.template-card')?.click(); true` });
await new Promise((resolve) => setTimeout(resolve, 450));

const expression = `(async () => {
  const [{ Editor }, { default: StarterKit }, { default: TaskList }, { default: TaskItem }, structured] = await Promise.all([
    import('/node_modules/.vite/deps/@tiptap_core.js'),
    import('/node_modules/.vite/deps/@tiptap_starter-kit.js'),
    import('/node_modules/.vite/deps/@tiptap_extension-task-list.js'),
    import('/node_modules/.vite/deps/@tiptap_extension-task-item.js'),
    import('/src/lib/structuredBlockExtension.ts'),
  ]);
  const host = document.createElement('div');
  document.body.append(host);
  const extensions = [StarterKit, TaskList, TaskItem.configure({ nested: true }), structured.StructuredBlockIdentity];
  const legacy = [
    '<p data-line-kind="bullet" data-line-indent="0">A</p>',
    '<p data-line-kind="bullet" data-line-indent="1">B</p>',
    '<p data-line-kind="bullet" data-line-indent="2">B1</p>',
    '<p data-line-kind="bullet" data-line-indent="1">C</p>',
    '<p data-line-kind="bullet" data-line-indent="0">D</p>',
  ].join('');
  const migrated = structured.normalizeStructuredEditorContent(legacy);
  const editor = new Editor({ element: host, extensions, content: migrated });
  await new Promise((resolve) => setTimeout(resolve, 40));

  const documentRoot = host.querySelector('.ProseMirror') || host;
  const directItems = (root = documentRoot) => [...root.querySelectorAll(':scope > ul > li')];
  const findParagraph = (text) => {
    let found = null;
    editor.state.doc.descendants((node, pos) => {
      if (!found && node.type.name === 'paragraph' && node.textContent === text) found = { node, pos };
    });
    return found;
  };
  const selectTextStart = (text) => {
    const found = findParagraph(text);
    if (!found) throw new Error('Paragraph not found: ' + text);
    editor.commands.setTextSelection(found.pos + 1);
  };
  const snapshot = () => editor.getHTML();

  const initial = {
    top: directItems().map((item) => item.querySelector(':scope > p')?.textContent),
    aChildren: [...directItems()[0].querySelectorAll(':scope > ul > li > p')].map((p) => p.textContent),
    bChildren: [...directItems()[0].querySelectorAll(':scope > ul > li:first-child > ul > li > p')].map((p) => p.textContent),
  };

  selectTextStart('B');
  const lifted = structured.liftListItemPreservingSiblings(editor.state, (transaction) => editor.view.dispatch(transaction));
  const afterLift = {
    top: directItems().map((item) => item.querySelector(':scope > p')?.textContent),
    aChildren: [...directItems()[0].querySelectorAll(':scope > ul > li > p')].map((p) => p.textContent),
    bChildren: [...directItems()[1].querySelectorAll(':scope > ul > li > p')].map((p) => p.textContent),
  };
  editor.commands.undo();
  const afterUndo = snapshot();
  editor.commands.redo();
  const afterRedo = snapshot();

  editor.commands.setContent(structured.normalizeStructuredEditorContent([
    '<p data-line-kind="bullet" data-line-indent="0">A</p>',
    '<p data-line-kind="bullet" data-line-indent="0">B</p>',
    '<p data-line-kind="bullet" data-line-indent="0">C</p>',
  ].join('')));
  selectTextStart('B');
  const nested = editor.chain().focus().sinkListItem('listItem').run();
  const afterNest = {
    top: directItems().map((item) => item.querySelector(':scope > p')?.textContent),
    aChildren: [...directItems()[0].querySelectorAll(':scope > ul > li > p')].map((p) => p.textContent),
  };

  const notionHtml = '<ol><li><p><strong>Research</strong></p><ul><li>Dataset</li><li><em>Training</em></li></ul></li><li><p>Deployment</p></li></ol>';
  const notion = structured.parseStructuredPastedContent(notionHtml, '1. Research\\n  - Dataset\\n  - Training\\n2. Deployment');
  const notionRoot = document.createElement('div');
  notionRoot.innerHTML = notion;
  const ids = [];
  editor.state.doc.descendants((node) => { if (node.attrs?.blockId) ids.push(node.attrs.blockId); });
  const savedHtml = editor.getHTML();
  editor.commands.setContent(structured.normalizeStructuredEditorContent(savedHtml));
  const reloadedIds = [];
  editor.state.doc.descendants((node) => { if (node.attrs?.blockId) reloadedIds.push(node.attrs.blockId); });

  const result = {
    initial,
    lifted,
    afterLift,
    undoRestored: afterUndo.includes('B1') && afterUndo.indexOf('B') < afterUndo.indexOf('C'),
    redoRestored: afterRedo.includes('B1') && afterRedo.indexOf('B') < afterRedo.indexOf('D'),
    nested,
    afterNest,
    notion: {
      nativeLists: notionRoot.querySelectorAll('ul,ol').length,
      nestedLists: notionRoot.querySelectorAll('li > ul, li > ol').length,
      bold: notionRoot.querySelectorAll('strong,b').length,
      italic: notionRoot.querySelectorAll('em,i').length,
    },
    blockIdsUnique: ids.length > 0 && ids.length === new Set(ids).size,
    blockIdsStableAfterReload: JSON.stringify(ids) === JSON.stringify(reloadedIds),
  };
  result.pass =
    JSON.stringify(result.initial.top) === JSON.stringify(['A','D']) &&
    JSON.stringify(result.initial.aChildren) === JSON.stringify(['B','C']) &&
    JSON.stringify(result.initial.bChildren) === JSON.stringify(['B1']) &&
    result.lifted &&
    JSON.stringify(result.afterLift.top) === JSON.stringify(['A','B','D']) &&
    JSON.stringify(result.afterLift.aChildren) === JSON.stringify(['C']) &&
    JSON.stringify(result.afterLift.bChildren) === JSON.stringify(['B1']) &&
    result.nested &&
    JSON.stringify(result.afterNest.top) === JSON.stringify(['A','C']) &&
    JSON.stringify(result.afterNest.aChildren) === JSON.stringify(['B']) &&
    result.notion.nestedLists >= 1 && result.notion.bold === 1 && result.notion.italic === 1 &&
    result.blockIdsUnique && result.blockIdsStableAfterReload;
  editor.destroy();
  host.remove();

  const appEditor = document.querySelector('.editor-canvas .ProseMirror, .editor-content .ProseMirror, .ProseMirror');
  if (appEditor) {
    appEditor.focus();
    const range = document.createRange();
    range.selectNodeContents(appEditor);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 80));
    const clipboard = new DataTransfer();
    clipboard.setData('text/html', '<ul><li><p>A</p><ul><li><p>B</p></li></ul></li><li><p>D</p></li></ul>');
    clipboard.setData('text/plain', '- A\\n  - B\\n- D');
    appEditor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 120));
    const aParagraph = [...appEditor.querySelectorAll('p')].find((paragraph) => paragraph.textContent === 'A');
    if (aParagraph?.firstChild) {
      const caret = document.createRange();
      caret.setStart(aParagraph.firstChild, aParagraph.firstChild.textContent.length);
      caret.collapse(true);
      selection.removeAllRanges();
      selection.addRange(caret);
      document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 50));
      appEditor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 100));
      const rootItems = [...appEditor.querySelectorAll(':scope > ul > li')];
      result.enterAfterParentSubtree = {
        top: rootItems.map((item) => item.querySelector(':scope > p')?.textContent || ''),
        aChildren: [...rootItems[0]?.querySelectorAll(':scope > ul > li > p') || []].map((p) => p.textContent),
      };
      result.pass = result.pass &&
        JSON.stringify(result.enterAfterParentSubtree.top) === JSON.stringify(['A', '', 'D']) &&
        JSON.stringify(result.enterAfterParentSubtree.aChildren) === JSON.stringify(['B']);

      document.querySelector('button[title="Add New Page"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 250));
      document.querySelector('.template-card')?.click();
      await new Promise((resolve) => setTimeout(resolve, 350));
      const backspaceEditor = document.querySelector('.editor-canvas .ProseMirror, .editor-content .ProseMirror, .ProseMirror');
      const resetRange = document.createRange();
      resetRange.selectNodeContents(backspaceEditor);
      selection.removeAllRanges();
      selection.addRange(resetRange);
      document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 50));
      const nestedClipboard = new DataTransfer();
      nestedClipboard.setData('text/html', '<ul><li><p>A</p><ul><li><p>B</p><ul><li><p>B1</p></li></ul></li><li><p>C</p></li></ul></li><li><p>D</p></li></ul>');
      nestedClipboard.setData('text/plain', '- A\\n  - B\\n    - B1\\n  - C\\n- D');
      backspaceEditor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: nestedClipboard, bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 100));
      const bParagraph = [...backspaceEditor.querySelectorAll('p')].find((paragraph) => paragraph.textContent === 'B');
      if (bParagraph?.firstChild) {
        const startCaret = document.createRange();
        startCaret.setStart(bParagraph.firstChild, 0);
        startCaret.collapse(true);
        selection.removeAllRanges();
        selection.addRange(startCaret);
        document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 50));
        backspaceEditor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', code: 'Backspace', bubbles: true, cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 100));
        const liftedItems = [...backspaceEditor.querySelectorAll(':scope > ul > li')];
        result.backspaceNestedSubtree = {
          top: liftedItems.map((item) => item.querySelector(':scope > p')?.textContent || ''),
          aChildren: [...liftedItems[0]?.querySelectorAll(':scope > ul > li > p') || []].map((p) => p.textContent),
          bChildren: [...liftedItems[1]?.querySelectorAll(':scope > ul > li > p') || []].map((p) => p.textContent),
        };
        result.pass = result.pass &&
          JSON.stringify(result.backspaceNestedSubtree.top) === JSON.stringify(['A', 'B', 'D']) &&
          JSON.stringify(result.backspaceNestedSubtree.aChildren) === JSON.stringify(['C']) &&
          JSON.stringify(result.backspaceNestedSubtree.bChildren) === JSON.stringify(['B1']);
      } else {
        result.backspaceNestedSubtree = { error: 'Reset paste did not produce B paragraph.' };
        result.pass = false;
      }
    } else {
      result.enterAfterParentSubtree = { error: 'Paste did not produce A paragraph.' };
      result.pass = false;
    }
  } else {
    result.enterAfterParentSubtree = { error: 'Application editor not found.' };
    result.pass = false;
  }
  return result;
})()`;

const response = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
socket.close();
if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || 'Regression evaluation failed.');
console.log(JSON.stringify(response.result.value, null, 2));
if (!response.result.value?.pass) process.exitCode = 1;
