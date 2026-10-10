<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { Editor } from '@tiptap/core';
  import StarterKit from '@tiptap/starter-kit';
  import TaskList from '@tiptap/extension-task-list';
  import TaskItem from '@tiptap/extension-task-item';
  import Placeholder from '@tiptap/extension-placeholder';
  import type { Page } from '../types';
  import Icon from './Icon.svelte';
  import SlashMenu from './SlashMenu.svelte';
  import AIFloatingBar from './AIFloatingBar.svelte';
  import DatabaseViewContainer from './database/DatabaseViewContainer.svelte';
  import { streamAIResponse } from '../lib/aiStream';
  import { clickOutside } from '../lib/clickOutside';
  import { FontSize } from '../lib/fontSizeExtension';
  import { TextSelection } from 'prosemirror-state';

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

  const PRESET_EMOJIS = ['📝', '🚀', '📚', '💡', '⚡', '🎯', '🛠️', '📅', '🧠', '💼', '🎨', '🌟', '🔍', '📈', '💻', '📌'];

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
  let draggedBlockPos: number | null = null;
  let scrollContainer = $state<HTMLDivElement | null>(null);

  // Font Size Control State
  let fontSizeMenuOpen = $state(false);
  let fontSizeTriggerElement = $state<HTMLButtonElement | null>(null);
  let fontSizeMenuElement = $state<HTMLDivElement | null>(null);
  let fontSizeMenuPosition = $state({ top: 0, left: 0, ready: false });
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
    if (!blockMenuOpen || !blockHandleElement) {
      if (blockMenuPosition.ready) blockMenuPosition = { ...blockMenuPosition, ready: false };
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (!blockHandleElement || !blockMenuElement) return;
      const anchor = blockHandleElement.getBoundingClientRect();
      const menu = blockMenuElement.getBoundingClientRect();
      const margin = 10;
      const gap = 6;
      let left = anchor.left;
      let top = anchor.bottom + gap;
      if (left + menu.width > window.innerWidth - margin) left = window.innerWidth - menu.width - margin;
      if (top + menu.height > window.innerHeight - margin) top = anchor.top - menu.height - gap;
      blockMenuPosition = {
        top: Math.max(margin, Math.min(top, window.innerHeight - menu.height - margin)) - anchor.top,
        left: Math.max(margin, Math.min(left, window.innerWidth - menu.width - margin)) - anchor.left,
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

    // Clamp X to ensure posAtCoords finds the line at clientY
    const clampedX = Math.max(domRect.left + 4, Math.min(clientX, domRect.right - 12));
    const hit = view.posAtCoords({ left: clampedX, top: clientY });
    if (!hit || hit.pos === null) return false;

    const doc = view.state.doc;
    const pos = Math.min(hit.pos, doc.content.size);
    const resolvedPos = doc.resolve(pos);

    if (!resolvedPos.parent || !resolvedPos.parent.isTextblock) {
      return false;
    }

    const blockStart = resolvedPos.start(resolvedPos.depth);
    const blockEnd = resolvedPos.end(resolvedPos.depth);

    if (blockStart === blockEnd) {
      const tr = view.state.tr.setSelection(TextSelection.create(doc, blockEnd));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      setTimeout(updateBlockHandlePosition, 0);
      return true;
    }

    const baseCoords = view.coordsAtPos(pos);
    const lineTop = baseCoords.top;
    const lineBottom = baseCoords.bottom;
    const halfLineHeight = (lineBottom - lineTop) * 0.5;

    // Walk forward to find visual line end (either wrapping point or block end)
    let endOfVisualLine = pos;
    while (endOfVisualLine < blockEnd) {
      const nextCoords = view.coordsAtPos(endOfVisualLine + 1);
      if (nextCoords.top > lineTop + halfLineHeight) {
        break;
      }
      endOfVisualLine++;
    }

    const lineEndCoords = view.coordsAtPos(endOfVisualLine);

    // If clicked to the right of text on this line
    if (clientX >= lineEndCoords.left - 4) {
      const tr = view.state.tr.setSelection(TextSelection.create(doc, endOfVisualLine));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      setTimeout(updateBlockHandlePosition, 0);
      return true;
    }

    return false;
  }

  function toggleBlockMenu(e: MouseEvent) {
    e.stopPropagation();
    if (!blockMenuOpen) {
      blockMenuPosition = { top: 0, left: 0, ready: false };
      fontSizeMenuOpen = false;
    }
    blockMenuOpen = !blockMenuOpen;
  }

  function turnBlockInto(type: string) {
    if (!editor) return;
    blockMenuOpen = false;
    if (type === 'paragraph') editor.chain().focus().setParagraph().run();
    else if (type === 'heading-1') editor.chain().focus().toggleHeading({ level: 1 }).run();
    else if (type === 'heading-2') editor.chain().focus().toggleHeading({ level: 2 }).run();
    else if (type === 'heading-3') editor.chain().focus().toggleHeading({ level: 3 }).run();
    else if (type === 'bulletList') editor.chain().focus().toggleBulletList().run();
    else if (type === 'orderedList') editor.chain().focus().toggleOrderedList().run();
    else if (type === 'taskList') editor.chain().focus().toggleTaskList().run();
    else if (type === 'blockquote') editor.chain().focus().toggleBlockquote().run();
    else if (type === 'codeBlock') editor.chain().focus().toggleCodeBlock().run();
  }

  function duplicateCurrentBlock() {
    if (!editor) return;
    blockMenuOpen = false;
    const { selection } = editor.state;
    const resolved = selection.$from;
    const startPos = resolved.depth > 0 ? resolved.before(1) : 0;
    const node = editor.state.doc.nodeAt(startPos);
    if (!node) return;
    const endPos = startPos + node.nodeSize;
    editor.chain().focus().insertContentAt(endPos, node.toJSON()).run();
  }

  function deleteCurrentBlock() {
    if (!editor) return;
    blockMenuOpen = false;
    const { selection } = editor.state;
    const resolved = selection.$from;
    const startPos = resolved.depth > 0 ? resolved.before(1) : 0;
    const node = editor.state.doc.nodeAt(startPos);
    if (!node) return;
    editor.chain().focus().deleteRange({ from: startPos, to: startPos + node.nodeSize }).run();
  }

  function copyCurrentBlockText() {
    if (!editor) return;
    blockMenuOpen = false;
    const { selection } = editor.state;
    const resolved = selection.$from;
    const startPos = resolved.depth > 0 ? resolved.before(1) : 0;
    const node = editor.state.doc.nodeAt(startPos);
    if (!node) return;
    void navigator.clipboard?.writeText(node.textContent || '');
  }

  function insertBlockBelow() {
    if (!editor) return;
    blockMenuOpen = false;
    const { selection } = editor.state;
    const resolved = selection.$from;
    const startPos = resolved.depth > 0 ? resolved.before(1) : 0;
    const node = editor.state.doc.nodeAt(startPos);
    const endPos = node ? startPos + node.nodeSize : selection.to;
    editor.chain().focus().insertContentAt(endPos, { type: 'paragraph' }).run();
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

  $effect(() => {
    if (page) {
      title = page.title;
    }
  });

  // Watch page content change or page switch
  $effect(() => {
    if (editor && page && page.pageType !== 'database') {
      const currentHtml = editor.getHTML();
      if (page.content !== undefined && page.content !== currentHtml) {
        editor.commands.setContent(page.content || '');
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

  function contextBeforeCursor(activeEditor: Editor) {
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
      onHistoryChange(editor.can().undo(), editor.can().redo());
    };
    const handleGlobalScroll = () => {
      updateBlockHandlePosition();
    };
    window.addEventListener('muse:editor-command', runHistoryCommand);
    window.addEventListener('resize', handleGlobalScroll);
    window.addEventListener('scroll', handleGlobalScroll, true);
    return () => {
      window.removeEventListener('muse:editor-command', runHistoryCommand);
      window.removeEventListener('resize', handleGlobalScroll);
      window.removeEventListener('scroll', handleGlobalScroll, true);
    };
  });

  onDestroy(() => {
    if (inlineAITimer) clearTimeout(inlineAITimer);
    if (editorUpdateTimer) clearTimeout(editorUpdateTimer);
    clearGhostSuggestion();
    editor?.destroy();
  });

  function initEditor() {
    if (!editorElement) return;
    editor?.destroy();

    editor = new Editor({
      element: editorElement,
      extensions: [
        StarterKit.configure({
          heading: {
            levels: [1, 2, 3],
          },
        }),
        TaskList,
        TaskItem.configure({
          nested: true,
        }),
        Placeholder.configure({
          placeholder: "Type '/' for blocks, or select text to ask Muse AI…",
        }),
        FontSize,
      ],
      content: page.content || '',
      editable: !page.isLocked,
      editorProps: {
        attributes: {
          class: 'focus:outline-none min-h-[400px] text-neutral-100 text-sm leading-relaxed',
        },
        handleKeyDown: (view, event) => {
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
          if (event.key === 'Tab') {
            const itemType = editor?.isActive('taskItem')
              ? 'taskItem'
              : editor?.isActive('listItem')
              ? 'listItem'
              : null;
            if (itemType) {
              event.preventDefault();
              return event.shiftKey
                ? editor!.chain().focus().liftListItem(itemType).run()
                : editor!.chain().focus().sinkListItem(itemType).run();
            }
          }
          if (event.key === ']') {
            const { from } = view.state.selection;
            const selFrom = view.state.selection.$from;
            const textBeforeCursor = selFrom.parent.textBetween(0, selFrom.parentOffset, '\n', '\n');
            if (textBeforeCursor === '[') {
              event.preventDefault();
              view.dispatch(view.state.tr.delete(from - 1, from));
              setTimeout(() => editor?.chain().focus().toggleTaskList().run(), 0);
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
        handleClick: (_view, _pos, event) => {
          if (jumpCursorToEndOfLineAtCoords(event.clientX, event.clientY)) {
            return true;
          }
          return false;
        },
        handleDrop: (view, event) => {
          if (draggedBlockPos === null || !event.dataTransfer?.types.includes('application/x-muse-block')) return false;
          const coordinates = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (!coordinates) return true;
          const sourceNode = view.state.doc.nodeAt(draggedBlockPos);
          if (!sourceNode) return true;
          const resolved = view.state.doc.resolve(Math.min(coordinates.pos, view.state.doc.content.size));
          const targetPos = resolved.depth > 0 ? resolved.before(1) : coordinates.pos;
          if (targetPos === draggedBlockPos) return true;
          const transaction = view.state.tr.delete(draggedBlockPos, draggedBlockPos + sourceNode.nodeSize);
          const insertPos = targetPos > draggedBlockPos ? Math.max(0, targetPos - sourceNode.nodeSize) : targetPos;
          transaction.insert(Math.min(insertPos, transaction.doc.content.size), sourceNode);
          view.dispatch(transaction.scrollIntoView());
          draggedBlockPos = null;
          return true;
        },
      },
      onUpdate: ({ editor: activeEditor }) => {
        if (editorUpdateTimer) clearTimeout(editorUpdateTimer);
        editorUpdateTimer = setTimeout(() => {
          onUpdatePage({ content: activeEditor.getHTML(), updatedAt: Date.now() });
          editorUpdateTimer = null;
        }, 90);

        onHistoryChange(activeEditor.can().undo(), activeEditor.can().redo());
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
    const resolvedFrom = editor.state.selection.$from;
    const position = resolvedFrom.depth > 0 ? resolvedFrom.before(1) : 0;
    const node = editor.state.doc.nodeAt(position);
    if (!node) return;
    draggedBlockPos = position;
    event.dataTransfer?.setData('application/x-muse-block', node.type.name);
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
    else if (blockType === 'todo') editor.chain().focus().toggleTaskList().run();
    else if (blockType === 'bullet-list') editor.chain().focus().toggleBulletList().run();
    else if (blockType === 'numbered-list') editor.chain().focus().toggleOrderedList().run();
    else if (blockType === 'callout') {
      editor.chain().focus().insertContent(
        `<div data-type="callout" class="notion-callout"><span class="callout-icon">💡</span><div class="callout-body"><strong>Highlight:</strong> Type your key note or insight here.</div></div><p></p>`
      ).run();
    } else if (blockType === 'toggle') {
      editor.chain().focus().insertContent(
        `<details class="notion-toggle"><summary>Toggle title (click to expand)</summary><p>Hidden details and notes inside…</p></details><p></p>`
      ).run();
    } else if (blockType === 'math') {
      editor.chain().focus().insertContent(
        `<div class="notion-math"><code>E = mc^2 \\quad \\text{or} \\quad \\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}</code></div><p></p>`
      ).run();
    } else if (blockType === 'mermaid') {
      editor.chain().focus().insertContent(
        `<div class="notion-mermaid"><div class="mermaid-badge">📊 Mermaid Diagram</div><pre class="mermaid-code">graph TD;\n  Client[macOS UI] -->|IPC &lt; 1ms| Rust[Rust Backend];\n  Rust --> SQLite[(Local SQLite)];\n  Rust --> Cloud[(Google Drive)];</pre></div><p></p>`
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
  onscroll={updateBlockHandlePosition}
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
          class="emoji-picker-panel absolute left-0 top-full mt-2 z-40 mac-popover rounded-2xl p-3 shadow-2xl w-64 grid grid-cols-4 gap-2 text-2xl animate-scale-in"
          use:clickOutside={() => (showEmojiPicker = false)}
        >
          {#each PRESET_EMOJIS as emoji}
            <button
              onclick={() => {
                onUpdatePage({ icon: emoji, updatedAt: Date.now() });
                showEmojiPicker = false;
              }}
              class="w-12 h-12 flex items-center justify-center rounded-xl hover:bg-white/10 transition hover:scale-110"
            >
              {emoji}
            </button>
          {/each}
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

        <div class="w-px h-4 bg-white/10 mx-1"></div>

        <!-- macOS-style text size popover -->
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
          onclick={() => editor?.chain().focus().toggleBulletList().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('bulletList')}
          title="Bulleted list"
        >
          <Icon name="list" size={14} />
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleOrderedList().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('orderedList')}
          title="Numbered list"
        >
          <Icon name="list-ordered" size={14} />
        </button>
        <button
          onclick={() => editor?.chain().focus().toggleTaskList().run()}
          class="p-1.5 rounded-lg hover:bg-white/10 text-neutral-200"
          class:active={editor.isActive('taskList')}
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

      {#if blockMenuOpen}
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
          <button class="dropdown-item" onclick={handleTriggerAI}>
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
    contextText={editor ? contextBeforeCursor(editor) : ''}
    position={aiBarPosition}
    {customApiKey}
    onReplaceSelection={handleReplaceSelection}
    onInsertBelow={handleInsertBelow}
    onClose={() => (aiBarOpen = false)}
  />{/if}
</div>
