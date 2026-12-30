import React, {useEffect, useState} from 'react';
import {Download, RefreshCw, X} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';
import {checkForOtaUpdate, type OtaCheckResult} from '../services/otaUpdate';

export const OtaUpdateBanner: React.FC = () => {
  const {tr, dir} = useLanguage();
  const [update, setUpdate] = useState<OtaCheckResult | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<number | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let active = true;

    const runCheck = async () => {
      const result = await checkForOtaUpdate();
      if (!active || !result || !result.hasUpdate) return;
      setUpdate(result);
    };

    const timer = window.setTimeout(runCheck, 2500);
    const onOnline = () => void runCheck();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void runCheck();
    };

    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  if (!update || !update.hasUpdate || dismissedVersion === update.remote.version) {
    return null;
  }

  const handleWebUpdate = async () => {
    setUpdating(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      }
    } catch {
      // Reload anyway to fetch latest version
    }
    window.location.reload();
  };

  return (
    <div
      dir={dir}
      className="no-print fixed top-[62px] lg:top-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-24px)] max-w-md animate-enter"
    >
      <div className="rounded-2xl bg-[#0B192C] text-white border border-[#C9A962]/60 shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#E5CF97] truncate">
            {tr(
              `نیا اپڈیٹ دستیاب ہے (${update.remote.versionName})`,
              `New update available (${update.remote.versionName})`
            )}
          </div>
          <div className="text-[11px] text-white/75 truncate">
            {update.isNativeApp
              ? tr(
                  'نیا APK ڈاؤن لوڈ کر کے اپڈیٹ کریں (ڈیٹا محفوظ رہے گا)',
                  'Download the new APK to update (your data stays safe)'
                )
              : tr(
                  'تازہ فیچرز کے لیے ابھی ریفریش کریں',
                  'Refresh now for the latest features'
                )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {update.isNativeApp ? (
            <a
              href={update.remote.apkReleaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-[34px] px-3 rounded-xl bg-[#C9A962] text-[#0B192C] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{tr('ڈاؤن لوڈ', 'Download')}</span>
            </a>
          ) : (
            <button
              type="button"
              disabled={updating}
              onClick={handleWebUpdate}
              className="h-[34px] px-3 rounded-xl bg-[#C9A962] text-[#0B192C] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updating ? 'animate-spin' : ''}`} />
              <span>{tr('اپڈیٹ', 'Update')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissedVersion(update.remote.version)}
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            aria-label={tr('بند کریں', 'Close')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
