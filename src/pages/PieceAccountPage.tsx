import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowDown,
  ArrowRight,
  Calendar,
  FileText,
  MapPin,
  MessageCircle,
  MessageSquare,
  Plus,
  Trash2,
} from 'lucide-react';
import {ConfirmModal} from '../components/ConfirmModal';
import {FolderCustomersList} from '../components/FolderCustomersList';
import {ReceiptPreviewModal, type ReceiptPreviewData} from '../components/ReceiptPreviewModal';
import {useAppData} from '../context/AppDataContext';
import type {PieceBucket, PieceEntry} from '../types/business';
import {
  formatDisplayDate,
  formatDisplayTime,
  formatMoney,
  formatNumber,
  getUrduWeekday,
  openWhatsAppShare,
  round2,
  todayISO,
} from '../utils/format';

interface PieceAccountPageProps {
  bucket: PieceBucket;
  initialCustomerId?: string;
}

export const PieceAccountPage: React.FC<PieceAccountPageProps> = ({bucket, initialCustomerId}) => {
  const {
    pieceEntries,
    settings,
    getCustomerById,
    getCustomerBalances,
    savePieceEntry,
    deletePieceEntry,
    assignCustomerToFolder,
    notify,
  } = useAppData();

  const isFive = bucket === 'five';
  const folderKey = isFive ? 'five' : 'ten';
  const pageTitle = isFive ? '5 روپے والا کھاتہ' : '10 روپے والا کھاتہ';
  const currentRate = isFive ? settings.fiveRate : settings.tenRate;

  const [customerId, setCustomerId] = useState(initialCustomerId || '');
  const [sheetMode, setSheetMode] = useState<'work' | 'payment' | null>(null);
  const [editingEntry, setEditingEntry] = useState<PieceEntry | null>(null);
  const [qty, setQty] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayISO());
  const [deleteTarget, setDeleteTarget] = useState<PieceEntry | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPreviewData | null>(null);

  const folderCustomerIds = useMemo(() => {
    const s = new Set<string>();
    for (const p of pieceEntries) {
      if (p.bucket === bucket) s.add(p.customerId);
    }
    return s;
  }, [pieceEntries, bucket]);

  const selectedCustomer = customerId ? getCustomerById(customerId) : undefined;
  const bal = customerId ? getCustomerBalances(customerId) : null;

  const bucketTotalQty = bal ? (isFive ? bal.fiveTotalQty : bal.tenTotalQty) : 0;
  const bucketTotalWork = bal ? (isFive ? bal.fiveTotal : bal.tenTotal) : 0;
  const bucketReceived = bal ? (isFive ? bal.fiveReceived : bal.tenReceived) : 0;
  const bucketBalance = bal ? (isFive ? bal.fiveBalance : bal.tenBalance) : 0;

  const entriesWithBalance = useMemo(() => {
    if (!customerId) return [];
    const list = pieceEntries
      .filter((p) => p.bucket === bucket && p.customerId === customerId)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.timestamp.localeCompare(b.timestamp));

    let running = 0;
    const mapped = list.map((p) => {
      if (p.kind === 'work') running += p.amount;
      else running -= p.amount;
      return {...p, runningBalance: round2(running)};
    });
    return mapped.reverse();
  }, [pieceEntries, bucket, customerId]);

  const pendingQty = Math.max(0, Number(qty) || 0);
  const pendingRate = editingEntry?.kind === 'work' ? editingEntry.unitRate : currentRate;
  const pendingWorkAmt = round2(pendingQty * pendingRate);
  const pendingPayAmt = Math.max(0, Number(paymentAmount) || 0);

  const prevBalanceExcludingEditing = useMemo(() => {
    if (!editingEntry) return bucketBalance;
    const oldDelta = editingEntry.kind === 'work' ? editingEntry.amount : -editingEntry.amount;
    return round2(bucketBalance - oldDelta);
  }, [editingEntry, bucketBalance]);

  const sheetDelta =
    sheetMode === 'work' ? pendingWorkAmt : sheetMode === 'payment' ? -pendingPayAmt : 0;
  const projectedBalance = round2(prevBalanceExcludingEditing + sheetDelta);

  const openSheet = (mode: 'work' | 'payment', entry?: PieceEntry) => {
    setSheetMode(mode);
    if (entry) {
      setEditingEntry(entry);
      setDate(entry.date);
      setDescription(entry.description || '');
      if (entry.kind === 'work') {
        setQty(String(entry.qty));
        setPaymentAmount('');
      } else {
        setQty('');
        setPaymentAmount(String(entry.amount));
      }
    } else {
      setEditingEntry(null);
      setDate(todayISO());
      setQty('');
      setPaymentAmount('');
      setDescription('');
    }
  };

  const closeSheet = () => {
    setSheetMode(null);
    setEditingEntry(null);
    setQty('');
    setPaymentAmount('');
    setDescription('');
  };

  const handleSave = async () => {
    if (!customerId || !sheetMode) return;

    if (sheetMode === 'work') {
      if (pendingQty <= 0) {
        notify('پہلے تعداد درج کریں۔', 'error');
        return;
      }
      await assignCustomerToFolder(customerId, folderKey);
      await savePieceEntry({
        id: editingEntry?.id,
        bucket,
        customerId,
        date: date || todayISO(),
        kind: 'work',
        qty: pendingQty,
        unitRate: pendingRate,
        amount: pendingWorkAmt,
        description: description.trim() || `${pendingQty} عدد × ${pendingRate}`,
      });
    } else {
      if (pendingPayAmt <= 0) {
        notify('پہلے درست رقم درج کریں۔', 'error');
        return;
      }
      await assignCustomerToFolder(customerId, folderKey);
      await savePieceEntry({
        id: editingEntry?.id,
        bucket,
        customerId,
        date: date || todayISO(),
        kind: 'payment',
        qty: 0,
        unitRate: 0,
        amount: pendingPayAmt,
        description: description.trim() || 'ادائیگی / وصول',
      });
    }
    closeSheet();
  };

  const getShareText = () => {
    if (!selectedCustomer) return '';
    const abs = formatNumber(Math.abs(bucketBalance), 0);
    const lines = [
      `السلام علیکم ${selectedCustomer.name}!`,
      `${settings.shopName} — ${pageTitle}`,
      `کل تعداد: ${formatNumber(bucketTotalQty, 0)} عدد (ریٹ ${currentRate} روپے)`,
      `کل رقم: ${formatNumber(bucketTotalWork, 0)} روپے`,
      `ادائیگی / وصول: ${formatNumber(bucketReceived, 0)} روپے`,
    ];
    if (bucketBalance > 0) {
      lines.push(`باقی رقم (ہم نے دینی ہے): ${abs} روپے`);
    } else if (bucketBalance < 0) {
      lines.push(`ایڈوانس (آپ کے ذمہ): ${abs} روپے`);
    } else {
      lines.push('حساب مکمل برابر ہے (0 روپے)');
    }
    lines.push('شکریہ!');
    return lines.join('\n');
  };

  const handleSms = () => {
    if (!selectedCustomer) return;
    const cleanPhone = selectedCustomer.phone.replace(/[^\d+]/g, '');
    const body = encodeURIComponent(getShareText());
    const a = document.createElement('a');
    a.href = cleanPhone ? `sms:${cleanPhone}?body=${body}` : `sms:?body=${body}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const openPdfReport = () => {
    if (!selectedCustomer) return;
    const abs = formatNumber(Math.abs(bucketBalance), 0);
    const tone: 'red' | 'green' | 'default' =
      bucketBalance > 0 ? 'red' : bucketBalance < 0 ? 'green' : 'default';
    const sublabel =
      bucketBalance > 0
        ? 'باقی حق (ہم نے دینی ہے)'
        : bucketBalance < 0
        ? 'ایڈوانس (آپ کے ذمہ)'
        : 'حساب برابر';
    const footerLabel =
      bucketBalance > 0
        ? 'آپ کی باقی رقم (ہم نے دینی ہے)'
        : bucketBalance < 0
        ? 'ایڈوانس (آپ کے ذمہ)'
        : 'حساب مکمل برابر';

    setReceipt({
      title: `${pageTitle} اسٹیٹمنٹ`,
      subtitle: `موجودہ ریٹ: ${currentRate} روپے فی عدد`,
      dateLabel: `${formatDisplayDate(todayISO(), settings.dateFormat)} (بروز ${getUrduWeekday(todayISO())})`,
      partyLabel: 'کسٹمر کا نام',
      partyName: selectedCustomer.name,
      partyPhone: selectedCustomer.phone,
      partyAddress: selectedCustomer.address,
      lastColTone: 'labour',
      summaryRows: [
        {label: 'کل تعداد', value: `${formatNumber(bucketTotalQty, 0)} عدد`},
        {label: 'کل کام / رقم', value: formatMoney(bucketTotalWork), tone: 'red'},
        {label: 'ادائیگی / وصول', value: formatMoney(bucketReceived), tone: 'green'},
        {label: 'صافی بقایا', value: `${abs} روپے`, sublabel, highlight: true, tone},
      ],
      tableHeaders: ['تاریخ / بروز', 'تفصیل', 'تعداد × ریٹ', 'رقم', 'بقایا'],
      tableRows: entriesWithBalance.map((p) => {
        const wk = getUrduWeekday(p.date);
        const rText =
          p.runningBalance > 0
            ? `باقی (ہم نے دینی): ${formatNumber(p.runningBalance, 0)}`
            : p.runningBalance < 0
            ? `ایڈوانس (آپ کے ذمہ): ${formatNumber(Math.abs(p.runningBalance), 0)}`
            : 'برابر';
        return [
          `${formatDisplayDate(p.date, settings.dateFormat)}${wk ? ` (${wk})` : ''}`,
          p.kind === 'work' ? p.description || 'کام' : p.description || 'ادائیگی / وصول',
          p.kind === 'work' ? `${formatNumber(p.qty, 0)} × ${p.unitRate}` : '-',
          formatNumber(p.amount, 0),
          rText,
        ];
      }),
      footerTotalLabel: footerLabel,
      footerTotalValue: `${abs} روپے`,
      whatsappText: getShareText(),
      fileNameBase: selectedCustomer.name,
    });
  };

  // View 1: Clean Customer List
  if (!selectedCustomer) {
    return (
      <FolderCustomersList
        folderKey={folderKey}
        title={pageTitle}
        subtitle={`ریٹ ${currentRate} روپے فی عدد · صرف نام اور گاؤں لکھ کر محفوظ کریں`}
        folderCustomerIds={folderCustomerIds}
        balanceMode="work"
        getRowTotals={(cid) => {
          const b = getCustomerBalances(cid);
          return isFive
            ? {
                gross: b.fiveTotal,
                received: b.fiveReceived,
                balance: b.fiveBalance,
                extraLabel: b.fiveTotalQty > 0 ? `${formatNumber(b.fiveTotalQty, 0)} عدد` : undefined,
              }
            : {
                gross: b.tenTotal,
                received: b.tenReceived,
                balance: b.tenBalance,
                extraLabel: b.tenTotalQty > 0 ? `${formatNumber(b.tenTotalQty, 0)} عدد` : undefined,
              };
        }}
        onSelectCustomer={setCustomerId}
      />
    );
  }

  const isDene = bucketBalance > 0;
  const isAdv = bucketBalance < 0;
  const balAbs = formatNumber(Math.abs(bucketBalance), 0);

  return (
    <div className="space-y-3 pb-[calc(126px+env(safe-area-inset-bottom))] lg:pb-24 animate-enter">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            closeSheet();
            setCustomerId('');
          }}
          className="h-[40px] px-3 rounded-xl bg-white border border-[#092D26]/15 text-xs sm:text-sm font-bold text-[#092D26] inline-flex items-center gap-1.5 hover:bg-[#F8F0DF] cursor-pointer min-w-0"
        >
          <ArrowRight className="w-4 h-4 shrink-0" />
          <span className="truncate">{selectedCustomer.name}</span>
        </button>

        <button
          type="button"
          onClick={openPdfReport}
          className="h-[40px] px-3.5 rounded-xl bg-[#D4AF37] text-[#092D26] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#E4C56E] cursor-pointer shrink-0"
        >
          <FileText className="w-4 h-4" />
          <span>PDF</span>
        </button>
      </div>

      {/* Clean Net Balance Card */}
      <div className="rounded-2xl bg-white p-4 border border-[#092D26]/10 shadow-xs flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-[#092D26]/65 flex items-center gap-1.5 flex-wrap">
            {selectedCustomer.address && (
              <span className="inline-flex items-center gap-0.5 text-[#8F6E17]">
                <MapPin className="w-3 h-3" />
                {selectedCustomer.address}
              </span>
            )}
            {selectedCustomer.phone && <span className="font-num">{selectedCustomer.phone}</span>}
          </div>
          <div
            className={`text-xs font-bold mt-1 ${
              isDene ? 'text-red-700' : isAdv ? 'text-[#155C47]' : 'text-[#092D26]/70'
            }`}
          >
            {isDene ? 'باقی دینا ہے' : isAdv ? 'ایڈوانس (مزدور کے ذمہ)' : 'حساب برابر ہے'}
          </div>
          <div
            className={`text-2xl font-bold tabular-nums leading-tight ${
              isDene ? 'text-red-700' : isAdv ? 'text-[#155C47]' : 'text-[#092D26]'
            }`}
          >
            {balAbs} <span className="text-sm font-semibold">روپے</span>
          </div>
        </div>

        <div className="text-left text-[11px] tabular-nums space-y-0.5 shrink-0">
          <div className="font-semibold text-[#092D26]/75">
            تعداد: {formatNumber(bucketTotalQty, 0)} عدد
          </div>
          <div className="font-semibold text-red-700">
            کل رقم: {formatNumber(bucketTotalWork, 0)}
          </div>
          <div className="font-semibold text-[#155C47]">
            وصول: {formatNumber(bucketReceived, 0)}
          </div>
        </div>
      </div>

      {/* Simple SMS / WhatsApp Strip */}
      <div className="rounded-2xl bg-white border border-[#092D26]/10 shadow-xs grid grid-cols-2 divide-x divide-x-reverse divide-[#092D26]/10">
        <button
          type="button"
          onClick={handleSms}
          className="py-2.5 inline-flex items-center justify-center gap-2 text-xs font-bold text-[#092D26] hover:bg-[#F8F0DF]/40 cursor-pointer rounded-r-2xl"
        >
          <MessageSquare className="w-4 h-4 text-[#092D26]" />
          <span>ایس ایم ایس</span>
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppShare(selectedCustomer.phone, getShareText())}
          className="py-2.5 inline-flex items-center justify-center gap-2 text-xs font-bold text-[#155C47] hover:bg-emerald-50/60 cursor-pointer rounded-l-2xl"
        >
          <MessageCircle className="w-4 h-4 text-[#155C47]" />
          <span>واٹس ایپ</span>
        </button>
      </div>

      {/* Clean History Table */}
      <div className="rounded-2xl bg-white border border-[#092D26]/10 overflow-hidden shadow-xs">
        <div className="grid grid-cols-[1.65fr_0.75fr_0.75fr] px-3 py-2 bg-[#F8F0DF]/65 border-b border-[#092D26]/10 text-[11px] font-bold text-[#092D26]">
          <div>تاریخ و تفصیل</div>
          <div className="text-center text-red-700">تعداد / کام</div>
          <div className="text-center text-[#155C47]">ادائیگی / وصول</div>
        </div>

        {entriesWithBalance.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-[#092D26]/55 space-y-1">
            <p className="font-semibold">ابھی کوئی انٹری درج نہیں ہے۔</p>
            <p className="text-[11px]">
              نیچے <strong className="text-[#092D26]">تعداد درج کریں</strong> یا{' '}
              <strong className="text-[#155C47]">ادائیگی / وصول</strong> بٹن دبائیں۔
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#092D26]/8">
            {entriesWithBalance.map((entry) => {
              const wk = getUrduWeekday(entry.date);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => openSheet(entry.kind, entry)}
                  className="w-full text-right grid grid-cols-[1.65fr_0.75fr_0.75fr] items-stretch hover:bg-[#F8F0DF]/40 transition-colors cursor-pointer"
                >
                  <div className="px-2.5 py-2.5 min-w-0 space-y-0.5">
                    <div className="text-[11px] font-semibold text-[#092D26]">
                      <span className="font-num">
                        {formatDisplayDate(entry.date, settings.dateFormat)}
                      </span>
                      {wk ? <span className="text-[#8F6E17] mr-1">({wk})</span> : null}
                      <span className="text-[#092D26]/45 mr-1 text-[10px]">
                        {formatDisplayTime(entry.timestamp)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#092D26]/70 truncate">
                      {entry.kind === 'work'
                        ? `${formatNumber(entry.qty, 0)} عدد × ${entry.unitRate} روپے`
                        : entry.description || 'ادائیگی / وصول'}
                    </div>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                        entry.runningBalance > 0
                          ? 'bg-red-50 text-red-700'
                          : entry.runningBalance < 0
                          ? 'bg-emerald-50 text-[#155C47]'
                          : 'bg-[#F8F0DF] text-[#092D26]/70'
                      }`}
                    >
                      {entry.runningBalance > 0
                        ? `باقی: ${formatNumber(entry.runningBalance, 0)}`
                        : entry.runningBalance < 0
                        ? `ایڈوانس: ${formatNumber(Math.abs(entry.runningBalance), 0)}`
                        : 'برابر'}
                    </span>
                  </div>

                  <div
                    className={`px-1.5 py-2.5 flex items-center justify-center text-sm font-bold tabular-nums ${
                      entry.kind === 'work' ? 'bg-red-50/60 text-red-700' : 'text-[#092D26]/20'
                    }`}
                  >
                    {entry.kind === 'work' ? formatNumber(entry.amount, 0) : '—'}
                  </div>

                  <div
                    className={`px-1.5 py-2.5 flex items-center justify-center text-sm font-bold tabular-nums ${
                      entry.kind === 'payment'
                        ? 'bg-emerald-50/65 text-[#155C47]'
                        : 'text-[#092D26]/20'
                    }`}
                  >
                    {entry.kind === 'payment' ? formatNumber(entry.amount, 0) : '—'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Bottom Dual Buttons (flush at bottom of screen) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            className="no-print fixed bottom-[calc(52px+env(safe-area-inset-bottom))] lg:bottom-0 right-0 left-0 lg:right-64 xl:right-72 z-30 bg-[#F8F0DF]/95 backdrop-blur-md border-t border-[#092D26]/10 px-3 py-2"
          >
            <div className="max-w-6xl mx-auto grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => openSheet('work')}
                className="h-[46px] rounded-2xl bg-[#092D26] hover:bg-[#0d3d33] text-[#E4C56E] font-bold text-sm sm:text-base shadow-md inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <span className="w-6 h-6 rounded-full bg-[#D4AF37]/20 flex items-center justify-center">
                  <Plus className="w-4 h-4" strokeWidth={2.5} />
                </span>
                <span>تعداد درج کریں</span>
              </button>
              <button
                type="button"
                onClick={() => openSheet('payment')}
                className="h-[46px] rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm sm:text-base shadow-md inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                  <ArrowDown className="w-4 h-4" strokeWidth={2.5} />
                </span>
                <span>ادائیگی / وصول</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Clean Full-Screen Entry Sheet */}
      {sheetMode &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            className="no-print fixed inset-0 z-[105] bg-[#F8F0DF] flex flex-col max-w-lg mx-auto shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between px-4 h-[54px] bg-white border-b border-[#092D26]/10 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={closeSheet}
                  className="w-9 h-9 rounded-xl bg-[#F8F0DF] text-[#092D26] flex items-center justify-center cursor-pointer"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
                <div>
                  <h3 className="text-base font-bold text-[#092D26]">
                    {sheetMode === 'work'
                      ? editingEntry
                        ? 'تعداد میں ترمیم'
                        : `تعداد درج کریں (${currentRate} روپے فی عدد)`
                      : editingEntry
                      ? 'ادائیگی میں ترمیم'
                      : 'ادائیگی / وصول درج کریں'}
                  </h3>
                  <div className="text-[10px] text-[#092D26]/60">{selectedCustomer.name}</div>
                </div>
              </div>
              {editingEntry && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(editingEntry)}
                  className="w-9 h-9 rounded-xl bg-red-50 text-red-700 flex items-center justify-center cursor-pointer"
                  aria-label="حذف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {/* Native Overlay Date Input */}
              <label className="relative h-[44px] w-full rounded-2xl bg-white border border-[#092D26]/15 px-4 flex items-center justify-between text-sm font-bold text-[#092D26] cursor-pointer shadow-xs overflow-hidden">
                <span className="inline-flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#155C47]" />
                  <span>تاریخ</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="font-num">{formatDisplayDate(date, settings.dateFormat)}</span>
                  <span className="text-xs text-[#8F6E17]">(بروز {getUrduWeekday(date)})</span>
                </span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </label>

              {sheetMode === 'work' ? (
                <div className="rounded-2xl bg-white border-2 border-[#092D26]/20 p-4 space-y-1.5">
                  <label className="text-xs font-bold text-[#092D26]">
                    تعداد (فی عدد {pendingRate} روپے)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    placeholder="مثلاً: 50"
                    autoFocus
                    className="w-full h-[54px] rounded-xl bg-[#F8F0DF]/40 px-3 text-3xl font-bold text-[#092D26] font-num focus:outline-none text-center"
                  />
                  <div className="text-center text-xs font-bold text-[#8F6E17] tabular-nums">
                    {pendingQty > 0
                      ? `${formatNumber(pendingQty, 0)} × ${pendingRate} = ${formatNumber(pendingWorkAmt, 0)} روپے`
                      : `ہر عدد ${pendingRate} روپے`}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-white border-2 border-[#155C47]/40 p-4 space-y-1.5">
                  <label className="text-xs font-bold text-[#155C47]">
                    ادائیگی / وصول کی رقم (روپے)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="مثلاً: 500"
                    autoFocus
                    className="w-full h-[54px] rounded-xl bg-emerald-50/45 px-3 text-3xl font-bold text-[#155C47] font-num focus:outline-none text-center"
                  />
                </div>
              )}

              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="تفصیل یا نوٹ (اختیاری)"
                className="w-full h-[44px] rounded-2xl bg-white border border-[#092D26]/15 px-4 text-sm"
              />

              {/* Live Carry-Forward Summary */}
              <div className="rounded-2xl bg-[#092D26] text-white p-3.5 border border-[#D4AF37]/50 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-white/75">پچھلا بقایا:</span>
                  <span className="font-bold tabular-nums">
                    {prevBalanceExcludingEditing === 0
                      ? '0 روپے'
                      : prevBalanceExcludingEditing > 0
                      ? `${formatNumber(prevBalanceExcludingEditing, 0)} روپے (باقی)`
                      : `${formatNumber(Math.abs(prevBalanceExcludingEditing), 0)} روپے (ایڈوانس)`}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/75">
                    {sheetMode === 'work' ? 'نئی رقم:' : 'ادائیگی / وصول:'}
                  </span>
                  <span className="font-bold tabular-nums text-[#E4C56E]">
                    {formatNumber(sheetMode === 'work' ? pendingWorkAmt : pendingPayAmt, 0)} روپے
                  </span>
                </div>
                <div className="pt-1.5 border-t border-white/15 flex items-center justify-between font-bold">
                  <span className="text-[#E4C56E]">
                    {projectedBalance > 0
                      ? 'نیا باقی (ہم نے دینی ہے):'
                      : projectedBalance < 0
                      ? 'نیا ایڈوانس (مزدور کے ذمہ):'
                      : 'نیا حساب:'}
                  </span>
                  <span className="tabular-nums text-sm">
                    {projectedBalance === 0
                      ? 'مکمل برابر (0)'
                      : `${formatNumber(Math.abs(projectedBalance), 0)} روپے`}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border-t border-[#092D26]/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
              <button
                type="button"
                onClick={handleSave}
                className="w-full h-[48px] rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-base shadow-md cursor-pointer"
              >
                {editingEntry ? 'تبدیلی محفوظ کریں' : 'محفوظ کریں'}
              </button>
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        open={!!deleteTarget}
        title="انٹری حذف کریں"
        message={`کیا آپ واقعی ${formatMoney(deleteTarget?.amount ?? 0)} کی انٹری حذف کرنا چاہتے ہیں؟`}
        confirmLabel="حذف کریں"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deletePieceEntry(deleteTarget.id);
            setDeleteTarget(null);
            closeSheet();
          }
        }}
      />
      <ReceiptPreviewModal data={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};
