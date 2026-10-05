import React, { useState, useEffect, useRef } from 'react';
import { Search, FileText, ArrowRight, X } from 'lucide-react';
import { Page } from '../types';

interface SearchModalProps {
  isOpen: boolean;
  pages: Page[];
  onSelectPage: (id: string) => void;
  onClose: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  pages,
  onSelectPage,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const activePages = pages.filter(p => !p.isTrash);
  const filtered = activePages.filter(p => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    const titleMatch = p.title.toLowerCase().includes(q);
    const contentMatch = (p.content || '').toLowerCase().includes(q);
    return titleMatch || contentMatch;
  });

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % (filtered.length || 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + (filtered.length || 1)) % (filtered.length || 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filtered[selectedIndex]) {
          onSelectPage(filtered[selectedIndex].id);
          onClose();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedIndex, filtered, onSelectPage, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="search-modal-backdrop fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-100"
      onClick={onClose}
    >
      <div
        className="search-modal-panel w-full max-w-xl bg-white dark:bg-[#222222] border border-[#e9e9e8] dark:border-neutral-700 rounded-xl shadow-2xl overflow-hidden flex flex-col text-[#37352f] dark:text-neutral-100"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#e9e9e8] dark:border-neutral-800">
          <Search className="w-4 h-4 text-[#787774] dark:text-neutral-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search pages by title or content… (Esc to close)"
            className="flex-1 bg-transparent text-sm text-[#37352f] dark:text-neutral-100 placeholder-[#9b9a97] dark:placeholder-neutral-500 focus:outline-none"
          />
          <button onClick={onClose} className="text-[#9b9a97] hover:text-[#37352f] dark:text-neutral-500 dark:hover:text-neutral-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#9b9a97] dark:text-neutral-500">
              No pages match “{query}”
            </div>
          ) : (
            filtered.map((page, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={page.id}
                  onClick={() => {
                    onSelectPage(page.id);
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-lg cursor-pointer text-xs transition ${
                    isSelected
                      ? 'bg-[#efefed] text-[#37352f] font-semibold dark:bg-neutral-800 dark:text-white dark:font-medium'
                      : 'text-[#5f5e5b] hover:bg-[#f7f7f5] dark:text-neutral-300 dark:hover:bg-neutral-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <span className="text-base shrink-0">{page.icon || '📄'}</span>
                    <div className="overflow-hidden">
                      <div className="font-medium truncate">{page.title || 'Untitled'}</div>
                      <div className="text-[10px] text-[#9b9a97] dark:text-neutral-500 truncate">
                        Updated {new Date(page.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <ArrowRight className={`w-3.5 h-3.5 text-[#9b9a97] dark:text-neutral-500 ${isSelected ? 'text-blue-500 dark:text-blue-400 translate-x-0.5' : ''} transition`} />
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[#e9e9e8] dark:border-neutral-800 text-[11px] text-[#787774] dark:text-neutral-500 flex items-center justify-between bg-[#f7f7f5] dark:bg-neutral-900/60">
          <span>Use ↑ ↓ to move, Enter to open</span>
          <span>{filtered.length} result{filtered.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
};
