import React from 'react';
import {AlertTriangle, X} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';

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
  confirmLabel,
  cancelLabel,
  danger = true,
  onConfirm,
  onCancel,
}) => {
  const {dir, tr} = useLanguage();
  if (!open) return null;
  return (
    <div dir={dir} className="no-print fixed inset-0 z-[150] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-fade-in">
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#0B192C]/10"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                danger ? 'bg-red-50 text-red-700' : 'bg-[#F2EFE9] text-[#1B3B6F]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-[#0B192C]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-lg text-[#0B192C]/60 hover:bg-[#F2EFE9] cursor-pointer"
            aria-label={tr('بند کریں', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-[#0B192C]/80 leading-relaxed">{message}</p>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 min-h-[44px] rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer ${
              danger ? 'bg-red-700 hover:bg-red-800' : 'bg-[#1B3B6F] hover:bg-[#0B192C]'
            }`}
          >
            {confirmLabel || tr('تصدیق کریں', 'Confirm')}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[44px] rounded-xl border border-[#0B192C]/15 bg-[#F2EFE9]/70 px-4 py-2.5 text-sm font-semibold text-[#0B192C] hover:bg-[#F2EFE9] transition-colors cursor-pointer"
          >
            {cancelLabel || tr('منسوخ کریں', 'Cancel')}
          </button>
        </div>
      </div>
    </div>
  );
};

