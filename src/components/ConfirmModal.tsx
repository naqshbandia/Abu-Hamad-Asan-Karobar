import React from 'react';
import {AlertTriangle, X} from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel = 'تصدیق کریں',
  cancelLabel = 'منسوخ کریں',
  danger = true,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-fade-in">
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#092D26]/10"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                danger ? 'bg-red-50 text-red-700' : 'bg-[#F8F0DF] text-[#155C47]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-[#092D26]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-lg text-[#092D26]/60 hover:bg-[#F8F0DF] cursor-pointer"
            aria-label="بند کریں"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-[#092D26]/80 leading-relaxed">{message}</p>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 min-h-[44px] rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer ${
              danger ? 'bg-red-700 hover:bg-red-800' : 'bg-[#155C47] hover:bg-[#092D26]'
            }`}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[44px] rounded-xl border border-[#092D26]/15 bg-[#F8F0DF]/70 px-4 py-2.5 text-sm font-semibold text-[#092D26] hover:bg-[#F8F0DF] transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
