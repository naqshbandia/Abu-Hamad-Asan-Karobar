import React, {useEffect, useRef, useState} from 'react';
import {
  Download,
  FileSpreadsheet,
  History,
  ImagePlus,
  Languages,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {BrandLogo} from '../components/BrandLogo';
import {CloudBackupCard} from '../components/CloudBackupCard';
import {ConfirmModal} from '../components/ConfirmModal';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import {
  buildAllTransactionsCsv,
  createFullBackupSnapshot,
  validateBackupSnapshot,
} from '../db/indexedDb';
import type {AppDatabaseSnapshot} from '../types/business';
import {downloadTextFile, formatDisplayDate, formatDisplayTime, todayISO} from '../utils/format';

export const SettingsPage: React.FC = () => {
  const {lang, setLang, tr} = useLanguage();
  const {
    settings,
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    pieceEntries,
    labourEntries,
    auditLogs,
    updateSettings,
    restoreBackup,
    notify,
  } = useAppData();

  const [form, setForm] = useState({...settings});
  const [pendingRestore, setPendingRestore] = useState<AppDatabaseSnapshot | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm({...settings});
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      ...form,
      chakRatePerHundred: Number(form.chakRatePerHundred) || 70,
      fiveRate: Number(form.fiveRate) || 5,
      tenRate: Number(form.tenRate) || 10,
      defaultDailyWage: Number(form.defaultDailyWage) || 1200,
      defaultWorkHours: Number(form.defaultWorkHours) || 8,
      defaultOvertimeRate: Number(form.defaultOvertimeRate) || 0,
      nextBillSeq: Number(form.nextBillSeq) || 1001,
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notify('لوگو فائل 2MB سے کم ہونی چاہیے۔', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({...prev, logoDataUrl: reader.result as string}));
        notify('لوگو اپلوڈ ہو گیا۔ محفوظ کریں بٹن دبائیں۔', 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportJson = async () => {
    try {
      const snapshot = await createFullBackupSnapshot();
      const json = JSON.stringify(snapshot, null, 2);
      downloadTextFile(
        `abuhamad-backup-${todayISO()}.json`,
        json,
        'application/json;charset=utf-8'
      );
      setForm((prev) => ({...prev, lastBackupAt: snapshot.exportedAt}));
      notify('مکمل JSON بیک اپ ڈاؤنلوڈ ہو گیا۔');
    } catch {
      notify('بیک اپ بنانے میں خرابی ہوئی۔', 'error');
    }
  };

  const handleExportCsv = () => {
    const csv = buildAllTransactionsCsv({
      customers,
      ledgerEntries,
      chakBills,
      chakPayments,
      pieceEntries,
      labourEntries,
    });
    downloadTextFile(`abuhamad-records-${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
    notify('مکمل CSV ایکسپورٹ ڈاؤنلوڈ ہو گئی۔');
  };

  const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const validated = validateBackupSnapshot(parsed);
        setPendingRestore(validated);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'غلط بیک اپ فائل ہے۔', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#092D26]">
            {tr('کاروباری سیٹنگز اور بیک اپ', 'Business Settings & Backup')}
          </h2>
          <p className="text-xs sm:text-sm text-[#092D26]/65 mt-0.5">
            {tr(
              'زبان، دکان کا نام، لوگو، ریٹس، PDF، JSON بیک اپ اور مکمل CSV ایکسپورٹ',
              'Language, shop profile, logo, rates, PDF, JSON backup & CSV export'
            )}
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* App Language Switcher */}
      <section className="rounded-2xl bg-white p-4 sm:p-5 border border-[#D4AF37]/45 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#092D26] text-[#ffd700] flex items-center justify-center shrink-0">
            <Languages className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-[#092D26] text-sm sm:text-base">
              {tr('ایپ کی زبان (App Language)', 'App Language (ایپ کی زبان)')}
            </h3>
            <p className="text-xs text-[#092D26]/65">
              {tr(
                'پوری ایپ کو اُردو (RTL) یا انگلش (LTR) میں تبدیل کریں',
                'Switch the entire app between Urdu (RTL) and English (LTR)'
              )}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:w-60 shrink-0">
          <button
            type="button"
            onClick={() => setLang('ur')}
            className={`h-[42px] rounded-xl text-sm font-extrabold border transition cursor-pointer ${
              lang === 'ur'
                ? 'bg-[#092D26] text-[#ffd700] border-[#092D26] shadow-xs'
                : 'bg-[#F8F0DF]/60 text-[#092D26] border-[#092D26]/15 hover:bg-[#F8F0DF]'
            }`}
          >
            اُردو (RTL)
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`h-[42px] rounded-xl text-sm font-extrabold border transition cursor-pointer ${
              lang === 'en'
                ? 'bg-[#092D26] text-[#ffd700] border-[#092D26] shadow-xs'
                : 'bg-[#F8F0DF]/60 text-[#092D26] border-[#092D26]/15 hover:bg-[#F8F0DF]'
            }`}
          >
            English (LTR)
          </button>
        </div>
      </section>

      {/* Google Sign-In Lifetime Cloud Backup & Restore */}
      <CloudBackupCard />

      <form onSubmit={handleSave} className="space-y-5">
        {/* Business Profile */}
        <section className="rounded-2xl bg-white p-5 border border-[#092D26]/10 shadow-xs space-y-4">
          <h3 className="font-bold text-[#092D26] text-base">
            {tr('کاروباری پروفائل', 'Business Profile')}
          </h3>

          <div className="flex flex-wrap items-center gap-4 pb-3 border-b border-[#092D26]/10">
            <BrandLogo customSrc={form.logoDataUrl} size={68} />
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="min-h-[42px] px-4 rounded-xl bg-[#F8F0DF] text-[#092D26] border border-[#092D26]/15 text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-[#E4C56E]/40"
              >
                <ImagePlus className="w-4 h-4" />
                <span>{tr('لوگو اپلوڈ کریں', 'Upload Logo')}</span>
              </button>
              {form.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({...prev, logoDataUrl: ''}))}
                  className="min-h-[42px] px-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{tr('ہٹائیں', 'Remove')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('دکان / کاروبار کا نام', 'Shop / Business Name')}
              </label>
              <input
                type="text"
                value={form.shopName}
                onChange={(e) => setForm((p) => ({...p, shopName: e.target.value}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('مالک کا نام', 'Owner Name')}
              </label>
              <input
                type="text"
                value={form.ownerName}
                onChange={(e) => setForm((p) => ({...p, ownerName: e.target.value}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('موبائل نمبر', 'Phone Number')}
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({...p, phone: e.target.value}))}
                placeholder="0300-1234567"
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm font-num text-right"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('دکان کا پتہ', 'Shop Address')}
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm((p) => ({...p, address: e.target.value}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">
                {tr('کاروباری تعارف / ٹیگ لائن', 'Business Tagline')}
              </label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm((p) => ({...p, tagline: e.target.value}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Labour & Piece Rates */}
        <section className="rounded-2xl bg-white p-5 border border-[#092D26]/10 shadow-xs space-y-4">
          <div>
            <h3 className="font-bold text-[#092D26] text-base">
              {tr('مزدوری ریٹس', 'Labour Rates')}
            </h3>
            <p className="text-xs text-[#8F6E17] mt-0.5">
              {tr(
                'ریٹ تبدیل کرنے سے پرانی انٹریز کا حساب متاثر نہیں ہوگا۔ ہر پرانی انٹری اپنا ریٹ محفوظ رکھتی ہے۔',
                'Changing rates will not affect past entries; every saved entry keeps its original rate.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">چک سینکڑا ریٹ (روپے)</label>
              <input
                type="number"
                step="0.01"
                value={form.chakRatePerHundred}
                onChange={(e) =>
                  setForm((p) => ({...p, chakRatePerHundred: Number(e.target.value)}))
                }
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 font-bold font-num text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">ابتدائی دیہاڑی (روپے)</label>
              <input
                type="number"
                step="0.01"
                value={form.defaultDailyWage}
                onChange={(e) => setForm((p) => ({...p, defaultDailyWage: Number(e.target.value)}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 font-num text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">ابتدائی کام کے گھنٹے</label>
              <input
                type="number"
                step="0.5"
                value={form.defaultWorkHours}
                onChange={(e) => setForm((p) => ({...p, defaultWorkHours: Number(e.target.value)}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 font-num text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                اضافی وقت ریٹ / گھنٹہ (0 = خودکار)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.defaultOvertimeRate}
                onChange={(e) =>
                  setForm((p) => ({...p, defaultOvertimeRate: Number(e.target.value)}))
                }
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 font-num text-sm"
              />
            </div>
          </div>
        </section>

        {/* Other PDF / Bill Settings */}
        <section className="rounded-2xl bg-white p-5 border border-[#092D26]/10 shadow-xs space-y-4">
          <h3 className="font-bold text-[#092D26] text-base">دیگر اور PDF سیٹنگز</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">تاریخ کا فارمیٹ</label>
              <select
                value={form.dateFormat}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    dateFormat: e.target.value as 'dd-mm-yyyy' | 'yyyy-mm-dd',
                  }))
                }
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 bg-white px-3.5 text-sm font-num"
              >
                <option value="dd-mm-yyyy">DD-MM-YYYY</option>
                <option value="yyyy-mm-dd">YYYY-MM-DD</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">بل نمبر سابقہ</label>
              <input
                type="text"
                value={form.billPrefix}
                onChange={(e) => setForm((p) => ({...p, billPrefix: e.target.value}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm font-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">اگلا بل نمبر</label>
              <input
                type="number"
                value={form.nextBillSeq}
                onChange={(e) => setForm((p) => ({...p, nextBillSeq: Number(e.target.value)}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm font-num"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">رسید فوٹر نوٹ (A4 PDF / پرنٹ)</label>
              <input
                type="text"
                value={form.receiptFooterNote}
                onChange={(e) => setForm((p) => ({...p, receiptFooterNote: e.target.value}))}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[46px] px-7 rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{tr('تمام سیٹنگز محفوظ کریں', 'Save All Settings')}</span>
          </button>
        </section>
      </form>

      {/* Backup & Restore */}
      <section className="rounded-2xl bg-[#092D26] text-white p-5 sm:p-6 border border-[#D4AF37]/40 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-lg text-[#E4C56E]">
              {tr('ڈیٹا بیس بیک اپ اور بحالی', 'Database Backup & Restore')}
            </h3>
            <p className="text-xs text-white/75 mt-0.5">
              {tr(
                'تمام ڈیٹا موبائل/براؤزر کے مستقل IndexedDB میں آف لائن محفوظ ہے',
                'All data is stored offline in device IndexedDB'
              )}
              {form.lastBackupAt
                ? ` · ${tr('آخری بیک اپ', 'Last backup')}: ${formatDisplayDate(
                    form.lastBackupAt,
                    settings.dateFormat
                  )} ${formatDisplayTime(form.lastBackupAt)}`
                : ''}
            </p>
          </div>
          <div className="text-xs text-white/75">
            {customers.length} {tr('کسٹمرز', 'customers')} ·{' '}
            {ledgerEntries.length +
              chakBills.length +
              chakPayments.length +
              pieceEntries.length +
              labourEntries.length}{' '}
            {tr('انٹریز', 'entries')}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[46px] px-4 rounded-xl bg-[#D4AF37] text-[#092D26] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E4C56E] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{tr('مکمل JSON بیک اپ', 'Full JSON Backup')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] px-4 rounded-xl bg-white/10 border border-[#D4AF37]/50 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-white/20 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{tr('JSON بحال کریں', 'Restore JSON')}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[46px] px-4 rounded-xl bg-[#155C47] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#1a7057] cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{tr('CSV ایکسپورٹ', 'Export CSV')}</span>
          </button>
        </div>
      </section>

      {/* Audit Log */}
      <section className="rounded-2xl bg-white border border-[#092D26]/10 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-[#092D26]/10 flex items-center gap-2">
          <History className="w-4 h-4 text-[#155C47]" />
          <h3 className="font-bold text-[#092D26]">
            {tr('تبدیلیوں کا ریکارڈ (Audit Log)', 'Audit Log')}
          </h3>
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#092D26]/60">
            {tr('ابھی کوئی ریکارڈ نہیں۔', 'No records yet.')}
          </div>
        ) : (
          <div className="divide-y divide-[#092D26]/8 max-h-64 overflow-y-auto">
            {auditLogs.slice(0, 40).map((log) => (
              <div key={log.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#092D26]/85">{log.summary}</span>
                <span className="text-[#092D26]/50 font-num whitespace-nowrap shrink-0">
                  {formatDisplayDate(log.timestamp, settings.dateFormat)} ·{' '}
                  {formatDisplayTime(log.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        open={!!pendingRestore}
        title="بیک اپ بحال کرنے کی تصدیق"
        message={`کیا آپ واقعی "${pendingRestore?.customers.length ?? 0}" کسٹمرز والا بیک اپ بحال کرنا چاہتے ہیں؟ اس سے موجودہ ڈیٹا اس بیک اپ سے تبدیل ہو جائے گا۔`}
        confirmLabel="جی ہاں، بحال کریں"
        danger={false}
        onCancel={() => setPendingRestore(null)}
        onConfirm={async () => {
          if (pendingRestore) {
            await restoreBackup(pendingRestore);
            setPendingRestore(null);
          }
        }}
      />
    </div>
  );
};
