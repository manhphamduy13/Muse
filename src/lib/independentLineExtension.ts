import { Extension } from '@tiptap/core';
import { Plugin } from 'prosemirror-state';

export type IndependentLineKind = 'bullet' | 'ordered' | 'task' | 'plain';

const LINE_KINDS = new Set<IndependentLineKind>(['bullet', 'ordered', 'task', 'plain']);
const clampIndent = (value: unknown) => Math.max(0, Math.min(8, Number(value) || 0));

/** Bullet marker symbols per indent level (cycles every 3) */
const BULLET_MARKERS = ['•', '◦', '▪'] as const;

/** Convert a 1-based number to a lower-alpha string: 1→a, 2→b, …, 26→z, 27→aa */
function toLowerAlpha(n: number): string {
  let result = '';
  let num = n;
  while (num > 0) {
    num -= 1;
    result = String.fromCharCode(97 + (num % 26)) + result;
    num = Math.floor(num / 26);
  }
  return result;
}

/** Convert a 1-based number to a lower-roman string: 1→i, 2→ii, 4→iv, etc. */
function toLowerRoman(n: number): string {
  const values = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
  const symbols = ['m', 'cm', 'd', 'cd', 'c', 'xc', 'l', 'xl', 'x', 'ix', 'v', 'iv', 'i'];
  let result = '';
  let num = n;
  for (let i = 0; i < values.length && num > 0; i++) {
    while (num >= values[i]) {
      result += symbols[i];
      num -= values[i];
    }
  }
  return result;
}

/**
 * Format an ordered marker based on indent level:
 *   indent 0, 3, 6 → "1." "2." "3." (decimal)
 *   indent 1, 4, 7 → "a." "b." "c." (lower-alpha)
 *   indent 2, 5, 8 → "i." "ii." "iii." (lower-roman)
 */
function formatOrderedMarker(number: number, indent: number): string {
  const cycle = indent % 3;
  if (cycle === 1) return toLowerAlpha(number) + '.';
  if (cycle === 2) return toLowerRoman(number) + '.';
  return number + '.';
}

/** Get bullet symbol for a given indent level (cycles every 3) */
export function getBulletSymbol(indent: number): string {
  return BULLET_MARKERS[indent % 3];
}

