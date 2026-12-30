import React, {useRef, useState} from 'react';
import {Ban, ClipboardPaste, Eye, EyeOff, Lock, MessageCircle, Wifi} from 'lucide-react';
import {AppTopBarAndMenu, type AppThemeMode} from './AppTopBarAndMenu';
import {useLanguage} from '../i18n/LanguageContext';
import {
  buildWhatsAppHref,
  extractSixDigitCode,
  LICENSE_CONFIG,
  normalizeDigits,
  verifyAndBindLicenseOnline,
  type LocalLicenseState,
} from '../services/licenseService';

interface SecurityLockCardProps {
  state: LocalLicenseState;
  themeMode?: AppThemeMode;
  onThemeModeChange?: (mode: AppThemeMode) => void;
  onUnlocked: (nextState: LocalLicenseState) => void;
  onStateUpdated: (nextState: LocalLicenseState) => void;
}

export const SecurityLockCard: React.FC<SecurityLockCardProps> = ({
  state,
  themeMode,
  onThemeModeChange,
  onUnlocked,
  onStateUpdated,
}) => {
  const {dir, tr} = useLanguage();
  const [phone, setPhone] = useState(state.phone || '');
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const lockCodeRef = useRef<HTMLInputElement>(null);
  const lastAutoAttemptRef = useRef('');

  const verifyCode = async (rawCode: string, phoneValue = phone) => {
    setErrorMsg('');
    const cleanCode = extractSixDigitCode(rawCode);
    if (cleanCode.length !== 6) {
      setErrorMsg(
        tr('براہِ کرم پورا 6 ہندسوں کا کوڈ درج کریں۔', 'Please enter the full 6-digit license code.')
      );
      return;
    }
    if (!phoneValue.trim()) {
      setErrorMsg(
        tr('براہِ کرم پہلے اپنا موبائل نمبر درج کریں۔', 'Please enter your mobile number first.')
      );
      return;
    }
    if (busy) return;
    lastAutoAttemptRef.current = `${phoneValue.trim()}_${cleanCode}`;
    setBusy(true);
    try {
      const res = await verifyAndBindLicenseOnline({
        phone: phoneValue,
        code: cleanCode,
        name: state.name,
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        if (res.state) onStateUpdated(res.state);
        return;
      }
      if (res.state) {
        onUnlocked(res.state);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyCode(code);
  };

  const handleCodeInput = (raw: string, forceAutoVerify = false) => {
    const clean = extractSixDigitCode(raw);
    setCode(clean);
    setErrorMsg('');
    const key = `${phone.trim()}_${clean}`;
    if (clean.length < 6) {
      lastAutoAttemptRef.current = '';
      return;
    }
    if (
      clean.length === 6 &&
      phone.trim().length >= 10 &&
      !busy &&
      (forceAutoVerify || lastAutoAttemptRef.current !== key)
    ) {
      void verifyCode(clean, phone);
    }
  };

  const handlePasteButton = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        handleCodeInput(text, true);
      }
    } catch {
      lockCodeRef.current?.focus();
    }
  };

  const supportMsg = [
    tr(
      'السلام علیکم! میری ایپ لاک / بلاک ہے، براہِ کرم مدد کریں۔',
      'Assalam-o-Alaikum! My app is locked/blocked, please help.'
    ),
    `${tr('نام', 'Name')}: ${state.name || '-'}`,
    `${tr('موبائل', 'Mobile')}: ${state.phone || phone || '-'}`,
    `${tr('ڈیوائس آئی ڈی', 'Device ID')}: ${state.deviceId}`,
  ].join('\n');

  return (
    <div
      dir={dir}
      className="min-h-dvh bg-gradient-to-b from-[#0D213F] via-[#132E57] to-[#060F1D] text-[#0B192C] flex flex-col items-center justify-start px-3 pt-3.5 pb-24 sm:py-6"
    >
      <div className="w-full max-w-[430px] space-y-3 animate-enter">
        <AppTopBarAndMenu
          compactCard
          showMenuLabelOnDesktop={false}
          themeMode={themeMode}
          onThemeModeChange={onThemeModeChange}
        />
        <div className="relative overflow-hidden rounded-[26px] bg-white shadow-[0_14px_38px_rgba(0,0,0,0.3)] border border-white/80">
          <div className="h-[4px] w-full bg-gradient-to-l from-[#C9A962] via-[#E5CF97] to-[#C9A962]" />

          <div className="px-4 py-6 sm:px-6 text-center space-y-4">
            <div className="flex justify-center">
              <div
                className={`w-[62px] h-[62px] rounded-[18px] shadow-md flex items-center justify-center ${
                  state.blocked
                    ? 'bg-red-100 text-red-700'
                    : 'bg-gradient-to-b from-[#EDD8A3] via-[#C9A962] to-[#A68438] text-[#0B192C]'
                }`}
              >
                {state.blocked ? <Ban className="w-7 h-7" /> : <Lock className="w-7 h-7 stroke-[2.2]" />}
              </div>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-[23px] font-extrabold text-[#0B192C]">
                {state.blocked
                  ? tr('ایپ بلاک کر دی گئی ہے', 'App Blocked')
                  : tr('سیکیورٹی لاک', 'Security Lock')}
              </h1>
              {!state.blocked && (
                <p className="text-[13px] font-semibold leading-[1.7] text-[#243d38]">
                  {tr('محترم', 'Dear')}{' '}
                  <span className="font-extrabold text-[#1E4D8C]">
                    {state.name || tr('کسٹمر', 'Customer')}
                  </span>
                  {tr(
                    '! ایپ دوبارہ کھولنے کے لیے اپنا 6 ہندسوں کا مستقل لائسنس کوڈ درج کریں۔',
                    '! Enter your 6-digit permanent license code to unlock the app.'
                  )}
                </p>
              )}
            </div>

            {!state.blocked && (
              <div className="rounded-full bg-[#EBF0F7] border border-[#C2D1E5] px-4 py-1.5 text-[11.5px] font-extrabold text-[#163A6B] inline-flex items-center justify-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {tr(
                    'صرف تصدیق کے لیے نیٹ • باقی کام آف لائن',
                    'Internet only for verification • Works offline afterwards'
                  )}
                </span>
              </div>
            )}

            <div className="rounded-2xl bg-[#f4f7f8] border border-[#e2e8f0] px-4 py-3 space-y-2 text-center">
              {state.phone && (
                <div className="flex items-center justify-center gap-2 text-[13px]">
                  <span className="font-bold text-[#1e293b]">
                    {tr('موبائل نمبر:', 'Mobile Number:')}
                  </span>
                  <span className="font-num font-extrabold text-[#8B6D2E]">{state.phone}</span>
                </div>
              )}
              <div className="flex items-center justify-center gap-2 text-[13px]">
                <span className="font-bold text-[#1e293b]">
                  {tr('آپ کی ڈیوائس آئی ڈی:', 'Your Device ID:')}
                </span>
                <span className="rounded-lg bg-[#FBF7EE] border-[1.5px] border-[#C9A962] px-2.5 py-0.5 font-num font-extrabold text-[#6E531A] tracking-wider">
                  {state.deviceId}
                </span>
              </div>
            </div>

            {state.blocked ? (
              <div className="space-y-3 text-center">
                <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs font-bold text-red-800 leading-relaxed">
                  {state.blockReason ||
                    tr(
                      'ایڈمن کی طرف سے اس فون یا نمبر کی رسائی معطل کر دی گئی ہے۔',
                      'Access for this phone or device has been suspended by the admin.'
                    )}
                </div>
                <a
                  href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, supportMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-[46px] rounded-2xl bg-[#1E4D8C] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 fill-current" />
                  <span>{tr('واٹس ایپ پر ایڈمن سے رابطہ کریں', 'Contact Admin on WhatsApp')}</span>
                </a>
              </div>
            ) : (
              <form onSubmit={handleUnlock} noValidate className="space-y-3 text-center">
                {errorMsg && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                    {errorMsg}
                  </div>
                )}

                {!state.phone && (
                  <input
                    type="tel"
                    required
                    inputMode="numeric"
                    pattern="[0-9]*"
                    dir="ltr"
                    enterKeyHint="next"
                    autoComplete="tel"
                    maxLength={15}
                    value={phone}
                    onChange={(e) => setPhone(normalizeDigits(e.target.value).slice(0, 15))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        lockCodeRef.current?.focus();
                      }
                    }}
                    placeholder="03001234567"
                    className="w-full h-[46px] rounded-xl border-[1.5px] border-[#C9A962] px-3.5 text-sm font-num text-left focus:outline-none focus:ring-2 focus:ring-[#C9A962]/50"
                  />
                )}

                <label className="block text-[13px] font-extrabold text-[#122640]">
                  {tr('مستقل لائسنس کوڈ (6 ہندسے):', 'Permanent License Code (6 digits):')}
                </label>

                <div className="relative">
                  <input
                    ref={lockCodeRef}
                    type={showCode ? 'text' : 'password'}
                    required
                    inputMode="numeric"
                    pattern="[0-9]*"
                    dir="ltr"
                    enterKeyHint="done"
                    autoComplete="one-time-code"
                    maxLength={12}
                    value={code}
                    onChange={(e) => handleCodeInput(e.target.value)}
                    onPaste={(e) => {
                      const pasted = e.clipboardData?.getData('text') || '';
                      if (pasted) {
                        e.preventDefault();
                        handleCodeInput(pasted, true);
                      }
                    }}
                    placeholder={tr('6 ہندسوں کا کوڈ پیسٹ یا درج کریں', 'Paste or enter 6-digit code')}
                    className={`w-full h-[56px] rounded-[18px] bg-white border-[2px] border-[#C9A962] px-11 text-center font-extrabold font-num text-[#0B192C] placeholder:text-[#94a3b8] placeholder:font-sans placeholder:text-[13px] placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#C9A962]/35 ${
                      code.length > 0 ? 'text-[24px] tracking-[0.45em]' : 'text-[15px] tracking-normal'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((prev) => !prev)}
                    aria-label={
                      showCode
                        ? tr('کوڈ چھپائیں', 'Hide code')
                        : tr('کوڈ دیکھیں', 'Show code')
                    }
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748b] hover:text-[#0B192C] absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showCode ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                  <button
                    type="button"
                    onClick={handlePasteButton}
                    aria-label={tr('کوڈ پیسٹ کریں', 'Paste code')}
                    title={tr('واٹس ایپ کوڈ پیسٹ کریں', 'Paste WhatsApp code')}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-[#1E4D8C] hover:bg-[#EBF0F7] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <ClipboardPaste className="w-[18px] h-[18px]" />
                  </button>
                </div>

                <p className="text-[11px] font-semibold text-[#64748b]">
                  {tr(
                    'واٹس ایپ سے 6 ہندسوں کا کوڈ کاپی کر کے پیسٹ کریں — تصدیق کے بعد خودکار کھل جائے گا۔',
                    'Paste the 6-digit code from WhatsApp — verifies & unlocks automatically.'
                  )}
                </p>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-[48px] rounded-2xl bg-gradient-to-b from-[#E5CF97] via-[#C9A962] to-[#A68438] text-[#0B192C] font-extrabold text-[15px] shadow-[0_6px_16px_rgba(202,138,4,0.38)] cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {busy ? tr('تصدیق ہو رہی ہے...', 'Verifying...') : tr('ان لاک کریں (Unlock App)', 'Unlock App')}
                  </span>
                </button>

                <a
                  href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, supportMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-[44px] rounded-2xl bg-[#1E4D8C] hover:bg-[#163A6B] text-white font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 fill-current" />
                  <span>{tr('واٹس ایپ پر مدد حاصل کریں', 'Get Help on WhatsApp')}</span>
                </a>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
