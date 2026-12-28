import React, {useEffect, useState} from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Menu,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildWhatsAppHref,
  detectPlatform,
  LICENSE_CONFIG,
  submitRegistration,
  verifyAndBindLicenseOnline,
  type LocalLicenseState,
} from '../services/licenseService';

interface RegistrationCardProps {
  initialState: LocalLicenseState;
  onUnlocked: (nextState: LocalLicenseState) => void;
  onStateUpdated: (nextState: LocalLicenseState) => void;
}

export const RegistrationCard: React.FC<RegistrationCardProps> = ({
  initialState,
  onUnlocked,
  onStateUpdated,
}) => {
  const [name, setName] = useState(initialState.name || '');
  const [phone, setPhone] = useState(initialState.phone || '');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [submittedState, setSubmittedState] = useState<LocalLicenseState | null>(
    initialState.status === 'pending' && initialState.phone ? initialState : null
  );

  // Security Lock / Waiting-for-Code View state (Screenshot 1)
  const [pendingCode, setPendingCode] = useState('');
  const [showPendingCode, setShowPendingCode] = useState(false);
  const [pendingUnlockBusy, setPendingUnlockBusy] = useState(false);
  const [pendingUnlockError, setPendingUnlockError] = useState('');

  // Separate Unlock / Old Customer Modal
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockFeeMode, setUnlockFeeMode] = useState<'new' | 'reunlock'>('reunlock');
  const [unlockPhone, setUnlockPhone] = useState(initialState.phone || '');
  const [unlockCode, setUnlockCode] = useState('');
  const [showModalCode, setShowModalCode] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  const deviceId = initialState.deviceId;
  const platform = detectPlatform();

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleCopyEasypaisa = async () => {
    try {
      await navigator.clipboard.writeText(LICENSE_CONFIG.easypaisaNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = LICENSE_CONFIG.easypaisaNumber;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.focus();
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        setCopied(false);
      }
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setPendingUnlockError('');
    setBusy(true);
    try {
      const res = await submitRegistration({name, phone, feeType: 'new'});
      if (!res.ok) {
        setErrorMsg(res.message);
        if (res.state) onStateUpdated(res.state);
        return;
      }
      if (res.state) {
        setSubmittedState(res.state);
        onStateUpdated(res.state);
      }
      setUnlockPhone(phone);
      setPendingCode('');
    } finally {
      setBusy(false);
    }
  };

  const handlePendingUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittedState) return;
    setPendingUnlockError('');
    setPendingUnlockBusy(true);
    try {
      const res = await verifyAndBindLicenseOnline({
        phone: submittedState.phone,
        code: pendingCode,
        name: submittedState.name,
      });
      if (!res.ok) {
        setPendingUnlockError(res.message);
        if (res.state) onStateUpdated(res.state);
        return;
      }
      if (res.state) {
        onUnlocked(res.state);
      }
    } finally {
      setPendingUnlockBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    setUnlockBusy(true);
    try {
      const res = await verifyAndBindLicenseOnline({
        phone: unlockPhone,
        code: unlockCode,
        name: name || submittedState?.name || '',
      });
      if (!res.ok) {
        setUnlockError(res.message);
        if (res.state) onStateUpdated(res.state);
        return;
      }
      if (res.state) {
        onUnlocked(res.state);
      }
    } finally {
      setUnlockBusy(false);
    }
  };

  const openUnlockModal = (mode: 'new' | 'reunlock') => {
    setUnlockError('');
    setUnlockFeeMode(mode);
    if (!unlockPhone && (submittedState?.phone || phone)) {
      setUnlockPhone(submittedState?.phone || phone);
    }
    setShowQuickMenu(false);
    setShowUnlockModal(true);
  };

  const waText = [
    'السلام علیکم! مجھے ابوحماد آسان کاروبار ایپ کی منظوری اور 6 ہندسوں کا OTP کوڈ درکار ہے۔',
    `نام: ${(submittedState?.name || name || '-').trim()}`,
    `موبائل نمبر: ${(submittedState?.phone || phone || '-').trim()}`,
    `ڈیوائس آئی ڈی: ${deviceId}`,
    `پلیٹ فارم: ${platform}`,
    `فیس: ${LICENSE_CONFIG.newCustomerFee} روپے (اسکرین شاٹ ساتھ منسلک ہے)`,
  ].join('\n');

  const waSupportText = [
    'السلام علیکم! ابوحماد گرافکس ڈیزائنر سے ایپ رجسٹریشن سے متعلق رہنمائی درکار ہے۔',
    `ڈیوائس آئی ڈی: ${deviceId}`,
    `پلیٹ فارم: ${platform}`,
  ].join('\n');

  const HeaderBar = (
    <header className="relative flex items-center justify-between gap-2 rounded-[22px] bg-white px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.22)]">
      {/* Right (RTL Start): AH Monogram + Brand Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-11 h-11 rounded-[14px] bg-[#0f1f24] text-white flex items-center justify-center font-extrabold text-base tracking-tight shrink-0 shadow-sm">
          AH
        </div>
        <div className="min-w-0 leading-tight">
          <h1 className="text-[17px] font-extrabold text-[#0b1f1c] truncate">
            ابوحماد گرافکس
          </h1>
          <p className="text-[11px] font-medium text-[#526965] truncate">
            آسان کاروبار و حساب کتاب
          </p>
        </div>
      </div>

      {/* Left (RTL End): Online Status + Menu Button */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          title={online ? 'آن لائن' : 'آف لائن'}
          className={`w-10 h-10 rounded-[13px] border flex items-center justify-center ${
            online
              ? 'bg-[#f4fbf8] border-[#cde8db] text-[#0f8a5f]'
              : 'bg-amber-50 border-amber-200 text-amber-600'
          }`}
        >
          {online ? <Wifi className="w-[18px] h-[18px]" /> : <WifiOff className="w-[18px] h-[18px]" />}
        </div>

        <button
          type="button"
          onClick={() => setShowQuickMenu((prev) => !prev)}
          aria-label="مینیو"
          className="w-10 h-10 rounded-[13px] bg-[#0f1f24] text-white flex items-center justify-center cursor-pointer hover:bg-[#173139] active:scale-95 transition"
        >
          <Menu className="w-[18px] h-[18px]" />
        </button>
      </div>

      {/* Compact Dropdown Quick Menu */}
      {showQuickMenu && (
        <div className="absolute left-3 top-[64px] z-30 w-56 rounded-2xl bg-white border border-[#cde8db] shadow-xl p-1.5 space-y-1 animate-fade-in">
          {submittedState && (
            <button
              type="button"
              onClick={() => {
                setShowQuickMenu(false);
                setName(submittedState.name);
                setPhone(submittedState.phone);
                setSubmittedState(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-[#092D26] hover:bg-[#f2fbf7] cursor-pointer text-right"
            >
              <RefreshCw className="w-4 h-4 text-[#047857] shrink-0" />
              <span>نام / نمبر تبدیل کریں</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openUnlockModal('reunlock')}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-[#092D26] hover:bg-[#f2fbf7] cursor-pointer text-right"
          >
            <KeyRound className="w-4 h-4 text-[#b47800] shrink-0" />
            <span>6 ہندسوں کا کوڈ لگائیں</span>
          </button>
          <a
            href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, waSupportText)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setShowQuickMenu(false)}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-[#092D26] hover:bg-[#f2fbf7]"
          >
            <MessageCircle className="w-4 h-4 text-[#16a34a] shrink-0" />
            <span>واٹس ایپ سپورٹ</span>
          </a>
          <div className="px-3 py-2 rounded-xl bg-[#f4f7f8] text-[11px] font-semibold text-[#475569] flex items-center justify-between">
            <span>ڈیوائس آئی ڈی</span>
            <span className="font-num font-bold text-[#092D26]">{deviceId}</span>
          </div>
        </div>
      )}
    </header>
  );

  // Immediately after submitting Name & Phone (matching Screenshot 1: Security Lock Waiting View)
  if (submittedState) {
    return (
      <div
        dir="rtl"
        className="min-h-dvh bg-gradient-to-b from-[#04362f] via-[#064339] to-[#02201c] text-[#092D26] flex flex-col items-center justify-start px-3 py-3.5 sm:py-6"
      >
        <div className="w-full max-w-[430px] space-y-3 animate-enter">
          {HeaderBar}

          <main className="relative overflow-hidden rounded-[26px] bg-white shadow-[0_14px_38px_rgba(0,0,0,0.3)] border border-white/80">
            <div className="h-[4px] w-full bg-gradient-to-l from-[#10b981] via-[#34d399] to-[#f59e0b]" />

            <div className="px-4 py-6 sm:px-6 text-center space-y-4">
              {/* Gold Lock Square Badge */}
              <div className="flex justify-center">
                <div className="w-[62px] h-[62px] rounded-[18px] bg-gradient-to-b from-[#fde047] via-[#eab308] to-[#ca8a04] shadow-[0_8px_20px_rgba(202,138,4,0.35)] flex items-center justify-center text-[#0b231f]">
                  <Lock className="w-7 h-7 stroke-[2.2]" />
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="text-[24px] font-extrabold text-[#0b1f1c]">سیکیورٹی لاک</h2>
                <p className="text-[13.5px] font-semibold leading-[1.75] text-[#243d38]">
                  محترم{' '}
                  <span className="font-extrabold text-[#047857]">{submittedState.name}</span>!
                  فیس ادا کرنے کے بعد واٹس ایپ پر اسکرین شاٹ بھیجیں اور ایڈمن سے موصول شدہ اپنا
                  مستقل کوڈ درج کریں۔
                </p>
              </div>

              {/* Offline Pill */}
              <div className="rounded-full bg-[#eefaf4] border border-[#b8e6d1] px-4 py-2 text-[12px] font-extrabold text-[#065f46] inline-flex items-center justify-center gap-2 max-w-full">
                <Wifi className="w-3.5 h-3.5 shrink-0" />
                <span>صرف پہلی بار تصدیق کے لیے نیٹ • بعد میں زندگی بھر آف لائن</span>
              </div>

              {/* Customer Info Box */}
              <div className="rounded-2xl bg-[#f4f7f8] border border-[#e2e8f0] px-4 py-3.5 space-y-2.5 text-center">
                <div className="flex items-center justify-center gap-2 text-[13.5px]">
                  <span className="font-bold text-[#1e293b]">موبائل نمبر:</span>
                  <span className="font-num font-extrabold text-[#c26d00]">
                    {submittedState.phone}
                  </span>
                </div>
                <div className="flex items-center justify-center gap-2 text-[13.5px]">
                  <span className="font-bold text-[#1e293b]">آپ کی ڈیوائس آئی ڈی:</span>
                  <span className="rounded-lg bg-[#fffbeb] border-[1.5px] border-[#eab308] px-2.5 py-0.5 font-num font-extrabold text-[#92400e] tracking-wider">
                    {deviceId}
                  </span>
                </div>
              </div>

              {pendingUnlockError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                  {pendingUnlockError}
                </div>
              )}

              {/* 6-Digit Permanent Code Form */}
              <form onSubmit={handlePendingUnlock} className="space-y-3 pt-1">
                <label className="block text-[13px] font-extrabold text-[#112925]">
                  مستقل لائسنس کوڈ (6 ہندسے):
                </label>

                <div className="relative">
                  <input
                    type={showPendingCode ? 'text' : 'password'}
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={pendingCode}
                    onChange={(e) =>
                      setPendingCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="••••••"
                    className="w-full h-[58px] rounded-[18px] bg-white border-[2px] border-[#10b981] px-11 text-center text-[24px] tracking-[0.45em] font-extrabold font-num text-[#092D26] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#10b981]/35"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPendingCode((prev) => !prev)}
                    aria-label={showPendingCode ? 'کوڈ چھپائیں' : 'کوڈ دیکھیں'}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748b] hover:text-[#092D26] absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showPendingCode ? (
                      <EyeOff className="w-[18px] h-[18px]" />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </div>

                {/* Glossy Gold Unlock Button */}
                <button
                  type="submit"
                  disabled={pendingUnlockBusy || pendingCode.length !== 6}
                  className="w-full h-[50px] rounded-2xl bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#ca8a04] hover:brightness-105 text-[#0b231f] font-extrabold text-[15.5px] shadow-[0_6px_16px_rgba(202,138,4,0.38)] cursor-pointer disabled:opacity-65 inline-flex items-center justify-center gap-2 active:scale-[0.99] transition"
                >
                  <Lock className="w-4.5 h-4.5" />
                  <span>
                    {pendingUnlockBusy ? 'تصدیق ہو رہی ہے...' : 'ان لاک کریں (Unlock App)'}
                  </span>
                </button>
              </form>

              {/* Solid Emerald WhatsApp Screenshot & Code Button */}
              <a
                href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, waText)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-[48px] rounded-2xl bg-[#047857] hover:bg-[#065f46] text-white font-extrabold text-[14.5px] shadow-sm inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4.5 h-4.5 fill-current" />
                <span>واٹس ایپ پر اسکرین شاٹ اور کوڈ حاصل کریں</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  setName(submittedState.name);
                  setPhone(submittedState.phone);
                  setSubmittedState(null);
                  setPendingUnlockError('');
                }}
                className="text-xs font-bold text-[#64748b] hover:text-[#047857] underline underline-offset-4 cursor-pointer"
              >
                نام یا موبائل نمبر تبدیل کریں
              </button>
            </div>
          </main>

          <footer className="pt-1 pb-2 text-center space-y-1">
            <a
              href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, waSupportText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 text-[12px] font-bold text-[#d1fae5] hover:text-[#fde047] transition"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#34d399]" />
              <span>رہنمائی و واٹس ایپ رابطہ • ابوحماد گرافکس ڈیزائنر</span>
            </a>
            <div className="text-[11px] font-semibold text-[#99d5c4]/85">
              سافٹ ویئر پروموٹڈ: ابوحماد گرافکس ڈیزائنر
            </div>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="min-h-dvh bg-gradient-to-b from-[#04362f] via-[#064339] to-[#02201c] text-[#092D26] flex flex-col items-center justify-start px-3 py-3.5 sm:py-6"
    >
      <div className="w-full max-w-[430px] space-y-3 animate-enter">
        {HeaderBar}

        {/* Main White Registration Card */}
        <main className="relative overflow-hidden rounded-[26px] bg-white shadow-[0_14px_38px_rgba(0,0,0,0.3)] border border-white/80">
          <div className="h-[4px] w-full bg-gradient-to-l from-[#10b981] via-[#34d399] to-[#f59e0b]" />

          <div className="p-3.5 sm:p-4 space-y-3">
            {/* Fee Banner Pill */}
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f2fbf7] border border-[#b8e6d1] px-3.5 py-2.5 shadow-[0_1px_4px_rgba(15,138,95,0.06)]">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-5 h-5 text-[#047857] shrink-0" />
                <span className="text-[15px] font-extrabold text-[#0b2e26] truncate">
                  رجسٹریشن فیس (لائف ٹائم)
                </span>
              </div>
              <span className="rounded-full bg-[#047857] text-white px-3.5 py-1 text-xs font-extrabold whitespace-nowrap shrink-0">
                {LICENSE_CONFIG.newCustomerFee} روپے
              </span>
            </div>

            {/* Instruction Notice Box */}
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#f2fbf7] border border-[#ccead9] px-3.5 py-2.5">
              <div className="w-5 h-5 rounded-full bg-[#059669] text-white flex items-center justify-center shrink-0 mt-0.5">
                <MessageCircle className="w-3 h-3 fill-current" />
              </div>
              <p className="text-[12.5px] font-semibold leading-[1.65] text-[#11302a]">
                رجسٹریشن فیس ادا کرنے کے بعد اس کا اسکرین شاٹ حاصل کر کے واٹس ایپ پر ایڈمن کو بھیج دیں تاکہ آپ کو بروقت OTP کوڈ موصول ہو سکے۔
              </p>
            </div>

            {/* Side-by-Side New vs Old Customers Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-[#f4fbf8] border border-[#b8e6d1] p-2.5 flex flex-col justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <Wifi className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                      <span className="text-[12px] font-extrabold text-[#065f46] truncate">
                        نئے کسٹمرز
                      </span>
                    </div>
                    <span className="rounded-full bg-[#047857] text-white px-2 py-0.5 text-[10px] font-bold whitespace-nowrap shrink-0">
                      {LICENSE_CONFIG.newCustomerFee} روپے
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold leading-[1.6] text-[#1e3a34]">
                    لاگ ان کیلئے نیٹ ضروری، بعد میں مکمل آف لائن۔ اسکرین شاٹ بھیج کر بروقت OTP کوڈ حاصل کریں۔
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#fffdf4] border border-[#f0cf65] p-2.5 flex flex-col justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <RefreshCw className="w-3.5 h-3.5 text-[#b45309] shrink-0" />
                      <span className="text-[12px] font-extrabold text-[#92400e] truncate">
                        پرانے کسٹمرز
                      </span>
                    </div>
                    <span className="rounded-full bg-[#d97706] text-white px-2 py-0.5 text-[10px] font-bold whitespace-nowrap shrink-0">
                      {LICENSE_CONFIG.reunlockFee} روپے
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold leading-[1.55] text-[#5c3d0c]">
                    پرانی ایپ ہٹا کر یہ نیا ورژن انسٹال کریں اور صرف {LICENSE_CONFIG.reunlockFee} روپے میں اپڈیٹ کریں۔
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openUnlockModal('reunlock')}
                  className="w-full h-[30px] rounded-xl bg-[#fef3c7] hover:bg-[#fde68a] text-[#78350f] text-[11px] font-extrabold flex items-center justify-between px-2 cursor-pointer transition active:scale-[0.98]"
                >
                  <span className="inline-flex items-center gap-1">
                    <KeyRound className="w-3 h-3" />
                    <span>پرانا کوڈ لگائیں</span>
                  </span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Dark Emerald Easypaisa Card */}
            <div className="rounded-2xl bg-gradient-to-l from-[#022c22] via-[#053f32] to-[#01241c] border border-[#c9a227]/75 px-3.5 py-3 text-white shadow-inner space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="inline-flex items-center gap-1.5 font-extrabold text-[#34d399]">
                  <Smartphone className="w-4 h-4" />
                  <span className="font-num tracking-wide text-[13px]">easypaisa</span>
                </div>
                <div className="flex items-center gap-1 min-w-0 truncate">
                  <span className="text-[#facc15] font-bold">نام:</span>
                  <span className="font-num font-bold text-[#fde047] text-[12.5px] truncate">
                    {LICENSE_CONFIG.easypaisaAccountTitle}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="font-num text-[21px] sm:text-[22px] font-extrabold tracking-[0.06em] text-white leading-none">
                  {LICENSE_CONFIG.easypaisaNumber}
                </div>
                <button
                  type="button"
                  onClick={handleCopyEasypaisa}
                  className="h-[34px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/35 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#34d399]" />
                      <span>کاپی ہو گیا</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>کاپی</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Section Divider Heading */}
            <div className="flex items-center gap-2.5 pt-0.5">
              <div className="h-px flex-1 bg-[#d1e7dd]" />
              <span className="text-[13.5px] font-extrabold text-[#065f46] whitespace-nowrap">
                رجسٹریشن فارم پُر کریں
              </span>
              <div className="h-px flex-1 bg-[#d1e7dd]" />
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                {errorMsg}
              </div>
            )}

            {/* Registration Form */}
            <form onSubmit={handleRegister} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[12px] font-extrabold text-[#112925] mb-1 pr-0.5">
                    اپنا نام:
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#0f8a5f] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="محمد خان"
                      className="w-full h-[42px] rounded-xl bg-white border-[1.5px] border-[#eab308] pr-8 pl-2.5 text-[13px] font-semibold text-[#092D26] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#eab308]/50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-extrabold text-[#112925] mb-1 pr-0.5">
                    موبائل نمبر:
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#0f8a5f] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      required
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03001234567"
                      className="w-full h-[42px] rounded-xl bg-white border-[1.5px] border-[#eab308] pr-8 pl-2 text-[13px] font-num font-semibold text-[#092D26] text-left placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#eab308]/50"
                    />
                  </div>
                </div>
              </div>

              <div className="h-[40px] rounded-xl bg-[#f4f7f8] border border-[#e2e8f0] px-3 flex items-center justify-center gap-2">
                <span className="text-[12.5px] font-bold text-[#1e293b]">
                  آپ کی ڈیوائس آئی ڈی:
                </span>
                <span className="rounded-lg bg-[#fffbeb] border-[1.5px] border-[#eab308] px-2.5 py-0.5 font-num font-extrabold text-[13px] text-[#92400e] tracking-wider">
                  {deviceId}
                </span>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-[48px] rounded-2xl bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#ca8a04] hover:brightness-105 text-[#0b231f] font-extrabold text-[15px] shadow-[0_6px_16px_rgba(202,138,4,0.38)] cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 active:scale-[0.99] transition"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>{busy ? 'رجسٹریشن محفوظ ہو رہی ہے...' : 'فارم رجسٹر کریں اور آگے بڑھیں'}</span>
              </button>
            </form>
          </div>
        </main>

        <footer className="pt-1 pb-2 text-center space-y-1">
          <a
            href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, waSupportText)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 text-[12px] font-bold text-[#d1fae5] hover:text-[#fde047] transition"
          >
            <MessageCircle className="w-3.5 h-3.5 text-[#34d399]" />
            <span>رہنمائی و واٹس ایپ رابطہ • ابوحماد گرافکس ڈیزائنر</span>
          </a>
          <div className="text-[11px] font-semibold text-[#99d5c4]/85">
            سافٹ ویئر پروموٹڈ: ابوحماد گرافکس ڈیزائنر
          </div>
        </footer>
      </div>

      {/* Inline Unlock / Existing Customer Modal */}
      {showUnlockModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setShowUnlockModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 border-2 border-[#eab308]/70 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#04362f] text-[#fde047] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-[#092D26]">
                    {unlockFeeMode === 'reunlock'
                      ? 'پرانا کسٹمر / کوڈ سے ان لاک'
                      : 'لائسنس کوڈ سے ان لاک کریں'}
                  </h3>
                  <p className="text-[11px] text-[#475569]">
                    ایڈمن کا دیا ہوا 6 ہندسوں کا مستقل کوڈ درج کریں
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowUnlockModal(false)}
                className="w-8 h-8 rounded-lg bg-[#f1f5f9] flex items-center justify-center cursor-pointer"
                aria-label="بند کریں"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {unlockError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                {unlockError}
              </div>
            )}

            <form onSubmit={handleUnlockSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#092D26] mb-1">
                  رجسٹرڈ موبائل نمبر
                </label>
                <input
                  type="tel"
                  required
                  inputMode="tel"
                  value={unlockPhone}
                  onChange={(e) => setUnlockPhone(e.target.value)}
                  placeholder="03001234567"
                  className="w-full h-[44px] rounded-xl border-[1.5px] border-[#eab308] px-3.5 text-sm font-num text-left focus:outline-none focus:ring-2 focus:ring-[#eab308]/50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#092D26] mb-1">
                  6 ہندسوں کا مستقل کوڈ
                </label>
                <div className="relative">
                  <input
                    type={showModalCode ? 'text' : 'password'}
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={unlockCode}
                    onChange={(e) => setUnlockCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full h-[48px] rounded-xl border-[1.5px] border-[#10b981] px-10 text-center text-xl tracking-[0.4em] font-extrabold font-num focus:outline-none focus:ring-2 focus:ring-[#10b981]/35"
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalCode((prev) => !prev)}
                    aria-label={showModalCode ? 'کوڈ چھپائیں' : 'کوڈ دیکھیں'}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[#64748b] absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showModalCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={unlockBusy || unlockCode.length !== 6}
                className="w-full h-[46px] rounded-2xl bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#ca8a04] text-[#0b231f] font-extrabold text-sm cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {unlockBusy ? 'تصدیق ہو رہی ہے...' : 'تصدیق کریں اور کھولیں'}
              </button>
            </form>

            <p className="text-[11px] text-[#64748b] text-center leading-relaxed">
              یہ کوڈ صرف آپ کے موجودہ موبائل ({deviceId}) کے ساتھ محفوظ ہوگا۔ نئے موبائل یا دوبارہ اپڈیٹ ({LICENSE_CONFIG.reunlockFee} روپے) کے لیے واٹس ایپ پر ایڈمن سے رابطہ کریں۔
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
