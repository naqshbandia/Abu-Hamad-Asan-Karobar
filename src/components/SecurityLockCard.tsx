import React, {useState} from 'react';
import {Ban, Eye, EyeOff, Lock, MessageCircle, Wifi} from 'lucide-react';
import {
  buildWhatsAppHref,
  LICENSE_CONFIG,
  verifyAndBindLicenseOnline,
  type LocalLicenseState,
} from '../services/licenseService';

interface SecurityLockCardProps {
  state: LocalLicenseState;
  onUnlocked: (nextState: LocalLicenseState) => void;
  onStateUpdated: (nextState: LocalLicenseState) => void;
}

export const SecurityLockCard: React.FC<SecurityLockCardProps> = ({
  state,
  onUnlocked,
  onStateUpdated,
}) => {
  const [phone, setPhone] = useState(state.phone || '');
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await verifyAndBindLicenseOnline({phone, code, name: state.name});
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

  const supportMsg = [
    'السلام علیکم! میری ایپ لاک / بلاک ہے، براہِ کرم مدد کریں۔',
    `نام: ${state.name || '-'}`,
    `موبائل: ${state.phone || phone || '-'}`,
    `ڈیوائس آئی ڈی: ${state.deviceId}`,
  ].join('\n');

  return (
    <div
      dir="rtl"
      className="min-h-dvh bg-gradient-to-b from-[#04362f] via-[#064339] to-[#02201c] text-[#092D26] flex flex-col items-center justify-center p-3.5 sm:p-6"
    >
      <div className="w-full max-w-[430px] space-y-3 animate-enter">
        <div className="relative overflow-hidden rounded-[26px] bg-white shadow-[0_14px_38px_rgba(0,0,0,0.3)] border border-white/80">
          <div className="h-[4px] w-full bg-gradient-to-l from-[#10b981] via-[#34d399] to-[#f59e0b]" />

          <div className="px-4 py-6 sm:px-6 text-center space-y-4">
            <div className="flex justify-center">
              <div
                className={`w-[62px] h-[62px] rounded-[18px] shadow-md flex items-center justify-center ${
                  state.blocked
                    ? 'bg-red-100 text-red-700'
                    : 'bg-gradient-to-b from-[#fde047] via-[#eab308] to-[#ca8a04] text-[#0b231f]'
                }`}
              >
                {state.blocked ? <Ban className="w-7 h-7" /> : <Lock className="w-7 h-7 stroke-[2.2]" />}
              </div>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-[23px] font-extrabold text-[#0b1f1c]">
                {state.blocked ? 'ایپ بلاک کر دی گئی ہے' : 'سیکیورٹی لاک'}
              </h1>
              {!state.blocked && (
                <p className="text-[13px] font-semibold leading-[1.7] text-[#243d38]">
                  محترم{' '}
                  <span className="font-extrabold text-[#047857]">
                    {state.name || 'کسٹمر'}
                  </span>
                  ! ایپ دوبارہ کھولنے کے لیے اپنا 6 ہندسوں کا مستقل لائسنس کوڈ درج کریں۔
                </p>
              )}
            </div>

            {!state.blocked && (
              <div className="rounded-full bg-[#eefaf4] border border-[#b8e6d1] px-4 py-1.5 text-[11.5px] font-extrabold text-[#065f46] inline-flex items-center justify-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 shrink-0" />
                <span>صرف تصدیق کے لیے نیٹ • باقی کام آف لائن</span>
              </div>
            )}

            <div className="rounded-2xl bg-[#f4f7f8] border border-[#e2e8f0] px-4 py-3 space-y-2 text-center">
              {state.phone && (
                <div className="flex items-center justify-center gap-2 text-[13px]">
                  <span className="font-bold text-[#1e293b]">موبائل نمبر:</span>
                  <span className="font-num font-extrabold text-[#c26d00]">{state.phone}</span>
                </div>
              )}
              <div className="flex items-center justify-center gap-2 text-[13px]">
                <span className="font-bold text-[#1e293b]">آپ کی ڈیوائس آئی ڈی:</span>
                <span className="rounded-lg bg-[#fffbeb] border-[1.5px] border-[#eab308] px-2.5 py-0.5 font-num font-extrabold text-[#92400e] tracking-wider">
                  {state.deviceId}
                </span>
              </div>
            </div>

            {state.blocked ? (
              <div className="space-y-3 text-center">
                <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs font-bold text-red-800 leading-relaxed">
                  {state.blockReason || 'ایڈمن کی طرف سے اس فون یا نمبر کی رسائی معطل کر دی گئی ہے۔'}
                </div>
                <a
                  href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, supportMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-[46px] rounded-2xl bg-[#047857] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 fill-current" />
                  <span>واٹس ایپ پر ایڈمن سے رابطہ کریں</span>
                </a>
              </div>
            ) : (
              <form onSubmit={handleUnlock} className="space-y-3 text-center">
                {errorMsg && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                    {errorMsg}
                  </div>
                )}

                {!state.phone && (
                  <input
                    type="tel"
                    required
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="03001234567"
                    className="w-full h-[44px] rounded-xl border-[1.5px] border-[#eab308] px-3.5 text-sm font-num text-left focus:outline-none focus:ring-2 focus:ring-[#eab308]/50"
                  />
                )}

                <label className="block text-[13px] font-extrabold text-[#112925]">
                  مستقل لائسنس کوڈ (6 ہندسے):
                </label>

                <div className="relative">
                  <input
                    type={showCode ? 'text' : 'password'}
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full h-[56px] rounded-[18px] bg-white border-[2px] border-[#10b981] px-11 text-center text-[24px] tracking-[0.45em] font-extrabold font-num text-[#092D26] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#10b981]/35"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((prev) => !prev)}
                    aria-label={showCode ? 'کوڈ چھپائیں' : 'کوڈ دیکھیں'}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748b] hover:text-[#092D26] absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showCode ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy || code.length !== 6}
                  className="w-full h-[48px] rounded-2xl bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#ca8a04] text-[#0b231f] font-extrabold text-[15px] shadow-[0_6px_16px_rgba(202,138,4,0.38)] cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>{busy ? 'تصدیق ہو رہی ہے...' : 'ان لاک کریں (Unlock App)'}</span>
                </button>

                <a
                  href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, supportMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-[44px] rounded-2xl bg-[#047857] hover:bg-[#065f46] text-white font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 fill-current" />
                  <span>واٹس ایپ پر مدد حاصل کریں</span>
                </a>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
