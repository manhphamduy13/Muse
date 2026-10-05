import React, { useEffect, useState, useRef } from 'react';
import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Image as ImageIcon,
  Smile,
  Sparkles,
  Trash2,
  Bold,
  Italic,
  Strikethrough,
  Code,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Undo2,
  Redo2,
  Eraser,
  Minus,
  GripVertical
} from 'lucide-react';
import { Page } from '../types';
import { SlashMenu, SlashActionItem } from './SlashMenu';
import { AIFloatingBar } from './AIFloatingBar';
import { useDismissableLayer } from '../hooks/useDismissableLayer';

interface BlockEditorProps {
  page: Page;
  customApiKey?: string;
  onUpdatePage: (updated: Partial<Page>) => void;
}

const PRESET_COVERS = [
  'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1507842229451-7f01be7fe7ab?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1400&q=80',
];

const PRESET_EMOJIS = ['📝', '🚀', '📚', '💡', '⚡', '🎯', '🛠️', '📅', '🧠', '💼', '🎨', '🌟', '🔍', '📈', '💻', '📌'];

export const BlockEditor: React.FC<BlockEditorProps> = ({
  page,
  customApiKey,
  onUpdatePage,
}) => {
  const [title, setTitle] = useState(page.title);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);

  // Slash Menu State
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [slashPosition, setSlashPosition] = useState({ top: 0, left: 0 });
  const [slashQuery, setSlashQuery] = useState('');
  const [blockHandlePosition, setBlockHandlePosition] = useState({ top: 0, left: 0 });
  const [blockHandleVisible, setBlockHandleVisible] = useState(false);

  // AI Floating Bar State
  const [aiBarOpen, setAiBarOpen] = useState(false);
  const [aiBarPosition, setAiBarPosition] = useState({ top: 0, left: 0 });
  const [selectedText, setSelectedText] = useState('');
  const [inlineAIVisible, setInlineAIVisible] = useState(false);
  const inlineAITimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorUpdateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<Editor | null>(null);

  const titleRef = useRef<HTMLInputElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);
  useDismissableLayer(emojiPickerRef, showEmojiPicker, () => setShowEmojiPicker(false));

  // Sync title when page prop changes
  useEffect(() => {
    setTitle(page.title);
  }, [page.id, page.title]);

  const editor = useEditor({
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
    ],
    content: page.content || '',
    editorProps: {
      attributes: {
        class: 'focus:outline-none min-h-[400px] text-[#37352f] dark:text-[#e6e6e5] text-sm leading-relaxed',
      },
      handleKeyDown: (view, event) => {
        if (event.key === 'Tab') {
          const activeEditor = editorRef.current;
          const itemType = activeEditor?.isActive('taskItem') ? 'taskItem' : activeEditor?.isActive('listItem') ? 'listItem' : null;
          if (itemType) {
            event.preventDefault();
            return event.shiftKey
              ? activeEditor!.chain().focus().liftListItem(itemType).run()
              : activeEditor!.chain().focus().sinkListItem(itemType).run();
          }
        }
        if (event.key === ']') {
          const { from, $from } = view.state.selection;
          const textBeforeCursor = $from.parent.textBetween(0, $from.parentOffset, '\n', '\n');
          if (textBeforeCursor === '[') {
            event.preventDefault();
            view.dispatch(view.state.tr.delete(from - 1, from));
            setTimeout(() => editorRef.current?.chain().focus().toggleTaskList().run(), 0);
            return true;
          }
        }
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const coords = view.coordsAtPos(view.state.selection.from);
          setAiBarPosition({ top: coords.bottom + 10, left: Math.max(18, coords.left - 90) });
          if (inlineAITimer.current) clearTimeout(inlineAITimer.current);
          inlineAITimer.current = setTimeout(() => setInlineAIVisible(true), 520);
        }
        return false;
      },
      handleClick: (view, pos, event) => {
        const coords = view.coordsAtPos(pos);
        if (event.clientX < coords.left - 8) {
          setSlashPosition({ top: coords.bottom + 8, left: Math.max(12, coords.left - 12) });
          setSlashQuery(''); setSlashMenuOpen(true); return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      if (editorUpdateTimer.current) clearTimeout(editorUpdateTimer.current);
      editorUpdateTimer.current = setTimeout(() => {
        onUpdatePage({ content: editor.getHTML(), updatedAt: Date.now() });
        editorUpdateTimer.current = null;
      }, 90);

      // Check for slash menu typing
      const { selection } = editor.state;
      const { $from } = selection;
      const currentLineText = $from.parent.textBetween(0, $from.parentOffset, '\n', '\n');

      const slashIndex = currentLineText.lastIndexOf('/');
      if (slashIndex !== -1 && (slashIndex === 0 || currentLineText[slashIndex - 1] === ' ')) {
        const query = currentLineText.slice(slashIndex + 1);
        if (!query.includes(' ')) {
          // Calculate caret position
          const coords = editor.view.coordsAtPos(selection.from);
          setSlashPosition({ top: coords.bottom + 8, left: coords.left });
          setSlashQuery(query);
          setSlashMenuOpen(true);
          return;
        }
      }
      setSlashMenuOpen(false);
    },
    onSelectionUpdate: ({ editor }) => {
      const { from, to } = editor.state.selection;
      const blockCoords = editor.view.coordsAtPos(from);
      setBlockHandlePosition({ top: blockCoords.top, left: Math.max(10, blockCoords.left - 30) });
      setBlockHandleVisible(true);
      if (from !== to) {
        const text = editor.state.doc.textBetween(from, to, ' ');
        if (text.trim().length > 0) {
          setSelectedText(text);
          const coords = editor.view.coordsAtPos(to);
          setAiBarPosition({ top: coords.bottom + 12, left: Math.max(10, coords.left - 100) });
        }
      }
    },
  });
  editorRef.current = editor;

  // Re-sync editor content when switching pages
  useEffect(() => {
    if (editor && page.content !== editor.getHTML()) {
      editor.commands.setContent(page.content || '');
    }
  }, [page.id, editor]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTitle(val);
    onUpdatePage({ title: val, updatedAt: Date.now() });
  };

  const handleSelectSlashItem = (item: SlashActionItem) => {
    if (!editor) return;

    // Delete the slash trigger text
    const { selection } = editor.state;
    const { $from } = selection;
    const currentLineText = $from.parent.textBetween(0, $from.parentOffset, '\n', '\n');
    const slashIndex = currentLineText.lastIndexOf('/');

    if (slashIndex !== -1) {
      const startPos = $from.pos - (currentLineText.length - slashIndex);
      editor.chain().focus().deleteRange({ from: startPos, to: $from.pos }).run();
    }

    item.execute();
    setSlashMenuOpen(false);
  };

  const handleTriggerAI = () => {
    if (!editor) return;
    if (aiBarOpen) { setAiBarOpen(false); return; }
    const coords = editor.view.coordsAtPos(editor.state.selection.from);
    setAiBarPosition({ top: coords.bottom + 10, left: Math.max(20, coords.left - 120) });
    setSelectedText(editor.state.selection.empty ? '' : editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to));
    setAiBarOpen(true);
    setInlineAIVisible(false);
  };

  const handleReplaceSelection = (newText: string) => {
    if (!editor) return;
    if (editor.state.selection.empty) {
      editor.chain().focus().insertContent(newText).run();
    } else {
      editor.chain().focus().deleteSelection().insertContent(newText).run();
    }
    setAiBarOpen(false);
  };

  const handleInsertBelow = (newText: string) => {
    if (!editor) return;
    editor.chain().focus().createParagraphNear().insertContent(newText).run();
    setAiBarOpen(false);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-white dark:bg-[#191919] relative flex flex-col items-center transition-colors">
      {/* Page Cover Image */}
      {page.coverImage && (
        <div className="page-cover w-full h-44 sm:h-52 relative group overflow-hidden">
          <img
            src={page.coverImage}
            alt="Page Cover"
            className="w-full h-full object-cover"
            onError={event => { event.currentTarget.style.display = 'none'; }}
          />
          <div className="absolute inset-0 bg-black/10 dark:bg-black/30 group-hover:bg-black/30 transition" />
          <div className="absolute bottom-3 right-4 opacity-0 group-hover:opacity-100 transition flex items-center gap-2">
            <button
              onClick={() => setShowCoverPicker(true)}
              className="px-2.5 py-1 text-xs rounded-md bg-white/90 hover:bg-white text-[#37352f] dark:bg-neutral-900/80 dark:hover:bg-neutral-900 dark:text-neutral-200 border border-[#e9e9e8] dark:border-neutral-700 backdrop-blur-xs flex items-center gap-1.5 transition shadow-xs"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Change cover</span>
            </button>
            <button
              onClick={() => onUpdatePage({ coverImage: undefined, updatedAt: Date.now() })}
              className="px-2.5 py-1 text-xs rounded-md bg-white/90 hover:bg-rose-50 text-rose-600 dark:bg-neutral-900/80 dark:hover:bg-rose-900/80 dark:text-rose-300 border border-[#e9e9e8] dark:border-neutral-700 backdrop-blur-xs flex items-center gap-1.5 transition shadow-xs"
              title="Remove cover"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Canvas Max-Width Container */}
      <div className="w-full max-w-3xl px-6 sm:px-12 py-8 flex flex-col">
        {/* Cover & Icon quick controls (if not present) */}
        <div className="flex items-center gap-3 mb-2 opacity-60 hover:opacity-100 transition text-xs text-[#787774] dark:text-neutral-400">
          {!page.coverImage && (
            <button
              onClick={() => setShowCoverPicker(true)}
              className="hover:text-[#37352f] dark:hover:text-neutral-200 flex items-center gap-1 px-1.5 py-1 rounded hover:bg-[#efefed] dark:hover:bg-neutral-800 transition"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Add cover</span>
            </button>
          )}

          <button
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            className="hover:text-[#37352f] dark:hover:text-neutral-200 flex items-center gap-1 px-1.5 py-1 rounded hover:bg-[#efefed] dark:hover:bg-neutral-800 transition"
          >
            <Smile className="w-3.5 h-3.5" />
            <span>Change icon ({page.icon})</span>
          </button>

          <button
            onClick={handleTriggerAI}
            className="text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 flex items-center gap-1 px-1.5 py-1 rounded hover:bg-purple-50 dark:hover:bg-purple-950/40 transition font-medium"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Muse AI</span>
          </button>
        </div>

        {/* Page Icon Display */}
        <div className="editor-title-row relative mb-5" ref={emojiPickerRef}>
          <button
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            className="page-icon-button text-5xl hover:scale-105 transition active:scale-95 inline-block select-none"
            title="Change page icon"
          >
            {page.icon || '📝'}
          </button>

          <input
            ref={titleRef}
            type="text"
            value={title}
            onChange={handleTitleChange}
            placeholder="Untitled"
            className="editor-page-title bg-transparent text-[#37352f] dark:text-neutral-100 placeholder-[#b7b5b0] dark:placeholder-neutral-600 focus:outline-none w-full"
          />

          {/* Emoji Picker Popup */}
          {showEmojiPicker && (
            <div
              className="emoji-picker-panel absolute left-0 top-full mt-2 z-40 bg-white dark:bg-[#252525] border border-[#e9e9e8] dark:border-neutral-700 rounded-xl p-3 shadow-2xl w-64 grid grid-cols-4 gap-2 text-2xl animate-in fade-in"
              onClick={e => e.stopPropagation()}
            >
              {PRESET_EMOJIS.map(emoji => (
                <button
                  key={emoji}
                  onClick={() => {
                    onUpdatePage({ icon: emoji, updatedAt: Date.now() });
                    setShowEmojiPicker(false);
                  }}
                  className="w-12 h-12 flex items-center justify-center rounded-lg hover:bg-[#efefed] dark:hover:bg-neutral-700/80 transition hover:scale-110"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cover Picker Dialog */}
        {showCoverPicker && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            onClick={() => setShowCoverPicker(false)}
          >
            <div
              className="w-full max-w-lg bg-white dark:bg-[#252525] border border-[#e9e9e8] dark:border-neutral-700 rounded-xl p-5 shadow-2xl text-[#37352f] dark:text-neutral-200"
              onClick={e => e.stopPropagation()}
            >
              <h3 className="font-semibold text-sm mb-3 text-[#37352f] dark:text-white">Choose a themed cover</h3>
              <div className="grid grid-cols-2 gap-3 mb-4">
                {PRESET_COVERS.map((imgUrl, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      onUpdatePage({ coverImage: imgUrl, updatedAt: Date.now() });
                      setShowCoverPicker(false);
                    }}
                    className="h-24 rounded-lg overflow-hidden border border-[#e9e9e8] dark:border-neutral-700 hover:border-blue-500 transition group relative"
                  >
                    <img src={imgUrl} alt="Preset Cover" className="w-full h-full object-cover group-hover:scale-105 transition" />
                  </button>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => setShowCoverPicker(false)}
                  className="px-3 py-1.5 text-xs bg-[#efefed] hover:bg-[#e4e4e0] dark:bg-neutral-800 dark:hover:bg-neutral-700 rounded-lg text-[#37352f] dark:text-neutral-300"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tiptap Quick Action Mini Toolbar */}
        {editor && (
          <div className="editor-format-toolbar flex items-center gap-1 py-1.5 px-2 bg-[#f7f7f5] dark:bg-[#202020] border border-[#e9e9e8] dark:border-neutral-800 rounded-lg mb-4 text-[#5f5e5b] dark:text-neutral-400 text-xs overflow-x-auto shadow-xs">
            <button
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('bold') ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="Bold (Ctrl+B)"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('italic') ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="Italic (Ctrl+I)"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => editor.chain().focus().toggleStrike().run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('strike') ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => editor.chain().focus().toggleCode().run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('code') ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="Inline code"
            >
              <Code className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-[#e9e9e8] dark:bg-neutral-700 mx-1" />
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('heading', { level: 1 }) ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="Heading 1"
            >
              <Heading1 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('heading', { level: 2 }) ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="Heading 2"
            >
              <Heading2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('bulletList') ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="Bulleted list"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => editor.chain().focus().toggleOrderedList().run()} className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('orderedList') ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`} title="Numbered list"><ListOrdered className="w-3.5 h-3.5" /></button>
            <button
              onClick={() => editor.chain().focus().toggleTaskList().run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('taskList') ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="To-do list"
            >
              <CheckSquare className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              className={`p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 ${editor.isActive('blockquote') ? 'bg-[#e3e2e0] text-[#37352f] dark:bg-neutral-700 dark:text-white' : ''}`}
              title="Quote"
            >
              <Quote className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => editor.chain().focus().setHorizontalRule().run()} className="p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700" title="Divider"><Minus className="w-3.5 h-3.5" /></button>
            <button onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()} className="p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700" title="Clear formatting"><Eraser className="w-3.5 h-3.5" /></button>
            <button onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} className="p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 disabled:opacity-30" title="Undo"><Undo2 className="w-3.5 h-3.5" /></button>
            <button onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} className="p-1.5 rounded hover:bg-[#efefed] dark:hover:bg-neutral-700 disabled:opacity-30" title="Redo"><Redo2 className="w-3.5 h-3.5" /></button>
            <div className="w-px h-4 bg-[#e9e9e8] dark:bg-neutral-700 mx-1" />
            <button
              onClick={handleTriggerAI}
              className="ai-action px-2 py-1 rounded bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 dark:bg-purple-900/40 dark:text-purple-300 dark:hover:bg-purple-900/70 dark:border-purple-700/50 flex items-center gap-1 font-medium transition text-[11px]"
              title="Open Muse AI"
            >
              <Sparkles className="w-3 h-3 text-purple-600 dark:text-purple-400" />
              <span>Ask AI</span>
            </button>
          </div>
        )}

        {/* Tiptap Rich Editor Body */}
        <div className="prose max-w-none focus:outline-none">
          <EditorContent editor={editor} />
        </div>
      </div>

      {editor && blockHandleVisible && (
        <button
          className="editor-block-handle"
          style={{ top: `${Math.min(window.innerHeight - 38, blockHandlePosition.top)}px`, left: `${blockHandlePosition.left}px` }}
          title="Block actions"
          aria-label="Open block formatting menu"
          onMouseDown={event => event.preventDefault()}
          onClick={() => {
            const coords = editor.view.coordsAtPos(editor.state.selection.from);
            setSlashPosition({ top: coords.bottom + 7, left: Math.max(12, coords.left - 26) });
            setSlashQuery('');
            setSlashMenuOpen(open => !open);
          }}
        ><GripVertical size={16}/></button>
      )}

      {inlineAIVisible && !aiBarOpen && <button className="inline-ai-suggestion" style={{ top: `${Math.min(window.innerHeight - 42, aiBarPosition.top)}px`, left: `${Math.min(window.innerWidth - 150, Math.max(12, aiBarPosition.left))}px` }} onClick={handleTriggerAI}><Sparkles size={13}/> Ask Muse AI <span>↵</span></button>}

      {/* Slash Command Popup Menu */}
      <SlashMenu
        isOpen={slashMenuOpen}
        position={slashPosition}
        query={slashQuery}
        editor={editor}
        onSelect={handleSelectSlashItem}
        onClose={() => setSlashMenuOpen(false)}
        onTriggerAI={() => {
          setSlashMenuOpen(false);
          handleTriggerAI();
        }}
      />

      {/* Muse AI Floating Toolbar */}
      <AIFloatingBar
        isOpen={aiBarOpen}
        selectedText={selectedText}
        position={aiBarPosition}
        customApiKey={customApiKey}
        onReplaceSelection={handleReplaceSelection}
        onInsertBelow={handleInsertBelow}
        onClose={() => setAiBarOpen(false)}
      />
    </div>
  );
};
