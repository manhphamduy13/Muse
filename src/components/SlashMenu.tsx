import React, { useEffect, useState, useRef } from 'react';
import {
  Type,
  CheckSquare,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  Minus,
  Sparkles,
} from 'lucide-react';
import { useDismissableLayer } from '../hooks/useDismissableLayer';

export interface SlashActionItem {
  id: string;
  title: string;
  description: string;
  category: 'basic' | 'lists' | 'ai' | 'advanced';
  icon: React.ReactNode;
  keywords: string[];
  execute: () => void;
}

interface SlashMenuProps {
  isOpen: boolean;
  position: { top: number; left: number };
  query: string;
  onSelect: (item: SlashActionItem) => void;
  onClose: () => void;
  onTriggerAI: () => void;
  editor: any;
}

export const SlashMenu: React.FC<SlashMenuProps> = ({
  isOpen,
  position,
  query,
  onSelect,
  onClose,
  onTriggerAI,
  editor,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  useDismissableLayer(menuRef, isOpen, onClose);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const items: SlashActionItem[] = [
    {
      id: 'ai-prompt',
      title: 'Ask Muse AI',
      description: 'Draft, translate, summarize, or continue writing',
      category: 'ai',
      icon: <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      keywords: ['ai', 'copilot', 'viet', 'hoi', 'assistant', 'gpt', 'gemini'],
      execute: () => {
        onTriggerAI();
      },
    },
    {
      id: 'text',
      title: 'Text',
      description: 'A plain paragraph of text',
      category: 'basic',
      icon: <Type className="w-4 h-4 text-[#37352f] dark:text-neutral-300" />,
      keywords: ['text', 'paragraph', 'van ban', 'p'],
      execute: () => {
        editor.chain().focus().setParagraph().run();
      },
    },
    {
      id: 'todo',
      title: 'To-do list',
      description: 'Track work with interactive checkboxes',
      category: 'lists',
      icon: <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      keywords: ['todo', 'task', 'check', 'cong viec', 'nhiem vu'],
      execute: () => {
        editor.chain().focus().toggleTaskList().run();
      },
    },
    {
      id: 'heading-1',
      title: 'Heading 1',
      description: 'A large section heading',
      category: 'basic',
      icon: <Heading1 className="w-4 h-4 text-[#37352f] dark:text-neutral-300" />,
      keywords: ['h1', 'heading1', 'tieu de 1', 'header'],
      execute: () => {
        editor.chain().focus().toggleHeading({ level: 1 }).run();
      },
    },
    {
      id: 'heading-2',
      title: 'Heading 2',
      description: 'A medium section heading',
      category: 'basic',
      icon: <Heading2 className="w-4 h-4 text-[#37352f] dark:text-neutral-300" />,
      keywords: ['h2', 'heading2', 'tieu de 2'],
      execute: () => {
        editor.chain().focus().toggleHeading({ level: 2 }).run();
      },
    },
    {
      id: 'heading-3',
      title: 'Heading 3',
      description: 'A small section heading',
      category: 'basic',
      icon: <Heading3 className="w-4 h-4 text-[#37352f] dark:text-neutral-300" />,
      keywords: ['h3', 'heading3', 'tieu de 3'],
      execute: () => {
        editor.chain().focus().toggleHeading({ level: 3 }).run();
      },
    },
    {
      id: 'bullet-list',
      title: 'Bulleted list',
      description: 'Create a simple unordered list',
      category: 'lists',
      icon: <List className="w-4 h-4 text-[#37352f] dark:text-neutral-300" />,
      keywords: ['bullet', 'ul', 'list', 'cham', 'danh sach'],
      execute: () => {
        editor.chain().focus().toggleBulletList().run();
      },
    },
    {
      id: 'numbered-list',
      title: 'Numbered list',
      description: 'Create an ordered list',
      category: 'lists',
      icon: <ListOrdered className="w-4 h-4 text-[#37352f] dark:text-neutral-300" />,
      keywords: ['ordered', 'ol', 'numbered', 'so', 'thu tu'],
      execute: () => {
        editor.chain().focus().toggleOrderedList().run();
      },
    },
    {
      id: 'quote',
      title: 'Quote',
      description: 'Emphasize a quote or important thought',
      category: 'advanced',
      icon: <Quote className="w-4 h-4 text-amber-500 dark:text-amber-400" />,
      keywords: ['quote', 'trich dan', 'blockquote'],
      execute: () => {
        editor.chain().focus().toggleBlockquote().run();
      },
    },
    {
      id: 'code',
      title: 'Code block',
      description: 'Write code in a monospaced block',
      category: 'advanced',
      icon: <Code className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      keywords: ['code', 'ma', 'snippet', 'lap trinh', 'js', 'python'],
      execute: () => {
        editor.chain().focus().toggleCodeBlock().run();
      },
    },
    {
      id: 'divider',
      title: 'Divider',
      description: 'Visually separate sections',
      category: 'basic',
      icon: <Minus className="w-4 h-4 text-[#787774] dark:text-neutral-400" />,
      keywords: ['hr', 'divider', 'line', 'ke ngang', 'ngan cach'],
      execute: () => {
        editor.chain().focus().setHorizontalRule().run();
      },
    },
  ];

  const filteredItems = items.filter(item => {
    if (!query) return true;
    const cleanQuery = query.toLowerCase().trim();
    return (
      item.title.toLowerCase().includes(cleanQuery) ||
      item.description.toLowerCase().includes(cleanQuery) ||
      item.keywords.some(k => k.includes(cleanQuery))
    );
  });

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % (filteredItems.length || 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + (filteredItems.length || 1)) % (filteredItems.length || 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          onSelect(filteredItems[selectedIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedIndex, filteredItems, onSelect, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={menuRef}
      style={{
        top: `${Math.min(position.top, window.innerHeight - 380)}px`,
        left: `${Math.min(position.left, window.innerWidth - 340)}px`,
      }}
      className="slash-menu-panel fixed z-50 w-76 max-h-88 overflow-y-auto bg-white dark:bg-[#252525] border border-[#e9e9e8] dark:border-neutral-700/80 rounded-xl shadow-2xl p-1.5 text-[#37352f] dark:text-neutral-200 select-none animate-in fade-in zoom-in-95 duration-100"
    >
      <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#9b9a97] dark:text-neutral-400 uppercase">
        {query ? `Results for "/${query}"` : 'Basic blocks & AI'}
      </div>

      {filteredItems.length === 0 ? (
        <div className="px-3 py-4 text-xs text-[#9b9a97] dark:text-neutral-400 text-center">
          No matching blocks
        </div>
      ) : (
        filteredItems.map((item, index) => {
          const isSelected = index === selectedIndex;
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item)}
              onMouseEnter={() => setSelectedIndex(index)}
              className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition ${
                isSelected
                  ? 'bg-[#efefed] text-[#37352f] font-medium dark:bg-neutral-800 dark:text-white'
                  : 'hover:bg-[#f7f7f5] text-[#5f5e5b] dark:text-neutral-300 dark:hover:bg-neutral-800/60'
              } ${item.category === 'ai' ? 'border border-purple-200 bg-purple-50/50 dark:border-purple-500/30 dark:bg-purple-950/20' : ''}`}
            >
              <div className="p-1.5 rounded-md bg-[#f0f0ee] border border-[#e9e9e8] dark:bg-neutral-800/80 dark:border-neutral-700/50 shrink-0">
                {item.icon}
              </div>
              <div className="overflow-hidden">
                <div className="text-xs font-medium truncate flex items-center gap-1.5">
                  <span>{item.title}</span>
                  {item.category === 'ai' && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300 font-semibold">
                      AI
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#787774] dark:text-neutral-400 truncate">{item.description}</div>
              </div>
            </button>
          );
        })
      )}
    </div>
  );
};
