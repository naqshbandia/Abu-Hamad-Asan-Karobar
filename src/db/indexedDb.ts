import type {
  AppDatabaseSnapshot,
  AuditLogEntry,
  BusinessSettings,
  ChakBill,
  ChakPayment,
  Customer,
  LabourEntry,
  LabourWorker,
  LedgerEntry,
  PieceEntry,
} from '../types/business';
import {escapeCsvCell, generateId} from '../utils/format';

const DB_NAME = 'abuhamad_asaan_karobar_db';
const DB_VERSION = 1;

export const DEFAULT_SETTINGS: BusinessSettings = {
  id: 'main',
  shopName: 'ابوحماد آسان کاروبار',
  ownerName: 'ابوحماد',
  phone: '',
  address: 'پاکستان',
  tagline: 'چک میکنگ، مزدوری اور مکمل کاروباری کھاتہ سسٹم',
  logoDataUrl: '',
  chakRatePerHundred: 70,
  fiveRate: 5,
  tenRate: 10,
  defaultDailyWage: 1200,
  defaultWorkHours: 8,
  defaultStartTime: '08:00',
  defaultEndTime: '16:00',
  defaultOvertimeRate: 0,
  currency: 'PKR',
  dateFormat: 'dd-mm-yyyy',
  billPrefix: 'AH',
  nextBillSeq: 1001,
  nextCustomerSeq: 101,
  receiptFooterNote: 'شکریہ! آپ کے اعتماد کا دل سے شکر گزار۔',
  paperSize: 'A4',
  printerNote: 'A4 پورٹریٹ، 100% اسکیل پر پرنٹ کریں۔',
  lastBackupAt: null,
};

const STORES = {
  customers: 'customers',
  ledgerEntries: 'ledgerEntries',
  chakBills: 'chakBills',
  chakPayments: 'chakPayments',
  pieceEntries: 'pieceEntries',
  labourWorkers: 'labourWorkers',
  labourEntries: 'labourEntries',
  settings: 'settings',
  auditLogs: 'auditLogs',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains(STORES.customers)) {
        const s = db.createObjectStore(STORES.customers, {keyPath: 'id'});
        s.createIndex('by_phone', 'phone', {unique: false});
        s.createIndex('by_name', 'name', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORES.ledgerEntries)) {
        const s = db.createObjectStore(STORES.ledgerEntries, {keyPath: 'id'});
        s.createIndex('by_customer', 'customerId', {unique: false});
        s.createIndex('by_date', 'date', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORES.chakBills)) {
        const s = db.createObjectStore(STORES.chakBills, {keyPath: 'id'});
        s.createIndex('by_customer', 'customerId', {unique: false});
        s.createIndex('by_date', 'date', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORES.chakPayments)) {
        const s = db.createObjectStore(STORES.chakPayments, {keyPath: 'id'});
        s.createIndex('by_customer', 'customerId', {unique: false});
        s.createIndex('by_date', 'date', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORES.pieceEntries)) {
        const s = db.createObjectStore(STORES.pieceEntries, {keyPath: 'id'});
        s.createIndex('by_customer', 'customerId', {unique: false});
        s.createIndex('by_bucket', 'bucket', {unique: false});
        s.createIndex('by_date', 'date', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORES.labourWorkers)) {
        const s = db.createObjectStore(STORES.labourWorkers, {keyPath: 'id'});
        s.createIndex('by_customer', 'customerId', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORES.labourEntries)) {
        const s = db.createObjectStore(STORES.labourEntries, {keyPath: 'id'});
        s.createIndex('by_worker', 'workerId', {unique: false});
        s.createIndex('by_customer', 'customerId', {unique: false});
        s.createIndex('by_date', 'date', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORES.auditLogs)) {
        const s = db.createObjectStore(STORES.auditLogs, {keyPath: 'id'});
        s.createIndex('by_timestamp', 'timestamp', {unique: false});
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('IndexedDB کھلنے میں مسئلہ پیش آیا۔'));
    };
  });

  return dbPromise;
}

