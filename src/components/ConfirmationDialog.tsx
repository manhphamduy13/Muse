import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ConfirmationDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDestructive = true,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="confirm-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150" onMouseDown={onCancel}>
      <div className="confirm-panel w-full max-w-md bg-white dark:bg-[#252525] text-[#37352f] dark:text-neutral-100 rounded-xl shadow-2xl border border-[#e9e9e8] dark:border-neutral-700 p-6 flex flex-col gap-4" onMouseDown={event => event.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className={`p-2.5 rounded-lg ${isDestructive ? 'bg-red-100 dark:bg-red-500/15 text-red-600 dark:text-red-400' : 'bg-blue-100 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400'}`}>
            {isDestructive ? <Trash2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div className="flex-1">
            <h3 className="text-base font-semibold text-[#37352f] dark:text-neutral-100">{title}</h3>
            <p className="text-sm text-[#787774] dark:text-neutral-400 mt-1 leading-relaxed">{message}</p>
          </div>
          <button
            onClick={onCancel}
            className="text-[#787774] dark:text-neutral-400 hover:text-[#37352f] dark:hover:text-neutral-200 p-1 rounded-md hover:bg-[#efefed] dark:hover:bg-neutral-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#e9e9e8] dark:border-neutral-800">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-[#5f5e5b] dark:text-neutral-300 hover:text-[#37352f] dark:hover:text-white bg-[#efefed] hover:bg-[#e4e4e0] dark:bg-neutral-800 dark:hover:bg-neutral-700 rounded-lg transition"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition shadow-xs ${
              isDestructive
                ? 'bg-red-600 hover:bg-red-500'
                : 'bg-blue-600 hover:bg-blue-500'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
