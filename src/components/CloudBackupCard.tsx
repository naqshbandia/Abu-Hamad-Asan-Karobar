import React, {useEffect, useState} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {Cloud, CloudDownload, CloudUpload, LogOut, ShieldCheck} from 'lucide-react';
import {auth, googleProvider} from '../firebase';
import {createFullBackupSnapshot} from '../db/indexedDb';
import {
  downloadCloudBackup,
  fetchCloudSummary,
  uploadCloudBackup,
  type CloudBackupSummary,
} from '../services/cloudBackup';
import {useAppData} from '../context/AppDataContext';
import {formatDisplayDate, formatDisplayTime} from '../utils/format';
import {ConfirmModal} from './ConfirmModal';

export const CloudBackupCard: React.FC = () => {
  const {settings, ledgerEntries, restoreBackup, notify} = useAppData();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [summary, setSummary] = useState<CloudBackupSummary | null>(null);
  const [busy, setBusy] = useState<'login' | 'backup' | 'restore' | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setSummary(null);
      return;
    }
    let cancelled = false;
    fetchCloudSummary(user.uid)
      .then((res) => {
        if (!cancelled) setSummary(res);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const handleSignIn = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      notify('انٹرنیٹ بند ہے — گوگل سائن ان کے لیے آن لائن ہونا ضروری ہے، باقی ایپ آف لائن کام کر رہی ہے۔', 'info');
      return;
    }
    setBusy('login');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      notify(`خوش آمدید ${cred.user.displayName || cred.user.email || ''} — گوگل اکاؤنٹ جڑ گیا۔`);
    } catch (err) {
      const code = (err as {code?: string})?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        notify('براہِ کرم براؤزر میں پاپ اپ (Popup) کی اجازت دیں اور دوبارہ کوشش کریں۔', 'error');
      } else if (code === 'auth/unauthorized-domain') {
        notify('اس ویب ڈومین کو فائر بیس Authorized Domains میں شامل کریں۔', 'error');
      } else {
        notify('گوگل سائن ان مکمل نہ ہو سکا۔ کروم یا PWA سے کھول کر دوبارہ کوشش کریں۔', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSummary(null);
    notify('گوگل اکاؤنٹ سے سائن آؤٹ ہو گئے۔ موبائل کا ڈیٹا محفوظ ہے۔', 'info');
  };

  const handleBackupNow = async () => {
    if (!user) return;
    setBusy('backup');
    try {
      const snapshot = await createFullBackupSnapshot();
      const result = await uploadCloudBackup(user.uid, snapshot);
      setSummary(result);
      notify(
        `گوگل کلاؤڈ بیک اپ محفوظ ہو گیا (${result.totalCustomers} کسٹمرز، ${result.totalRecords} انٹریز)۔`
      );
    } catch {
      notify('کلاؤڈ بیک اپ میں خرابی ہوئی۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleRestoreConfirmed = async () => {
    if (!user) return;
    setConfirmRestore(false);
    setBusy('restore');
    try {
      const localBillImages = new Map<string, string>();
      for (const e of ledgerEntries) {
        if (e.billImageDataUrl) localBillImages.set(e.id, e.billImageDataUrl);
      }
      const restored = await downloadCloudBackup(user.uid, settings.logoDataUrl, localBillImages);
      if (restored.customers.length === 0 && restored.ledgerEntries.length === 0 && restored.labourEntries.length === 0) {
        notify('اس گوگل اکاؤنٹ پر ابھی کوئی کلاؤڈ بیک اپ موجود نہیں ہے۔', 'info');
        return;
      }
      await restoreBackup(restored);
      notify(
        `کلاؤڈ سے ڈیٹا واپس آ گیا (${restored.customers.length} کسٹمرز)۔`
      );
    } catch {
      notify('کلاؤڈ سے ڈیٹا بحال کرنے میں خرابی ہوئی۔', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-2xl bg-white p-5 border border-[#155C47]/30 shadow-xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-[#155C47] border border-[#155C47]/25 flex items-center justify-center shrink-0">
            <Cloud className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-[#092D26] text-base">
              گوگل کلاؤڈ بیک اپ اور ری اسٹور
            </h3>
            <p className="text-xs text-[#092D26]/65 mt-0.5 leading-relaxed">
              موبائل گم ہونے یا ایپ ڈیلیٹ ہونے پر بھی اپنے اسی گوگل اکاؤنٹ سے سائن ان کر کے سارا ڈیٹا واپس لائیں۔
            </p>
          </div>
        </div>
        <ShieldCheck className="w-5 h-5 text-[#155C47] shrink-0" />
      </div>

      {!authReady ? (
        <div className="text-xs text-[#092D26]/60 py-2">گوگل اکاؤنٹ چیک ہو رہا ہے...</div>
      ) : !user ? (
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleSignIn}
          className="w-full min-h-[46px] px-4 rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
        >
          <Cloud className="w-4 h-4" />
          <span>{busy === 'login' ? 'سائن ان ہو رہا ہے...' : 'گوگل سے سائن ان کریں (Google Sign-In)'}</span>
        </button>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#F8F0DF]/70 border border-[#D4AF37]/45 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#092D26] truncate">
                {user.displayName || 'گوگل اکاؤنٹ'}
              </div>
              <div className="text-xs text-[#092D26]/70 font-num truncate">{user.email}</div>
              {summary?.lastBackupAt && (
                <div className="text-[11px] text-[#155C47] font-semibold mt-1">
                  آخری کلاؤڈ بیک اپ: {formatDisplayDate(summary.lastBackupAt, settings.dateFormat)}{' '}
                  {formatDisplayTime(summary.lastBackupAt)} · {summary.totalCustomers} کسٹمرز ·{' '}
                  {summary.totalRecords} انٹریز
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="h-[34px] px-3 rounded-xl bg-white border border-[#092D26]/20 text-[#092D26] text-xs font-bold inline-flex items-center gap-1 hover:bg-red-50 hover:text-red-700 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>سائن آؤٹ</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleBackupNow}
              className="min-h-[46px] px-4 rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <CloudUpload className="w-4 h-4" />
              <span>{busy === 'backup' ? 'محفوظ ہو رہا ہے...' : 'کلاؤڈ پر بیک اپ محفوظ کریں'}</span>
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setConfirmRestore(true)}
              className="min-h-[46px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E4C56E] text-[#092D26] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <CloudDownload className="w-4 h-4" />
              <span>{busy === 'restore' ? 'واپس آ رہا ہے...' : 'کلاؤڈ سے ڈیٹا واپس لائیں'}</span>
            </button>
          </div>

          <p className="text-[11px] text-[#092D26]/55">
            نوٹ: تمام کھاتہ انٹریز، کسٹمرز، چک بل، 5/10 روپے حساب، دیہاڑی ریکارڈ اور دکان سیٹنگز محفوظ ہوتی ہیں۔ بڑی بل تصاویر موبائل میں ہی محفوظ رہتی ہیں۔
          </p>
        </div>
      )}

      <ConfirmModal
        open={confirmRestore}
        title="کلاؤڈ سے ڈیٹا واپس لائیں"
        message={`کیا آپ اپنے گوگل کلاؤڈ بیک اپ (${summary?.totalCustomers ?? 0} کسٹمرز، ${summary?.totalRecords ?? 0} انٹریز) سے اس موبائل کا ڈیٹا بحال کرنا چاہتے ہیں؟`}
        confirmLabel="جی ہاں، واپس لائیں"
        danger={false}
        onCancel={() => setConfirmRestore(false)}
        onConfirm={handleRestoreConfirmed}
      />
    </section>
  );
};
