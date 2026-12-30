import React, {useMemo, useState} from 'react';
import {FileText} from 'lucide-react';
import {ReceiptPreviewModal, type ReceiptPreviewData} from '../components/ReceiptPreviewModal';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import {
  describeBalance,
  formatDisplayDate,
  formatMoney,
  getRangeDates,
  isDateInRange,
  round2,
  todayISO,
} from '../utils/format';

type PeriodKey = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';
type DeptKey = 'all' | 'ledger' | 'chak' | 'labour';

export const ReportsPage: React.FC = () => {
  const {tr} = useLanguage();
  const {
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    labourEntries,
    settings,
  } = useAppData();

  const [period, setPeriod] = useState<PeriodKey>('month');
  const [dept, setDept] = useState<DeptKey>('all');
  const [filterCustomerId, setFilterCustomerId] = useState('');
  const [customFrom, setCustomFrom] = useState(todayISO());
  const [customTo, setCustomTo] = useState(todayISO());
  const [receipt, setReceipt] = useState<ReceiptPreviewData | null>(null);

  const range = useMemo(() => {
    if (period === 'custom') return {from: customFrom, to: customTo};
    return getRangeDates(period);
  }, [period, customFrom, customTo]);

  const summary = useMemo(() => {
    const activeCustomerIds = new Set(customers.map((c) => c.id));
    const matchCustomer = (cid: string) =>
      activeCustomerIds.has(cid) && (!filterCustomerId || cid === filterCustomerId);
    const matchDate = (d: string) => isDateInRange(d, range.from, range.to);

    let ledgerGross = 0;
    let ledgerReceived = 0;
    let chakGross = 0;
    let chakReceived = 0;
    let labourGross = 0;
    let labourReceived = 0;

    for (const e of ledgerEntries) {
      if (!matchCustomer(e.customerId) || !matchDate(e.date)) continue;
      if (e.type === 'received') ledgerReceived += e.amount;
      else ledgerGross += e.amount;
    }
    for (const b of chakBills) {
      if (b.archived || !matchCustomer(b.customerId) || !matchDate(b.date)) continue;
      chakGross += b.totalAmount;
    }
    for (const p of chakPayments) {
      if (p.archived || !matchCustomer(p.customerId) || !matchDate(p.date)) continue;
      chakReceived += p.amount;
    }
    for (const l of labourEntries) {
      if (!matchCustomer(l.customerId) || !matchDate(l.date)) continue;
      if (l.kind === 'attendance') labourGross += l.amount;
      else labourReceived += l.amount;
    }

    const totalBusinessGross = round2(ledgerGross + chakGross);
    const totalBusinessReceived = round2(ledgerReceived + chakReceived);
    const totalBusinessBalance = round2(totalBusinessGross - totalBusinessReceived);

    return {
      ledgerGross: round2(ledgerGross),
      ledgerReceived: round2(ledgerReceived),
      ledgerBal: round2(ledgerGross - ledgerReceived),
      chakGross: round2(chakGross),
      chakReceived: round2(chakReceived),
      chakBal: round2(chakGross - chakReceived),
      labourGross: round2(labourGross),
      labourReceived: round2(labourReceived),
      labourBal: round2(labourGross - labourReceived),
      totalBusinessGross,
      totalBusinessReceived,
      totalBusinessBalance,
    };
  }, [
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    labourEntries,
    range,
    filterCustomerId,
  ]);

  const deptRows = useMemo(() => {
    const all = [
      {key: 'ledger', label: tr('عام کھاتہ (ادھار و وصول)', 'General Ledger (Credit & Payments)'), gross: summary.ledgerGross, rec: summary.ledgerReceived, bal: summary.ledgerBal},
      {key: 'chak', label: tr('چک کیلکولیٹر مزدوری', 'Chak Calculator Wages'), gross: summary.chakGross, rec: summary.chakReceived, bal: summary.chakBal},
      {key: 'labour', label: tr('دیہاڑی دار مزدوری', 'Daily Labour Wages'), gross: summary.labourGross, rec: summary.labourReceived, bal: summary.labourBal},
    ];
    return dept === 'all' ? all : all.filter((r) => r.key === dept);
  }, [summary, dept, tr]);

  const maxBar = Math.max(
    1,
    summary.ledgerGross,
    summary.chakGross,
    summary.labourGross
  );

  const openPdfReport = () => {
    const pNames: Record<PeriodKey, string> = {
      today: tr('آج کی رپورٹ', "Today's Report"),
      week: tr('ہفتہ وار رپورٹ', 'Weekly Report'),
      month: tr('ماہانہ رپورٹ', 'Monthly Report'),
      year: tr('سالانہ رپورٹ', 'Yearly Report'),
      all: tr('مکمل کاروباری رپورٹ', 'Full Business Report'),
      custom: `${formatDisplayDate(customFrom, settings.dateFormat)} ${tr('تا', 'to')} ${formatDisplayDate(customTo, settings.dateFormat)}`,
    };
    const cName = filterCustomerId
      ? customers.find((c) => c.id === filterCustomerId)?.name || ''
      : tr('تمام کسٹمرز', 'All Customers');

    const totalInfo = describeBalance(summary.totalBusinessBalance, 'work');

    setReceipt({
      title: tr('مکمل کاروباری رپورٹ', 'Full Business Report'),
      subtitle: `${pNames[period]} · ${cName}`,
      dateLabel: formatDisplayDate(todayISO(), settings.dateFormat),
      summaryRows: [
        {label: tr('کل کسٹمرز', 'Total Customers'), value: String(customers.length)},
        {label: tr('کل کاروبار / ادھار', 'Total Business / Credit'), value: formatMoney(summary.totalBusinessGross)},
        {label: tr('کل وصولی', 'Total Received'), value: formatMoney(summary.totalBusinessReceived), tone: 'green'},
        {label: totalInfo.label, value: formatMoney(Math.abs(summary.totalBusinessBalance)), highlight: true},
      ],
      tableHeaders: [
        tr('کاروباری شعبہ', 'Department'),
        tr('کل رقم / مزدوری', 'Total / Wages'),
        tr('وصول / ادائیگی', 'Received / Paid'),
        tr('باقی / ایڈوانس', 'Balance / Advance'),
      ],
      tableRows: deptRows.map((r) => {
        const rowInfo = describeBalance(r.bal, r.key === 'ledger' ? 'ledger' : 'work');
        return [
          r.label,
          formatMoney(r.gross),
          formatMoney(r.rec),
          `${rowInfo.shortLabel}: ${rowInfo.formattedAbs}`,
        ];
      }),
      footerTotalLabel: totalInfo.label,
      footerTotalValue: formatMoney(Math.abs(summary.totalBusinessBalance)),
      fileNameBase: `business-report-${period}-${todayISO()}`,
    });
  };

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0B192C]">
            {tr('مکمل کاروباری رپورٹ', 'Business Summary Report')}
          </h2>
          <p className="text-xs sm:text-sm text-[#0B192C]/65 mt-0.5">
            {tr(
              'آج، ہفتہ، ماہانہ، سالانہ اور کسٹمر یا شعبے کے لحاظ سے مکمل حساب',
              'Today, weekly, monthly, yearly, customer & department breakdown'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={openPdfReport}
          className="min-h-[44px] px-5 rounded-xl bg-[#C9A962] text-[#0B192C] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E5CF97] cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          <span>{tr('رپورٹ PDF / پرنٹ', 'Report PDF / Print')}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#0B192C]/10 shadow-xs space-y-4">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#F2EFE9]">
          {(
            [
              {k: 'today', l: tr('آج', 'Today')},
              {k: 'week', l: tr('ہفتہ وار', 'Weekly')},
              {k: 'month', l: tr('ماہانہ', 'Monthly')},
              {k: 'year', l: tr('سالانہ', 'Yearly')},
              {k: 'all', l: tr('مکمل', 'All Time')},
              {k: 'custom', l: tr('مخصوص تاریخ', 'Custom Date')},
            ] as const
          ).map((p) => (
            <button
              key={p.k}
              type="button"
              onClick={() => setPeriod(p.k)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                period === p.k ? 'bg-[#0B192C] text-[#E5CF97]' : 'text-[#0B192C]/75 hover:text-[#0B192C]'
              }`}
            >
              {p.l}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('تاریخ سے', 'From Date')}</label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 font-num text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('تاریخ تک', 'To Date')}</label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 px-3.5 font-num text-sm"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{tr('شعبے کا فلٹر', 'Department Filter')}</label>
            <select
              value={dept}
              onChange={(e) => setDept(e.target.value as DeptKey)}
              className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 bg-white px-3.5 text-sm"
            >
              <option value="all">{tr('تمام کاروباری شعبے', 'All Departments')}</option>
              <option value="ledger">{tr('عام کھاتہ', 'General Ledger')}</option>
              <option value="chak">{tr('چک کیلکولیٹر', 'Chak Calculator')}</option>
              <option value="labour">{tr('دیہاڑی دار مزدوری', 'Daily Labour')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{tr('کسٹمر کا فلٹر', 'Customer Filter')}</label>
            <select
              value={filterCustomerId}
              onChange={(e) => setFilterCustomerId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#0B192C]/20 bg-white px-3.5 text-sm"
            >
              <option value="">{tr(`تمام کسٹمرز (${customers.length})`, `All Customers (${customers.length})`)}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#0B192C]/10">
          <div className="text-xs text-[#0B192C]/65">{tr('کل کسٹمرز', 'Total Customers')}</div>
          <div className="text-2xl font-bold text-[#0B192C] tabular-nums mt-1">{customers.length}</div>
        </div>
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#0B192C]/10">
          <div className="text-xs text-[#0B192C]/65">{tr('کل ادھار و کام', 'Total Credit & Work')}</div>
          <div className="text-xl sm:text-2xl font-bold text-[#0B192C] tabular-nums mt-1">
            {formatMoney(summary.totalBusinessGross)}
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#0B192C]/10">
          <div className="text-xs text-[#0B192C]/65">{tr('کل وصولی', 'Total Received')}</div>
          <div className="text-xl sm:text-2xl font-bold text-[#1B3B6F] tabular-nums mt-1">
            {formatMoney(summary.totalBusinessReceived)}
          </div>
        </div>
        {(() => {
          const totalInfo = describeBalance(summary.totalBusinessBalance, 'work');
          return (
            <div className="rounded-2xl bg-[#0B192C] text-white p-4 sm:p-5 border border-[#C9A962]/40">
              <div className="text-xs text-[#E5CF97]">
                {totalInfo.shortLabel} ({tr('مجموعی', 'Net')})
              </div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums mt-1">
                {formatMoney(Math.abs(summary.totalBusinessBalance))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Department Breakdown Table & Visual Bars */}
      <div className="rounded-2xl bg-white p-5 border border-[#0B192C]/10 shadow-xs space-y-5">
        <h3 className="font-bold text-[#0B192C]">
          {tr('شعبہ وار تفصیلی حساب', 'Department Breakdown')}
        </h3>

        <div className="space-y-4">
          {deptRows.map((r) => {
            const pct = Math.min(100, Math.round((r.gross / maxBar) * 100));
            const rowInfo = describeBalance(r.bal, r.key === 'ledger' ? 'ledger' : 'work');
            return (
              <div key={r.key} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-bold text-[#0B192C]">{r.label}</span>
                  <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums">
                    <span className="text-[#0B192C]/70">
                      {tr('کل', 'Total')}: {formatMoney(r.gross)}
                    </span>
                    <span className="text-[#1B3B6F] font-semibold">
                      {tr('وصولی', 'Received')}: {formatMoney(r.rec)}
                    </span>
                    <span className={`font-bold ${rowInfo.colorClass}`}>
                      {rowInfo.shortLabel}: {rowInfo.formattedAbs}
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#F2EFE9] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      r.key === 'labour' ? 'bg-[#8B6D2E]' : r.key === 'chak' ? 'bg-[#0B192C]' : 'bg-[#1B3B6F]'
                    }`}
                    style={{width: `${pct}%`}}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ReceiptPreviewModal data={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};
