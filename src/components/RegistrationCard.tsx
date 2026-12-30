import React, {useState} from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
  Wifi,
  X,
} from 'lucide-react';
import {AppTopBarAndMenu, type AppThemeMode} from './AppTopBarAndMenu';
import {
  buildWhatsAppHref,
  detectPlatform,
  LICENSE_CONFIG,
  normalizeDigits,
  submitRegistration,
  verifyAndBindLicenseOnline,
  type LocalLicenseState,
} from '../services/licenseService';
import {useLanguage} from '../i18n/LanguageContext';

interface RegistrationCardProps {
  initialState: LocalLicenseState;
  themeMode?: AppThemeMode;
  onThemeModeChange?: (mode: AppThemeMode) => void;
  onUnlocked: (nextState: LocalLicenseState) => void;
  onStateUpdated: (nextState: LocalLicenseState) => void;
}

export const RegistrationCard: React.FC<RegistrationCardProps> = ({
  initialState,
  themeMode,
  onThemeModeChange,
  onUnlocked,
  onStateUpdated,
}) => {
  const {dir, isEn, tr} = useLanguage();
  const [name, setName] = useState(initialState.name || '');
  const [phone, setPhone] = useState(initialState.phone || '');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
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
      const res = await submitRegistration({name, phone});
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
    const cleanCode = normalizeDigits(pendingCode);
    if (cleanCode.length !== 6) {
      setPendingUnlockError(
        tr('براہِ کرم پورا 6 ہندسوں کا کوڈ درج کریں۔', 'Please enter the full 6-digit license code.')
      );
      return;
    }
    setPendingUnlockBusy(true);
    try {
      const res = await verifyAndBindLicenseOnline({
        phone: submittedState.phone,
        code: cleanCode,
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
    const cleanCode = normalizeDigits(unlockCode);
    if (cleanCode.length !== 6) {
      setUnlockError(
        tr('براہِ کرم پورا 6 ہندسوں کا کوڈ درج کریں۔', 'Please enter the full 6-digit license code.')
      );
      return;
    }
    setUnlockBusy(true);
    try {
      const res = await verifyAndBindLicenseOnline({
        phone: unlockPhone,
        code: cleanCode,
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
    setShowUnlockModal(true);
  };

  const waText = [
    tr(
      'السلام علیکم! مجھے ابوحماد آسان کاروبار ایپ کی منظوری اور 6 ہندسوں کا OTP کوڈ درکار ہے۔',
      'Assalam-o-Alaikum! I need approval and a 6-digit OTP code for the AbuHamad Asaan Karobar app.'
    ),
    `${tr('نام', 'Name')}: ${(submittedState?.name || name || '-').trim()}`,
    `${tr('موبائل نمبر', 'Mobile Number')}: ${(submittedState?.phone || phone || '-').trim()}`,
    `${tr('ڈیوائس آئی ڈی', 'Device ID')}: ${deviceId}`,
    `${tr('پلیٹ فارم', 'Platform')}: ${platform}`,
    tr(
      `فیس: ${LICENSE_CONFIG.newCustomerFee} روپے (اسکرین شاٹ ساتھ منسلک ہے)`,
      `Fee: Rs. ${LICENSE_CONFIG.newCustomerFee} (screenshot attached)`
    ),
  ].join('\n');

  const waSupportText = [
    tr(
      'السلام علیکم! ابوحماد گرافکس ڈیزائنر سے ایپ رجسٹریشن سے متعلق رہنمائی درکار ہے۔',
      'Assalam-o-Alaikum! I need guidance from AbuHamad Graphics Designer regarding app registration.'
    ),
    `${tr('ڈیوائس آئی ڈی', 'Device ID')}: ${deviceId}`,
    `${tr('پلیٹ فارم', 'Platform')}: ${platform}`,
  ].join('\n');

  const HeaderBar = (
    <AppTopBarAndMenu
      compactCard
      showMenuLabelOnDesktop={false}
      themeMode={themeMode}
      onThemeModeChange={onThemeModeChange}
      extraMenuContent={
        <div className="rounded-2xl bg-white/8 border border-white/15 p-2.5 space-y-1.5">
          <div className="text-[11px] font-bold text-[#ffd700] px-1">
            {tr('رجسٹریشن / لائسنس', 'Registration / License')}
          </div>
          {submittedState && (
            <button
              type="button"
              onClick={() => {
                setName(submittedState.name);
                setPhone(submittedState.phone);
                setSubmittedState(null);
              }}
              className={`w-full h-[38px] flex items-center gap-2 px-3 rounded-xl text-xs font-bold text-white bg-white/10 hover:bg-white/20 cursor-pointer ${
                isEn ? 'text-left' : 'text-right'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
              <span>{tr('نام / نمبر تبدیل کریں', 'Change Name / Number')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openUnlockModal('reunlock')}
            className={`w-full h-[38px] flex items-center gap-2 px-3 rounded-xl text-xs font-bold text-[#ffd700] bg-white/10 hover:bg-white/20 cursor-pointer ${
              isEn ? 'text-left' : 'text-right'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span>{tr('6 ہندسوں کا کوڈ لگائیں', 'Enter 6-Digit Code')}</span>
          </button>
          <div className="px-3 py-1.5 rounded-xl bg-black/25 text-[11px] font-semibold text-white/80 flex items-center justify-between">
            <span>{tr('ڈیوائس آئی ڈی', 'Device ID')}</span>
            <span className="font-num font-bold text-[#ffd700]">{deviceId}</span>
          </div>
        </div>
      }
    />
  );

  // Immediately after submitting Name & Phone (matching Screenshot 1: Security Lock Waiting View)
  if (submittedState) {
    return (
      <div
        dir={dir}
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
                <h2 className="text-[24px] font-extrabold text-[#0b1f1c]">
                  {tr('سیکیورٹی لاک', 'Security Lock')}
                </h2>
                <p className="text-[13.5px] font-semibold leading-[1.75] text-[#243d38]">
                  {isEn ? (
                    <>
                      Dear <span className="font-extrabold text-[#047857]">{submittedState.name}</span>!
                      After paying the fee, send the screenshot on WhatsApp and enter the permanent
                      code received from the admin.
                    </>
                  ) : (
                    <>
                      محترم{' '}
                      <span className="font-extrabold text-[#047857]">{submittedState.name}</span>!
                      فیس ادا کرنے کے بعد واٹس ایپ پر اسکرین شاٹ بھیجیں اور ایڈمن سے موصول شدہ اپنا
                      مستقل کوڈ درج کریں۔
                    </>
                  )}
                </p>
              </div>

              {/* Offline Pill */}
              <div className="rounded-full bg-[#eefaf4] border border-[#b8e6d1] px-4 py-2 text-[12px] font-extrabold text-[#065f46] inline-flex items-center justify-center gap-2 max-w-full">
                <Wifi className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {tr(
                    'صرف پہلی بار تصدیق کے لیے نیٹ • بعد میں زندگی بھر آف لائن',
                    'Internet only once for verification • Offline for life'
                  )}
                </span>
              </div>

              {/* Customer Info Box */}
              <div className="rounded-2xl bg-[#f4f7f8] border border-[#e2e8f0] px-4 py-3.5 space-y-2.5 text-center">
                <div className="flex items-center justify-center gap-2 text-[13.5px]">
                  <span className="font-bold text-[#1e293b]">
                    {tr('موبائل نمبر:', 'Mobile Number:')}
                  </span>
                  <span className="font-num font-extrabold text-[#c26d00]">
                    {submittedState.phone}
                  </span>
                </div>
                <div className="flex items-center justify-center gap-2 text-[13.5px]">
                  <span className="font-bold text-[#1e293b]">
                    {tr('آپ کی ڈیوائس آئی ڈی:', 'Your Device ID:')}
                  </span>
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
              <form onSubmit={handlePendingUnlock} noValidate className="space-y-3 pt-1">
                <label className="block text-[13px] font-extrabold text-[#112925]">
                  {tr('مستقل لائسنس کوڈ (6 ہندسے):', 'Permanent License Code (6 digits):')}
                </label>

                <div className="relative">
                  <input
                    type={showPendingCode ? 'text' : 'password'}
                    required
                    inputMode="numeric"
                    pattern="[0-9]*"
                    dir="ltr"
                    enterKeyHint="done"
                    autoComplete="one-time-code"
                    maxLength={12}
                    value={pendingCode}
                    onChange={(e) =>
                      setPendingCode(normalizeDigits(e.target.value).slice(0, 6))
                    }
                    placeholder={tr('6 ہندسوں کا کوڈ یہاں لکھیں', 'Enter 6-digit code')}
                    className={`w-full h-[58px] rounded-[18px] bg-white border-[2px] border-[#10b981] px-11 text-center font-extrabold font-num text-[#092D26] placeholder:text-[#94a3b8] placeholder:font-sans placeholder:text-[14px] placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#10b981]/35 ${
                      pendingCode.length > 0 ? 'text-[24px] tracking-[0.45em]' : 'text-[16px] tracking-normal'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPendingCode((prev) => !prev)}
                    aria-label={
                      showPendingCode
                        ? tr('کوڈ چھپائیں', 'Hide code')
                        : tr('کوڈ دیکھیں', 'Show code')
                    }
                    className={`w-9 h-9 rounded-lg flex items-center justify-center text-[#64748b] hover:text-[#092D26] absolute top-1/2 -translate-y-1/2 cursor-pointer ${
                      isEn ? 'right-2.5' : 'left-2.5'
                    }`}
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
                  disabled={pendingUnlockBusy}
                  className="w-full h-[50px] rounded-2xl bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#ca8a04] hover:brightness-105 text-[#0b231f] font-extrabold text-[15.5px] shadow-[0_6px_16px_rgba(202,138,4,0.38)] cursor-pointer disabled:opacity-65 inline-flex items-center justify-center gap-2 active:scale-[0.99] transition"
                >
                  <Lock className="w-4.5 h-4.5" />
                  <span>
                    {pendingUnlockBusy
                      ? tr('تصدیق ہو رہی ہے...', 'Verifying...')
                      : tr('ان لاک کریں (Unlock App)', 'Unlock App')}
                  </span>
                </button>
              </form>

              {/* Solid Emerald WhatsApp Screenshot & Code Button */}
              <a
                href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, waText)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] py-2.5 px-3 rounded-2xl bg-[#047857] hover:bg-[#065f46] text-white font-extrabold text-[13.5px] leading-snug text-center shadow-sm inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4.5 h-4.5 fill-current shrink-0" />
                <span>
                  {tr(
                    'واٹس ایپ پر اسکرین شاٹ اور کوڈ حاصل کریں',
                    'Send Screenshot & Get Code on WhatsApp'
                  )}
                </span>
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
                {tr('نام یا موبائل نمبر تبدیل کریں', 'Change Name or Mobile Number')}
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
              <span>
                {tr(
                  'رہنمائی و واٹس ایپ رابطہ • ابوحماد گرافکس ڈیزائنر',
                  'Help & WhatsApp Contact • AbuHamad Graphics Designer'
                )}
              </span>
            </a>
            <div className="text-[11px] font-semibold text-[#99d5c4]/85">
              {tr(
                'سافٹ ویئر پروموٹڈ: ابوحماد گرافکس ڈیزائنر',
                'Promoted by: AbuHamad Graphics Designer'
              )}
            </div>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={dir}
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
                  {tr('رجسٹریشن فیس (لائف ٹائم)', 'Lifetime Registration Fee')}
                </span>
              </div>
              <span className="rounded-full bg-[#047857] text-white px-3.5 py-1 text-xs font-extrabold whitespace-nowrap shrink-0">
                {tr(
                  `${LICENSE_CONFIG.newCustomerFee} روپے`,
                  `Rs ${LICENSE_CONFIG.newCustomerFee}`
                )}
              </span>
            </div>

            {/* Instruction Notice Box */}
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#f2fbf7] border border-[#ccead9] px-3.5 py-2.5">
              <div className="w-5 h-5 rounded-full bg-[#059669] text-white flex items-center justify-center shrink-0 mt-0.5">
                <MessageCircle className="w-3 h-3 fill-current" />
              </div>
              <p className="text-[12.5px] font-semibold leading-[1.65] text-[#11302a]">
                {tr(
                  'رجسٹریشن فیس ادا کرنے کے بعد اس کا اسکرین شاٹ حاصل کر کے واٹس ایپ پر ایڈمن کو بھیج دیں تاکہ آپ کو بروقت OTP کوڈ موصول ہو سکے۔',
                  'After paying the registration fee, send the screenshot to the admin on WhatsApp to receive your OTP code promptly.'
                )}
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
                        {tr('نئے کسٹمرز', 'New Customers')}
                      </span>
                    </div>
                    <span className="rounded-full bg-[#047857] text-white px-2 py-0.5 text-[10px] font-bold whitespace-nowrap shrink-0">
                      {tr(
                        `${LICENSE_CONFIG.newCustomerFee} روپے`,
                        `Rs ${LICENSE_CONFIG.newCustomerFee}`
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold leading-[1.6] text-[#1e3a34]">
                    {tr(
                      'لاگ ان کیلئے نیٹ ضروری، بعد میں مکمل آف لائن۔ اسکرین شاٹ بھیج کر بروقت OTP کوڈ حاصل کریں۔',
                      'Internet required for activation only; fully offline afterwards. Send screenshot to get your OTP code.'
                    )}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#fffdf4] border border-[#f0cf65] p-2.5 flex flex-col justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <RefreshCw className="w-3.5 h-3.5 text-[#b45309] shrink-0" />
                      <span className="text-[12px] font-extrabold text-[#92400e] truncate">
                        {tr('پرانے کسٹمرز', 'Existing Users')}
                      </span>
                    </div>
                    <span className="rounded-full bg-[#d97706] text-white px-2 py-0.5 text-[10px] font-bold whitespace-nowrap shrink-0">
                      {tr(
                        `${LICENSE_CONFIG.reunlockFee} روپے`,
                        `Rs ${LICENSE_CONFIG.reunlockFee}`
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold leading-[1.55] text-[#5c3d0c]">
                    {tr(
                      `پرانی ایپ ہٹا کر یہ نیا ورژن انسٹال کریں اور صرف ${LICENSE_CONFIG.reunlockFee} روپے میں اپڈیٹ کریں۔`,
                      `Remove the old app, install this new version, and update for just Rs ${LICENSE_CONFIG.reunlockFee}.`
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openUnlockModal('reunlock')}
                  className="w-full h-[30px] rounded-xl bg-[#fef3c7] hover:bg-[#fde68a] text-[#78350f] text-[11px] font-extrabold flex items-center justify-between px-2 cursor-pointer transition active:scale-[0.98]"
                >
                  <span className="inline-flex items-center gap-1">
                    <KeyRound className="w-3 h-3" />
                    <span>{tr('پرانا کوڈ لگائیں', 'Enter Existing Code')}</span>
                  </span>
                  <ChevronLeft className={`w-3.5 h-3.5 ${isEn ? 'rotate-180' : ''}`} />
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
                  <span className="text-[#facc15] font-bold">{tr('نام:', 'Title:')}</span>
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
                      <span>{tr('کاپی ہو گیا', 'Copied')}</span>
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

            {/* Section Divider Heading */}
            <div className="flex items-center gap-2.5 pt-0.5">
              <div className="h-px flex-1 bg-[#d1e7dd]" />
              <span className="text-[13.5px] font-extrabold text-[#065f46] whitespace-nowrap">
                {tr('رجسٹریشن فارم پُر کریں', 'Fill Registration Form')}
              </span>
              <div className="h-px flex-1 bg-[#d1e7dd]" />
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                {errorMsg}
              </div>
            )}

            {/* Registration Form */}
            <form onSubmit={handleRegister} noValidate className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    className={`block text-[12px] font-extrabold text-[#112925] mb-1 ${
                      isEn ? 'pl-0.5' : 'pr-0.5'
                    }`}
                  >
                    {tr('اپنا نام:', 'Your Name:')}
                  </label>
                  <div className="relative">
                    <User
                      className={`w-4 h-4 text-[#0f8a5f] absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        isEn ? 'left-2.5' : 'right-2.5'
                      }`}
                    />
                    <input
                      type="text"
                      required
                      enterKeyHint="next"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={tr('محمد خان', 'Muhammad Khan')}
                      className={`w-full h-[42px] rounded-xl bg-white border-[1.5px] border-[#eab308] text-[13px] font-semibold text-[#092D26] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#eab308]/50 ${
                        isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-[12px] font-extrabold text-[#112925] mb-1 ${
                      isEn ? 'pl-0.5' : 'pr-0.5'
                    }`}
                  >
                    {tr('موبائل نمبر:', 'Mobile Number:')}
                  </label>
                  <div className="relative">
                    <Phone
                      className={`w-4 h-4 text-[#0f8a5f] absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        isEn ? 'left-2.5' : 'right-2.5'
                      }`}
                    />
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      pattern="[0-9]*"
                      dir="ltr"
                      enterKeyHint="done"
                      autoComplete="tel"
                      maxLength={15}
                      value={phone}
                      onChange={(e) => setPhone(normalizeDigits(e.target.value).slice(0, 15))}
                      placeholder="03001234567"
                      className={`w-full h-[42px] rounded-xl bg-white border-[1.5px] border-[#eab308] text-[13px] font-num font-semibold text-[#092D26] text-left placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#eab308]/50 ${
                        isEn ? 'pl-8 pr-2' : 'pr-8 pl-2'
                      }`}
                    />
                  </div>
                </div>
              </div>

              <div className="h-[40px] rounded-xl bg-[#f4f7f8] border border-[#e2e8f0] px-3 flex items-center justify-center gap-2">
                <span className="text-[12.5px] font-bold text-[#1e293b]">
                  {tr('آپ کی ڈیوائس آئی ڈی:', 'Your Device ID:')}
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
                <span>
                  {busy
                    ? tr('رجسٹریشن محفوظ ہو رہی ہے...', 'Saving registration...')
                    : tr('فارم رجسٹر کریں اور آگے بڑھیں', 'Register & Continue')}
                </span>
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
            <span>
              {tr(
                'رہنمائی و واٹس ایپ رابطہ • ابوحماد گرافکس ڈیزائنر',
                'Help & WhatsApp Contact • AbuHamad Graphics Designer'
              )}
            </span>
          </a>
          <div className="text-[11px] font-semibold text-[#99d5c4]/85">
            {tr(
              'سافٹ ویئر پروموٹڈ: ابوحماد گرافکس ڈیزائنر',
              'Promoted by: AbuHamad Graphics Designer'
            )}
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
                      ? tr('پرانا کسٹمر / کوڈ سے ان لاک', 'Existing User / Unlock with Code')
                      : tr('لائسنس کوڈ سے ان لاک کریں', 'Unlock with License Code')}
                  </h3>
                  <p className="text-[11px] text-[#475569]">
                    {tr(
                      'ایڈمن کا دیا ہوا 6 ہندسوں کا مستقل کوڈ درج کریں',
                      'Enter the 6-digit permanent code provided by the admin'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowUnlockModal(false)}
                className="w-8 h-8 rounded-lg bg-[#f1f5f9] flex items-center justify-center cursor-pointer"
                aria-label={tr('بند کریں', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {unlockError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                {unlockError}
              </div>
            )}

            <form onSubmit={handleUnlockSubmit} noValidate className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#092D26] mb-1">
                  {tr('رجسٹرڈ موبائل نمبر', 'Registered Mobile Number')}
                </label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  pattern="[0-9]*"
                  dir="ltr"
                  enterKeyHint="next"
                  autoComplete="tel"
                  maxLength={15}
                  value={unlockPhone}
                  onChange={(e) => setUnlockPhone(normalizeDigits(e.target.value).slice(0, 15))}
                  placeholder="03001234567"
                  className="w-full h-[44px] rounded-xl border-[1.5px] border-[#eab308] px-3.5 text-sm font-num text-left focus:outline-none focus:ring-2 focus:ring-[#eab308]/50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#092D26] mb-1">
                  {tr('6 ہندسوں کا مستقل لائسنس کوڈ', '6-Digit Permanent License Code')}
                </label>
                <div className="relative">
                  <input
                    type={showModalCode ? 'text' : 'password'}
                    required
                    inputMode="numeric"
                    pattern="[0-9]*"
                    dir="ltr"
                    enterKeyHint="done"
                    autoComplete="one-time-code"
                    maxLength={12}
                    value={unlockCode}
                    onChange={(e) => setUnlockCode(normalizeDigits(e.target.value).slice(0, 6))}
                    placeholder={tr('6 ہندسوں کا کوڈ یہاں لکھیں', 'Enter 6-digit code')}
                    className={`w-full h-[48px] rounded-xl border-[1.5px] border-[#10b981] px-10 text-center font-extrabold font-num placeholder:text-[#94a3b8] placeholder:font-sans placeholder:text-[13px] placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#10b981]/35 ${
                      unlockCode.length > 0 ? 'text-xl tracking-[0.4em]' : 'text-sm tracking-normal'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalCode((prev) => !prev)}
                    aria-label={
                      showModalCode ? tr('کوڈ چھپائیں', 'Hide code') : tr('کوڈ دیکھیں', 'Show code')
                    }
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-[#64748b] absolute top-1/2 -translate-y-1/2 cursor-pointer ${
                      isEn ? 'right-2' : 'left-2'
                    }`}
                  >
                    {showModalCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={unlockBusy}
                className="w-full h-[46px] rounded-2xl bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#ca8a04] text-[#0b231f] font-extrabold text-sm cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {unlockBusy
                  ? tr('تصدیق ہو رہی ہے...', 'Verifying...')
                  : tr('تصدیق کریں اور کھولیں', 'Verify & Unlock')}
              </button>
            </form>

            <p className="text-[11px] text-[#64748b] text-center leading-relaxed">
              {tr(
                `یہ کوڈ صرف آپ کے موجودہ موبائل (${deviceId}) کے ساتھ محفوظ ہوگا۔ نئے موبائل یا دوبارہ اپڈیٹ (${LICENSE_CONFIG.reunlockFee} روپے) کے لیے واٹس ایپ پر ایڈمن سے رابطہ کریں۔`,
                `This code will be linked only to your current device (${deviceId}). For a new device or update (Rs ${LICENSE_CONFIG.reunlockFee}), contact the admin on WhatsApp.`
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
