import React, {useMemo, useState} from 'react';
import {FileText} from 'lucide-react';
import {ReceiptPreviewModal, type ReceiptPreviewData} from '../components/ReceiptPreviewModal';
import {useAppData} from '../context/AppDataContext';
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
type DeptKey = 'all' | 'ledger' | 'chak' | 'five' | 'ten' | 'labour';

export const ReportsPage: React.FC = () => {
  const {
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    pieceEntries,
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
    const matchCustomer = (cid: string) => !filterCustomerId || cid === filterCustomerId;
    const matchDate = (d: string) => isDateInRange(d, range.from, range.to);

    let ledgerGross = 0;
    let ledgerReceived = 0;
    let chakGross = 0;
    let chakReceived = 0;
    let fiveGross = 0;
    let fiveReceived = 0;
    let tenGross = 0;
    let tenReceived = 0;
    let labourGross = 0;
    let labourReceived = 0;

    for (const e of ledgerEntries) {
      if (!matchCustomer(e.customerId) || !matchDate(e.date)) continue;
      if (e.type === 'received') ledgerReceived += e.amount;
      else ledgerGross += e.amount;
    }
    for (const b of chakBills) {
      if (!matchCustomer(b.customerId) || !matchDate(b.date)) continue;
      chakGross += b.totalAmount;
    }
    for (const p of chakPayments) {
      if (!matchCustomer(p.customerId) || !matchDate(p.date)) continue;
      chakReceived += p.amount;
    }
    for (const p of pieceEntries) {
      if (!matchCustomer(p.customerId) || !matchDate(p.date)) continue;
      if (p.bucket === 'five') {
        if (p.kind === 'work') fiveGross += p.amount;
        else fiveReceived += p.amount;
      } else {
        if (p.kind === 'work') tenGross += p.amount;
        else tenReceived += p.amount;
      }
    }
    for (const l of labourEntries) {
      if (!matchCustomer(l.customerId) || !matchDate(l.date)) continue;
      if (l.kind === 'attendance') labourGross += l.amount;
      else labourReceived += l.amount;
    }

    const totalBusinessGross = round2(ledgerGross + chakGross + fiveGross + tenGross);
    const totalBusinessReceived = round2(
      ledgerReceived + chakReceived + fiveReceived + tenReceived
    );
    const totalBusinessBalance = round2(totalBusinessGross - totalBusinessReceived);

    return {
      ledgerGross: round2(ledgerGross),
      ledgerReceived: round2(ledgerReceived),
      ledgerBal: round2(ledgerGross - ledgerReceived),
      chakGross: round2(chakGross),
      chakReceived: round2(chakReceived),
      chakBal: round2(chakGross - chakReceived),
      fiveGross: round2(fiveGross),
      fiveReceived: round2(fiveReceived),
      fiveBal: round2(fiveGross - fiveReceived),
      tenGross: round2(tenGross),
      tenReceived: round2(tenReceived),
      tenBal: round2(tenGross - tenReceived),
      labourGross: round2(labourGross),
      labourReceived: round2(labourReceived),
      labourBal: round2(labourGross - labourReceived),
      totalBusinessGross,
      totalBusinessReceived,
      totalBusinessBalance,
    };
  }, [
    ledgerEntries,
    chakBills,
    chakPayments,
    pieceEntries,
    labourEntries,
    range,
    filterCustomerId,
  ]);

  const deptRows = useMemo(() => {
    const all = [
      {key: 'ledger', label: 'کسٹمر کھاتہ (ادھار)', gross: summary.ledgerGross, rec: summary.ledgerReceived, bal: summary.ledgerBal},
      {key: 'chak', label: 'چک کیلکولیٹر مزدوری', gross: summary.chakGross, rec: summary.chakReceived, bal: summary.chakBal},
      {key: 'five', label: '5 روپے والا حساب', gross: summary.fiveGross, rec: summary.fiveReceived, bal: summary.fiveBal},
      {key: 'ten', label: '10 روپے والا حساب', gross: summary.tenGross, rec: summary.tenReceived, bal: summary.tenBal},
      {key: 'labour', label: 'دیہاڑی دار مزدوری', gross: summary.labourGross, rec: summary.labourReceived, bal: summary.labourBal},
    ];
    return dept === 'all' ? all : all.filter((r) => r.key === dept);
  }, [summary, dept]);

  const maxBar = Math.max(
    1,
    summary.ledgerGross,
    summary.chakGross,
    summary.fiveGross,
    summary.tenGross,
    summary.labourGross
  );

  const openPdfReport = () => {
    const pNames: Record<PeriodKey, string> = {
      today: 'آج کی رپورٹ',
      week: 'ہفتہ وار رپورٹ',
      month: 'ماہانہ رپورٹ',
      year: 'سالانہ رپورٹ',
      all: 'مکمل کاروباری رپورٹ',
      custom: `${formatDisplayDate(customFrom, settings.dateFormat)} تا ${formatDisplayDate(customTo, settings.dateFormat)}`,
    };
    const cName = filterCustomerId
      ? customers.find((c) => c.id === filterCustomerId)?.name || ''
      : 'تمام کسٹمرز';

    const totalInfo = describeBalance(summary.totalBusinessBalance, 'work');

    setReceipt({
      title: 'مکمل کاروباری رپورٹ',
      subtitle: `${pNames[period]} · ${cName}`,
      dateLabel: formatDisplayDate(todayISO(), settings.dateFormat),
      summaryRows: [
        {label: 'کل کسٹمرز', value: String(customers.length)},
        {label: 'کل کاروبار / ادھار', value: formatMoney(summary.totalBusinessGross)},
        {label: 'کل وصولی', value: formatMoney(summary.totalBusinessReceived), tone: 'green'},
        {label: totalInfo.label, value: `${totalInfo.formattedAbs} روپے`, highlight: true},
      ],
      tableHeaders: ['کاروباری شعبہ', 'کل رقم / مزدوری', 'وصول / ادائیگی', 'باقی / ایڈوانس'],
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
      footerTotalValue: `${totalInfo.formattedAbs} روپے`,
      fileNameBase: `business-report-${period}-${todayISO()}`,
    });
  };

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#092D26]">مکمل کاروباری رپورٹ</h2>
          <p className="text-xs sm:text-sm text-[#092D26]/65 mt-0.5">
            آج، ہفتہ، ماہانہ، سالانہ اور کسٹمر یا شعبے کے لحاظ سے مکمل حساب
          </p>
        </div>

        <button
          type="button"
          onClick={openPdfReport}
          className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] text-[#092D26] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E4C56E] cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          <span>رپورٹ PDF / پرنٹ</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#092D26]/10 shadow-xs space-y-4">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#F8F0DF]">
          {(
            [
              {k: 'today', l: 'آج'},
              {k: 'week', l: 'ہفتہ وار'},
              {k: 'month', l: 'ماہانہ'},
              {k: 'year', l: 'سالانہ'},
              {k: 'all', l: 'مکمل'},
              {k: 'custom', l: 'مخصوص تاریخ'},
            ] as const
          ).map((p) => (
            <button
              key={p.k}
              type="button"
              onClick={() => setPeriod(p.k)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                period === p.k ? 'bg-[#092D26] text-[#E4C56E]' : 'text-[#092D26]/75 hover:text-[#092D26]'
              }`}
            >
              {p.l}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">تاریخ سے</label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 font-num text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">تاریخ تک</label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 px-3.5 font-num text-sm"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">شعبے کا فلٹر</label>
            <select
              value={dept}
              onChange={(e) => setDept(e.target.value as DeptKey)}
              className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 bg-white px-3.5 text-sm"
            >
              <option value="all">تمام کاروباری شعبے</option>
              <option value="ledger">کسٹمر کھاتہ</option>
              <option value="chak">چک کیلکولیٹر</option>
              <option value="five">5 روپے والا حساب</option>
              <option value="ten">10 روپے والا حساب</option>
              <option value="labour">دیہاڑی دار مزدوری</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">کسٹمر کا فلٹر</label>
            <select
              value={filterCustomerId}
              onChange={(e) => setFilterCustomerId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#092D26]/20 bg-white px-3.5 text-sm"
            >
              <option value="">تمام کسٹمرز ({customers.length})</option>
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
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#092D26]/10">
          <div className="text-xs text-[#092D26]/65">کل کسٹمرز</div>
          <div className="text-2xl font-bold text-[#092D26] tabular-nums mt-1">{customers.length}</div>
        </div>
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#092D26]/10">
          <div className="text-xs text-[#092D26]/65">کل ادھار و کام</div>
          <div className="text-xl sm:text-2xl font-bold text-[#092D26] tabular-nums mt-1">
            {formatMoney(summary.totalBusinessGross)}
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#092D26]/10">
          <div className="text-xs text-[#092D26]/65">کل وصولی</div>
          <div className="text-xl sm:text-2xl font-bold text-[#155C47] tabular-nums mt-1">
            {formatMoney(summary.totalBusinessReceived)}
          </div>
        </div>
        {(() => {
          const totalInfo = describeBalance(summary.totalBusinessBalance, 'work');
          return (
            <div className="rounded-2xl bg-[#092D26] text-white p-4 sm:p-5 border border-[#D4AF37]/40">
              <div className="text-xs text-[#E4C56E]">{totalInfo.shortLabel} (مجموعی)</div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums mt-1">
                {totalInfo.formattedAbs} روپے
              </div>
            </div>
          );
        })()}
      </div>

      {/* Department Breakdown Table & Visual Bars */}
      <div className="rounded-2xl bg-white p-5 border border-[#092D26]/10 shadow-xs space-y-5">
        <h3 className="font-bold text-[#092D26]">شعبہ وار تفصیلی حساب</h3>

        <div className="space-y-4">
          {deptRows.map((r) => {
            const pct = Math.min(100, Math.round((r.gross / maxBar) * 100));
            const rowInfo = describeBalance(r.bal, r.key === 'ledger' ? 'ledger' : 'work');
            return (
              <div key={r.key} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-bold text-[#092D26]">{r.label}</span>
                  <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums">
                    <span className="text-[#092D26]/70">کل: {formatMoney(r.gross)}</span>
                    <span className="text-[#155C47] font-semibold">وصولی: {formatMoney(r.rec)}</span>
                    <span className={`font-bold ${rowInfo.colorClass}`}>
                      {rowInfo.shortLabel}: {rowInfo.formattedAbs}
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#F8F0DF] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      r.key === 'labour' ? 'bg-[#8F6E17]' : r.key === 'chak' ? 'bg-[#092D26]' : 'bg-[#155C47]'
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
