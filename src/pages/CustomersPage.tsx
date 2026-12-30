import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Edit3,
  FileText,
  Grid3x3,
  HardHat,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {ConfirmModal} from '../components/ConfirmModal';
import {CustomerFormModal} from '../components/CustomerFormModal';
import {ReceiptPreviewModal, type ReceiptPreviewData} from '../components/ReceiptPreviewModal';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import type {Customer, PageKey} from '../types/business';
import {
  describeBalance,
  formatDisplayDate,
  formatMinutesAsUrdu,
  formatMoney,
  formatNumber,
  getCustomerRoleBadgeClass,
  getCustomerRoleLabel,
} from '../utils/format';

interface CustomersPageProps {
  initialCustomerId?: string;
  onNavigate: (page: PageKey, customerId?: string) => void;
}

export const CustomersPage: React.FC<CustomersPageProps> = ({initialCustomerId, onNavigate}) => {
  const {tr, isEn} = useLanguage();
  const {
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    labourEntries,
    settings,
    getCustomerBalances,
    deleteCustomer,
  } = useAppData();

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(initialCustomerId || '');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Customer | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPreviewData | null>(null);

  const selectedCustomer = customers.find((c) => c.id === selectedId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [customers, query]);

  const buildCombinedStatement = (c: Customer) => {
    const bal = getCustomerBalances(c.id);
    const lInfo = describeBalance(bal.ledgerBalance, 'ledger');
    const cInfo = describeBalance(bal.chakBalance, 'work');
    const lbInfo = describeBalance(bal.labourBalance, 'work');
    const totalInfo = describeBalance(bal.totalCustomerReceivable, 'work');

    const rows: string[][] = [
      [
        tr('کسٹمر کھاتہ (ادھار و ادائیگی)', 'General Ledger (Credit & Payments)'),
        formatMoney(bal.ledgerOpening + bal.ledgerCredit + bal.ledgerPaid),
        formatMoney(bal.ledgerReceived),
        `${lInfo.shortLabel}: ${lInfo.formattedAbs}`,
      ],
      [
        tr(`چک کیلکولیٹر (${bal.chakBillCount} بل)`, `Chak Calculator (${bal.chakBillCount} bills)`),
        formatMoney(bal.chakTotal),
        formatMoney(bal.chakReceived),
        `${cInfo.shortLabel}: ${cInfo.formattedAbs}`,
      ],
    ];
    if (bal.labourDays > 0 || bal.labourTotal > 0 || bal.labourReceived > 0) {
      rows.push([
        tr(
          `دیہاڑی دار مزدوری (${bal.labourDays} دن - الگ ریکارڈ)`,
          `Daily Labour (${bal.labourDays} days - Separate)`
        ),
        formatMoney(bal.labourTotal),
        formatMoney(bal.labourReceived),
        `${lbInfo.shortLabel}: ${lbInfo.formattedAbs}`,
      ]);
    }

    setReceipt({
      title: tr('مجموعی کسٹمر پروفائل رپورٹ', 'Combined Customer Profile Report'),
      subtitle: `${tr('کسٹمر کوڈ', 'Customer Code')}: ${c.code}`,
      dateLabel: formatDisplayDate(new Date().toISOString().slice(0, 10), settings.dateFormat),
      partyLabel: tr('کسٹمر کا نام', 'Customer Name'),
      partyName: c.name,
      partyPhone: c.phone,
      partyAddress: c.address,
      summaryRows: [
        {label: tr('کل کاروباری رقم', 'Total Business Amount'), value: formatMoney(bal.totalCustomerGross)},
        {label: tr('کل وصول شدہ', 'Total Received'), value: formatMoney(bal.totalCustomerReceived), tone: 'green'},
        {label: totalInfo.label, value: formatMoney(totalInfo.absAmount), highlight: true},
        {label: `${tr('دیہاڑی', 'Labour')} (${lbInfo.shortLabel})`, value: formatMoney(lbInfo.absAmount)},
      ],
      tableHeaders: [
        tr('کاروباری شعبہ', 'Department'),
        tr('کل رقم', 'Total Amount'),
        tr('وصول / ادائیگی', 'Received / Paid'),
        tr('باقی / ایڈوانس', 'Balance / Advance'),
      ],
      tableRows: rows,
      footerTotalLabel: totalInfo.label,
      footerTotalValue: formatMoney(totalInfo.absAmount),
      notes: c.notes || tr('ہر شعبے کا کھاتہ الگ رکھا گیا ہے۔', 'Each department ledger is kept separate.'),
      fileNameBase: `profile-${c.code}-${c.name.replace(/\s+/g, '_')}`,
    });
  };

  if (selectedCustomer) {
    const bal = getCustomerBalances(selectedCustomer.id);
    const cLedger = ledgerEntries.filter((e) => e.customerId === selectedCustomer.id).slice(0, 5);
    const cChak = chakBills.filter((b) => b.customerId === selectedCustomer.id).slice(0, 5);
    const cChakPay = chakPayments.filter((p) => p.customerId === selectedCustomer.id).length;
    const cLabour = labourEntries.filter((l) => l.customerId === selectedCustomer.id).length;

    return (
      <div className="space-y-5 animate-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedId('')}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#092D26]/15 px-4 py-2.5 text-sm font-semibold text-[#092D26] hover:bg-[#F8F0DF] cursor-pointer min-h-[44px]"
          >
            <ArrowRight className={`w-4 h-4 ${isEn ? 'rotate-180' : ''}`} />
            <span>{tr('تمام کسٹمرز', 'All Customers')}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => buildCombinedStatement(selectedCustomer)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] text-[#092D26] px-4 py-2.5 text-sm font-bold hover:bg-[#E4C56E] cursor-pointer min-h-[44px]"
            >
              <FileText className="w-4 h-4" />
              <span>{tr('مجموعی PDF رپورٹ', 'Combined PDF Report')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(selectedCustomer);
                setShowForm(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#092D26]/15 px-3.5 py-2.5 text-sm font-semibold text-[#092D26] hover:bg-[#F8F0DF] cursor-pointer min-h-[44px]"
            >
              <Edit3 className="w-4 h-4" />
              <span>{tr('ترمیم', 'Edit')}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(selectedCustomer)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 cursor-pointer min-h-[44px]"
            >
              <Trash2 className="w-4 h-4" />
              <span>{tr('حذف', 'Delete')}</span>
            </button>
          </div>
        </div>

        {/* Unified Customer Header */}
        <div className="rounded-3xl bg-[#092D26] text-white p-6 border border-[#D4AF37]/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-[#E4C56E] font-num">
                {selectedCustomer.code} · {tr('رجسٹریشن', 'Registered')}:{' '}
                {formatDisplayDate(selectedCustomer.createdAt.slice(0, 10), settings.dateFormat)}
              </div>
              <h2 className="text-2xl font-bold mt-1 inline-flex items-center gap-2 flex-wrap">
                <span>{selectedCustomer.name}</span>
                {(selectedCustomer.role === 'worker' || selectedCustomer.role === 'contractor') && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#D4AF37]/25 border border-[#D4AF37]/60 text-[#E4C56E] text-xs font-bold">
                    {getCustomerRoleLabel(selectedCustomer.role)}
                  </span>
                )}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-white/80">
                {selectedCustomer.phone && <span className="font-num">{selectedCustomer.phone}</span>}
                {selectedCustomer.address && (
                  <>
                    <span>·</span>
                    <span>{selectedCustomer.address}</span>
                  </>
                )}
              </div>
              {selectedCustomer.notes && (
                <p className="mt-2 text-xs text-white/70">{selectedCustomer.notes}</p>
              )}
            </div>

            {(() => {
              const headerBal = describeBalance(bal.totalCustomerReceivable, 'work');
              return (
                <div className="sm:text-left rounded-2xl bg-white/10 px-5 py-3.5 border border-[#D4AF37]/30 shrink-0">
                  <div className="text-xs text-[#E4C56E]">{headerBal.label}</div>
                  <div className="text-2xl font-bold tabular-nums mt-0.5">
                    {formatMoney(headerBal.absAmount)}
                  </div>
                  <div className="text-[11px] text-white/70 mt-0.5">
                    {tr('وصول شدہ', 'Received')}: {formatMoney(bal.totalCustomerReceived)}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* All Active Accounts Inside One Profile */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#092D26] inline-flex items-center gap-2">
                  <BookOpenCheck className="w-5 h-5 text-[#155C47]" />
                  <span>{tr('کسٹمر کھاتہ', 'General Ledger')}</span>
                </h3>
                <span className="text-xs text-[#092D26]/55">
                  {cLedger.length}+ {tr('انٹریز', 'entries')}
                </span>
              </div>
              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">
                    {tr('پچھلا بقایا + ادھاری + ادائیگی', 'Opening + Credit + Paid')}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(bal.ledgerOpening + bal.ledgerCredit + bal.ledgerPaid)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">{tr('وصول شدہ', 'Received')}</span>
                  <span className="font-semibold text-[#155C47] tabular-nums">
                    {formatMoney(bal.ledgerReceived)}
                  </span>
                </div>
                {(() => {
                  const info = describeBalance(bal.ledgerBalance, 'ledger');
                  return (
                    <div className="flex justify-between pt-1.5 border-t border-[#092D26]/10 font-bold">
                      <span>{info.shortLabel}</span>
                      <span className={`tabular-nums ${info.colorClass}`}>
                        {formatMoney(info.absAmount)}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ledger', selectedCustomer.id)}
              className="w-full min-h-[42px] rounded-xl bg-[#155C47] text-white text-sm font-semibold hover:bg-[#092D26] cursor-pointer"
            >
              {tr('کھاتہ کھولیں', 'Open Ledger')}
            </button>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#092D26] inline-flex items-center gap-2">
                  <Grid3x3 className="w-5 h-5 text-[#092D26]" />
                  <span>{tr('چک کیلکولیٹر', 'Chak Calculator')}</span>
                </h3>
                <span className="text-xs text-[#092D26]/55">
                  {bal.chakBillCount} {tr('بل', 'bills')} · {cChakPay} {tr('وصولیاں', 'payments')}
                </span>
              </div>
              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">{tr('کل چک مزدوری', 'Total Chak Wages')}</span>
                  <span className="font-semibold tabular-nums">{formatMoney(bal.chakTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">{tr('وصول شدہ', 'Received')}</span>
                  <span className="font-semibold text-[#155C47] tabular-nums">
                    {formatMoney(bal.chakReceived)}
                  </span>
                </div>
                {(() => {
                  const info = describeBalance(bal.chakBalance, 'work');
                  return (
                    <div className="flex justify-between pt-1.5 border-t border-[#092D26]/10 font-bold">
                      <span>{info.shortLabel}</span>
                      <span className={`tabular-nums ${info.colorClass}`}>
                        {formatMoney(info.absAmount)}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('chak', selectedCustomer.id)}
              className="w-full min-h-[42px] rounded-xl bg-[#092D26] text-[#E4C56E] text-sm font-semibold hover:bg-[#155C47] hover:text-white cursor-pointer"
            >
              {tr('چک حساب کھولیں', 'Open Chak Account')}
            </button>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 flex flex-col justify-between gap-4 md:col-span-2 lg:col-span-2">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#092D26] inline-flex items-center gap-2">
                  <HardHat className="w-5 h-5 text-[#092D26]" />
                  <span>{tr('دیہاڑی دار مزدوری (الگ حساب)', 'Daily Labour (Separate Account)')}</span>
                </h3>
                <span className="text-xs text-[#092D26]/55">
                  {bal.labourDays} {tr('دن', 'days')} · {formatMinutesAsUrdu(bal.labourMinutes)} · {cLabour}{' '}
                  {tr('انٹریز', 'entries')}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-xl bg-[#F8F0DF]/60 p-3">
                  <div className="text-xs text-[#092D26]/65">{tr('کل کمائی مزدوری', 'Total Earned Wages')}</div>
                  <div className="font-bold tabular-nums mt-0.5">{formatMoney(bal.labourTotal)}</div>
                </div>
                <div className="rounded-xl bg-[#F8F0DF]/60 p-3">
                  <div className="text-xs text-[#092D26]/65">{tr('وصول شدہ رقم', 'Amount Received')}</div>
                  <div className="font-bold text-[#155C47] tabular-nums mt-0.5">
                    {formatMoney(bal.labourReceived)}
                  </div>
                </div>
                {(() => {
                  const info = describeBalance(bal.labourBalance, 'work');
                  return (
                    <div className="rounded-xl bg-[#F8F0DF]/60 p-3">
                      <div className="text-xs text-[#092D26]/65">{info.shortLabel}</div>
                      <div className={`font-bold tabular-nums mt-0.5 ${info.colorClass}`}>
                        {formatMoney(info.absAmount)}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('labour', selectedCustomer.id)}
              className="w-full sm:w-auto self-start min-h-[42px] px-5 rounded-xl bg-[#092D26] text-white text-sm font-semibold hover:bg-[#155C47] cursor-pointer"
            >
              {tr('دیہاڑی کھاتہ کھولیں', 'Open Labour Account')}
            </button>
          </div>
        </div>

        {/* Recent Chak Bills Preview */}
        {cChak.length > 0 && (
          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10">
            <h3 className="font-bold text-[#092D26] mb-3">{tr('حالیہ چک بلز', 'Recent Chak Bills')}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#092D26]/15 text-[#092D26]/65 text-xs">
                    <th className={`py-2 ${isEn ? 'text-left' : 'text-right'}`}>{tr('بل نمبر', 'Bill #')}</th>
                    <th className={`py-2 ${isEn ? 'text-left' : 'text-right'}`}>{tr('قسم', 'Type')}</th>
                    <th className={`py-2 ${isEn ? 'text-left' : 'text-right'}`}>{tr('تاریخ', 'Date')}</th>
                    <th className={`py-2 ${isEn ? 'text-left' : 'text-right'}`}>{tr('سینکڑے', '100s')}</th>
                    <th className={`py-2 ${isEn ? 'text-left' : 'text-right'}`}>{tr('رقم', 'Amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#092D26]/10">
                  {cChak.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 font-num font-semibold">{b.billNumber}</td>
                      <td className="py-2.5">{b.chakType}</td>
                      <td className="py-2.5 text-xs">{formatDisplayDate(b.date, settings.dateFormat)}</td>
                      <td className="py-2.5 tabular-nums">{formatNumber(b.totalHundreds)}</td>
                      <td className="py-2.5 font-bold tabular-nums">{formatMoney(b.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <CustomerFormModal open={showForm} editing={editing} onClose={() => setShowForm(false)} />
        <ConfirmModal
          open={!!confirmDelete}
          title={tr('کسٹمر حذف کریں', 'Delete Customer')}
          message={tr(
            `کیا آپ واقعی "${confirmDelete?.name}" کو مرکزی فہرست سے حذف کرنا چاہتے ہیں؟ ان کے پرانے بل اور لین دین ریکارڈ محفوظ رہیں گے۔`,
            `Are you sure you want to delete "${confirmDelete?.name}" from the central list? Past bills and history will be preserved.`
          )}
          confirmLabel={tr('جی ہاں، حذف کریں', 'Yes, Delete')}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            if (confirmDelete) {
              await deleteCustomer(confirmDelete.id);
              setConfirmDelete(null);
              setSelectedId('');
            }
          }}
        />
        <ReceiptPreviewModal data={receipt} onClose={() => setReceipt(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#092D26]">
            {tr('مرکزی کسٹمر رجسٹریشن', 'Central Customer Registry')}
          </h2>
          <p className="text-xs sm:text-sm text-[#092D26]/65 mt-0.5">
            {tr(
              'ایک مرتبہ کسٹمر محفوظ کریں اور تمام کاروباری شعبوں میں استعمال کریں',
              'Save a customer once and use across all business sections'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
          className="min-h-[46px] px-5 rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>{tr('نیا کسٹمر رجسٹر کریں', 'Register New Customer')}</span>
        </button>
      </div>

      {/* Compact Search Bar */}
      <div className="relative">
        <Search
          className={`w-3.5 h-3.5 text-[#092D26]/50 absolute top-1/2 -translate-y-1/2 ${
            isEn ? 'left-3' : 'right-3'
          }`}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr('نام یا موبائل نمبر تلاش کریں...', 'Search name or phone...')}
          className={`w-full h-[38px] rounded-xl border border-[#092D26]/15 bg-white text-xs sm:text-sm text-[#092D26] shadow-xs ${
            isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'
          }`}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-white p-10 text-center border border-[#092D26]/10">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F8F0DF] flex items-center justify-center text-[#155C47]">
            <Users className="w-7 h-7" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-[#092D26]">
            {customers.length === 0
              ? tr('ابھی کوئی کسٹمر رجسٹر نہیں', 'No customers registered yet')
              : tr('تلاش کے مطابق کوئی کسٹمر نہیں ملا', 'No matching customers found')}
          </h3>
          <p className="mt-1 text-sm text-[#092D26]/65">
            {tr(
              'پہلا کسٹمر شامل کرکے کھاتہ، چک اور مزدوری کا حساب شروع کریں۔',
              'Add your first customer to start ledger, chak, and labour tracking.'
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setShowForm(true);
            }}
            className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#155C47] text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            <span>{tr('نیا کسٹمر بنائیں', 'Add New Customer')}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((c) => {
            const bal = getCustomerBalances(c.id);
            const netInfo = describeBalance(bal.totalCustomerReceivable, 'work');
            const ledgerInfo = describeBalance(bal.ledgerBalance, 'ledger');
            const chakInfo = describeBalance(bal.chakBalance, 'work');
            const labourInfo = describeBalance(bal.labourBalance, 'work');
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`${isEn ? 'text-left' : 'text-right'} rounded-2xl bg-white p-4 sm:p-5 border border-[#092D26]/10 hover:border-[#D4AF37] shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-[#092D26]/55 font-num">{c.code}</div>
                    <h3 className="text-base font-bold text-[#092D26] mt-0.5 flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{c.name}</span>
                      {(c.role === 'worker' || c.role === 'contractor') && (
                        <span
                          className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none ${getCustomerRoleBadgeClass(c.role)}`}
                        >
                          {getCustomerRoleLabel(c.role)}
                        </span>
                      )}
                    </h3>
                    {c.phone && <div className="text-xs text-[#092D26]/70 font-num mt-0.5">{c.phone}</div>}
                    {c.address && <div className="text-xs text-[#092D26]/55 truncate mt-0.5">{c.address}</div>}
                  </div>
                  <div className={`${isEn ? 'text-right' : 'text-left'} shrink-0 space-y-0.5`}>
                    <div className="text-[11px] font-semibold text-[#155C47] tabular-nums">
                      {tr('وصول', 'Received')}: {formatNumber(bal.totalCustomerReceived, 0)}
                    </div>
                    <div className={`text-xs font-bold tabular-nums ${netInfo.colorClass}`}>
                      {netInfo.shortLabel}: {netInfo.formattedAbs}
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#092D26]/8 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#092D26]/65 tabular-nums">
                  <span>{tr('کھاتہ', 'Ledger')}: {ledgerInfo.shortLabel} {ledgerInfo.formattedAbs}</span>
                  <span>·</span>
                  <span>{tr('چک', 'Chak')}: {chakInfo.shortLabel} {chakInfo.formattedAbs}</span>
                  {bal.labourBalance !== 0 && (
                    <>
                      <span>·</span>
                      <span>{tr('مزدوری', 'Labour')}: {labourInfo.shortLabel} {labourInfo.formattedAbs}</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <CustomerFormModal
        open={showForm}
        editing={editing}
        onClose={() => setShowForm(false)}
        onSaved={(c) => setSelectedId(c.id)}
      />
    </div>
  );
};
