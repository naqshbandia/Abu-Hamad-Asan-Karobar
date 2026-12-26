import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Coins,
  Edit3,
  FileText,
  Grid3x3,
  HardHat,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {ConfirmModal} from '../components/ConfirmModal';
import {CustomerFormModal} from '../components/CustomerFormModal';
import {ReceiptPreviewModal, type ReceiptPreviewData} from '../components/ReceiptPreviewModal';
import {useAppData} from '../context/AppDataContext';
import type {Customer, PageKey} from '../types/business';
import {
  describeBalance,
  formatDisplayDate,
  formatMinutesAsUrdu,
  formatMoney,
  formatNumber,
} from '../utils/format';

interface CustomersPageProps {
  initialCustomerId?: string;
  onNavigate: (page: PageKey, customerId?: string) => void;
}

export const CustomersPage: React.FC<CustomersPageProps> = ({initialCustomerId, onNavigate}) => {
  const {
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    pieceEntries,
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
    const fInfo = describeBalance(bal.fiveBalance, 'work');
    const tInfo = describeBalance(bal.tenBalance, 'work');
    const lbInfo = describeBalance(bal.labourBalance, 'work');
    const totalInfo = describeBalance(bal.totalCustomerReceivable, 'work');

    const rows: string[][] = [
      ['کسٹمر کھاتہ (ادھار و ادائیگی)', formatMoney(bal.ledgerOpening + bal.ledgerCredit + bal.ledgerPaid), formatMoney(bal.ledgerReceived), `${lInfo.shortLabel}: ${lInfo.formattedAbs}`],
      [`چک کیلکولیٹر (${bal.chakBillCount} بل)`, formatMoney(bal.chakTotal), formatMoney(bal.chakReceived), `${cInfo.shortLabel}: ${cInfo.formattedAbs}`],
      [`5 روپے والا حساب (${formatNumber(bal.fiveTotalQty, 0)} عدد)`, formatMoney(bal.fiveTotal), formatMoney(bal.fiveReceived), `${fInfo.shortLabel}: ${fInfo.formattedAbs}`],
      [`10 روپے والا حساب (${formatNumber(bal.tenTotalQty, 0)} عدد)`, formatMoney(bal.tenTotal), formatMoney(bal.tenReceived), `${tInfo.shortLabel}: ${tInfo.formattedAbs}`],
    ];
    if (bal.labourDays > 0 || bal.labourTotal > 0 || bal.labourReceived > 0) {
      rows.push([
        `دیہاڑی دار مزدوری (${bal.labourDays} دن - الگ ریکارڈ)`,
        formatMoney(bal.labourTotal),
        formatMoney(bal.labourReceived),
        `${lbInfo.shortLabel}: ${lbInfo.formattedAbs}`,
      ]);
    }

    setReceipt({
      title: 'مجموعی کسٹمر پروفائل رپورٹ',
      subtitle: `کسٹمر کوڈ: ${c.code}`,
      dateLabel: formatDisplayDate(new Date().toISOString().slice(0, 10), settings.dateFormat),
      partyLabel: 'کسٹمر کا نام',
      partyName: c.name,
      partyPhone: c.phone,
      partyAddress: c.address,
      summaryRows: [
        {label: 'کل کاروباری رقم', value: formatMoney(bal.totalCustomerGross)},
        {label: 'کل وصول شدہ', value: formatMoney(bal.totalCustomerReceived), tone: 'green'},
        {label: totalInfo.label, value: `${totalInfo.formattedAbs} روپے`, highlight: true},
        {label: `دیہاڑی (${lbInfo.shortLabel})`, value: `${lbInfo.formattedAbs} روپے`},
      ],
      tableHeaders: ['کاروباری شعبہ', 'کل رقم', 'وصول / ادائیگی', 'باقی / ایڈوانس'],
      tableRows: rows,
      footerTotalLabel: totalInfo.label,
      footerTotalValue: `${totalInfo.formattedAbs} روپے`,
      notes: c.notes || 'ہر شعبے کا کھاتہ الگ رکھا گیا ہے۔',
      fileNameBase: `profile-${c.code}-${c.name.replace(/\s+/g, '_')}`,
    });
  };

  if (selectedCustomer) {
    const bal = getCustomerBalances(selectedCustomer.id);
    const cLedger = ledgerEntries.filter((e) => e.customerId === selectedCustomer.id).slice(0, 5);
    const cChak = chakBills.filter((b) => b.customerId === selectedCustomer.id).slice(0, 5);
    const cChakPay = chakPayments.filter((p) => p.customerId === selectedCustomer.id).length;
    const cFive = pieceEntries.filter((p) => p.customerId === selectedCustomer.id && p.bucket === 'five').length;
    const cTen = pieceEntries.filter((p) => p.customerId === selectedCustomer.id && p.bucket === 'ten').length;
    const cLabour = labourEntries.filter((l) => l.customerId === selectedCustomer.id).length;

    return (
      <div className="space-y-5 animate-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedId('')}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#092D26]/15 px-4 py-2.5 text-sm font-semibold text-[#092D26] hover:bg-[#F8F0DF] cursor-pointer min-h-[44px]"
          >
            <ArrowRight className="w-4 h-4" />
            <span>تمام کسٹمرز</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => buildCombinedStatement(selectedCustomer)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] text-[#092D26] px-4 py-2.5 text-sm font-bold hover:bg-[#E4C56E] cursor-pointer min-h-[44px]"
            >
              <FileText className="w-4 h-4" />
              <span>مجموعی PDF رپورٹ</span>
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
              <span>ترمیم</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(selectedCustomer)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 cursor-pointer min-h-[44px]"
            >
              <Trash2 className="w-4 h-4" />
              <span>حذف</span>
            </button>
          </div>
        </div>

        {/* Unified Customer Header */}
        <div className="rounded-3xl bg-[#092D26] text-white p-6 border border-[#D4AF37]/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-[#E4C56E] font-num">
                {selectedCustomer.code} · رجسٹریشن:{' '}
                {formatDisplayDate(selectedCustomer.createdAt.slice(0, 10), settings.dateFormat)}
              </div>
              <h2 className="text-2xl font-bold mt-1">{selectedCustomer.name}</h2>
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
                    {headerBal.formattedAbs} روپے
                  </div>
                  <div className="text-[11px] text-white/70 mt-0.5">
                    وصول شدہ: {formatMoney(bal.totalCustomerReceived)}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* All 5 Separated Accounts Inside One Profile */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#092D26] inline-flex items-center gap-2">
                  <BookOpenCheck className="w-5 h-5 text-[#155C47]" />
                  <span>کسٹمر کھاتہ</span>
                </h3>
                <span className="text-xs text-[#092D26]/55">{cLedger.length}+ انٹریز</span>
              </div>
              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">پچھلا بقایا + ادھاری + ادائیگی</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(bal.ledgerOpening + bal.ledgerCredit + bal.ledgerPaid)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">وصول شدہ</span>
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
                        {info.formattedAbs} روپے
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
              کھاتہ کھولیں
            </button>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#092D26] inline-flex items-center gap-2">
                  <Grid3x3 className="w-5 h-5 text-[#092D26]" />
                  <span>چک کیلکولیٹر</span>
                </h3>
                <span className="text-xs text-[#092D26]/55">
                  {bal.chakBillCount} بل · {cChakPay} وصولیاں
                </span>
              </div>
              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">کل چک مزدوری</span>
                  <span className="font-semibold tabular-nums">{formatMoney(bal.chakTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">وصول شدہ</span>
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
                        {info.formattedAbs} روپے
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
              چک حساب کھولیں
            </button>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#092D26] inline-flex items-center gap-2">
                  <Coins className="w-5 h-5 text-[#B48A1E]" />
                  <span>5 روپے والا حساب</span>
                </h3>
                <span className="text-xs text-[#092D26]/55">{cFive} انٹریز</span>
              </div>
              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">کل تعداد / مزدوری</span>
                  <span className="font-semibold tabular-nums">
                    {formatNumber(bal.fiveTotalQty, 0)} عدد · {formatMoney(bal.fiveTotal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">وصول شدہ</span>
                  <span className="font-semibold text-[#155C47] tabular-nums">
                    {formatMoney(bal.fiveReceived)}
                  </span>
                </div>
                {(() => {
                  const info = describeBalance(bal.fiveBalance, 'work');
                  return (
                    <div className="flex justify-between pt-1.5 border-t border-[#092D26]/10 font-bold">
                      <span>{info.shortLabel}</span>
                      <span className={`tabular-nums ${info.colorClass}`}>
                        {info.formattedAbs} روپے
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('five', selectedCustomer.id)}
              className="w-full min-h-[42px] rounded-xl bg-[#B48A1E] text-white text-sm font-semibold hover:opacity-90 cursor-pointer"
            >
              5 روپے کھاتہ کھولیں
            </button>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#092D26] inline-flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[#155C47]" />
                  <span>10 روپے والا حساب</span>
                </h3>
                <span className="text-xs text-[#092D26]/55">{cTen} انٹریز</span>
              </div>
              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">کل تعداد / مزدوری</span>
                  <span className="font-semibold tabular-nums">
                    {formatNumber(bal.tenTotalQty, 0)} عدد · {formatMoney(bal.tenTotal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#092D26]/65">وصول شدہ</span>
                  <span className="font-semibold text-[#155C47] tabular-nums">
                    {formatMoney(bal.tenReceived)}
                  </span>
                </div>
                {(() => {
                  const info = describeBalance(bal.tenBalance, 'work');
                  return (
                    <div className="flex justify-between pt-1.5 border-t border-[#092D26]/10 font-bold">
                      <span>{info.shortLabel}</span>
                      <span className={`tabular-nums ${info.colorClass}`}>
                        {info.formattedAbs} روپے
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ten', selectedCustomer.id)}
              className="w-full min-h-[42px] rounded-xl bg-[#155C47] text-white text-sm font-semibold hover:bg-[#092D26] cursor-pointer"
            >
              10 روپے کھاتہ کھولیں
            </button>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 flex flex-col justify-between gap-4 md:col-span-2 lg:col-span-2">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#092D26] inline-flex items-center gap-2">
                  <HardHat className="w-5 h-5 text-[#092D26]" />
                  <span>دیہاڑی دار مزدوری (الگ حساب)</span>
                </h3>
                <span className="text-xs text-[#092D26]/55">
                  {bal.labourDays} دن · {formatMinutesAsUrdu(bal.labourMinutes)} · {cLabour} انٹریز
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-xl bg-[#F8F0DF]/60 p-3">
                  <div className="text-xs text-[#092D26]/65">کل کمائی مزدوری</div>
                  <div className="font-bold tabular-nums mt-0.5">{formatMoney(bal.labourTotal)}</div>
                </div>
                <div className="rounded-xl bg-[#F8F0DF]/60 p-3">
                  <div className="text-xs text-[#092D26]/65">وصول شدہ رقم</div>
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
                        {info.formattedAbs} روپے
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
              دیہاڑی کھاتہ کھولیں
            </button>
          </div>
        </div>

        {/* Recent Chak Bills Preview */}
        {cChak.length > 0 && (
          <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10">
            <h3 className="font-bold text-[#092D26] mb-3">حالیہ چک بلز</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#092D26]/15 text-[#092D26]/65 text-xs">
                    <th className="py-2 text-right">بل نمبر</th>
                    <th className="py-2 text-right">قسم</th>
                    <th className="py-2 text-right">تاریخ</th>
                    <th className="py-2 text-right">سینکڑے</th>
                    <th className="py-2 text-right">رقم</th>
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
          title="کسٹمر حذف کریں"
          message={`کیا آپ واقعی "${confirmDelete?.name}" کو مرکزی فہرست سے حذف کرنا چاہتے ہیں؟ ان کے پرانے بل اور لین دین ریکارڈ محفوظ رہیں گے۔`}
          confirmLabel="جی ہاں، حذف کریں"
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
          <h2 className="text-xl sm:text-2xl font-bold text-[#092D26]">مرکزی کسٹمر رجسٹریشن</h2>
          <p className="text-xs sm:text-sm text-[#092D26]/65 mt-0.5">
            ایک مرتبہ کسٹمر محفوظ کریں اور تمام 7 کاروباری شعبوں میں استعمال کریں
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
          <span>نیا کسٹمر رجسٹر کریں</span>
        </button>
      </div>

      {/* Compact Search Bar */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#092D26]/50 absolute right-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="نام یا موبائل نمبر تلاش کریں..."
          className="w-full h-[38px] rounded-xl border border-[#092D26]/15 bg-white pr-8 pl-3 text-xs sm:text-sm text-[#092D26] shadow-xs"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-white p-10 text-center border border-[#092D26]/10">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F8F0DF] flex items-center justify-center text-[#155C47]">
            <Users className="w-7 h-7" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-[#092D26]">
            {customers.length === 0 ? 'ابھی کوئی کسٹمر رجسٹر نہیں' : 'تلاش کے مطابق کوئی کسٹمر نہیں ملا'}
          </h3>
          <p className="mt-1 text-sm text-[#092D26]/65">
            پہلا کسٹمر شامل کرکے کھاتہ، چک، 5/10 روپے اور مزدوری کا حساب شروع کریں۔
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
            <span>نیا کسٹمر بنائیں</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((c) => {
            const bal = getCustomerBalances(c.id);
            const netInfo = describeBalance(bal.totalCustomerReceivable, 'work');
            const ledgerInfo = describeBalance(bal.ledgerBalance, 'ledger');
            const chakInfo = describeBalance(bal.chakBalance, 'work');
            const fiveInfo = describeBalance(bal.fiveBalance, 'work');
            const tenInfo = describeBalance(bal.tenBalance, 'work');
            const labourInfo = describeBalance(bal.labourBalance, 'work');
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className="text-right rounded-2xl bg-white p-4 sm:p-5 border border-[#092D26]/10 hover:border-[#D4AF37] shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-[#092D26]/55 font-num">{c.code}</div>
                    <h3 className="text-base font-bold text-[#092D26] truncate mt-0.5">{c.name}</h3>
                    {c.phone && <div className="text-xs text-[#092D26]/70 font-num mt-0.5">{c.phone}</div>}
                    {c.address && <div className="text-xs text-[#092D26]/55 truncate mt-0.5">{c.address}</div>}
                  </div>
                  <div className="text-left shrink-0 space-y-0.5">
                    <div className="text-[11px] font-semibold text-[#155C47] tabular-nums">
                      وصول: {formatNumber(bal.totalCustomerReceived, 0)}
                    </div>
                    <div className={`text-xs font-bold tabular-nums ${netInfo.colorClass}`}>
                      {netInfo.shortLabel}: {netInfo.formattedAbs}
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#092D26]/8 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#092D26]/65 tabular-nums">
                  <span>کھاتہ: {ledgerInfo.shortLabel} {ledgerInfo.formattedAbs}</span>
                  <span>·</span>
                  <span>چک: {chakInfo.shortLabel} {chakInfo.formattedAbs}</span>
                  <span>·</span>
                  <span>5روپے: {fiveInfo.shortLabel} {fiveInfo.formattedAbs}</span>
                  <span>·</span>
                  <span>10روپے: {tenInfo.shortLabel} {tenInfo.formattedAbs}</span>
                  {bal.labourBalance !== 0 && (
                    <>
                      <span>·</span>
                      <span>مزدوری: {labourInfo.shortLabel} {labourInfo.formattedAbs}</span>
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
