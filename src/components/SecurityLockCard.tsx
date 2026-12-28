import React, {useState} from 'react';
import {Ban, KeyRound, Lock, MessageCircle, Smartphone} from 'lucide-react';
import {
  buildWhatsAppHref,
  LICENSE_CONFIG,
  verifyAndBindLicenseOnline,
  type LocalLicenseState,
} from '../services/licenseService';
import {BrandLogo} from './BrandLogo';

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
      className="min-h-dvh bg-[#092D26] text-white flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white text-[#092D26] p-6 border-2 border-[#D4AF37] shadow-2xl space-y-4 animate-enter">
        <div className="flex flex-col items-center text-center gap-2">
          <BrandLogo size={62} />
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center mt-1 ${
              state.blocked ? 'bg-red-100 text-red-700' : 'bg-[#F8F0DF] text-[#092D26]'
            }`}
          >
            {state.blocked ? <Ban className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <h1 className="text-lg font-bold text-[#092D26]">
            {state.blocked ? 'ایپ بلاک کر دی گئی ہے' : 'ایپ سیکیورٹی لاک'}
          </h1>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F8F0DF] px-3 py-1 text-[11px] font-bold text-[#092D26]">
            <Smartphone className="w-3.5 h-3.5 text-[#155C47]" />
            <span>ڈیوائس آئی ڈی:</span>
            <span className="font-num">{state.deviceId}</span>
          </div>
        </div>

        {state.blocked ? (
          <div className="space-y-3 text-center">
            <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs font-semibold text-red-800 leading-relaxed">
              {state.blockReason || 'ایڈمن کی طرف سے اس فون یا نمبر کی رسائی معطل کر دی گئی ہے۔'}
            </div>
            <a
              href={buildWhatsAppHref(LICENSE_CONFIG.adminWhatsappNumber, supportMsg)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-[44px] rounded-2xl bg-[#25D366] text-[#092D26] font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              <span>واٹس ایپ پر ایڈمن سے رابطہ کریں</span>
            </a>
          </div>
        ) : (
          <form onSubmit={handleUnlock} className="space-y-3">
            <p className="text-xs text-[#092D26]/70 text-center">
              ایپ کھولنے کے لیے اپنا موبائل نمبر اور 6 ہندسوں کا مستقل کوڈ درج کریں۔
            </p>

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-800">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">موبائل نمبر</label>
              <input
                type="tel"
                required
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="03001234567"
                className="w-full h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm font-num text-right focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">6 ہندسوں کا مستقل کوڈ</label>
              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="w-full h-[48px] rounded-xl border border-[#092D26]/20 px-3.5 text-center text-xl tracking-[0.4em] font-bold font-num focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
              />
            </div>

            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="w-full h-[46px] rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              <span>{busy ? 'تصدیق ہو رہی ہے...' : 'ایپ ان لاک کریں'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
