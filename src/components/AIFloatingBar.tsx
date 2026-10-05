import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Send,
  Check,
  ArrowDownToLine,
  RotateCcw,
  X,
  Languages,
  PenTool,
  SlidersHorizontal,
  StopCircle,
  Copy
} from 'lucide-react';
import { streamAIResponse } from '../lib/aiStream';
import { useDismissableLayer } from '../hooks/useDismissableLayer';

interface AIFloatingBarProps {
  isOpen: boolean;
  selectedText: string;
  position: { top: number; left: number };
  customApiKey?: string;
  onReplaceSelection: (newText: string) => void;
  onInsertBelow: (newText: string) => void;
  onClose: () => void;
}

export const AIFloatingBar: React.FC<AIFloatingBarProps> = ({
  isOpen,
  selectedText,
  position,
  customApiKey,
  onReplaceSelection,
  onInsertBelow,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useDismissableLayer(panelRef, isOpen, onClose);
  const [prompt, setPrompt] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [generatedText, setGeneratedText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [currentAction, setCurrentAction] = useState<string>('custom');
  const cancelStreamRef = useRef<(() => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setGeneratedText('');
      setError(null);
      setIsStreaming(false);
      setPrompt('');
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    } else {
      if (cancelStreamRef.current) {
        cancelStreamRef.current();
      }
    }
  }, [isOpen]);

  const executeAction = (action: any, extraParams: { tone?: string; language?: string; customPrompt?: string } = {}) => {
    if (isStreaming) {
      cancelStreamRef.current?.();
    }

    setIsStreaming(true);
    setError(null);
    setGeneratedText('');
    setCurrentAction(action);

    cancelStreamRef.current = streamAIResponse({
      action,
      prompt: extraParams.customPrompt || prompt,
      context: selectedText,
      tone: extraParams.tone,
      language: extraParams.language,
      customApiKey,
      onChunk: (_chunk, accumulated) => {
        setGeneratedText(accumulated);
      },
      onDone: (full) => {
        setIsStreaming(false);
        setGeneratedText(full);
      },
      onError: (err) => {
        setIsStreaming(false);
        setError(err.message || 'The AI request failed.');
      },
    });
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    executeAction('custom', { customPrompt: prompt });
  };

  if (!isOpen) return null;

  return (
    <div
      ref={panelRef}
      style={{
        top: `${Math.max(12, Math.min(position.top, window.innerHeight - 520))}px`,
        left: `${Math.max(12, Math.min(position.left, window.innerWidth - 492))}px`,
      }}
      className="ai-floating-panel fixed z-50 w-[460px] bg-white dark:bg-[#222222] border border-purple-400 dark:border-purple-500/40 rounded-xl shadow-2xl overflow-hidden text-[#37352f] dark:text-neutral-200 animate-in fade-in zoom-in-95 duration-150 backdrop-blur-md"
    >
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-gradient-to-r from-purple-50 to-blue-50 dark:from-purple-900/30 dark:to-blue-900/20 border-b border-purple-100 dark:border-neutral-700/60 text-xs">
        <div className="flex items-center gap-1.5 font-medium text-purple-700 dark:text-purple-300">
          <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
          <span>Muse AI</span>
        </div>
        <div className="flex items-center gap-2">
          {selectedText && (
            <span className="text-[10px] text-[#787774] dark:text-neutral-400 truncate max-w-[150px]">
              "{selectedText.slice(0, 25)}..."
            </span>
          )}
          <button
            onClick={onClose}
            className="text-[#787774] dark:text-neutral-400 hover:text-[#37352f] dark:hover:text-white p-0.5 rounded hover:bg-neutral-200/50 dark:hover:bg-neutral-800 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quick Action Chips */}
      {!generatedText && !isStreaming && (
        <div className="p-2.5 flex flex-wrap gap-1.5 border-b border-[#e9e9e8] dark:border-neutral-800 text-xs">
          <button
            type="button"
            onClick={() => executeAction('continue')}
            className="px-2.5 py-1 rounded-md bg-[#f7f7f5] hover:bg-purple-100 hover:text-purple-800 text-[#5f5e5b] dark:bg-neutral-800 dark:hover:bg-purple-900/40 dark:hover:text-purple-300 dark:text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-[#e9e9e8] dark:border-neutral-700/50"
          >
            <PenTool className="w-3 h-3 text-purple-600 dark:text-purple-400" />
            <span>Continue writing</span>
          </button>

          <button
            type="button"
            onClick={() => executeAction('summarize')}
            className="px-2.5 py-1 rounded-md bg-[#f7f7f5] hover:bg-blue-100 hover:text-blue-800 text-[#5f5e5b] dark:bg-neutral-800 dark:hover:bg-blue-900/40 dark:hover:text-blue-300 dark:text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-[#e9e9e8] dark:border-neutral-700/50"
          >
            <span>📝 Summarize</span>
          </button>

          <button
            type="button"
            onClick={() => executeAction('improve')}
            className="px-2.5 py-1 rounded-md bg-[#f7f7f5] hover:bg-emerald-100 hover:text-emerald-800 text-[#5f5e5b] dark:bg-neutral-800 dark:hover:bg-emerald-900/40 dark:hover:text-emerald-300 dark:text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-[#e9e9e8] dark:border-neutral-700/50"
          >
            <span>✨ Improve writing</span>
          </button>

          <button
            type="button"
            onClick={() => executeAction('fix_spelling')}
            className="px-2.5 py-1 rounded-md bg-[#f7f7f5] hover:bg-amber-100 hover:text-amber-800 text-[#5f5e5b] dark:bg-neutral-800 dark:hover:bg-neutral-700 dark:text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-[#e9e9e8] dark:border-neutral-700/50"
          >
            <span>🔍 Fix spelling</span>
          </button>

          <button
            type="button"
            onClick={() => executeAction('change_tone', { tone: 'professional and clear' })}
            className="px-2.5 py-1 rounded-md bg-[#f7f7f5] hover:bg-purple-100 hover:text-purple-800 text-[#5f5e5b] dark:bg-neutral-800 dark:hover:bg-neutral-700 dark:text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-[#e9e9e8] dark:border-neutral-700/50"
          >
            <SlidersHorizontal className="w-3 h-3 text-amber-500 dark:text-amber-400" />
            <span>Professional tone</span>
          </button>

          <button
            type="button"
            onClick={() => executeAction('brainstorm')}
            className="px-2.5 py-1 rounded-md bg-[#f7f7f5] hover:bg-yellow-100 hover:text-yellow-800 text-[#5f5e5b] dark:bg-neutral-800 dark:hover:bg-neutral-700 dark:text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-[#e9e9e8] dark:border-neutral-700/50"
          >
            <span>💡 Brainstorm ideas</span>
          </button>

          <button
            type="button"
            onClick={() => executeAction('translate', { language: 'English' })}
            className="px-2.5 py-1 rounded-md bg-[#f7f7f5] hover:bg-sky-100 hover:text-sky-800 text-[#5f5e5b] dark:bg-neutral-800 dark:hover:bg-neutral-700 dark:text-neutral-300 text-[11px] font-medium transition flex items-center gap-1.5 border border-[#e9e9e8] dark:border-neutral-700/50"
          >
            <Languages className="w-3 h-3 text-sky-600 dark:text-sky-400" />
            <span>Translate to English</span>
          </button>
        </div>
      )}

      {/* Prompt input field */}
      <form onSubmit={handleCustomSubmit} className="p-2.5 flex items-center gap-2 border-b border-[#e9e9e8] dark:border-neutral-800">
        <input
          ref={inputRef}
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={selectedText ? 'Ask AI to edit or continue…' : 'Ask Muse AI anything…'}
          className="flex-1 bg-[#f7f7f5] dark:bg-neutral-900/90 border border-[#e9e9e8] dark:border-neutral-700/80 rounded-lg px-3 py-1.5 text-xs text-[#37352f] dark:text-white placeholder-[#9b9a97] dark:placeholder-neutral-500 focus:outline-none focus:border-purple-500 transition"
        />
        {isStreaming ? (
          <button
            type="button"
            onClick={() => cancelStreamRef.current?.()}
            className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition text-xs flex items-center gap-1 shadow-xs"
            title="Stop generating"
          >
            <StopCircle className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!prompt.trim()}
            className="p-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white transition text-xs flex items-center gap-1 shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        )}
      </form>

      {/* Error state */}
      {error && (
        <div className="p-3 text-xs bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-b border-rose-200 dark:border-rose-900/50 flex items-start gap-2">
          <span>⚠️ {error}</span>
        </div>
      )}

      {/* Streaming result container */}
      {(generatedText || isStreaming) && (
        <div className="p-3.5 max-h-56 overflow-y-auto bg-[#fbfbfa] dark:bg-neutral-900/70 text-xs text-[#37352f] dark:text-neutral-200 leading-relaxed font-sans space-y-2 border-b border-[#e9e9e8] dark:border-neutral-800">
          <div className="whitespace-pre-wrap">
            {generatedText}
            {isStreaming && (
              <span className="inline-block w-1.5 h-3.5 bg-purple-600 dark:bg-purple-400 ml-1 animate-pulse align-middle" />
            )}
          </div>
        </div>
      )}

      {/* Action buttons after generation */}
      {generatedText && !isStreaming && (
        <div className="p-2 bg-[#f7f7f5] dark:bg-neutral-900 border-t border-[#e9e9e8] dark:border-neutral-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onReplaceSelection(generatedText)}
              className="px-2.5 py-1.5 rounded-md bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-medium flex items-center gap-1 transition shadow-xs"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Replace selection</span>
            </button>
            <button
              onClick={() => onInsertBelow(generatedText)}
              className="px-2.5 py-1.5 rounded-md bg-[#e9e9e8] hover:bg-[#deddd9] dark:bg-neutral-800 dark:hover:bg-neutral-700 text-[#37352f] dark:text-neutral-200 text-[11px] font-medium flex items-center gap-1 transition"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>Insert below</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => executeAction(currentAction)}
              className="p-1.5 text-[#787774] hover:text-[#37352f] dark:text-neutral-400 dark:hover:text-neutral-200 hover:bg-[#e9e9e8] dark:hover:bg-neutral-800 rounded transition"
              title="Try again"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                navigator.clipboard.writeText(generatedText);
              }}
              className="p-1.5 text-[#787774] hover:text-[#37352f] dark:text-neutral-400 dark:hover:text-neutral-200 hover:bg-[#e9e9e8] dark:hover:bg-neutral-800 rounded transition"
              title="Copy result"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-[#787774] hover:text-[#37352f] dark:text-neutral-400 dark:hover:text-neutral-200 hover:bg-[#e9e9e8] dark:hover:bg-neutral-800 rounded transition"
              title="Cancel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
