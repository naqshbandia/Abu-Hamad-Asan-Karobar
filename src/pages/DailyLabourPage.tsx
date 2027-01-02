import React, {useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Clock,
  Delete,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  HardHat,
  History,
  MessageCircle,
  MessageSquare,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {ConfirmModal} from '../components/ConfirmModal';
import {ContactPickerButton} from '../components/ContactPickerButton';
import {CustomerFormModal} from '../components/CustomerFormModal';
import {ReceiptPreviewModal, type ReceiptPreviewData} from '../components/ReceiptPreviewModal';
import {VoiceInputButton} from '../components/VoiceInputButton';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import type {AttendanceStatus, Customer, CustomerRole, LabourEntry, LabourWorker} from '../types/business';
import {
  calculateLabourWage,
  downloadTextFile,
  evaluateCalcExpression,
  formatClockTime24To12,
  formatDisplayDate,
  formatMinutesAsUrdu,
  formatMoney,
  formatNumber,
  getCustomerRoleBadgeClass,
  getCustomerRoleLabel,
  getUrduWeekday,
  openWhatsAppShare,
  round2,
  todayISO,
} from '../utils/format';

interface DisplayRow {
  rowKey: string;
  entry: LabourEntry;
  linkedPayment?: LabourEntry;
  date: string;
  contractor: string;
  location: string;
  startTime: string;
  endTime: string;
  workedMinutes: number;
  crossesMidnight: boolean;
  earned: number;
  received: number;
  remaining: number;
  runningBalance: number;
  notes: string;
  isPaymentOnly: boolean;
  isOpening: boolean;
  isBundle: boolean;
  bundleQty: number;
  bundleRate: number;
}

const OPENING_LOCATION_TAG = 'پرانا حساب';
const BUNDLE_LOCATION_TAG = 'بنڈل چانٹی';
const LAST_BUNDLE_RATE_KEY = 'ak_last_bundle_rate';

const isOpeningEntry = (e: LabourEntry): boolean =>
  e.entrySubtype === 'opening' ||
  e.location === OPENING_LOCATION_TAG ||
  (e.description || '').startsWith('سابقہ /');

const isBundleEntry = (e: LabourEntry): boolean =>
  e.entrySubtype === 'bundle' ||
  e.location === BUNDLE_LOCATION_TAG ||
  (Boolean(e.bundleQty) && Boolean(e.bundleRate));

const isEntryEdited = (e?: LabourEntry): boolean =>
  Boolean(e && (e.isEdited || (e.updatedAt && e.createdAt && e.updatedAt !== e.createdAt)));

const appendSpokenText = (prev: string, spoken: string): string =>
  prev.trim() ? `${prev.trim()} ${spoken}` : spoken;

const getRolePhrases = (role: CustomerRole, isEn = false) => {
  if (role === 'contractor') {
    if (isEn) {
      return {
        roleLabel: 'Contractor',
        posCardTitle: 'Receivable from Contractor',
        posShort: 'Receivable',
        posPdf: 'Balance Due (from Contractor)',
        posPdfShort: 'Due',
        posShare: 'Balance Due (You Owe)',
        negCardTitle: 'Advance to Contractor',
        negShort: 'Payable (Adv)',
        negPdf: 'Advance (Payable to Contractor)',
        negPdfShort: 'Adv',
        negShare: 'Advance (We Owe)',
        payLabel: 'Amount Received (from Contractor)',
        payRowLabel: 'Received (from Contractor)',
        posIsGood: true,
      };
    }
    return {
      roleLabel: 'ٹھیکے دار',
      posCardTitle: 'ٹھیکے دار سے لینا باقی ہے',
      posShort: 'لینا ہے',
      posPdf: 'باقی حق (ٹھیکے دار سے لینا)',
      posPdfShort: 'لینا',
      posShare: 'باقی رقم (آپ نے دینی ہے)',
      negCardTitle: 'ٹھیکے دار کو دینا باقی (ایڈوانس)',
      negShort: 'دینا (ایڈوانس)',
      negPdf: 'ایڈوانس (ٹھیکے دار کو دینا)',
      negPdfShort: 'دینا (ایڈوانس)',
      negShare: 'ایڈوانس (ہم نے دینی ہے)',
      payLabel: 'وصول شدہ رقم (ٹھیکے دار سے)',
      payRowLabel: 'وصولی (ٹھیکے دار سے)',
      posIsGood: true,
    };
  }
  if (isEn) {
    return {
      roleLabel: 'Worker',
      posCardTitle: 'Payable to Worker',
      posShort: 'Payable',
      posPdf: 'Balance Due (We Owe)',
      posPdfShort: 'Payable',
      posShare: 'Balance Due (We Owe)',
      negCardTitle: 'Advance (from Worker)',
      negShort: 'Advance',
      negPdf: 'Advance (Receivable)',
      negPdfShort: 'Advance',
      negShare: 'Advance (Receivable)',
      payLabel: 'Amount Paid to Worker',
      payRowLabel: 'Paid / Received',
      posIsGood: false,
    };
  }
  return {
    roleLabel: 'مزدور',
    posCardTitle: 'مزدور کو دینا باقی ہے',
    posShort: 'دینے ہیں',
    posPdf: 'باقی حق (ہم نے دینی ہے)',
    posPdfShort: 'دینا',
    posShare: 'باقی رقم (ہم نے دینی ہے)',
    negCardTitle: 'ایڈوانس (مزدور سے لینا)',
    negShort: 'ایڈوانس',
    negPdf: 'ایڈوانس (آپ کے ذمہ)',
    negPdfShort: 'ایڈوانس',
    negShare: 'ایڈوانس (آپ کے ذمہ)',
    payLabel: 'مزدور کو دی گئی رقم (ادائیگی)',
    payRowLabel: 'ادائیگی / وصول',
    posIsGood: false,
  };
};

interface LegacyHtmlRecord {
  id?: string | number;
  date?: string;
  contractor?: string;
  location?: string;
  startTime?: string;
  endTime?: string;
  workedHours?: number;
  workedMinutes?: number;
  todayLabour?: number;
  received?: number;
  notes?: string;
  dailyWage?: number;
}

function addHoursToTime(hhmm: string, hoursToAdd: number): string {
  const [hStr, mStr] = (hhmm || '08:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const startMin = (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
  const endMin = (startMin + Math.round(hoursToAdd * 60)) % (24 * 60);
  const eh = Math.floor(endMin / 60);
  const em = endMin % 60;
  return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
}

export const DailyLabourPage: React.FC<{initialCustomerId?: string}> = ({initialCustomerId}) => {
  const {tr, isEn, dir} = useLanguage();
  const {
    customers,
    labourWorkers,
    labourEntries,
    settings,
    getCustomerById,
    saveCustomer,
    saveCustomersBulk,
    saveLabourWorker,
    deleteLabourWorker,
    saveLabourEntry,
    deleteLabourEntry,
    updateSettings,
    notify,
  } = useAppData();

  const initialWorkerId = useMemo(() => {
    if (!initialCustomerId) return '';
    return labourWorkers.find((w) => w.customerId === initialCustomerId)?.id || '';
  }, [initialCustomerId, labourWorkers]);

  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(initialWorkerId);
  const [hideTotals, setHideTotals] = useState(false);

  // Worker list state
  const [listQuery, setListQuery] = useState('');
  const [showNewWorker, setShowNewWorker] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newWage, setNewWage] = useState(String(settings.defaultDailyWage || 1200));
  const [newRole, setNewRole] = useState<'worker' | 'contractor'>('worker');
  const [newOpeningType, setNewOpeningType] = useState<'none' | 'earned' | 'advance'>('none');
  const [newOpeningAmount, setNewOpeningAmount] = useState('');

  // Worker detail filters
  const [detailQuery, setDetailQuery] = useState('');
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [filterDate, setFilterDate] = useState('');

  // Full-screen Entry Sheet
  const [sheetMode, setSheetMode] = useState<'attendance' | 'bundle' | 'payment' | 'opening' | null>(null);
  const [openingType, setOpeningType] = useState<'earned' | 'advance'>('earned');
  const [bundleRateInput, setBundleRateInput] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_BUNDLE_RATE_KEY) || '4.5';
    } catch {
      return '4.5';
    }
  });
  const [bundleQtyInput, setBundleQtyInput] = useState<string>('');
  const [bundleActiveField, setBundleActiveField] = useState<'qty' | 'rate'>('qty');
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingLinkedPaymentId, setEditingLinkedPaymentId] = useState<string | null>(null);
  const [status, setStatus] = useState<AttendanceStatus>('present');
  const [date, setDate] = useState(todayISO());
  const [startTime, setStartTime] = useState(settings.defaultStartTime || '08:00');
  const [endTime, setEndTime] = useState(settings.defaultEndTime || '16:00');
  const [dailyWageInput, setDailyWageInput] = useState(String(settings.defaultDailyWage || 1200));
  const [scheduledHoursInput, setScheduledHoursInput] = useState(
    String(settings.defaultWorkHours || 8)
  );
  const [receivedInput, setReceivedInput] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  // Modals & backup import/export
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deleteRowTarget, setDeleteRowTarget] = useState<DisplayRow | null>(null);
  const [deleteWorkerTarget, setDeleteWorkerTarget] = useState<{
    worker: LabourWorker;
    name: string;
    balance: number;
    entryCount: number;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<LegacyHtmlRecord[] | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPreviewData | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Build worker summaries
  const workerItems = useMemo(() => {
    return labourWorkers
      .map((w) => {
        const cust = getCustomerById(w.customerId);
        const role: CustomerRole = cust?.role === 'contractor' ? 'contractor' : 'worker';
        let earned = 0;
        let regularEarned = 0;
        let bundleEarned = 0;
        let bundleQtyTotal = 0;
        let openingEarned = 0;
        let received = 0;
        let regularReceived = 0;
        let openingAdvance = 0;
        let days = 0;
        let entryCount = 0;
        for (const e of labourEntries) {
          if (e.workerId !== w.id) continue;
          entryCount += 1;
          const opening = isOpeningEntry(e);
          const bundle = !opening && isBundleEntry(e);
          if (e.kind === 'attendance') {
            earned += e.amount;
            if (opening) {
              openingEarned += e.amount;
            } else if (bundle) {
              bundleEarned += e.amount;
              bundleQtyTotal += e.bundleQty || 0;
            } else {
              regularEarned += e.amount;
              if (e.status !== 'absent') days += 1;
            }
          } else {
            received += e.amount;
            if (opening) openingAdvance += e.amount;
            else regularReceived += e.amount;
          }
        }
        return {
          worker: w,
          customer: cust,
          role,
          name: cust?.name || (role === 'contractor' ? tr('ٹھیکے دار', 'Contractor') : tr('مزدور', 'Worker')),
          phone: cust?.phone || '',
          earned: round2(earned),
          regularEarned: round2(regularEarned),
          bundleEarned: round2(bundleEarned),
          bundleQtyTotal: round2(bundleQtyTotal),
          openingEarned: round2(openingEarned),
          received: round2(received),
          regularReceived: round2(regularReceived),
          openingAdvance: round2(openingAdvance),
          balance: round2(earned - received),
          days,
          entryCount,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, isEn ? 'en' : 'ur'));
  }, [labourWorkers, labourEntries, getCustomerById, isEn, tr]);

  const totals = useMemo(() => {
    let totalDene = 0;
    let totalAdvance = 0;
    let totalDays = 0;
    let totalBundles = 0;
    let totalEarned = 0;
    let totalReceived = 0;
    for (const item of workerItems) {
      totalDays += item.days;
      totalBundles += item.bundleQtyTotal;
      totalEarned += item.earned;
      totalReceived += item.received;
      if (item.role === 'contractor') {
        if (item.balance > 0) totalAdvance += item.balance;
        else if (item.balance < 0) totalDene += Math.abs(item.balance);
      } else {
        if (item.balance > 0) totalDene += item.balance;
        else if (item.balance < 0) totalAdvance += Math.abs(item.balance);
      }
    }
    return {
      totalDene: round2(totalDene),
      totalAdvance: round2(totalAdvance),
      totalDays,
      totalBundles: round2(totalBundles),
      totalEarned: round2(totalEarned),
      totalReceived: round2(totalReceived),
    };
  }, [workerItems]);

  const filteredWorkers = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    if (!q) return workerItems;
    return workerItems.filter(
      (i) => i.name.toLowerCase().includes(q) || i.phone.toLowerCase().includes(q)
    );
  }, [workerItems, listQuery]);

  const activeWorker = useMemo(
    () => workerItems.find((i) => i.worker.id === selectedWorkerId) || null,
    [workerItems, selectedWorkerId]
  );

  // Build paired display rows with running balance for active worker
  const activeRows = useMemo<DisplayRow[]>(() => {
    if (!activeWorker) return [];
    const paymentById = new Map<string, LabourEntry>();
    const linkedPaymentIds = new Set<string>();
    const workerEntries = labourEntries.filter((e) => e.workerId === activeWorker.worker.id);

    for (const e of workerEntries) {
      if (e.kind === 'payment') paymentById.set(e.id, e);
      if (e.kind === 'attendance' && e.linkedPaymentId) linkedPaymentIds.add(e.linkedPaymentId);
    }

    const chronological: DisplayRow[] = [];
    const sortedAsc = workerEntries
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.timestamp.localeCompare(b.timestamp));

    let running = 0;
    for (const e of sortedAsc) {
      const opening = isOpeningEntry(e);
      const bundle = !opening && isBundleEntry(e);
      if (e.kind === 'attendance') {
        const linkedPayment = e.linkedPaymentId ? paymentById.get(e.linkedPaymentId) : undefined;
        const earned = round2(e.amount);
        const received = round2(linkedPayment?.amount ?? 0);
        running = round2(running + earned - received);
        chronological.push({
          rowKey: e.id,
          entry: e,
          linkedPayment,
          date: e.date,
          contractor: activeWorker.name,
          location: opening || bundle ? '' : e.location || '',
          startTime: opening || bundle ? '' : e.actualStart || '08:00',
          endTime: opening || bundle ? '' : e.actualEnd || '16:00',
          workedMinutes: opening || bundle || e.status === 'absent' ? 0 : e.totalMinutes ?? 0,
          crossesMidnight: opening || bundle ? false : Boolean(e.crossesMidnight),
          earned,
          received,
          remaining: round2(earned - received),
          runningBalance: running,
          notes:
            e.description ||
            (opening ? tr('سابقہ / پرانی مزدوری بقایا', 'Opening / Previous Wages Due') : bundle ? tr('بنڈل چانٹی', 'Bundle Sorting') : ''),
          isPaymentOnly: false,
          isOpening: opening,
          isBundle: bundle,
          bundleQty: e.bundleQty || 0,
          bundleRate: e.bundleRate || 0,
        });
      } else if (!linkedPaymentIds.has(e.id)) {
        const received = round2(e.amount);
        running = round2(running - received);
        chronological.push({
          rowKey: e.id,
          entry: e,
          date: e.date,
          contractor: activeWorker.name,
          location: opening ? '' : e.location || '',
          startTime: '',
          endTime: '',
          workedMinutes: 0,
          crossesMidnight: false,
          earned: 0,
          received,
          remaining: round2(-received),
          runningBalance: running,
          notes: e.description || (opening ? tr('سابقہ / پرانا ایڈوانس', 'Opening / Previous Advance') : tr('ادائیگی / وصول', 'Paid / Received')),
          isPaymentOnly: true,
          isOpening: opening,
          isBundle: false,
          bundleQty: 0,
          bundleRate: 0,
        });
      }
    }

    const q = detailQuery.trim().toLowerCase();
    return chronological.filter((r) => {
      if (filterDate && r.date !== filterDate) return false;
      if (q) {
        const hay = `${r.location} ${r.notes} ${r.earned} ${r.received}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeWorker, labourEntries, detailQuery, filterDate]);

  // Live wage preview inside sheet
  const safeDailyWage = Math.max(0, Number(dailyWageInput) || 0);
  const safeScheduledHours = Math.max(0.5, Number(scheduledHoursInput) || 8);
  const hourlyRate = round2(safeDailyWage / safeScheduledHours);

  const bundleQtyVal = Math.max(0, evaluateCalcExpression(bundleQtyInput));
  const bundleRateVal = Math.max(0, evaluateCalcExpression(bundleRateInput));
  const bundleTotalVal = round2(bundleQtyVal * bundleRateVal);

  const liveCalc = useMemo(() => {
    const rec = Math.max(
      0,
      sheetMode === 'opening'
        ? evaluateCalcExpression(receivedInput)
        : Number(receivedInput) || 0
    );
    if (sheetMode === 'bundle') {
      return {
        crossesMidnight: false,
        totalMinutes: 0,
        scheduledMinutes: 0,
        regularMinutes: 0,
        overtimeMinutes: 0,
        dailyWageSnapshot: safeDailyWage,
        hourlyRateSnapshot: hourlyRate,
        overtimeRateSnapshot: hourlyRate,
        regularWage: bundleTotalVal,
        overtimeWage: 0,
        amount: bundleTotalVal,
        received: 0,
        remaining: bundleTotalVal,
      };
    }
    if (sheetMode === 'payment' || sheetMode === 'opening') {
      const isOpeningEarned = sheetMode === 'opening' && openingType === 'earned';
      return {
        crossesMidnight: false,
        totalMinutes: 0,
        scheduledMinutes: Math.round(safeScheduledHours * 60),
        regularMinutes: 0,
        overtimeMinutes: 0,
        dailyWageSnapshot: safeDailyWage,
        hourlyRateSnapshot: hourlyRate,
        overtimeRateSnapshot: hourlyRate,
        regularWage: isOpeningEarned ? rec : 0,
        overtimeWage: 0,
        amount: isOpeningEarned ? rec : 0,
        received: isOpeningEarned ? 0 : rec,
        remaining: isOpeningEarned ? rec : round2(-rec),
      };
    }
    const calc = calculateLabourWage({
      dailyWage: safeDailyWage,
      scheduledHours: safeScheduledHours,
      actualStart: startTime || '08:00',
      actualEnd: endTime || '16:00',
      overtimeRatePerHour: 0,
      status,
    });
    return {
      ...calc,
      received: rec,
      remaining: round2(calc.amount - rec),
    };
  }, [sheetMode, openingType, bundleTotalVal, safeDailyWage, safeScheduledHours, hourlyRate, startTime, endTime, status, receivedInput]);

  // Previous worker balance excluding the row currently being edited (for live carry-forward total)
  const previousBalanceForSheet = useMemo(() => {
    if (!activeWorker) return 0;
    let deltaExcludingEditing = activeWorker.balance;
    if (editingEntryId) {
      const existing = activeRows.find((r) => r.entry.id === editingEntryId);
      if (existing) {
        deltaExcludingEditing = round2(activeWorker.balance - existing.remaining);
      }
    }
    return deltaExcludingEditing;
  }, [activeWorker, activeRows, editingEntryId]);

  const projectedTotalBalance = round2(previousBalanceForSheet + liveCalc.remaining);

  // Ensure worker record exists for a customer
  const ensureWorkerForCustomer = async (
    customerId: string,
    wage = settings.defaultDailyWage || 1200
  ): Promise<LabourWorker> => {
    const existing = labourWorkers.find((w) => w.customerId === customerId);
    if (existing) return existing;
    return saveLabourWorker({
      customerId,
      workType: 'مزدور / ٹھیکیدار',
      dailyWage: wage > 0 ? wage : 1200,
      scheduledHours: settings.defaultWorkHours || 8,
      scheduledStart: settings.defaultStartTime || '08:00',
      scheduledEnd: settings.defaultEndTime || '16:00',
      overtimeRatePerHour: 0,
      active: true,
    });
  };

  const handleCreateNewWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) {
      notify(tr('مزدور یا ٹھیکیدار کا نام لکھیں۔', 'Enter worker or contractor name.'), 'error');
      return;
    }
    const wage = Math.max(0, Number(newWage) || settings.defaultDailyWage || 1200);
    let cust = customers.find((c) => c.name.trim().toLowerCase() === cleanName.toLowerCase());
    if (!cust) {
      cust = await saveCustomer({
        name: cleanName,
        address: newAddress.trim(),
        phone: newPhone.trim(),
        role: newRole,
        folderKey: 'labour',
      });
    } else if (cust.role !== newRole) {
      cust = await saveCustomer({
        id: cust.id,
        name: cust.name,
        address: newAddress.trim() || cust.address,
        phone: newPhone.trim() || cust.phone,
        notes: cust.notes,
        role: newRole,
        folderKey: 'labour',
      });
    }
    const worker = await ensureWorkerForCustomer(cust.id, wage);
    const openAmt = Math.max(0, Number(newOpeningAmount) || 0);
    if (openAmt > 0 && newOpeningType !== 'none') {
      if (newOpeningType === 'earned') {
        await saveLabourEntry({
          workerId: worker.id,
          customerId: worker.customerId,
          date: todayISO(),
          kind: 'attendance',
          entrySubtype: 'opening',
          status: 'present',
          totalMinutes: 0,
          scheduledMinutes: 0,
          amount: openAmt,
          contractorName: cust.name,
          location: OPENING_LOCATION_TAG,
          description: 'سابقہ / پرانی مزدوری بقایا',
        });
      } else {
        await saveLabourEntry({
          workerId: worker.id,
          customerId: worker.customerId,
          date: todayISO(),
          kind: 'payment',
          entrySubtype: 'opening',
          amount: openAmt,
          contractorName: cust.name,
          location: OPENING_LOCATION_TAG,
          description: 'سابقہ / پرانا ایڈوانس (زیادہ لیے ہوئے)',
        });
      }
    }
    setShowNewWorker(false);
    setNewName('');
    setNewAddress('');
    setNewPhone('');
    setNewRole('worker');
    setNewOpeningType('none');
    setNewOpeningAmount('');
    setSelectedWorkerId(worker.id);
  };

  const openEntrySheet = (
    mode: 'attendance' | 'bundle' | 'payment' | 'opening',
    row?: DisplayRow
  ) => {
    if (!activeWorker) return;
    setSheetMode(mode);
    if (row) {
      setEditingEntryId(row.entry.id);
      setEditingLinkedPaymentId(row.linkedPayment?.id || null);
      setDate(row.date);
      setLocation(row.location);
      setNotes(row.notes);
      if (mode === 'opening') {
        setOpeningType(row.isPaymentOnly ? 'advance' : 'earned');
        setReceivedInput(String(row.isPaymentOnly ? row.received : row.earned));
      } else if (mode === 'bundle') {
        setBundleQtyInput(row.bundleQty ? String(row.bundleQty) : '');
        setBundleRateInput(row.bundleRate ? String(row.bundleRate) : '4.5');
        setBundleActiveField('qty');
      } else if (mode === 'attendance') {
        setStatus(row.entry.status || 'present');
        setStartTime(row.entry.actualStart || '08:00');
        setEndTime(row.entry.actualEnd || '16:00');
        setDailyWageInput(String(row.entry.dailyWageSnapshot || activeWorker.worker.dailyWage || 1200));
        setScheduledHoursInput(String((row.entry.scheduledMinutes || 480) / 60));
        setReceivedInput(row.received > 0 ? String(row.received) : '');
      } else {
        setReceivedInput(String(row.received));
      }
    } else {
      setEditingEntryId(null);
      setEditingLinkedPaymentId(null);
      setDate(todayISO());
      setOpeningType('earned');
      setStatus('present');
      setStartTime(activeWorker.worker.scheduledStart || settings.defaultStartTime || '08:00');
      setEndTime(activeWorker.worker.scheduledEnd || settings.defaultEndTime || '16:00');
      setDailyWageInput(String(activeWorker.worker.dailyWage || settings.defaultDailyWage || 1200));
      setScheduledHoursInput(String(activeWorker.worker.scheduledHours || settings.defaultWorkHours || 8));
      setReceivedInput('');
      setBundleQtyInput('');
      setBundleActiveField('qty');
      setLocation('');
      setNotes('');
    }
  };

  const closeSheet = () => {
    setSheetMode(null);
    setEditingEntryId(null);
    setEditingLinkedPaymentId(null);
  };

  const applyQuickPreset = (preset: 'full' | 'half' | 'double' | 'absent') => {
    if (preset === 'absent') {
      setStatus('absent');
      return;
    }
    setStatus(preset === 'half' ? 'partial' : 'present');
    const hrs = preset === 'full' ? safeScheduledHours : preset === 'half' ? safeScheduledHours / 2 : safeScheduledHours * 1.5;
    setEndTime(addHoursToTime(startTime || '08:00', hrs));
  };

  const pressCalcKey = (key: string) => {
    const targetSetter =
      sheetMode === 'bundle'
        ? bundleActiveField === 'rate'
          ? setBundleRateInput
          : setBundleQtyInput
        : setReceivedInput;
    const currentValue =
      sheetMode === 'bundle'
        ? bundleActiveField === 'rate'
          ? bundleRateInput
          : bundleQtyInput
        : receivedInput;

    if (key === 'C') {
      targetSetter('');
      return;
    }
    if (key === 'BACK') {
      targetSetter((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '=') {
      const val = evaluateCalcExpression(currentValue);
      targetSetter(val > 0 ? String(val) : '');
      return;
    }
    if ('+-×÷'.includes(key)) {
      targetSetter((prev) => {
        if (!prev) return '';
        if ('+-×÷'.includes(prev[prev.length - 1])) {
          return prev.slice(0, -1) + key;
        }
        return prev + key;
      });
      return;
    }
    if (key === '.') {
      targetSetter((prev) => {
        const lastPart = prev.split(/[+\-×÷]/).pop() || '';
        if (lastPart.includes('.')) return prev;
        return prev ? prev + '.' : '0.';
      });
      return;
    }
    targetSetter((prev) => {
      if (prev === '0' && (key === '0' || key === '00')) return '0';
      if (prev === '' && key === '00') return '0';
      if (prev === '0' && key !== '0' && key !== '00') return key;
      if (prev.length >= 22) return prev;
      return prev + key;
    });
  };

  const handleSaveSheet = async () => {
    if (!activeWorker) return;

    if (sheetMode === 'bundle') {
      if (bundleQtyVal <= 0 || bundleRateVal <= 0) {
        notify(tr('بنڈل کی تعداد اور فی بنڈل ریٹ درست درج کریں۔', 'Enter valid bundle quantity and rate per bundle.'), 'error');
        return;
      }
      try {
        localStorage.setItem(LAST_BUNDLE_RATE_KEY, String(bundleRateVal));
      } catch {
        // ignore storage errors
      }
      await saveLabourEntry({
        id: editingEntryId || undefined,
        workerId: activeWorker.worker.id,
        customerId: activeWorker.worker.customerId,
        date: date || todayISO(),
        kind: 'attendance',
        entrySubtype: 'bundle',
        bundleQty: bundleQtyVal,
        bundleRate: bundleRateVal,
        status: 'present',
        totalMinutes: 0,
        scheduledMinutes: 0,
        regularWage: bundleTotalVal,
        overtimeWage: 0,
        amount: bundleTotalVal,
        contractorName: activeWorker.name,
        location: BUNDLE_LOCATION_TAG,
        description: notes.trim() || 'بنڈل چانٹی',
      });
      closeSheet();
      return;
    }

    const recAmt = Math.max(
      0,
      sheetMode === 'opening'
        ? evaluateCalcExpression(receivedInput)
        : Number(receivedInput) || 0
    );

    if (sheetMode === 'opening') {
      if (recAmt <= 0) {
        notify(tr('پہلے سابقہ بقایا یا ایڈوانس کی درست رقم لکھیں۔', 'Enter a valid previous balance or advance amount.'), 'error');
        return;
      }
      if (openingType === 'earned') {
        await saveLabourEntry({
          id: editingEntryId || undefined,
          workerId: activeWorker.worker.id,
          customerId: activeWorker.worker.customerId,
          date: date || todayISO(),
          kind: 'attendance',
          entrySubtype: 'opening',
          status: 'present',
          totalMinutes: 0,
          scheduledMinutes: 0,
          amount: recAmt,
          contractorName: activeWorker.name,
          location: OPENING_LOCATION_TAG,
          description: notes.trim()
            ? notes.trim().startsWith('سابقہ')
              ? notes.trim()
              : `سابقہ / ${notes.trim()}`
            : 'سابقہ / پرانی مزدوری بقایا',
        });
      } else {
        await saveLabourEntry({
          id: editingEntryId || undefined,
          workerId: activeWorker.worker.id,
          customerId: activeWorker.worker.customerId,
          date: date || todayISO(),
          kind: 'payment',
          entrySubtype: 'opening',
          amount: recAmt,
          contractorName: activeWorker.name,
          location: OPENING_LOCATION_TAG,
          description: notes.trim()
            ? notes.trim().startsWith('سابقہ')
              ? notes.trim()
              : `سابقہ / ${notes.trim()}`
            : 'سابقہ / پرانا ایڈوانس (زیادہ لیے ہوئے)',
        });
      }
      closeSheet();
      return;
    }

    if (sheetMode === 'payment') {
      if (recAmt <= 0) {
        notify(tr('پہلے درست رقم درج کریں۔', 'Please enter a valid amount first.'), 'error');
        return;
      }
      await saveLabourEntry({
        id: editingEntryId || undefined,
        workerId: activeWorker.worker.id,
        customerId: activeWorker.worker.customerId,
        date: date || todayISO(),
        kind: 'payment',
        amount: recAmt,
        contractorName: activeWorker.name,
        location: location.trim(),
        description: notes.trim() || tr('ادائیگی / وصول', 'Paid / Received'),
      });
      closeSheet();
      return;
    }

    if (safeDailyWage <= 0 && status !== 'absent') {
      notify(tr('درست دیہاڑی رقم درج کریں۔', 'Enter a valid daily wage amount.'), 'error');
      return;
    }

    let linkedPaymentId: string | undefined = editingLinkedPaymentId || undefined;
    if (recAmt > 0) {
      const pay = await saveLabourEntry({
        id: editingLinkedPaymentId || undefined,
        workerId: activeWorker.worker.id,
        customerId: activeWorker.worker.customerId,
        date: date || todayISO(),
        kind: 'payment',
        amount: recAmt,
        contractorName: activeWorker.name,
        location: location.trim(),
        description: notes.trim() ? `${notes.trim()} (ادائیگی / وصول)` : 'آج کی ادائیگی / وصول',
      });
      linkedPaymentId = pay.id;
    } else if (editingLinkedPaymentId) {
      await deleteLabourEntry(editingLinkedPaymentId);
      linkedPaymentId = undefined;
    }

    await saveLabourEntry({
      id: editingEntryId || undefined,
      workerId: activeWorker.worker.id,
      customerId: activeWorker.worker.customerId,
      date: date || todayISO(),
      kind: 'attendance',
      status,
      actualStart: startTime || '08:00',
      actualEnd: endTime || '16:00',
      crossesMidnight: liveCalc.crossesMidnight,
      totalMinutes: liveCalc.totalMinutes,
      scheduledMinutes: liveCalc.scheduledMinutes,
      regularMinutes: liveCalc.regularMinutes,
      overtimeMinutes: liveCalc.overtimeMinutes,
      dailyWageSnapshot: liveCalc.dailyWageSnapshot,
      hourlyRateSnapshot: liveCalc.hourlyRateSnapshot,
      overtimeRateSnapshot: liveCalc.overtimeRateSnapshot,
      regularWage: liveCalc.regularWage,
      overtimeWage: liveCalc.overtimeWage,
      amount: liveCalc.amount,
      contractorName: activeWorker.name,
      location: location.trim(),
      linkedPaymentId,
      description: notes.trim(),
    });

    if (safeDailyWage !== activeWorker.worker.dailyWage && safeDailyWage > 0) {
      await saveLabourWorker({
        ...activeWorker.worker,
        dailyWage: safeDailyWage,
        scheduledHours: safeScheduledHours,
      });
    }
    if (safeDailyWage !== settings.defaultDailyWage && safeDailyWage > 0) {
      await updateSettings({defaultDailyWage: safeDailyWage});
    }

    closeSheet();
  };

  const handleConfirmDeleteRow = async () => {
    if (!deleteRowTarget) return;
    await deleteLabourEntry(deleteRowTarget.entry.id);
    if (deleteRowTarget.linkedPayment) {
      await deleteLabourEntry(deleteRowTarget.linkedPayment.id);
    }
    if (editingEntryId === deleteRowTarget.entry.id) closeSheet();
    setDeleteRowTarget(null);
  };

  const handleConfirmDeleteWorker = async () => {
    if (!deleteWorkerTarget) return;
    const wId = deleteWorkerTarget.worker.id;
    const toRemove = labourEntries.filter((e) => e.workerId === wId);
    for (const e of toRemove) {
      await deleteLabourEntry(e.id);
    }
    await deleteLabourWorker(wId);
    if (selectedWorkerId === wId) {
      setSelectedWorkerId('');
      setDetailQuery('');
      setFilterDate('');
    }
    setDeleteWorkerTarget(null);
  };

  const getWorkerShareText = (item: NonNullable<typeof activeWorker>) => {
    const abs = formatNumber(Math.abs(item.balance), 0);
    const phrases = getRolePhrases(item.role, isEn);
    const lines = isEn
      ? [
          `Hello ${item.name}!`,
          `${settings.shopName} — Daily Labour Account (${phrases.roleLabel})`,
        ]
      : [
          `السلام علیکم ${item.name}!`,
          `${settings.shopName} — آپ کی دیہاڑی کا حساب (${phrases.roleLabel})`,
        ];
    if (item.openingEarned > 0 || item.openingAdvance > 0 || item.bundleQtyTotal > 0) {
      if (item.openingEarned > 0) {
        lines.push(
          tr(`سابقہ / پرانی مزدوری: ${formatNumber(item.openingEarned, 0)} روپے`, `Previous Wages: Rs ${formatNumber(item.openingEarned, 0)}`)
        );
      }
      if (item.days > 0 || item.regularEarned > 0) {
        lines.push(
          tr(`دیہاڑی مزدوری (${item.days} دن): ${formatNumber(item.regularEarned, 0)} روپے`, `Daily Wages (${item.days} days): Rs ${formatNumber(item.regularEarned, 0)}`)
        );
      }
      if (item.bundleQtyTotal > 0) {
        lines.push(
          tr(
            `بنڈل چانٹی (${formatNumber(item.bundleQtyTotal, 2)} بنڈل): ${formatNumber(item.bundleEarned, 0)} روپے`,
            `Bundle Sorting (${formatNumber(item.bundleQtyTotal, 2)} bundles): Rs ${formatNumber(item.bundleEarned, 0)}`
          )
        );
      }
      lines.push(tr(`کل مزدوری: ${formatNumber(item.earned, 0)} روپے`, `Total Wages: Rs ${formatNumber(item.earned, 0)}`));
      if (item.openingAdvance > 0) {
        lines.push(
          tr(`سابقہ ایڈوانس: ${formatNumber(item.openingAdvance, 0)} روپے`, `Previous Advance: Rs ${formatNumber(item.openingAdvance, 0)}`)
        );
      }
      lines.push(
        tr(`وصول / دی گئی رقم: ${formatNumber(item.received, 0)} روپے`, `Paid / Received: Rs ${formatNumber(item.received, 0)}`)
      );
    } else {
      lines.push(tr(`کل دن: ${item.days}`, `Total Days: ${item.days}`));
      lines.push(
        tr(`آپ کی کل مزدوری: ${formatNumber(item.earned, 0)} روپے`, `Total Wages: Rs ${formatNumber(item.earned, 0)}`)
      );
      lines.push(
        tr(`وصول / دی گئی رقم: ${formatNumber(item.received, 0)} روپے`, `Paid / Received: Rs ${formatNumber(item.received, 0)}`)
      );
    }
    if (item.balance > 0) {
      lines.push(tr(`${phrases.posShare}: ${abs} روپے`, `${phrases.posShare}: Rs ${abs}`));
    } else if (item.balance < 0) {
      lines.push(tr(`${phrases.negShare}: ${abs} روپے`, `${phrases.negShare}: Rs ${abs}`));
    } else {
      lines.push(tr('حساب مکمل برابر ہے (0 روپے)', 'Account is settled (Rs 0)'));
    }
    lines.push(tr('شکریہ!', 'Thank you!'));
    return lines.join('\n');
  };

  const handleSmsWorker = (item: NonNullable<typeof activeWorker>) => {
    const cleanPhone = item.phone.replace(/[^\d+]/g, '');
    const body = encodeURIComponent(getWorkerShareText(item));
    const a = document.createElement('a');
    a.href = cleanPhone ? `sms:${cleanPhone}?body=${body}` : `sms:?body=${body}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const openWorkerPdf = (item: NonNullable<typeof activeWorker>) => {
    const abs = formatNumber(Math.abs(item.balance), 0);
    const phrases = getRolePhrases(item.role, isEn);
    const sublabel =
      item.balance > 0
        ? phrases.posPdf
        : item.balance < 0
        ? phrases.negPdf
        : tr('حساب برابر', 'Settled');
    const label =
      item.balance > 0
        ? phrases.posCardTitle
        : item.balance < 0
        ? phrases.negCardTitle
        : tr('حساب مکمل برابر', 'Account Settled');

    const wageRowsData = activeRows.filter(
      (r) =>
        r.earned > 0 ||
        (!r.isPaymentOnly && !r.isOpening && r.entry.status === 'absent')
    );
    const paymentRowsData = activeRows.filter((r) => r.received > 0);

    const describeWageRow = (r: (typeof activeRows)[number]): string => {
      if (r.isOpening) {
        return r.notes || tr('سابقہ مزدوری', 'Opening Wages');
      }
      if (r.isBundle) {
        const line1 = isEn
          ? `Bundles: ${formatNumber(r.bundleQty, 2)} × ${formatNumber(r.bundleRate, 2)}`
          : `بنڈل: ${formatNumber(r.bundleQty, 2)} × ${formatNumber(r.bundleRate, 2)}`;
        const extra = r.notes && r.notes !== 'بنڈل چانٹی' && r.notes !== 'Bundle Sorting' ? r.notes : '';
        return extra ? `${line1}\n${extra}` : line1;
      }
      if (r.entry.status === 'absent') {
        return tr('غیر حاضر', 'Absent');
      }
      const startLbl = formatClockTime24To12(r.startTime);
      const endLbl = formatClockTime24To12(r.endTime);
      const durLbl = formatMinutesAsUrdu(r.workedMinutes);
      const timingLine = `${startLbl}-${endLbl} (${durLbl})`;
      const extra = [r.location, r.notes].filter(Boolean).join(' · ');
      return extra ? `${timingLine}\n${extra}` : timingLine;
    };

    const editedWageIndices: number[] = [];
    const wageTableRows = wageRowsData.map((r, idx) => {
      const edited = isEntryEdited(r.entry);
      if (edited) editedWageIndices.push(idx);
      const baseDesc = describeWageRow(r);
      const editedTag = edited ? `\n${tr('(ترمیم شدہ)', '(Edited)')}` : '';
      return [
        formatDisplayDate(r.date, settings.dateFormat),
        `${baseDesc}${editedTag}`,
        r.earned > 0 ? formatNumber(r.earned, 0) : '-',
      ];
    });

    const editedPayIndices: number[] = [];
    const payTableRows = paymentRowsData.map((r, idx) => {
      const edited = isEntryEdited(r.linkedPayment || r.entry);
      if (edited) editedPayIndices.push(idx);
      const baseDesc = r.isOpening
        ? r.notes || tr('سابقہ ایڈوانس', 'Opening Advance')
        : r.notes || tr('ادائیگی / وصول', 'Paid / Received');
      const editedTag = edited ? `\n${tr('(ترمیم شدہ)', '(Edited)')}` : '';
      return [
        formatDisplayDate(r.date, settings.dateFormat),
        `${baseDesc}${editedTag}`,
        formatNumber(r.received, 0),
      ];
    });

    setReceipt({
      title: tr('دیہاڑی و بنڈل کھاتہ اسٹیٹمنٹ', 'Daily Labour & Bundle Statement'),
      badgeText: phrases.roleLabel,
      dateLabel: `${formatDisplayDate(todayISO(), settings.dateFormat)} (${tr('بروز ', '')}${getUrduWeekday(todayISO())})`,
      partyLabel: phrases.roleLabel,
      partyName: item.name,
      partyPhone: item.phone,
      lastColTone: 'labour',
      dualTables: [
        {
          title: tr('مزدوری / حاضری / بنڈل', 'Wages / Work / Bundles'),
          headerBg: '#0B192C',
          headerTextColor: '#E5CF97',
          borderColor: '#1B3B6F',
          totalBg: '#E8EFF8',
          totalTextColor: '#0B192C',
          summaryBg: '#F4F7FC',
          summaryBorderColor: '#B8CBE3',
          headers: isEn ? ['Date', 'Work / Time', 'Wages'] : ['تاریخ', 'تفصیل / وقت', 'مزدوری'],
          rows: wageTableRows,
          editedRowIndices: editedWageIndices,
          emptyText: tr('کوئی مزدوری درج نہیں', 'No wage entries'),
          totalRow: [
            tr('کل ٹوٹل', 'Total'),
            item.bundleQtyTotal > 0
              ? `${item.days} ${tr('دن', 'd')} · ${formatNumber(item.bundleQtyTotal, 0)} ${tr('بنڈل', 'bdl')}`
              : `${item.days} ${tr('دن', 'days')}`,
            formatNumber(item.earned, 0),
          ],
          summaryLines: [
            {
              label: item.openingEarned > 0 ? tr('کل مزدوری (مع سابقہ)', 'Total Wages (incl. op.)') : tr('کل مزدوری', 'Total Wages'),
              value: formatMoney(item.earned),
              bold: true,
            },
          ],
        },
        {
          title: tr('ادائیگی / وصولی / ایڈوانس', 'Paid / Received / Advance'),
          headerBg: '#8B6D2E',
          headerTextColor: '#FFFFFF',
          borderColor: '#C9A962',
          totalBg: '#FBF3E0',
          totalTextColor: '#6E5218',
          summaryBg: '#FDF9F0',
          summaryBorderColor: '#DFC27D',
          headers: isEn ? ['Date', 'Note / Type', 'Paid'] : ['تاریخ', 'تفصیل / نوٹ', 'رقم'],
          rows: payTableRows,
          editedRowIndices: editedPayIndices,
          emptyText: tr('کوئی ادائیگی درج نہیں', 'No payments yet'),
          totalRow: [
            tr('کل ٹوٹل', 'Total'),
            `${paymentRowsData.length} ${tr('وصولیاں', 'items')}`,
            formatNumber(item.received, 0),
          ],
          summaryLines: [
            {
              label: item.openingAdvance > 0 ? tr('کل وصولی (مع ایڈوانس)', 'Total Paid (incl. adv.)') : tr('کل ادائیگی / وصولی', 'Total Paid / Rec.'),
              value: formatMoney(item.received),
              bold: true,
            },
          ],
        },
      ],
      metricBoxes: [
        {
          label: item.bundleQtyTotal > 0 ? tr('کل دن / بنڈل', 'Total Days / Bundles') : tr('کل دن', 'Total Days'),
          value:
            item.bundleQtyTotal > 0
              ? `${item.days} ${tr('دن', 'd')} · ${formatNumber(item.bundleQtyTotal, 0)} ${tr('بنڈل', 'bdl')}`
              : `${item.days} ${tr('دن', 'days')}`,
          tone: 'default',
        },
        {
          label: tr('مجموعی مزدوری', 'Total Wages'),
          value: formatNumber(item.earned, 0),
          tone: 'sapphire',
        },
        {
          label: tr('مجموعی ادائیگی / وصولی', 'Total Paid / Rec.'),
          value: formatNumber(item.received, 0),
          tone: 'gold',
        },
      ],
      footerTotalLabel: `${label} — ${sublabel.replace(/[()]/g, '').trim()}`,
      footerTotalValue: tr(`${abs} روپے`, `Rs ${abs}`),
      whatsappText: getWorkerShareText(item),
      fileNameBase: item.name,
    });
  };

  const openAllWorkersPdf = () => {
    const net = round2(totals.totalDene - totals.totalAdvance);
    const tone: 'red' | 'green' | 'default' = net > 0 ? 'red' : net < 0 ? 'green' : 'default';
    setReceipt({
      title: tr('تمام مزدوروں اور ٹھیکے داروں کی رپورٹ', 'All Workers & Contractors Report'),
      dateLabel: `${formatDisplayDate(todayISO(), settings.dateFormat)} (${tr('بروز ', '')}${getUrduWeekday(todayISO())})`,
      lastColTone: 'labour',
      summaryRows: [
        {label: tr('کل افراد', 'Total People'), value: `${workerItems.length}`},
        {label: tr('کل مزدوری', 'Total Wages'), value: formatMoney(totals.totalEarned), tone: 'red'},
        {label: tr('کل ادائیگی / وصول', 'Total Paid / Received'), value: formatMoney(totals.totalReceived), tone: 'green'},
        {
          label: tr('صافی باقی', 'Net Balance'),
          value: tr(`${formatNumber(Math.abs(net), 0)} روپے`, `Rs ${formatNumber(Math.abs(net), 0)}`),
          sublabel: net > 0 ? tr('دینے ہیں', 'Payable') : net < 0 ? tr('لینے ہیں', 'Receivable') : tr('برابر', 'Settled'),
          highlight: true,
          tone,
        },
      ],
      tableHeaders: isEn
        ? ['Name (Role)', 'Days / Bundles', 'Wages', 'Paid / Rec', 'Balance']
        : ['نام (قسم)', 'دن / بنڈل', 'مزدوری', 'ادائیگی / وصول', 'بقایا'],
      tableRows: workerItems.map((i) => {
        const p = getRolePhrases(i.role, isEn);
        return [
          `${i.name} (${p.roleLabel})`,
          i.bundleQtyTotal > 0
            ? `${i.days} ${tr('دن', 'd')} / ${formatNumber(i.bundleQtyTotal, 0)} ${tr('بنڈل', 'bdl')}`
            : `${i.days} ${tr('دن', 'days')}`,
          formatNumber(i.earned, 0),
          formatNumber(i.received, 0),
          i.balance > 0
            ? `${p.posPdfShort}: ${formatNumber(i.balance, 0)}`
            : i.balance < 0
            ? `${p.negPdfShort}: ${formatNumber(Math.abs(i.balance), 0)}`
            : tr('برابر', 'Settled'),
        ];
      }),
      footerTotalLabel: net >= 0 ? tr('کل دینا باقی', 'Total Payable') : tr('کل لینا باقی', 'Total Receivable'),
      footerTotalValue: tr(`${formatNumber(Math.abs(net), 0)} روپے`, `Rs ${formatNumber(Math.abs(net), 0)}`),
      fileNameBase: `${isEn ? 'labour-report' : 'دیہاڑی-رپورٹ'}-${todayISO()}`,
    });
  };

  // JSON Backup / Restore (compatible with standalone HTML Labour Calculator backups)
  const handleExportJson = () => {
    if (labourEntries.length === 0) {
      notify(tr('بیک اپ کے لیے کوئی ریکارڈ موجود نہیں۔', 'No records available to back up.'), 'info');
      return;
    }
    const payload = labourEntries.map((e) => {
      const cust = getCustomerById(e.customerId);
      return {
        id: e.id,
        date: e.date,
        contractor: e.contractorName || cust?.name || 'مزدور',
        location: e.location || '',
        startTime: e.actualStart || '08:00',
        endTime: e.actualEnd || '16:00',
        workedHours: Math.floor((e.totalMinutes ?? 0) / 60),
        workedMinutes: (e.totalMinutes ?? 0) % 60,
        todayLabour: e.kind === 'attendance' ? e.amount : 0,
        received: e.kind === 'payment' ? e.amount : 0,
        dailyWage: e.dailyWageSnapshot || settings.defaultDailyWage || 1200,
        notes: e.description || '',
      };
    });
    downloadTextFile(
      `${isEn ? 'labour-backup' : 'دیہاڑی-بیک-اپ'}-${todayISO()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    notify(tr('دیہاڑی بیک اپ فائل محفوظ ہو گئی۔', 'Labour backup file saved.'));
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) {
          notify(tr('غلط بیک اپ فائل ہے۔', 'Invalid backup file.'), 'error');
          return;
        }
        setPendingImport(parsed as LegacyHtmlRecord[]);
      } catch {
        notify(tr('JSON فائل پڑھنے میں خرابی ہوئی۔', 'Could not read JSON file.'), 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    let count = 0;
    const cache = new Map<string, {workerId: string; customerId: string; name: string}>();
    const defaultHrs = settings.defaultWorkHours || 8;

    for (const item of pendingImport) {
      const cName = String(item.contractor || 'مزدور').trim();
      const key = cName.toLowerCase();
      const rowDate = String(item.date || todayISO()).slice(0, 10);
      const rowLoc = String(item.location || '').trim();
      const sTime = String(item.startTime || '08:00');
      const eTime = String(item.endTime || '16:00');
      const earned = Number(item.todayLabour) || 0;
      const rec = Number(item.received) || 0;
      const wage = Number(item.dailyWage) || settings.defaultDailyWage || 1200;
      const note = String(item.notes || '').trim();

      let info = cache.get(key);
      if (!info) {
        let cust = customers.find((c) => c.name.trim().toLowerCase() === key);
        if (!cust) {
          cust = await saveCustomer({name: cName, phone: '', folderKey: 'labour'});
        }
        const wrk = await ensureWorkerForCustomer(cust.id, wage);
        info = {workerId: wrk.id, customerId: cust.id, name: cust.name};
        cache.set(key, info);
      }

      const calc = calculateLabourWage({
        dailyWage: wage,
        scheduledHours: defaultHrs,
        actualStart: sTime,
        actualEnd: eTime,
        overtimeRatePerHour: 0,
        status: 'present',
      });

      let linkedPaymentId: string | undefined;
      if (rec > 0) {
        const pay = await saveLabourEntry({
          workerId: info.workerId,
          customerId: info.customerId,
          date: rowDate,
          kind: 'payment',
          amount: rec,
          contractorName: info.name,
          location: rowLoc,
          description: note || 'درآمد شدہ ادائیگی',
        });
        linkedPaymentId = pay.id;
      }

      if (earned > 0 || (item.workedHours || 0) > 0 || (item.workedMinutes || 0) > 0) {
        const totalMins =
          typeof item.workedHours === 'number' || typeof item.workedMinutes === 'number'
            ? (Number(item.workedHours) || 0) * 60 + (Number(item.workedMinutes) || 0)
            : calc.totalMinutes ?? 0;
        await saveLabourEntry({
          workerId: info.workerId,
          customerId: info.customerId,
          date: rowDate,
          kind: 'attendance',
          status: 'present',
          actualStart: sTime,
          actualEnd: eTime,
          crossesMidnight: calc.crossesMidnight,
          totalMinutes: totalMins,
          scheduledMinutes: calc.scheduledMinutes,
          regularMinutes: Math.min(totalMins, calc.scheduledMinutes || 480),
          overtimeMinutes: Math.max(0, totalMins - (calc.scheduledMinutes || 480)),
          dailyWageSnapshot: wage,
          hourlyRateSnapshot: round2(wage / defaultHrs),
          overtimeRateSnapshot: round2(wage / defaultHrs),
          regularWage: earned > 0 ? earned : calc.amount,
          overtimeWage: 0,
          amount: earned > 0 ? earned : calc.amount,
          contractorName: info.name,
          location: rowLoc,
          linkedPaymentId,
          description: note,
        });
      }
      count += 1;
    }

    setPendingImport(null);
    notify(tr(`${count} ریکارڈ کامیابی سے شامل ہو گئے۔`, `${count} records imported successfully.`));
  };

  // Shared Delete Worker Confirm Modal & Edit Customer Modal
  const deleteWorkerModal = (
    <>
      <CustomerFormModal
        open={!!editingCustomer}
        editing={editingCustomer}
        folderKey="labour"
        onClose={() => setEditingCustomer(null)}
      />
      <ConfirmModal
        open={!!deleteWorkerTarget}
        title={tr('کھاتہ حذف کریں', 'Delete Ledger')}
        message={
          deleteWorkerTarget
            ? tr(
                `کیا آپ واقعی "${deleteWorkerTarget.name}" کا دیہاڑی کھاتہ (${deleteWorkerTarget.entryCount} انٹریز) حذف کرنا چاہتے ہیں؟${
                  deleteWorkerTarget.balance > 0
                    ? ` توجہ: ${formatNumber(deleteWorkerTarget.balance, 0)} روپے بقایا موجود ہے۔`
                    : deleteWorkerTarget.balance < 0
                    ? ` توجہ: ${formatNumber(Math.abs(deleteWorkerTarget.balance), 0)} روپے ایڈوانس موجود ہے۔`
                    : ''
                } باقی فولڈرز محفوظ رہیں گے۔`,
                `Delete "${deleteWorkerTarget.name}" daily labour ledger (${deleteWorkerTarget.entryCount} entries)?${
                  deleteWorkerTarget.balance > 0
                    ? ` Note: Rs ${formatNumber(deleteWorkerTarget.balance, 0)} balance due.`
                    : deleteWorkerTarget.balance < 0
                    ? ` Note: Rs ${formatNumber(Math.abs(deleteWorkerTarget.balance), 0)} advance pending.`
                    : ''
                } Other folders stay safe.`
              )
            : ''
        }
        confirmLabel={tr('حذف کریں', 'Delete')}
        onCancel={() => setDeleteWorkerTarget(null)}
        onConfirm={handleConfirmDeleteWorker}
      />
    </>
  );

  // =========================================================================
  // VIEW 1: CLEAN WORKERS / CONTRACTORS LIST
  // =========================================================================
  if (!activeWorker) {
    return (
      <div className="space-y-3.5 animate-enter">
        {/* Summary Card */}
        <div className="rounded-3xl bg-white p-4 border border-[#0B192C]/10 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#0B192C] text-[#E5CF97] flex items-center justify-center">
                <HardHat className="w-4 h-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-[#0B192C]">
                {tr('دیہاڑی کھاتہ (مزدور اور ٹھیکیدار)', 'Daily Labour (Workers & Contractors)')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setHideTotals((v) => !v)}
              className="p-2 rounded-xl text-[#0B192C]/65 hover:bg-[#F2EFE9] cursor-pointer"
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
            <div className="rounded-2xl bg-red-50/85 border border-red-200/75 p-3 flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                <ArrowUp className="w-5 h-5" strokeWidth={2.5} />
              </span>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-red-700 tabular-nums truncate">
                  {hideTotals ? '••••' : tr(`${formatNumber(totals.totalDene, 0)} روپے`, `Rs ${formatNumber(totals.totalDene, 0)}`)}
                </div>
                <div className="text-[11px] font-semibold text-red-700/90">{tr('دینے ہیں', 'Payable')}</div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#EDF2F9]/85 border border-[#C2D1E5]/80 p-3 flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-full bg-[#1B3B6F] text-white flex items-center justify-center shrink-0">
                <ArrowDown className="w-5 h-5" strokeWidth={2.5} />
              </span>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#1B3B6F] tabular-nums truncate">
                  {hideTotals ? '••••' : tr(`${formatNumber(totals.totalAdvance, 0)} روپے`, `Rs ${formatNumber(totals.totalAdvance, 0)}`)}
                </div>
                <div className="text-[11px] font-semibold text-[#1B3B6F]">{tr('لینے ہیں', 'Receivable')}</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#0B192C]/8 text-[11px] font-semibold text-[#0B192C]/70">
            <span>
              {tr('کل دن: ', 'Total Days: ')}{totals.totalDays}
              {totals.totalBundles > 0 ? ` · ${tr('بنڈل: ', 'Bundles: ')}${formatNumber(totals.totalBundles, 0)}` : ''}
            </span>
            <span>{tr('مزدوری: ', 'Wages: ')}{hideTotals ? '••••' : formatMoney(totals.totalEarned)}</span>
            <span>{tr('ادائیگی: ', 'Paid: ')}{hideTotals ? '••••' : formatMoney(totals.totalReceived)}</span>
          </div>
        </div>

        {/* Search + Contacts + Add Worker */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className={`w-4 h-4 text-[#0B192C]/45 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                isEn ? 'left-3' : 'right-3'
              }`}
            />
            <input
              type="text"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder={tr('مزدور یا ٹھیکیدار تلاش کریں...', 'Search worker or contractor...')}
              className={`w-full h-[38px] rounded-xl bg-white border border-[#0B192C]/20 text-xs sm:text-sm focus:outline-none focus:border-[#1B3B6F] ${
                isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
              }`}
            />
          </div>
          <ContactPickerButton
            variant="compact"
            onPick={async (picked) => {
              const saved = await saveCustomersBulk([picked], 'labour');
              if (saved[0]) {
                const wrk = await ensureWorkerForCustomer(saved[0].id);
                setSelectedWorkerId(wrk.id);
              }
            }}
            onPickMultiple={async (list) => {
              const saved = await saveCustomersBulk(list, 'labour');
              for (const c of saved) {
                await ensureWorkerForCustomer(c.id);
              }
              if (saved.length === 1) {
                const wrk = await ensureWorkerForCustomer(saved[0].id);
                setSelectedWorkerId(wrk.id);
              }
            }}
          />
          <button
            type="button"
            onClick={() => {
              setNewWage(String(settings.defaultDailyWage || 1200));
              setShowNewWorker(true);
            }}
            className="h-[38px] px-3 rounded-xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{tr('نیا مزدور', 'New Worker')}</span>
          </button>
        </div>

        {/* Workers List */}
        {filteredWorkers.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#0B192C]/10 p-8 text-center shadow-xs space-y-3">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-[#F2EFE9] border-2 border-[#C9A962]/60 flex items-center justify-center">
              <HardHat className="w-10 h-10 text-[#1B3B6F]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#0B192C]">
                {listQuery.trim()
                  ? tr('کوئی مزدور نہیں ملا', 'No worker found')
                  : tr('پہلا مزدور یا ٹھیکیدار شامل کریں', 'Add First Worker or Contractor')}
              </h3>
              <p className="text-xs sm:text-sm text-[#0B192C]/65 mt-1">
                {tr(
                  'نام اور دیہاڑی لکھیں — حاضری، گھنٹے اور وصول کا سارا حساب خودکار ہوگا۔',
                  'Enter name and daily wage — attendance, hours, and payments calculate automatically.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewWorker(true)}
              className="h-[44px] px-6 rounded-2xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{tr('نیا مزدور شامل کریں', 'Add New Worker')}</span>
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[#0B192C]/10 shadow-xs overflow-hidden divide-y divide-[#0B192C]/8">
            {filteredWorkers.map((item) => {
              const abs = formatNumber(Math.abs(item.balance), 0);
              const phrases = getRolePhrases(item.role, isEn);
              const posColor = phrases.posIsGood ? 'text-[#1B3B6F]' : 'text-red-700';
              const posSubColor = phrases.posIsGood ? 'text-[#1B3B6F]' : 'text-red-600';
              const negColor = phrases.posIsGood ? 'text-red-700' : 'text-[#1B3B6F]';
              return (
                <div
                  key={item.worker.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-[#F2EFE9]/45 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedWorkerId(item.worker.id)}
                    className={`flex-1 min-w-0 flex items-center justify-between gap-3 cursor-pointer ${
                      isEn ? 'text-left' : 'text-right'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#0B192C] text-[#E5CF97] font-bold text-sm flex items-center justify-center shrink-0">
                        {item.name.trim().slice(0, 1) || (isEn ? 'W' : 'م')}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-bold text-[#0B192C] flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{item.name}</span>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-bold leading-none ${getCustomerRoleBadgeClass(item.role)}`}
                          >
                            {getCustomerRoleLabel(item.role)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#0B192C]/55 truncate">
                          {tr('دیہاڑی: ', 'Wage: ')}{formatNumber(item.worker.dailyWage, 0)} · {item.days} {tr('دن', 'days')}
                          {item.bundleQtyTotal > 0 ? ` · ${formatNumber(item.bundleQtyTotal, 0)} ${tr('بنڈل', 'bdl')}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className={`shrink-0 tabular-nums ${isEn ? 'text-right' : 'text-left'}`}>
                      {item.balance > 0 ? (
                        <>
                          <div className={`text-sm font-bold ${posColor}`}>{tr(`${abs} روپے`, `Rs ${abs}`)}</div>
                          <div className={`text-[10px] font-semibold ${posSubColor}`}>{phrases.posShort}</div>
                        </>
                      ) : item.balance < 0 ? (
                        <>
                          <div className={`text-sm font-bold ${negColor}`}>{tr(`${abs} روپے`, `Rs ${abs}`)}</div>
                          <div className={`text-[10px] font-semibold ${negColor}`}>{phrases.negShort}</div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-bold text-[#0B192C]/70">{tr('0 روپے', 'Rs 0')}</div>
                          <div className="text-[10px] font-semibold text-[#1B3B6F]">{tr('حساب برابر', 'Settled')}</div>
                        </>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.customer && (
                      <button
                        type="button"
                        onClick={() => setEditingCustomer(item.customer!)}
                        className="w-8 h-8 rounded-xl bg-[#F2EFE9] text-[#0B192C] hover:bg-[#E5CF97]/60 flex items-center justify-center cursor-pointer"
                        aria-label={tr(`${item.name} ترمیم`, `Edit ${item.name}`)}
                        title={tr('نام / قسم ترمیم', 'Edit name / role')}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteWorkerTarget({
                          worker: item.worker,
                          name: item.name,
                          balance: item.balance,
                          entryCount: item.entryCount,
                        })
                      }
                      className="w-8 h-8 rounded-xl bg-red-50/80 text-red-600 hover:bg-red-100 flex items-center justify-center cursor-pointer"
                      aria-label={tr(`${item.name} کا کھاتہ حذف کریں`, `Delete ${item.name} ledger`)}
                      title={tr('کھاتہ حذف کریں', 'Delete ledger')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Clean Single-Line Report / Backup / Restore Strip */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            onClick={openAllWorkersPdf}
            className="h-[40px] rounded-xl bg-[#0B192C] text-[#E5CF97] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{tr('PDF رپورٹ', 'PDF Report')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="h-[40px] rounded-xl bg-[#1B3B6F] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{tr('بیک اپ', 'Backup')}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-[40px] rounded-xl bg-white border border-[#C9A962] text-[#0B192C] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{tr('ری اسٹور', 'Restore')}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {/* Simple Add New Worker Modal */}
        {showNewWorker &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              dir={dir}
              className="no-print fixed inset-0 z-[105] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4 animate-fade-in"
            >
              <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-[#0B192C]/10 overflow-hidden">
                <div className="w-10 h-1.5 bg-[#0B192C]/15 rounded-full mx-auto mt-2.5 sm:hidden" />
                <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B192C] text-white">
                  <h3 className="text-base font-bold">
                    {tr('نیا مزدور / ٹھیکیدار شامل کریں', 'Add New Worker / Contractor')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowNewWorker(false)}
                    className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
                    aria-label={tr('بند کریں', 'Close')}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleCreateNewWorker} className="p-5 space-y-3.5">
                  <ContactPickerButton
                    variant="full"
                    onPick={(c) => {
                      if (c.name) setNewName(c.name);
                      if (c.phone) setNewPhone(c.phone);
                    }}
                  />

                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">
                      {tr('نام', 'Name')} <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={tr('مثلاً: قدرت اللہ خان', 'e.g., Qudrat Ullah Khan')}
                      autoFocus
                      className="w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1.5">
                      {tr('یہ شخص کون ہے؟', 'Role')}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setNewRole('worker')}
                        className={`h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                          newRole === 'worker'
                            ? 'bg-[#0B192C] text-[#E5CF97] border-[#0B192C] shadow-xs'
                            : 'bg-[#F2EFE9]/40 text-[#0B192C]/75 border-[#0B192C]/15'
                        }`}
                      >
                        {tr('مزدور (ہم نے دینی ہے)', 'Worker (We Pay)')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewRole('contractor')}
                        className={`h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                          newRole === 'contractor'
                            ? 'bg-[#C9A962] text-[#0B192C] border-[#C9A962] shadow-xs'
                            : 'bg-[#F2EFE9]/40 text-[#0B192C]/75 border-[#0B192C]/15'
                        }`}
                      >
                        {tr('ٹھیکے دار (ہم نے لینی ہے)', 'Contractor (We Receive)')}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">
                      {tr('گاؤں / جگہ کا نام (اختیاری)', 'Village / Site (optional)')}
                    </label>
                    <input
                      type="text"
                      value={newAddress}
                      onChange={(e) => setNewAddress(e.target.value)}
                      placeholder={tr('مثلاً: چک نمبر 45، محلہ یا شہر', 'e.g., Chak 45, Street or City')}
                      className="w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B192C] mb-1">
                        {tr('موبائل نمبر (اختیاری)', 'Phone (optional)')}
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        placeholder="0300-1234567"
                        className={`w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm font-num ${
                          isEn ? 'text-left' : 'text-right'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B192C] mb-1">
                        {tr('روزانہ دیہاڑی (روپے)', 'Daily Wage (Rs)')}
                      </label>
                      <input
                        type="number"
                        value={newWage}
                        onChange={(e) => setNewWage(e.target.value)}
                        placeholder="1200"
                        className="w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm font-bold font-num"
                      />
                    </div>
                  </div>

                  {/* Optional Previous / Opening Balance */}
                  <div className="rounded-xl bg-[#F2EFE9]/55 border border-[#C9A962]/40 p-3 space-y-2">
                    <div className="text-[11px] font-bold text-[#0B192C]">
                      {tr('پرانا / سابقہ حساب (اختیاری)', 'Previous / Opening Balance (optional)')}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        {k: 'none', label: tr('کوئی نہیں', 'None')},
                        {k: 'earned', label: tr('پرانی مزدوری', 'Old Wages')},
                        {k: 'advance', label: tr('سابقہ ایڈوانس', 'Old Advance')},
                      ].map((opt) => (
                        <button
                          key={opt.k}
                          type="button"
                          onClick={() => setNewOpeningType(opt.k as 'none' | 'earned' | 'advance')}
                          className={`h-[34px] rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                            newOpeningType === opt.k
                              ? opt.k === 'earned'
                                ? 'bg-red-600 text-white border-red-600'
                                : opt.k === 'advance'
                                ? 'bg-[#1B3B6F] text-white border-[#1B3B6F]'
                                : 'bg-[#0B192C] text-white border-[#0B192C]'
                              : 'bg-white text-[#0B192C] border-[#0B192C]/15'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {newOpeningType !== 'none' && (
                      <input
                        type="number"
                        value={newOpeningAmount}
                        onChange={(e) => setNewOpeningAmount(e.target.value)}
                        placeholder={
                          newOpeningType === 'earned'
                            ? tr('پرانی باقی مزدوری (ہم نے دینی ہے)', 'Old wages due (we owe)')
                            : tr('پہلے لیا گیا ایڈوانس (مزدور کے ذمہ)', 'Advance given earlier')
                        }
                        className="w-full h-[40px] rounded-lg border border-[#0B192C]/20 bg-white px-3 text-sm font-bold font-num"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      className="flex-1 h-[44px] rounded-xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white font-bold text-sm cursor-pointer"
                    >
                      {tr('محفوظ کریں', 'Save')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewWorker(false)}
                      className="h-[44px] px-4 rounded-xl bg-[#F2EFE9] text-[#0B192C] text-sm font-semibold cursor-pointer"
                    >
                      {tr('منسوخ', 'Cancel')}
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )}

        <ConfirmModal
          open={!!pendingImport}
          title={tr('ریکارڈ بحال کریں', 'Restore Records')}
          message={tr(
            `اس فائل میں ${pendingImport?.length ?? 0} ریکارڈ ملے ہیں۔ کیا آپ انہیں دیہاڑی کھاتہ میں شامل کرنا چاہتے ہیں؟`,
            `Found ${pendingImport?.length ?? 0} records in this file. Import them into Daily Labour?`
          )}
          confirmLabel={tr('جی ہاں، شامل کریں', 'Yes, Import')}
          danger={false}
          onCancel={() => setPendingImport(null)}
          onConfirm={handleConfirmImport}
        />
        {deleteWorkerModal}
        <ReceiptPreviewModal data={receipt} onClose={() => setReceipt(null)} />
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: SELECTED WORKER KHATA DETAIL
  // =========================================================================
  const balAbs = formatNumber(Math.abs(activeWorker.balance), 0);
  const activePhrases = getRolePhrases(activeWorker.role, isEn);
  const isPos = activeWorker.balance > 0;
  const isNeg = activeWorker.balance < 0;
  const isRedCard = activeWorker.role === 'contractor' ? isNeg : isPos;
  const isGreenCard = activeWorker.role === 'contractor' ? isPos : isNeg;

  return (
    <div className="space-y-2.5 pb-[calc(126px+env(safe-area-inset-bottom))] lg:pb-24 animate-enter">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl px-3 py-2 border border-[#0B192C]/10 shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              closeSheet();
              setSelectedWorkerId('');
              setDetailQuery('');
              setFilterDate('');
            }}
            className="w-9 h-9 rounded-xl bg-[#F2EFE9] text-[#0B192C] flex items-center justify-center shrink-0 hover:bg-[#E5CF97]/50 cursor-pointer"
            aria-label={tr('واپس', 'Back')}
          >
            <ArrowRight className={`w-4 h-4 ${isEn ? 'rotate-180' : ''}`} />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#0B192C] flex items-center gap-1.5 min-w-0">
              <span className="truncate">{activeWorker.name}</span>
              <span
                className={`shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-bold leading-none ${getCustomerRoleBadgeClass(activeWorker.role)}`}
              >
                {activePhrases.roleLabel}
              </span>
            </h2>
            <div className="text-[10px] text-[#0B192C]/60 truncate">
              {tr('دیہاڑی: ', 'Wage: ')}{formatMoney(activeWorker.worker.dailyWage, false)} ·{' '}
              {activeWorker.phone || `${activeWorker.days} ${tr('دن', 'days')}`}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openWorkerPdf(activeWorker)}
            className="h-[34px] px-2.5 rounded-xl bg-[#C9A962] text-[#0B192C] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#E5CF97] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          {activeWorker.customer && (
            <button
              type="button"
              onClick={() => setEditingCustomer(activeWorker.customer!)}
              className="h-[34px] w-[34px] rounded-xl bg-[#F2EFE9] text-[#0B192C] hover:bg-[#E5CF97]/60 flex items-center justify-center cursor-pointer"
              aria-label={tr('نام / قسم ترمیم', 'Edit name / role')}
              title={tr('نام / قسم ترمیم', 'Edit name / role')}
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setDeleteWorkerTarget({
                worker: activeWorker.worker,
                name: activeWorker.name,
                balance: activeWorker.balance,
                entryCount: activeWorker.entryCount,
              })
            }
            className="h-[34px] w-[34px] rounded-xl bg-red-50 text-red-700 hover:bg-red-100 flex items-center justify-center cursor-pointer"
            aria-label={tr('کھاتہ حذف کریں', 'Delete ledger')}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Prominent Net Balance Card */}
      <div
        className={`rounded-2xl p-3.5 border shadow-xs flex items-center justify-between gap-3 ${
          isRedCard
            ? 'bg-red-50 border-red-200'
            : isGreenCard
            ? 'bg-[#EDF2F9] border-[#C2D1E5]'
            : 'bg-white border-[#0B192C]/10'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              isRedCard
                ? 'bg-red-600 text-white'
                : isGreenCard
                ? 'bg-[#1B3B6F] text-white'
                : 'bg-[#F2EFE9] text-[#1B3B6F] border border-[#C9A962]/60'
            }`}
          >
            {isRedCard ? (
              <ArrowUp className="w-5 h-5" strokeWidth={2.5} />
            ) : isGreenCard ? (
              <ArrowDown className="w-5 h-5" strokeWidth={2.5} />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </span>
          <div>
            <div
              className={`text-xs font-bold ${
                isRedCard ? 'text-red-700' : isGreenCard ? 'text-[#1B3B6F]' : 'text-[#0B192C]/70'
              }`}
            >
              {isPos
                ? activePhrases.posCardTitle
                : isNeg
                ? activePhrases.negCardTitle
                : tr('حساب برابر ہے', 'Account Settled')}
            </div>
            <div
              className={`text-2xl font-bold tabular-nums leading-tight ${
                isRedCard ? 'text-red-700' : isGreenCard ? 'text-[#1B3B6F]' : 'text-[#0B192C]'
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
          <div className="text-[#0B192C]/75 font-semibold">
            {tr('دن: ', 'Days: ')}{activeWorker.days}
            {activeWorker.bundleQtyTotal > 0 ? ` · ${tr('بنڈل: ', 'Bdl: ')}${formatNumber(activeWorker.bundleQtyTotal, 0)}` : ''}
          </div>
          <div className="text-red-700 font-semibold">
            {tr('مزدوری: ', 'Wages: ')}{formatNumber(activeWorker.earned, 0)}
          </div>
          <div className="text-[#1B3B6F] font-semibold">
            {tr('ادائیگی / وصول: ', 'Paid/Rec: ')}{formatNumber(activeWorker.received, 0)}
          </div>
        </div>
      </div>

      {/* 4-Action Strip: Date | Opening | SMS | WhatsApp */}
      <div
        className={`rounded-2xl bg-white border border-[#0B192C]/10 shadow-xs grid grid-cols-4 divide-x ${
          isEn ? '' : 'divide-x-reverse'
        } divide-[#0B192C]/10`}
      >
        <button
          type="button"
          onClick={() => setShowDateFilter((v) => !v)}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold cursor-pointer ${
            isEn ? 'rounded-l-2xl' : 'rounded-r-2xl'
          } ${
            showDateFilter || filterDate
              ? 'bg-[#F2EFE9] text-[#0B192C]'
              : 'text-[#0B192C]/80 hover:bg-[#F2EFE9]/40'
          }`}
        >
          <Calendar className="w-4 h-4 text-[#8B6D2E]" />
          <span>{tr('تاریخ', 'Date')}</span>
        </button>
        <button
          type="button"
          onClick={() => openEntrySheet('opening')}
          className="py-2.5 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-[#8B6D2E] hover:bg-[#F2EFE9]/50 cursor-pointer"
        >
          <History className="w-4 h-4 text-[#8B6D2E]" />
          <span>{tr('سابقہ حساب', 'Old Balance')}</span>
        </button>
        <button
          type="button"
          onClick={() => handleSmsWorker(activeWorker)}
          className="py-2.5 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-[#0B192C]/80 hover:bg-[#F2EFE9]/40 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 text-[#0B192C]" />
          <span>{tr('ایس ایم ایس', 'SMS')}</span>
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppShare(activeWorker.phone, getWorkerShareText(activeWorker))}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-[#1B3B6F] hover:bg-[#EDF2F9]/60 cursor-pointer ${
            isEn ? 'rounded-r-2xl' : 'rounded-l-2xl'
          }`}
        >
          <MessageCircle className="w-4 h-4 text-[#1B3B6F]" />
          <span>{tr('واٹس ایپ', 'WhatsApp')}</span>
        </button>
      </div>

      {showDateFilter && (
        <div className="flex items-center gap-2 bg-white rounded-xl p-2 border border-[#C9A962]/50">
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="flex-1 h-[36px] rounded-lg border border-[#0B192C]/20 px-2.5 text-xs font-num"
          />
          {filterDate && (
            <button
              type="button"
              onClick={() => setFilterDate('')}
              className="h-[36px] px-3 rounded-lg bg-[#F2EFE9] text-xs font-bold text-[#0B192C] cursor-pointer"
            >
              {tr('صاف', 'Clear')}
            </button>
          )}
        </div>
      )}

      {/* Search Box */}
      <div className="relative">
        <Search
          className={`w-3.5 h-3.5 text-[#0B192C]/45 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
            isEn ? 'left-3' : 'right-3'
          }`}
        />
        <input
          type="text"
          value={detailQuery}
          onChange={(e) => setDetailQuery(e.target.value)}
          placeholder={tr('جگہ یا نوٹ تلاش کریں...', 'Search site or note...')}
          className={`w-full h-[36px] rounded-xl bg-white border border-[#0B192C]/15 text-xs focus:outline-none focus:border-[#1B3B6F] ${
            isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'
          }`}
        />
      </div>

      {/* Side-by-Side Dual Account Tables (Wages vs Paid/Advance) */}
      {(() => {
        const wageRows = activeRows.filter(
          (r) => r.earned > 0 || (!r.isPaymentOnly && !r.isOpening && r.entry.status === 'absent')
        );
        const payRows = activeRows.filter((r) => r.received > 0);
        const absBal = formatNumber(Math.abs(activeWorker.balance), 0);
        const netLabel =
          activeWorker.balance > 0
            ? `${activePhrases.posCardTitle} (${activePhrases.posShort})`
            : activeWorker.balance < 0
            ? `${activePhrases.negCardTitle} (${activePhrases.negShort})`
            : tr('حساب مکمل برابر', 'Account Settled');

        return (
          <div className="rounded-2xl bg-white border-2 border-[#0B192C] p-1 shadow-sm">
            <div className="rounded-xl border border-[#C9A962] p-2 sm:p-3 space-y-2.5">
              {/* Dual Tables Grid */}
              <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5 items-start">
                {/* Table 1: Wages / Attendance / Bundles */}
                <div className="min-w-0 rounded-lg border border-[#1B3B6F] overflow-hidden bg-white">
                  <div className="bg-[#0B192C] text-[#E5CF97] px-2 py-1.5 text-[10px] sm:text-xs font-extrabold text-center truncate">
                    {tr('مزدوری / حاضری / بنڈل', 'Wages / Work')}
                  </div>
                  <div className="grid grid-cols-[1.2fr_0.8fr] bg-[#0F223D] text-white text-[9px] sm:text-[10px] font-bold px-1.5 py-1">
                    <div>{tr('تاریخ و تفصیل', 'Date / Work')}</div>
                    <div className="text-center">{tr('رقم', 'Amt')}</div>
                  </div>
                  {wageRows.length === 0 ? (
                    <div className="p-3 text-center text-[10px] text-[#0B192C]/50">
                      {tr('کوئی مزدوری درج نہیں', 'No wage entries')}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#0B192C]/10 max-h-[420px] overflow-y-auto">
                      {wageRows.map((row) => {
                        const edited = isEntryEdited(row.entry);
                        return (
                          <button
                            key={`w-${row.rowKey}`}
                            type="button"
                            onClick={() =>
                              openEntrySheet(
                                row.isOpening ? 'opening' : row.isBundle ? 'bundle' : 'attendance',
                                row
                              )
                            }
                            className={`w-full grid grid-cols-[1.2fr_0.8fr] items-center gap-1 px-1.5 py-1.5 transition-colors cursor-pointer ${
                              edited ? 'bg-red-50/70 hover:bg-red-50' : 'hover:bg-[#EDF2F9]/60'
                            } ${isEn ? 'text-left' : 'text-right'}`}
                          >
                            <div className="min-w-0 leading-tight">
                              <div className="text-[10px] font-bold text-[#0B192C] font-num truncate">
                                {formatDisplayDate(row.date, settings.dateFormat)}
                              </div>
                              <div className={`text-[9px] truncate mt-0.5 ${edited ? 'text-red-700 font-semibold' : 'text-[#0B192C]/65'}`}>
                                {row.isOpening
                                  ? row.notes || tr('سابقہ مزدوری', 'Opening')
                                  : row.isBundle
                                  ? `${formatNumber(row.bundleQty, 0)}×${formatNumber(row.bundleRate, 2)}`
                                  : row.entry.status === 'absent'
                                  ? tr('غیر حاضر', 'Absent')
                                  : `${formatMinutesAsUrdu(row.workedMinutes)}${row.location ? ` · ${row.location}` : ''}`}
                              </div>
                              {edited && (
                                <span className="inline-block text-[8px] font-bold text-red-600 mt-0.5">
                                  {tr('ترمیم شدہ', 'Edited')}
                                </span>
                              )}
                            </div>
                            <div
                              className={`text-[11px] sm:text-xs font-extrabold text-center tabular-nums ${
                                edited ? 'text-red-600' : 'text-[#0B192C]'
                              }`}
                            >
                              {row.earned > 0 ? formatNumber(row.earned, 0) : '—'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="bg-[#E8EFF8] border-t border-[#1B3B6F] px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-extrabold text-[#0B192C]">
                    <span className="truncate">{tr('کل مزدوری', 'Total')}</span>
                    <span className="tabular-nums">{formatNumber(activeWorker.earned, 0)}</span>
                  </div>
                </div>

                {/* Table 2: Paid / Received / Advance */}
                <div className="min-w-0 rounded-lg border border-[#C9A962] overflow-hidden bg-white">
                  <div className="bg-[#8B6D2E] text-white px-2 py-1.5 text-[10px] sm:text-xs font-extrabold text-center truncate">
                    {tr('ادائیگی / وصول / ایڈوانس', 'Paid / Advance')}
                  </div>
                  <div className="grid grid-cols-[1.2fr_0.8fr] bg-[#0F223D] text-white text-[9px] sm:text-[10px] font-bold px-1.5 py-1">
                    <div>{tr('تاریخ و نوٹ', 'Date / Note')}</div>
                    <div className="text-center">{tr('رقم', 'Amt')}</div>
                  </div>
                  {payRows.length === 0 ? (
                    <div className="p-3 text-center text-[10px] text-[#0B192C]/50">
                      {tr('کوئی ادائیگی درج نہیں', 'No payments yet')}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#C9A962]/20 max-h-[420px] overflow-y-auto">
                      {payRows.map((row) => {
                        const edited = isEntryEdited(row.linkedPayment || row.entry);
                        return (
                          <button
                            key={`p-${row.rowKey}`}
                            type="button"
                            onClick={() =>
                              openEntrySheet(
                                row.isOpening
                                  ? 'opening'
                                  : row.isBundle
                                  ? 'bundle'
                                  : row.isPaymentOnly
                                  ? 'payment'
                                  : 'attendance',
                                row
                              )
                            }
                            className={`w-full grid grid-cols-[1.2fr_0.8fr] items-center gap-1 px-1.5 py-1.5 transition-colors cursor-pointer ${
                              edited ? 'bg-red-50/70 hover:bg-red-50' : 'hover:bg-[#FDF8EC]'
                            } ${isEn ? 'text-left' : 'text-right'}`}
                          >
                            <div className="min-w-0 leading-tight">
                              <div className="text-[10px] font-bold text-[#0B192C] font-num truncate">
                                {formatDisplayDate(row.date, settings.dateFormat)}
                              </div>
                              <div className={`text-[9px] truncate mt-0.5 ${edited ? 'text-red-700 font-semibold' : 'text-[#6E5218]'}`}>
                                {row.isOpening
                                  ? row.notes || tr('سابقہ ایڈوانس', 'Opening Adv')
                                  : row.notes || activePhrases.payRowLabel}
                              </div>
                              {edited && (
                                <span className="inline-block text-[8px] font-bold text-red-600 mt-0.5">
                                  {tr('ترمیم شدہ', 'Edited')}
                                </span>
                              )}
                            </div>
                            <div
                              className={`text-[11px] sm:text-xs font-extrabold text-center tabular-nums ${
                                edited ? 'text-red-600' : 'text-[#6E5218]'
                              }`}
                            >
                              {formatNumber(row.received, 0)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="bg-[#FBF3E0] border-t border-[#C9A962] px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-extrabold text-[#6E5218]">
                    <span className="truncate">{tr('کل وصولی', 'Total')}</span>
                    <span className="tabular-nums">{formatNumber(activeWorker.received, 0)}</span>
                  </div>
                </div>
              </div>

              {/* 3 Summary Metric Boxes */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                <div className="rounded-lg border border-[#94A3B8] bg-[#F8FAFC] px-2 py-1.5 text-center">
                  <div className="text-[9px] sm:text-[10px] font-bold text-[#475569] truncate">
                    {activeWorker.bundleQtyTotal > 0 ? tr('کل دن / بنڈل', 'Days / Bdls') : tr('کل دن', 'Total Days')}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#0B192C] tabular-nums">
                    {activeWorker.bundleQtyTotal > 0
                      ? `${activeWorker.days} / ${formatNumber(activeWorker.bundleQtyTotal, 0)}`
                      : activeWorker.days}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1B3B6F] bg-[#EDF2F9] px-2 py-1.5 text-center">
                  <div className="text-[9px] sm:text-[10px] font-bold text-[#132E57] truncate">
                    {tr('مجموعی مزدوری', 'Total Wages')}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#0B192C] tabular-nums">
                    {formatNumber(activeWorker.earned, 0)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#C9A962] bg-[#FDF8EC] px-2 py-1.5 text-center">
                  <div className="text-[9px] sm:text-[10px] font-bold text-[#6E5218] truncate">
                    {tr('مجموعی وصولی', 'Total Paid')}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#0B192C] tabular-nums">
                    {formatNumber(activeWorker.received, 0)}
                  </div>
                </div>
              </div>

              {/* Grand Total Banner */}
              <div className="rounded-lg bg-[#0B192C] border-2 border-[#C9A962] px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-extrabold text-[#E5CF97] truncate">
                  {netLabel}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-white tabular-nums shrink-0">
                  {tr(`${absBal} روپے`, `Rs ${absBal}`)}
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Pinned Bottom Buttons */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className={`no-print fixed bottom-[calc(52px+env(safe-area-inset-bottom))] lg:bottom-0 right-0 left-0 z-30 bg-[#F2EFE9]/95 backdrop-blur-md border-t border-[#0B192C]/10 px-3 py-2 ${
              isEn ? 'lg:left-64 xl:left-72' : 'lg:right-64 xl:right-72'
            }`}
          >
            <div className="max-w-6xl mx-auto grid grid-cols-3 gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={() => openEntrySheet('attendance')}
                className="h-[46px] rounded-2xl bg-[#0B192C] hover:bg-[#1B3B6F] text-[#E5CF97] font-bold text-xs sm:text-sm shadow-md inline-flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition-all px-1.5"
              >
                <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                <span className="truncate">{tr('حاضری / دیہاڑی', 'Attendance')}</span>
              </button>
              <button
                type="button"
                onClick={() => openEntrySheet('bundle')}
                className="h-[46px] rounded-2xl bg-[#C9A962] hover:bg-[#E5CF97] text-[#0B192C] font-bold text-xs sm:text-sm shadow-md inline-flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition-all px-1.5"
              >
                <Package className="w-4 h-4 shrink-0" strokeWidth={2.3} />
                <span className="truncate">{tr('بنڈل مزدوری', 'Bundle Wage')}</span>
              </button>
              <button
                type="button"
                onClick={() => openEntrySheet('payment')}
                className="h-[46px] rounded-2xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white font-bold text-xs sm:text-sm shadow-md inline-flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition-all px-1.5"
              >
                <ArrowDown className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                <span className="truncate">{tr('ادائیگی / وصول', 'Pay / Receive')}</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Full-Screen Entry / Edit Sheet */}
      {sheetMode &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="no-print fixed inset-0 z-[105] bg-[#F2EFE9] flex flex-col max-w-lg mx-auto shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between px-4 h-[54px] bg-white border-b border-[#0B192C]/10 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={closeSheet}
                  className="w-9 h-9 rounded-xl bg-[#F2EFE9] text-[#0B192C] flex items-center justify-center cursor-pointer"
                  aria-label={tr('واپس', 'Back')}
                >
                  <ArrowRight className={`w-5 h-5 ${isEn ? 'rotate-180' : ''}`} />
                </button>
                <div>
                  <h3 className="text-base font-bold text-[#0B192C]">
                    {sheetMode === 'opening'
                      ? editingEntryId
                        ? tr('سابقہ حساب میں ترمیم', 'Edit Previous Balance')
                        : tr('پرانا / سابقہ حساب درج کریں', 'Add Previous Balance')
                      : sheetMode === 'bundle'
                      ? editingEntryId
                        ? tr('بنڈل مزدوری میں ترمیم', 'Edit Bundle Wage')
                        : tr('بنڈل چانٹی / مزدوری درج کریں', 'Add Bundle Sorting Wage')
                      : sheetMode === 'payment'
                      ? editingEntryId
                        ? tr('ادائیگی میں ترمیم', 'Edit Payment')
                        : tr('ادائیگی / وصول درج کریں', 'Add Payment / Receipt')
                      : editingEntryId
                      ? tr('حاضری میں ترمیم', 'Edit Attendance')
                      : tr('آج کی حاضری اور دیہاڑی', "Today's Attendance & Wage")}
                  </h3>
                  <div className="text-[10px] text-[#0B192C]/60">
                    {activeWorker.name} ({activePhrases.roleLabel})
                  </div>
                </div>
              </div>
              {editingEntryId && (
                <button
                  type="button"
                  onClick={() => {
                    const row = activeRows.find((r) => r.entry.id === editingEntryId);
                    if (row) setDeleteRowTarget(row);
                  }}
                  className="w-9 h-9 rounded-xl bg-red-50 text-red-700 flex items-center justify-center cursor-pointer"
                  aria-label={tr('حذف', 'Delete')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div
              className={`flex-1 overflow-y-auto ${
                sheetMode === 'opening' || sheetMode === 'bundle'
                  ? 'px-4 py-2.5 space-y-2'
                  : 'p-4 space-y-3.5'
              }`}
            >
              {/* Date + Weekday Pill */}
              <label
                className={`relative w-full rounded-2xl bg-white border border-[#0B192C]/15 px-4 flex items-center justify-between text-sm font-bold text-[#0B192C] cursor-pointer shadow-xs overflow-hidden ${
                  sheetMode === 'opening' || sheetMode === 'bundle' ? 'h-[40px]' : 'h-[44px]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#1B3B6F]" />
                  <span>{tr('تاریخ', 'Date')}</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="font-num">{formatDisplayDate(date, settings.dateFormat)}</span>
                  <span className="text-xs text-[#8B6D2E]">({tr('بروز ', '')}{getUrduWeekday(date)})</span>
                </span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </label>

              {sheetMode === 'attendance' ? (
                <>
                  {/* 1-Tap Quick Presets */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      {k: 'full', label: tr('پورا دن', 'Full Day')},
                      {k: 'half', label: tr('آدھا دن', 'Half Day')},
                      {k: 'double', label: tr('ڈبل / اوور', 'Overtime')},
                      {k: 'absent', label: tr('غیر حاضر', 'Absent')},
                    ].map((p) => (
                      <button
                        key={p.k}
                        type="button"
                        onClick={() => applyQuickPreset(p.k as 'full' | 'half' | 'double' | 'absent')}
                        className={`h-[38px] rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                          p.k === 'absent' && status === 'absent'
                            ? 'bg-red-600 text-white border-red-600'
                            : p.k === 'half' && status === 'partial'
                            ? 'bg-[#C9A962] text-[#0B192C] border-[#C9A962]'
                            : 'bg-white text-[#0B192C] border-[#0B192C]/15 hover:bg-[#F2EFE9]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {status !== 'absent' && (
                    <div className="grid grid-cols-2 gap-2.5 bg-white p-3 rounded-2xl border border-[#0B192C]/10">
                      <div>
                        <label className="block text-xs font-semibold text-[#0B192C]/70 mb-1">
                          {tr('شروع وقت', 'Start Time')}
                        </label>
                        <input
                          type="time"
                          value={startTime}
                          onChange={(e) => setStartTime(e.target.value)}
                          className="w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm font-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0B192C]/70 mb-1">
                          {tr('ختم وقت', 'End Time')}
                        </label>
                        <input
                          type="time"
                          value={endTime}
                          onChange={(e) => setEndTime(e.target.value)}
                          className="w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm font-num"
                        />
                      </div>
                    </div>
                  )}

                  {/* Daily Wage & Auto Hourly Rate */}
                  <div className="grid grid-cols-2 gap-2.5 bg-white p-3 rounded-2xl border border-[#0B192C]/10">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B192C]/70 mb-1">
                        {tr('دیہاڑی (روپے)', 'Daily Wage (Rs)')}
                      </label>
                      <input
                        type="number"
                        value={dailyWageInput}
                        onChange={(e) => setDailyWageInput(e.target.value)}
                        className="w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm font-bold font-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B192C]/70 mb-1">
                        {tr('فی گھنٹہ (خودکار)', 'Hourly Rate (Auto)')}
                      </label>
                      <div className="w-full h-[42px] rounded-xl bg-[#F2EFE9]/70 border border-[#C9A962]/40 px-3 flex items-center text-sm font-bold text-[#0B192C] font-num">
                        {formatMoney(hourlyRate, false)}
                      </div>
                    </div>
                  </div>

                  {/* Cash Given / Location / Notes */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-white p-3 rounded-2xl border border-[#0B192C]/10">
                      <label className="block text-xs font-semibold text-[#1B3B6F] mb-1">
                        {tr('آج ادائیگی / وصول', "Today's Payment")}
                      </label>
                      <input
                        type="number"
                        value={receivedInput}
                        onChange={(e) => setReceivedInput(e.target.value)}
                        placeholder="0"
                        className="w-full h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm font-bold font-num"
                      />
                    </div>
                    <div className="bg-white p-3 rounded-2xl border border-[#0B192C]/10">
                      <label className="block text-xs font-semibold text-[#0B192C]/70 mb-1">
                        {tr('کام کی جگہ (اختیاری)', 'Work Site (optional)')}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder={tr('جگہ...', 'Site...')}
                          className="flex-1 min-w-0 h-[42px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm"
                        />
                        <VoiceInputButton
                          onTranscript={(spoken) => setLocation((prev) => appendSpokenText(prev, spoken))}
                          className="w-[38px] h-[38px]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={tr('نوٹ (اختیاری)', 'Note (optional)')}
                      className="flex-1 min-w-0 h-[44px] rounded-2xl bg-white border border-[#0B192C]/15 px-4 text-sm"
                    />
                    <VoiceInputButton
                      onTranscript={(spoken) => setNotes((prev) => appendSpokenText(prev, spoken))}
                      className="w-[44px] h-[44px] rounded-2xl"
                    />
                  </div>

                  {/* Live Summary Strip with Previous Balance Carry-Forward */}
                  <div className="rounded-2xl bg-[#0B192C] text-white p-3.5 border border-[#C9A962]/50 space-y-2.5">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <div className="text-[10px] text-[#E5CF97]">{tr('پچھلا بقایا', 'Previous Bal')}</div>
                        <div className="text-xs font-bold mt-0.5 tabular-nums">
                          {previousBalanceForSheet === 0
                            ? '0'
                            : previousBalanceForSheet > 0
                            ? `${formatNumber(previousBalanceForSheet, 0)} (${activePhrases.posShort})`
                            : `${formatNumber(Math.abs(previousBalanceForSheet), 0)} (${activePhrases.negShort})`}
                        </div>
                      </div>
                      <div className="border-x border-white/15">
                        <div className="text-[10px] text-[#E5CF97]">{tr('آج کی مزدوری', "Today's Wage")}</div>
                        <div className="text-xs sm:text-sm font-bold mt-0.5 tabular-nums">
                          {status === 'absent'
                            ? tr('غیر حاضر', 'Absent')
                            : formatMoney(liveCalc.amount, false)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#E5CF97]">
                          {liveCalc.received > 0 ? tr('ادائیگی / وصول', 'Payment') : tr('وقت', 'Duration')}
                        </div>
                        <div className="text-xs sm:text-sm font-bold mt-0.5 tabular-nums">
                          {liveCalc.received > 0
                            ? formatMoney(liveCalc.received, false)
                            : status === 'absent'
                            ? '—'
                            : formatMinutesAsUrdu(liveCalc.totalMinutes ?? 0)}
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-white/15 flex items-center justify-between text-xs font-bold">
                      <span className="text-[#E5CF97]">
                        {projectedTotalBalance > 0
                          ? tr(`کل (${activePhrases.posShort}):`, `Total (${activePhrases.posShort}):`)
                          : projectedTotalBalance < 0
                          ? tr(`کل (${activePhrases.negShort}):`, `Total (${activePhrases.negShort}):`)
                          : tr('کل حساب:', 'Total Balance:')}
                      </span>
                      <span className="tabular-nums text-sm">
                        {projectedTotalBalance === 0
                          ? tr('مکمل برابر (0)', 'Settled (0)')
                          : formatMoney(Math.abs(projectedTotalBalance), false)}
                      </span>
                    </div>
                  </div>
                </>
              ) : sheetMode === 'bundle' ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setBundleActiveField('rate')}
                      className={`rounded-2xl bg-white px-3.5 py-2.5 border-2 transition-all cursor-pointer shadow-xs ${
                        isEn ? 'text-left' : 'text-right'
                      } ${
                        bundleActiveField === 'rate'
                          ? 'border-[#C9A962] ring-2 ring-[#C9A962]/25'
                          : 'border-[#0B192C]/15'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-[#8B6D2E]">
                        {tr('فی بنڈل ریٹ (روپے)', 'Rate / Bundle (Rs)')}
                      </div>
                      <div
                        dir="ltr"
                        className={`text-2xl font-bold text-[#0B192C] font-num truncate mt-0.5 ${
                          isEn ? 'text-right' : 'text-left'
                        }`}
                      >
                        {bundleRateInput || '0'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBundleActiveField('qty')}
                      className={`rounded-2xl bg-white px-3.5 py-2.5 border-2 transition-all cursor-pointer shadow-xs ${
                        isEn ? 'text-left' : 'text-right'
                      } ${
                        bundleActiveField === 'qty'
                          ? 'border-[#1B3B6F] ring-2 ring-[#1B3B6F]/20'
                          : 'border-[#0B192C]/15'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-[#1B3B6F]">
                        {tr('بنڈل کی تعداد', 'Bundle Quantity')}
                      </div>
                      <div
                        dir="ltr"
                        className={`text-2xl font-bold text-[#0B192C] font-num truncate mt-0.5 ${
                          isEn ? 'text-right' : 'text-left'
                        }`}
                      >
                        {bundleQtyInput || '0'}
                      </div>
                    </button>
                  </div>

                  <div className="rounded-xl bg-[#F2EFE9]/80 border border-[#C9A962]/45 px-3.5 py-2 flex items-center justify-between text-xs font-bold text-[#0B192C] tabular-nums">
                    <span>
                      {formatNumber(bundleQtyVal, 2)} {tr('بنڈل', 'bundles')} × {formatMoney(bundleRateVal)}
                    </span>
                    <span className="text-sm text-[#1B3B6F]">
                      = {formatMoney(bundleTotalVal)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={tr('تفصیل (مثلاً: بنڈل چانٹی)', 'Note (e.g., Bundle Sorting)')}
                      className="flex-1 min-w-0 h-[40px] rounded-2xl bg-white border border-[#0B192C]/15 px-4 text-sm focus:outline-none focus:border-[#1B3B6F]"
                    />
                    <VoiceInputButton
                      onTranscript={(spoken) => setNotes((prev) => appendSpokenText(prev, spoken))}
                    />
                  </div>

                  <div className="rounded-2xl bg-[#0B192C] text-white px-3.5 py-2.5 border border-[#C9A962]/50 flex items-center justify-between text-xs font-bold">
                    <span className="text-[#E5CF97]">
                      {projectedTotalBalance > 0
                        ? tr(`نیا کل (${activePhrases.posShort}):`, `New Total (${activePhrases.posShort}):`)
                        : projectedTotalBalance < 0
                        ? tr(`نیا کل (${activePhrases.negShort}):`, `New Total (${activePhrases.negShort}):`)
                        : tr('نیا کل حساب:', 'New Balance:')}
                    </span>
                    <span className="tabular-nums text-sm">
                      {projectedTotalBalance === 0
                        ? tr('مکمل برابر (0)', 'Settled (0)')
                        : formatMoney(Math.abs(projectedTotalBalance), false)}
                    </span>
                  </div>
                </>
              ) : sheetMode === 'opening' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setOpeningType('earned')}
                      className={`h-[38px] rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                        openingType === 'earned'
                          ? 'bg-red-600 text-white border-red-600 shadow-xs'
                          : 'bg-white text-[#0B192C] border-[#0B192C]/15'
                      }`}
                    >
                      {tr(`پرانی مزدوری (${activePhrases.posShort})`, `Old Wages (${activePhrases.posShort})`)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpeningType('advance')}
                      className={`h-[38px] rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                        openingType === 'advance'
                          ? 'bg-[#1B3B6F] text-white border-[#1B3B6F] shadow-xs'
                          : 'bg-white text-[#0B192C] border-[#0B192C]/15'
                      }`}
                    >
                      {tr(`سابقہ ایڈوانس (${activePhrases.negShort})`, `Old Advance (${activePhrases.negShort})`)}
                    </button>
                  </div>

                  {/* Built-in Calculator Amount Display */}
                  <div
                    className={`rounded-2xl bg-white border-2 px-4 py-2.5 shadow-xs ${
                      openingType === 'earned' ? 'border-red-300' : 'border-[#9CB4D4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          openingType === 'earned' ? 'text-red-700' : 'text-[#1B3B6F]'
                        }`}
                      >
                        {tr('روپے', 'Rs')}
                      </span>
                      <div
                        dir="ltr"
                        className={`text-2xl font-bold text-[#0B192C] font-num tracking-wide truncate ${
                          isEn ? 'text-right' : 'text-left'
                        }`}
                      >
                        {receivedInput || '0'}
                      </div>
                    </div>
                    {/[+\-×÷]/.test(receivedInput.slice(1)) && (
                      <div className={`text-xs font-bold text-[#1B3B6F] mt-0.5 tabular-nums ${isEn ? 'text-right' : 'text-left'}`}>
                        = {formatMoney(evaluateCalcExpression(receivedInput))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={
                        openingType === 'earned'
                          ? tr('تفصیل (مثلاً: پچھلے ہفتے کی باقی مزدوری)', 'Note (e.g., Last week wages due)')
                          : tr('تفصیل (مثلاً: پہلے دی گئی پیشگی رقم)', 'Note (e.g., Earlier advance paid)')
                      }
                      className="flex-1 min-w-0 h-[40px] rounded-2xl bg-white border border-[#0B192C]/15 px-4 text-sm focus:outline-none focus:border-[#1B3B6F]"
                    />
                    <VoiceInputButton
                      onTranscript={(spoken) => setNotes((prev) => appendSpokenText(prev, spoken))}
                    />
                  </div>

                  <div className="rounded-2xl bg-[#0B192C] text-white px-3.5 py-2.5 border border-[#C9A962]/50 flex items-center justify-between text-xs font-bold">
                    <span className="text-[#E5CF97]">
                      {projectedTotalBalance > 0
                        ? tr(`نیا کل (${activePhrases.posShort}):`, `New Total (${activePhrases.posShort}):`)
                        : projectedTotalBalance < 0
                        ? tr(`نیا کل (${activePhrases.negShort}):`, `New Total (${activePhrases.negShort}):`)
                        : tr('نیا کل حساب:', 'New Balance:')}
                    </span>
                    <span className="tabular-nums text-sm">
                      {projectedTotalBalance === 0
                        ? tr('مکمل برابر (0)', 'Settled (0)')
                        : formatMoney(Math.abs(projectedTotalBalance), false)}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-2xl bg-white border-2 border-[#1B3B6F]/40 p-4 space-y-1">
                    <label className="text-xs font-bold text-[#1B3B6F]">
                      {activePhrases.payLabel}
                    </label>
                    <input
                      type="number"
                      value={receivedInput}
                      onChange={(e) => setReceivedInput(e.target.value)}
                      placeholder={tr('مثلاً: 1000', 'e.g., 1000')}
                      autoFocus
                      className="w-full h-[50px] rounded-xl bg-[#F2EFE9]/40 px-3 text-2xl font-bold text-[#0B192C] font-num focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={tr('تفصیل (مثلاً: ادائیگی، وصول، پیشگی، مکمل حساب)', 'Note (e.g., payment, advance, settlement)')}
                      className="flex-1 min-w-0 h-[46px] rounded-2xl bg-white border border-[#0B192C]/15 px-4 text-sm"
                    />
                    <VoiceInputButton
                      onTranscript={(spoken) => setNotes((prev) => appendSpokenText(prev, spoken))}
                      className="w-[46px] h-[46px] rounded-2xl"
                    />
                  </div>
                  {/* Live Carry-Forward Preview for Payment */}
                  <div className="rounded-2xl bg-[#0B192C] text-white p-3.5 border border-[#C9A962]/50 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-white/75">{tr('پچھلا بقایا:', 'Previous Balance:')}</span>
                      <span className="font-bold tabular-nums">
                        {previousBalanceForSheet === 0
                          ? formatMoney(0, false)
                          : previousBalanceForSheet > 0
                          ? `${formatMoney(previousBalanceForSheet, false)} (${activePhrases.posShort})`
                          : `${formatMoney(Math.abs(previousBalanceForSheet), false)} (${activePhrases.negShort})`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-white/75">
                        {activeWorker.role === 'contractor'
                          ? tr('اب وصول شدہ رقم:', 'Received Now:')
                          : tr('اب دی گئی رقم:', 'Paid Now:')}
                      </span>
                      <span className="font-bold tabular-nums text-[#E5CF97]">
                        {formatMoney(liveCalc.received, false)}
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-white/15 flex items-center justify-between font-bold">
                      <span className="text-[#E5CF97]">
                        {projectedTotalBalance > 0
                          ? tr(`اب (${activePhrases.posShort}):`, `Now (${activePhrases.posShort}):`)
                          : projectedTotalBalance < 0
                          ? tr(`اب (${activePhrases.negShort}):`, `Now (${activePhrases.negShort}):`)
                          : tr('اب حساب:', 'Balance Now:')}
                      </span>
                      <span className="tabular-nums text-sm">
                        {projectedTotalBalance === 0
                          ? tr('مکمل برابر (0)', 'Settled (0)')
                          : formatMoney(Math.abs(projectedTotalBalance), false)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div
              className={`bg-white border-t border-[#0B192C]/10 px-3 ${
                sheetMode === 'opening' || sheetMode === 'bundle'
                  ? 'pt-2.5 pb-4 space-y-2'
                  : 'p-3'
              } shrink-0`}
            >
              <button
                type="button"
                onClick={handleSaveSheet}
                className={`w-full ${
                  sheetMode === 'opening'
                    ? openingType === 'earned'
                      ? 'h-[46px] rounded-full bg-red-600 hover:bg-red-700 text-white'
                      : 'h-[46px] rounded-full bg-[#1B3B6F] hover:bg-[#0B192C] text-white'
                    : sheetMode === 'bundle'
                    ? 'h-[46px] rounded-full bg-[#0B192C] hover:bg-[#1B3B6F] text-[#E5CF97]'
                    : 'h-[48px] rounded-2xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white'
                } font-bold text-base shadow-md cursor-pointer active:scale-[0.99] transition-all`}
              >
                {editingEntryId
                  ? tr('تبدیلی محفوظ کریں', 'Save Changes')
                  : sheetMode === 'opening'
                  ? tr('سابقہ حساب محفوظ کریں', 'Save Previous Balance')
                  : sheetMode === 'bundle'
                  ? tr(
                      `بنڈل مزدوری محفوظ کریں (${formatNumber(bundleTotalVal, 0)} روپے)`,
                      `Save Bundle Wage (Rs ${formatNumber(bundleTotalVal, 0)})`
                    )
                  : sheetMode === 'payment'
                  ? tr('ادائیگی محفوظ کریں', 'Save Payment')
                  : tr('حاضری اور دیہاڑی محفوظ کریں', 'Save Attendance & Wage')}
              </button>

              {(sheetMode === 'opening' || sheetMode === 'bundle') && (
                <div dir="ltr" className="grid grid-cols-4 gap-2 select-none">
                  <button
                    type="button"
                    onClick={() => pressCalcKey('C')}
                    className="h-[46px] rounded-xl bg-[#F2EFE9] text-[#0B192C] font-bold text-lg hover:bg-[#E5CF97]/40 active:scale-95 cursor-pointer"
                  >
                    C
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('÷')}
                    className="h-[46px] rounded-xl bg-[#F2EFE9] text-[#0B192C] font-bold text-xl hover:bg-[#E5CF97]/40 active:scale-95 cursor-pointer"
                  >
                    ÷
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('×')}
                    className="h-[46px] rounded-xl bg-[#F2EFE9] text-[#0B192C] font-bold text-xl hover:bg-[#E5CF97]/40 active:scale-95 cursor-pointer"
                  >
                    ×
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('BACK')}
                    className="h-[46px] rounded-xl bg-[#F2EFE9] text-[#0B192C] flex items-center justify-center hover:bg-[#E5CF97]/40 active:scale-95 cursor-pointer"
                    aria-label={tr('مٹائیں', 'Backspace')}
                  >
                    <Delete className="w-5 h-5" />
                  </button>

                  {['7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => pressCalcKey(d)}
                      className="h-[46px] rounded-xl bg-white border border-[#0B192C]/12 text-[#0B192C] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => pressCalcKey('-')}
                    className="h-[46px] rounded-xl bg-[#0B192C]/12 text-[#0B192C] font-bold text-2xl active:scale-95 cursor-pointer"
                  >
                    −
                  </button>

                  {['4', '5', '6'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => pressCalcKey(d)}
                      className="h-[46px] rounded-xl bg-white border border-[#0B192C]/12 text-[#0B192C] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => pressCalcKey('+')}
                    className="row-span-2 rounded-xl bg-[#0B192C]/15 text-[#0B192C] font-bold text-2xl active:scale-95 cursor-pointer"
                  >
                    +
                  </button>

                  {['1', '2', '3'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => pressCalcKey(d)}
                      className="h-[46px] rounded-xl bg-white border border-[#0B192C]/12 text-[#0B192C] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                    >
                      {d}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => pressCalcKey('0')}
                    className="h-[46px] rounded-xl bg-white border border-[#0B192C]/12 text-[#0B192C] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('00')}
                    className="h-[46px] rounded-xl bg-white border border-[#0B192C]/12 text-[#0B192C] font-bold text-lg font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    00
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('.')}
                    className="h-[46px] rounded-xl bg-white border border-[#0B192C]/12 text-[#0B192C] font-bold text-2xl font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    .
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('=')}
                    className="h-[46px] rounded-xl bg-[#C9A962] text-[#0B192C] font-bold text-2xl active:scale-95 cursor-pointer"
                  >
                    =
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        open={!!deleteRowTarget}
        title={tr('انٹری حذف کریں', 'Delete Entry')}
        message={tr(
          `کیا آپ واقعی ${formatDisplayDate(deleteRowTarget?.date || '', settings.dateFormat)} کی یہ انٹری حذف کرنا چاہتے ہیں؟`,
          `Are you sure you want to delete the entry from ${formatDisplayDate(deleteRowTarget?.date || '', settings.dateFormat)}?`
        )}
        confirmLabel={tr('حذف کریں', 'Delete')}
        onCancel={() => setDeleteRowTarget(null)}
        onConfirm={handleConfirmDeleteRow}
      />
      {deleteWorkerModal}
      <ReceiptPreviewModal data={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};
