export type PageKey =
  | 'home'
  | 'customers'
  | 'ledger'
  | 'chak'
  | 'five'
  | 'ten'
  | 'labour'
  | 'reports'
  | 'settings';

export type ChakType = 'ناڑی چک' | 'کانا چک' | 'پشاوری چک';

export type LedgerEntryType = 'opening' | 'credit' | 'paid' | 'received';

export type PieceBucket = 'five' | 'ten';

export type AttendanceStatus = 'present' | 'partial' | 'absent';

export type CustomerRole = 'customer' | 'worker' | 'contractor';

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  role?: CustomerRole;
  folders?: PageKey[];
  createdAt: string;
  updatedAt: string;
}

export interface LedgerEntry {
  id: string;
  customerId: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO
  type: LedgerEntryType;
  amount: number;
  description: string;
  referenceNo: string;
  billImageDataUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChakSizeRow {
  size: number;
  cutting: number;
  qty: number;
  totalFeet: number;
  hundreds: number;
  amount: number;
}

export interface ChakBill {
  id: string;
  billNumber: string;
  customerId: string;
  date: string;
  timestamp: string;
  chakType: ChakType;
  title: string;
  ratePerHundred: number; // historical snapshot
  items: ChakSizeRow[];
  totalQty: number;
  totalFeet: number;
  totalHundreds: number;
  totalAmount: number;
  notes: string;
  archived?: boolean;
  archivedCustomerName?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChakPayment {
  id: string;
  customerId: string;
  chakBillId?: string;
  date: string;
  timestamp: string;
  amount: number;
  description: string;
  archived?: boolean;
  archivedCustomerName?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PieceEntry {
  id: string;
  bucket: PieceBucket;
  customerId: string;
  date: string;
  timestamp: string;
  kind: 'work' | 'payment';
  qty: number;
  unitRate: number; // historical snapshot
  amount: number;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface LabourWorker {
  id: string;
  customerId: string;
  workType: string;
  dailyWage: number;
  scheduledHours: number;
  scheduledStart: string; // HH:mm
  scheduledEnd: string; // HH:mm
  overtimeRatePerHour: number; // 0 means auto = hourlyRate
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LabourEntry {
  id: string;
  workerId: string;
  customerId: string;
  date: string;
  timestamp: string;
  kind: 'attendance' | 'payment';
  entrySubtype?: 'time' | 'bundle' | 'opening';
  bundleQty?: number;
  bundleRate?: number;
  status?: AttendanceStatus;
  actualStart?: string;
  actualEnd?: string;
  crossesMidnight?: boolean;
  totalMinutes?: number;
  scheduledMinutes?: number;
  regularMinutes?: number;
  overtimeMinutes?: number;
  dailyWageSnapshot?: number;
  hourlyRateSnapshot?: number;
  overtimeRateSnapshot?: number;
  regularWage?: number;
  overtimeWage?: number;
  amount: number; // earned wage for attendance/bundle, cash received for payment
  description: string;
  contractorName?: string;
  location?: string;
  linkedPaymentId?: string;
  isEdited?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessSettings {
  id: 'main';
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
  tagline: string;
  logoDataUrl: string;
  chakRatePerHundred: number;
  fiveRate: number;
  tenRate: number;
  defaultDailyWage: number;
  defaultWorkHours: number;
  defaultStartTime: string;
  defaultEndTime: string;
  defaultOvertimeRate: number; // 0 = use worker hourly rate
  currency: 'PKR';
  dateFormat: 'dd-mm-yyyy' | 'yyyy-mm-dd';
  billPrefix: string;
  nextBillSeq: number;
  nextCustomerSeq: number;
  receiptFooterNote: string;
  paperSize: 'A4';
  printerNote: string;
  lastBackupAt: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: 'create' | 'update' | 'delete' | 'restore' | 'settings' | 'export';
  entityType: string;
  entityId: string;
  summary: string;
  details?: string;
}

export interface AppDatabaseSnapshot {
  version: number;
  exportedAt: string;
  appName: string;
  customers: Customer[];
  ledgerEntries: LedgerEntry[];
  chakBills: ChakBill[];
  chakPayments: ChakPayment[];
  pieceEntries: PieceEntry[];
  labourWorkers: LabourWorker[];
  labourEntries: LabourEntry[];
  settings: BusinessSettings;
  auditLogs: AuditLogEntry[];
}
