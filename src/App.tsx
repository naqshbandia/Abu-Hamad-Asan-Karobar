import React, {useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  BookOpenCheck,
  Coins,
  Grid3x3,
  HardHat,
  Home,
  Lock,
  MapPin,
  Menu,
  Search,
  Settings,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {BrandLogo} from './components/BrandLogo';
import {CustomerFormModal} from './components/CustomerFormModal';
import {OtaUpdateBanner} from './components/OtaUpdateBanner';
import {OfflineNotice, PWAInstallButton} from './components/PWAInstallButton';
import {PullToRefresh} from './components/PullToRefresh';
import {RegistrationCard} from './components/RegistrationCard';
import {SecurityLockCard} from './components/SecurityLockCard';
import {AppDataProvider, useAppData} from './context/AppDataContext';
import {ChakCalculatorPage} from './pages/ChakCalculatorPage';
import {CustomersPage} from './pages/CustomersPage';
import {DailyLabourPage} from './pages/DailyLabourPage';
import {HomePage} from './pages/HomePage';
import {LedgerPage} from './pages/LedgerPage';
import {PieceAccountPage} from './pages/PieceAccountPage';
import {ReportsPage} from './pages/ReportsPage';
import {SettingsPage} from './pages/SettingsPage';
import {
  checkBlacklistOnline,
  getLocalLicenseState,
  saveLocalLicenseState,
  setLocalAppLocked,
  type LocalLicenseState,
} from './services/licenseService';
import type {Customer, PageKey} from './types/business';
import {describeBalance} from './utils/format';

const PRIMARY_ITEMS: Array<{key: PageKey; label: string; icon: React.FC<{className?: string}>}> = [
  {key: 'home', label: 'ہوم', icon: Home},
  {key: 'ledger', label: 'عام کھاتہ', icon: BookOpenCheck},
  {key: 'labour', label: 'دیہاڑی کھاتہ', icon: HardHat},
  {key: 'five', label: '5 روپے والا', icon: Coins},
  {key: 'ten', label: '10 روپے والا', icon: Wallet},
];

const MORE_ITEMS: Array<{key: PageKey; label: string; icon: React.FC<{className?: string}>}> = [
  {key: 'chak', label: 'چک کیلکولیٹر', icon: Grid3x3},
  {key: 'customers', label: 'تمام کسٹمرز', icon: Users},
  {key: 'reports', label: 'کاروباری رپورٹ', icon: BarChart3},
  {key: 'settings', label: 'سیٹنگز و بیک اپ', icon: Settings},
];

const NAV_ITEMS = [...PRIMARY_ITEMS, ...MORE_ITEMS];

const BOTTOM_TABS: Array<{key: PageKey; label: string; icon: React.FC<{className?: string}>}> = [
  {key: 'home', label: 'ہوم', icon: Home},
  {key: 'ledger', label: 'کھاتہ', icon: BookOpenCheck},
  {key: 'labour', label: 'دیہاڑی', icon: HardHat},
  {key: 'five', label: '5 روپے', icon: Coins},
  {key: 'ten', label: '10 روپے', icon: Wallet},
  {key: 'chak', label: 'چک', icon: Grid3x3},
];

const AppShell: React.FC = () => {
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [licenseState, setLicenseState] = useState<LocalLicenseState>(() => getLocalLicenseState());

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 1100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const verifyBlacklist = async () => {
      const current = getLocalLicenseState();
      const result = await checkBlacklistOnline(current.phoneLast10, current.deviceId);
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
    setDrawerOpen(false);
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
      notify('ڈیٹا ریفریش ہو گیا۔');
    } else {
      notify('آف لائن موڈ — محفوظ ڈیٹا تازہ ہو گیا۔', 'info');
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
      setDrawerOpen(false);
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
    setDrawerOpen(false);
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
            ابوحماد آسان کاروبار
          </h1>
          <p className="text-sm text-white/75 tracking-wide mt-2">AbuHamad Asaan Karobar</p>
          <div className="mt-7 h-0.5 w-24 rounded-full bg-gradient-to-l from-transparent via-[#D4AF37] to-transparent" />
        </div>
      </div>
    );
  }

  if (licenseState.blocked || (licenseState.unlocked && licenseState.locked)) {
    return (
      <SecurityLockCard
        state={licenseState}
        onUnlocked={(next) => setLicenseState(next)}
        onStateUpdated={(next) => setLicenseState(next)}
      />
    );
  }

  if (!licenseState.unlocked) {
    return (
      <RegistrationCard
        initialState={licenseState}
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
            <p className="text-sm text-[#092D26]/70">ڈیٹا لوڈ ہو رہا ہے...</p>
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
      case 'five':
        return <PieceAccountPage key="five" bucket="five" initialCustomerId={focusedCustomerId} />;
      case 'ten':
        return <PieceAccountPage key="ten" bucket="ten" initialCustomerId={focusedCustomerId} />;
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
    <div className="min-h-dvh bg-[#F8F0DF] text-[#092D26] flex overflow-x-clip">
      {/* Desktop Sidebar (RTL Right Side) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 xl:w-72 shrink-0 bg-[#092D26] text-white border-l border-[#D4AF37]/25 sticky top-0 h-dvh">
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <BrandLogo customSrc={settings.logoDataUrl} size={46} />
          <div className="min-w-0">
            <div className="font-nastaliq text-lg font-bold text-[#E4C56E] truncate">
              {settings.shopName}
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
            <span>کسٹمر تلاش کریں...</span>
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
                <span className="truncate">{item.label}</span>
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
            <span>ایپ لاک کریں</span>
          </button>
          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Mobile Sticky Header: Menu (☰) | App Name | Search (🔍) */}
        <header className="no-print lg:hidden sticky top-0 z-30 h-[56px] bg-[#092D26] text-white px-2.5 grid grid-cols-[44px_1fr_44px] items-center border-b border-[#D4AF37]/30 shadow-xs">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="w-[42px] h-[42px] flex items-center justify-center rounded-xl text-white hover:bg-white/10 cursor-pointer"
            aria-label="مینو کھولیں"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center justify-center gap-2 min-w-0 cursor-pointer"
          >
            <span className="font-bold text-base text-[#E4C56E] truncate whitespace-nowrap">
              {settings.shopName}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-[42px] h-[42px] flex items-center justify-center rounded-xl text-[#E4C56E] hover:bg-white/10 cursor-pointer"
            aria-label="تلاش کریں"
          >
            <Search className="w-5 h-5" />
          </button>
        </header>

        {/* Main Content Canvas with Smooth Pull-to-Refresh */}
        <PullToRefresh onRefresh={handlePullRefresh}>
          <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3.5 sm:py-6 pb-[calc(92px+env(safe-area-inset-bottom))] lg:pb-10">
            {renderPage()}
          </main>
        </PullToRefresh>
      </div>

      {/* Permanent Subtle Single-Line Bottom Switcher (Watermark-style) */}
      <nav
        aria-label="فوری صفحات"
        className="no-print lg:hidden fixed bottom-0 right-0 left-0 z-40 bg-[#092D26]/92 backdrop-blur-md border-t border-[#D4AF37]/25 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6 h-[52px]">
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
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Line-by-Line Side Menu Drawer (All Folders) */}
      {drawerOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-[75] flex justify-start bg-black/55 backdrop-blur-xs animate-fade-in"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-[82vw] max-w-[310px] h-full bg-[#092D26] text-white border-l border-[#D4AF37]/35 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo customSrc={settings.logoDataUrl} size={38} />
                <div className="font-bold text-sm text-[#E4C56E] truncate">{settings.shopName}</div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="بند کریں"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Line-by-Line Folders List */}
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              <div className="text-[11px] font-semibold text-white/55 px-2 pb-1">
                بنیادی کھاتے
              </div>
              {PRIMARY_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = page === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    className={`w-full min-h-[48px] flex items-center gap-3 px-3.5 rounded-xl text-right text-sm font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#155C47] text-[#E4C56E] border-[#D4AF37]/50'
                        : 'bg-transparent text-white/90 border-transparent hover:bg-white/8'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-3 mt-2 border-t border-white/10 text-[11px] font-semibold text-white/55 px-2 pb-1">
                مزید فولڈرز و سیٹنگز
              </div>
              {MORE_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = page === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    className={`w-full min-h-[48px] flex items-center gap-3 px-3.5 rounded-xl text-right text-sm font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#155C47] text-[#E4C56E] border-[#D4AF37]/50'
                        : 'bg-transparent text-white/90 border-transparent hover:bg-white/8'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3.5 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setShowNewCustomer(true);
                }}
                className="w-full h-[42px] rounded-xl bg-[#D4AF37] text-[#092D26] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>نیا کسٹمر شامل کریں</span>
              </button>
              <button
                type="button"
                onClick={handleLockApp}
                className="w-full h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-[#E4C56E] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>ایپ لاک کریں</span>
              </button>
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}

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
                <Search className="w-4 h-4 text-[#092D26]/55 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="نام، گاؤں یا نمبر تلاش کریں..."
                  className="w-full h-[42px] rounded-xl bg-white text-[#092D26] pr-9 pl-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                className="w-[42px] h-[42px] rounded-xl bg-white/10 text-white flex items-center justify-center cursor-pointer shrink-0"
                aria-label="بند کریں"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[60dvh] overflow-y-auto divide-y divide-[#092D26]/10">
              {searchResults.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-sm text-[#092D26]/65">کوئی کسٹمر نہیں ملا۔</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setShowNewCustomer(true);
                    }}
                    className="h-[38px] px-4 rounded-xl bg-[#155C47] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>نیا کسٹمر شامل کریں</span>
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
                      className="w-full px-4 py-3 flex items-center justify-between gap-2 text-right hover:bg-[#F8F0DF]/65 cursor-pointer"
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
                <span>نیا کسٹمر شامل کریں</span>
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
      <div className="no-print fixed top-16 lg:top-5 left-4 z-[200] flex flex-col gap-2 max-w-[90vw] sm:max-w-sm">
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
    <AppDataProvider>
      <AppShell />
    </AppDataProvider>
  );
}
