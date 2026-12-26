import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type FieldValue,
  type Timestamp,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../firebase';
import {DEFAULT_SETTINGS} from '../db/indexedDb';
import type {
  AppDatabaseSnapshot,
  BusinessSettings,
  ChakBill,
  ChakPayment,
  Customer,
  LabourEntry,
  LabourWorker,
  LedgerEntry,
  PageKey,
  PieceEntry,
} from '../types/business';

export interface CloudBackupSummary {
  totalCustomers: number;
  totalRecords: number;
  lastBackupAt: string | null;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function safeId(raw: string): string | null {
  const cleaned = (raw || '').trim();
  return VALID_ID_RE.test(cleaned) ? cleaned : null;
}

function clip(val: unknown, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

function nonNeg(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, 1_000_000_000);
}

function boundedNum(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-1_000_000_000, Math.min(n, 1_000_000_000));
}

function tsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

async function readExistingCreatedAt(
  uid: string,
  subcollection: string
): Promise<Map<string, Timestamp | FieldValue>> {
  const path = `users/${uid}/${subcollection}`;
  const map = new Map<string, Timestamp | FieldValue>();
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(1000))
    );
    for (const d of snap.docs) {
      const data = d.data();
      if (data.createdAt) {
        map.set(d.id, data.createdAt as Timestamp);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
  return map;
}

export async function fetchCloudSummary(uid: string): Promise<CloudBackupSummary | null> {
  const path = `users/${uid}/metaSummary/summary`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'metaSummary', 'summary'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      totalCustomers: Number(data.totalCustomers) || 0,
      totalRecords: Number(data.totalRecords) || 0,
      lastBackupAt: data.lastBackupAt ? tsToIso(data.lastBackupAt) : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

interface PendingWrite {
  ref: ReturnType<typeof doc>;
  data: Record<string, unknown>;
}

async function commitInChunks(writes: PendingWrite[]): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < writes.length; i += CHUNK_SIZE) {
    const chunk = writes.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const w of chunk) {
      batch.set(w.ref, w.data);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, chunk[0]?.ref.path ?? null);
    }
  }
}

/**
 * Uploads all structured business records from IndexedDB into the signed-in user's
 * strictly owner-isolated Firestore backup collections. Excludes large base64 images
 * (bill photos and custom logo) so every document remains fast and safely under 1MB.
 */
