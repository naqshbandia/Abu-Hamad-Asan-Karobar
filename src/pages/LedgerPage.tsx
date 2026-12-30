import React, {useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  captureElementToCanvas,
  downloadBlobReliably,
  sanitizeUnicodeFileName,
} from '../utils/pdfExport';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BookOpenCheck,
  Calendar,
  Camera,
  CheckCircle2,
  Delete,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  HandCoins,
  Link2,
  MessageCircle,
  MessageSquare,
  Search,
  Share2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {BrandLogo} from '../components/BrandLogo';
import {ConfirmModal} from '../components/ConfirmModal';
import {ContactPickerButton} from '../components/ContactPickerButton';
import {CustomerFormModal} from '../components/CustomerFormModal';
import {ReceiptPreviewModal, type ReceiptPreviewData} from '../components/ReceiptPreviewModal';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import type {Customer, LedgerEntry, LedgerEntryType} from '../types/business';
import {
  extractQtyRateFromEntry,
  formatDisplayDate,
  formatDisplayTime,
  formatMoney,
  formatNumber,
  getUrduWeekday,
  openWhatsAppShare,
  parseQtyRateFormula,
  round2,
  todayISO,
} from '../utils/format';

/** Safe pure-TS arithmetic evaluator (supports +, -, ×, ÷ with operator precedence, no eval) */
function evaluateExpression(raw: string): number {
  const cleaned = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '')
    .replace(/[+\-*/.]+$/, '');
  if (!cleaned) return 0;

  // Tokenize into numbers and operators
  const tokens: string[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if ('+-*/'.includes(ch)) {
      tokens.push(ch);
      i += 1;
    } else if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        numStr += cleaned[i];
        i += 1;
      }
      tokens.push(numStr);
    } else {
      i += 1;
    }
  }

  if (tokens.length === 0) return 0;
  const nums: number[] = [];
  const ops: string[] = [];

  const applyOp = () => {
    const op = ops.pop();
    const b = nums.pop();
    const a = nums.pop();
    if (op === undefined || a === undefined || b === undefined) return;
    if (op === '+') nums.push(a + b);
    else if (op === '-') nums.push(a - b);
    else if (op === '*') nums.push(a * b);
    else if (op === '/') nums.push(b === 0 ? 0 : a / b);
  };

  const prec = (op: string) => (op === '*' || op === '/' ? 2 : 1);

  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t];
    if ('+-*/'.includes(tok)) {
      if (nums.length === 0) continue;
      while (ops.length > 0 && prec(ops[ops.length - 1]) >= prec(tok)) {
        applyOp();
      }
      ops.push(tok);
    } else {
      const val = parseFloat(tok);
      if (Number.isFinite(val)) nums.push(val);
    }
  }
  while (ops.length > 0) applyOp();
  const res = nums[0] ?? 0;
  return Number.isFinite(res) ? round2(res) : 0;
}