async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function getByKey<T>(storeName: StoreName, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: StoreName, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function addAuditLog(
  action: AuditLogEntry['action'],
  entityType: string,
  entityId: string,
  summary: string,
  details?: string
): Promise<AuditLogEntry> {
  const entry: AuditLogEntry = {
    id: generateId('LOG'),
    timestamp: new Date().toISOString(),
    action,
    entityType,
    entityId,
    summary,
    details,
  };
  await putInStore(STORES.auditLogs, entry);
  return entry;
}

export async function loadAllData(): Promise<{
  customers: Customer[];
  ledgerEntries: LedgerEntry[];
  chakBills: ChakBill[];
  chakPayments: ChakPayment[];
  pieceEntries: PieceEntry[];
  labourWorkers: LabourWorker[];
  labourEntries: LabourEntry[];
  settings: BusinessSettings;
  auditLogs: AuditLogEntry[];
}> {
  const [
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    pieceEntries,
    labourWorkers,
    labourEntries,
    savedSettings,
    auditLogs,
  ] = await Promise.all([
    getAllFromStore<Customer>(STORES.customers),
    getAllFromStore<LedgerEntry>(STORES.ledgerEntries),
    getAllFromStore<ChakBill>(STORES.chakBills),
    getAllFromStore<ChakPayment>(STORES.chakPayments),
    getAllFromStore<PieceEntry>(STORES.pieceEntries),
    getAllFromStore<LabourWorker>(STORES.labourWorkers),
    getAllFromStore<LabourEntry>(STORES.labourEntries),
    getByKey<BusinessSettings>(STORES.settings, 'main'),
    getAllFromStore<AuditLogEntry>(STORES.auditLogs),
  ]);

  const settings: BusinessSettings = {...DEFAULT_SETTINGS, ...(savedSettings ?? {})};
  if (!savedSettings) {
    await putInStore(STORES.settings, settings);
  }

  return {
    customers: customers.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    ledgerEntries: ledgerEntries.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    chakBills: chakBills.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    chakPayments: chakPayments.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    pieceEntries: pieceEntries.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    labourWorkers: labourWorkers.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    labourEntries: labourEntries.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    settings,
    auditLogs: auditLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 500),
  };
}

export const dbApi = {
  putCustomer: (c: Customer) => putInStore(STORES.customers, c),
  deleteCustomer: (id: string) => deleteFromStore(STORES.customers, id),

  putLedgerEntry: (e: LedgerEntry) => putInStore(STORES.ledgerEntries, e),
  deleteLedgerEntry: (id: string) => deleteFromStore(STORES.ledgerEntries, id),

  putChakBill: (b: ChakBill) => putInStore(STORES.chakBills, b),
  deleteChakBill: (id: string) => deleteFromStore(STORES.chakBills, id),

  putChakPayment: (p: ChakPayment) => putInStore(STORES.chakPayments, p),
  deleteChakPayment: (id: string) => deleteFromStore(STORES.chakPayments, id),

  putPieceEntry: (p: PieceEntry) => putInStore(STORES.pieceEntries, p),
  deletePieceEntry: (id: string) => deleteFromStore(STORES.pieceEntries, id),

  putLabourWorker: (w: LabourWorker) => putInStore(STORES.labourWorkers, w),
  deleteLabourWorker: (id: string) => deleteFromStore(STORES.labourWorkers, id),

  putLabourEntry: (e: LabourEntry) => putInStore(STORES.labourEntries, e),
  deleteLabourEntry: (id: string) => deleteFromStore(STORES.labourEntries, id),

  putSettings: (s: BusinessSettings) => putInStore(STORES.settings, s),
};

export async function createFullBackupSnapshot(): Promise<AppDatabaseSnapshot> {
  const data = await loadAllData();
  const now = new Date().toISOString();
  const updatedSettings: BusinessSettings = {...data.settings, lastBackupAt: now};
  await putInStore(STORES.settings, updatedSettings);
  await addAuditLog('export', 'backup', 'main', 'مکمل JSON بیک اپ بنایا گیا');

  return {
    version: 1,
    exportedAt: now,
    appName: 'AbuHamad Asaan Karobar',
    customers: data.customers,
    ledgerEntries: data.ledgerEntries,
    chakBills: data.chakBills,
    chakPayments: data.chakPayments,
    pieceEntries: data.pieceEntries,
    labourWorkers: data.labourWorkers,
    labourEntries: data.labourEntries,
    settings: updatedSettings,
    auditLogs: data.auditLogs,
  };
}

export function validateBackupSnapshot(raw: unknown): AppDatabaseSnapshot {
  if (!raw || typeof raw !== 'object') {
    throw new Error('بیک اپ فائل کا فارمیٹ درست نہیں ہے۔');
  }
  const obj = raw as Record<string, unknown>;
  const mustBeArray = [
    'customers',
    'ledgerEntries',
    'chakBills',
    'chakPayments',
    'pieceEntries',
    'labourWorkers',
    'labourEntries',
  ];
  for (const key of mustBeArray) {
    if (!Array.isArray(obj[key])) {
      throw new Error(`بیک اپ فائل نامکمل ہے: ${key} موجود نہیں۔`);
    }
  }
  if (!obj.settings || typeof obj.settings !== 'object') {
    throw new Error('بیک اپ فائل میں سیٹنگز موجود نہیں ہیں۔');
  }

  return {
    version: Number(obj.version) || 1,
    exportedAt: String(obj.exportedAt || new Date().toISOString()),
    appName: String(obj.appName || 'AbuHamad Asaan Karobar'),
    customers: obj.customers as Customer[],
    ledgerEntries: obj.ledgerEntries as LedgerEntry[],
    chakBills: obj.chakBills as ChakBill[],
    chakPayments: obj.chakPayments as ChakPayment[],
    pieceEntries: obj.pieceEntries as PieceEntry[],
    labourWorkers: obj.labourWorkers as LabourWorker[],
    labourEntries: obj.labourEntries as LabourEntry[],
    settings: {...DEFAULT_SETTINGS, ...(obj.settings as Partial<BusinessSettings>)},
    auditLogs: Array.isArray(obj.auditLogs) ? (obj.auditLogs as AuditLogEntry[]) : [],
  };
}

