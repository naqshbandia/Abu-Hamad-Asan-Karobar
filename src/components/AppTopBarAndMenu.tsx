import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Grid,
  Info,
  Languages,
  Lock,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';
import {
  buildWhatsAppSupportUrl,
  openExternalUrl,
  WHATSAPP_DISPLAY_NUMBER,
} from '../services/archiveAppsService';
import {ConfirmModal} from './ConfirmModal';
import {MoreAppsModal} from './MoreAppsModal';
import {ShareAppModal} from './ShareAppModal';

export type AppThemeMode = 'auto' | 'dark' | 'light';
type DrawerSubview = 'menu' | 'about' | 'features' | 'privacy';

interface AppTopBarAndMenuProps {
  unlocked?: boolean;
  userName?: string;
  userPhone?: string;
  themeMode?: AppThemeMode;
  onThemeModeChange?: (mode: AppThemeMode) => void;
  onNewEntry?: () => void;
  onOpenSearch?: () => void;
  onNavigateSettings?: () => void;
  onNavigateReports?: () => void;
  onLockApp?: () => void;
  onResetLicense?: () => void;
  extraMenuContent?: React.ReactNode;
  compactCard?: boolean;
  showMenuLabelOnDesktop?: boolean;
  onBrandClick?: () => void;
}

const FEATURES_UR = [
  'عام کھاتہ: لین دین، ادھار، وصولی اور پی ڈی ایف رسیدیں مع تعداد × ریٹ تفصیل',
  'دیہاڑی کھاتہ: وقت کے حساب سے مزدوری، سابقہ حساب کیلکولیٹر اور بنڈل مزدوری موڈ',
  'چک کیلکولیٹر: ناڑی، کانا اور پشاوری چک کی تیز پیمائش اور ڈیلیٹ شدہ ریکارڈ ہسٹری',
  'مزدور، ٹھیکے دار اور کسٹمر کے الگ بیج اور خودکار بیلنس و کاروباری رپورٹ',
  'مکمل آف لائن سہولت: تمام کاروباری ڈیٹا محفوظ طریقے سے آپ کے موبائل میں رہتا ہے',
  'کلاؤڈ/فائل بیک اپ اور واٹس ایپ پر ایک کلک میں صاف پی ڈی ایف رسید شیئرنگ',
];

const FEATURES_EN = [
  'General Ledger: Credit, debit, payments, and PDF receipts with qty × rate breakdown',
  'Daily Labour: Time-based wages, previous balance calculator keypad, and bundle rate mode',
  'Chak Calculator: Fast Nari, Kana & Peshawari measurements with deleted record history',
  'Separate badges and smart balances for Worker, Contractor, and Customer roles',
  'Fully Offline Ready: All business records stay safely stored on your device',
  'Cloud/file backup and clean one-tap WhatsApp PDF receipt sharing',
];