export const IndependentLine = Extension.create({
  name: 'independentLine',

  addGlobalAttributes() {
    return [{
      types: ['paragraph'],
      attributes: {
        lineKind: {
          default: null,
          parseHTML: (element) => {
            const value = element.getAttribute('data-line-kind') as IndependentLineKind | null;
            return value && LINE_KINDS.has(value) ? value : null;
          },
          renderHTML: (attributes) => attributes.lineKind ? { 'data-line-kind': attributes.lineKind } : {},
        },
        lineIndent: {
          default: 0,
          parseHTML: (element) => clampIndent(element.getAttribute('data-line-indent')),
          renderHTML: (attributes) => {
            const indent = clampIndent(attributes.lineIndent);
            if (indent > 0 || attributes.lineKind) {
              return {
                'data-line-indent': indent,
                style: `--muse-line-indent: ${indent}`,
              };
            }
            return {};
          },
        },
        lineMarkerless: {
          default: false,
          parseHTML: (element) => element.getAttribute('data-line-markerless') === 'true',
          renderHTML: (attributes) => attributes.lineKind && attributes.lineMarkerless ? { 'data-line-markerless': 'true' } : {},
        },
        lineNumber: {
          default: null,
          parseHTML: (element) => Number(element.getAttribute('data-line-number')) || null,
          renderHTML: (attributes) => attributes.lineKind === 'ordered' && attributes.lineNumber
            ? { 'data-line-number': Number(attributes.lineNumber) }
            : {},
        },
        lineMarkerText: {
          default: null,
          parseHTML: (element) => element.getAttribute('data-line-marker-text') || null,
          renderHTML: (attributes) => attributes.lineMarkerText
            ? { 'data-line-marker-text': attributes.lineMarkerText }
            : {},
        },
        lineStart: {
          default: null,
          parseHTML: (element) => {
            const val = element.getAttribute('data-line-start');
            return val !== null && val !== '' ? Number(val) : null;
          },
          renderHTML: (attributes) => attributes.lineKind === 'ordered' && attributes.lineStart !== null && attributes.lineStart !== undefined
            ? { 'data-line-start': Number(attributes.lineStart) }
            : {},
        },
        lineChecked: {
          default: false,
          parseHTML: (element) => element.getAttribute('data-line-checked') === 'true',
          renderHTML: (attributes) => attributes.lineKind === 'task' ? { 'data-line-checked': attributes.lineChecked ? 'true' : 'false' } : {},
        },
      },
    }];
  },

  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction: (transactions, _oldState, newState) => {
        if (!transactions.some((transaction) => transaction.docChanged)) return null;
        const counters = new Map<number, number>();
        let transaction = newState.tr;

        newState.doc.descendants((node, position) => {
          if (node.type.name !== 'paragraph') {
            // Chèn ảnh hoặc khối doc không làm reset bộ đếm danh sách
            if (node.isBlock && node.type.name !== 'doc' && node.type.name !== 'image') counters.clear();
            return;
          }
          const kind = node.attrs.lineKind as IndependentLineKind | null;
          const indent = clampIndent(node.attrs.lineIndent);
          for (const depth of [...counters.keys()]) {
            if (depth > indent) counters.delete(depth);
          }

          if (kind !== 'ordered') {
            // Bullet hoặc task list hoặc plain line không được xóa số thứ tự của ordered list!
            // Chỉ đoạn văn thường (không có lineKind) ở cấp 0 có chữ mới ngắt danh sách
            if (!kind && indent === 0 && node.textContent.trim()) {
              counters.clear();
            }
            if (node.attrs.lineNumber !== null || node.attrs.lineMarkerText !== null || node.attrs.lineStart !== null) {
              transaction = transaction.setNodeMarkup(position, undefined, { ...node.attrs, lineNumber: null, lineMarkerText: null, lineStart: null });
            }
            return;
          }

          let number = (counters.get(indent) || 0) + 1;
          if (node.attrs.lineStart !== null && node.attrs.lineStart !== undefined && node.attrs.lineStart !== '') {
            number = Number(node.attrs.lineStart);
          }
          counters.set(indent, number);
          const markerText = formatOrderedMarker(number, indent);
          if (node.attrs.lineNumber !== number || node.attrs.lineIndent !== indent || node.attrs.lineMarkerText !== markerText) {
            transaction = transaction.setNodeMarkup(position, undefined, { ...node.attrs, lineIndent: indent, lineNumber: number, lineMarkerText: markerText });
          }
        });
        return transaction.docChanged ? transaction : null;
      },
    })];
  },
});

function setLineAttributes(paragraph: HTMLElement, kind: IndependentLineKind, indent: number, checked = false, start?: number) {
  paragraph.setAttribute('data-line-kind', kind);
  const clampedIndent = clampIndent(indent);
  paragraph.setAttribute('data-line-indent', String(clampedIndent));
  paragraph.style.setProperty('--muse-line-indent', String(clampedIndent));
  paragraph.removeAttribute('data-line-markerless');
  paragraph.removeAttribute('data-line-number');
  if (kind === 'task') paragraph.setAttribute('data-line-checked', checked ? 'true' : 'false');
  else paragraph.removeAttribute('data-line-checked');
  if (kind === 'ordered' && start && start > 1) {
    paragraph.setAttribute('data-line-start', String(start));
  } else {
    paragraph.removeAttribute('data-line-start');
  }
}

