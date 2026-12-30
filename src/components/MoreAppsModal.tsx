import React, {useCallback, useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Info,
  MessageCircle,
  RefreshCw,
  Share2,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';
import {
  ARCHIVE_DETAILS_URL,
  buildCustomAppWhatsAppUrl,
  copyTextSafe,
  FALLBACK_ARCHIVE_APPS,
  fetchArchiveMoreApps,
  getCachedArchiveApps,
  openExternalUrl,
  type ArchiveAppCategory,
  type ArchiveAppItem,
} from '../services/archiveAppsService';

interface MoreAppsModalProps {
  open: boolean;
  onClose: () => void;
}

const AppSvgBadge: React.FC<{category: ArchiveAppCategory; title: string}> = ({
  category,
  title,
}) => {
  if (category === 'area') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 rounded-2xl shrink-0 shadow-sm" aria-hidden="true">
        <defs>
          <linearGradient id="ahAreaGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1D4E89" />
            <stop offset="100%" stopColor="#102A4C" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#ahAreaGrad)" />
        <rect x="14" y="14" width="36" height="36" rx="5" fill="none" stroke="#DFC27D" strokeWidth="3" strokeDasharray="6 4" />
        <path d="M22 42 L42 22 M36 22 L42 22 L42 28 M28 42 L22 42 L22 36" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (category === 'chak') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 rounded-2xl shrink-0 shadow-sm" aria-hidden="true">
        <defs>
          <linearGradient id="ahChakGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8B6D2E" />
            <stop offset="100%" stopColor="#594112" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#ahChakGrad)" />
        <rect x="14" y="14" width="16" height="16" rx="3" fill="#F3E9D2" />
        <rect x="34" y="14" width="16" height="16" rx="3" fill="#DFC27D" />
        <rect x="14" y="34" width="16" height="16" rx="3" fill="#DFC27D" />
        <rect x="34" y="34" width="16" height="16" rx="3" fill="#F3E9D2" />
      </svg>
    );
  }

  if (category === 'khanqah') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 rounded-2xl shrink-0 shadow-sm" aria-hidden="true">
        <defs>
          <linearGradient id="ahKhanqahGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#14532d" />
            <stop offset="100%" stopColor="#052e16" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#ahKhanqahGrad)" />
        <path d="M32 14 C23 22 18 28 18 35 H46 C46 28 41 22 32 14 Z" fill="#DFC27D" />
        <rect x="17" y="36" width="30" height="12" rx="2" fill="#f8fafc" />
        <path d="M28 48 V41 A4 4 0 0 1 36 41 V48" fill="#14532d" />
        <circle cx="32" cy="11" r="2.2" fill="#DFC27D" />
      </svg>
    );
  }

  if (category === 'hisab') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 rounded-2xl shrink-0 shadow-sm" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#0B192C" />
        <rect x="16" y="12" width="32" height="40" rx="5" fill="#1B3B6F" stroke="#DFC27D" strokeWidth="2.5" />
        <line x1="23" y1="24" x2="41" y2="24" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
        <line x1="23" y1="33" x2="36" y2="33" stroke="#DFC27D" strokeWidth="3" strokeLinecap="round" />
        <line x1="23" y1="42" x2="39" y2="42" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  if (category === 'graphics') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 rounded-2xl shrink-0 shadow-sm" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#1e293b" />
        <circle cx="26" cy="28" r="11" fill="#C9A962" opacity="0.9" />
        <circle cx="39" cy="28" r="11" fill="#DFC27D" opacity="0.9" />
        <circle cx="32.5" cy="40" r="10" fill="#38bdf8" opacity="0.88" />
      </svg>
    );
  }

  const initials = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'AH';
  const palettes = ['#1D4E89', '#1d4ed8', '#7e22ce', '#8B6D2E', '#be123c', '#1E4D8C'];
  const hash = title.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const bg = palettes[hash % palettes.length];

  return (
    <svg viewBox="0 0 64 64" className="w-12 h-12 rounded-2xl shrink-0 shadow-sm" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill={bg} />
      <rect x="4" y="4" width="56" height="56" rx="13" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
      <text
        x="32"
        y="39"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="22"
        fontWeight="800"
        fontFamily="system-ui, sans-serif"
      >
        {initials}
      </text>
    </svg>
  );
};

