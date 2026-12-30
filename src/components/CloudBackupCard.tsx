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
import {useLanguage} from '../i18n/LanguageContext';
import {formatDisplayDate, formatDisplayTime} from '../utils/format';
import {ConfirmModal} from './ConfirmModal';

export const CloudBackupCard: React.FC = () => {
  const {tr} = useLanguage();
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
      notify(
        tr(
          'انٹرنیٹ بند ہے — گوگل سائن ان کے لیے آن لائن ہونا ضروری ہے، باقی ایپ آف لائن کام کر رہی ہے۔',
          'Offline — internet is required for Google Sign-In. The rest of the app works offline.'
        ),
        'info'
      );
      return;
    }
    setBusy('login');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      notify(
        tr(
          `خوش آمدید ${cred.user.displayName || cred.user.email || ''} — گوگل اکاؤنٹ جڑ گیا۔`,
          `Welcome ${cred.user.displayName || cred.user.email || ''} — Google account connected.`
        )
      );
    } catch (err) {
      const code = (err as {code?: string})?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        notify(
          tr(
            'براہِ کرم براؤزر میں پاپ اپ (Popup) کی اجازت دیں اور دوبارہ کوشش کریں۔',
            'Please allow popups in your browser and try again.'
          ),
          'error'
        );
      } else if (code === 'auth/unauthorized-domain') {
        notify(
          tr(
            'اس ویب ڈومین کو فائر بیس Authorized Domains میں شامل کریں۔',
            'Add this web domain to Firebase Authorized Domains.'
          ),
          'error'
        );
      } else {
        notify(
          tr(
            'گوگل سائن ان مکمل نہ ہو سکا۔ کروم یا PWA سے کھول کر دوبارہ کوشش کریں۔',
            'Google Sign-In failed. Try opening in Chrome or the installed PWA.'
          ),
          'error'
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSummary(null);
    notify(
      tr(
        'گوگل اکاؤنٹ سے سائن آؤٹ ہو گئے۔ موبائل کا ڈیٹا محفوظ ہے۔',
        'Signed out from Google. Your device data remains safe.'
      ),
      'info'
    );
  };

  const handleBackupNow = async () => {
    if (!user) return;
    setBusy('backup');
    try {
      const snapshot = await createFullBackupSnapshot();
      const result = await uploadCloudBackup(user.uid, snapshot);
      setSummary(result);
      notify(
        tr(
          `گوگل کلاؤڈ بیک اپ محفوظ ہو گیا (${result.totalCustomers} کسٹمرز، ${result.totalRecords} انٹریز)۔`,
          `Cloud backup saved (${result.totalCustomers} customers, ${result.totalRecords} entries).`
        )
      );
    } catch {
      notify(
        tr(
          'کلاؤڈ بیک اپ میں خرابی ہوئی۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
          'Cloud backup failed. Check your internet and try again.'
        ),
        'error'
      );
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
        notify(
          tr(
            'اس گوگل اکاؤنٹ پر ابھی کوئی کلاؤڈ بیک اپ موجود نہیں ہے۔',
            'No cloud backup found for this Google account.'
          ),
          'info'
        );
        return;
      }
      await restoreBackup(restored);
      notify(
        tr(
          `کلاؤڈ سے ڈیٹا واپس آ گیا (${restored.customers.length} کسٹمرز)۔`,
          `Cloud data restored (${restored.customers.length} customers).`
        )
      );
    } catch {
      notify(
        tr('کلاؤڈ سے ڈیٹا بحال کرنے میں خرابی ہوئی۔', 'Failed to restore data from cloud.'),
        'error'
      );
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
              {tr('گوگل کلاؤڈ بیک اپ اور ری اسٹور', 'Google Cloud Backup & Restore')}
            </h3>
            <p className="text-xs text-[#092D26]/65 mt-0.5 leading-relaxed">
              {tr(
                'موبائل گم ہونے یا ایپ ڈیلیٹ ہونے پر بھی اپنے اسی گوگل اکاؤنٹ سے سائن ان کر کے سارا ڈیٹا واپس لائیں۔',
                'Sign in with the same Google account anytime to recover all your data on a new device.'
              )}
            </p>
          </div>
        </div>
        <ShieldCheck className="w-5 h-5 text-[#155C47] shrink-0" />
      </div>

      {!authReady ? (
        <div className="text-xs text-[#092D26]/60 py-2">
          {tr('گوگل اکاؤنٹ چیک ہو رہا ہے...', 'Checking Google account...')}
        </div>
      ) : !user ? (
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleSignIn}
          className="w-full min-h-[46px] px-4 rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
        >
          <Cloud className="w-4 h-4" />
          <span>
            {busy === 'login'
              ? tr('سائن ان ہو رہا ہے...', 'Signing in...')
              : tr('گوگل سے سائن ان کریں (Google Sign-In)', 'Sign in with Google')}
          </span>
        </button>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#F8F0DF]/70 border border-[#D4AF37]/45 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#092D26] truncate">
                {user.displayName || tr('گوگل اکاؤنٹ', 'Google Account')}
              </div>
              <div className="text-xs text-[#092D26]/70 font-num truncate">{user.email}</div>
              {summary?.lastBackupAt && (
                <div className="text-[11px] text-[#155C47] font-semibold mt-1">
                  {tr('آخری کلاؤڈ بیک اپ', 'Last cloud backup')}:{' '}
                  {formatDisplayDate(summary.lastBackupAt, settings.dateFormat)}{' '}
                  {formatDisplayTime(summary.lastBackupAt)} · {summary.totalCustomers}{' '}
                  {tr('کسٹمرز', 'customers')} · {summary.totalRecords}{' '}
                  {tr('انٹریز', 'entries')}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="h-[34px] px-3 rounded-xl bg-white border border-[#092D26]/20 text-[#092D26] text-xs font-bold inline-flex items-center gap-1 hover:bg-red-50 hover:text-red-700 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{tr('سائن آؤٹ', 'Sign Out')}</span>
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
              <span>
                {busy === 'backup'
                  ? tr('محفوظ ہو رہا ہے...', 'Saving...')
                  : tr('کلاؤڈ پر بیک اپ محفوظ کریں', 'Save Backup to Cloud')}
              </span>
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setConfirmRestore(true)}
              className="min-h-[46px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E4C56E] text-[#092D26] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <CloudDownload className="w-4 h-4" />
              <span>
                {busy === 'restore'
                  ? tr('واپس آ رہا ہے...', 'Restoring...')
                  : tr('کلاؤڈ سے ڈیٹا واپس لائیں', 'Restore from Cloud')}
              </span>
            </button>
          </div>

          <p className="text-[11px] text-[#092D26]/55">
            {tr(
              'نوٹ: تمام کھاتہ انٹریز، کسٹمرز، چک بل، دیہاڑی ریکارڈ اور دکان سیٹنگز محفوظ ہوتی ہیں۔ بڑی بل تصاویر موبائل میں ہی محفوظ رہتی ہیں۔',
              'Note: All ledger entries, customers, chak bills, labour logs, and shop settings are backed up. Large bill images stay on your device.'
            )}
          </p>
        </div>
      )}

      <ConfirmModal
        open={confirmRestore}
        title={tr('کلاؤڈ سے ڈیٹا واپس لائیں', 'Restore from Cloud')}
        message={tr(
          `کیا آپ اپنے گوگل کلاؤڈ بیک اپ (${summary?.totalCustomers ?? 0} کسٹمرز، ${summary?.totalRecords ?? 0} انٹریز) سے اس موبائل کا ڈیٹا بحال کرنا چاہتے ہیں؟`,
          `Restore device data from your Google Cloud backup (${summary?.totalCustomers ?? 0} customers, ${summary?.totalRecords ?? 0} entries)?`
        )}
        confirmLabel={tr('جی ہاں، واپس لائیں', 'Yes, Restore')}
        danger={false}
        onCancel={() => setConfirmRestore(false)}
        onConfirm={handleRestoreConfirmed}
      />
    </section>
  );
};