function parseElementIndent(element: HTMLElement, currentIndent: number): number {
  let indent = currentIndent;
  const style = element.getAttribute('style') || '';
  const paddingMatch = style.match(/padding-left:\s*([\d.]+)(px|em|rem)/i);
  const marginMatch = style.match(/margin-left:\s*([\d.]+)(px|em|rem)/i);
  const match = paddingMatch || marginMatch;
  if (match) {
    const val = parseFloat(match[1]);
    const unit = match[2].toLowerCase();
    if (unit === 'px') {
      indent = Math.max(indent, Math.round(val / 24));
    } else {
      indent = Math.max(indent, Math.round(val / 1.5));
    }
  }
  const explicitAttr = element.getAttribute('data-line-indent') || element.getAttribute('data-indent');
  if (explicitAttr !== null) {
    indent = Math.max(indent, parseInt(explicitAttr, 10) || 0);
  }
  return clampIndent(indent);
}

function cleanLeadingMarker(element: HTMLElement, kind: IndependentLineKind) {
  if (kind === 'plain') return;

  // Tìm text node đầu tiên có nội dung để xóa marker trùng lặp nếu trang nguồn đã render ký tự bullet/số vào text
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let textNode = walker.nextNode() as Text | null;
  while (textNode && !textNode.textContent?.trim()) {
    textNode = walker.nextNode() as Text | null;
  }
  if (!textNode || !textNode.textContent) return;

  if (kind === 'bullet') {
    textNode.textContent = textNode.textContent.replace(/^[ \t\u00A0]*[•‣⁃◦▪▫\-\*–—][ \t\u00A0]*/, '');
  } else if (kind === 'ordered') {
    textNode.textContent = textNode.textContent.replace(/^[ \t\u00A0]*(\d+[\.\)]|\(\d+\))[ \t\u00A0]*/, '');
  } else if (kind === 'task') {
    textNode.textContent = textNode.textContent.replace(/^[ \t\u00A0]*(\[[ xX]?\]|[☐☑☒])[ \t\u00A0]*/, '');
  }
}

function convertNotionSubtree(block: HTMLElement, baseIndent: number): DocumentFragment {
  const fragment = document.createDocumentFragment();

  // Tìm tất cả Notion blocks con trực tiếp bên trong block này (không phải block cháu)
  const childBlocks = [...block.querySelectorAll<HTMLElement>(
    'div[class*="notion-bulleted_list"], div[class*="notion-numbered_list"], div[class*="notion-to_do"], div[class*="notion-text-block"], div[class*="notion-header-block"], div[class*="notion-sub_header-block"], div[class*="notion-sub_sub_header-block"], div[class*="notion-quote-block"]'
  )].filter(child => {
    let p = child.parentElement;
    while (p && p !== block) {
      if (p.matches('div[class*="notion-bulleted_list"], div[class*="notion-numbered_list"], div[class*="notion-to_do"], div[class*="notion-text-block"], div[class*="notion-header-block"], div[class*="notion-sub_header-block"], div[class*="notion-sub_sub_header-block"], div[class*="notion-quote-block"]')) {
        return false;
      }
      p = p.parentElement;
    }
    return true;
  });

  // Tạm tách các block con ra khỏi block hiện tại để không bị nuốt nội dung
  childBlocks.forEach(child => child.remove());

  // Xác định loại khối hiện tại
  const className = block.className || '';
  let kind: IndependentLineKind = 'plain';
  let checked = false;
  let isHeader = 0;
  let isQuote = false;

  if (className.includes('bulleted_list')) {
    kind = 'bullet';
  } else if (className.includes('numbered_list')) {
    kind = 'ordered';
  } else if (className.includes('to_do')) {
    kind = 'task';
    checked = block.querySelector('[aria-checked="true"], input:checked, svg[class*="check"]') !== null;
  } else if (className.includes('sub_sub_header-block')) {
    isHeader = 3;
  } else if (className.includes('sub_header-block')) {
    isHeader = 2;
  } else if (className.includes('header-block')) {
    isHeader = 1;
  } else if (className.includes('quote-block')) {
    isQuote = true;
  }

  // Lấy nội dung text/HTML thật sự của block (giữ nguyên thẻ inline strong, em, a, span...)
  const editable = block.querySelector<HTMLElement>('[contenteditable="true"], .notion-focusable-token');
  let contentHtml = '';
  if (editable) {
    contentHtml = editable.innerHTML;
  } else {
    // Xóa marker icon của Notion nếu có (user-select: none)
    const markers = block.querySelectorAll<HTMLElement>('div[style*="user-select: none"], div[style*="user-select:none"]');
    markers.forEach(m => m.remove());
    contentHtml = block.innerHTML;
  }

  const blockIndent = parseElementIndent(block, baseIndent);

  if (isHeader > 0) {
    const h = document.createElement(`h${isHeader}`);
    h.innerHTML = contentHtml;
    fragment.appendChild(h);
  } else if (isQuote) {
    const bq = document.createElement('blockquote');
    const p = document.createElement('p');
    p.innerHTML = contentHtml;
    bq.appendChild(p);
    fragment.appendChild(bq);
  } else {
    const p = document.createElement('p');
    p.innerHTML = contentHtml;
    cleanLeadingMarker(p, kind);
    setLineAttributes(p, kind, blockIndent, checked);
    fragment.appendChild(p);
  }

  // Đệ quy các block con với cấp thụt lề tăng thêm 1
  for (const child of childBlocks) {
    fragment.appendChild(convertNotionSubtree(child, blockIndent + 1));
  }

  return fragment;
}

