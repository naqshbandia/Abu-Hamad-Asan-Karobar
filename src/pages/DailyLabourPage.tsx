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

const getRolePhrases = (role: CustomerRole) => {
  if (role === 'contractor') {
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
  const {tr} = useLanguage();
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
          name: cust?.name || (role === 'contractor' ? 'ٹھیکے دار' : 'مزدور'),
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
      .sort((a, b) => a.name.localeCompare(b.name, 'ur'));
  }, [labourWorkers, labourEntries, getCustomerById]);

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
            (opening ? 'سابقہ / پرانی مزدوری بقایا' : bundle ? 'بنڈل چانٹی' : ''),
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
          notes: e.description || (opening ? 'سابقہ / پرانا ایڈوانس' : 'ادائیگی / وصول'),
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
      notify('مزدور یا ٹھیکیدار کا نام لکھیں۔', 'error');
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
        notify('بنڈل کی تعداد اور فی بنڈل ریٹ درست درج کریں۔', 'error');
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
        notify('پہلے سابقہ بقایا یا ایڈوانس کی درست رقم لکھیں۔', 'error');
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
        notify('پہلے درست رقم درج کریں۔', 'error');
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
        description: notes.trim() || 'ادائیگی / وصول',
      });
      closeSheet();
      return;
    }

    if (safeDailyWage <= 0 && status !== 'absent') {
      notify('درست دیہاڑی رقم درج کریں۔', 'error');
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
    const phrases = getRolePhrases(item.role);
    const lines = [
      `السلام علیکم ${item.name}!`,
      `${settings.shopName} — آپ کی دیہاڑی کا حساب (${phrases.roleLabel})`,
    ];
    if (item.openingEarned > 0 || item.openingAdvance > 0 || item.bundleQtyTotal > 0) {
      if (item.openingEarned > 0) {
        lines.push(`سابقہ / پرانی مزدوری: ${formatNumber(item.openingEarned, 0)} روپے`);
      }
      if (item.days > 0 || item.regularEarned > 0) {
        lines.push(`دیہاڑی مزدوری (${item.days} دن): ${formatNumber(item.regularEarned, 0)} روپے`);
      }
      if (item.bundleQtyTotal > 0) {
        lines.push(
          `بنڈل چانٹی (${formatNumber(item.bundleQtyTotal, 2)} بنڈل): ${formatNumber(item.bundleEarned, 0)} روپے`
        );
      }
      lines.push(`کل مزدوری: ${formatNumber(item.earned, 0)} روپے`);
      if (item.openingAdvance > 0) {
        lines.push(`سابقہ ایڈوانس: ${formatNumber(item.openingAdvance, 0)} روپے`);
      }
      lines.push(`وصول / دی گئی رقم: ${formatNumber(item.received, 0)} روپے`);
    } else {
      lines.push(`کل دن: ${item.days}`);
      lines.push(`آپ کی کل مزدوری: ${formatNumber(item.earned, 0)} روپے`);
      lines.push(`وصول / دی گئی رقم: ${formatNumber(item.received, 0)} روپے`);
    }
    if (item.balance > 0) {
      lines.push(`${phrases.posShare}: ${abs} روپے`);
    } else if (item.balance < 0) {
      lines.push(`${phrases.negShare}: ${abs} روپے`);
    } else {
      lines.push('حساب مکمل برابر ہے (0 روپے)');
    }
    lines.push('شکریہ!');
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
    const phrases = getRolePhrases(item.role);
    const tone: 'red' | 'green' | 'default' =
      item.balance === 0
        ? 'default'
        : item.role === 'contractor'
        ? item.balance > 0
          ? 'green'
          : 'red'
        : item.balance > 0
        ? 'red'
        : 'green';
    const sublabel =
      item.balance > 0
        ? phrases.posPdf
        : item.balance < 0
        ? phrases.negPdf
        : 'حساب برابر';
    const label =
      item.balance > 0
        ? phrases.posCardTitle
        : item.balance < 0
        ? phrases.negCardTitle
        : 'حساب مکمل برابر';

    setReceipt({
      title: 'دیہاڑی و بنڈل کھاتہ اسٹیٹمنٹ',
      dateLabel: `${formatDisplayDate(todayISO(), settings.dateFormat)} (بروز ${getUrduWeekday(todayISO())})`,
      partyLabel: phrases.roleLabel,
      partyName: item.name,
      partyPhone: item.phone,
      lastColTone: 'labour',
      summaryRows: [
        {
          label: item.bundleQtyTotal > 0 ? 'کل دن / بنڈل' : 'کل دن',
          value:
            item.bundleQtyTotal > 0
              ? `${item.days} دن · ${formatNumber(item.bundleQtyTotal, 2)} بنڈل`
              : `${item.days} دن`,
        },
        {
          label: item.openingEarned > 0 ? 'کل مزدوری (بمعہ سابقہ)' : 'کل مزدوری',
          value: formatMoney(item.earned),
          tone: 'red',
        },
        {
          label: item.openingAdvance > 0 ? 'ادائیگی / وصول (بمعہ ایڈوانس)' : 'ادائیگی / وصول',
          value: formatMoney(item.received),
          tone: 'green',
        },
        {label: 'صافی بقایا', value: `${abs} روپے`, sublabel, highlight: true, tone},
      ],
      tableHeaders: ['تاریخ / بروز', 'تفصیل / وقت / بنڈل', 'مزدوری', 'ادائیگی / وصول', 'بقایا'],
      tableRows: activeRows.map((r) => {
        const wk = getUrduWeekday(r.date);
        const rText =
          r.runningBalance > 0
            ? `${phrases.posPdfShort}: ${formatNumber(r.runningBalance, 0)}`
            : r.runningBalance < 0
            ? `${phrases.negPdfShort}: ${formatNumber(Math.abs(r.runningBalance), 0)}`
            : 'برابر';
        return [
          `${formatDisplayDate(r.date, settings.dateFormat)}${wk ? ` (${wk})` : ''}`,
          r.isOpening
            ? r.notes || (r.isPaymentOnly ? 'سابقہ ایڈوانس' : 'سابقہ مزدوری')
            : r.isBundle
            ? (() => {
                const line1 = `بنڈل چانٹی: ${formatNumber(r.bundleQty, 2)} بنڈل × ${formatNumber(r.bundleRate, 2)} روپے`;
                const extra = r.notes && r.notes !== 'بنڈل چانٹی' ? r.notes : '';
                return extra ? `${line1}\n${extra}` : line1;
              })()
            : r.isPaymentOnly
            ? r.notes || 'ادائیگی / وصول'
            : r.entry.status === 'absent'
            ? 'غیر حاضر'
            : (() => {
                const startLbl = formatClockTime24To12(r.startTime);
                const endLbl = formatClockTime24To12(r.endTime);
                const durLbl = formatMinutesAsUrdu(r.workedMinutes);
                const timingLine = `${startLbl} تا ${endLbl}${r.crossesMidnight ? ' (اگلا دن)' : ''} (${durLbl})`;
                const extra = [r.location, r.notes].filter(Boolean).join(' · ');
                return extra ? `${timingLine}\n${extra}` : timingLine;
              })(),
          r.earned > 0 ? formatNumber(r.earned, 0) : '-',
          r.received > 0 ? formatNumber(r.received, 0) : '-',
          rText,
        ];
      }),
      footerTotalLabel: label,
      footerTotalValue: `${abs} روپے`,
      whatsappText: getWorkerShareText(item),
      fileNameBase: item.name,
    });
  };

  const openAllWorkersPdf = () => {
    const net = round2(totals.totalDene - totals.totalAdvance);
    const tone: 'red' | 'green' | 'default' = net > 0 ? 'red' : net < 0 ? 'green' : 'default';
    setReceipt({
      title: 'تمام مزدوروں اور ٹھیکے داروں کی رپورٹ',
      dateLabel: `${formatDisplayDate(todayISO(), settings.dateFormat)} (بروز ${getUrduWeekday(todayISO())})`,
      lastColTone: 'labour',
      summaryRows: [
        {label: 'کل افراد', value: `${workerItems.length}`},
        {label: 'کل مزدوری', value: formatMoney(totals.totalEarned), tone: 'red'},
        {label: 'کل ادائیگی / وصول', value: formatMoney(totals.totalReceived), tone: 'green'},
        {
          label: 'صافی باقی',
          value: `${formatNumber(Math.abs(net), 0)} روپے`,
          sublabel: net > 0 ? 'دینے ہیں' : net < 0 ? 'لینے ہیں' : 'برابر',
          highlight: true,
          tone,
        },
      ],
      tableHeaders: ['نام (قسم)', 'دن / بنڈل', 'مزدوری', 'ادائیگی / وصول', 'بقایا'],
      tableRows: workerItems.map((i) => {
        const p = getRolePhrases(i.role);
        return [
          `${i.name} (${p.roleLabel})`,
          i.bundleQtyTotal > 0 ? `${i.days} دن / ${formatNumber(i.bundleQtyTotal, 0)} بنڈل` : `${i.days} دن`,
          formatNumber(i.earned, 0),
          formatNumber(i.received, 0),
          i.balance > 0
            ? `${p.posPdfShort}: ${formatNumber(i.balance, 0)}`
            : i.balance < 0
            ? `${p.negPdfShort}: ${formatNumber(Math.abs(i.balance), 0)}`
            : 'برابر',
        ];
      }),
      footerTotalLabel: net >= 0 ? 'کل دینا باقی' : 'کل لینا باقی',
      footerTotalValue: `${formatNumber(Math.abs(net), 0)} روپے`,
      fileNameBase: `دیہاڑی-رپورٹ-${todayISO()}`,
    });
  };

  // JSON Backup / Restore (compatible with standalone HTML Labour Calculator backups)
  const handleExportJson = () => {
    if (labourEntries.length === 0) {
      notify('بیک اپ کے لیے کوئی ریکارڈ موجود نہیں۔', 'info');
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
      `دیہاڑی-بیک-اپ-${todayISO()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    notify('دیہاڑی بیک اپ فائل محفوظ ہو گئی۔');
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
          notify('غلط بیک اپ فائل ہے۔', 'error');
          return;
        }
        setPendingImport(parsed as LegacyHtmlRecord[]);
      } catch {
        notify('JSON فائل پڑھنے میں خرابی ہوئی۔', 'error');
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
    notify(`${count} ریکارڈ کامیابی سے شامل ہو گئے۔`);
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
        title="کھاتہ حذف کریں"
        message={
          deleteWorkerTarget
            ? `کیا آپ واقعی "${deleteWorkerTarget.name}" کا دیہاڑی کھاتہ (${deleteWorkerTarget.entryCount} انٹریز) حذف کرنا چاہتے ہیں؟${
                deleteWorkerTarget.balance > 0
                  ? ` توجہ: ${formatNumber(deleteWorkerTarget.balance, 0)} روپے بقایا موجود ہے۔`
                  : deleteWorkerTarget.balance < 0
                  ? ` توجہ: ${formatNumber(Math.abs(deleteWorkerTarget.balance), 0)} روپے ایڈوانس موجود ہے۔`
                  : ''
              } باقی فولڈرز محفوظ رہیں گے۔`
            : ''
        }
        confirmLabel="حذف کریں"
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
        <div className="rounded-3xl bg-white p-4 border border-[#092D26]/10 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#092D26] text-[#E4C56E] flex items-center justify-center">
                <HardHat className="w-4 h-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-[#092D26]">
                {tr('دیہاڑی کھاتہ (مزدور اور ٹھیکیدار)', 'Daily Labour (Workers & Contractors)')}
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
            <div className="rounded-2xl bg-red-50/85 border border-red-200/75 p-3 flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                <ArrowUp className="w-5 h-5" strokeWidth={2.5} />
              </span>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-red-700 tabular-nums truncate">
                  {hideTotals ? '••••' : `${formatNumber(totals.totalDene, 0)} روپے`}
                </div>
                <div className="text-[11px] font-semibold text-red-700/90">دینے ہیں</div>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50/85 border border-emerald-200/80 p-3 flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-full bg-[#155C47] text-white flex items-center justify-center shrink-0">
                <ArrowDown className="w-5 h-5" strokeWidth={2.5} />
              </span>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#155C47] tabular-nums truncate">
                  {hideTotals ? '••••' : `${formatNumber(totals.totalAdvance, 0)} روپے`}
                </div>
                <div className="text-[11px] font-semibold text-[#155C47]">لینے ہیں</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#092D26]/8 text-[11px] font-semibold text-[#092D26]/70">
            <span>
              کل دن: {totals.totalDays}
              {totals.totalBundles > 0 ? ` · بنڈل: ${formatNumber(totals.totalBundles, 0)}` : ''}
            </span>
            <span>مزدوری: {hideTotals ? '••••' : formatMoney(totals.totalEarned)}</span>
            <span>ادائیگی: {hideTotals ? '••••' : formatMoney(totals.totalReceived)}</span>
          </div>
        </div>

        {/* Search + Contacts + Add Worker */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#092D26]/45 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder="مزدور یا ٹھیکیدار تلاش کریں..."
              className="w-full h-[38px] rounded-xl bg-white border border-[#092D26]/20 pr-9 pl-3 text-xs sm:text-sm focus:outline-none focus:border-[#155C47]"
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
            className="h-[38px] px-3 rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>نیا مزدور</span>
          </button>
        </div>

        {/* Workers List */}
        {filteredWorkers.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#092D26]/10 p-8 text-center shadow-xs space-y-3">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-[#F8F0DF] border-2 border-[#D4AF37]/60 flex items-center justify-center">
              <HardHat className="w-10 h-10 text-[#155C47]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#092D26]">
                {listQuery.trim() ? 'کوئی مزدور نہیں ملا' : 'پہلا مزدور یا ٹھیکیدار شامل کریں'}
              </h3>
              <p className="text-xs sm:text-sm text-[#092D26]/65 mt-1">
                نام اور دیہاڑی لکھیں — حاضری، گھنٹے اور وصول کا سارا حساب خودکار ہوگا۔
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewWorker(true)}
              className="h-[44px] px-6 rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>نیا مزدور شامل کریں</span>
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[#092D26]/10 shadow-xs overflow-hidden divide-y divide-[#092D26]/8">
            {filteredWorkers.map((item) => {
              const abs = formatNumber(Math.abs(item.balance), 0);
              const phrases = getRolePhrases(item.role);
              const posColor = phrases.posIsGood ? 'text-[#155C47]' : 'text-red-700';
              const posSubColor = phrases.posIsGood ? 'text-[#155C47]' : 'text-red-600';
              const negColor = phrases.posIsGood ? 'text-red-700' : 'text-[#155C47]';
              return (
                <div
                  key={item.worker.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-[#F8F0DF]/45 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedWorkerId(item.worker.id)}
                    className="flex-1 min-w-0 flex items-center justify-between gap-3 text-right cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#092D26] text-[#E4C56E] font-bold text-sm flex items-center justify-center shrink-0">
                        {item.name.trim().slice(0, 1) || 'م'}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-bold text-[#092D26] flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{item.name}</span>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-bold leading-none ${getCustomerRoleBadgeClass(item.role)}`}
                          >
                            {getCustomerRoleLabel(item.role)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#092D26]/55 truncate">
                          دیہاڑی: {formatNumber(item.worker.dailyWage, 0)} · {item.days} دن
                          {item.bundleQtyTotal > 0 ? ` · ${formatNumber(item.bundleQtyTotal, 0)} بنڈل` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-left shrink-0 tabular-nums">
                      {item.balance > 0 ? (
                        <>
                          <div className={`text-sm font-bold ${posColor}`}>{abs} روپے</div>
                          <div className={`text-[10px] font-semibold ${posSubColor}`}>{phrases.posShort}</div>
                        </>
                      ) : item.balance < 0 ? (
                        <>
                          <div className={`text-sm font-bold ${negColor}`}>{abs} روپے</div>
                          <div className={`text-[10px] font-semibold ${negColor}`}>{phrases.negShort}</div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-bold text-[#092D26]/70">0 روپے</div>
                          <div className="text-[10px] font-semibold text-[#155C47]">حساب برابر</div>
                        </>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.customer && (
                      <button
                        type="button"
                        onClick={() => setEditingCustomer(item.customer!)}
                        className="w-8 h-8 rounded-xl bg-[#F8F0DF] text-[#092D26] hover:bg-[#E4C56E]/60 flex items-center justify-center cursor-pointer"
                        aria-label={`${item.name} ترمیم`}
                        title="نام / قسم ترمیم"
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
                      aria-label={`${item.name} کا کھاتہ حذف کریں`}
                      title="کھاتہ حذف کریں"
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
            className="h-[40px] rounded-xl bg-[#092D26] text-[#E4C56E] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF رپورٹ</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="h-[40px] rounded-xl bg-[#155C47] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>بیک اپ</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-[40px] rounded-xl bg-white border border-[#D4AF37] text-[#092D26] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>ری اسٹور</span>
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
              dir="rtl"
              className="no-print fixed inset-0 z-[105] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4 animate-fade-in"
            >
              <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-[#092D26]/10 overflow-hidden">
                <div className="w-10 h-1.5 bg-[#092D26]/15 rounded-full mx-auto mt-2.5 sm:hidden" />
                <div className="flex items-center justify-between px-5 py-3.5 bg-[#092D26] text-white">
                  <h3 className="text-base font-bold">نیا مزدور / ٹھیکیدار شامل کریں</h3>
                  <button
                    type="button"
                    onClick={() => setShowNewWorker(false)}
                    className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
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
                    <label className="block text-xs font-semibold text-[#092D26] mb-1">
                      نام <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="مثلاً: قدرت اللہ خان"
                      autoFocus
                      className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#092D26] mb-1.5">
                      یہ شخص کون ہے؟
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setNewRole('worker')}
                        className={`h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                          newRole === 'worker'
                            ? 'bg-[#092D26] text-[#E4C56E] border-[#092D26] shadow-xs'
                            : 'bg-[#F8F0DF]/40 text-[#092D26]/75 border-[#092D26]/15'
                        }`}
                      >
                        مزدور (ہم نے دینی ہے)
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewRole('contractor')}
                        className={`h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                          newRole === 'contractor'
                            ? 'bg-[#D4AF37] text-[#092D26] border-[#D4AF37] shadow-xs'
                            : 'bg-[#F8F0DF]/40 text-[#092D26]/75 border-[#092D26]/15'
                        }`}
                      >
                        ٹھیکے دار (ہم نے لینی ہے)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#092D26] mb-1">
                      گاؤں / جگہ کا نام (اختیاری)
                    </label>
                    <input
                      type="text"
                      value={newAddress}
                      onChange={(e) => setNewAddress(e.target.value)}
                      placeholder="مثلاً: چک نمبر 45، محلہ یا شہر"
                      className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#092D26] mb-1">
                        موبائل نمبر (اختیاری)
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        placeholder="0300-1234567"
                        className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm font-num text-right"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#092D26] mb-1">
                        روزانہ دیہاڑی (روپے)
                      </label>
                      <input
                        type="number"
                        value={newWage}
                        onChange={(e) => setNewWage(e.target.value)}
                        placeholder="1200"
                        className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm font-bold font-num"
                      />
                    </div>
                  </div>

                  {/* Optional Previous / Opening Balance */}
                  <div className="rounded-xl bg-[#F8F0DF]/55 border border-[#D4AF37]/40 p-3 space-y-2">
                    <div className="text-[11px] font-bold text-[#092D26]">
                      پرانا / سابقہ حساب (اختیاری)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        {k: 'none', label: 'کوئی نہیں'},
                        {k: 'earned', label: 'پرانی مزدوری'},
                        {k: 'advance', label: 'سابقہ ایڈوانس'},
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
                                ? 'bg-[#155C47] text-white border-[#155C47]'
                                : 'bg-[#092D26] text-white border-[#092D26]'
                              : 'bg-white text-[#092D26] border-[#092D26]/15'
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
                            ? 'پرانی باقی مزدوری (ہم نے دینی ہے)'
                            : 'پہلے لیا گیا ایڈوانس (مزدور کے ذمہ)'
                        }
                        className="w-full h-[40px] rounded-lg border border-[#092D26]/20 bg-white px-3 text-sm font-bold font-num"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      className="flex-1 h-[44px] rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm cursor-pointer"
                    >
                      محفوظ کریں
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewWorker(false)}
                      className="h-[44px] px-4 rounded-xl bg-[#F8F0DF] text-[#092D26] text-sm font-semibold cursor-pointer"
                    >
                      منسوخ
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )}

        <ConfirmModal
          open={!!pendingImport}
          title="ریکارڈ بحال کریں"
          message={`اس فائل میں ${pendingImport?.length ?? 0} ریکارڈ ملے ہیں۔ کیا آپ انہیں دیہاڑی کھاتہ میں شامل کرنا چاہتے ہیں؟`}
          confirmLabel="جی ہاں، شامل کریں"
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
  const activePhrases = getRolePhrases(activeWorker.role);
  const isPos = activeWorker.balance > 0;
  const isNeg = activeWorker.balance < 0;
  const isRedCard = activeWorker.role === 'contractor' ? isNeg : isPos;
  const isGreenCard = activeWorker.role === 'contractor' ? isPos : isNeg;

  return (
    <div className="space-y-2.5 pb-[calc(126px+env(safe-area-inset-bottom))] lg:pb-24 animate-enter">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl px-3 py-2 border border-[#092D26]/10 shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              closeSheet();
              setSelectedWorkerId('');
              setDetailQuery('');
              setFilterDate('');
            }}
            className="w-9 h-9 rounded-xl bg-[#F8F0DF] text-[#092D26] flex items-center justify-center shrink-0 hover:bg-[#E4C56E]/50 cursor-pointer"
            aria-label="واپس"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#092D26] flex items-center gap-1.5 min-w-0">
              <span className="truncate">{activeWorker.name}</span>
              <span
                className={`shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-bold leading-none ${getCustomerRoleBadgeClass(activeWorker.role)}`}
              >
                {activePhrases.roleLabel}
              </span>
            </h2>
            <div className="text-[10px] text-[#092D26]/60 truncate">
              دیہاڑی: {formatNumber(activeWorker.worker.dailyWage, 0)} روپے ·{' '}
              {activeWorker.phone || `${activeWorker.days} دن`}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openWorkerPdf(activeWorker)}
            className="h-[34px] px-2.5 rounded-xl bg-[#D4AF37] text-[#092D26] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#E4C56E] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          {activeWorker.customer && (
            <button
              type="button"
              onClick={() => setEditingCustomer(activeWorker.customer!)}
              className="h-[34px] w-[34px] rounded-xl bg-[#F8F0DF] text-[#092D26] hover:bg-[#E4C56E]/60 flex items-center justify-center cursor-pointer"
              aria-label="نام / قسم ترمیم"
              title="نام / قسم ترمیم"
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
            aria-label="کھاتہ حذف کریں"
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
            ? 'bg-emerald-50 border-emerald-200'
            : 'bg-white border-[#092D26]/10'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              isRedCard
                ? 'bg-red-600 text-white'
                : isGreenCard
                ? 'bg-[#155C47] text-white'
                : 'bg-[#F8F0DF] text-[#155C47] border border-[#D4AF37]/60'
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
                isRedCard ? 'text-red-700' : isGreenCard ? 'text-[#155C47]' : 'text-[#092D26]/70'
              }`}
            >
              {isPos
                ? activePhrases.posCardTitle
                : isNeg
                ? activePhrases.negCardTitle
                : 'حساب برابر ہے'}
            </div>
            <div
              className={`text-2xl font-bold tabular-nums leading-tight ${
                isRedCard ? 'text-red-700' : isGreenCard ? 'text-[#155C47]' : 'text-[#092D26]'
              }`}
            >
              {balAbs} <span className="text-sm font-semibold">روپے</span>
            </div>
          </div>
        </div>
        <div className="text-left text-[10px] sm:text-xs tabular-nums space-y-0.5 shrink-0">
          <div className="text-[#092D26]/75 font-semibold">
            دن: {activeWorker.days}
            {activeWorker.bundleQtyTotal > 0 ? ` · بنڈل: ${formatNumber(activeWorker.bundleQtyTotal, 0)}` : ''}
          </div>
          <div className="text-red-700 font-semibold">
            مزدوری: {formatNumber(activeWorker.earned, 0)}
          </div>
          <div className="text-[#155C47] font-semibold">
            ادائیگی / وصول: {formatNumber(activeWorker.received, 0)}
          </div>
        </div>
      </div>

      {/* 4-Action Strip: تاریخ | سابقہ حساب | ایس ایم ایس | واٹس ایپ */}
      <div className="rounded-2xl bg-white border border-[#092D26]/10 shadow-xs grid grid-cols-4 divide-x divide-x-reverse divide-[#092D26]/10">
        <button
          type="button"
          onClick={() => setShowDateFilter((v) => !v)}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold cursor-pointer rounded-r-2xl ${
            showDateFilter || filterDate
              ? 'bg-[#F8F0DF] text-[#092D26]'
              : 'text-[#092D26]/80 hover:bg-[#F8F0DF]/40'
          }`}
        >
          <Calendar className="w-4 h-4 text-[#8F6E17]" />
          <span>تاریخ</span>
        </button>
        <button
          type="button"
          onClick={() => openEntrySheet('opening')}
          className="py-2.5 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-[#8F6E17] hover:bg-[#F8F0DF]/50 cursor-pointer"
        >
          <History className="w-4 h-4 text-[#8F6E17]" />
          <span>سابقہ حساب</span>
        </button>
        <button
          type="button"
          onClick={() => handleSmsWorker(activeWorker)}
          className="py-2.5 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-[#092D26]/80 hover:bg-[#F8F0DF]/40 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 text-[#092D26]" />
          <span>ایس ایم ایس</span>
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppShare(activeWorker.phone, getWorkerShareText(activeWorker))}
          className="py-2.5 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-[#155C47] hover:bg-emerald-50/60 cursor-pointer rounded-l-2xl"
        >
          <MessageCircle className="w-4 h-4 text-[#155C47]" />
          <span>واٹس ایپ</span>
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
              صاف
            </button>
          )}
        </div>
      )}

      {/* Search Box */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#092D26]/45 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={detailQuery}
          onChange={(e) => setDetailQuery(e.target.value)}
          placeholder="جگہ یا نوٹ تلاش کریں..."
          className="w-full h-[36px] rounded-xl bg-white border border-[#092D26]/15 pr-8 pl-3 text-xs focus:outline-none focus:border-[#155C47]"
        />
      </div>

      {/* Clean Entry History Table */}
      <div className="rounded-2xl bg-white border border-[#092D26]/10 overflow-hidden shadow-xs">
        <div className="grid grid-cols-[1.65fr_0.75fr_0.75fr] px-3 py-2 bg-[#F8F0DF]/75 border-b border-[#092D26]/10 text-[11px] font-bold text-[#092D26]/80">
          <div>تاریخ و وقت</div>
          <div className="text-center text-red-700">مزدوری</div>
          <div className="text-center text-[#155C47]">ادائیگی</div>
        </div>

        {activeRows.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-[#092D26]/55 space-y-1">
            <p className="font-semibold">ابھی کوئی حاضری یا ادائیگی درج نہیں۔</p>
            <p className="text-[11px]">
              نیچے <strong className="text-[#092D26]">حاضری / دیہاڑی</strong> یا{' '}
              <strong className="text-[#155C47]">ادائیگی / وصول</strong> بٹن دبائیں۔
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#092D26]/8">
            {activeRows.map((row) => {
              const wk = getUrduWeekday(row.date);
              return (
                <button
                  key={row.rowKey}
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
                  className="w-full text-right grid grid-cols-[1.65fr_0.75fr_0.75fr] items-stretch hover:bg-[#F8F0DF]/40 transition-colors cursor-pointer"
                >
                  <div className="px-2.5 py-2.5 min-w-0 space-y-0.5">
                    <div className="text-[11px] font-semibold text-[#092D26] leading-snug">
                      <span className="font-num">
                        {formatDisplayDate(row.date, settings.dateFormat)}
                      </span>
                      {wk ? <span className="text-[#8F6E17] mr-1">({wk})</span> : null}
                    </div>

                    {row.isOpening ? (
                      <div className="text-[10px] font-bold text-[#8F6E17] inline-flex items-center gap-1">
                        <History className="w-3 h-3" />
                        <span>
                          {row.notes ||
                            (row.isPaymentOnly
                              ? 'سابقہ / پرانا ایڈوانس'
                              : 'سابقہ / پرانی مزدوری')}
                        </span>
                      </div>
                    ) : row.isBundle ? (
                      <div className="text-[10px] font-bold text-[#092D26] inline-flex items-center gap-1 flex-wrap">
                        <Package className="w-3 h-3 text-[#8F6E17]" />
                        <span>
                          بنڈل چانٹی: {formatNumber(row.bundleQty, 2)} × {formatNumber(row.bundleRate, 2)} روپے
                        </span>
                      </div>
                    ) : !row.isPaymentOnly ? (
                      row.entry.status === 'absent' ? (
                        <div className="text-[10px] font-bold text-red-600">غیر حاضر</div>
                      ) : (
                        <div className="text-[10px] text-[#092D26]/65 inline-flex items-center gap-1 flex-wrap">
                          <Clock className="w-3 h-3 text-[#155C47]" />
                          <span>
                            {formatClockTime24To12(row.startTime)} ←{' '}
                            {formatClockTime24To12(row.endTime)} ·{' '}
                            {formatMinutesAsUrdu(row.workedMinutes)}
                          </span>
                        </div>
                      )
                    ) : (
                      <div className="text-[10px] text-[#155C47] font-semibold">
                        {row.notes || activePhrases.payRowLabel}
                      </div>
                    )}

                    {(row.location || (!row.isPaymentOnly && !row.isOpening && row.notes && (!row.isBundle || row.notes !== 'بنڈل چانٹی'))) && (
                      <div className="text-[10px] text-[#092D26]/60 truncate">
                        {[row.location, !row.isPaymentOnly && (!row.isBundle || row.notes !== 'بنڈل چانٹی') ? row.notes : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}

                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                        row.runningBalance === 0
                          ? 'bg-[#F8F0DF] text-[#092D26]/70'
                          : (activeWorker.role === 'contractor' ? row.runningBalance < 0 : row.runningBalance > 0)
                          ? 'bg-red-50 text-red-700'
                          : 'bg-emerald-50 text-[#155C47]'
                      }`}
                    >
                      {row.runningBalance > 0
                        ? `${activePhrases.posShort}: ${formatNumber(row.runningBalance, 0)}`
                        : row.runningBalance < 0
                        ? `${activePhrases.negShort}: ${formatNumber(Math.abs(row.runningBalance), 0)}`
                        : 'حساب برابر'}
                    </span>
                  </div>

                  <div
                    className={`px-1.5 py-2.5 flex items-center justify-center text-sm font-bold tabular-nums ${
                      row.earned > 0 ? 'bg-red-50/60 text-red-700' : 'text-[#092D26]/20'
                    }`}
                  >
                    {row.earned > 0 ? formatNumber(row.earned, 0) : '—'}
                  </div>

                  <div
                    className={`px-1.5 py-2.5 flex items-center justify-center text-sm font-bold tabular-nums ${
                      row.received > 0 ? 'bg-emerald-50/65 text-[#155C47]' : 'text-[#092D26]/20'
                    }`}
                  >
                    {row.received > 0 ? formatNumber(row.received, 0) : '—'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Bottom Dual Buttons (portaled flush above mobile bottom nav bar) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            className="no-print fixed bottom-[calc(52px+env(safe-area-inset-bottom))] lg:bottom-0 right-0 left-0 lg:right-64 xl:right-72 z-30 bg-[#F8F0DF]/95 backdrop-blur-md border-t border-[#092D26]/10 px-3 py-2"
          >
            <div className="max-w-6xl mx-auto grid grid-cols-3 gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={() => openEntrySheet('attendance')}
                className="h-[46px] rounded-2xl bg-[#092D26] hover:bg-[#0d3d33] text-[#E4C56E] font-bold text-xs sm:text-sm shadow-md inline-flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition-all px-1.5"
              >
                <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                <span className="truncate">حاضری / دیہاڑی</span>
              </button>
              <button
                type="button"
                onClick={() => openEntrySheet('bundle')}
                className="h-[46px] rounded-2xl bg-[#D4AF37] hover:bg-[#E4C56E] text-[#092D26] font-bold text-xs sm:text-sm shadow-md inline-flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition-all px-1.5"
              >
                <Package className="w-4 h-4 shrink-0" strokeWidth={2.3} />
                <span className="truncate">بنڈل مزدوری</span>
              </button>
              <button
                type="button"
                onClick={() => openEntrySheet('payment')}
                className="h-[46px] rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-xs sm:text-sm shadow-md inline-flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition-all px-1.5"
              >
                <ArrowDown className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                <span className="truncate">ادائیگی / وصول</span>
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
                    {sheetMode === 'opening'
                      ? editingEntryId
                        ? 'سابقہ حساب میں ترمیم'
                        : 'پرانا / سابقہ حساب درج کریں'
                      : sheetMode === 'bundle'
                      ? editingEntryId
                        ? 'بنڈل مزدوری میں ترمیم'
                        : 'بنڈل چانٹی / مزدوری درج کریں'
                      : sheetMode === 'payment'
                      ? editingEntryId
                        ? 'ادائیگی میں ترمیم'
                        : 'ادائیگی / وصول درج کریں'
                      : editingEntryId
                      ? 'حاضری میں ترمیم'
                      : 'آج کی حاضری اور دیہاڑی'}
                  </h3>
                  <div className="text-[10px] text-[#092D26]/60">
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
                  aria-label="حذف"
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
              {/* Date + Urdu Weekday Pill (native overlay — zero iframe showPicker error!) */}
              <label
                className={`relative w-full rounded-2xl bg-white border border-[#092D26]/15 px-4 flex items-center justify-between text-sm font-bold text-[#092D26] cursor-pointer shadow-xs overflow-hidden ${
                  sheetMode === 'opening' || sheetMode === 'bundle' ? 'h-[40px]' : 'h-[44px]'
                }`}
              >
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

              {sheetMode === 'attendance' ? (
                <>
                  {/* 1-Tap Quick Presets */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      {k: 'full', label: 'پورا دن'},
                      {k: 'half', label: 'آدھا دن'},
                      {k: 'double', label: 'ڈبل / اوور'},
                      {k: 'absent', label: 'غیر حاضر'},
                    ].map((p) => (
                      <button
                        key={p.k}
                        type="button"
                        onClick={() => applyQuickPreset(p.k as 'full' | 'half' | 'double' | 'absent')}
                        className={`h-[38px] rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                          p.k === 'absent' && status === 'absent'
                            ? 'bg-red-600 text-white border-red-600'
                            : p.k === 'half' && status === 'partial'
                            ? 'bg-[#D4AF37] text-[#092D26] border-[#D4AF37]'
                            : 'bg-white text-[#092D26] border-[#092D26]/15 hover:bg-[#F8F0DF]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {status !== 'absent' && (
                    <div className="grid grid-cols-2 gap-2.5 bg-white p-3 rounded-2xl border border-[#092D26]/10">
                      <div>
                        <label className="block text-xs font-semibold text-[#092D26]/70 mb-1">
                          شروع وقت
                        </label>
                        <input
                          type="time"
                          value={startTime}
                          onChange={(e) => setStartTime(e.target.value)}
                          className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm font-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#092D26]/70 mb-1">
                          ختم وقت
                        </label>
                        <input
                          type="time"
                          value={endTime}
                          onChange={(e) => setEndTime(e.target.value)}
                          className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm font-num"
                        />
                      </div>
                    </div>
                  )}

                  {/* Daily Wage & Auto Hourly Rate */}
                  <div className="grid grid-cols-2 gap-2.5 bg-white p-3 rounded-2xl border border-[#092D26]/10">
                    <div>
                      <label className="block text-xs font-semibold text-[#092D26]/70 mb-1">
                        دیہاڑی (روپے)
                      </label>
                      <input
                        type="number"
                        value={dailyWageInput}
                        onChange={(e) => setDailyWageInput(e.target.value)}
                        className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm font-bold font-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#092D26]/70 mb-1">
                        فی گھنٹہ (خودکار)
                      </label>
                      <div className="w-full h-[42px] rounded-xl bg-[#F8F0DF]/70 border border-[#D4AF37]/40 px-3 flex items-center text-sm font-bold text-[#092D26] font-num">
                        {formatNumber(hourlyRate, 0)} روپے
                      </div>
                    </div>
                  </div>

                  {/* Cash Given / Location / Notes */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-white p-3 rounded-2xl border border-[#092D26]/10">
                      <label className="block text-xs font-semibold text-[#155C47] mb-1">
                        آج ادائیگی / وصول
                      </label>
                      <input
                        type="number"
                        value={receivedInput}
                        onChange={(e) => setReceivedInput(e.target.value)}
                        placeholder="0"
                        className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm font-bold font-num"
                      />
                    </div>
                    <div className="bg-white p-3 rounded-2xl border border-[#092D26]/10">
                      <label className="block text-xs font-semibold text-[#092D26]/70 mb-1">
                        کام کی جگہ (اختیاری)
                      </label>
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="جگہ..."
                        className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="نوٹ (اختیاری)"
                    className="w-full h-[44px] rounded-2xl bg-white border border-[#092D26]/15 px-4 text-sm"
                  />

                  {/* Live Summary Strip with Previous Balance Carry-Forward */}
                  <div className="rounded-2xl bg-[#092D26] text-white p-3.5 border border-[#D4AF37]/50 space-y-2.5">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <div className="text-[10px] text-[#E4C56E]">پچھلا بقایا</div>
                        <div className="text-xs font-bold mt-0.5 tabular-nums">
                          {previousBalanceForSheet === 0
                            ? '0'
                            : previousBalanceForSheet > 0
                            ? `${formatNumber(previousBalanceForSheet, 0)} (${activePhrases.posShort})`
                            : `${formatNumber(Math.abs(previousBalanceForSheet), 0)} (${activePhrases.negShort})`}
                        </div>
                      </div>
                      <div className="border-x border-white/15">
                        <div className="text-[10px] text-[#E4C56E]">آج کی مزدوری</div>
                        <div className="text-xs sm:text-sm font-bold mt-0.5 tabular-nums">
                          {status === 'absent'
                            ? 'غیر حاضر'
                            : `${formatNumber(liveCalc.amount, 0)} روپے`}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#E4C56E]">
                          {liveCalc.received > 0 ? 'ادائیگی / وصول' : 'وقت'}
                        </div>
                        <div className="text-xs sm:text-sm font-bold mt-0.5 tabular-nums">
                          {liveCalc.received > 0
                            ? `${formatNumber(liveCalc.received, 0)} روپے`
                            : status === 'absent'
                            ? '—'
                            : formatMinutesAsUrdu(liveCalc.totalMinutes ?? 0)}
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-white/15 flex items-center justify-between text-xs font-bold">
                      <span className="text-[#E4C56E]">
                        {projectedTotalBalance > 0
                          ? `کل (${activePhrases.posShort}):`
                          : projectedTotalBalance < 0
                          ? `کل (${activePhrases.negShort}):`
                          : 'کل حساب:'}
                      </span>
                      <span className="tabular-nums text-sm">
                        {projectedTotalBalance === 0
                          ? 'مکمل برابر (0)'
                          : `${formatNumber(Math.abs(projectedTotalBalance), 0)} روپے`}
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
                      className={`text-right rounded-2xl bg-white px-3.5 py-2.5 border-2 transition-all cursor-pointer shadow-xs ${
                        bundleActiveField === 'rate'
                          ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/25'
                          : 'border-[#092D26]/15'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-[#8F6E17]">فی بنڈل ریٹ (روپے)</div>
                      <div dir="ltr" className="text-2xl font-bold text-[#092D26] font-num truncate text-left mt-0.5">
                        {bundleRateInput || '0'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBundleActiveField('qty')}
                      className={`text-right rounded-2xl bg-white px-3.5 py-2.5 border-2 transition-all cursor-pointer shadow-xs ${
                        bundleActiveField === 'qty'
                          ? 'border-[#155C47] ring-2 ring-[#155C47]/20'
                          : 'border-[#092D26]/15'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-[#155C47]">بنڈل کی تعداد</div>
                      <div dir="ltr" className="text-2xl font-bold text-[#092D26] font-num truncate text-left mt-0.5">
                        {bundleQtyInput || '0'}
                      </div>
                    </button>
                  </div>

                  <div className="rounded-xl bg-[#F8F0DF]/80 border border-[#D4AF37]/45 px-3.5 py-2 flex items-center justify-between text-xs font-bold text-[#092D26] tabular-nums">
                    <span>
                      {formatNumber(bundleQtyVal, 2)} بنڈل × {formatNumber(bundleRateVal, 2)} روپے
                    </span>
                    <span className="text-sm text-[#155C47]">
                      = {formatNumber(bundleTotalVal, 2)} روپے
                    </span>
                  </div>

                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="تفصیل (مثلاً: بنڈل چانٹی)"
                    className="w-full h-[40px] rounded-2xl bg-white border border-[#092D26]/15 px-4 text-sm focus:outline-none focus:border-[#155C47]"
                  />

                  <div className="rounded-2xl bg-[#092D26] text-white px-3.5 py-2.5 border border-[#D4AF37]/50 flex items-center justify-between text-xs font-bold">
                    <span className="text-[#E4C56E]">
                      {projectedTotalBalance > 0
                        ? `نیا کل (${activePhrases.posShort}):`
                        : projectedTotalBalance < 0
                        ? `نیا کل (${activePhrases.negShort}):`
                        : 'نیا کل حساب:'}
                    </span>
                    <span className="tabular-nums text-sm">
                      {projectedTotalBalance === 0
                        ? 'مکمل برابر (0)'
                        : `${formatNumber(Math.abs(projectedTotalBalance), 0)} روپے`}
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
                          : 'bg-white text-[#092D26] border-[#092D26]/15'
                      }`}
                    >
                      پرانی مزدوری ({activePhrases.posShort})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpeningType('advance')}
                      className={`h-[38px] rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                        openingType === 'advance'
                          ? 'bg-[#155C47] text-white border-[#155C47] shadow-xs'
                          : 'bg-white text-[#092D26] border-[#092D26]/15'
                      }`}
                    >
                      سابقہ ایڈوانس ({activePhrases.negShort})
                    </button>
                  </div>

                  {/* Built-in Calculator Amount Display (no system keyboard popup) */}
                  <div
                    className={`rounded-2xl bg-white border-2 px-4 py-2.5 shadow-xs ${
                      openingType === 'earned' ? 'border-red-300' : 'border-emerald-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          openingType === 'earned' ? 'text-red-700' : 'text-[#155C47]'
                        }`}
                      >
                        روپے
                      </span>
                      <div
                        dir="ltr"
                        className="text-2xl font-bold text-[#092D26] font-num tracking-wide truncate text-left"
                      >
                        {receivedInput || '0'}
                      </div>
                    </div>
                    {/[+\-×÷]/.test(receivedInput.slice(1)) && (
                      <div className="text-left text-xs font-bold text-[#155C47] mt-0.5 tabular-nums">
                        = {formatNumber(evaluateCalcExpression(receivedInput), 2)} روپے
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      openingType === 'earned'
                        ? 'تفصیل (مثلاً: پچھلے ہفتے کی باقی مزدوری)'
                        : 'تفصیل (مثلاً: پہلے دی گئی پیشگی رقم)'
                    }
                    className="w-full h-[40px] rounded-2xl bg-white border border-[#092D26]/15 px-4 text-sm focus:outline-none focus:border-[#155C47]"
                  />

                  <div className="rounded-2xl bg-[#092D26] text-white px-3.5 py-2.5 border border-[#D4AF37]/50 flex items-center justify-between text-xs font-bold">
                    <span className="text-[#E4C56E]">
                      {projectedTotalBalance > 0
                        ? `نیا کل (${activePhrases.posShort}):`
                        : projectedTotalBalance < 0
                        ? `نیا کل (${activePhrases.negShort}):`
                        : 'نیا کل حساب:'}
                    </span>
                    <span className="tabular-nums text-sm">
                      {projectedTotalBalance === 0
                        ? 'مکمل برابر (0)'
                        : `${formatNumber(Math.abs(projectedTotalBalance), 0)} روپے`}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-2xl bg-white border-2 border-[#155C47]/40 p-4 space-y-1">
                    <label className="text-xs font-bold text-[#155C47]">
                      {activePhrases.payLabel}
                    </label>
                    <input
                      type="number"
                      value={receivedInput}
                      onChange={(e) => setReceivedInput(e.target.value)}
                      placeholder="مثلاً: 1000"
                      autoFocus
                      className="w-full h-[50px] rounded-xl bg-[#F8F0DF]/40 px-3 text-2xl font-bold text-[#092D26] font-num focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="تفصیل (مثلاً: ادائیگی، وصول، پیشگی، مکمل حساب)"
                    className="w-full h-[46px] rounded-2xl bg-white border border-[#092D26]/15 px-4 text-sm"
                  />
                  {/* Live Carry-Forward Preview for Payment */}
                  <div className="rounded-2xl bg-[#092D26] text-white p-3.5 border border-[#D4AF37]/50 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-white/75">پچھلا بقایا:</span>
                      <span className="font-bold tabular-nums">
                        {previousBalanceForSheet === 0
                          ? '0 روپے'
                          : previousBalanceForSheet > 0
                          ? `${formatNumber(previousBalanceForSheet, 0)} روپے (${activePhrases.posShort})`
                          : `${formatNumber(Math.abs(previousBalanceForSheet), 0)} روپے (${activePhrases.negShort})`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-white/75">
                        {activeWorker.role === 'contractor' ? 'اب وصول شدہ رقم:' : 'اب دی گئی رقم:'}
                      </span>
                      <span className="font-bold tabular-nums text-[#E4C56E]">
                        {formatNumber(liveCalc.received, 0)} روپے
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-white/15 flex items-center justify-between font-bold">
                      <span className="text-[#E4C56E]">
                        {projectedTotalBalance > 0
                          ? `اب (${activePhrases.posShort}):`
                          : projectedTotalBalance < 0
                          ? `اب (${activePhrases.negShort}):`
                          : 'اب حساب:'}
                      </span>
                      <span className="tabular-nums text-sm">
                        {projectedTotalBalance === 0
                          ? 'مکمل برابر (0)'
                          : `${formatNumber(Math.abs(projectedTotalBalance), 0)} روپے`}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div
              className={`bg-white border-t border-[#092D26]/10 px-3 ${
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
                      : 'h-[46px] rounded-full bg-[#155C47] hover:bg-[#092D26] text-white'
                    : sheetMode === 'bundle'
                    ? 'h-[46px] rounded-full bg-[#092D26] hover:bg-[#155C47] text-[#E4C56E]'
                    : 'h-[48px] rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white'
                } font-bold text-base shadow-md cursor-pointer active:scale-[0.99] transition-all`}
              >
                {editingEntryId
                  ? 'تبدیلی محفوظ کریں'
                  : sheetMode === 'opening'
                  ? 'سابقہ حساب محفوظ کریں'
                  : sheetMode === 'bundle'
                  ? `بنڈل مزدوری محفوظ کریں (${formatNumber(bundleTotalVal, 0)} روپے)`
                  : sheetMode === 'payment'
                  ? 'ادائیگی محفوظ کریں'
                  : 'حاضری اور دیہاڑی محفوظ کریں'}
              </button>

              {(sheetMode === 'opening' || sheetMode === 'bundle') && (
                <div dir="ltr" className="grid grid-cols-4 gap-2 select-none">
                  <button
                    type="button"
                    onClick={() => pressCalcKey('C')}
                    className="h-[46px] rounded-xl bg-[#F8F0DF] text-[#092D26] font-bold text-lg hover:bg-[#E4C56E]/40 active:scale-95 cursor-pointer"
                  >
                    C
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('÷')}
                    className="h-[46px] rounded-xl bg-[#F8F0DF] text-[#092D26] font-bold text-xl hover:bg-[#E4C56E]/40 active:scale-95 cursor-pointer"
                  >
                    ÷
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('×')}
                    className="h-[46px] rounded-xl bg-[#F8F0DF] text-[#092D26] font-bold text-xl hover:bg-[#E4C56E]/40 active:scale-95 cursor-pointer"
                  >
                    ×
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('BACK')}
                    className="h-[46px] rounded-xl bg-[#F8F0DF] text-[#092D26] flex items-center justify-center hover:bg-[#E4C56E]/40 active:scale-95 cursor-pointer"
                    aria-label="مٹائیں"
                  >
                    <Delete className="w-5 h-5" />
                  </button>

                  {['7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => pressCalcKey(d)}
                      className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => pressCalcKey('-')}
                    className="h-[46px] rounded-xl bg-[#092D26]/12 text-[#092D26] font-bold text-2xl active:scale-95 cursor-pointer"
                  >
                    −
                  </button>

                  {['4', '5', '6'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => pressCalcKey(d)}
                      className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => pressCalcKey('+')}
                    className="row-span-2 rounded-xl bg-[#092D26]/15 text-[#092D26] font-bold text-2xl active:scale-95 cursor-pointer"
                  >
                    +
                  </button>

                  {['1', '2', '3'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => pressCalcKey(d)}
                      className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                    >
                      {d}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => pressCalcKey('0')}
                    className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-xl font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('00')}
                    className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-lg font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    00
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('.')}
                    className="h-[46px] rounded-xl bg-white border border-[#092D26]/12 text-[#092D26] font-bold text-2xl font-num active:scale-95 cursor-pointer shadow-2xs"
                  >
                    .
                  </button>
                  <button
                    type="button"
                    onClick={() => pressCalcKey('=')}
                    className="h-[46px] rounded-xl bg-[#D4AF37] text-[#092D26] font-bold text-2xl active:scale-95 cursor-pointer"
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
        title="انٹری حذف کریں"
        message={`کیا آپ واقعی ${formatDisplayDate(deleteRowTarget?.date || '', settings.dateFormat)} کی یہ انٹری حذف کرنا چاہتے ہیں؟`}
        confirmLabel="حذف کریں"
        onCancel={() => setDeleteRowTarget(null)}
        onConfirm={handleConfirmDeleteRow}
      />
      {deleteWorkerModal}
      <ReceiptPreviewModal data={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};
