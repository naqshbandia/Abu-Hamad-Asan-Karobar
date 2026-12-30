import React, {useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  BookOpenCheck,
  Grid3x3,
  HardHat,
  Home,
  Lock,
  MapPin,
  Search,
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {AppTopBarAndMenu, type AppThemeMode} from './components/AppTopBarAndMenu';
import {BrandLogo} from './components/BrandLogo';
import {CustomerFormModal} from './components/CustomerFormModal';
import {OtaUpdateBanner} from './components/OtaUpdateBanner';
import {OfflineNotice, PWAInstallButton} from './components/PWAInstallButton';
import {PullToRefresh} from './components/PullToRefresh';
import {RegistrationCard} from './components/RegistrationCard';
import {SecurityLockCard} from './components/SecurityLockCard';
import {AppDataProvider, useAppData} from './context/AppDataContext';
import {LanguageProvider, useLanguage} from './i18n/LanguageContext';
import {ChakCalculatorPage} from './pages/ChakCalculatorPage';
import {CustomersPage} from './pages/CustomersPage';
import {DailyLabourPage} from './pages/DailyLabourPage';
import {HomePage} from './pages/HomePage';
import {LedgerPage} from './pages/LedgerPage';
import {ReportsPage} from './pages/ReportsPage';
import {SettingsPage} from './pages/SettingsPage';
import {
  checkBlacklistOnline,
  getLocalLicenseState,
  resetLocalLicenseState,
  saveLocalLicenseState,
  setLocalAppLocked,
  type LocalLicenseState,
} from './services/licenseService';
import type {Customer, PageKey} from './types/business';
import {describeBalance} from './utils/format';

const THEME_STORAGE_KEY = 'abuhamad_theme_mode';

const PRIMARY_ITEMS: Array<{
  key: PageKey;
  labelUr: string;
  labelEn: string;
  icon: React.FC<{className?: string}>;
}> = [
  {key: 'home', labelUr: 'ہوم', labelEn: 'Home', icon: Home},
  {key: 'ledger', labelUr: 'عام کھاتہ', labelEn: 'General Ledger', icon: BookOpenCheck},
  {key: 'labour', labelUr: 'دیہاڑی کھاتہ', labelEn: 'Daily Labour', icon: HardHat},
  {key: 'chak', labelUr: 'چک کیلکولیٹر', labelEn: 'Chak Calculator', icon: Grid3x3},
];

const MORE_ITEMS: Array<{
  key: PageKey;
  labelUr: string;
  labelEn: string;
  icon: React.FC<{className?: string}>;
}> = [
  {key: 'customers', labelUr: 'تمام کسٹمرز', labelEn: 'All Customers', icon: Users},
  {key: 'reports', labelUr: 'کاروباری رپورٹ', labelEn: 'Business Report', icon: BarChart3},
  {key: 'settings', labelUr: 'سیٹنگز و بیک اپ', labelEn: 'Settings & Backup', icon: Settings},
];

const NAV_ITEMS = [...PRIMARY_ITEMS, ...MORE_ITEMS];

const BOTTOM_TABS: Array<{
  key: PageKey;
  labelUr: string;
  labelEn: string;
  icon: React.FC<{className?: string}>;
}> = [
  {key: 'home', labelUr: 'ہوم', labelEn: 'Home', icon: Home},
  {key: 'ledger', labelUr: 'کھاتہ', labelEn: 'Ledger', icon: BookOpenCheck},
  {key: 'labour', labelUr: 'دیہاڑی', labelEn: 'Labour', icon: HardHat},
  {key: 'chak', labelUr: 'چک', labelEn: 'Chak', icon: Grid3x3},
];

const AppShell: React.FC = () => {
  const {tr, dir, isEn} = useLanguage();
  const {
    loading,
    settings,
    customers,
    getCustomerBalances,
    refreshAll,
    notify,
    toasts,
    dismissToast,
  } = useAppData();
  const [page, setPage] = useState<PageKey>('home');
  const [focusedCustomerId, setFocusedCustomerId] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [licenseState, setLicenseState] = useState<LocalLicenseState>(() => getLocalLicenseState());
  const [themeMode, setThemeMode] = useState<AppThemeMode>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'auto' || saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'light';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = themeMode;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage errors
    }
  }, [themeMode]);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 1100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const verifyBlacklist = async () => {
      const current = getLocalLicenseState();
      const result = await checkBlacklistOnline(
        current.phoneLast10,
        current.deviceId,
        current.phone
      );
      if (!active) return;
      if (result.blocked) {
        const next: LocalLicenseState = {
          ...current,
          blocked: true,
          blockReason: result.reason,
          status: 'blocked',
        };
        saveLocalLicenseState(next);
        setLicenseState(next);
      } else if (current.blocked) {
        const next: LocalLicenseState = {
          ...current,
          blocked: false,
          blockReason: '',
          status: current.unlocked ? 'verified' : current.status === 'blocked' ? 'pending' : current.status,
        };
        saveLocalLicenseState(next);
        setLicenseState(next);
      }
    };

    void verifyBlacklist();
    const onOnline = () => void verifyBlacklist();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void verifyBlacklist();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const handleLockApp = () => {
    const locked = setLocalAppLocked(true);
    setLicenseState(locked);
  };

  const handleResetLicense = () => {
    const fresh = resetLocalLicenseState();
    setLicenseState(fresh);
    notify(
      tr(
        'رجسٹریشن ری سیٹ ہو گئی۔ آپ کا کھاتہ ڈیٹا محفوظ ہے۔',
        'Registration reset. Your business ledger data is safe.'
      ),
      'info'
    );
  };

  const handlePullRefresh = async () => {
    await refreshAll();
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (online && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      } catch {
        // Ignore transient update errors offline
      }
      notify(tr('ڈیٹا ریفریش ہو گیا۔', 'Data refreshed.'));
    } else {
      notify(
        tr('آف لائن موڈ — محفوظ ڈیٹا تازہ ہو گیا۔', 'Offline mode — saved data refreshed.'),
        'info'
      );
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentState = window.history.state as {page?: PageKey; customerId?: string} | null;
    if (!currentState?.page) {
      window.history.replaceState({page: 'home', customerId: ''}, '');
    } else {
      setPage(currentState.page);
      setFocusedCustomerId(currentState.customerId || '');
    }

    const onPopState = (e: PopStateEvent) => {
      const state = e.state as {page?: PageKey; customerId?: string} | null;
      setSearchOpen(false);
      setSearchQuery('');
      setShowNewCustomer(false);
      setPage(state?.page || 'home');
      setFocusedCustomerId(state?.customerId || '');
      window.scrollTo({top: 0, behavior: 'auto'});
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextPage: PageKey, customerId?: string) => {
    const nextCustomerId =
      customerId !== undefined ? customerId : nextPage !== 'customers' ? '' : focusedCustomerId;
    if (typeof window !== 'undefined') {
      const sameLocation = page === nextPage && focusedCustomerId === nextCustomerId;
      if (!sameLocation) {
        window.history.pushState({page: nextPage, customerId: nextCustomerId}, '');
      }
    }
    setPage(nextPage);
    setFocusedCustomerId(nextCustomerId);
    setSearchOpen(false);
    setSearchQuery('');
    window.scrollTo({top: 0, behavior: 'auto'});
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.address || '').toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [customers, searchQuery]);

  if (showSplash) {
    return (
      <div className="min-h-dvh bg-[#092D26] text-white flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="animate-splash flex flex-col items-center">
          <div className="p-2 rounded-3xl border border-[#D4AF37]/50 bg-[#0d3b32]/60 shadow-2xl">
            <BrandLogo customSrc={settings.logoDataUrl} size={112} className="rounded-2xl border-[#D4AF37]" />
          </div>
          <h1 className="font-nastaliq text-3xl sm:text-4xl font-bold text-[#E4C56E] mt-6">
            {tr('ابوحماد آسان کاروبار', 'AbuHamad Asaan Karobar')}
          </h1>
          <p className="text-sm text-white/75 tracking-wide mt-2">
            {tr('AbuHamad Asaan Karobar', 'Smart Offline Business Ledger')}
          </p>
          <div className="mt-7 h-0.5 w-24 rounded-full bg-gradient-to-l from-transparent via-[#D4AF37] to-transparent" />
        </div>
      </div>
    );
  }

  if (licenseState.blocked || (licenseState.unlocked && licenseState.locked)) {
    return (
      <SecurityLockCard
        state={licenseState}
        themeMode={themeMode}
        onThemeModeChange={setThemeMode}
        onUnlocked={(next) => setLicenseState(next)}
        onStateUpdated={(next) => setLicenseState(next)}
      />
    );
  }

  if (!licenseState.unlocked) {
    return (
      <RegistrationCard
        initialState={licenseState}
        themeMode={themeMode}
        onThemeModeChange={setThemeMode}
        onUnlocked={(next) => setLicenseState(next)}
        onStateUpdated={(next) => setLicenseState(next)}
      />
    );
  }

  const renderPage = () => {
    if (loading) {
      return (
        <div className="min-h-[50dvh] flex items-center justify-center">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
            <p className="text-sm text-[#092D26]/70">
              {tr('ڈیٹا لوڈ ہو رہا ہے...', 'Loading data...')}
            </p>
          </div>
        </div>
      );
    }

    switch (page) {
      case 'home':
        return <HomePage onNavigate={navigate} />;
      case 'customers':
        return <CustomersPage initialCustomerId={focusedCustomerId} onNavigate={navigate} />;
      case 'ledger':
        return <LedgerPage initialCustomerId={focusedCustomerId} />;
      case 'chak':
        return <ChakCalculatorPage initialCustomerId={focusedCustomerId} />;
      case 'labour':
        return <DailyLabourPage initialCustomerId={focusedCustomerId} />;
      case 'reports':
        return <ReportsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <HomePage onNavigate={navigate} />;
    }
  };

  return (
    <div dir={dir} className="ah-app-shell min-h-dvh bg-[#F8F0DF] text-[#092D26] flex overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col lg:w-64 xl:w-72 shrink-0 bg-[#092D26] text-white sticky top-0 h-dvh ${
          isEn ? 'border-r border-[#D4AF37]/25' : 'border-l border-[#D4AF37]/25'
        }`}
      >
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <BrandLogo customSrc={settings.logoDataUrl} size={46} />
          <div className="min-w-0">
            <div className="font-nastaliq text-lg font-bold text-[#E4C56E] truncate">
              {isEn ? 'AbuHamad Asaan Karobar' : settings.shopName}
            </div>
          </div>
        </div>

        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white/90 text-sm flex items-center gap-2.5 cursor-pointer transition-colors"
          >
            <Search className="w-4 h-4 text-[#E4C56E]" />
            <span>{tr('کسٹمر تلاش کریں...', 'Search customer...')}</span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.key)}
                className={`w-full min-h-[46px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#155C47] text-[#E4C56E] border border-[#D4AF37]/40'
                    : 'text-white/80 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate">{isEn ? item.labelEn : item.labelUr}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={handleLockApp}
            className="w-full h-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-[#E4C56E] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{tr('ایپ لاک کریں', 'Lock App')}</span>
          </button>
          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Unified Abu-Hamad Graphics Top Bar + 3-Line Menu Drawer */}
        <div className="no-print sticky top-0 z-30">
          <AppTopBarAndMenu
            unlocked
            userName={licenseState.name}
            userPhone={licenseState.phone}
            themeMode={themeMode}
            onThemeModeChange={setThemeMode}
            onBrandClick={() => navigate('home')}
            onNewEntry={() => navigate('home')}
            onOpenSearch={() => setSearchOpen(true)}
            onNavigateSettings={() => navigate('settings')}
            onNavigateReports={() => navigate('reports')}
            onLockApp={handleLockApp}
            onResetLicense={handleResetLicense}
          />
        </div>

        {/* Main Content Canvas with Smooth Pull-to-Refresh */}
        <PullToRefresh onRefresh={handlePullRefresh}>
          <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3.5 sm:py-6 pb-[calc(92px+env(safe-area-inset-bottom))] lg:pb-10">
            {renderPage()}
          </main>
        </PullToRefresh>
      </div>

      {/* Permanent Subtle Single-Line Bottom Switcher (Watermark-style) */}
      <nav
        aria-label={tr('فوری صفحات', 'Quick Pages')}
        className="no-print lg:hidden fixed bottom-0 right-0 left-0 z-40 bg-[#092D26]/92 backdrop-blur-md border-t border-[#D4AF37]/25 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-[52px]">
          {BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = page === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => navigate(tab.key)}
                className={`relative flex flex-col items-center justify-center gap-0.5 px-0.5 cursor-pointer transition-colors ${
                  active ? 'text-[#E4C56E]' : 'text-white/65 hover:text-white/95'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-2 right-2 h-[2px] rounded-full bg-[#D4AF37]" />
                )}
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="text-[9.5px] font-semibold leading-none whitespace-nowrap">
                  {isEn ? tab.labelEn : tab.labelUr}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="no-print fixed inset-0 z-[85] bg-black/55 backdrop-blur-xs flex items-start justify-center pt-3 px-3 sm:pt-12 animate-fade-in"
          onClick={() => {
            setSearchOpen(false);
            setSearchQuery('');
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-[#092D26]/15 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 bg-[#092D26] flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search
                  className={`w-4 h-4 text-[#092D26]/55 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                    isEn ? 'left-3' : 'right-3'
                  }`}
                />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr('نام، گاؤں یا نمبر تلاش کریں...', 'Search name, village, or phone...')}
                  className={`w-full h-[42px] rounded-xl bg-white text-[#092D26] text-sm focus:outline-none focus:ring-2 focus:ring-[#D4AF37] ${
                    isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                className="w-[42px] h-[42px] rounded-xl bg-white/10 text-white flex items-center justify-center cursor-pointer shrink-0"
                aria-label={tr('بند کریں', 'Close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[60dvh] overflow-y-auto divide-y divide-[#092D26]/10">
              {searchResults.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-sm text-[#092D26]/65">
                    {tr('کوئی کسٹمر نہیں ملا۔', 'No customer found.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setShowNewCustomer(true);
                    }}
                    className="h-[38px] px-4 rounded-xl bg-[#155C47] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{tr('نیا کسٹمر شامل کریں', 'Add New Customer')}</span>
                  </button>
                </div>
              ) : (
                searchResults.map((c) => {
                  const bal = getCustomerBalances(c.id);
                  const info = describeBalance(bal.totalCustomerReceivable, 'work');
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => navigate('customers', c.id)}
                      className={`w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#F8F0DF]/65 cursor-pointer ${
                        isEn ? 'text-left' : 'text-right'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#092D26] truncate">{c.name}</div>
                        <div className="text-[11px] text-[#092D26]/60 truncate flex items-center gap-1.5 mt-0.5">
                          {c.address && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="w-3 h-3 text-[#8F6E17]" />
                              {c.address}
                            </span>
                          )}
                          {c.phone && <span className="font-num">{c.phone}</span>}
                          {!c.address && !c.phone && <span className="font-num">{c.code}</span>}
                        </div>
                      </div>
                      <div className={`text-[11px] font-bold tabular-nums shrink-0 ${info.colorClass}`}>
                        {info.shortLabel}: {info.formattedAbs}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="p-2.5 bg-[#F8F0DF]/60 border-t border-[#092D26]/10">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setShowNewCustomer(true);
                }}
                className="w-full h-[40px] rounded-xl bg-[#155C47] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{tr('نیا کسٹمر شامل کریں', 'Add New Customer')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <CustomerFormModal
        open={showNewCustomer}
        onClose={() => setShowNewCustomer(false)}
        onSaved={(c: Customer) => navigate('customers', c.id)}
      />

      {/* Toasts */}
      <div
        className={`no-print fixed top-16 lg:top-5 z-[200] flex flex-col gap-2 max-w-[90vw] sm:max-w-sm ${
          isEn ? 'right-4' : 'left-4'
        }`}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => dismissToast(t.id)}
            className={`cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold shadow-xl border animate-enter ${
              t.tone === 'error'
                ? 'bg-red-800 text-white border-red-400/50'
                : t.tone === 'info'
                ? 'bg-[#092D26] text-[#E4C56E] border-[#D4AF37]/50'
                : 'bg-[#155C47] text-white border-[#D4AF37]/50'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>

      <OtaUpdateBanner />
      <OfflineNotice />
    </div>
  );
};

export default function App() {
  return (
    <LanguageProvider>
      <AppDataProvider>
        <AppShell />
      </AppDataProvider>
    </LanguageProvider>
  );
}