function processNotionBlocks(root: HTMLElement): boolean {
  const notionSelector = 'div[class*="notion-bulleted_list"], div[class*="notion-numbered_list"], div[class*="notion-to_do"], div[class*="notion-text-block"], div[class*="notion-header-block"], div[class*="notion-sub_header-block"], div[class*="notion-sub_sub_header-block"], div[class*="notion-quote-block"]';
  const allNotionBlocks = [...root.querySelectorAll<HTMLElement>(notionSelector)];
  if (allNotionBlocks.length === 0) return false;

  const topLevelBlocks = allNotionBlocks.filter(block => {
    let p = block.parentElement;
    while (p && p !== root) {
      if (p.matches(notionSelector)) return false;
      p = p.parentElement;
    }
    return true;
  });

  for (const topBlock of topLevelBlocks) {
    const fragment = convertNotionSubtree(topBlock, 0);
    topBlock.replaceWith(fragment);
  }
  return true;
}

function flattenList(list: HTMLElement, indent: number): DocumentFragment {
  const output = document.createDocumentFragment();
  const isTask = list.getAttribute('data-type') === 'taskList'
    || list.classList.contains('to_do-list')
    || Boolean(list.querySelector('input[type="checkbox"]'));
  const kind: IndependentLineKind = isTask ? 'task' : list.tagName === 'OL' ? 'ordered' : 'bullet';

  const items = [...list.children].filter((child): child is HTMLElement => child.tagName === 'LI');
  for (const item of items) {
    const checkbox = item.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const checked = item.getAttribute('data-checked') === 'true'
      || item.getAttribute('data-line-checked') === 'true'
      || Boolean(checkbox?.checked);
    let markerApplied = false;

    const appendParagraph = (source: Node | string) => {
      const paragraph = document.createElement('p');
      if (typeof source === 'string') paragraph.textContent = source;
      else paragraph.append(source.cloneNode(true));
      const lineKind = markerApplied ? 'plain' : kind;
      cleanLeadingMarker(paragraph, lineKind);
      setLineAttributes(paragraph, lineKind, indent, checked);
      markerApplied = true;
      output.append(paragraph);
    };

    const appendContainer = (container: Element) => {
      let inlineBuffer = document.createDocumentFragment();
      const flushInlineBuffer = () => {
        if (!inlineBuffer.childNodes.length) return;
        appendParagraph(inlineBuffer);
        inlineBuffer = document.createDocumentFragment();
      };
      for (const node of [...container.childNodes]) {
        if (node.nodeType === Node.TEXT_NODE) {
          if (node.textContent?.trim()) inlineBuffer.append(node.cloneNode(true));
          continue;
        }
        if (!(node instanceof HTMLElement)) continue;
        if (/^(UL|OL)$/.test(node.tagName)) {
          flushInlineBuffer();
          output.append(flattenList(node, indent + 1));
          continue;
        }
        if (node.matches('input[type="checkbox"]')) continue;
        if (isTask && node.tagName === 'LABEL') {
          flushInlineBuffer();
          const content = node.querySelector(':scope > div') || node.querySelector('div');
          if (content) appendContainer(content);
          else {
            const clone = node.cloneNode(true) as HTMLElement;
            clone.querySelectorAll('input').forEach((input) => input.remove());
            if (clone.textContent?.trim()) {
              const labelContent = document.createDocumentFragment();
              [...clone.childNodes].forEach((child) => labelContent.append(child.cloneNode(true)));
              appendParagraph(labelContent);
            }
          }
          continue;
        }
        if (node.tagName === 'P') {
          flushInlineBuffer();
          const paragraph = node.cloneNode(true) as HTMLParagraphElement;
          const lineKind = markerApplied ? 'plain' : kind;
          cleanLeadingMarker(paragraph, lineKind);
          setLineAttributes(paragraph, lineKind, indent, checked);
          markerApplied = true;
          output.append(paragraph);
          continue;
        }
        if (node.tagName === 'DIV') {
          flushInlineBuffer();
          const hasBlockChildren = [...node.children].some((child) => /^(P|DIV|UL|OL|H[1-6]|BLOCKQUOTE|PRE)$/.test(child.tagName));
          if (hasBlockChildren || isTask) appendContainer(node);
          else appendParagraph(node);
          continue;
        }
        if (/^(SPAN|STRONG|B|EM|I|U|S|DEL|A|CODE|MARK|SMALL)$/.test(node.tagName)) {
          inlineBuffer.append(node.cloneNode(true));
          continue;
        }
        flushInlineBuffer();
        if (!markerApplied) appendParagraph('');
        output.append(node.cloneNode(true));
      }
      flushInlineBuffer();
    };

    appendContainer(item);
    if (!markerApplied) appendParagraph('');
  }

  return output;
}

