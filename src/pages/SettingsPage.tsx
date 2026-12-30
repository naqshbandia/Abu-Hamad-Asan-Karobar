import React, {useEffect, useRef, useState} from 'react';
import {
  Download,
  FileSpreadsheet,
  History,
  ImagePlus,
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
  const {tr, isEn} = useLanguage();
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
      notify(tr('لوگو فائل 2MB سے کم ہونی چاہیے۔', 'Logo file must be smaller than 2MB.'), 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({...prev, logoDataUrl: reader.result as string}));
        notify(tr('لوگو اپلوڈ ہو گیا۔ محفوظ کریں بٹن دبائیں۔', 'Logo uploaded. Press Save to keep it.'), 'info');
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
      notify(tr('مکمل JSON بیک اپ ڈاؤنلوڈ ہو گیا۔', 'Full JSON backup downloaded.'));
    } catch {
      notify(tr('بیک اپ بنانے میں خرابی ہوئی۔', 'Failed to create backup.'), 'error');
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
    notify(tr('مکمل CSV ایکسپورٹ ڈاؤنلوڈ ہو گئی۔', 'Full CSV export downloaded.'));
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
        notify(err instanceof Error ? err.message : tr('غلط بیک اپ فائل ہے۔', 'Invalid backup file.'), 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0B192C]">
            {tr('کاروباری سیٹنگز اور بیک اپ', 'Business Settings & Backup')}
          </h2>
          <p className="text-xs sm:text-sm text-[#0B192C]/65 mt-0.5">
            {tr(
              'دکان کا نام، لوگو، ریٹس، PDF، JSON بیک اپ اور مکمل CSV ایکسپورٹ',
              'Shop profile, logo, rates, PDF, JSON backup & CSV export'
            )}
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Google Sign-In Lifetime Cloud Backup & Restore */}
      <CloudBackupCard />

      <form onSubmit={handleSave} className="space-y-5">
        {/* Business Profile */}
        <section className="rounded-2xl bg-white p-5 border border-[#0B192C]/10 shadow-xs space-y-4">
          <h3 className="font-bold text-[#0B192C] text-base">
            {tr('کاروباری پروفائل', 'Business Profile')}
          </h3>

          <div className="flex flex-wrap items-center gap-4 pb-3 border-b border-[#0B192C]/10">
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
                className="min-h-[42px] px-4 rounded-xl bg-[#F2EFE9] text-[#0B192C] border border-[#0B192C]/15 text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-[#E5CF97]/40"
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
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm"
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
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm"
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
                className={`w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm font-num ${
                  isEn ? 'text-left' : 'text-right'
                }`}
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
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm"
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
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Labour & Piece Rates */}
        <section className="rounded-2xl bg-white p-5 border border-[#0B192C]/10 shadow-xs space-y-4">
          <div>
            <h3 className="font-bold text-[#0B192C] text-base">
              {tr('مزدوری ریٹس', 'Labour Rates')}
            </h3>
            <p className="text-xs text-[#8B6D2E] mt-0.5">
              {tr(
                'ریٹ تبدیل کرنے سے پرانی انٹریز کا حساب متاثر نہیں ہوگا۔ ہر پرانی انٹری اپنا ریٹ محفوظ رکھتی ہے۔',
                'Changing rates will not affect past entries; every saved entry keeps its original rate.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('چک سینکڑا ریٹ (روپے)', 'Chak Rate per 100 ft (Rs)')}
              </label>
              <input
                type="number"
                step="0.01"
                value={form.chakRatePerHundred}
                onChange={(e) =>
                  setForm((p) => ({...p, chakRatePerHundred: Number(e.target.value)}))
                }
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 font-bold font-num text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('ابتدائی دیہاڑی (روپے)', 'Default Daily Wage (Rs)')}
              </label>
              <input
                type="number"
                step="0.01"
                value={form.defaultDailyWage}
                onChange={(e) => setForm((p) => ({...p, defaultDailyWage: Number(e.target.value)}))}
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 font-num text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('ابتدائی کام کے گھنٹے', 'Default Work Hours')}
              </label>
              <input
                type="number"
                step="0.5"
                value={form.defaultWorkHours}
                onChange={(e) => setForm((p) => ({...p, defaultWorkHours: Number(e.target.value)}))}
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 font-num text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('اضافی وقت ریٹ / گھنٹہ (0 = خودکار)', 'Overtime Rate / Hr (0 = Auto)')}
              </label>
              <input
                type="number"
                step="0.01"
                value={form.defaultOvertimeRate}
                onChange={(e) =>
                  setForm((p) => ({...p, defaultOvertimeRate: Number(e.target.value)}))
                }
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 font-num text-sm"
              />
            </div>
          </div>
        </section>

        {/* Other PDF / Bill Settings */}
        <section className="rounded-2xl bg-white p-5 border border-[#0B192C]/10 shadow-xs space-y-4">
          <h3 className="font-bold text-[#0B192C] text-base">
            {tr('دیگر اور PDF سیٹنگز', 'Other & PDF Settings')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('تاریخ کا فارمیٹ', 'Date Format')}
              </label>
              <select
                value={form.dateFormat}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    dateFormat: e.target.value as 'dd-mm-yyyy' | 'yyyy-mm-dd',
                  }))
                }
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 bg-white px-3.5 text-sm font-num"
              >
                <option value="dd-mm-yyyy">DD-MM-YYYY</option>
                <option value="yyyy-mm-dd">YYYY-MM-DD</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('بل نمبر سابقہ', 'Bill Number Prefix')}
              </label>
              <input
                type="text"
                value={form.billPrefix}
                onChange={(e) => setForm((p) => ({...p, billPrefix: e.target.value}))}
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm font-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {tr('اگلا بل نمبر', 'Next Bill Number')}
              </label>
              <input
                type="number"
                value={form.nextBillSeq}
                onChange={(e) => setForm((p) => ({...p, nextBillSeq: Number(e.target.value)}))}
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm font-num"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">
                {tr('رسید فوٹر نوٹ (A4 PDF / پرنٹ)', 'Receipt Footer Note (A4 PDF / Print)')}
              </label>
              <input
                type="text"
                value={form.receiptFooterNote}
                onChange={(e) => setForm((p) => ({...p, receiptFooterNote: e.target.value}))}
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[46px] px-7 rounded-xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{tr('تمام سیٹنگز محفوظ کریں', 'Save All Settings')}</span>
          </button>
        </section>
      </form>

      {/* Backup & Restore */}
      <section className="rounded-2xl bg-[#0B192C] text-white p-5 sm:p-6 border border-[#C9A962]/40 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-lg text-[#E5CF97]">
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
            className="min-h-[46px] px-4 rounded-xl bg-[#C9A962] text-[#0B192C] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E5CF97] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{tr('مکمل JSON بیک اپ', 'Full JSON Backup')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] px-4 rounded-xl bg-white/10 border border-[#C9A962]/50 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-white/20 cursor-pointer"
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
            className="min-h-[46px] px-4 rounded-xl bg-[#1B3B6F] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#1a7057] cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{tr('CSV ایکسپورٹ', 'Export CSV')}</span>
          </button>
        </div>
      </section>

      {/* Audit Log */}
      <section className="rounded-2xl bg-white border border-[#0B192C]/10 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-[#0B192C]/10 flex items-center gap-2">
          <History className="w-4 h-4 text-[#1B3B6F]" />
          <h3 className="font-bold text-[#0B192C]">
            {tr('تبدیلیوں کا ریکارڈ (Audit Log)', 'Audit Log')}
          </h3>
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#0B192C]/60">
            {tr('ابھی کوئی ریکارڈ نہیں۔', 'No records yet.')}
          </div>
        ) : (
          <div className="divide-y divide-[#0B192C]/8 max-h-64 overflow-y-auto">
            {auditLogs.slice(0, 40).map((log) => (
              <div key={log.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#0B192C]/85">{log.summary}</span>
                <span className="text-[#0B192C]/50 font-num whitespace-nowrap shrink-0">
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
        title={tr('بیک اپ بحال کرنے کی تصدیق', 'Confirm Backup Restore')}
        message={tr(
          `کیا آپ واقعی "${pendingRestore?.customers.length ?? 0}" کسٹمرز والا بیک اپ بحال کرنا چاہتے ہیں؟ اس سے موجودہ ڈیٹا اس بیک اپ سے تبدیل ہو جائے گا۔`,
          `Are you sure you want to restore the backup with "${pendingRestore?.customers.length ?? 0}" customers? This will replace your current data.`
        )}
        confirmLabel={tr('جی ہاں، بحال کریں', 'Yes, Restore')}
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
