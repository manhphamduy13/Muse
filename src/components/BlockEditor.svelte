<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { Editor } from '@tiptap/core';
  import StarterKit from '@tiptap/starter-kit';
  import Placeholder from '@tiptap/extension-placeholder';
  import type { Page } from '../types';
  import Icon from './Icon.svelte';
  import SlashMenu from './SlashMenu.svelte';
  import IconPicker from './IconPicker.svelte';
  import AIFloatingBar from './AIFloatingBar.svelte';
  import DatabaseViewContainer from './database/DatabaseViewContainer.svelte';
  import { streamAIResponse } from '../lib/aiStream';
  import { clickOutside } from '../lib/clickOutside';
  import { FontSize } from '../lib/fontSizeExtension';
  import { FontFamily } from '../lib/fontFamilyExtension';
  import { EditorImage } from '../lib/imageExtension';
  import { IndependentLine, normalizeIndependentEditorContent, convertPlainTextToIndependentLines, convertPlainTextToParagraphs, stripClipboardFragmentMarkers, type IndependentLineKind } from '../lib/independentLineExtension';
  import { StructuredBlockIdentity } from '../lib/structuredBlockExtension';
  import { MathEquation } from '../lib/mathEquationExtension';
  import { InlineSubscript } from '../lib/subscriptExtension';
  import { InlineSuperscript } from '../lib/superscriptExtension';
  import { InlineMathEquation } from '../lib/inlineMathEquationExtension';
  import { Selection, TextSelection } from 'prosemirror-state';
  import { joinBackward } from 'prosemirror-commands';

  let {
    page,
    customApiKey,
    onUpdatePage,
    onOpenAutomationModal,
    onOpenFormModal,
    onHistoryChange = () => {},
    onOpenAI = () => {},
    onOpenComments = () => {},
  } = $props<{
    page: Page;
    customApiKey?: string;
    onUpdatePage: (updated: Partial<Page>) => void;
    onOpenAutomationModal?: () => void;
    onOpenFormModal?: () => void;
    onHistoryChange?: (canUndo: boolean, canRedo: boolean) => void;
    onOpenAI?: () => void;
    onOpenComments?: () => void;
  }>();

  const PRESET_COVERS = [
    'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1400&q=80',
    'https://images.unsplash.com/photo-1507842229451-7f01be7fe7ab?auto=format&fit=crop&w=1400&q=80',
    'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1400&q=80',
    'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=80',
    'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1400&q=80',
    'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1400&q=80',
  ];

  let title = $state('');
  let showEmojiPicker = $state(false);
  let showCoverPicker = $state(false);

  // Slash Menu & Block Actions Menu State
  let slashMenuOpen = $state(false);
  let slashPosition = $state({ top: 0, left: 0 });
  let slashQuery = $state('');
  let blockHandlePosition = $state({ top: 0, left: 0 });
  let blockHandleVisible = $state(false);
  let blockHandleElement = $state<HTMLButtonElement | null>(null);
  let blockMenuOpen = $state(false);
  let blockMenuElement = $state<HTMLDivElement | null>(null);
  let blockMenuPosition = $state({ top: 0, left: 0, ready: false });
  let blockMenuTargetPos: number | null = null;
  let draggedBlockPos: number | null = null;
  let scrollContainer = $state<HTMLDivElement | null>(null);

  // Font Size Control State
  let fontSizeMenuOpen = $state(false);
  let fontSizeTriggerElement = $state<HTMLButtonElement | null>(null);
  let fontSizeMenuElement = $state<HTMLDivElement | null>(null);
  let fontSizeMenuPosition = $state({ top: 0, left: 0, ready: false });
  let imageInput = $state<HTMLInputElement | null>(null);
  let selectedFontFamily = $state('');
  let fontFamilyMenuOpen = $state(false);
  let fontFamilyTriggerElement = $state<HTMLButtonElement | null>(null);
  let fontFamilyMenuElement = $state<HTMLDivElement | null>(null);
  let fontFamilyMenuPosition = $state({ top: 0, left: 0, ready: false });
  const FONT_FAMILIES = [
    { label: 'Automatic', value: '' },
    { label: 'Muse Sans', value: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
    { label: 'Inter', value: 'Inter, "Segoe UI", sans-serif' },
    { label: 'Arial', value: 'Arial, sans-serif' },
    { label: 'Georgia', value: 'Georgia, serif' },
    { label: 'Times New Roman', value: '"Times New Roman", serif' },
    { label: 'Courier New', value: '"Courier New", monospace' },
  ];
  let selectedFontLabel = $derived(FONT_FAMILIES.find((font) => font.value === selectedFontFamily)?.label || 'Automatic');
  const FONT_SIZE_PRESETS = [
    { label: 'Tiny', size: '11px' },
    { label: 'Small', size: '12px' },
    { label: 'Default', size: '14px' },
    { label: 'Medium', size: '16px' },
    { label: 'Large', size: '18px' },
    { label: 'Heading 3', size: '20px' },
    { label: 'Heading 2', size: '24px' },
    { label: 'Heading 1', size: '30px' },
    { label: 'Title', size: '36px' },
  ];

  let currentFontSize = $derived.by(() => {
    if (!editor) return '14px';
    const markAttrs = editor.getAttributes('fontSize');
    if (markAttrs?.size) return markAttrs.size;
    if (editor.isActive('heading', { level: 1 })) return '30px';
    if (editor.isActive('heading', { level: 2 })) return '24px';
    if (editor.isActive('heading', { level: 3 })) return '20px';
    return '14px';
  });

  $effect(() => {
    if (!blockMenuOpen || !blockHandleElement || !scrollContainer) {
      if (blockMenuPosition.ready) blockMenuPosition = { ...blockMenuPosition, ready: false };
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (!blockHandleElement || !blockMenuElement || !scrollContainer) return;
      const anchor = blockHandleElement.getBoundingClientRect();
      const menu = blockMenuElement.getBoundingClientRect();
      const container = scrollContainer.getBoundingClientRect();
      const margin = 10;
      const gap = 6;
      let left = anchor.left;
      let top = anchor.bottom + gap;
      if (left + menu.width > window.innerWidth - margin) left = window.innerWidth - menu.width - margin;
      if (top + menu.height > window.innerHeight - margin) top = anchor.top - menu.height - gap;
      const viewportLeft = Math.max(margin, Math.min(left, window.innerWidth - menu.width - margin));
      const viewportTop = Math.max(margin, Math.min(top, window.innerHeight - menu.height - margin));
      blockMenuPosition = {
        top: viewportTop - container.top + scrollContainer.scrollTop,
        left: viewportLeft - container.left + scrollContainer.scrollLeft,
        ready: true,
      };
    });
    return () => cancelAnimationFrame(frame);
  });

  $effect(() => {
    if (!fontFamilyMenuOpen || !fontFamilyTriggerElement) {
      if (fontFamilyMenuPosition.ready) fontFamilyMenuPosition = { ...fontFamilyMenuPosition, ready: false };
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (!fontFamilyTriggerElement || !fontFamilyMenuElement) return;
      const anchor = fontFamilyTriggerElement.getBoundingClientRect();
      const menu = fontFamilyMenuElement.getBoundingClientRect();
      const currentPosition = untrack(() => fontFamilyMenuPosition);
      const containingOffsetLeft = menu.left - currentPosition.left;
      const containingOffsetTop = menu.top - currentPosition.top;
      const margin = 10;
      let left = Math.max(margin, Math.min(anchor.left, window.innerWidth - menu.width - margin));
      let top = anchor.bottom + 7;
      if (top + menu.height > window.innerHeight - margin) top = anchor.top - menu.height - 7;
      fontFamilyMenuPosition = {
        top: top - containingOffsetTop,
        left: left - containingOffsetLeft,
        ready: true,
      };
    });
    return () => cancelAnimationFrame(frame);
  });

  $effect(() => {
    if (!fontSizeMenuOpen || !fontSizeTriggerElement) {
      if (fontSizeMenuPosition.ready) fontSizeMenuPosition = { ...fontSizeMenuPosition, ready: false };
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (!fontSizeTriggerElement || !fontSizeMenuElement) return;
      const anchor = fontSizeTriggerElement.getBoundingClientRect();
      const menu = fontSizeMenuElement.getBoundingClientRect();
      const currentPosition = untrack(() => fontSizeMenuPosition);
      const containingOffsetLeft = menu.left - currentPosition.left;
      const containingOffsetTop = menu.top - currentPosition.top;
      const margin = 10;
      const gap = 7;
      let left = anchor.left + anchor.width / 2 - menu.width / 2;
      let top = anchor.bottom + gap;
      if (top + menu.height > window.innerHeight - margin) top = anchor.top - menu.height - gap;
      left = Math.max(margin, Math.min(left, window.innerWidth - menu.width - margin));
      top = Math.max(margin, Math.min(top, window.innerHeight - menu.height - margin));
      fontSizeMenuPosition = {
        top: top - containingOffsetTop,
        left: left - containingOffsetLeft,
        ready: true,
      };
    });
    return () => cancelAnimationFrame(frame);
  });

  function getCurrentFontSize(): string {
    if (!editor) return '14px';
    const markAttrs = editor.getAttributes('fontSize');
    if (markAttrs?.size) return markAttrs.size;
    if (editor.isActive('heading', { level: 1 })) return '30px';
    if (editor.isActive('heading', { level: 2 })) return '24px';
    if (editor.isActive('heading', { level: 3 })) return '20px';
    return '14px';
  }

  function applyFontSize(size: string, closeMenu = true) {
    if (!editor) return;
    if (closeMenu) fontSizeMenuOpen = false;
    editor.chain().focus().setFontSize(size).run();
  }

  function resetFontSize() {
    if (!editor) return;
    fontSizeMenuOpen = false;
    editor.chain().focus().unsetFontSize().run();
  }

  function applyFontFamily(family: string) {
    if (!editor) return;
    selectedFontFamily = family;
    fontFamilyMenuOpen = false;
    if (family) editor.chain().focus().setFontFamily(family).run();
    else editor.chain().focus().unsetFontFamily().run();
  }

  function syncSelectedFontFamily() {
    if (!editor) return;
    selectedFontFamily = editor.getAttributes('fontFamily')?.family || '';
  }

  function readImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file.'));
      if (file.size > 12 * 1024 * 1024) return reject(new Error('Image must be smaller than 12 MB.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read this image.'));
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });
  }

  async function insertImageFile(file: File) {
    if (!editor) return;
    try {
      const src = await readImage(file);
      editor.chain().focus().insertContent({
        type: 'image',
        attrs: { src, alt: file.name, title: file.name },
      }).run();
    } catch (error) {
      console.warn(error);
    }
  }

  async function handleImageInput(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) await insertImageFile(file);
  }

  function increaseFontSize() {
    if (!editor) return;
    const current = parseInt(getCurrentFontSize(), 10) || 14;
    const nextPreset = FONT_SIZE_PRESETS.find(p => parseInt(p.size, 10) > current);
    const newSize = nextPreset ? nextPreset.size : `${Math.min(48, current + 2)}px`;
    applyFontSize(newSize);
  }

  function decreaseFontSize() {
    if (!editor) return;
    const current = parseInt(getCurrentFontSize(), 10) || 14;
    const prevPresets = [...FONT_SIZE_PRESETS].reverse();
    const prevPreset = prevPresets.find(p => parseInt(p.size, 10) < current);
    const newSize = prevPreset ? prevPreset.size : `${Math.max(10, current - 2)}px`;
    applyFontSize(newSize);
  }

  function updateBlockHandlePosition() {
    if (blockHandleFrame) return;
    blockHandleFrame = requestAnimationFrame(() => {
      blockHandleFrame = 0;
      updateBlockHandlePositionNow();
    });
  }

  function updateBlockHandlePositionNow() {
    if (!editor || !editor.view || !scrollContainer || page.isLocked) {
      blockHandleVisible = false;
      return;
    }
    const { selection } = editor.state;
    const caret = editor.view.coordsAtPos(selection.head);
    const container = scrollContainer.getBoundingClientRect();
    const visibleTop = Math.max(container.top, 0);
    const visibleBottom = Math.min(container.bottom, window.innerHeight);
    if (!caret || caret.bottom < visibleTop || caret.top > visibleBottom) {
      blockHandleVisible = false;
      return;
    }
    const handleWidth = 27;
    const handleHeight = 25;
    const cursorGap = 7;
    let desiredLeft = caret.right + cursorGap;
    if (desiredLeft + handleWidth > container.right - 8) desiredLeft = caret.left - handleWidth - cursorGap;
    let desiredTop = caret.top + (caret.bottom - caret.top - handleHeight) / 2;
    const minLeft = container.left + 8;
    const maxLeft = container.right - handleWidth - 8;
    const minTop = visibleTop + 6;
    const maxTop = visibleBottom - handleHeight - 6;
    const targetTop = Math.max(minTop, Math.min(maxTop, desiredTop));
    const targetLeft = Math.max(minLeft, Math.min(maxLeft, desiredLeft));
    blockHandlePosition = {
      top: targetTop - container.top + scrollContainer.scrollTop,
      left: targetLeft - container.left + scrollContainer.scrollLeft,
    };
    blockHandleVisible = true;
  }

  function emitHistoryState(activeEditor: Editor) {
    const next = { undo: activeEditor.can().undo(), redo: activeEditor.can().redo() };
    if (next.undo === lastHistoryState.undo && next.redo === lastHistoryState.redo) return;
    lastHistoryState = next;
    onHistoryChange(next.undo, next.redo);
  }

  function toggleFontSizeMenu() {
    if (!fontSizeMenuOpen) {
      fontSizeMenuPosition = { top: 0, left: 0, ready: false };
      blockMenuOpen = false;
    }
    fontSizeMenuOpen = !fontSizeMenuOpen;
  }

  function jumpCursorToEndOfLineAtCoords(clientX: number, clientY: number): boolean {
    if (!editor || !editor.view) return false;
    const view = editor.view;
    const domRect = view.dom.getBoundingClientRect();

    // 1. Clicked below all editor content
    if (clientY > domRect.bottom + 4) {
      editor.commands.focus('end');
      setTimeout(updateBlockHandlePosition, 0);
      return true;
    }

    // 2. Clicked above content
    if (clientY < domRect.top - 5) {
      return false;
    }

    const doc = view.state.doc;
    const target = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
    const textBlockSelector = 'p,h1,h2,h3,blockquote,pre';
    let textBlock = target?.closest<HTMLElement>(textBlockSelector) || null;
    if (!textBlock || !view.dom.contains(textBlock)) {
      const candidates = [...view.dom.querySelectorAll<HTMLElement>(textBlockSelector)];
      textBlock = candidates.find((element) => {
        const rect = element.getBoundingClientRect();
        return clientY >= rect.top && clientY <= rect.bottom;
      }) || null;
    }
    if (!textBlock) return false;

    let blockStart: number;
    let blockEnd: number;
    try {
      blockStart = Math.max(0, view.posAtDOM(textBlock, 0));
      blockEnd = Math.min(doc.content.size, view.posAtDOM(textBlock, textBlock.childNodes.length));
    } catch {
      return false;
    }
    if (blockEnd < blockStart) [blockStart, blockEnd] = [blockEnd, blockStart];

    if (blockStart === blockEnd || (textBlock.textContent || '').trim().length === 0) {
      const safePos = Math.min(blockEnd, Math.max(blockStart, view.posAtDOM(textBlock, 0)));
      const tr = view.state.tr.setSelection(Selection.near(doc.resolve(safePos), 1));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      setTimeout(updateBlockHandlePosition, 0);
      return true;
    }

    // Locate the visual line under the pointer independently of horizontal
    // whitespace, then keep the greatest document position on that line.
    let endOfVisualLine = -1;
    let startOfVisualLine = -1;
    let lineRight = -Infinity;
    let lineLeft = Infinity;
    for (let position = blockStart; position <= blockEnd; position++) {
      const coords = view.coordsAtPos(position);
      const tolerance = Math.max(2, (coords.bottom - coords.top) * 0.25);
      if (clientY >= coords.top - tolerance && clientY <= coords.bottom + tolerance) {
        if (startOfVisualLine < 0 || position < startOfVisualLine) startOfVisualLine = position;
        if (position > endOfVisualLine) endOfVisualLine = position;
        lineLeft = Math.min(lineLeft, coords.left, coords.right);
        lineRight = Math.max(lineRight, coords.right, coords.left);
      }
    }
    if (endOfVisualLine < 0) {
      const tr = view.state.tr.setSelection(TextSelection.create(doc, blockStart));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      setTimeout(updateBlockHandlePosition, 0);
      return true;
    }

    // If clicked to the left of text on this line (e.g. in indent, bullet or numbering padding)
    if (clientX <= lineLeft + 4 && startOfVisualLine >= 0) {
      const tr = view.state.tr.setSelection(TextSelection.create(doc, startOfVisualLine));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      setTimeout(updateBlockHandlePosition, 0);
      return true;
    }

    // If clicked to the right of text on this line
    if (clientX >= lineRight - 4) {
      const tr = view.state.tr.setSelection(TextSelection.create(doc, endOfVisualLine));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      setTimeout(updateBlockHandlePosition, 0);
      return true;
    }

    return false;
  }

  function currentLineKind(): IndependentLineKind | null {
    if (!editor) return null;
    const attrs = editor.getAttributes('paragraph');
    return (attrs?.lineKind as IndependentLineKind) || null;
  }

  function isLineKind(kind: 'bullet' | 'ordered' | 'task') {
    if (!editor) return false;
    return editor.getAttributes('paragraph')?.lineKind === kind;
  }

  function parseOrderedPrefix(text: string): { startNum: number; forcedIndent?: number } | null {
    const digitMatch = text.match(/^(\d+)[\.\)]$/);
    if (digitMatch) {
      return { startNum: parseInt(digitMatch[1], 10) };
    }
    const letterMatch = text.match(/^([a-zA-Z])[\.\)]$/);
    if (letterMatch) {
      const code = letterMatch[1].toLowerCase().charCodeAt(0) - 96;
      if (code >= 1 && code <= 26) {
        return { startNum: code, forcedIndent: 1 };
      }
    }
    const romanMatch = text.match(/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)[\.\)]$/i);
    if (romanMatch) {
      const romanMap: Record<string, number> = {
        i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10
      };
      const num = romanMap[romanMatch[1].toLowerCase()];
      if (num) {
        return { startNum: num, forcedIndent: 2 };
      }
    }
    return null;
  }

  function setLineKind(kind: 'bullet' | 'ordered' | 'task', startNum?: number, targetIndent?: number) {
    if (!editor || !editor.view) return;
    const { state, view } = editor;
    const { selection } = state;
    const selFrom = selection.$from;
    const depth = selFrom.depth;
    if (depth < 1) return;
    const startPos = selFrom.before(depth);
    const currentBlock = selFrom.parent;
    const current = currentBlock.attrs || {};
    const currentPos = selection.from;
    const indent = targetIndent !== undefined ? targetIndent : (current.lineIndent || 0);

    if (current.lineKind === kind && !startNum) {
      let tr = state.tr.setNodeMarkup(startPos, undefined, {
        ...current,
        lineKind: null,
        lineNumber: null,
        lineMarkerText: null,
        lineStart: null,
        lineChecked: false,
      });
      tr = tr.setSelection(TextSelection.create(tr.doc, Math.min(currentPos, tr.doc.content.size)));
      view.dispatch(tr);
      view.focus();
    } else {
      let tr = state.tr.setNodeMarkup(startPos, undefined, {
        ...current,
        lineKind: kind,
        lineIndent: indent,
        lineMarkerless: false,
        lineNumber: startNum ?? null,
        lineStart: startNum !== undefined ? startNum : null,
        lineChecked: false,
      });
      tr = tr.setSelection(TextSelection.create(tr.doc, Math.min(currentPos, tr.doc.content.size)));
      view.dispatch(tr);
      view.focus();
    }
    setTimeout(updateBlockHandlePosition, 0);
  }

  function changeLineIndent(outdent: boolean): boolean {
    if (!editor) return false;
    const current = editor.getAttributes('paragraph');
    const currentIndent = Number(current?.lineIndent || 0);
    const nextIndent = outdent ? Math.max(0, currentIndent - 1) : Math.min(8, currentIndent + 1);
    return editor.chain().focus().updateAttributes('paragraph', { lineIndent: nextIndent }).run();
  }

  function handleEditorEnter(): boolean {
    if (!editor || !editor.view) return false;
    const { state } = editor;
    const { selection } = state;
    if (!selection.empty) return false;

    const selFrom = selection.$from;
    const currentBlock = selFrom.parent;
    const lineKind = currentBlock.attrs?.lineKind as IndependentLineKind | null;

    if (lineKind) {
      // Nếu dòng danh sách rỗng -> Enter sẽ thoát khỏi danh sách thành paragraph thường
      if (currentBlock.textContent.length === 0) {
        editor.chain().focus().updateAttributes('paragraph', {
          lineKind: null,
          lineIndent: 0,
          lineMarkerless: false,
          lineNumber: null,
          lineStart: null,
          lineChecked: false,
        }).run();
        return true;
      }

      // Enter kế thừa định dạng (lineKind, lineIndent) cho dòng mới, nhưng là dòng ĐỘC LẬP
      const inherited = {
        lineKind: lineKind,
        lineIndent: Number(currentBlock.attrs?.lineIndent || 0),
        lineMarkerless: false,
        lineNumber: null,
        lineStart: null,
        lineChecked: false,
      };
      return editor.chain().focus().splitBlock().updateAttributes('paragraph', inherited).run();
    }

    return false;
  }

  function isScriptMarkActive(name: 'inlineSubscript' | 'inlineSuperscript', activeEditor: Editor | null = editor): boolean {
    if (!activeEditor) return false;
    const markType = activeEditor.state.schema.marks[name];
    if (!markType) return false;
    const marks = activeEditor.state.storedMarks || activeEditor.state.selection.$from.marks();
    return Boolean(markType.isInSet(marks));
  }

  function handleScriptInput(view: Editor['view'], from: number, to: number, text: string): boolean {
    if (text !== '_' && text !== '^') return false;
    const { state } = view;
    const markName = text === '_' ? 'inlineSubscript' : 'inlineSuperscript';
    const otherName = text === '_' ? 'inlineSuperscript' : 'inlineSubscript';
    const markType = state.schema.marks[markName];
    const otherType = state.schema.marks[otherName];
    if (!markType) return false;

    const escaped = from > 1 && state.doc.textBetween(from - 1, from, '', '') === '\\';
    if (escaped) {
      // Replace the typed escape pair with one literal, unformatted symbol.
      const insertAt = from - 1;
      let tr = state.tr.delete(insertAt, to);
      tr = tr.insert(insertAt, state.schema.text(text));
      tr = tr.setSelection(TextSelection.create(tr.doc, insertAt + 1)).removeStoredMark(markType);
      if (otherType) tr = tr.removeStoredMark(otherType);
      view.dispatch(tr);
      return true;
    }

    const marks = state.storedMarks || state.selection.$from.marks();
    const active = Boolean(markType.isInSet(marks));
    let tr = state.tr.delete(from, to);
    if (active) tr = tr.removeStoredMark(markType);
    else {
      if (otherType) tr = tr.removeStoredMark(otherType);
      tr = tr.addStoredMark(markType.create());
    }
    view.dispatch(tr);
    return true;
  }

  function handleEditorBackspace(): boolean {
    if (!editor || !editor.view) return false;
    const { state } = editor;
    const { selection } = state;

    if (!selection.empty) return false;

    const selFrom = selection.$from;
    // Chỉ can thiệp khi con trỏ ở ĐẦU block (parentOffset === 0)
    if (selFrom.parentOffset !== 0) return false;

    const depth = selFrom.depth;
    if (depth < 1) return false;

    const currentBlock = selFrom.parent;
    const startPos = selFrom.before(depth);
    const isEmpty = currentBlock.textContent.length === 0;
    const lineKind = currentBlock.attrs?.lineKind as IndependentLineKind | null;

    // 1. Dòng có định dạng bullet / ordered / task:
    if (lineKind) {
      // Xóa marker nhưng giữ nguyên loại danh sách, khoảng cách và indent.
      // Nhờ vậy caret không nhảy sang cấp cha; khi gõ marker mới,
      // các dòng ordered cùng cấp phía sau sẽ được đánh số lại.
      const targetPos = startPos + 1;
      let tr = state.tr.setNodeMarkup(startPos, undefined, {
        ...currentBlock.attrs,
        lineKind: null,
        lineIndent: 0,
        lineMarkerless: false,
        lineNumber: null,
        lineMarkerText: null,
        lineStart: null,
        lineChecked: false,
      });
      tr = tr.setSelection(TextSelection.create(tr.doc, Math.min(targetPos, tr.doc.content.size)));
      editor.view.dispatch(tr);
      editor.view.focus();
      setTimeout(updateBlockHandlePosition, 0);
      return true;
    }

    // 2. Block đầu tiên của tài liệu (startPos === 0)
    if (startPos <= 0) {
      if (currentBlock.type.name !== 'paragraph') {
        editor.chain().focus().setParagraph().run();
        return true;
      }
      return false;
    }

    // 3. Dòng hiện tại RỖNG (không có marker, text rỗng) -> Xóa dòng rỗng và nhảy con trỏ về CUỐI DÒNG TRÊN
    if (isEmpty) {
      const prevPos = Math.max(0, startPos - 1);
      let tr = state.tr.delete(startPos, startPos + currentBlock.nodeSize);
      const targetSelection = Selection.near(tr.doc.resolve(Math.min(prevPos, tr.doc.content.size)), -1);
      tr = tr.setSelection(targetSelection).scrollIntoView();
      editor.view.dispatch(tr);
      editor.view.focus();
      setTimeout(() => {
        if (editor && !editor.isDestroyed) {
          editor.view.focus();
          updateBlockHandlePosition();
        }
      }, 0);
      return true;
    }

    // 4. Heading hoặc blockquote -> Chuyển thành paragraph thường
    if (currentBlock.type.name === 'heading') {
      editor.chain().focus().setParagraph().run();
      return true;
    }
    if (currentBlock.type.name === 'blockquote') {
      editor.chain().focus().toggleBlockquote().run();
      return true;
    }

    // 5. Dòng thường có chữ ở đầu dòng -> Nối vào dòng trên an toàn bằng joinBackward chuẩn ProseMirror
    if (joinBackward(editor.state, editor.view.dispatch, editor.view)) {
      setTimeout(() => {
        if (editor && !editor.isDestroyed) {
          editor.view.focus();
          updateBlockHandlePosition();
        }
      }, 0);
      return true;
    }

    return false;
  }

  function toggleBlockMenu(e: MouseEvent) {
    e.stopPropagation();
    if (!blockMenuOpen) {
      blockMenuPosition = { top: 0, left: 0, ready: false };
      fontSizeMenuOpen = false;
      blockMenuTargetPos = editor ? semanticBlockAt(editor.state.selection.$from)?.position ?? null : null;
    }
    blockMenuOpen = !blockMenuOpen;
  }

  function targetBlockForMenu() {
    if (!editor) return null;
    if (blockMenuTargetPos !== null) {
      const node = editor.state.doc.nodeAt(blockMenuTargetPos);
      if (node?.isBlock) return { position: blockMenuTargetPos, node, depth: 1 };
    }
    return semanticBlockAt(editor.state.selection.$from);
  }

  function restoreBlockMenuSelection() {
    if (!editor) return null;
    const block = targetBlockForMenu();
    if (!block) return null;
    const positionInside = Math.min(block.position + 1, editor.state.doc.content.size);
    const selection = Selection.near(editor.state.doc.resolve(positionInside), 1);
    editor.view.dispatch(editor.state.tr.setSelection(selection));
    return block;
  }

  function showBlockMenuAt(event: MouseEvent): boolean {
    if (!editor || !scrollContainer || page.isLocked) return false;
    const coordinates = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
    if (!coordinates) return false;
    const resolved = editor.state.doc.resolve(Math.min(coordinates.pos, editor.state.doc.content.size));
    const block = semanticBlockAt(resolved);
    if (!block) return false;

    // Keep an explicit block target. Clicking a menu item moves DOM focus away
    // from ProseMirror, so relying on the live selection can act on another block.
    blockMenuTargetPos = block.position;
    const positionInside = Math.min(block.position + 1, editor.state.doc.content.size);
    editor.view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(positionInside), 1)));

    const container = scrollContainer.getBoundingClientRect();
    const handleWidth = 27;
    blockHandlePosition = {
      top: event.clientY - container.top + scrollContainer.scrollTop - 11,
      left: Math.max(8, Math.min(event.clientX - container.left + scrollContainer.scrollLeft - handleWidth / 2, container.width - handleWidth - 8)),
    };
    blockHandleVisible = true;
    blockMenuPosition = { top: 0, left: 0, ready: false };
    fontSizeMenuOpen = false;
    slashMenuOpen = false;
    blockMenuOpen = true;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    return true;
  }

  function turnBlockInto(type: string) {
    if (!editor) return;
    if (!restoreBlockMenuSelection()) return;
    blockMenuOpen = false;
    if (type === 'paragraph') editor.chain().focus().setParagraph().updateAttributes('paragraph', { lineKind: null, lineIndent: 0, lineNumber: null, lineStart: null, lineChecked: false }).run();
    else if (type === 'heading-1') editor.chain().focus().toggleHeading({ level: 1 }).run();
    else if (type === 'heading-2') editor.chain().focus().toggleHeading({ level: 2 }).run();
    else if (type === 'heading-3') editor.chain().focus().toggleHeading({ level: 3 }).run();
    else if (type === 'bulletList') setLineKind('bullet');
    else if (type === 'orderedList') setLineKind('ordered');
    else if (type === 'taskList') setLineKind('task');
    else if (type === 'blockquote') editor.chain().focus().toggleBlockquote().run();
    else if (type === 'codeBlock') editor.chain().focus().toggleCodeBlock().run();
  }

  function semanticBlockAt(resolved: ReturnType<Editor['state']['doc']['resolve']>) {
    if (resolved.depth > 0) return { position: resolved.before(1), node: resolved.node(1), depth: 1 };
    if (resolved.nodeAfter?.isBlock) return { position: resolved.pos, node: resolved.nodeAfter, depth: 1 };
    if (resolved.nodeBefore?.isBlock) {
      return { position: resolved.pos - resolved.nodeBefore.nodeSize, node: resolved.nodeBefore, depth: 1 };
    }
    return null;
  }

  function askAIAboutCurrentBlock() {
    const block = targetBlockForMenu();
    if (block?.node.textContent.trim()) selectedText = block.node.textContent;
    blockMenuOpen = false;
    blockMenuTargetPos = null;
    handleTriggerAI();
  }

  function duplicateCurrentBlock() {
    if (!editor) return;
    const block = targetBlockForMenu();
    if (!block) return;
    blockMenuOpen = false;
    const insertAt = block.position + block.node.nodeSize;
    const duplicate = block.node.copy(block.node.content);
    let tr = editor.state.tr.insert(insertAt, duplicate);
    tr = tr.setSelection(Selection.near(tr.doc.resolve(Math.min(insertAt + 1, tr.doc.content.size)), 1)).scrollIntoView();
    editor.view.dispatch(tr);
    editor.view.focus();
    blockMenuTargetPos = null;
  }

  function deleteCurrentBlock() {
    if (!editor) return;
    const block = targetBlockForMenu();
    if (!block) return;
    blockMenuOpen = false;
    const prevBlockEndPos = block.position > 0 ? block.position - 1 : 0;
    let tr = editor.state.tr.delete(block.position, block.position + block.node.nodeSize);
    const targetPos = Math.max(0, Math.min(prevBlockEndPos, tr.doc.content.size));
    const targetSelection = Selection.near(tr.doc.resolve(targetPos), -1);
    tr = tr.setSelection(targetSelection).scrollIntoView();
    editor.view.dispatch(tr);
    editor.view.focus();
    blockMenuTargetPos = null;
    setTimeout(() => {
      if (editor && !editor.isDestroyed) {
        editor.view.focus();
        updateBlockHandlePosition();
      }
    }, 0);
  }

  function copyCurrentBlockText() {
    if (!editor) return;
    const block = targetBlockForMenu();
    if (!block) return;
    blockMenuOpen = false;
    void navigator.clipboard?.writeText(block.node.textContent || '');
    blockMenuTargetPos = null;
  }

  function insertBlockBelow() {
    if (!editor) return;
    const block = targetBlockForMenu();
    if (!block) return;
    blockMenuOpen = false;
    const endPos = block.position + block.node.nodeSize;
    const paragraphType = editor.state.schema.nodes.paragraph;
    if (!paragraphType) return;
    const attrs = block.node.attrs?.lineKind ? {
      lineKind: block.node.attrs.lineKind,
      lineIndent: block.node.attrs.lineIndent || 0,
      lineChecked: false,
    } : undefined;
    const paragraph = paragraphType.createAndFill(attrs);
    if (!paragraph) return;
    let tr = editor.state.tr.insert(endPos, paragraph);
    const cursorPos = Math.min(endPos + 1, tr.doc.content.size);
    tr = tr.setSelection(TextSelection.create(tr.doc, cursorPos)).scrollIntoView();
    editor.view.dispatch(tr);
    editor.view.focus();
    blockMenuTargetPos = null;
  }

  function handleEditorScroll() {
    if (blockMenuOpen) blockMenuOpen = false;
    updateBlockHandlePosition();
  }

  function openBlockMenu() {
    if (!editor) return;
    const handleRect = blockHandleElement?.getBoundingClientRect();
    const coords = editor.view.coordsAtPos(editor.state.selection.from);
    slashPosition = {
      top: (handleRect?.bottom || coords.bottom) + 6,
      left: handleRect?.left || coords.left,
    };
    slashQuery = '';
    slashMenuOpen = true;
  }

  // AI Floating Bar State
  let aiBarOpen = $state(false);
  let aiBarPosition = $state({ top: 0, left: 0 });
  let selectedText = $state('');
  let inlineAIVisible = $state(false);
  let ghostSuggestion = $state('');
  let ghostStreaming = $state(false);

  let editorElement = $state<HTMLDivElement | null>(null);
  let editor = $state<Editor | null>(null);

  let inlineAITimer: any = null;
  let ghostTimer: any = null;
  let cancelGhostStream: (() => void) | null = null;
  let ghostContext = '';
  let editorUpdateTimer: any = null;
  let pendingEditorHtml: string | null = null;
  let blockHandleFrame = 0;
  let lastHistoryState = { undo: false, redo: false };

  function sanitizeEditorContent(content: string) {
    if (!content) return content;
    const root = document.createElement('div');
    root.innerHTML = content;
    if (content.includes('Drag to moveCropCaption')) {
      const legacyControls = new Set(['Drag to moveCropCaption', 'ZoomHorizontalVerticalDone', 'Remove']);
      root.querySelectorAll('img').forEach((image) => {
        let sibling = image.nextElementSibling;
        while (sibling?.tagName === 'P' && legacyControls.has((sibling.textContent || '').trim())) {
          const next = sibling.nextElementSibling;
          sibling.remove();
          sibling = next;
        }
      });
    }
    return normalizeIndependentEditorContent(root.innerHTML);
  }

  let lastLoadedPageId: string | null = null;
  let lastEmittedHtml: string | null = null;

  function flushEditorContent() {
    if (!editor || page.pageType === 'database') return;
    if (editorUpdateTimer) clearTimeout(editorUpdateTimer);
    editorUpdateTimer = null;
    const currentHtml = pendingEditorHtml ?? sanitizeEditorContent(editor.getHTML());
    pendingEditorHtml = null;
    lastEmittedHtml = currentHtml;
    rememberLocalHtml(currentHtml);
    onUpdatePage({ id: page.id, content: currentHtml, updatedAt: Date.now() });
  }
  let recentLocalHtml: string[] = [];

  function rememberLocalHtml(html: string) {
    if (recentLocalHtml[recentLocalHtml.length - 1] === html) return;
    recentLocalHtml = [...recentLocalHtml.slice(-31), html];
  }

  $effect(() => {
    if (page) {
      title = page.title;
    }
  });

  // Watch page content change or page switch
  $effect(() => {
    if (editor && page && page.pageType !== 'database') {
      const safeContent = sanitizeEditorContent(page.content || '');
      if (page.id !== lastLoadedPageId) {
        lastLoadedPageId = page.id;
        lastEmittedHtml = safeContent;
        recentLocalHtml = [safeContent];
        editor.commands.setContent(safeContent);
        editor.setEditable(!page.isLocked);
        return;
      }
      // Parent persistence can echo an older debounced local revision after the
      // user has already typed more. Never feed those known local snapshots back
      // through setContent(), because that resets the live ProseMirror selection.
      if (recentLocalHtml.includes(safeContent)) {
        editor.setEditable(!page.isLocked);
        return;
      }
      if (page.content !== undefined && safeContent !== lastEmittedHtml && safeContent !== editor.getHTML()) {
        // Never replace the live ProseMirror document while the user is typing.
        // Persistence/native hydration can echo a differently-normalized or
        // older snapshot; setContent() would reset the selection and make the
        // caret jump to another position or paragraph without an Enter press.
        if (editor.isFocused || editor.view.composing || pendingEditorHtml !== null) {
          editor.setEditable(!page.isLocked);
          return;
        }
        lastEmittedHtml = safeContent;
        editor.commands.setContent(safeContent);
      }
      editor.setEditable(!page.isLocked);
    }
  });

  function clearGhostSuggestion() {
    if (ghostTimer) clearTimeout(ghostTimer);
    cancelGhostStream?.();
    cancelGhostStream = null;
    ghostStreaming = false;
    ghostSuggestion = '';
  }

  function contextBeforeCursor(activeEditor: Editor | null | undefined) {
    if (!activeEditor) return '';
    const { from } = activeEditor.state.selection;
    return activeEditor.state.doc.textBetween(Math.max(1, from - 3600), from, '\n\n').trim();
  }

  function requestGhostSuggestion() {
    if (!editor || !customApiKey || aiBarOpen || slashMenuOpen || !editor.state.selection.empty) return;
    const context = contextBeforeCursor(editor);
    if (context.length < 24) return;
    ghostContext = context;
    ghostStreaming = true;
    ghostSuggestion = '';
    cancelGhostStream = streamAIResponse({
      action: 'suggest',
      context,
      customApiKey,
      onChunk: (_chunk, accumulated) => {
        if (ghostContext === context) ghostSuggestion = accumulated.trim();
      },
      onDone: (full) => {
        if (ghostContext === context) {
          ghostSuggestion = full.trim();
          ghostStreaming = false;
        }
      },
      onError: () => {
        if (ghostContext === context) ghostStreaming = false;
      },
    });
  }

  function scheduleGhostSuggestion() {
    clearGhostSuggestion();
    if (customApiKey) ghostTimer = setTimeout(requestGhostSuggestion, 850);
  }

  onMount(() => {
    if (editorElement && page.pageType !== 'database') {
      initEditor();
    }
    const runHistoryCommand = (event: Event) => {
      const command = (event as CustomEvent<'undo' | 'redo'>).detail;
      if (!editor) return;
      if (command === 'undo') editor.chain().focus().undo().run();
      else editor.chain().focus().redo().run();
      emitHistoryState(editor);
    };
    const flushForPersistence = () => flushEditorContent();
    window.addEventListener('muse:editor-command', runHistoryCommand);
    window.addEventListener('muse:flush-editor', flushForPersistence);
    window.addEventListener('resize', updateBlockHandlePosition);
    return () => {
      window.removeEventListener('muse:editor-command', runHistoryCommand);
      window.removeEventListener('muse:flush-editor', flushForPersistence);
      window.removeEventListener('resize', updateBlockHandlePosition);
    };
  });

  onDestroy(() => {
    if (inlineAITimer) clearTimeout(inlineAITimer);
    flushEditorContent();
    if (blockHandleFrame) cancelAnimationFrame(blockHandleFrame);
    clearGhostSuggestion();
    editor?.destroy();
  });

  function initEditor() {
    if (!editorElement) return;
    editor?.destroy();

    const initialContent = sanitizeEditorContent(page.content || '');
    lastLoadedPageId = page.id;
    lastEmittedHtml = initialContent;
    recentLocalHtml = [initialContent];

    editor = new Editor({
      element: editorElement,
      extensions: [
        StarterKit.configure({
          heading: {
            levels: [1, 2, 3],
          },
          bulletList: false,
          orderedList: false,
          listItem: false,
        }),
        IndependentLine,
        Placeholder.configure({
          placeholder: "Type '/' for blocks, or select text to ask Muse AI…",
        }),
        FontSize,
        FontFamily,
        StructuredBlockIdentity,
        EditorImage,
        MathEquation,
        InlineMathEquation,
        InlineSubscript,
        InlineSuperscript,
      ],
      content: initialContent,
      editable: !page.isLocked,
      editorProps: {
        attributes: {
          class: 'focus:outline-none min-h-[400px] text-neutral-100 text-sm leading-relaxed',
        },
        handleDOMEvents: {
          contextmenu: (_view, event) => showBlockMenuAt(event),
        },
        handleTextInput: (view, from, to, text) => handleScriptInput(view, from, to, text),
        handleKeyDown: (view, event) => {
          if (event.isComposing || view.composing) return false;
          if (event.key === 'Tab' && ghostSuggestion) {
            event.preventDefault();
            const suggestion = ghostSuggestion;
            clearGhostSuggestion();
            editor?.chain().focus().insertContent(suggestion).run();
            return true;
          }
          if (event.key === 'Escape' && (ghostSuggestion || ghostStreaming)) {
            clearGhostSuggestion();
            return true;
          }
          const scriptActive = isScriptMarkActive('inlineSubscript') || isScriptMarkActive('inlineSuperscript');
          if (event.key === ' ' && scriptActive) {
            event.preventDefault();
            let tr = view.state.tr.removeStoredMark(view.state.schema.marks.inlineSubscript);
            tr = tr.removeStoredMark(view.state.schema.marks.inlineSuperscript).insertText(' ');
            view.dispatch(tr);
            return true;
          }
          if (event.key === 'Enter' && scriptActive) {
            let tr = view.state.tr.removeStoredMark(view.state.schema.marks.inlineSubscript);
            tr = tr.removeStoredMark(view.state.schema.marks.inlineSuperscript);
            view.dispatch(tr);
          }
          if (event.key === 'Enter' && !event.shiftKey && handleEditorEnter()) {
            event.preventDefault();
            return true;
          }
          if (event.key === 'Backspace' && handleEditorBackspace()) {
            event.preventDefault();
            return true;
          }
          if (event.key === 'Tab') {
            if (editor?.isActive('codeBlock')) return false;
            event.preventDefault();
            return changeLineIndent(event.shiftKey);
          }
          if (event.key === ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const { from } = view.state.selection;
            const selFrom = view.state.selection.$from;
            if (selFrom.parentOffset <= 8) {
              const textBefore = selFrom.parent.textBetween(0, selFrom.parentOffset, '\n', '\n');
              if (textBefore === '-' || textBefore === '*') {
                event.preventDefault();
                view.dispatch(view.state.tr.delete(from - 1, from));
                setLineKind('bullet');
                return true;
              }
              const orderedPrefix = parseOrderedPrefix(textBefore);
              if (orderedPrefix) {
                event.preventDefault();
                const tr = view.state.tr.delete(from - textBefore.length, from);
                view.dispatch(tr);
                const currentIndent = Number(selFrom.parent.attrs?.lineIndent || 0);
                const targetIndent = (orderedPrefix.forcedIndent !== undefined && currentIndent === 0)
                  ? orderedPrefix.forcedIndent
                  : currentIndent;
                setLineKind('ordered', orderedPrefix.startNum, targetIndent);
                return true;
              }
              if (textBefore === '[]') {
                event.preventDefault();
                view.dispatch(view.state.tr.delete(from - 2, from));
                setLineKind('task');
                return true;
              }
            }
          }
          if (event.key === ']') {
            const { from } = view.state.selection;
            const selFrom = view.state.selection.$from;
            const textBeforeCursor = selFrom.parent.textBetween(0, selFrom.parentOffset, '\n', '\n');
            if (textBeforeCursor === '[') {
              event.preventDefault();
              view.dispatch(view.state.tr.delete(from - 1, from));
              setTimeout(() => setLineKind('task'), 0);
              return true;
            }
          }
          if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const coords = view.coordsAtPos(view.state.selection.from);
            aiBarPosition = { top: coords.bottom + 10, left: Math.max(18, coords.left - 90) };
            if (inlineAITimer) clearTimeout(inlineAITimer);
            inlineAITimer = setTimeout(() => (inlineAIVisible = true), 520);
          }
          return false;
        },
        handleClick: (view, pos, event) => {
          const target = event.target as HTMLElement | null;
          const taskLine = target?.closest<HTMLParagraphElement>('p[data-line-kind="task"]');
          if (taskLine && view.dom.contains(taskLine)) {
            const rect = taskLine.getBoundingClientRect();
            if (event.clientX <= rect.left + 44) {
              const resolved = view.state.doc.resolve(pos);
              for (let depth = resolved.depth; depth > 0; depth -= 1) {
                const node = resolved.node(depth);
                if (node.type.name !== 'paragraph') continue;
                view.dispatch(view.state.tr.setNodeMarkup(resolved.before(depth), undefined, {
                  ...node.attrs,
                  lineChecked: !node.attrs.lineChecked,
                }));
                return true;
              }
            }
          }
          if (jumpCursorToEndOfLineAtCoords(event.clientX, event.clientY)) {
            return true;
          }
          return false;
        },
        handleDrop: (view, event) => {
          const image = Array.from(event.dataTransfer?.files || []).find((file) => file.type.startsWith('image/'));
          if (image) {
            event.preventDefault();
            void insertImageFile(image);
            return true;
          }
          if (draggedBlockPos === null || !event.dataTransfer?.types.includes('application/x-muse-block')) return false;
          const coordinates = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (!coordinates) return true;
          const sourceNode = view.state.doc.nodeAt(draggedBlockPos);
          if (!sourceNode) return true;
          const resolved = view.state.doc.resolve(Math.min(coordinates.pos, view.state.doc.content.size));
          const targetBlock = semanticBlockAt(resolved);
          const targetPos = targetBlock?.position ?? coordinates.pos;
          if (targetPos === draggedBlockPos) return true;
          if (targetPos > draggedBlockPos && targetPos < draggedBlockPos + sourceNode.nodeSize) return true;
          const transaction = view.state.tr.delete(draggedBlockPos, draggedBlockPos + sourceNode.nodeSize);
          const insertPos = transaction.mapping.map(targetPos, targetPos > draggedBlockPos ? -1 : 1);
          const safeInsertPos = Math.min(insertPos, transaction.doc.content.size);
          const insertResolved = transaction.doc.resolve(safeInsertPos);
          if (!insertResolved.parent.canReplaceWith(insertResolved.index(), insertResolved.index(), sourceNode.type)) return true;
          transaction.insert(safeInsertPos, sourceNode);
          view.dispatch(transaction.scrollIntoView());
          draggedBlockPos = null;
          return true;
        },
        handlePaste: (view, event) => {
          const image = Array.from(event.clipboardData?.files || []).find((file) => file.type.startsWith('image/'));
          if (image) {
            event.preventDefault();
            void insertImageFile(image);
            return true;
          }

          const clipboardHtml = stripClipboardFragmentMarkers(event.clipboardData?.getData('text/html') || '');
          let plainText = stripClipboardFragmentMarkers(event.clipboardData?.getData('text/plain') || '');
          if (!plainText && clipboardHtml) {
            const clipboardRoot = document.createElement('div');
            clipboardRoot.innerHTML = clipboardHtml;
            plainText = clipboardRoot.innerText || clipboardRoot.textContent || '';
          }

          if (!plainText) return false;

          const normalizedText = plainText.replace(/\r/g, '');
          const isSingleLine = !normalizedText.replace(/\n+$/, '').includes('\n');
          if (isSingleLine && view.state.selection.$from.parent.isTextblock) {
            event.preventDefault();
            const text = normalizedText.replace(/\n+$/, '');
            view.dispatch(view.state.tr.insertText(text, view.state.selection.from, view.state.selection.to).scrollIntoView());
            return true;
          }

          const parsedHtml = convertPlainTextToParagraphs(normalizedText);
          if (parsedHtml) {
            event.preventDefault();
            const { state } = view;
            const fromResolved = state.selection.$from;
            const isEmptySelection = state.selection.empty;
            const currentIsEmptyParagraph = isEmptySelection
              && fromResolved.parent.isTextblock
              && fromResolved.parent.content.size === 0;

            if (currentIsEmptyParagraph) {
              editor?.chain().focus().deleteRange({ from: fromResolved.before(), to: fromResolved.after() }).insertContent(parsedHtml).run();
            } else {
              editor?.chain().focus().insertContent(parsedHtml).run();
            }
            return true;
          }
          return false;
        },
        transformPastedHTML: (html) => sanitizeEditorContent(html),
      },
      onUpdate: ({ editor: activeEditor }) => {
        // Persist and compare one canonical representation. Otherwise the parent
        // echoes normalized HTML back into setContent(), which resets the caret
        // (most visible after deleting the last character on a numbered line).
        const currentHtml = sanitizeEditorContent(activeEditor.getHTML());
        lastEmittedHtml = currentHtml;
        rememberLocalHtml(currentHtml);
        pendingEditorHtml = currentHtml;
        if (editorUpdateTimer) clearTimeout(editorUpdateTimer);
        editorUpdateTimer = setTimeout(() => {
          onUpdatePage({ content: currentHtml, updatedAt: Date.now() });
          pendingEditorHtml = null;
          editorUpdateTimer = null;
        }, 250);

        emitHistoryState(activeEditor);
        updateBlockHandlePosition();

        const selFrom = activeEditor.state.selection.$from;
        const currentLineText = selFrom.parent.textBetween(0, selFrom.parentOffset, '\n', '\n');

        const slashIndex = currentLineText.lastIndexOf('/');
        if (slashIndex !== -1 && (slashIndex === 0 || currentLineText[slashIndex - 1] === ' ')) {
          const query = currentLineText.slice(slashIndex + 1);
          if (!query.includes(' ')) {
            const coords = activeEditor.view.coordsAtPos(activeEditor.state.selection.from);
            slashPosition = { top: coords.bottom + 8, left: coords.left };
            slashQuery = query;
            slashMenuOpen = true;
            return;
          }
        }
        slashMenuOpen = false;
      },
      onSelectionUpdate: ({ editor: activeEditor }) => {
        clearGhostSuggestion();
        updateBlockHandlePosition();
        syncSelectedFontFamily();
        const { from, to } = activeEditor.state.selection;

        if (from !== to) {
          const text = activeEditor.state.doc.textBetween(from, to, ' ');
          if (text.trim().length > 0) {
            selectedText = text;
            const toCoords = activeEditor.view.coordsAtPos(to);
            aiBarPosition = { top: toCoords.bottom + 12, left: Math.max(10, toCoords.left - 100) };
          }
        }
      },
    });
  }

  function handleTitleChange(e: Event) {
    const val = (e.target as HTMLInputElement).value;
    title = val;
    onUpdatePage({ title: val, updatedAt: Date.now() });
  }

  function startBlockDrag(event: DragEvent) {
    if (!editor) return;
    const block = semanticBlockAt(editor.state.selection.$from);
    if (!block) return;
    draggedBlockPos = block.position;
    event.dataTransfer?.setData('application/x-muse-block', block.node.type.name);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  function handleInsertBlock(blockType: string) {
    if (!editor) return;

    // Delete the slash trigger text if any
    const { selection } = editor.state;
    const selFrom = selection.$from;
    const currentLineText = selFrom.parent.textBetween(0, selFrom.parentOffset, '\n', '\n');
    const slashIndex = currentLineText.lastIndexOf('/');

    if (slashIndex !== -1) {
      const startPos = selFrom.pos - (currentLineText.length - slashIndex);
      editor.chain().focus().deleteRange({ from: startPos, to: selFrom.pos }).run();
    }

    if (blockType === 'paragraph') editor.chain().focus().setParagraph().run();
    else if (blockType === 'heading-1') editor.chain().focus().toggleHeading({ level: 1 }).run();
    else if (blockType === 'heading-2') editor.chain().focus().toggleHeading({ level: 2 }).run();
    else if (blockType === 'heading-3') editor.chain().focus().toggleHeading({ level: 3 }).run();
    else if (blockType === 'todo') setLineKind('task');
    else if (blockType === 'bullet-list') setLineKind('bullet');
    else if (blockType === 'numbered-list') setLineKind('ordered');
    else if (blockType === 'callout') {
      editor.chain().focus().insertContent(
        `<div data-type="callout" class="notion-callout"><span class="callout-icon">💡</span><div class="callout-body"><strong>Highlight:</strong> Type your key note or insight here.</div></div><p></p>`
      ).run();
    } else if (blockType === 'toggle') {
      editor.chain().focus().insertContent(
        `<details class="notion-toggle"><summary>Toggle title (click to expand)</summary><p>Hidden details and notes inside…</p></details><p></p>`
      ).run();
    } else if (blockType === 'math') {
      insertMathEquationEditor();
    } else if (blockType === 'inline-math') {
      insertInlineMathEquationEditor();
    } else if (blockType === 'mermaid') {
      editor.chain().focus().insertContent(
        `<div class="notion-mermaid"><div class="mermaid-badge">📊 Mermaid Diagram</div><pre class="mermaid-code">graph TD;\n  Client[Muse App] -->|IPC &lt; 1ms| Core[App Core];\n  Core --> Local[(Local Data)];\n  Core --> Cloud[(Google Drive)];</pre></div><p></p>`
      ).run();
    } else if (blockType === 'synced-block') {
      const syncId = `sync-${Date.now().toString(36)}`;
      editor.chain().focus().insertContent(
        `<div class="notion-synced-block" data-sync-id="${syncId}"><span class="synced-badge">⚡ Synced Block (${syncId})</span><p>Content edited here automatically propagates to all pages linking this Synced Block.</p></div><p></p>`
      ).run();
    } else if (blockType === 'action-button') {
      editor.chain().focus().insertContent(
        `<div class="notion-action-button-block"><button class="notion-action-button">⚡ Deploy 3 Subtasks &amp; Notify Lead</button></div><p></p>`
      ).run();
    } else if (blockType === 'quote') editor.chain().focus().toggleBlockquote().run();
    else if (blockType === 'code') editor.chain().focus().toggleCodeBlock().run();
    else if (blockType === 'divider') editor.chain().focus().setHorizontalRule().run();
    else if (blockType === 'database') {
      onUpdatePage({ pageType: 'database' });
    }

    slashMenuOpen = false;
  }

  function insertMathEquationEditor() {
    if (!editor) return;
    editor.chain().focus().insertContent([
      { type: 'mathEquation', attrs: { latex: '' } },
      { type: 'paragraph' },
    ]).run();
  }

  function insertInlineMathEquationEditor() {
    if (!editor) return;
    editor.chain().focus().insertContent({ type: 'inlineMathEquation', attrs: { latex: '' } }).run();
  }

  function handleTriggerAI() {
    onOpenAI();
    aiBarOpen = false;
    inlineAIVisible = false;
    clearGhostSuggestion();
  }

  function handleReplaceSelection(newText: string) {
    if (!editor) return;
    if (editor.state.selection.empty) {
      editor.chain().focus().insertContent(newText).run();
    } else {
      editor.chain().focus().deleteSelection().insertContent(newText).run();
    }
    aiBarOpen = false;
  }

  function handleInsertBelow(newText: string) {
    if (!editor) return;
    editor.chain().focus().createParagraphNear().insertContent(newText).run();
    aiBarOpen = false;
  }
</script>

<div
  bind:this={scrollContainer}
  onscroll={handleEditorScroll}
  class="flex-1 min-w-0 max-w-full overflow-x-hidden overflow-y-auto relative flex flex-col items-center"
>
  <!-- Page Cover Image -->
  {#if page.coverImage}
    <div class="page-cover w-full relative group overflow-hidden">
      <img
        src={page.coverImage}
        alt="Page Cover"
        class="w-full h-full object-cover"
      />
      <div class="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition"></div>
      {#if !page.isLocked}
        <div class="absolute bottom-3 right-4 opacity-0 group-hover:opacity-100 transition flex items-center gap-2">
          <button
            onclick={() => (showCoverPicker = true)}
            class="mac-btn compact glass-panel"
          >
            <Icon name="sun-moon" size={13} />
            <span>Change cover</span>
          </button>
          <button
            onclick={() => onUpdatePage({ coverImage: undefined, updatedAt: Date.now() })}
            class="mac-btn compact danger"
            title="Remove cover"
          >
            <Icon name="trash" size={13} />
            <span>Remove</span>
          </button>
        </div>
      {/if}
    </div>
  {/if}

  <!-- Main Canvas Max-Width Container -->
  <div class="editor-canvas w-full px-6 sm:px-12 py-8 flex flex-col">
    <!-- Cover & Icon quick controls -->
    {#if !page.isLocked}
      <div class="flex items-center gap-3 mb-2 opacity-60 hover:opacity-100 transition text-xs text-muted">
        {#if !page.coverImage}
          <button
            onclick={() => (showCoverPicker = true)}
            class="hover:text-white flex items-center gap-1 px-1.5 py-1 rounded hover:bg-white/5 transition"
          >
            <Icon name="sun-moon" size={14} />
            <span>Add cover</span>
          </button>
        {/if}

        <button
          onclick={() => (showEmojiPicker = !showEmojiPicker)}
          class="hover:text-white flex items-center gap-1 px-1.5 py-1 rounded hover:bg-white/5 transition"
        >
          <span>Change icon ({page.icon || '📄'})</span>
        </button>

        <button
          onclick={handleTriggerAI}
          class="text-accent hover:text-purple-300 flex items-center gap-1 px-1.5 py-1 rounded hover:bg-purple-500/10 transition font-medium"
        >
          <Icon name="sparkles" size={14} />
          <span>Muse AI</span>
        </button>
        <button onclick={onOpenComments} class="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-white/5 transition" title="Open page discussion">
          <Icon name="message-square" size={14} />
          <span>Discussion</span>
        </button>
      </div>
    {/if}

    <!-- Page Icon Display -->
    <div class="editor-title-row relative mb-5">
      <button
        onclick={() => (!page.isLocked && (showEmojiPicker = !showEmojiPicker))}
        class="page-icon-button text-5xl hover:scale-105 transition active:scale-95 inline-block select-none {!page.isLocked ? 'cursor-pointer' : 'cursor-default'}"
        title={page.isLocked ? 'Page is locked' : 'Change page icon'}
      >
        {page.icon || '📝'}
      </button>

      <input
        type="text"
        bind:value={title}
        oninput={handleTitleChange}
        placeholder="Untitled"
        disabled={page.isLocked}
        readonly={page.isLocked}
        class="editor-page-title bg-transparent text-white placeholder-neutral-600 focus:outline-none w-full {page.isLocked ? 'cursor-not-allowed opacity-80' : ''}"
      />

      <!-- Emoji Picker Popup with clickOutside -->
      {#if showEmojiPicker && !page.isLocked}
        <div
          class="emoji-picker-panel page-icon-picker absolute left-0 top-full mt-2 z-40 mac-popover rounded-2xl p-3 shadow-2xl animate-scale-in"
          use:clickOutside={() => (showEmojiPicker = false)}
        >
          <IconPicker
            value={page.icon}
            onSelect={(selected) => {
              onUpdatePage({ icon: selected, updatedAt: Date.now() });
              showEmojiPicker = false;
            }}
          />
        </div>
      {/if}
    </div>

    <!-- Cover Picker Dialog -->
    {#if showCoverPicker}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        onclick={() => (showCoverPicker = false)}
      >
        <div
          class="w-full max-w-lg glass-panel rounded-2xl p-5 shadow-2xl text-neutral-200 animate-scale-in"
          onclick={(e) => e.stopPropagation()}
        >
          <h3 class="font-semibold text-sm mb-3 text-white">Choose a themed cover</h3>
          <div class="grid grid-cols-2 gap-3 mb-4">
            {#each PRESET_COVERS as imgUrl, i}
              <button
                onclick={() => {
                  onUpdatePage({ coverImage: imgUrl, updatedAt: Date.now() });
                  showCoverPicker = false;
                }}
                class="h-24 rounded-xl overflow-hidden border border-white/10 hover:border-accent transition group relative"
              >
                <img src={imgUrl} alt="Cover {i}" class="w-full h-full object-cover group-hover:scale-105 transition" />
              </button>
            {/each}
          </div>
          <div class="flex justify-end">
            <button
              onclick={() => (showCoverPicker = false)}
              class="mac-btn"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    {/if}

    <!-- Page Lock & Verification Banners -->
    {#if page.isLocked}
      <div class="page-lock-banner flex items-center justify-between p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 mb-4">
        <div class="flex items-center gap-2">
          <Icon name="lock" size={14} />
          <span>This page is locked to prevent accidental changes.</span>
        </div>
        <button class="mac-btn compact" onclick={() => onUpdatePage({ isLocked: false })}>
          <Icon name="unlock" size={12} /> Unlock
        </button>
      </div>
    {/if}

    {#if page.isVerified && !page.isLocked}
      <div class="page-verified-banner flex items-center justify-between p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 mb-4">
        <div class="flex items-center gap-2">
          <Icon name="shield-check" size={14} />
          <span>Verified by {page.verifiedBy || 'Admin'} • Official Document Standard</span>
        </div>
      </div>
    {/if}

    <!-- Relational Database View (Spec Section 2) -->
    {#if page.pageType === 'database'}
      <DatabaseViewContainer
        {page}
        {customApiKey}
        {onUpdatePage}
        onOpenAutomationModal={onOpenAutomationModal || (() => {})}
        onOpenFormModal={onOpenFormModal || (() => {})}
      />
    {/if}

    <!-- Tiptap Quick Action Mini Toolbar -->
    {#if editor && page.pageType !== 'database' && !page.isLocked}
      <div class="editor-format-toolbar flex items-center gap-1 py-1.5 px-2 bg-white/5 border border-white/10 rounded-xl mb-4 text-neutral-400 text-xs overflow-x-auto shadow-sm">
        <span class="editor-toolbar-label">Format</span>
        <button
          onclick={() => editor?.chain().focus().undo().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          title="Undo (Ctrl+Z)"
          disabled={!editor.can().undo()}
        >
          <Icon name="rotate-ccw" size={14} />
        </button>
        <button
          onclick={() => editor?.chain().focus().redo().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          title="Redo (Ctrl+Shift+Z)"
          disabled={!editor.can().redo()}
        >
          <Icon name="refresh-cw" size={14} />
        </button>

        <div class="editor-toolbar-divider"></div>

        <button
          onclick={() => editor?.chain().focus().toggleBold().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('bold')}
          title="Bold"
        >
          <strong>B</strong>
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleItalic().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('italic')}
          title="Italic"
        >
          <em>I</em>
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleStrike().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('strike')}
          title="Strikethrough"
        >
          <s>S</s>
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleCode().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('code')}
          title="Inline code"
        >
          <Icon name="code" size={14} />
        </button>

        <button
          type="button"
          onclick={() => imageInput?.click()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          title="Insert image"
          aria-label="Insert image"
        >
          <Icon name="image" size={14} />
        </button>
        <button
          type="button"
          onclick={(event) => { event.stopPropagation(); insertMathEquationEditor(); }}
          class="equation-toolbar-button"
          title="Insert LaTeX equation"
          aria-label="Insert LaTeX equation"
        >
          <Icon name="sigma" size={14} />
          <span>Equation</span>
        </button>
        <button
          type="button"
          onclick={(event) => { event.stopPropagation(); insertInlineMathEquationEditor(); }}
          class="equation-toolbar-button inline-equation-button"
          title="Insert inline LaTeX equation"
          aria-label="Insert inline LaTeX equation"
        >
          <span class="inline-equation-glyph" aria-hidden="true"><span>&Sigma;</span><small>x</small></span>
          <span>Inline</span>
        </button>
        <input bind:this={imageInput} class="hidden-file-input" type="file" accept="image/*" onchange={handleImageInput} />

        <div class="w-px h-4 bg-white/10 mx-1"></div>

        <div class="editor-font-family" use:clickOutside={() => (fontFamilyMenuOpen = false)}>
          <button
            bind:this={fontFamilyTriggerElement}
            type="button"
            class="font-family-trigger"
            class:active={fontFamilyMenuOpen}
            title="Font family"
            aria-haspopup="listbox"
            aria-expanded={fontFamilyMenuOpen}
            onclick={() => { fontSizeMenuOpen = false; fontFamilyMenuOpen = !fontFamilyMenuOpen; }}
          >
            <span style:font-family={selectedFontFamily || 'inherit'}>{selectedFontLabel}</span>
            <Icon name="chevron-down" size={9} />
          </button>
          {#if fontFamilyMenuOpen}
            <div
              bind:this={fontFamilyMenuElement}
              class="font-family-dropdown liquid-glass-menu"
              role="listbox"
              tabindex="-1"
              style="top:{fontFamilyMenuPosition.top}px;left:{fontFamilyMenuPosition.left}px;visibility:{fontFamilyMenuPosition.ready ? 'visible' : 'hidden'}"
              onpointerdown={(event) => event.stopPropagation()}
            >
              <div class="font-family-dropdown-title">Font</div>
              {#each FONT_FAMILIES as font}
                <button
                  type="button"
                  role="option"
                  aria-selected={selectedFontFamily === font.value}
                  class:active={selectedFontFamily === font.value}
                  style:font-family={font.value || 'inherit'}
                  onclick={() => applyFontFamily(font.value)}
                >
                  <span>{font.label}</span>{#if selectedFontFamily === font.value}<span class="font-check">✓</span>{/if}
                </button>
              {/each}
            </div>
          {/if}
        </div>

        <!-- Text size popover -->
        <div class="font-size-stepper" use:clickOutside={() => (fontSizeMenuOpen = false)}>
          <button
            bind:this={fontSizeTriggerElement}
            type="button"
            onclick={toggleFontSizeMenu}
            class="mac-font-trigger {fontSizeMenuOpen ? 'active' : ''}"
            title="Text size"
            aria-label="Text size options"
          >
            <span class="mac-font-aa">Aa</span>
            <span class="mac-font-value">{currentFontSize.replace('px', '')}</span>
            <Icon name="chevron-down" size={8} />
          </button>

          {#if fontSizeMenuOpen}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
            <div
              bind:this={fontSizeMenuElement}
              class="mac-dropdown-menu font-size-dropdown mac-font-popover"
              role="menu"
              tabindex="-1"
              style="top: {fontSizeMenuPosition.top}px; left: {fontSizeMenuPosition.left}px; visibility: {fontSizeMenuPosition.ready ? 'visible' : 'hidden'};"
              onclick={(e) => e.stopPropagation()}
            >
              <div class="mac-font-popover-header">
                <div><strong>Text size</strong><span>Selected text</span></div>
                <div class="mac-font-stepper-inline" aria-label="Adjust text size">
                  <button type="button" onclick={decreaseFontSize} title="Smaller text" aria-label="Smaller text">−</button>
                  <output>{currentFontSize.replace('px', '')}</output>
                  <button type="button" onclick={increaseFontSize} title="Larger text" aria-label="Larger text">+</button>
                </div>
              </div>
              <div class="mac-font-slider">
                <span class="slider-a small">A</span>
                <input type="range" min="10" max="48" step="1" value={parseInt(currentFontSize, 10)} oninput={(event) => applyFontSize(`${(event.target as HTMLInputElement).value}px`, false)} aria-label="Text size" />
                <span class="slider-a large">A</span>
              </div>
              <div class="mac-font-presets">
                {#each FONT_SIZE_PRESETS as preset}
                  {@const isActive = currentFontSize === preset.size}
                  <button
                    type="button"
                    class:active={isActive}
                    onclick={() => applyFontSize(preset.size)}
                    title={preset.label}
                  >
                    {preset.size.replace('px', '')}
                  </button>
                {/each}
              </div>
              <button type="button" class="font-size-reset-btn" onclick={resetFontSize}>
                <Icon name="rotate-ccw" size={12} />
                <span>Reset to Automatic</span>
              </button>
            </div>
          {/if}
        </div>

        <div class="w-px h-4 bg-white/10 mx-1"></div>

        <button
          onclick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('heading', { level: 1 })}
          title="Heading 1"
        >
          <Icon name="heading-1" size={14} />
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('heading', { level: 2 })}
          title="Heading 2"
        >
          <Icon name="heading-2" size={14} />
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('heading', { level: 3 })}
          title="Heading 3"
        >
          <Icon name="heading-3" size={14} />
        </button>
        <button
          onclick={() => setLineKind('bullet')}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={isLineKind('bullet')}
          title="Bulleted list"
        >
          <Icon name="list" size={14} />
        </button>
        <button
          onclick={() => setLineKind('ordered')}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={isLineKind('ordered')}
          title="Numbered list"
        >
          <Icon name="list-ordered" size={14} />
        </button>
        <button
          onclick={() => setLineKind('task')}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={isLineKind('task')}
          title="To-do list"
        >
          <Icon name="check-square" size={14} />
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleBlockquote().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('blockquote')}
          title="Quote"
        >
          <Icon name="quote" size={14} />
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleCodeBlock().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('codeBlock')}
          title="Code block"
        >
          <Icon name="code" size={14} />
        </button>
        <button
          onclick={() => editor?.chain().focus().setHorizontalRule().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          title="Divider"
        >
          <Icon name="minus" size={14} />
        </button>

        <div class="w-px h-4 bg-white/10 mx-1"></div>

        <button
          onclick={handleTriggerAI}
          class="ai-action px-2 py-1 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/30 hover:bg-purple-500/30 flex items-center gap-1 font-medium transition text-[11px]"
          title="Open Muse AI"
        >
          <Icon name="sparkles" size={12} className="text-purple-400" />
          <span>Ask AI</span>
        </button>
      </div>
    {/if}

    <!-- Tiptap Rich Editor Body -->
    {#if page.pageType !== 'database'}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="prose max-w-none focus:outline-none min-h-[420px] cursor-text"
        onclick={(e) => {
          jumpCursorToEndOfLineAtCoords(e.clientX, e.clientY);
        }}
      >
        <div bind:this={editorElement}></div>
      </div>
      <div class="editor-bottom-scroll-space" aria-hidden="true"></div>
    {/if}
  </div>

  <!-- Block handle & Block Actions Menu (trailing cursor dynamically) -->
  {#if editor && blockHandleVisible && !page.isLocked}
    <div
      class="editor-block-handle-container"
      role="presentation"
      style="top: {blockHandlePosition.top}px; left: {blockHandlePosition.left}px;"
    >
      <button
        bind:this={blockHandleElement}
        type="button"
        class="editor-block-handle {blockMenuOpen ? 'active' : ''}"
        title="Tùy chọn khối (Nhấp để mở menu)"
        aria-label="Block formatting menu"
        onclick={toggleBlockMenu}
      >
        <Icon name="more-horizontal" size={12} />
      </button>
    </div>
  {/if}

  {#if editor && blockMenuOpen && !page.isLocked}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <div
          bind:this={blockMenuElement}
          class="block-actions-menu mac-dropdown-menu"
          role="menu"
          tabindex="-1"
          style="top: {blockMenuPosition.top}px; left: {blockMenuPosition.left}px; visibility: {blockMenuPosition.ready ? 'visible' : 'hidden'};"
          onclick={(e) => e.stopPropagation()}
          use:clickOutside={() => (blockMenuOpen = false)}
        >
          <div class="menu-group-header">Turn into</div>
          <button class="dropdown-item" onclick={() => turnBlockInto('paragraph')}>
            <Icon name="type" size={13} />
            <span>Text</span>
          </button>
          <button class="dropdown-item" onclick={() => turnBlockInto('heading-1')}>
            <Icon name="heading-1" size={13} />
            <span>Heading 1</span>
          </button>
          <button class="dropdown-item" onclick={() => turnBlockInto('heading-2')}>
            <Icon name="heading-2" size={13} />
            <span>Heading 2</span>
          </button>
          <button class="dropdown-item" onclick={() => turnBlockInto('heading-3')}>
            <Icon name="heading-3" size={13} />
            <span>Heading 3</span>
          </button>
          <button class="dropdown-item" onclick={() => turnBlockInto('bulletList')}>
            <Icon name="list" size={13} />
            <span>Bulleted list</span>
          </button>
          <button class="dropdown-item" onclick={() => turnBlockInto('orderedList')}>
            <Icon name="list-ordered" size={13} />
            <span>Numbered list</span>
          </button>
          <button class="dropdown-item" onclick={() => turnBlockInto('taskList')}>
            <Icon name="check-square" size={13} />
            <span>To-do list</span>
          </button>
          <button class="dropdown-item" onclick={() => turnBlockInto('blockquote')}>
            <Icon name="quote" size={13} />
            <span>Quote</span>
          </button>
          <button class="dropdown-item" onclick={() => turnBlockInto('codeBlock')}>
            <Icon name="code" size={13} />
            <span>Code block</span>
          </button>

          <div class="dropdown-divider"></div>

          <div class="menu-group-header">Actions</div>
          <button class="dropdown-item" onclick={duplicateCurrentBlock}>
            <Icon name="copy" size={13} />
            <span>Duplicate block</span>
          </button>
          <button class="dropdown-item" onclick={copyCurrentBlockText}>
            <Icon name="copy" size={13} />
            <span>Copy text</span>
          </button>
          <button class="dropdown-item" onclick={insertBlockBelow}>
            <Icon name="plus" size={13} />
            <span>Insert below</span>
          </button>
          <button class="dropdown-item" onclick={askAIAboutCurrentBlock}>
            <Icon name="sparkles" size={13} />
            <span>Ask AI about block</span>
          </button>

          <div class="dropdown-divider"></div>

          <button class="dropdown-item danger" onclick={deleteCurrentBlock}>
            <Icon name="trash" size={13} />
            <span>Delete block</span>
          </button>
        </div>
  {/if}

  <!-- Inline AI Prompt Bar (triggered by typing) -->
  {#if false && inlineAIVisible && !aiBarOpen}
    <button
      class="inline-ai-suggestion"
      style="top: {Math.min((typeof window !== 'undefined' ? window.innerHeight : 800) - 42, aiBarPosition.top)}px; left: {Math.min((typeof window !== 'undefined' ? window.innerWidth : 1200) - 150, Math.max(12, aiBarPosition.left))}px;"
      onclick={handleTriggerAI}
    >
      <Icon name="sparkles" size={13} /> Ask Muse AI <span>↵</span>
    </button>
  {/if}

  <!-- Ghost Suggestion Bar (Tab to accept) -->
  {#if false && (ghostSuggestion || ghostStreaming) && !aiBarOpen}
    <button
      class="ai-ghost-suggestion"
      style="top: {Math.min((typeof window !== 'undefined' ? window.innerHeight : 800) - 74, aiBarPosition.top)}px; left: {Math.min((typeof window !== 'undefined' ? window.innerWidth : 1200) - 360, Math.max(12, aiBarPosition.left))}px;"
      onmousedown={(e) => e.preventDefault()}
      onclick={() => {
        if (!ghostSuggestion || !editor) return;
        const suggestion = ghostSuggestion;
        clearGhostSuggestion();
        editor.chain().focus().insertContent(suggestion).run();
      }}
      title="Accept suggestion with Tab"
    >
      <Icon name="sparkles" size={13} />
      <span>{ghostSuggestion || 'Muse is thinking…'}</span>
      {#if ghostSuggestion}
        <kbd>Tab</kbd>
      {/if}
    </button>
  {/if}

  <!-- Slash Command Popup Menu -->
  <SlashMenu
    isOpen={slashMenuOpen}
    position={slashPosition}
    query={slashQuery}
    onInsertBlock={handleInsertBlock}
    onClose={() => (slashMenuOpen = false)}
    onTriggerAI={() => {
      slashMenuOpen = false;
      handleTriggerAI();
    }}
  />

  <!-- Muse AI Floating Toolbar -->
  {#if false}<AIFloatingBar
    isOpen={aiBarOpen}
    selectedText={selectedText}
    contextText={contextBeforeCursor(editor)}
    position={aiBarPosition}
    {customApiKey}
    onReplaceSelection={handleReplaceSelection}
    onInsertBelow={handleInsertBelow}
    onClose={() => (aiBarOpen = false)}
  />{/if}
</div>