const AppIconView: React.FC<{app: ArchiveAppItem}> = ({app}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (app.iconUrl && !imgFailed) {
    return (
      <img
        src={app.iconUrl}
        alt={app.title}
        onError={() => setImgFailed(true)}
        className="w-12 h-12 rounded-2xl object-cover border border-[#0B192C]/10 bg-white shrink-0 shadow-sm"
        loading="lazy"
      />
    );
  }

  return <AppSvgBadge category={app.category} title={app.title} />;
};

export const MoreAppsModal: React.FC<MoreAppsModalProps> = ({open, onClose}) => {
  const {dir, isEn, tr} = useLanguage();
  const [apps, setApps] = useState<ArchiveAppItem[]>(() => {
    const cached = getCachedArchiveApps();
    return cached?.apps?.length ? cached.apps : FALLBACK_ARCHIVE_APPS;
  });
  const [source, setSource] = useState<'live' | 'cache' | 'fallback'>(() => {
    const cached = getCachedArchiveApps();
    return cached?.apps?.length ? 'cache' : 'fallback';
  });
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);

  const loadApps = useCallback(async () => {
    setLoading(true);
    try {
      const result = await fetchArchiveMoreApps();
      setApps(result.apps);
      setSource(result.source);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadApps();
  }, [open, loadApps]);

  const handleShareSingleApp = async (app: ArchiveAppItem) => {
    const shareText = `${app.title}\n${app.urduSubtitle}\n\nبراہِ راست APK ڈاؤن لوڈ لنک:\n${app.downloadUrl}\n\nتمام ایپس (Archive.org):\n${ARCHIVE_DETAILS_URL}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: app.title,
          text: shareText,
          url: app.downloadUrl,
        });
        setSharedId(app.id);
        setTimeout(() => setSharedId(null), 1800);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    const copied = await copyTextSafe(shareText);
    if (copied) {
      setSharedId(app.id);
      setTimeout(() => setSharedId(null), 1800);
      return;
    }
    openExternalUrl(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`);
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      dir={dir}
      className="no-print fixed inset-0 z-[130] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr('مزید ایپس • ابوحماد گرافکس', 'More Apps • Abu-Hamad Graphics')}
        className="w-full sm:max-w-lg max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-[#f4f7f6] shadow-2xl border border-[#1B3B6F]/25 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Green Header */}
        <div className="bg-gradient-to-l from-[#102A4C] via-[#1D4E89] to-[#0D213F] text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0 border-b border-[#DFC27D]/30">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-[#DFC27D] truncate">
              {tr('مزید ایپس • ابوحماد گرافکس', 'More Apps • Abu-Hamad Graphics')}
            </h2>
            <p className="text-[11px] text-white/80 truncate">
              {tr(
                'تمام آفیشل اینڈرائیڈ APKs براہِ راست ڈاؤن لوڈ کریں',
                'Download official Android APKs directly'
              )}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadApps()}
              disabled={loading}
              aria-label={tr('فہرست تازہ کریں', 'Refresh List')}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr('بند کریں', 'Close')}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Badge */}
        <div className="px-4 py-2.5 bg-white border-b border-[#0B192C]/10 flex items-center justify-between gap-2 shrink-0">
          {source === 'live' ? (
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#1B3B6F] bg-[#EDF2F9] border border-[#C2D1E5] px-3 py-1 rounded-full">
              <span>
                {isEn
                  ? `✅ All available apps (${apps.length}) updated`
                  : `✅ تمام دستیاب ایپس (${apps.length}) تازہ ہو گئیں`}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isEn
                  ? `Offline saved list (${apps.length})`
                  : `آف لائن محفوظ شدہ فہرست (${apps.length})`}
              </span>
            </span>
          )}

          <button
            type="button"
            onClick={() => openExternalUrl(ARCHIVE_DETAILS_URL)}
            className="text-[11px] font-bold text-[#1D4E89] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span>Archive.org</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          {apps.map((app) => {
            const isExpanded = expandedId === app.id;
            const isShared = sharedId === app.id;
            return (
              <div
                key={app.id}
                className="rounded-2xl bg-white border border-[#0B192C]/10 shadow-xs p-3.5 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <AppIconView app={app} />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-extrabold text-[15px] text-[#0B192C] truncate" dir="ltr" style={{textAlign: 'right'}}>
                      {app.title}
                    </div>
                    <p className="text-[12px] font-semibold text-[#334155] leading-snug">
                      {app.urduSubtitle}
                    </p>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1E4D8C] bg-[#EDF2F9] border border-[#C2D1E5]/80 rounded-lg px-2 py-0.5 mt-1">
                      <span className="font-num">{app.sizeLabel} · APK</span>
                    </div>
                  </div>
                </div>

                {/* Big Green APK Download Button */}
                <button
                  type="button"
                  onClick={() => openExternalUrl(app.downloadUrl)}
                  className="w-full h-[44px] rounded-xl bg-gradient-to-l from-[#1E4D8C] to-[#C9A962] hover:brightness-105 text-white font-extrabold text-[13.5px] shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{tr('APK ڈاؤن لوڈ کریں', 'Download APK')}</span>
                </button>

                {/* Share + Intro Row */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleShareSingleApp(app)}
                    className="h-[38px] rounded-xl border border-[#0B192C]/15 bg-[#f8fafc] hover:bg-[#eef2f6] text-[#0B192C] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isShared ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#1E4D8C]" />
                        <span>{tr('کاپی / شیئر ہو گیا', 'Copied / Shared')}</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5 text-[#1D4E89]" />
                        <span>{tr('ایپ لنک شیئر', 'Share App')}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : app.id)}
                    className="h-[38px] rounded-xl border border-[#0B192C]/15 bg-[#f8fafc] hover:bg-[#eef2f6] text-[#0B192C] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5 text-[#8B6D2E]" />
                    <span>{tr('تعارف', 'Details')}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="rounded-xl bg-[#F5F2EC] border border-[#C9A962]/40 px-3 py-2.5 text-[12px] text-[#1e293b] leading-relaxed">
                    {app.description}
                  </div>
                )}
              </div>
            );
          })}

          {/* Bottom Custom App Promo Card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#0D213F] via-[#102A4C] to-[#060F1D] border border-[#DFC27D]/45 p-4 text-white space-y-3 shadow-md">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#DFC27D]/20 border border-[#DFC27D]/50 px-3 py-1 text-[11px] font-extrabold text-[#DFC27D]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{tr('کسٹم بزنس ایپ سروس', 'Custom Business App Service')}</span>
            </div>
            <div className="space-y-1">
              <h3 className="text-[15px] font-extrabold text-white leading-snug">
                {tr(
                  'کیا آپ کو اپنے کاروبار کے لیے ایسی ایپ چاہیے؟',
                  'Need a custom app like this for your business?'
                )}
              </h3>
              <p className="text-[12px] text-white/80 leading-relaxed">
                {tr(
                  'اپنی دکان، فیکٹری، کھاتہ، بلنگ یا کیلکولیٹر کے لیے پروفیشنل اردو/انگلش اینڈرائیڈ ایپ اور ویب ایپ بنوانے کے لیے رابطہ کریں۔',
                  'Get a custom Urdu/English Android & web app built for your shop, factory, ledger, billing, or calculator needs.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openExternalUrl(buildCustomAppWhatsAppUrl())}
              className="w-full h-[44px] rounded-xl bg-gradient-to-l from-[#16a34a] to-[#22c55e] hover:brightness-105 text-white font-extrabold text-[13px] shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>
                {tr(
                  'کسٹم ایپ بنوانے کے لیے واٹس ایپ کریں',
                  'WhatsApp to Order a Custom App'
                )}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
