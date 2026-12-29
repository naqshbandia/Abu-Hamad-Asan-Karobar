import type {BusinessSettings, ChakSizeRow, ChakType, LabourEntry} from '../types/business';

export const BRAND_COLORS = {
  deep: '#092D26',
  primary: '#155C47',
  gold: '#D4AF37',
  goldLight: '#E4C56E',
  cream: '#F8F0DF',
  white: '#FFFFFF',
} as const;

export const DEFAULT_LOGO_PATH = `${import.meta.env.BASE_URL}app-icon.png`;

export const CHAK_TYPES: ChakType[] = ['ناڑی چک', 'کانا چک', 'پشاوری چک'];

// Exact cutting schedule from specification: 18..10 ft -> 10, 9..5 ft -> 20
export const CHAK_SIZE_TABLE: ReadonlyArray<{size: number; cutting: number}> = [
  {size: 18, cutting: 10},
  {size: 17, cutting: 10},
  {size: 16, cutting: 10},
  {size: 15, cutting: 10},
  {size: 14, cutting: 10},
  {size: 13, cutting: 10},
  {size: 12, cutting: 10},
  {size: 11, cutting: 10},
  {size: 10, cutting: 10},
  {size: 9, cutting: 20},
  {size: 8, cutting: 20},
  {size: 7, cutting: 20},
  {size: 6, cutting: 20},
  {size: 5, cutting: 20},
];

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function generateId(prefix = 'ID'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.toUpperCase();
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getChakCutting(size: number): number {
  return size >= 10 ? 10 : 20;
}

export function formatMoney(amount: number, showCurrency = true): string {
  const safe = round2(Number(amount) || 0);
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-PK', {
    minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const sign = safe < 0 ? '-' : '';
  return showCurrency ? `${sign}${formatted} روپے` : `${sign}${formatted}`;
}

/**
 * Human-clear balance formatter distinguishing payable/due vs advance (no backwards RTL minus signs).
 * - mode 'work': positive = we owe worker/karigar ("دینا"), negative = worker took advance ("ایڈوانس لینا")
 * - mode 'ledger': positive = customer owes us ("لینا"), negative = customer advance ("دینا")
 */
export function describeBalance(
  balance: number,
  mode: 'work' | 'ledger' = 'work'
): {
  label: string;
  shortLabel: string;
  absAmount: number;
  formattedAbs: string;
  tone: 'due' | 'advance' | 'settled';
  colorClass: string;
} {
  const safe = round2(Number(balance) || 0);
  const absAmount = Math.abs(safe);
  const formattedAbs = absAmount.toLocaleString('en-PK', {
    minimumFractionDigits: Number.isInteger(absAmount) ? 0 : 2,
    maximumFractionDigits: 2,
  });

  if (safe === 0) {
    return {
      label: 'حساب برابر',
      shortLabel: 'برابر',
      absAmount: 0,
      formattedAbs: '0',
      tone: 'settled',
      colorClass: 'text-[#155C47]',
    };
  }

  if (safe > 0) {
    return {
      label: mode === 'work' ? 'مزدور کو دینا باقی' : 'کسٹمر سے لینا باقی',
      shortLabel: mode === 'work' ? 'دینا' : 'لینا',
      absAmount,
      formattedAbs,
      tone: 'due',
      colorClass: 'text-red-700',
    };
  }

  return {
    label: mode === 'work' ? 'ایڈوانس (مزدور سے لینا)' : 'ایڈوانس (کسٹمر کو دینا)',
    shortLabel: mode === 'work' ? 'لینا (ایڈوانس)' : 'دینا (ایڈوانس)',
    absAmount,
    formattedAbs,
    tone: 'advance',
    colorClass: 'text-[#8F6E17]',
  };
}

export function formatNumber(num: number, decimals = 2): string {
  const safe = round2(Number(num) || 0);
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function formatDisplayDate(
  isoDate: string,
  format: BusinessSettings['dateFormat'] = 'dd-mm-yyyy'
): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return format === 'yyyy-mm-dd' ? `${y}-${m}-${d}` : `${d}-${m}-${y}`;
}

const URDU_WEEKDAYS = [
  'اتوار',
  'پیر',
  'منگل',
  'بدھ',
  'جمعرات',
  'جمعہ',
  'ہفتہ',
] as const;

export function getUrduWeekday(isoDate: string): string {
  if (!isoDate) return '';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '';
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return '';
  return URDU_WEEKDAYS[dt.getDay()];
}

export function formatDisplayTime(isoTimestamp: string): string {
  if (!isoTimestamp) return '';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ur-PK', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatClockTime24To12(hhmm?: string): string {
  if (!hhmm || !hhmm.includes(':')) return '-';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'شام' : 'صبح';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatMinutesAsUrdu(totalMinutes = 0): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} منٹ`;
  if (m === 0) return `${h} گھنٹے`;
  return `${h} گھنٹے ${m} منٹ`;
}

export interface QtyRateFormula {
  qty: number;
  rate: number;
  total: number;
  compact: string;
  display: string;
}

/**
 * Parses a strict multiplication expression such as "120×5", "120 * 5", or "120x5".
 */
export function parseQtyRateFormula(raw?: string): QtyRateFormula | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s+/g, '').replace(/[xX×*]/g, '×');
  const match = cleaned.match(/^(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const qty = Number(match[1]);
  const rate = Number(match[2]);
  if (!Number.isFinite(qty) || !Number.isFinite(rate) || qty <= 0 || rate <= 0) return null;
  const qtyStr = formatNumber(qty, 2);
  const rateStr = formatNumber(rate, 2);
  return {
    qty: round2(qty),
    rate: round2(rate),
    total: round2(qty * rate),
    compact: `${qty}×${rate}`,
    display: `${qtyStr} × ${rateStr}`,
  };
}

/**
 * Extracts a qty × rate formula from a ledger entry's referenceNo or description.
 */
export function extractQtyRateFromEntry(
  referenceNo?: string,
  description?: string,
  expectedAmount?: number
): QtyRateFormula | null {
  const check = (candidate?: string): QtyRateFormula | null => {
    const parsed = parseQtyRateFormula(candidate);
    if (!parsed) return null;
    if (
      typeof expectedAmount === 'number' &&
      expectedAmount > 0 &&
      Math.abs(parsed.total - expectedAmount) > 0.05
    ) {
      return null;
    }
    return parsed;
  };

  const fromRef = check(referenceNo);
  if (fromRef) return fromRef;

  if (description) {
    const embedded = description.match(/(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)/);
    if (embedded) {
      return check(`${embedded[1]}×${embedded[2]}`);
    }
  }
  return null;
}

export function calculateChakRow(size: number, cutting: number, qty: number, ratePerHundred: number): ChakSizeRow {
  const safeQty = Math.max(0, Number(qty) || 0);
  const totalFeet = round2(size * cutting * safeQty);
  const hundreds = round2(totalFeet / 100);
  const amount = round2(hundreds * ratePerHundred);
  return {size, cutting, qty: safeQty, totalFeet, hundreds, amount};
}

export function calculateChakBillTotals(
  quantities: Record<number, number>,
  ratePerHundred: number
): {
  items: ChakSizeRow[];
  totalQty: number;
  totalFeet: number;
  totalHundreds: number;
  totalAmount: number;
} {
  const items: ChakSizeRow[] = [];
  let totalQty = 0;
  let totalFeet = 0;

  for (const row of CHAK_SIZE_TABLE) {
    const qty = Math.max(0, Number(quantities[row.size]) || 0);
    if (qty > 0) {
      const calc = calculateChakRow(row.size, row.cutting, qty, ratePerHundred);
      items.push(calc);
      totalQty += qty;
      totalFeet += calc.totalFeet;
    }
  }

  const finalFeet = round2(totalFeet);
  const totalHundreds = round2(finalFeet / 100);
  const totalAmount = round2(totalHundreds * ratePerHundred);

  return {
    items,
    totalQty: round2(totalQty),
    totalFeet: finalFeet,
    totalHundreds,
    totalAmount,
  };
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function calculateLabourWage(params: {
  dailyWage: number;
  scheduledHours: number;
  actualStart: string;
  actualEnd: string;
  overtimeRatePerHour?: number; // 0 = use hourlyRate
  status: 'present' | 'partial' | 'absent';
}): Pick<
  LabourEntry,
  | 'crossesMidnight'
  | 'totalMinutes'
  | 'scheduledMinutes'
  | 'regularMinutes'
  | 'overtimeMinutes'
  | 'dailyWageSnapshot'
  | 'hourlyRateSnapshot'
  | 'overtimeRateSnapshot'
  | 'regularWage'
  | 'overtimeWage'
  | 'amount'
> {
  const scheduledMinutes = Math.max(1, Math.round(params.scheduledHours * 60));
  const dailyWageSnapshot = round2(Math.max(0, params.dailyWage));
  const hourlyRateSnapshot = round2(dailyWageSnapshot / (scheduledMinutes / 60));
  const overtimeRateSnapshot =
    params.overtimeRatePerHour && params.overtimeRatePerHour > 0
      ? round2(params.overtimeRatePerHour)
      : hourlyRateSnapshot;

  if (params.status === 'absent') {
    return {
      crossesMidnight: false,
      totalMinutes: 0,
      scheduledMinutes,
      regularMinutes: 0,
      overtimeMinutes: 0,
      dailyWageSnapshot,
      hourlyRateSnapshot,
      overtimeRateSnapshot,
      regularWage: 0,
      overtimeWage: 0,
      amount: 0,
    };
  }

  const startMin = parseTimeToMinutes(params.actualStart);
  const endMin = parseTimeToMinutes(params.actualEnd);
  let crossesMidnight = false;
  let totalMinutes = endMin - startMin;

  if (totalMinutes < 0) {
    crossesMidnight = true;
    totalMinutes = 24 * 60 - startMin + endMin;
  }

  totalMinutes = Math.max(0, totalMinutes);
  const regularMinutes = Math.min(totalMinutes, scheduledMinutes);
  const overtimeMinutes = Math.max(0, totalMinutes - scheduledMinutes);

  // Formula: (workMinutes / scheduledMinutes) * dailyWage
  const regularWage = round2((regularMinutes / scheduledMinutes) * dailyWageSnapshot);
  const overtimeWage = round2((overtimeMinutes / 60) * overtimeRateSnapshot);
  const amount = round2(regularWage + overtimeWage);

  return {
    crossesMidnight,
    totalMinutes,
    scheduledMinutes,
    regularMinutes,
    overtimeMinutes,
    dailyWageSnapshot,
    hourlyRateSnapshot,
    overtimeRateSnapshot,
    regularWage,
    overtimeWage,
    amount,
  };
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('03')) return `92${digits.slice(1)}`;
  if (digits.startsWith('92')) return digits;
  return digits;
}

export function openWhatsAppShare(phone: string, text: string): void {
  const cleanPhone = normalizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(text);
  const url = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], {type: mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getRangeDates(period: 'today' | 'week' | 'month' | 'year' | 'all'): {
  from: string;
  to: string;
} {
  const now = new Date();
  const to = todayISO();
  if (period === 'all') return {from: '1970-01-01', to: '2999-12-31'};
  if (period === 'today') return {from: to, to};
  if (period === 'week') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    const y = start.getFullYear();
    const m = String(start.getMonth() + 1).padStart(2, '0');
    const d = String(start.getDate()).padStart(2, '0');
    return {from: `${y}-${m}-${d}`, to};
  }
  if (period === 'month') {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return {from: `${y}-${m}-01`, to};
  }
  return {from: `${now.getFullYear()}-01-01`, to};
}

export function isDateInRange(dateStr: string, from: string, to: string): boolean {
  const d = (dateStr || '').slice(0, 10);
  if (!d) return false;
  return (!from || d >= from) && (!to || d <= to);
}