export function normalizeIndependentEditorContent(content: string) {
  if (!content) return content;
  const root = document.createElement('div');
  root.innerHTML = content;

  // 1. Nhận diện và chuyển đổi toàn bộ khối Notion blocks
  processNotionBlocks(root);

  // 2. Chuyển đổi toàn bộ ul, ol thành các thẻ p phẳng
  const topLevelLists = [...root.querySelectorAll<HTMLElement>('ul, ol')]
    .filter((list) => !list.parentElement?.closest('ul, ol'));
  topLevelLists.forEach((list) => list.replaceWith(flattenList(list, 0)));

  // 3. Phát hiện thụt dòng từ style padding-left hoặc margin-left trên các thẻ p
  for (const p of root.querySelectorAll<HTMLElement>('p')) {
    const indent = parseElementIndent(p, Number(p.getAttribute('data-line-indent') || 0));
    if (indent > 0) {
      if (!p.getAttribute('data-line-kind')) p.setAttribute('data-line-kind', 'plain');
      p.setAttribute('data-line-indent', String(clampIndent(indent)));
      p.style.setProperty('--muse-line-indent', String(clampIndent(indent)));
    }
  }

  // 3b. Tách các thẻ br ở cuối dòng thành các thẻ p độc lập để click và đặt con trỏ được
  for (const p of [...root.querySelectorAll<HTMLElement>('p')]) {
    const lastChild = p.lastChild;
    if (lastChild && lastChild.nodeName === 'BR' && p.childNodes.length > 1) {
      lastChild.remove();
      const emptyP = document.createElement('p');
      p.after(emptyP);
    }
  }

  // 4. Tự động tính số thứ tự cho các dòng ordered liên tiếp cùng indent
  const counters = new Map<number, number>();
  for (const block of root.querySelectorAll<HTMLElement>('p, h1, h2, h3, blockquote, pre, hr, img, figure, div[data-type="callout"]')) {
    if (block.tagName !== 'P') {
      if (block.tagName !== 'IMG' && block.tagName !== 'FIGURE') {
        counters.clear();
      }
      continue;
    }
    const paragraph = block as HTMLParagraphElement;
    const kind = paragraph.getAttribute('data-line-kind') as IndependentLineKind | null;
    const indent = clampIndent(paragraph.getAttribute('data-line-indent'));
    for (const depth of [...counters.keys()]) {
      if (depth > indent) counters.delete(depth);
    }
    if (kind === 'ordered') {
      const explicitStart = Number(paragraph.getAttribute('data-line-start')) || 0;
      let number = (counters.get(indent) || 0) + 1;
      if (explicitStart) {
        number = explicitStart;
      }
      counters.set(indent, number);
      paragraph.setAttribute('data-line-number', String(number));
      paragraph.setAttribute('data-line-marker-text', formatOrderedMarker(number, indent));
    } else {
      paragraph.removeAttribute('data-line-number');
      paragraph.removeAttribute('data-line-marker-text');
      if (!kind && indent === 0 && paragraph.textContent?.trim()) {
        counters.clear();
      }
    }
  }

  return root.innerHTML;
}