/** Compress uploaded bill photo so IndexedDB stays fast and compact */
function compressBillImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read error'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('image error'));
      img.onload = () => {
        const maxW = 1000;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** Clear circular direction badge for دینے / لینے */
const DirectionBadge: React.FC<{
  kind: 'lene' | 'dene' | 'clear';
  size?: 'sm' | 'md';
}> = ({kind, size = 'md'}) => {
  const dim = size === 'sm' ? 'w-7 h-7' : 'w-10 h-10';
  const iconDim = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  if (kind === 'lene') {
    return (
      <span
        className={`${dim} rounded-full bg-red-600 text-white inline-flex items-center justify-center shrink-0 shadow-xs`}
        aria-hidden="true"
      >
        <ArrowDown className={iconDim} strokeWidth={2.5} />
      </span>
    );
  }
  if (kind === 'dene') {
    return (
      <span
        className={`${dim} rounded-full bg-[#155C47] text-white inline-flex items-center justify-center shrink-0 shadow-xs`}
        aria-hidden="true"
      >
        <ArrowUp className={iconDim} strokeWidth={2.5} />
      </span>
    );
  }
  return (
    <span
      className={`${dim} rounded-full bg-[#F8F0DF] text-[#155C47] inline-flex items-center justify-center shrink-0 border border-[#D4AF37]/50`}
      aria-hidden="true"
    >
      <CheckCircle2 className={iconDim} strokeWidth={2.2} />
    </span>
  );
};

export const LedgerPage: React.FC<{initialCustomerId?: string}> = ({initialCustomerId}) => {
  const {tr, isEn, dir} = useLanguage();
  const {
    customers,
    ledgerEntries,
    settings,
    getCustomerById,
    getCustomerBalances,
    saveLedgerEntry,
    deleteLedgerEntry,
    assignCustomerToFolder,
    removeCustomerFromLedger,
    saveCustomersBulk,
    notify,
  } = useAppData();

  const [customerId, setCustomerId] = useState(initialCustomerId || '');
  const [hideTotals, setHideTotals] = useState(false);

  // Customer list state
  const [listQuery, setListQuery] = useState('');
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  // Detail view state
  const [detailQuery, setDetailQuery] = useState('');
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [filterDate, setFilterDate] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('asc');

  // Screen 3: Entry detail ("حساب کا پرچہ") viewer
  const [viewingEntryId, setViewingEntryId] = useState<string | null>(null);
  const [sharingParcha, setSharingParcha] = useState(false);
  const parchaRef = useRef<HTMLDivElement | null>(null);

  // Screen 1: Full-screen Calculator Entry ("میں نے دیے" / "میں نے لیے")
  const [calcMode, setCalcMode] = useState<'gave' | 'took' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<LedgerEntryType>('credit');
  const [expr, setExpr] = useState('');
  const [date, setDate] = useState(todayISO());
  const [description, setDescription] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [savedFormula, setSavedFormula] = useState('');
  const [billImage, setBillImage] = useState<string | undefined>(undefined);
  const billInputRef = useRef<HTMLInputElement | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<LedgerEntry | null>(null);
  const [deleteCustomerTarget, setDeleteCustomerTarget] = useState<{
    customer: Customer;
    balance: number;
    entryCount: number;
  } | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPreviewData | null>(null);

  const ledgerCustomerIds = useMemo(() => {
    const s = new Set<string>();
    for (const e of ledgerEntries) s.add(e.customerId);
    return s;
  }, [ledgerEntries]);

  const {folderCustomers, otherCustomers, totalLene, totalDene} = useMemo(() => {
    const own: Array<{customer: Customer; balance: number; entryCount: number}> = [];
    const others: Customer[] = [];
    let lene = 0;
    let dene = 0;

    for (const c of customers) {
      const inFolder = c.folders?.includes('ledger') || ledgerCustomerIds.has(c.id);
      if (inFolder) {
        const b = getCustomerBalances(c.id);
        const count = ledgerEntries.filter((e) => e.customerId === c.id).length;
        own.push({customer: c, balance: b.ledgerBalance, entryCount: count});
        if (b.ledgerBalance > 0) lene += b.ledgerBalance;
        else if (b.ledgerBalance < 0) dene += Math.abs(b.ledgerBalance);
      } else {
        others.push(c);
      }
    }

    return {
      folderCustomers: own,
      otherCustomers: others,
      totalLene: round2(lene),
      totalDene: round2(dene),
    };
  }, [customers, ledgerCustomerIds, ledgerEntries, getCustomerBalances]);

  const filteredCustomers = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    if (!q) return folderCustomers;
    return folderCustomers.filter(
      ({customer}) =>
        customer.name.toLowerCase().includes(q) ||
        (customer.address || '').toLowerCase().includes(q) ||
        customer.phone.toLowerCase().includes(q) ||
        customer.code.toLowerCase().includes(q)
    );
  }, [folderCustomers, listQuery]);

  const selectedCustomer = customerId ? getCustomerById(customerId) : undefined;
  const bal = customerId ? getCustomerBalances(customerId) : null;
  const netBalance = bal?.ledgerBalance ?? 0;

  const entriesWithBalance = useMemo(() => {
    if (!customerId) return [];
    const list = ledgerEntries
      .filter((e) => e.customerId === customerId)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.timestamp.localeCompare(b.timestamp));

    let running = 0;
    const mapped = list.map((e) => {
      if (e.type === 'received') running -= e.amount;
      else running += e.amount;
      return {...e, runningBalance: round2(running)};
    });

    const q = detailQuery.trim().toLowerCase();
    const filtered = mapped.filter((e) => {
      if (filterDate && e.date !== filterDate) return false;
      if (q) {
        const hay = `${e.description} ${e.amount} ${e.referenceNo}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return sortOrder === 'desc' ? filtered.reverse() : filtered;
  }, [ledgerEntries, customerId, detailQuery, filterDate, sortOrder]);

  const viewingEntry = viewingEntryId
    ? ledgerEntries.find((e) => e.id === viewingEntryId) || null
    : null;

  const computedAmount = useMemo(() => evaluateExpression(expr), [expr]);
  const hasOperator = /[+\-×÷]/.test(expr.slice(1));
  const activeFormula = useMemo(() => {
    const live = parseQtyRateFormula(expr);
    if (live) return live;
    if (savedFormula) {
      const fromSaved = parseQtyRateFormula(savedFormula);
      if (fromSaved && Math.abs(fromSaved.total - computedAmount) <= 0.05) {
        return fromSaved;
      }
    }
    return null;
  }, [expr, savedFormula, computedAmount]);

  // Open full-screen calculator for new entry or editing
  const openCalculator = (mode: 'gave' | 'took', entry?: LedgerEntry) => {
    setViewingEntryId(null);
    setCalcMode(mode);
    if (entry) {
      setEditingId(entry.id);
      setEntryType(entry.type);
      const parsed = extractQtyRateFromEntry(entry.referenceNo, undefined, entry.amount);
      setExpr(parsed ? parsed.compact : String(entry.amount));
      setSavedFormula(parsed ? parsed.compact : '');
      setDate(entry.date);
      setDescription(entry.description);
      setReferenceNo(entry.referenceNo);
      setBillImage(entry.billImageDataUrl);
    } else {
      setEditingId(null);
      setEntryType(mode === 'took' ? 'received' : 'credit');
      setExpr('');
      setSavedFormula('');
      setDate(todayISO());
      setDescription('');
      setReferenceNo('');
      setBillImage(undefined);
    }
  };

  const closeCalculator = () => {
    setCalcMode(null);
    setEditingId(null);
    setExpr('');
    setSavedFormula('');
    setDescription('');
    setReferenceNo('');
    setBillImage(undefined);
    setDate(todayISO());
  };

  const pressKey = (key: string) => {
    if (key === 'C') {
      setExpr('');
      setSavedFormula('');
      return;
    }
    if (key === 'BACK') {
      setExpr((prev) => prev.slice(0, -1));
      setSavedFormula('');
      return;
    }
    if (key === '=') {
      const mul = parseQtyRateFormula(expr);
      setSavedFormula(mul ? mul.compact : '');
      const val = evaluateExpression(expr);
      setExpr(val > 0 ? String(val) : '');
      return;
    }
    if ('+-×÷'.includes(key)) {
      setExpr((prev) => {
        if (!prev) return '';
        if ('+-×÷'.includes(prev[prev.length - 1])) {
          return prev.slice(0, -1) + key;
        }
        return prev + key;
      });
      return;
    }
    if (key === '.') {
      setExpr((prev) => {
        const lastPart = prev.split(/[+\-×÷]/).pop() || '';
        if (lastPart.includes('.')) return prev;
        return prev ? prev + '.' : '0.';
      });
      return;
    }
    // Digits: 0-9 or 00
    setExpr((prev) => {
      if (prev === '0' && (key === '0' || key === '00')) return '0';
      if (prev === '' && key === '00') return '0';
      if (prev === '0' && key !== '0' && key !== '00') return key;
      if (prev.length >= 22) return prev;
      return prev + key;
    });
  };

  const handleBillFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressBillImage(file);
      setBillImage(dataUrl);
      notify(tr('بل کی تصویر شامل ہو گئی۔', 'Bill photo added.'));
    } catch {
      notify(tr('تصویر لوڈ کرنے میں مسئلہ پیش آیا۔', 'Could not load image.'), 'error');
    }
  };

  const handleSaveEntry = async () => {
    if (!customerId) return;
    const finalAmount = evaluateExpression(expr);
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
      notify(tr('پہلے درست رقم درج کریں۔', 'Please enter a valid amount first.'), 'error');
      return;
    }
    await assignCustomerToFolder(customerId, 'ledger');
    const finalFormula = activeFormula?.compact || '';
    const wasOldFormula = parseQtyRateFormula(referenceNo) !== null;
    const nextReferenceNo = finalFormula || (wasOldFormula ? '' : referenceNo);
    await saveLedgerEntry({
      id: editingId || undefined,
      customerId,
      date: date || todayISO(),
      type: calcMode === 'took' ? 'received' : entryType,
      amount: finalAmount,
      description,
      referenceNo: nextReferenceNo,
      billImageDataUrl: billImage,
    });
    closeCalculator();
    setViewingEntryId(null);
  };

  const getShareMessage = (entry?: LedgerEntry) => {
    if (!selectedCustomer) return '';
    if (entry) {
      const isTook = entry.type === 'received';
      const amt = formatNumber(entry.amount, 0);
      const dt = `${formatDisplayDate(entry.date, settings.dateFormat)} (${tr('بروز ', '')}${getUrduWeekday(entry.date)})`;
      const desc = entry.description ? `\n${tr('تفصیل: ', 'Note: ')}${entry.description}` : '';
      return isEn
        ? `Hello ${selectedCustomer.name}!\n${settings.shopName} — Account Slip\n${
            isTook ? 'You Paid (Received)' : 'You Took (Credit)'
          }: Rs ${amt}\nDate: ${dt}${desc}\nThank you!`
        : `السلام علیکم ${selectedCustomer.name}!\n${settings.shopName} — حساب کا پرچہ\n${
            isTook ? 'آپ نے دیے (وصولی)' : 'آپ نے لیے (ادھار)'
          }: ${amt} روپے\nتاریخ: ${dt}${desc}\nشکریہ!`;
    }
    const abs = formatNumber(Math.abs(netBalance), 0);
    if (netBalance > 0) {
      return isEn
        ? `Hello ${selectedCustomer.name}! Reminder from ${settings.shopName}: Rs ${abs} is receivable on your account. Thank you!`
        : `السلام علیکم ${selectedCustomer.name}! ${settings.shopName} کی طرف سے یاد دہانی: آپ کے کھاتے میں ${abs} روپے لینے ہیں (بقایا)۔ شکریہ!`;
    }
    if (netBalance < 0) {
      return isEn
        ? `Hello ${selectedCustomer.name}! Account update from ${settings.shopName}: We owe you Rs ${abs} (Advance). Thank you!`
        : `السلام علیکم ${selectedCustomer.name}! ${settings.shopName} کھاتہ تفصیل: آپ کے ${abs} روپے ہمارے ذمہ دینے ہیں (ایڈوانس)۔ شکریہ!`;
    }
    return isEn
      ? `Hello ${selectedCustomer.name}! Your account balance with ${settings.shopName} is settled (Rs 0). Thank you!`
      : `السلام علیکم ${selectedCustomer.name}! ${settings.shopName} کی طرف سے آپ کا حساب برابر (0 روپے) ہے۔ شکریہ!`;
  };

  const handleSmsReminder = () => {
    if (!selectedCustomer) return;
    const cleanPhone = (selectedCustomer.phone || '').replace(/[^\d+]/g, '');
    const body = encodeURIComponent(getShareMessage());
    const a = document.createElement('a');
    a.href = cleanPhone ? `sms:${cleanPhone}?body=${body}` : `sms:?body=${body}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleShareParcha = async (entry: LedgerEntry) => {
    if (!selectedCustomer || !parchaRef.current) return;
    setSharingParcha(true);
    try {
      const canvas = await captureElementToCanvas(parchaRef.current, {
        scale: 2,
        windowWidth: 480,
      });
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (!blob) throw new Error('Image creation failed');

      const safeCustomer = sanitizeUnicodeFileName(selectedCustomer.name, selectedCustomer.code);
      const file = new File([blob], `${safeCustomer}-${isEn ? 'slip' : 'پرچہ'}-${entry.date}.png`, {
        type: 'image/png',
      });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({files: [file]}))
      ) {
        await navigator.share({
          files: [file],
          title: tr('حساب کا پرچہ', 'Account Slip'),
        });
        notify(tr('حساب کا پرچہ شیئر ہو گیا۔', 'Account slip shared.'));
        return;
      }

      downloadBlobReliably(blob, file.name);
      notify(
        tr(
          'حساب کا پرچہ تصویر ڈاؤن لوڈ ہو گئی، واٹس ایپ میں اٹیچ کر کے بھیجیں۔',
          'Slip image downloaded. Attach and send it on WhatsApp.'
        ),
        'info'
      );
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName !== 'AbortError') {
        notify(tr('حساب کا پرچہ تیار کرنے میں مسئلہ پیش آیا۔', 'Failed to prepare account slip.'), 'error');
      }
    } finally {
      setSharingParcha(false);
    }
  };

  const openPdfReport = () => {
    if (!selectedCustomer || !bal) return;
    const statusLabel =
      netBalance > 0
        ? tr('صافی بقایا (لینے ہیں)', 'Net Balance (Receivable)')
        : netBalance < 0
        ? tr('صافی بقایا (دینے ہیں)', 'Net Balance (Payable)')
        : tr('حساب برابر', 'Account Settled');
    const balanceTone: 'red' | 'green' | 'default' =
      netBalance > 0 ? 'red' : netBalance < 0 ? 'green' : 'default';
    const absFormatted = formatNumber(Math.abs(netBalance), 0);

    const orderedRows =
      sortOrder === 'desc' ? entriesWithBalance.slice().reverse() : entriesWithBalance;
    const hasQtyRate = orderedRows.some(
      (e) => extractQtyRateFromEntry(e.referenceNo, e.description, e.amount) !== null
    );

    setReceipt({
      title: tr('عام کھاتہ اسٹیٹمنٹ', 'General Ledger Statement'),
      dateLabel: `${formatDisplayDate(todayISO(), settings.dateFormat)} (${tr('بروز ', '')}${getUrduWeekday(todayISO())})`,
      partyLabel: tr('کسٹمر کا نام', 'Customer Name'),
      partyName: selectedCustomer.name,
      partyPhone: selectedCustomer.phone,
      partyAddress: selectedCustomer.address,
      summaryRows: [
        {
          label: tr('کل میں نے دیے', 'Total I Gave'),
          value: formatMoney(bal.ledgerOpening + bal.ledgerCredit + bal.ledgerPaid),
          tone: 'red',
        },
        {
          label: tr('کل میں نے لیے (وصول)', 'Total I Got (Received)'),
          value: formatMoney(bal.ledgerReceived),
          tone: 'green',
        },
        {
          label: tr('صافی بقایا', 'Net Balance'),
          value: tr(`${absFormatted} روپے`, `Rs ${absFormatted}`),
          highlight: true,
          tone: balanceTone,
        },
      ],
      tableHeaders: hasQtyRate
        ? isEn
          ? ['Date & Time', 'Details', 'Qty', 'Rate', 'Total (Gave)', 'Received', 'Balance']
          : ['تاریخ و وقت', 'تفصیل', 'تعداد', 'ریٹ', 'کل رقم (دیے)', 'وصول (لیے)', 'بقایا']
        : isEn
        ? ['Date & Time', 'Details', 'I Gave', 'I Got', 'Balance']
        : ['تاریخ و وقت', 'تفصیل', 'میں نے دیے', 'میں نے لیے', 'بقایا'],
      tableRows: orderedRows.map((e) => {
        const wk = getUrduWeekday(e.date);
        const rLabel =
          e.runningBalance > 0
            ? tr('لینے ہیں', 'Receivable')
            : e.runningBalance < 0
            ? tr('دینے ہیں', 'Payable')
            : tr('برابر', 'Settled');
        const formula = extractQtyRateFromEntry(e.referenceNo, e.description, e.amount);
        const dateText = `${formatDisplayDate(e.date, settings.dateFormat)}${wk ? ` (${wk})` : ''}\n${formatDisplayTime(e.timestamp)}`;
        const descText =
          e.description ||
          (formula
            ? `${formula.display}`
            : e.type === 'opening'
            ? tr('پچھلا بقایا', 'Opening Balance')
            : e.type === 'received'
            ? tr('وصول (لیے)', 'Received (Got)')
            : tr('میں نے دیے', 'I Gave'));
        const gaveText = e.type === 'received' ? '-' : formatNumber(e.amount, 2);
        const recText = e.type === 'received' ? formatNumber(e.amount, 2) : '-';
        const balText = `${rLabel}: ${formatNumber(Math.abs(e.runningBalance), 2)}`;
        if (hasQtyRate) {
          return [
            dateText,
            descText,
            formula ? formatNumber(formula.qty, 2) : '-',
            formula ? formatNumber(formula.rate, 2) : '-',
            gaveText,
            recText,
            balText,
          ];
        }
        return [dateText, descText, gaveText, recText, balText];
      }),
      footerTotalLabel: statusLabel,
      footerTotalValue: tr(`${absFormatted} روپے`, `Rs ${absFormatted}`),
      fileNameBase: `aam-khata-${selectedCustomer.code}`,
    });
  };

  const deleteCustomerModal = (
    <ConfirmModal
      open={!!deleteCustomerTarget}
      title={tr('کھاتہ حذف کریں', 'Delete Ledger')}
      message={
        deleteCustomerTarget
          ? (() => {
              const c = deleteCustomerTarget.customer;
              const balVal = deleteCustomerTarget.balance;
              const count = deleteCustomerTarget.entryCount;
              const otherFolders = (c.folders ?? []).filter((f) => f !== 'ledger').length > 0;
              const balWarning =
                balVal > 0
                  ? tr(
                      ` توجہ: اس کھاتے میں ${formatNumber(balVal, 0)} روپے لینے باقی ہیں۔`,
                      ` Note: Rs ${formatNumber(balVal, 0)} is receivable in this ledger.`
                    )
                  : balVal < 0
                  ? tr(
                      ` توجہ: اس کھاتے میں ${formatNumber(Math.abs(balVal), 0)} روپے دینے باقی ہیں۔`,
                      ` Note: Rs ${formatNumber(Math.abs(balVal), 0)} is payable in this ledger.`
                    )
                  : '';
              const folderNote = otherFolders
                ? tr(' باقی فولڈرز کا ریکارڈ محفوظ رہے گا۔', ' Records in other folders will stay safe.')
                : '';
              return tr(
                `کیا آپ واقعی "${c.name}" کو عام کھاتہ سے حذف کرنا چاہتے ہیں؟ (${count} انٹریز حذف ہوں گی۔)${balWarning}${folderNote}`,
                `Delete "${c.name}" from General Ledger? (${count} entries will be deleted.)${balWarning}${folderNote}`
              );
            })()
          : ''
      }
      confirmLabel={tr('حذف کریں', 'Delete')}
      onCancel={() => setDeleteCustomerTarget(null)}
      onConfirm={async () => {
        if (deleteCustomerTarget) {
          const targetId = deleteCustomerTarget.customer.id;
          await removeCustomerFromLedger(targetId);
          setDeleteCustomerTarget(null);
          if (customerId === targetId) {
            closeCalculator();
            setViewingEntryId(null);
            setCustomerId('');
            setDetailQuery('');
            setFilterDate('');
          }
        }
      }}
    />
  );

  // =========================================================================
  // VIEW 1: CUSTOMER LIST (EasyKhata-style Urdu "لینے ہیں" / "دینے ہیں")
  // =========================================================================
  if (!selectedCustomer || !bal) {
    return (
      <div className="space-y-3.5 animate-enter">
        <div className="rounded-3xl bg-white p-4 border border-[#092D26]/10 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#092D26] text-[#E4C56E] flex items-center justify-center">
                <BookOpenCheck className="w-4 h-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-[#092D26]">
                {tr('عام کھاتہ (مجموعی حساب)', 'General Ledger (Summary)')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setHideTotals((v) => !v)}
              className="p-2 rounded-xl text-[#092D26]/65 hover:bg-[#F8F0DF] cursor-pointer"
              aria-label={
                hideTotals
                  ? tr('رقم دکھائیں', 'Show amounts')
                  : tr('رقم چھپائیں', 'Hide amounts')
              }
            >
              {hideTotals ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-red-50/80 border border-red-200/70 p-3 flex items-center gap-2.5">
              <DirectionBadge kind="lene" />
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-red-700 tabular-nums truncate">
                  {hideTotals ? '••••' : tr(`${formatNumber(totalLene, 0)} روپے`, `Rs ${formatNumber(totalLene, 0)}`)}
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-semibold text-red-700/85">
                  <HandCoins className="w-3.5 h-3.5 shrink-0" />
                  <span>{tr('لینے ہیں', 'Receivable')}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50/85 border border-emerald-200/80 p-3 flex items-center gap-2.5">
              <DirectionBadge kind="dene" />
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#155C47] tabular-nums truncate">
                  {hideTotals ? '••••' : tr(`${formatNumber(totalDene, 0)} روپے`, `Rs ${formatNumber(totalDene, 0)}`)}
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#155C47]/90">
                  <HandCoins className="w-3.5 h-3.5 shrink-0" />
                  <span>{tr('دینے ہیں', 'Payable')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Search + Add Customer / Link Existing Bar */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className={`w-4 h-4 text-[#092D26]/45 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                isEn ? 'left-3' : 'right-3'
              }`}
            />
            <input
              type="text"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder={tr('نام، گاؤں یا نمبر تلاش کریں...', 'Search name, village, or phone...')}
              className={`w-full h-[38px] rounded-xl bg-white border border-[#092D26]/20 text-xs sm:text-sm focus:outline-none focus:border-[#155C47] ${
                isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
              }`}
            />
          </div>
          {otherCustomers.length > 0 && (
            <button
              type="button"
              onClick={() => setShowLinkPicker((v) => !v)}
              className="h-[38px] px-2.5 rounded-xl bg-white border border-[#092D26]/20 text-[#092D26] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#F8F0DF] cursor-pointer shrink-0"
              aria-label={tr('پرانا کسٹمر شامل کریں', 'Add existing customer')}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tr('پرانا', 'Existing')}</span>
            </button>
          )}
          <ContactPickerButton
            variant="compact"
            onPick={async (picked) => {
              const saved = await saveCustomersBulk([picked], 'ledger');
              if (saved[0]) setCustomerId(saved[0].id);
            }}
            onPickMultiple={async (pickedList) => {
              const saved = await saveCustomersBulk(pickedList, 'ledger');
              if (saved.length === 1) setCustomerId(saved[0].id);
            }}
          />
          <button
            type="button"
            onClick={() => setShowNewCustomer(true)}
            className="h-[38px] px-3 rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{tr('نیا کسٹمر', 'New Customer')}</span>
          </button>
        </div>

        {showLinkPicker && otherCustomers.length > 0 && (
          <div className="rounded-2xl bg-white border border-[#D4AF37]/60 overflow-hidden shadow-xs">
            <div className="px-3.5 py-2 bg-[#F8F0DF]/70 border-b border-[#092D26]/10 flex items-center justify-between text-xs font-bold">
              <span>{tr('دوسرے فولڈر سے کسٹمر شامل کریں', 'Add customer from another folder')}</span>
              <button
                type="button"
                onClick={() => setShowLinkPicker(false)}
                className="p-1 text-[#092D26]/65 cursor-pointer"
                aria-label={tr('بند کریں', 'Close')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-[#092D26]/8 max-h-48 overflow-y-auto">
              {otherCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={async () => {
                    await assignCustomerToFolder(c.id, 'ledger');
                    setShowLinkPicker(false);
                    setCustomerId(c.id);
                  }}
                  className={`w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-[#F8F0DF]/50 cursor-pointer ${
                    isEn ? 'text-left' : 'text-right'
                  }`}
                >
                  <span className="text-sm font-semibold text-[#092D26]">{c.name}</span>
                  <span className="text-xs font-bold text-[#155C47]">{tr('+ شامل کریں', '+ Add')}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {filteredCustomers.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#092D26]/10 p-8 text-center shadow-xs space-y-3">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-[#F8F0DF] border-2 border-[#D4AF37]/60 flex items-center justify-center">
              <BookOpenCheck className="w-10 h-10 text-[#155C47]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#092D26]">
                {listQuery.trim()
                  ? tr('کوئی کسٹمر نہیں ملا', 'No customer found')
                  : tr('کھاتہ کسٹمر شامل کریں', 'Add Ledger Customer')}
              </h3>
              <p className="text-xs sm:text-sm text-[#092D26]/65 mt-1">
                {tr(
                  'پہلا کسٹمر شامل کریں اور لینے دینے کا آسان حساب شروع کریں۔',
                  'Add your first customer to start tracking credit and payments easily.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewCustomer(true)}
              className="h-[44px] px-6 rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{tr('نیا کسٹمر شامل کریں', 'Add New Customer')}</span>
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[#092D26]/10 shadow-xs overflow-hidden divide-y divide-[#092D26]/8">
            {filteredCustomers.map(({customer, balance, entryCount}) => {
              const kind = balance > 0 ? 'lene' : balance < 0 ? 'dene' : 'clear';
              const abs = formatNumber(Math.abs(balance), 0);
              return (
                <div
                  key={customer.id}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-[#F8F0DF]/45 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setCustomerId(customer.id)}
                    className={`flex-1 min-w-0 flex items-center justify-between gap-3 cursor-pointer ${
                      isEn ? 'text-left' : 'text-right'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#092D26] text-[#E4C56E] font-bold text-sm flex items-center justify-center shrink-0">
                        {customer.name.trim().slice(0, 1) || (isEn ? 'C' : 'ک')}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-bold text-[#092D26] truncate">
                          {customer.name}
                        </div>
                        <div className="text-[11px] text-[#092D26]/55 truncate">
                          {[customer.address, customer.phone].filter(Boolean).join(' · ') ||
                            customer.code}{' '}
                          · {entryCount} {tr('انٹریز', 'entries')}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className={`tabular-nums ${isEn ? 'text-right' : 'text-left'}`}>
                        {kind === 'lene' && (
                          <>
                            <div className="text-sm font-bold text-red-700">{tr(`${abs} روپے`, `Rs ${abs}`)}</div>
                            <div className="text-[10px] font-semibold text-red-600">{tr('لینے ہیں', 'Receivable')}</div>
                          </>
                        )}
                        {kind === 'dene' && (
                          <>
                            <div className="text-sm font-bold text-[#155C47]">{tr(`${abs} روپے`, `Rs ${abs}`)}</div>
                            <div className="text-[10px] font-semibold text-[#155C47]">{tr('دینے ہیں', 'Payable')}</div>
                          </>
                        )}
                        {kind === 'clear' && (
                          <>
                            <div className="text-sm font-bold text-[#092D26]/70">{tr('0 روپے', 'Rs 0')}</div>
                            <div className="text-[10px] font-semibold text-[#155C47]">{tr('حساب برابر', 'Settled')}</div>
                          </>
                        )}
                      </div>
                      <DirectionBadge kind={kind} size="sm" />
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteCustomerTarget({customer, balance, entryCount})}
                    className="w-8 h-8 rounded-xl bg-red-50/80 text-red-600 hover:bg-red-100 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    aria-label={tr(`${customer.name} کا کھاتہ حذف کریں`, `Delete ${customer.name} ledger`)}
                    title={tr('کھاتہ حذف کریں', 'Delete ledger')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <CustomerFormModal
          open={showNewCustomer}
          folderKey="ledger"
          onClose={() => setShowNewCustomer(false)}
          onSaved={async (c) => {
            await assignCustomerToFolder(c.id, 'ledger');
            setCustomerId(c.id);
          }}
        />
        {deleteCustomerModal}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: SELECTED CUSTOMER ACCOUNT DETAIL
  // =========================================================================
  const balKind = netBalance > 0 ? 'lene' : netBalance < 0 ? 'dene' : 'clear';
  const balAbs = formatNumber(Math.abs(netBalance), 0);

  return (
    <div className="space-y-2.5 pb-[calc(126px+env(safe-area-inset-bottom))] lg:pb-24 animate-enter">
      {/* Top Customer Header */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl px-3 py-2 border border-[#092D26]/10 shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              closeCalculator();
              setViewingEntryId(null);
              setCustomerId('');
              setDetailQuery('');
              setFilterDate('');
            }}
            className="w-9 h-9 rounded-xl bg-[#F8F0DF] text-[#092D26] flex items-center justify-center shrink-0 hover:bg-[#E4C56E]/50 cursor-pointer"
            aria-label={tr('واپس', 'Back')}
          >
            <ArrowRight className={`w-4 h-4 ${isEn ? 'rotate-180' : ''}`} />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#092D26] truncate">
              {selectedCustomer.name}
            </h2>
            <div className="text-[10px] text-[#092D26]/60 font-num truncate">
              {selectedCustomer.phone || selectedCustomer.code}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openPdfReport}
            className="h-[34px] px-2.5 rounded-xl bg-[#D4AF37] text-[#092D26] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#E4C56E] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setDeleteCustomerTarget({
                customer: selectedCustomer,
                balance: netBalance,
                entryCount: ledgerEntries.filter((e) => e.customerId === selectedCustomer.id).length,
              })
            }
            className="h-[34px] w-[34px] rounded-xl bg-red-50 text-red-700 hover:bg-red-100 flex items-center justify-center cursor-pointer"
            aria-label={tr('کھاتہ حذف کریں', 'Delete ledger')}
            title={tr('کھاتہ حذف کریں', 'Delete ledger')}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Prominent Net Balance Card */}
      <div
        className={`rounded-2xl p-3.5 border shadow-xs flex items-center justify-between gap-3 ${
          balKind === 'lene'
            ? 'bg-red-50 border-red-200'
            : balKind === 'dene'
            ? 'bg-emerald-50 border-emerald-200'
            : 'bg-white border-[#092D26]/10'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <DirectionBadge kind={balKind} />
          <div>
            <div
              className={`text-xs font-bold inline-flex items-center gap-1 ${
                balKind === 'lene'
                  ? 'text-red-700'
                  : balKind === 'dene'
                  ? 'text-[#155C47]'
                  : 'text-[#092D26]/70'
              }`}
            >
              <HandCoins className="w-3.5 h-3.5" />
              <span>
                {balKind === 'lene'
                  ? tr('میں نے لینے ہیں', 'I Will Receive')
                  : balKind === 'dene'
                  ? tr('میں نے دینے ہیں', 'I Have to Pay')
                  : tr('حساب برابر ہے', 'Account Settled')}
              </span>
            </div>
            <div
              className={`text-2xl font-bold tabular-nums leading-tight ${
                balKind === 'lene'
                  ? 'text-red-700'
                  : balKind === 'dene'
                  ? 'text-[#155C47]'
                  : 'text-[#092D26]'
              }`}
            >
              {isEn ? (
                <>
                  <span className="text-sm font-semibold">Rs </span>
                  {balAbs}
                </>
              ) : (
                <>
                  {balAbs} <span className="text-sm font-semibold">روپے</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className={`text-[10px] sm:text-xs tabular-nums space-y-0.5 shrink-0 ${isEn ? 'text-right' : 'text-left'}`}>
          <div className="text-red-700 font-semibold">
            {tr('دیے: ', 'Gave: ')}{formatNumber(bal.ledgerOpening + bal.ledgerCredit + bal.ledgerPaid, 0)}
          </div>
          <div className="text-[#155C47] font-semibold">
            {tr('لیے: ', 'Got: ')}{formatNumber(bal.ledgerReceived, 0)}
          </div>
        </div>
      </div>

      {/* 3-Action Strip: Date | SMS | WhatsApp */}
      <div
        className={`rounded-2xl bg-white border border-[#092D26]/10 shadow-xs grid grid-cols-3 divide-x ${
          isEn ? '' : 'divide-x-reverse'
        } divide-[#092D26]/10`}
      >
        <button
          type="button"
          onClick={() => setShowDateFilter((v) => !v)}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
            isEn ? 'rounded-l-2xl' : 'rounded-r-2xl'
          } ${
            showDateFilter || filterDate
              ? 'bg-[#F8F0DF] text-[#092D26]'
              : 'text-[#092D26]/80 hover:bg-[#F8F0DF]/40'
          }`}
        >
          <Calendar className="w-4 h-4 text-[#8F6E17]" />
          <span>{tr('تاریخ', 'Date')}</span>
        </button>
        <button
          type="button"
          onClick={handleSmsReminder}
          className="py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-[#092D26]/80 hover:bg-[#F8F0DF]/40 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 text-[#092D26]" />
          <span>{tr('ایس ایم ایس', 'SMS')}</span>
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppShare(selectedCustomer.phone, getShareMessage())}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-[#155C47] hover:bg-emerald-50/60 cursor-pointer ${
            isEn ? 'rounded-r-2xl' : 'rounded-l-2xl'
          }`}
        >
          <MessageCircle className="w-4 h-4 text-[#155C47]" />
          <span>{tr('واٹس ایپ', 'WhatsApp')}</span>
        </button>
      </div>

      {showDateFilter && (
        <div className="flex items-center gap-2 bg-white rounded-xl p-2 border border-[#D4AF37]/50">
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="flex-1 h-[36px] rounded-lg border border-[#092D26]/20 px-2.5 text-xs font-num"
          />
          {filterDate && (
            <button
              type="button"
              onClick={() => setFilterDate('')}
              className="h-[36px] px-3 rounded-lg bg-[#F8F0DF] text-xs font-bold text-[#092D26] cursor-pointer"
            >
              {tr('صاف کریں', 'Clear')}
            </button>
          )}
        </div>
      )}

      {/* Compact One-Line Search + Sort + PDF */}
      <div className="grid grid-cols-[1fr_auto_auto] gap-1.5 items-center">
        <div className="relative min-w-0">
          <Search
            className={`w-3.5 h-3.5 text-[#092D26]/45 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
              isEn ? 'left-2.5' : 'right-2.5'
            }`}
          />
          <input
            type="text"
            value={detailQuery}
            onChange={(e) => setDetailQuery(e.target.value)}
            placeholder={tr('تفصیل یا رقم تلاش کریں...', 'Search details or amount...')}
            className={`w-full h-[36px] rounded-xl bg-white border border-[#092D26]/15 text-xs focus:outline-none focus:border-[#155C47] ${
              isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'
            }`}
          />
        </div>
        <button
          type="button"
          onClick={() => setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))}
          className="h-[36px] w-[36px] rounded-xl bg-white border border-[#092D26]/15 flex items-center justify-center text-[#092D26] hover:bg-[#F8F0DF] cursor-pointer"
          aria-label={tr('ترتیب بدلیں', 'Change sort order')}
        >
          <ArrowUpDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={openPdfReport}
          className="h-[36px] w-[36px] rounded-xl bg-white border border-[#092D26]/15 flex items-center justify-center text-[#092D26] hover:bg-[#F8F0DF] cursor-pointer"
          aria-label={tr('PDF رپورٹ', 'PDF Report')}
        >
          <FileText className="w-4 h-4" />
        </button>
      </div>

      {/* 3-Column Ledger Table */}
      <div className="rounded-2xl bg-white border border-[#092D26]/10 overflow-hidden shadow-xs">
        <div className="grid grid-cols-[1.65fr_0.75fr_0.75fr] px-3 py-2 bg-[#F8F0DF]/75 border-b border-[#092D26]/10 text-[11px] font-bold text-[#092D26]/80">
          <div>{tr('تاریخ و وقت', 'Date & Time')}</div>
          <div className="text-center text-red-700 inline-flex items-center justify-center gap-0.5">
            <ArrowUp className="w-3 h-3" />
            <span>{tr('میں نے دیے', 'I Gave')}</span>
          </div>
          <div className="text-center text-[#155C47] inline-flex items-center justify-center gap-0.5">
            <ArrowDown className="w-3 h-3" />
            <span>{tr('میں نے لیے', 'I Got')}</span>
          </div>
        </div>

        {entriesWithBalance.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-[#092D26]/55 space-y-1">
            <p className="font-semibold">{tr('ابھی کوئی انٹری موجود نہیں۔', 'No entries yet.')}</p>
            <p className="text-[11px]">
              {tr('نیچے ', 'Tap ')}
              <strong className="text-red-700">{tr('میں نے دیے', 'I Gave')}</strong>
              {tr(' یا ', ' or ')}
              <strong className="text-[#155C47]">{tr('میں نے لیے', 'I Got')}</strong>
              {tr(' بٹن دبائیں۔', ' below.')}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#092D26]/8">
            {entriesWithBalance.map((entry) => {
              const isTook = entry.type === 'received';
              const wk = getUrduWeekday(entry.date);
              const rKind =
                entry.runningBalance > 0 ? 'lene' : entry.runningBalance < 0 ? 'dene' : 'clear';
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setViewingEntryId(entry.id)}
                  className={`w-full grid grid-cols-[1.65fr_0.75fr_0.75fr] items-stretch hover:bg-[#F8F0DF]/40 transition-colors cursor-pointer ${
                    isEn ? 'text-left' : 'text-right'
                  }`}
                >
                  <div className="px-2.5 py-2.5 flex items-start gap-2 min-w-0">
                    <span
                      className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                        isTook ? 'bg-emerald-50 text-[#155C47]' : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {isTook ? (
                        <ArrowDown className="w-3.5 h-3.5" strokeWidth={2.5} />
                      ) : (
                        <ArrowUp className="w-3.5 h-3.5" strokeWidth={2.5} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-[#092D26]/85 leading-snug">
                        <span className="font-num">{formatDisplayDate(entry.date, settings.dateFormat)}</span>
                        {wk ? <span className={`text-[#8F6E17] ${isEn ? 'ml-1' : 'mr-1'}`}>({wk})</span> : null}
                      </div>
                      <div className="text-[10px] text-[#092D26]/55 font-num mt-0.5">
                        {formatDisplayTime(entry.timestamp)}
                      </div>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                          rKind === 'lene'
                            ? 'bg-red-50 text-red-700'
                            : rKind === 'dene'
                            ? 'bg-emerald-50 text-[#155C47]'
                            : 'bg-[#F8F0DF] text-[#092D26]/70'
                        }`}
                      >
                        {rKind === 'lene'
                          ? tr(
                              `بقایا لینے: ${formatNumber(Math.abs(entry.runningBalance), 0)} روپے`,
                              `Bal Due: Rs ${formatNumber(Math.abs(entry.runningBalance), 0)}`
                            )
                          : rKind === 'dene'
                          ? tr(
                              `بقایا دینے: ${formatNumber(Math.abs(entry.runningBalance), 0)} روپے`,
                              `Bal Payable: Rs ${formatNumber(Math.abs(entry.runningBalance), 0)}`
                            )
                          : tr('حساب برابر', 'Settled')}
                      </span>
                      {(() => {
                        const f = extractQtyRateFromEntry(
                          entry.referenceNo,
                          entry.description,
                          entry.amount
                        );
                        return (
                          <>
                            {f && (
                              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F8F0DF] border border-[#D4AF37]/45 text-[10px] font-bold text-[#092D26] font-num">
                                <span>{f.display}</span>
                                <span className="text-[#8F6E17]">
                                  ({tr('تعداد', 'Qty')} {formatNumber(f.qty, 2)} · {tr('ریٹ', 'Rate')} {formatNumber(f.rate, 2)})
                                </span>
                              </div>
                            )}
                            {(entry.description || entry.billImageDataUrl) && (
                              <div className="text-[11px] text-[#092D26]/75 truncate mt-1 inline-flex items-center gap-1 max-w-full">
                                {entry.billImageDataUrl && (
                                  <Camera className="w-3 h-3 text-[#8F6E17] shrink-0" />
                                )}
                                <span className="truncate">{entry.description || tr('بل کی تصویر', 'Bill Photo')}</span>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>

                  <div
                    className={`px-2 py-2.5 flex items-center justify-center text-sm font-bold tabular-nums ${
                      !isTook ? 'bg-red-50/65 text-red-700' : 'text-[#092D26]/20'
                    }`}
                  >
                    {!isTook ? `${formatNumber(entry.amount, 0)}` : '—'}
                  </div>

                  <div
                    className={`px-2 py-2.5 flex items-center justify-center text-sm font-bold tabular-nums ${
                      isTook ? 'bg-emerald-50/70 text-[#155C47]' : 'text-[#092D26]/20'
                    }`}
                  >
                    {isTook ? `${formatNumber(entry.amount, 0)}` : '—'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Bottom Dual Action Buttons */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className={`no-print fixed bottom-[calc(52px+env(safe-area-inset-bottom))] lg:bottom-0 right-0 left-0 z-30 bg-[#F8F0DF]/95 backdrop-blur-md border-t border-[#092D26]/10 px-3 py-2 ${
              isEn ? 'lg:left-64 xl:left-72' : 'lg:right-64 xl:right-72'
            }`}
          >
            <div className="max-w-6xl mx-auto grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => openCalculator('gave')}
                className="h-[46px] rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm sm:text-base shadow-md inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
              >
                <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                  <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
                </span>
                <span>{tr('میں نے دیے', 'I Gave')}</span>
              </button>
              <button
                type="button"
                onClick={() => openCalculator('took')}
                className="h-[46px] rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm sm:text-base shadow-md inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
              >
                <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                  <ArrowDown className="w-4 h-4" strokeWidth={2.5} />
                </span>
                <span>{tr('میں نے لیے', 'I Got')}</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* FULL-SCREEN CALCULATOR ENTRY */}
      {calcMode &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="fixed inset-0 z-[95] bg-[#F8F0DF] flex flex-col max-w-lg mx-auto shadow-2xl animate-fade-in"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 h-[54px] bg-white border-b border-[#092D26]/10 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={closeCalculator}
                  className="w-9 h-9 rounded-xl bg-[#F8F0DF] text-[#092D26] flex items-center justify-center cursor-pointer"
                  aria-label={tr('واپس', 'Back')}
                >
                  <ArrowRight className={`w-5 h-5 ${isEn ? 'rotate-180' : ''}`} />
                </button>
                <h3
                  className={`text-lg font-bold ${
                    calcMode === 'gave' ? 'text-red-700' : 'text-[#155C47]'
                  }`}
                >
                  {editingId
                    ? calcMode === 'gave'
                      ? tr('میں نے دیے (ترمیم)', 'I Gave (Edit)')
                      : tr('میں نے لیے (ترمیم)', 'I Got (Edit)')
                    : calcMode === 'gave'
                    ? tr('میں نے دیے', 'I Gave')
                    : tr('میں نے لیے', 'I Got')}
                </h3>
              </div>
              {calcMode === 'gave' && (
                <button
                  type="button"
                  onClick={() => setEntryType((t) => (t === 'opening' ? 'credit' : 'opening'))}
                  className={`h-[32px] px-2.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                    entryType === 'opening'
                      ? 'bg-[#8F6E17] text-white border-[#8F6E17]'
                      : 'bg-white text-[#092D26]/75 border-[#092D26]/20'
                  }`}
                >
                  {entryType === 'opening' ? tr('پچھلا بقایا ✓', 'Opening ✓') : tr('پچھلا بقایا', 'Opening')}
                </button>
              )}
            </div>

            {/* Top Inputs Area */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
              {/* Amount Calculator Display */}
              <div
                className={`rounded-2xl bg-white border-2 px-4 py-3 shadow-xs ${
                  calcMode === 'gave' ? 'border-red-300' : 'border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-bold ${
                      calcMode === 'gave' ? 'text-red-700' : 'text-[#155C47]'
                    }`}
                  >
                    {tr('روپے', 'Rs')}
                  </span>
                  <div
                    dir="ltr"
                    className={`text-2xl font-bold text-[#092D26] font-num tracking-wide truncate ${
                      isEn ? 'text-right' : 'text-left'
                    }`}
                  >
                    {expr || '0'}
                  </div>
                </div>
                {(hasOperator || activeFormula) && (
                  <div className="flex items-center justify-between gap-2 text-xs font-bold mt-0.5 tabular-nums">
                    <span className="text-[#8F6E17]">
                      {activeFormula
                        ? tr(
                            `تعداد: ${formatNumber(activeFormula.qty, 2)} × ریٹ: ${formatNumber(activeFormula.rate, 2)}`,
                            `Qty: ${formatNumber(activeFormula.qty, 2)} × Rate: ${formatNumber(activeFormula.rate, 2)}`
                          )
                        : ''}
                    </span>
                    <span className="text-[#155C47]">
                      = {formatMoney(computedAmount)}
                    </span>
                  </div>
                )}
              </div>

              {/* Description */}
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tr('تفصیل (اختیاری)', 'Details / Note (optional)')}
                className="w-full h-[44px] rounded-2xl bg-white border border-[#092D26]/15 px-4 text-sm text-[#092D26] placeholder:text-[#092D26]/45 focus:outline-none focus:border-[#155C47]"
              />

              {/* Date Pill + Add Bill Photo Pill */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="relative h-[42px] rounded-full bg-white border border-[#092D26]/15 px-3 flex items-center justify-center gap-1.5 text-xs font-bold text-[#092D26] cursor-pointer shadow-xs overflow-hidden">
                  <Calendar className="w-4 h-4 text-[#155C47] shrink-0" />
                  <span className="truncate font-num">
                    {formatDisplayDate(date, settings.dateFormat)}
                  </span>
                  <span className="text-[10px] text-[#8F6E17] shrink-0">
                    ({getUrduWeekday(date)})
                  </span>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    aria-label={tr('تاریخ منتخب کریں', 'Select Date')}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => billInputRef.current?.click()}
                  className={`h-[42px] rounded-full border px-3 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer shadow-xs ${
                    billImage
                      ? 'bg-emerald-50 border-[#155C47]/40 text-[#155C47]'
                      : 'bg-white border-[#092D26]/15 text-[#092D26]'
                  }`}
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {billImage ? tr('تصویر شامل ہے', 'Photo Added') : tr('بل کی تصویر', 'Bill Photo')}
                  </span>
                </button>
                <input
                  ref={billInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleBillFile}
                  className="hidden"
                />
              </div>

              {billImage && (
                <div className="relative rounded-2xl overflow-hidden border border-[#092D26]/15 bg-white p-1.5 inline-flex items-center gap-2">
                  <img
                    src={billImage}
                    alt={tr('بل کی تصویر', 'Bill Photo')}
                    className="w-16 h-16 object-cover rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setBillImage(undefined)}
                    className="px-2.5 py-1.5 rounded-xl bg-red-50 text-red-700 text-xs font-bold cursor-pointer"
                  >
                    {tr('تصویر ہٹائیں', 'Remove Photo')}
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Save Button + Built-in Calculator Keypad */}
            <div className="bg-white border-t border-[#092D26]/10 px-3 pt-3 pb-4 space-y-2.5 shrink-0">
              <button
                type="button"
                onClick={handleSaveEntry}
                className={`w-full h-[46px] rounded-full text-white font-bold text-base shadow-md cursor-pointer active:scale-[0.99] transition-all ${
                  calcMode === 'gave'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#155C47] hover:bg-[#092D26]'
                }`}
              >
                {editingId ? tr('اپڈیٹ کریں', 'Update') : tr('محفوظ کریں', 'Save')}
              </button>

              {/* Numeric Calculator Grid */}
              <div dir="ltr" className="grid grid-cols-4 gap-2 select-none">
                <button
                  type="button"
                  onClick={() => pressKey('C')}
                  className="h-[46px] rounded-xl bg-[#F8F0DF] text-[#092D26] font-bold text-lg hover:bg-[#E4C56E]/40 active:scale-95 cursor-pointer"
                >
                  C
                </button>
                <button
                  type="button"
                  onClick={() => pressKey('÷')}
                  className="h-[46px] rounded-xl bg-[#F8F0DF] text-[#092D26] font-bold text-xl hover:bg-[#E4C56E]/40 active:scale-95 cursor-pointer"
                >
                  ÷
                </button>
                <button
                  type="button"
                  onClick={() => pressKey('×')}
                  className="h-[46px] rounded-xl bg-[#F8F0DF] text-[#092D26] font-bold text-xl hover:bg-[#E4C56E]/40 active:scale-95 cursor-pointer"
                >
                  ×
                </button>
                <button
                  type="button"
                  onClick={() => pressKey('BACK')}
                  className="h-[46px] rounded-xl bg-[#F8F0DF] text-[#092D26] flex items-center justify-center hover:bg-[#E4C56E]/40 active:scale-95 cursor-pointer"
                  aria-label={tr('مٹائیں', 'Backspace')}
                >
                  <Delete className="w-5 h-5" />
                </button>

                {['7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => pressKey(d)}
                    className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => pressKey('-')}
                  className="h-[46px] rounded-xl bg-[#092D26]/12 text-[#092D26] font-bold text-2xl active:scale-95 cursor-pointer"
                >
                  −
                </button>

                {['4', '5', '6'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => pressKey(d)}
                    className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => pressKey('+')}
                  className="row-span-2 rounded-xl bg-[#092D26]/15 text-[#092D26] font-bold text-2xl active:scale-95 cursor-pointer"
                >
                  +
                </button>

                {['1', '2', '3'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => pressKey(d)}
                    className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    {d}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => pressKey('0')}
                  className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => pressKey('00')}
                  className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-lg font-num active:scale-95 cursor-pointer shadow-2xs"
                >
                  00
                </button>
                <button
                  type="button"
                  onClick={() => pressKey('.')}
                  className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-2xl font-num active:scale-95 cursor-pointer shadow-2xs"
                >
                  .
                </button>
                <button
                  type="button"
                  onClick={() => pressKey('=')}
                  className="h-[46px] rounded-xl bg-[#D4AF37] text-[#092D26] font-bold text-2xl active:scale-95 cursor-pointer"
                >
                  =
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ENTRY DETAIL + SHAREABLE SLIP CARD */}
      {viewingEntry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="fixed inset-0 z-[94] bg-[#F8F0DF] flex flex-col max-w-lg mx-auto shadow-2xl animate-fade-in"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 h-[54px] bg-white border-b border-[#092D26]/10 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setViewingEntryId(null)}
                  className="w-9 h-9 rounded-xl bg-[#F8F0DF] text-[#092D26] flex items-center justify-center cursor-pointer"
                  aria-label={tr('واپس', 'Back')}
                >
                  <ArrowRight className={`w-5 h-5 ${isEn ? 'rotate-180' : ''}`} />
                </button>
                <h3
                  className={`text-lg font-bold ${
                    viewingEntry.type === 'received' ? 'text-[#155C47]' : 'text-red-700'
                  }`}
                >
                  {viewingEntry.type === 'received' ? tr('میں نے لیے', 'I Got') : tr('میں نے دیے', 'I Gave')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(viewingEntry)}
                className="w-9 h-9 rounded-xl bg-red-50 text-red-700 flex items-center justify-center cursor-pointer hover:bg-red-100"
                aria-label={tr('حذف', 'Delete')}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {/* Compact Summary Boxes */}
              <div className="rounded-2xl bg-white p-3.5 border border-[#092D26]/10 font-bold text-lg text-[#092D26] tabular-nums">
                {formatMoney(viewingEntry.amount, false)}
              </div>

              <div className="inline-flex items-center gap-2 rounded-full bg-white border border-[#092D26]/10 px-3.5 py-2 text-xs font-bold text-[#092D26]">
                <Calendar className="w-4 h-4 text-[#155C47]" />
                <span className="font-num">
                  {formatDisplayDate(viewingEntry.date, settings.dateFormat)}
                </span>
                <span className="text-[#8F6E17]">({getUrduWeekday(viewingEntry.date)})</span>
              </div>

              {viewingEntry.description && (
                <div className="rounded-2xl bg-white p-3.5 border border-[#092D26]/10 text-sm text-[#092D26]">
                  {viewingEntry.description}
                </div>
              )}

              {viewingEntry.billImageDataUrl && (
                <div className="rounded-2xl bg-white p-2 border border-[#092D26]/10">
                  <img
                    src={viewingEntry.billImageDataUrl}
                    alt={tr('بل کی تصویر', 'Bill Photo')}
                    className="w-full max-h-60 object-contain rounded-xl"
                  />
                </div>
              )}

              {/* Shareable Account Slip Card (Hex-only colors for html2canvas!) */}
              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold text-[#092D26]/65 px-1">
                  {tr('حساب کا پرچہ', 'Account Slip')}
                </div>
                <div
                  ref={parchaRef}
                  dir={dir}
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '20px',
                    border: '1px solid #E5E7EB',
                    overflow: 'hidden',
                    boxShadow: '0 4px 14px rgba(9,45,38,0.08)',
                    fontFamily: isEn
                      ? "'Inter', system-ui, sans-serif"
                      : "'IBM Plex Sans Arabic', 'Noto Nastaliq Urdu', system-ui, sans-serif",
                  }}
                >
                  <div style={{padding: '18px 20px 12px'}}>
                    <div
                      style={{
                        fontSize: '20px',
                        fontWeight: 700,
                        color: '#092D26',
                      }}
                    >
                      {tr('حساب کا پرچہ', 'Account Slip')}
                    </div>
                    <div style={{fontSize: '12px', color: '#4B5563', marginTop: '2px'}}>
                      {formatDisplayTime(viewingEntry.timestamp)} ·{' '}
                      {formatDisplayDate(viewingEntry.date, settings.dateFormat)} ({tr('بروز ', '')}
                      {getUrduWeekday(viewingEntry.date)})
                    </div>
                    <div style={{fontSize: '13px', fontWeight: 700, color: '#155C47', marginTop: '6px'}}>
                      {selectedCustomer.name}
                    </div>
                  </div>

                  <div
                    style={{
                      backgroundColor: viewingEntry.type === 'received' ? '#155C47' : '#DC2626',
                      color: '#FFFFFF',
                      padding: '16px 20px',
                      margin: '0 14px',
                      borderRadius: '16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{fontSize: '12px', opacity: 0.92}}>
                        {viewingEntry.type === 'received'
                          ? tr('آپ نے دیے (وصولی)', 'You Paid (Received)')
                          : tr('آپ نے لیے (ادھار)', 'You Took (Credit)')}
                      </div>
                      <div style={{fontSize: '28px', fontWeight: 800, marginTop: '2px'}}>
                        {formatMoney(viewingEntry.amount)}
                      </div>
                      {(() => {
                        const f = extractQtyRateFromEntry(
                          viewingEntry.referenceNo,
                          viewingEntry.description,
                          viewingEntry.amount
                        );
                        if (!f) return null;
                        return (
                          <div style={{fontSize: '12px', marginTop: '3px', opacity: 0.95}}>
                            {tr('تعداد', 'Qty')}: {formatNumber(f.qty, 2)} × {tr('ریٹ', 'Rate')}: {formatNumber(f.rate, 2)}
                          </div>
                        );
                      })()}
                    </div>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(255,255,255,0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {viewingEntry.type === 'received' ? (
                        <ArrowDown className="w-6 h-6" color="#FFFFFF" />
                      ) : (
                        <ArrowUp className="w-6 h-6" color="#FFFFFF" />
                      )}
                    </div>
                  </div>

                  <div style={{padding: '14px 20px 18px'}}>
                    <div style={{fontSize: '11px', fontWeight: 700, color: '#6B7280'}}>
                      {tr('تفصیل', 'Details')}
                    </div>
                    <div style={{fontSize: '14px', color: '#111827', marginTop: '2px'}}>
                      {viewingEntry.description ||
                        (viewingEntry.type === 'received'
                          ? tr('نقد وصولی', 'Cash Received')
                          : tr('کھاتہ انٹری', 'Ledger Entry'))}
                    </div>

                    <div
                      style={{
                        marginTop: '16px',
                        paddingTop: '12px',
                        borderTop: '1px solid #E5E7EB',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{fontSize: '13px', fontWeight: 700, color: '#092D26'}}>
                        {settings.shopName}
                      </div>
                      <BrandLogo customSrc={settings.logoDataUrl} size={28} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="bg-white border-t border-[#092D26]/10 p-3 grid grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => openCalculator(viewingEntry.type === 'received' ? 'took' : 'gave', viewingEntry)}
                className="h-[46px] rounded-full bg-white border-2 border-[#092D26]/20 text-[#092D26] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#F8F0DF] cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>{tr('ترمیم کریں', 'Edit')}</span>
              </button>
              <button
                type="button"
                disabled={sharingParcha}
                onClick={() => handleShareParcha(viewingEntry)}
                className="h-[46px] rounded-full bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Share2 className="w-4 h-4" />
                <span>{sharingParcha ? tr('تیار ہو رہا ہے...', 'Preparing...') : tr('واٹس ایپ / شیئر', 'WhatsApp / Share')}</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        open={!!deleteTarget}
        title={tr('انٹری حذف کریں', 'Delete Entry')}
        message={tr(
          `کیا آپ واقعی ${formatMoney(deleteTarget?.amount ?? 0)} کی انٹری حذف کرنا چاہتے ہیں؟`,
          `Are you sure you want to delete this entry of ${formatMoney(deleteTarget?.amount ?? 0)}?`
        )}
        confirmLabel={tr('حذف کریں', 'Delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteLedgerEntry(deleteTarget.id);
            if (viewingEntryId === deleteTarget.id) setViewingEntryId(null);
            setDeleteTarget(null);
          }
        }}
      />
      {deleteCustomerModal}
      <ReceiptPreviewModal data={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};