export async function restoreFullBackupSnapshot(snapshot: AppDatabaseSnapshot): Promise<void> {
  const db = await openDB();
  const storeNames = Object.values(STORES);

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');

    for (const s of storeNames) {
      tx.objectStore(s).clear();
    }

    for (const c of snapshot.customers) tx.objectStore(STORES.customers).put(c);
    for (const e of snapshot.ledgerEntries) tx.objectStore(STORES.ledgerEntries).put(e);
    for (const b of snapshot.chakBills) tx.objectStore(STORES.chakBills).put(b);
    for (const p of snapshot.chakPayments) tx.objectStore(STORES.chakPayments).put(p);
    for (const p of snapshot.pieceEntries) tx.objectStore(STORES.pieceEntries).put(p);
    for (const w of snapshot.labourWorkers) tx.objectStore(STORES.labourWorkers).put(w);
    for (const e of snapshot.labourEntries) tx.objectStore(STORES.labourEntries).put(e);
    tx.objectStore(STORES.settings).put({...DEFAULT_SETTINGS, ...snapshot.settings, id: 'main'});
    for (const l of snapshot.auditLogs) tx.objectStore(STORES.auditLogs).put(l);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('بیک اپ بحال کرنے میں خرابی ہوئی۔'));
  });

  await addAuditLog(
    'restore',
    'backup',
    'main',
    `بیک اپ بحال کیا گیا (${snapshot.customers.length} کسٹمرز)`
  );
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export function buildAllTransactionsCsv(data: {
  customers: Customer[];
  ledgerEntries: LedgerEntry[];
  chakBills: ChakBill[];
  chakPayments: ChakPayment[];
  pieceEntries: PieceEntry[];
  labourEntries: LabourEntry[];
}): string {
  const cMap = new Map(data.customers.map((c) => [c.id, c]));
  const rows: string[][] = [
    ['شعبہ', 'تاریخ', 'کسٹمر کوڈ', 'کسٹمر نام', 'موبائل', 'قسم', 'تعداد / فٹ', 'ریٹ', 'رقم (PKR)', 'تفصیل'],
  ];

  for (const e of data.ledgerEntries) {
    const c = cMap.get(e.customerId);
    rows.push([
      'کسٹمر کھاتہ',
      e.date,
      c?.code ?? '',
      c?.name ?? '',
      c?.phone ?? '',
      e.type,
      '',
      '',
      String(e.amount),
      e.description,
    ]);
  }
  for (const b of data.chakBills) {
    const c = cMap.get(b.customerId);
    rows.push([
      'چک کیلکولیٹر',
      b.date,
      c?.code ?? '',
      c?.name ?? '',
      c?.phone ?? '',
      b.chakType,
      `${b.totalFeet} فٹ (${b.totalHundreds} سینکڑے)`,
      String(b.ratePerHundred),
      String(b.totalAmount),
      `${b.billNumber} - ${b.title}`,
    ]);
  }
  for (const p of data.chakPayments) {
    const c = cMap.get(p.customerId);
    rows.push([
      'چک وصولی',
      p.date,
      c?.code ?? '',
      c?.name ?? '',
      c?.phone ?? '',
      'وصولی',
      '',
      '',
      String(p.amount),
      p.description,
    ]);
  }
  for (const p of data.pieceEntries) {
    const c = cMap.get(p.customerId);
    rows.push([
      p.bucket === 'five' ? '5 روپے والا حساب' : '10 روپے والا حساب',
      p.date,
      c?.code ?? '',
      c?.name ?? '',
      c?.phone ?? '',
      p.kind === 'work' ? 'کام' : 'وصولی',
      p.kind === 'work' ? String(p.qty) : '',
      p.kind === 'work' ? String(p.unitRate) : '',
      String(p.amount),
      p.description,
    ]);
  }
  for (const l of data.labourEntries) {
    const c = cMap.get(l.customerId);
    rows.push([
      'دیہاڑی دار مزدوری',
      l.date,
      c?.code ?? '',
      c?.name ?? '',
      c?.phone ?? '',
      l.kind === 'attendance' ? `حاضری (${l.status ?? 'present'})` : 'وصولی',
      l.kind === 'attendance' ? `${l.totalMinutes ?? 0} منٹ` : '',
      l.kind === 'attendance' ? String(l.hourlyRateSnapshot ?? '') : '',
      String(l.amount),
      l.description,
    ]);
  }

  // Add UTF-8 BOM so Excel displays Urdu properly
  return '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}