export async function uploadCloudBackup(
  uid: string,
  snapshot: AppDatabaseSnapshot
): Promise<CloudBackupSummary> {
  const [
    metaExisting,
    settingsExisting,
    customersExisting,
    ledgerExisting,
    chakBillsExisting,
    chakPaymentsExisting,
    pieceExisting,
    workersExisting,
    labourExisting,
  ] = await Promise.all([
    readExistingCreatedAt(uid, 'metaSummary'),
    readExistingCreatedAt(uid, 'businessSettings'),
    readExistingCreatedAt(uid, 'customers'),
    readExistingCreatedAt(uid, 'ledgerEntries'),
    readExistingCreatedAt(uid, 'chakBills'),
    readExistingCreatedAt(uid, 'chakPayments'),
    readExistingCreatedAt(uid, 'pieceEntries'),
    readExistingCreatedAt(uid, 'labourWorkers'),
    readExistingCreatedAt(uid, 'labourEntries'),
  ]);

  const writes: PendingWrite[] = [];

  // 1. Settings (excluding logoDataUrl)
  const s = snapshot.settings;
  writes.push({
    ref: doc(db, 'users', uid, 'businessSettings', 'main'),
    data: {
      ownerId: uid,
      id: 'main',
      shopName: clip(s.shopName, 160),
      ownerName: clip(s.ownerName, 160),
      phone: clip(s.phone, 40),
      address: clip(s.address, 300),
      tagline: clip(s.tagline, 200),
      chakRatePerHundred: nonNeg(s.chakRatePerHundred),
      fiveRate: nonNeg(s.fiveRate),
      tenRate: nonNeg(s.tenRate),
      defaultDailyWage: nonNeg(s.defaultDailyWage),
      defaultWorkHours: nonNeg(s.defaultWorkHours),
      defaultStartTime: clip(s.defaultStartTime, 10),
      defaultEndTime: clip(s.defaultEndTime, 10),
      defaultOvertimeRate: nonNeg(s.defaultOvertimeRate),
      currency: 'PKR',
      dateFormat: s.dateFormat === 'yyyy-mm-dd' ? 'yyyy-mm-dd' : 'dd-mm-yyyy',
      billPrefix: clip(s.billPrefix, 16),
      nextBillSeq: nonNeg(s.nextBillSeq),
      nextCustomerSeq: nonNeg(s.nextCustomerSeq),
      receiptFooterNote: clip(s.receiptFooterNote, 300),
      paperSize: 'A4',
      printerNote: clip(s.printerNote, 200),
      createdAt: settingsExisting.get('main') ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  });

  // 2. Customers
  let customerCount = 0;
  for (const c of snapshot.customers) {
    const id = safeId(c.id);
    if (!id) continue;
    customerCount += 1;
    writes.push({
      ref: doc(db, 'users', uid, 'customers', id),
      data: {
        ownerId: uid,
        id,
        code: clip(c.code, 40),
        name: clip(c.name || c.code || 'کسٹمر', 160),
        phone: clip(c.phone, 40),
        address: clip(c.address, 300),
        notes: clip(c.notes, 500),
        folders: (c.folders ?? []).slice(0, 10).map((f) => clip(f, 32)),
        clientCreatedAt: clip(c.createdAt, 64),
        clientUpdatedAt: clip(c.updatedAt, 64),
        createdAt: customersExisting.get(id) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  let recordCount = 0;

  // 3. Ledger Entries (excluding large base64 billImageDataUrl)
  for (const e of snapshot.ledgerEntries) {
    const id = safeId(e.id);
    const customerId = safeId(e.customerId);
    if (!id || !customerId) continue;
    recordCount += 1;
    const validType =
      e.type === 'opening' || e.type === 'credit' || e.type === 'paid' || e.type === 'received'
        ? e.type
        : 'credit';
    writes.push({
      ref: doc(db, 'users', uid, 'ledgerEntries', id),
      data: {
        ownerId: uid,
        id,
        customerId,
        date: clip(e.date, 20),
        timestamp: clip(e.timestamp, 64),
        type: validType,
        amount: nonNeg(e.amount),
        description: clip(e.description, 500),
        referenceNo: clip(e.referenceNo, 80),
        clientCreatedAt: clip(e.createdAt, 64),
        clientUpdatedAt: clip(e.updatedAt, 64),
        createdAt: ledgerExisting.get(id) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  // 4. Chak Bills
  for (const b of snapshot.chakBills) {
    const id = safeId(b.id);
    const customerId = safeId(b.customerId);
    if (!id || !customerId) continue;
    recordCount += 1;
    writes.push({
      ref: doc(db, 'users', uid, 'chakBills', id),
      data: {
        ownerId: uid,
        id,
        billNumber: clip(b.billNumber, 64),
        customerId,
        date: clip(b.date, 20),
        timestamp: clip(b.timestamp, 64),
        chakType: clip(b.chakType, 40),
        title: clip(b.title, 160),
        ratePerHundred: nonNeg(b.ratePerHundred),
        items: (b.items ?? []).slice(0, 100).map((it) => ({
          size: nonNeg(it.size),
          cutting: nonNeg(it.cutting),
          qty: nonNeg(it.qty),
          totalFeet: nonNeg(it.totalFeet),
          hundreds: nonNeg(it.hundreds),
          amount: nonNeg(it.amount),
        })),
        totalQty: nonNeg(b.totalQty),
        totalFeet: nonNeg(b.totalFeet),
        totalHundreds: nonNeg(b.totalHundreds),
        totalAmount: nonNeg(b.totalAmount),
        notes: clip(b.notes, 500),
        clientCreatedAt: clip(b.createdAt, 64),
        clientUpdatedAt: clip(b.updatedAt, 64),
        createdAt: chakBillsExisting.get(id) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  // 5. Chak Payments
  for (const p of snapshot.chakPayments) {
    const id = safeId(p.id);
    const customerId = safeId(p.customerId);
    if (!id || !customerId) continue;
    recordCount += 1;
    writes.push({
      ref: doc(db, 'users', uid, 'chakPayments', id),
      data: {
        ownerId: uid,
        id,
        customerId,
        chakBillId: clip(p.chakBillId, 128),
        date: clip(p.date, 20),
        timestamp: clip(p.timestamp, 64),
        amount: nonNeg(p.amount),
        description: clip(p.description, 500),
        clientCreatedAt: clip(p.createdAt, 64),
        clientUpdatedAt: clip(p.updatedAt, 64),
        createdAt: chakPaymentsExisting.get(id) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  // 6. Piece Entries
  for (const p of snapshot.pieceEntries) {
    const id = safeId(p.id);
    const customerId = safeId(p.customerId);
    if (!id || !customerId) continue;
    recordCount += 1;
    writes.push({
      ref: doc(db, 'users', uid, 'pieceEntries', id),
      data: {
        ownerId: uid,
        id,
        bucket: p.bucket === 'five' ? 'five' : 'ten',
        customerId,
        date: clip(p.date, 20),
        timestamp: clip(p.timestamp, 64),
        kind: p.kind === 'payment' ? 'payment' : 'work',
        qty: nonNeg(p.qty),
        unitRate: nonNeg(p.unitRate),
        amount: nonNeg(p.amount),
        description: clip(p.description, 500),
        clientCreatedAt: clip(p.createdAt, 64),
        clientUpdatedAt: clip(p.updatedAt, 64),
        createdAt: pieceExisting.get(id) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  // 7. Labour Workers
  for (const w of snapshot.labourWorkers) {
    const id = safeId(w.id);
    const customerId = safeId(w.customerId);
    if (!id || !customerId) continue;
    writes.push({
      ref: doc(db, 'users', uid, 'labourWorkers', id),
      data: {
        ownerId: uid,
        id,
        customerId,
        workType: clip(w.workType, 120),
        dailyWage: nonNeg(w.dailyWage),
        scheduledHours: nonNeg(w.scheduledHours),
        scheduledStart: clip(w.scheduledStart, 16),
        scheduledEnd: clip(w.scheduledEnd, 16),
        overtimeRatePerHour: nonNeg(w.overtimeRatePerHour),
        active: Boolean(w.active),
        clientCreatedAt: clip(w.createdAt, 64),
        clientUpdatedAt: clip(w.updatedAt, 64),
        createdAt: workersExisting.get(id) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  // 8. Labour Entries
  for (const l of snapshot.labourEntries) {
    const id = safeId(l.id);
    const workerId = safeId(l.workerId);
    const customerId = safeId(l.customerId);
    if (!id || !workerId || !customerId) continue;
    recordCount += 1;
    writes.push({
      ref: doc(db, 'users', uid, 'labourEntries', id),
      data: {
        ownerId: uid,
        id,
        workerId,
        customerId,
        date: clip(l.date, 20),
        timestamp: clip(l.timestamp, 64),
        kind: l.kind === 'payment' ? 'payment' : 'attendance',
        status: clip(l.status ?? '', 20),
        actualStart: clip(l.actualStart ?? '', 16),
        actualEnd: clip(l.actualEnd ?? '', 16),
        crossesMidnight: Boolean(l.crossesMidnight),
        totalMinutes: boundedNum(l.totalMinutes),
        scheduledMinutes: boundedNum(l.scheduledMinutes),
        regularMinutes: boundedNum(l.regularMinutes),
        overtimeMinutes: boundedNum(l.overtimeMinutes),
        dailyWageSnapshot: nonNeg(l.dailyWageSnapshot),
        hourlyRateSnapshot: nonNeg(l.hourlyRateSnapshot),
        overtimeRateSnapshot: nonNeg(l.overtimeRateSnapshot),
        regularWage: nonNeg(l.regularWage),
        overtimeWage: nonNeg(l.overtimeWage),
        amount: nonNeg(l.amount),
        description: clip(l.description, 500),
        contractorName: clip(l.contractorName ?? '', 160),
        location: clip(l.location ?? '', 240),
        linkedPaymentId: clip(l.linkedPaymentId ?? '', 128),
        clientCreatedAt: clip(l.createdAt, 64),
        clientUpdatedAt: clip(l.updatedAt, 64),
        createdAt: labourExisting.get(id) ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  // 9. Summary Meta
  writes.push({
    ref: doc(db, 'users', uid, 'metaSummary', 'summary'),
    data: {
      ownerId: uid,
      totalCustomers: customerCount,
      totalRecords: recordCount,
      appVersion: snapshot.version || 1,
      lastBackupAt: serverTimestamp(),
      createdAt: metaExisting.get('summary') ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  });

  await commitInChunks(writes);

  return {
    totalCustomers: customerCount,
    totalRecords: recordCount,
    lastBackupAt: new Date().toISOString(),
  };
}

/**
 * Downloads the signed-in user's complete cloud backup and converts it into an
 * AppDatabaseSnapshot ready for IndexedDB restoration. Preserves any local logo
 * and bill photos already present on this device.
 */
export async function downloadCloudBackup(
  uid: string,
  localLogoDataUrl: string,
  localBillImages: Map<string, string>
): Promise<AppDatabaseSnapshot> {
  const fetchCol = async (sub: string) => {
    const path = `users/${uid}/${sub}`;
    try {
      const snap = await getDocs(
        query(collection(db, path), where('ownerId', '==', uid), limit(1000))
      );
      return snap.docs.map((d) => d.data());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  };

  const [
    settingsRows,
    customerRows,
    ledgerRows,
    chakBillRows,
    chakPaymentRows,
    pieceRows,
    workerRows,
    labourRows,
  ] = await Promise.all([
    fetchCol('businessSettings'),
    fetchCol('customers'),
    fetchCol('ledgerEntries'),
    fetchCol('chakBills'),
    fetchCol('chakPayments'),
    fetchCol('pieceEntries'),
    fetchCol('labourWorkers'),
    fetchCol('labourEntries'),
  ]);

  const rawSettings = settingsRows[0];
  const now = new Date().toISOString();

  const settings: BusinessSettings = rawSettings
    ? {
        ...DEFAULT_SETTINGS,
        id: 'main',
        shopName: String(rawSettings.shopName ?? DEFAULT_SETTINGS.shopName),
        ownerName: String(rawSettings.ownerName ?? ''),
        phone: String(rawSettings.phone ?? ''),
        address: String(rawSettings.address ?? ''),
        tagline: String(rawSettings.tagline ?? DEFAULT_SETTINGS.tagline),
        logoDataUrl: localLogoDataUrl || DEFAULT_SETTINGS.logoDataUrl,
        chakRatePerHundred: Number(rawSettings.chakRatePerHundred) || DEFAULT_SETTINGS.chakRatePerHundred,
        fiveRate: Number(rawSettings.fiveRate) || DEFAULT_SETTINGS.fiveRate,
        tenRate: Number(rawSettings.tenRate) || DEFAULT_SETTINGS.tenRate,
        defaultDailyWage: Number(rawSettings.defaultDailyWage) || DEFAULT_SETTINGS.defaultDailyWage,
        defaultWorkHours: Number(rawSettings.defaultWorkHours) || DEFAULT_SETTINGS.defaultWorkHours,
        defaultStartTime: String(rawSettings.defaultStartTime ?? DEFAULT_SETTINGS.defaultStartTime),
        defaultEndTime: String(rawSettings.defaultEndTime ?? DEFAULT_SETTINGS.defaultEndTime),
        defaultOvertimeRate: Number(rawSettings.defaultOvertimeRate) || 0,
        currency: 'PKR',
        dateFormat: rawSettings.dateFormat === 'yyyy-mm-dd' ? 'yyyy-mm-dd' : 'dd-mm-yyyy',
        billPrefix: String(rawSettings.billPrefix ?? DEFAULT_SETTINGS.billPrefix),
        nextBillSeq: Number(rawSettings.nextBillSeq) || DEFAULT_SETTINGS.nextBillSeq,
        nextCustomerSeq: Number(rawSettings.nextCustomerSeq) || DEFAULT_SETTINGS.nextCustomerSeq,
        receiptFooterNote: String(rawSettings.receiptFooterNote ?? DEFAULT_SETTINGS.receiptFooterNote),
        paperSize: 'A4',
        printerNote: String(rawSettings.printerNote ?? ''),
        lastBackupAt: now,
      }
    : {...DEFAULT_SETTINGS, logoDataUrl: localLogoDataUrl || DEFAULT_SETTINGS.logoDataUrl};

  const customers: Customer[] = customerRows.map((d) => ({
    id: String(d.id),
    code: String(d.code ?? ''),
    name: String(d.name ?? ''),
    phone: String(d.phone ?? ''),
    address: String(d.address ?? ''),
    notes: String(d.notes ?? ''),
    folders: Array.isArray(d.folders) ? (d.folders as PageKey[]) : [],
    createdAt: String(d.clientCreatedAt || now),
    updatedAt: String(d.clientUpdatedAt || now),
  }));

  const ledgerEntries: LedgerEntry[] = ledgerRows.map((d) => {
    const id = String(d.id);
    return {
      id,
      customerId: String(d.customerId),
      date: String(d.date ?? ''),
      timestamp: String(d.timestamp ?? now),
      type: d.type as LedgerEntry['type'],
      amount: Number(d.amount) || 0,
      description: String(d.description ?? ''),
      referenceNo: String(d.referenceNo ?? ''),
      billImageDataUrl: localBillImages.get(id),
      createdAt: String(d.clientCreatedAt || now),
      updatedAt: String(d.clientUpdatedAt || now),
    };
  });

  const chakBills: ChakBill[] = chakBillRows.map((d) => ({
    id: String(d.id),
    billNumber: String(d.billNumber ?? ''),
    customerId: String(d.customerId),
    date: String(d.date ?? ''),
    timestamp: String(d.timestamp ?? now),
    chakType: d.chakType as ChakBill['chakType'],
    title: String(d.title ?? ''),
    ratePerHundred: Number(d.ratePerHundred) || 0,
    items: Array.isArray(d.items) ? (d.items as ChakBill['items']) : [],
    totalQty: Number(d.totalQty) || 0,
    totalFeet: Number(d.totalFeet) || 0,
    totalHundreds: Number(d.totalHundreds) || 0,
    totalAmount: Number(d.totalAmount) || 0,
    notes: String(d.notes ?? ''),
    createdAt: String(d.clientCreatedAt || now),
    updatedAt: String(d.clientUpdatedAt || now),
  }));

  const chakPayments: ChakPayment[] = chakPaymentRows.map((d) => ({
    id: String(d.id),
    customerId: String(d.customerId),
    chakBillId: d.chakBillId ? String(d.chakBillId) : undefined,
    date: String(d.date ?? ''),
    timestamp: String(d.timestamp ?? now),
    amount: Number(d.amount) || 0,
    description: String(d.description ?? ''),
    createdAt: String(d.clientCreatedAt || now),
    updatedAt: String(d.clientUpdatedAt || now),
  }));

  const pieceEntries: PieceEntry[] = pieceRows.map((d) => ({
    id: String(d.id),
    bucket: d.bucket === 'five' ? 'five' : 'ten',
    customerId: String(d.customerId),
    date: String(d.date ?? ''),
    timestamp: String(d.timestamp ?? now),
    kind: d.kind === 'payment' ? 'payment' : 'work',
    qty: Number(d.qty) || 0,
    unitRate: Number(d.unitRate) || 0,
    amount: Number(d.amount) || 0,
    description: String(d.description ?? ''),
    createdAt: String(d.clientCreatedAt || now),
    updatedAt: String(d.clientUpdatedAt || now),
  }));

  const labourWorkers: LabourWorker[] = workerRows.map((d) => ({
    id: String(d.id),
    customerId: String(d.customerId),
    workType: String(d.workType ?? ''),
    dailyWage: Number(d.dailyWage) || 0,
    scheduledHours: Number(d.scheduledHours) || 8,
    scheduledStart: String(d.scheduledStart ?? '08:00'),
    scheduledEnd: String(d.scheduledEnd ?? '16:00'),
    overtimeRatePerHour: Number(d.overtimeRatePerHour) || 0,
    active: Boolean(d.active),
    createdAt: String(d.clientCreatedAt || now),
    updatedAt: String(d.clientUpdatedAt || now),
  }));

  const labourEntries: LabourEntry[] = labourRows.map((d) => ({
    id: String(d.id),
    workerId: String(d.workerId),
    customerId: String(d.customerId),
    date: String(d.date ?? ''),
    timestamp: String(d.timestamp ?? now),
    kind: d.kind === 'payment' ? 'payment' : 'attendance',
    status: d.status ? (String(d.status) as LabourEntry['status']) : undefined,
    actualStart: d.actualStart ? String(d.actualStart) : undefined,
    actualEnd: d.actualEnd ? String(d.actualEnd) : undefined,
    crossesMidnight: Boolean(d.crossesMidnight),
    totalMinutes: Number(d.totalMinutes) || 0,
    scheduledMinutes: Number(d.scheduledMinutes) || 0,
    regularMinutes: Number(d.regularMinutes) || 0,
    overtimeMinutes: Number(d.overtimeMinutes) || 0,
    dailyWageSnapshot: Number(d.dailyWageSnapshot) || 0,
    hourlyRateSnapshot: Number(d.hourlyRateSnapshot) || 0,
    overtimeRateSnapshot: Number(d.overtimeRateSnapshot) || 0,
    regularWage: Number(d.regularWage) || 0,
    overtimeWage: Number(d.overtimeWage) || 0,
    amount: Number(d.amount) || 0,
    description: String(d.description ?? ''),
    contractorName: d.contractorName ? String(d.contractorName) : undefined,
    location: d.location ? String(d.location) : undefined,
    linkedPaymentId: d.linkedPaymentId ? String(d.linkedPaymentId) : undefined,
    createdAt: String(d.clientCreatedAt || now),
    updatedAt: String(d.clientUpdatedAt || now),
  }));

  return {
    version: 1,
    exportedAt: now,
    appName: settings.shopName,
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    pieceEntries,
    labourWorkers,
    labourEntries,
    settings,
    auditLogs: [],
  };
}