export function convertPlainTextToIndependentLines(text: string): string {
  const lines = text.split(/\r?\n/);
  const result: string[] = [];
  const counters = new Map<number, number>();

  for (const line of lines) {
    if (!line.trim()) {
      result.push('<p></p>');
      counters.clear();
      continue;
    }

    // Đếm indent: tabs hoặc spaces (mỗi tab = 1 indent, mỗi 2-4 spaces = 1 indent)
    const indentMatch = line.match(/^([ \t]+)/);
    let indent = 0;
    let trimmed = line;
    if (indentMatch) {
      const whitespace = indentMatch[1];
      const tabs = (whitespace.match(/\t/g) || []).length;
      const spaces = whitespace.replace(/\t/g, '').length;
      indent = Math.min(8, tabs + Math.floor(spaces / 2));
      trimmed = line.slice(whitespace.length);
    }

    // Kiểm tra Markdown Heading
    if (/^#{1,3}\s+/.test(trimmed)) {
      const level = trimmed.match(/^(#{1,3})\s+/)?.[1].length || 1;
      const headingText = trimmed.replace(/^#{1,3}\s+/, '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      result.push(`<h${level}>${headingText}</h${level}>`);
      counters.clear();
      continue;
    }

    // Kiểm tra Markdown Blockquote
    if (/^>\s+/.test(trimmed)) {
      const quoteText = trimmed.replace(/^>\s+/, '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      result.push(`<blockquote><p>${quoteText}</p></blockquote>`);
      counters.clear();
      continue;
    }

    let kind: IndependentLineKind | null = null;
    let checked = false;
    let content = trimmed;

    if (/^[•‣⁃◦▪▫\-\*–—][\s\u00A0]+/.test(content) || /^[•‣⁃◦▪▫]/.test(content)) {
      kind = 'bullet';
      content = content.replace(/^[•‣⁃◦▪▫\-\*–—][\s\u00A0]*/, '');
    } else if (/^(\d+[\.\)]|\(\d+\))[\s\u00A0]+/.test(content)) {
      kind = 'ordered';
      content = content.replace(/^(\d+[\.\)]|\(\d+\))[\s\u00A0]+/, '');
    } else if (/^(\[ \]|☐)[\s\u00A0]*/.test(content)) {
      kind = 'task';
      checked = false;
      content = content.replace(/^(\[ \]|☐)[\s\u00A0]*/, '');
    } else if (/^(\[[xX]\]|[☑☒])[\s\u00A0]*/.test(content)) {
      kind = 'task';
      checked = true;
      content = content.replace(/^(\[[xX]\]|[☑☒])[\s\u00A0]*/, '');
    } else if (indent > 0) {
      kind = 'plain';
    }

    // Escape HTML đặc biệt trong content
    const safeContent = content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    if (kind) {
      let attrs = `data-line-kind="${kind}" data-line-indent="${indent}" style="--muse-line-indent: ${indent}"`;
      if (kind === 'task') attrs += ` data-line-checked="${checked ? 'true' : 'false'}"`;
      if (kind === 'ordered') {
        const num = (counters.get(indent) || 0) + 1;
        counters.set(indent, num);
        attrs += ` data-line-number="${num}" data-line-marker-text="${formatOrderedMarker(num, indent)}"`;
      } else if (kind !== 'bullet' && kind !== 'task') {
        counters.delete(indent);
      }
      result.push(`<p ${attrs}>${safeContent || ''}</p>`);
    } else {
      counters.clear();
      result.push(`<p>${safeContent}</p>`);
    }
  }

  return result.join('');
}

export function convertPlainTextToParagraphs(text: string): string {
  const escape = (value: string) => value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  return text.replace(/\r/g, '').split('\n').map((line) => `<p>${escape(line)}</p>`).join('');
}

function normalizeExternalBlockDivs(root: HTMLElement) {
  const divs = [...root.querySelectorAll<HTMLElement>('div')].reverse();
  for (const div of divs) {
    if (!root.contains(div)) continue;
    if (div.getAttribute('data-type') || div.closest('table, figure, details')) continue;
    const hasBlockChildren = [...div.children].some((child) => /^(P|H[1-6]|BLOCKQUOTE|PRE|DIV|HR|UL|OL)$/.test(child.tagName));
    if (hasBlockChildren) {
      div.replaceWith(...div.childNodes);
      continue;
    }
    const paragraph = document.createElement('p');
    paragraph.innerHTML = div.innerHTML || '<br>';
    for (const attribute of div.getAttributeNames()) {
      if (attribute === 'class' && /notion-|layout|column/i.test(div.getAttribute(attribute) || '')) continue;
      paragraph.setAttribute(attribute, div.getAttribute(attribute) || '');
    }
    div.replaceWith(paragraph);
  }
}

export function stripClipboardFragmentMarkers(value: string): string {
  return value
    .replace(/<!--\s*(?:Start|End)Fragment\s*-->/gi, '')
    .replace(/&lt;!--\s*(?:Start|End)Fragment\s*--&gt;/gi, '');
}

export function getSingleLineInlinePaste(parsedHtml: string, plainText: string): string | null {
  const text = stripClipboardFragmentMarkers(plainText).replace(/\r/g, '').replace(/\n+$/, '');
  if (!text || text.includes('\n')) return null;
  const root = document.createElement('div');
  root.innerHTML = stripClipboardFragmentMarkers(parsedHtml);
  const meaningful = [...root.childNodes].filter((node) => node.nodeType !== Node.COMMENT_NODE && (node.textContent || '').trim());
  if (meaningful.length !== 1) return null;
  const only = meaningful[0];
  if (only.nodeType === Node.TEXT_NODE) return root.innerHTML;
  if (!(only instanceof HTMLElement)) return null;
  if (only.hasAttribute('data-line-kind') || only.matches('ul,ol,li,pre,blockquote,table,hr,figure,img,[data-type="math-equation"]')) return null;
  if (only.matches('p,div,h1,h2,h3,h4,h5,h6')) {
    if (only.querySelector('p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,pre,blockquote,table,hr,figure,img,br')) return null;
    return only.innerHTML;
  }
  if (root.querySelector('p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,pre,blockquote,table,hr,figure,img,br')) return null;
  return root.innerHTML;
}

export function parseAndNormalizePastedContent(rawHtml: string, plainText: string): string {
  rawHtml = stripClipboardFragmentMarkers(rawHtml);
  plainText = stripClipboardFragmentMarkers(plainText);
  // 1. Kiểm tra dấu hiệu danh sách hoặc thụt lề trong plainText
  const plainHasList = Boolean(plainText && (
    /^[ \t\u00A0]*[•‣⁃◦▪▫\-\*–—][\s\u00A0]+/m.test(plainText) ||
    /^[ \t\u00A0]*[•‣⁃◦▪▫]/m.test(plainText) ||
    /^[ \t\u00A0]*(\d+[\.\)]|\(\d+\))[\s\u00A0]+/m.test(plainText) ||
    /^[ \t\u00A0]*(\[[ xX]?\]|[☐☑☒])[\s\u00A0]*/m.test(plainText) ||
    /^[ \t]{2,}\S/m.test(plainText) ||
    /^\t+\S/m.test(plainText)
  ));

  // 2. Nếu có rawHtml, xử lý trích xuất cấu trúc Notion và các thẻ list
  if (rawHtml && rawHtml.trim()) {
    const root = document.createElement('div');
    root.innerHTML = rawHtml;

    // A. Xử lý các khối Notion đặc thù
    processNotionBlocks(root);

    // B. Xử lý thẻ ul, ol chuẩn (Notion web, Google Docs, Word...)
    const topLevelLists = [...root.querySelectorAll<HTMLElement>('ul, ol')]
      .filter((list) => !list.parentElement?.closest('ul, ol'));
    topLevelLists.forEach((list) => list.replaceWith(flattenList(list, 0)));

    // C. Xử lý các leaf block (p, div không chứa block con) có chứa ký tự bullet / numbered / checkbox ở đầu
    const allLeafBlocks = [...root.querySelectorAll<HTMLElement>('p, div')].filter(block => {
      return !block.querySelector('p, div, h1, h2, h3, h4, h5, h6, li, ul, ol, blockquote');
    });

    allLeafBlocks.forEach(block => {
      if (block.hasAttribute('data-line-kind')) return;
      const text = block.textContent || '';
      let kind: IndependentLineKind | null = null;
      let checked = false;

      if (/^[ \t\u00A0]*[•‣⁃◦▪▫\-\*–—][\s\u00A0]+/.test(text) || /^[ \t\u00A0]*[•‣⁃◦▪▫]/.test(text)) {
        kind = 'bullet';
      } else if (/^[ \t\u00A0]*(\d+[\.\)]|\(\d+\))[\s\u00A0]+/.test(text)) {
        kind = 'ordered';
      } else if (/^[ \t\u00A0]*\[ \][\s\u00A0]*/.test(text) || /^[ \t\u00A0]*☐[\s\u00A0]*/.test(text)) {
        kind = 'task';
        checked = false;
      } else if (/^[ \t\u00A0]*\[[xX]\][\s\u00A0]*/.test(text) || /^[ \t\u00A0]*[☑☒][\s\u00A0]*/.test(text)) {
        kind = 'task';
        checked = true;
      }

      if (kind) {
        const indent = parseElementIndent(block, 0);
        const p = block.tagName === 'P' ? block : document.createElement('p');
        if (block.tagName !== 'P') {
          p.innerHTML = block.innerHTML;
          block.replaceWith(p);
        }
        cleanLeadingMarker(p, kind);
        setLineAttributes(p, kind, indent, checked);
      }
    });

    // Convert clipboard-only layout divs to real editor lines. This is kept
    // out of page-load migration so Muse's own custom div blocks stay intact.
    normalizeExternalBlockDivs(root);

    // Chuẩn hóa toàn bộ
    const normalized = normalizeIndependentEditorContent(root.innerHTML);
    
    // Nếu kết quả có dòng mang data-line-kind: dùng HTML đã chuẩn hóa (giữ 100% rich text inline formatting)
    const hasLineKindInResult = normalized.includes('data-line-kind="bullet"')
      || normalized.includes('data-line-kind="ordered"')
      || normalized.includes('data-line-kind="task"');

    if (hasLineKindInResult || !plainHasList) {
      return normalized;
    }
  }

  // 3. Nếu HTML bị mất định dạng danh sách nhưng plainText CÓ danh sách (Notion desktop fallback):
  if (plainText && plainHasList) {
    return convertPlainTextToIndependentLines(plainText);
  }

  return rawHtml ? normalizeIndependentEditorContent(rawHtml) : (plainText ? convertPlainTextToIndependentLines(plainText) : '');
}
