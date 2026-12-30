import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';
import {
  ARCHIVE_DETAILS_URL,
  ARCHIVE_ITEM_ID,
  copyTextSafe,
  getShareableAppUrl,
  openExternalUrl,
  WHATSAPP_DISPLAY_NUMBER,
} from '../services/archiveAppsService';

interface ShareAppModalProps {
  open: boolean;
  onClose: () => void;
}

export const ShareAppModal: React.FC<ShareAppModalProps> = ({open, onClose}) => {
  const {dir, tr} = useLanguage();
  const [copiedField, setCopiedField] = useState<'live' | 'archive' | 'both' | null>(null);

  if (!open || typeof document === 'undefined') return null;

  const liveUrl = getShareableAppUrl();
  const fullMessage = [
    'السلام علیکم! ابو حماد آسان کاروبار (Abu-Hamad Grfx) ایپ استعمال کریں:',
    '',
    '🌐 لائیو ایپ لنک:',
    liveUrl,
    '',
    '📦 مزید ایپس • آرکائیو لنک (Archive.org):',
    ARCHIVE_DETAILS_URL,
    '',
    `رابطہ: ${WHATSAPP_DISPLAY_NUMBER}`,
  ].join('\n');

  const markCopied = (field: 'live' | 'archive' | 'both') => {
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleCopy = async (value: string, field: 'live' | 'archive' | 'both') => {
    const ok = await copyTextSafe(value);
    if (ok) markCopied(field);
  };

  const handleShareBoth = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'ابوحماد آسان کاروبار • Abu-Hamad Grfx',
          text: fullMessage,
          url: liveUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    openExternalUrl(`https://wa.me/?text=${encodeURIComponent(fullMessage)}`);
  };

  return createPortal(
    <div
      dir={dir}
      className="no-print fixed inset-0 z-[135] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr('ایپ لنک شیئر کریں', 'Share App Link')}
        className="w-full sm:max-w-md max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-[#DFC27D]/45 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-l from-[#0D213F] via-[#102A4C] to-[#060F1D] text-white px-4 py-3.5 flex items-center justify-between gap-2 border-b border-[#DFC27D]/40 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#DFC27D]/20 border border-[#DFC27D]/50 text-[#DFC27D] flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </div>
            <h2 className="text-[15px] font-extrabold text-[#DFC27D] truncate">
              {tr('ایپ لنک شیئر کریں (Share App Link)', 'Share App Link')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('بند کریں', 'Close')}
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {/* Box 1: Live App URL */}
          <div className="rounded-2xl bg-[#EFF3F9] border border-[#C2D1E5] p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#163A6B]">
              <Link2 className="w-4 h-4 shrink-0" />
              <span>{tr('لائیو ایپ لنک', 'Live App Link')}</span>
            </div>
            <div className="flex items-center gap-2">
              <div
                dir="ltr"
                className="flex-1 min-w-0 rounded-xl bg-white border border-[#C2D1E5] px-3 py-2 text-[11.5px] font-num text-[#0f172a] truncate"
              >
                {liveUrl}
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(liveUrl, 'live')}
                className="h-[38px] px-3 rounded-xl bg-[#1E4D8C] hover:bg-[#163A6B] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedField === 'live' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{tr('کاپی!', 'Copied!')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{tr('کاپی', 'Copy')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Box 2: Archive.org URL */}
          <div className="rounded-2xl bg-[#FBF7EE] border border-[#C9A962]/55 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[12.5px] font-extrabold text-[#6E531A]">
                {tr('مزید ایپس • آرکائیو لنک (Archive.org)', 'More Apps • Archive.org Link')}
              </span>
              <span
                dir="ltr"
                className="text-[10px] font-num font-bold bg-[#F3E9D2] border border-[#C9A962]/60 text-[#594112] px-2 py-0.5 rounded-full"
              >
                ID: {ARCHIVE_ITEM_ID}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div
                dir="ltr"
                className="flex-1 min-w-0 rounded-xl bg-white border border-[#C9A962]/45 px-3 py-2 text-[11.5px] font-num text-[#0f172a] truncate"
              >
                {ARCHIVE_DETAILS_URL}
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(ARCHIVE_DETAILS_URL, 'archive')}
                className="h-[38px] px-3 rounded-xl bg-[#8B6D2E] hover:bg-[#6E531A] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedField === 'archive' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{tr('کاپی!', 'Copied!')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{tr('کاپی', 'Copy')}</span>
                  </>
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={() => openExternalUrl(ARCHIVE_DETAILS_URL)}
              className="w-full h-[38px] rounded-xl bg-white border border-[#C9A962]/60 hover:bg-[#fef9c3] text-[#594112] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>
                {tr(
                  'Archive.org پر ابوحماد ایریا کیلکولیٹر کھولیں',
                  'Open Abu-Hamad Area Calculator on Archive.org'
                )}
              </span>
            </button>
          </div>

          {/* 3 Action Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => void handleShareBoth()}
              className="w-full h-[44px] rounded-xl bg-[#0D213F] hover:bg-[#102A4C] text-[#DFC27D] font-extrabold text-[13.5px] inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{tr('دونوں لنک شیئر کریں', 'Share Both Links')}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openExternalUrl(`https://wa.me/?text=${encodeURIComponent(fullMessage)}`)
              }
              className="w-full h-[44px] rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold text-[13.5px] inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{tr('واٹس ایپ پر بھیجیں', 'Send on WhatsApp')}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy(fullMessage, 'both')}
              className="w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#f8fafc] hover:bg-[#eef2f6] text-[#0B192C] font-bold text-[12.5px] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedField === 'both' ? (
                <>
                  <Check className="w-4 h-4 text-[#1E4D8C]" />
                  <span>{tr('مکمل پیغام کاپی ہو گیا!', 'Full message copied!')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#0D213F]" />
                  <span>
                    {tr(
                      'مکمل شیئر پیغام (دونوں لنک) کاپی کریں',
                      'Copy Full Share Message (Both Links)'
                    )}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#F5F2EC] border-t border-[#C9A962]/30 text-center text-[11px] font-bold text-[#475569] shrink-0">
          Abu-Hamad Grfx • ابو حماد آسان کاروبار • {WHATSAPP_DISPLAY_NUMBER}
        </div>
      </div>
    </div>,
    document.body
  );
};
