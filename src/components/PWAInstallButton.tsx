import React, {useEffect, useState} from 'react';
import {Download, WifiOff, X} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as {standalone?: boolean}).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const {outcome} = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {isInstallable: !!deferredPrompt, isInstalled, isIOS, install};
}

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {tr, dir} = useLanguage();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A962] text-[#0B192C] font-semibold hover:bg-[#E5CF97] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{tr('ایپ انسٹال کریں', 'Install App')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#C9A962]/60 text-[#E5CF97] font-medium hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
          }`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{tr('ہوم اسکرین پر شامل', 'Add to Home Screen')}</span>
        </button>

        {showIOSGuide && (
          <div dir={dir} className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 animate-fade-in">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-[#C9A962]/40 text-[#0B192C]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-bold">
                  {tr('آئی فون پر ایپ انسٹال کریں', 'Install on iPhone')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-2 rounded-lg hover:bg-[#F2EFE9] cursor-pointer"
                  aria-label={tr('بند کریں', 'Close')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#0B192C]/85 list-decimal list-inside leading-relaxed">
                <li>{tr('سفاری میں نیچے Share بٹن دبائیں۔', 'Tap the Share button in Safari.')}</li>
                <li>{tr('Add to Home Screen منتخب کریں۔', 'Select Add to Home Screen.')}</li>
                <li>{tr('Add دبا دیں۔ ایپ آف لائن بھی چلے گی۔', 'Tap Add. The app will also work offline.')}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#0B192C] text-white py-2.5 text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                {tr('ٹھیک ہے', 'OK')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineNotice: React.FC = () => {
  const {tr} = useLanguage();
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="no-print fixed top-[62px] lg:top-4 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 rounded-full bg-[#0B192C] text-[#E5CF97] border border-[#C9A962]/55 px-3.5 py-1.5 text-[11px] font-bold shadow-lg whitespace-nowrap">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{tr('آف لائن موڈ — ڈیٹا محفوظ ہے', 'Offline mode — data is safe')}</span>
    </div>
  );
};