export const AppTopBarAndMenu: React.FC<AppTopBarAndMenuProps> = ({
  unlocked = false,
  userName = '',
  userPhone = '',
  themeMode = 'light',
  onThemeModeChange,
  onNewEntry,
  onOpenSearch,
  onNavigateSettings,
  onNavigateReports,
  onLockApp,
  onResetLicense,
  extraMenuContent,
  compactCard = false,
  showMenuLabelOnDesktop = true,
  onBrandClick,
}) => {
  const {lang, isEn, dir, setLang, toggleLang, tr} = useLanguage();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [subview, setSubview] = useState<DrawerSubview>('menu');
  const [moreAppsOpen, setMoreAppsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [adminInfoOpen, setAdminInfoOpen] = useState(false);
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleCloseDrawer = () => {
    setDrawerOpen(false);
    setSubview('menu');
  };

  const handleAhBadgeTap = () => {
    const now = Date.now();
    const recent = tapTimesRef.current.filter((t) => now - t <= 1500);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 5) {
      tapTimesRef.current = [];
      setAdminInfoOpen(true);
      return;
    }
    if (onBrandClick) {
      onBrandClick();
    }
  };

  const themeOptions: Array<{
    key: AppThemeMode;
    labelUr: string;
    labelEn: string;
    icon: React.FC<{className?: string}>;
  }> = [
    {key: 'auto', labelUr: 'آٹو', labelEn: 'Auto', icon: Monitor},
    {key: 'dark', labelUr: 'ڈارک', labelEn: 'Dark', icon: Moon},
    {key: 'light', labelUr: 'لائٹ', labelEn: 'Light', icon: Sun},
  ];

  const ForwardIcon = isEn ? ChevronRight : ChevronLeft;
  const BackIcon = isEn ? ArrowLeft : ArrowRight;
  const features = isEn ? FEATURES_EN : FEATURES_UR;

  return (
    <>
      {/* Top Bar Card */}
      <header
        dir={dir}
        className={`ah-topbar no-print relative flex items-center justify-between gap-2 bg-white shadow-[0_6px_20px_rgba(0,0,0,0.12)] border border-[#092D26]/10 ${
          compactCard
            ? 'rounded-[22px] px-3 py-2.5'
            : 'px-3 sm:px-4 py-2.5 rounded-b-2xl lg:rounded-none lg:border-b lg:border-x-0 lg:border-t-0 lg:shadow-xs'
        }`}
      >
        {/* Start: AH Secret Trigger Badge + Brand Title */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleAhBadgeTap}
            aria-label={tr('ابوحماد گرافکس', 'Abu-Hamad Graphics')}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-[14px] bg-[#0f1f24] text-[#ffd700] flex items-center justify-center font-extrabold text-[15px] tracking-tight shrink-0 shadow-sm cursor-pointer active:scale-95 transition select-none"
          >
            AH
          </button>
          <button
            type="button"
            onClick={onBrandClick}
            className="min-w-0 text-right leading-tight cursor-pointer"
          >
            <div className="ah-topbar-title text-[15px] sm:text-[17px] font-extrabold text-[#0b1f1c] truncate">
              {tr('ابوحماد گرافکس', 'AbuHamad Graphics')}
            </div>
            <div className="ah-topbar-subtitle text-[10.5px] sm:text-[11px] font-semibold text-[#526965] truncate">
              {tr('آسان کاروبار', 'Asaan Karobar')}
            </div>
          </button>
        </div>

        {/* End: Quick Language Toggle + Optional New Entry + Search + Wifi + Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Quick 1-Tap Urdu/English Switch */}
          <button
            type="button"
            onClick={toggleLang}
            aria-label={isEn ? 'Switch to Urdu' : 'Switch to English'}
            className="h-9 sm:h-10 px-2.5 rounded-[13px] bg-[#fffbeb] border border-[#eab308]/60 text-[#78350f] hover:bg-[#fef3c7] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition shrink-0"
          >
            <Languages className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">{isEn ? 'اردو' : 'EN'}</span>
          </button>

          {unlocked && onNewEntry && (
            <button
              type="button"
              onClick={onNewEntry}
              className="hidden sm:inline-flex h-10 px-3 rounded-[13px] bg-[#047857] hover:bg-[#065f46] text-white text-[11.5px] font-extrabold items-center gap-1 cursor-pointer active:scale-95 transition shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">{tr('نیا حساب', 'New Entry')}</span>
            </button>
          )}

          {unlocked && onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={tr('تلاش کریں', 'Search')}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-[13px] bg-[#f4f7f8] border border-[#092D26]/10 text-[#092D26] hover:bg-[#e8eff2] flex items-center justify-center cursor-pointer active:scale-95 transition shrink-0"
            >
              <Search className="w-[17px] h-[17px]" />
            </button>
          )}

          <div
            title={online ? tr('آن لائن', 'Online') : tr('آف لائن', 'Offline')}
            aria-label={online ? tr('آن لائن', 'Online') : tr('آف لائن', 'Offline')}
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-[13px] border flex items-center justify-center shrink-0 ${
              online
                ? 'bg-[#f4fbf8] border-[#cde8db] text-[#0f8a5f]'
                : 'bg-amber-50 border-amber-200 text-amber-600'
            }`}
          >
            {online ? <Wifi className="w-[17px] h-[17px]" /> : <WifiOff className="w-[17px] h-[17px]" />}
          </div>

          <button
            type="button"
            onClick={() => {
              setSubview('menu');
              setDrawerOpen(true);
            }}
            aria-label={tr('مینیو کھولیں', 'Open Menu')}
            className={`h-9 sm:h-10 rounded-[13px] bg-[#0f1f24] hover:bg-[#173139] text-white flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition shrink-0 ${
              showMenuLabelOnDesktop ? 'px-2.5 sm:px-3.5' : 'w-9 sm:w-10'
            }`}
          >
            <Menu className="w-[18px] h-[18px] shrink-0" />
            {showMenuLabelOnDesktop && (
              <span className="hidden sm:inline text-xs font-extrabold whitespace-nowrap">
                {tr('مینیو', 'Menu')}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Slide-Over Drawer (Dark Emerald + Gold #ffd700) */}
      {drawerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="no-print fixed inset-0 z-[120] flex justify-start bg-black/60 backdrop-blur-xs animate-fade-in"
            onClick={handleCloseDrawer}
          >
            <aside
              role="dialog"
              aria-modal="true"
              aria-label={tr('ایپ مینیو', 'App Menu')}
              className={`w-[85%] max-w-xs h-full bg-gradient-to-b from-[#04362f] via-[#064339] to-[#02201c] text-white shadow-2xl flex flex-col ${
                isEn ? 'border-r border-[#ffd700]/40' : 'border-l border-[#ffd700]/40'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Banner */}
              <div className="px-4 py-4 border-b border-[#ffd700]/25 bg-[#022722]/70 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#ffd700] to-[#d4a017] text-[#04362f] font-extrabold text-sm flex items-center justify-center shadow-md shrink-0">
                    AH
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div
                      className="font-extrabold text-[15px] text-[#ffd700] truncate"
                      dir="ltr"
                      style={{textAlign: isEn ? 'left' : 'right'}}
                    >
                      Abu-Hamad Grfx
                    </div>
                    <div className="text-[11px] font-semibold text-white/75 truncate">
                      {tr('ایپ مینیو (App Menu)', 'App Menu')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  aria-label={tr('بند کریں', 'Close')}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Scroll Body */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                {subview !== 'menu' ? (
                  <div className="space-y-3 animate-enter">
                    <button
                      type="button"
                      onClick={() => setSubview('menu')}
                      className="w-full h-[40px] rounded-xl bg-white/10 hover:bg-white/20 border border-[#ffd700]/35 text-[#ffd700] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BackIcon className="w-4 h-4" />
                      <span>{tr('واپس مینیو پر جائیں', 'Back to Menu')}</span>
                    </button>

                    {subview === 'about' && (
                      <div className="rounded-2xl bg-white/8 border border-white/15 p-4 space-y-3">
                        <div className="flex items-center gap-2 text-[#ffd700] font-extrabold text-[15px]">
                          <Info className="w-5 h-5 shrink-0" />
                          <span>{tr('ایپ کا تعارف (About App)', 'About App')}</span>
                        </div>
                        <p className="text-[12.5px] text-white/90 leading-relaxed">
                          {tr(
                            'ابوحماد آسان کاروبار (Abu-Hamad Asaan Karobar) ایک جدید، تیز اور آف لائن کھاتہ و حساب کتاب ایپ ہے جو عام کاروبار، دیہاڑی مزدوری، بنڈل مزدوری اور چک کیلکولیشن کے لیے خاص طور پر تیار کی گئی ہے۔',
                            'Abu-Hamad Asaan Karobar is a fast, modern, offline-first ledger and calculation app designed for daily business, labour wages, bundle work, and chak measurements.'
                          )}
                        </p>
                        <div className="rounded-xl bg-[#ffd700]/15 border border-[#ffd700]/45 p-3 text-[12px] font-bold text-[#ffd700]">
                          {tr(
                            'تیار کردہ: قدرت اللہ خان (ابوحماد گرافکس ڈیزائنر)',
                            'Developed by: Qudrat Ullah Khan (Abu-Hamad Graphics Designer)'
                          )}
                        </div>
                        <div className="text-[11.5px] text-white/75 flex items-center justify-between pt-1">
                          <span>{tr('واٹس ایپ رابطہ:', 'WhatsApp Contact:')}</span>
                          <span className="font-num font-bold text-white">{WHATSAPP_DISPLAY_NUMBER}</span>
                        </div>
                      </div>
                    )}

                    {subview === 'features' && (
                      <div className="rounded-2xl bg-white/8 border border-white/15 p-4 space-y-3">
                        <div className="flex items-center gap-2 text-[#ffd700] font-extrabold text-[15px]">
                          <Sparkles className="w-5 h-5 shrink-0" />
                          <span>{tr('ایپ کی خصوصیات (App Features)', 'App Features')}</span>
                        </div>
                        <ul className="space-y-2.5 text-[12.5px] text-white/90 leading-relaxed">
                          {features.map((item) => (
                            <li key={item} className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#ffd700] mt-2 shrink-0" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {subview === 'privacy' && (
                      <div className="rounded-2xl bg-white/8 border border-white/15 p-4 space-y-3">
                        <div className="flex items-center gap-2 text-[#ffd700] font-extrabold text-[15px]">
                          <ShieldCheck className="w-5 h-5 shrink-0" />
                          <span>{tr('پرائیویسی پالیسی اور شرائط', 'Privacy Policy & Terms')}</span>
                        </div>
                        <div className="space-y-2.5 text-[12.5px] text-white/90 leading-relaxed">
                          <p>
                            {tr(
                              'آپ کے تمام کسٹمرز، کھاتہ اندراجات، دیہاڑی ریکارڈ اور چک بل صرف آپ کے اپنے موبائل میں لوکل اسٹوریج / IndexedDB کے اندر محفوظ رہتے ہیں۔',
                              'All your customers, ledger entries, labour logs, and chak bills are stored locally on your own device in IndexedDB.'
                            )}
                          </p>
                          <p>
                            {tr(
                              'انٹرنیٹ صرف پہلی بار لائسنس کی تصدیق، سیکیورٹی چیک اور تازہ ایپس کی فہرست (Archive.org) دیکھنے کے لیے استعمال ہوتا ہے؛ روزمرہ کاروبار مکمل آف لائن چلتا ہے۔',
                              'Internet is only used for initial license verification, security checks, and fetching the latest apps list from Archive.org. Daily business works fully offline.'
                            )}
                          </p>
                          <p>
                            {tr(
                              'یہ ایپ صرف مجاز اور رجسٹرڈ استعمال کنندگان کے لیے ہے اور ہر لائسنس ایک مخصوص موبائل ڈیوائس سے منسلک ہوتا ہے۔',
                              'This app is intended for registered licensed users only, and each license is bound to a single device.'
                            )}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* 1. Registered User Card (only when unlocked) */}
                    {unlocked && (userName || userPhone || onLockApp || onResetLicense) && (
                      <div className="rounded-2xl bg-gradient-to-l from-[#fde047] via-[#eab308] to-[#ca8a04] text-[#0b231f] p-3.5 shadow-md space-y-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[#04362f] text-[#ffd700] flex items-center justify-center shrink-0">
                            <User className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 leading-tight">
                            <div className="font-extrabold text-[13.5px] truncate">
                              {userName || tr('رجسٹرڈ صارف', 'Registered User')}
                            </div>
                            {userPhone && (
                              <div
                                className="text-[11.5px] font-num font-bold opacity-85 truncate"
                                dir="ltr"
                                style={{textAlign: isEn ? 'left' : 'right'}}
                              >
                                ({userPhone})
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {onLockApp && (
                            <button
                              type="button"
                              onClick={() => {
                                handleCloseDrawer();
                                onLockApp();
                              }}
                              className="h-[36px] rounded-xl bg-[#04362f] hover:bg-[#064e3b] text-[#ffd700] text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>{tr('ایپ لاک', 'Lock App')}</span>
                            </button>
                          )}
                          {onResetLicense && (
                            <button
                              type="button"
                              onClick={() => setResetConfirmOpen(true)}
                              className="h-[36px] rounded-xl bg-white/85 hover:bg-white text-red-700 text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{tr('ری سیٹ', 'Reset')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* 2. Language Switcher (Urdu / English) */}
                    <div className="rounded-2xl bg-white/8 border border-white/15 p-2.5 space-y-2">
                      <div className="text-[11px] font-bold text-[#ffd700] px-1 flex items-center gap-1.5">
                        <Languages className="w-3.5 h-3.5" />
                        <span>{tr('زبان (Language)', 'Language (زبان)')}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setLang('ur')}
                          className={`h-[36px] rounded-xl text-[12px] font-extrabold cursor-pointer transition ${
                            lang === 'ur'
                              ? 'bg-[#ffd700] text-[#04362f] shadow-xs'
                              : 'bg-white/10 text-white/85 hover:bg-white/20'
                          }`}
                        >
                          اُردو (RTL)
                        </button>
                        <button
                          type="button"
                          onClick={() => setLang('en')}
                          className={`h-[36px] rounded-xl text-[12px] font-extrabold cursor-pointer transition ${
                            lang === 'en'
                              ? 'bg-[#ffd700] text-[#04362f] shadow-xs'
                              : 'bg-white/10 text-white/85 hover:bg-white/20'
                          }`}
                        >
                          English (LTR)
                        </button>
                      </div>
                    </div>

                    {/* 3. Screen Theme Mode Switcher */}
                    {onThemeModeChange && (
                      <div className="rounded-2xl bg-white/8 border border-white/15 p-2.5 space-y-2">
                        <div className="text-[11px] font-bold text-[#ffd700] px-1">
                          {tr('اسکرین تھیم موڈ', 'Screen Theme Mode')}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {themeOptions.map((opt) => {
                            const Icon = opt.icon;
                            const active = themeMode === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => onThemeModeChange(opt.key)}
                                className={`h-[36px] rounded-xl text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition ${
                                  active
                                    ? 'bg-[#ffd700] text-[#04362f] shadow-xs'
                                    : 'bg-white/10 text-white/85 hover:bg-white/20'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                                <span>{isEn ? opt.labelEn : opt.labelUr}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 4. Quick Tools (only when unlocked) */}
                    {unlocked && (onNavigateSettings || onNavigateReports) && (
                      <div className="grid grid-cols-2 gap-2">
                        {onNavigateSettings && (
                          <button
                            type="button"
                            onClick={() => {
                              handleCloseDrawer();
                              onNavigateSettings();
                            }}
                            className="h-[46px] rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 px-2.5 text-[12px] font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Settings className="w-4 h-4 text-[#ffd700] shrink-0" />
                            <span>{tr('دکان سیٹنگ', 'Shop Settings')}</span>
                          </button>
                        )}
                        {onNavigateReports && (
                          <button
                            type="button"
                            onClick={() => {
                              handleCloseDrawer();
                              onNavigateReports();
                            }}
                            className="h-[46px] rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 px-2.5 text-[12px] font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <BarChart3 className="w-4 h-4 text-[#34d399] shrink-0" />
                            <span>{tr('کاروباری رپورٹ', 'Reports')}</span>
                          </button>
                        )}
                      </div>
                    )}

                    {extraMenuContent}

                    {/* 5. Five Main Menu Cards */}
                    <div className="space-y-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setSubview('about')}
                        className="w-full rounded-2xl bg-white/8 hover:bg-white/14 border border-white/15 px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Info className="w-5 h-5 text-[#ffd700] shrink-0" />
                          <span className="text-[13px] font-extrabold text-white truncate">
                            {tr('ایپ کا تعارف (About App)', 'About App')}
                          </span>
                        </div>
                        <ForwardIcon className="w-4 h-4 text-white/60 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setSubview('features')}
                        className="w-full rounded-2xl bg-white/8 hover:bg-white/14 border border-white/15 px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Sparkles className="w-5 h-5 text-[#34d399] shrink-0" />
                          <span className="text-[13px] font-extrabold text-white truncate">
                            {tr('ایپ کی خصوصیات (App Features)', 'App Features')}
                          </span>
                        </div>
                        <ForwardIcon className="w-4 h-4 text-white/60 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleCloseDrawer();
                          setMoreAppsOpen(true);
                        }}
                        className="w-full rounded-2xl bg-emerald-950/75 hover:bg-emerald-900/75 border-[1.5px] border-[#10b981] px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer transition shadow-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-[#10b981]/20 text-[#34d399] flex items-center justify-center shrink-0">
                            <Grid className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 leading-tight">
                            <div className="text-[13px] font-extrabold text-[#6ee7b7] truncate">
                              {tr('مزید ایپس (More Apps)', 'More Apps')}
                            </div>
                            <div className="text-[10.5px] font-semibold text-white/75 truncate mt-0.5">
                              {tr(
                                'ابوحماد گرافکس کی تمام ایپس مع آئیکن',
                                'All Abu-Hamad Graphics apps with icons'
                              )}
                            </div>
                          </div>
                        </div>
                        <ForwardIcon className="w-4 h-4 text-[#6ee7b7] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setSubview('privacy')}
                        className="w-full rounded-2xl bg-white/8 hover:bg-white/14 border border-white/15 px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ShieldCheck className="w-5 h-5 text-sky-300 shrink-0" />
                          <span className="text-[13px] font-extrabold text-white truncate">
                            {tr('پرائیویسی پالیسی اور شرائط', 'Privacy Policy & Terms')}
                          </span>
                        </div>
                        <ForwardIcon className="w-4 h-4 text-white/60 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleCloseDrawer();
                          setShareOpen(true);
                        }}
                        className="w-full rounded-2xl bg-[#3d2e05]/65 hover:bg-[#523d07]/70 border-[1.5px] border-[#ffd700] px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer transition shadow-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-[#ffd700]/20 text-[#ffd700] flex items-center justify-center shrink-0">
                            <Share2 className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 leading-tight">
                            <div className="text-[13px] font-extrabold text-[#ffd700] truncate">
                              {tr('ایپ لنک شیئر کریں (Share App Link)', 'Share App Link')}
                            </div>
                            <div className="text-[10.5px] font-semibold text-white/80 truncate mt-0.5">
                              {tr(
                                'لائیو ایپ اور آرکائیو لنک شیئر کریں',
                                'Share live app and Archive.org links'
                              )}
                            </div>
                          </div>
                        </div>
                        <ForwardIcon className="w-4 h-4 text-[#ffd700] shrink-0" />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Drawer Footer */}
              <div className="p-3.5 border-t border-[#ffd700]/25 bg-[#021d19]/90 space-y-2.5 shrink-0">
                <p className="text-[11px] font-semibold text-white/80 text-center leading-snug">
                  {tr(
                    'کیا آپ کو رہنمائی، مشورہ یا کسٹم بزنس ایپ چاہیے؟',
                    'Need help, support, or a custom business app?'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => openExternalUrl(buildWhatsAppSupportUrl())}
                  className="w-full h-[42px] rounded-xl bg-gradient-to-l from-[#16a34a] to-[#22c55e] hover:brightness-105 text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{tr('واٹس ایپ پر پیغام بھیجیں • رابطہ کریں', 'Message on WhatsApp • Contact')}</span>
                </button>
                <div className="text-[10.5px] font-bold text-[#ffd700]/85 text-center tracking-wide">
                  Abu-Hamad Grfx • Asan Karobar
                </div>
              </div>
            </aside>
          </div>,
          document.body
        )}

      {/* More Apps & Share Modals */}
      <MoreAppsModal open={moreAppsOpen} onClose={() => setMoreAppsOpen(false)} />
      <ShareAppModal open={shareOpen} onClose={() => setShareOpen(false)} />

      {/* Reset Local License Confirmation */}
      <ConfirmModal
        open={resetConfirmOpen}
        title={tr('لائسنس ری سیٹ کریں؟', 'Reset License?')}
        message={tr(
          'کیا آپ واقعی اس موبائل سے رجسٹریشن / لائسنس لاگ ان ری سیٹ کرنا چاہتے ہیں؟ آپ کا کاروباری کھاتہ ڈیٹا محفوظ رہے گا، صرف دوبارہ تصدیق کرنی ہوگی۔',
          'Do you want to reset registration/license login on this device? Your business ledger data stays completely safe; you will only need to re-verify.'
        )}
        confirmLabel={tr('جی ہاں، ری سیٹ کریں', 'Yes, Reset')}
        cancelLabel={tr('منسوخ کریں', 'Cancel')}
        danger
        onConfirm={() => {
          setResetConfirmOpen(false);
          handleCloseDrawer();
          onResetLicense?.();
        }}
        onCancel={() => setResetConfirmOpen(false)}
      />

      {/* Secret 5-Tap Admin Info Modal (No Hardcoded PIN/Passcode) */}
      {adminInfoOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="no-print fixed inset-0 z-[140] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setAdminInfoOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={tr('ماسٹر ایڈمن پینل', 'Master Admin Panel')}
              className="w-full max-w-sm rounded-3xl bg-white p-5 border-2 border-[#ffd700]/75 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#04362f] text-[#ffd700] flex items-center justify-center font-extrabold text-sm shrink-0">
                    AH
                  </div>
                  <div>
                    <h3 className="text-[15px] font-extrabold text-[#092D26]">
                      {tr('ماسٹر ایڈمن پینل', 'Master Admin Panel')}
                    </h3>
                    <p className="text-[11px] font-semibold text-[#526965]">
                      {tr('صرف مجاز ایڈمن کے لیے محفوظ رسائی', 'Authorized admin access only')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminInfoOpen(false)}
                  aria-label={tr('بند کریں', 'Close')}
                  className="w-8 h-8 rounded-lg bg-[#f1f5f9] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[12.5px] text-[#334155] leading-relaxed">
                {tr(
                  'لائسنس کوڈ جاری کرنے، بلیک لسٹ اور صارفین کا ریکارڈ دیکھنے کے لیے اپنے الگ ماسٹر ایڈمن پینل میں Google Sign-In کے ذریعے لاگ ان کریں۔ سیکیورٹی کی وجہ سے اس ایپ میں کوئی پاس کوڈ محفوظ نہیں ہے۔',
                  'To issue license codes, manage the blacklist, or review users, sign in to the separate Master Admin Panel with Google Sign-In. No passcode is stored in this client app.'
                )}
              </p>
              <div
                className="rounded-xl bg-[#f4fbf8] border border-emerald-200 px-3 py-2 text-[11.5px] font-bold text-[#065f46] text-center"
                dir="ltr"
              >
                Admin Account: mirakhel2023@gmail.com
              </div>
              <button
                type="button"
                onClick={() => setAdminInfoOpen(false)}
                className="w-full h-[42px] rounded-xl bg-[#04362f] text-[#ffd700] text-sm font-extrabold cursor-pointer"
              >
                {tr('ٹھیک ہے', 'OK')}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
