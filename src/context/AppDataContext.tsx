import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {
  addAuditLog,
  dbApi,
  DEFAULT_SETTINGS,
  loadAllData,
  requestPersistentStorage,
  restoreFullBackupSnapshot,
} from '../db/indexedDb';
import type {
  AppDatabaseSnapshot,
  AuditLogEntry,
  BusinessSettings,
  ChakBill,
  ChakPayment,
  Customer,
  CustomerRole,
  LabourEntry,
  LabourWorker,
  LedgerEntry,
  PageKey,
  PieceBucket,
  PieceEntry,
} from '../types/business';
import {generateId, round2, todayISO} from '../utils/format';
import {getActiveLanguage} from '../i18n/LanguageContext';

const lt = (ur: string, en: string) => (getActiveLanguage() === 'en' ? en : ur);

export interface CustomerBalances {
  ledgerOpening: number;
  ledgerCredit: number;
  ledgerPaid: number;
  ledgerReceived: number;
  ledgerBalance: number;
  chakTotal: number;
  chakReceived: number;
  chakBalance: number;
  chakBillCount: number;
  fiveTotalQty: number;
  fiveTotal: number;
  fiveReceived: number;
  fiveBalance: number;
  tenTotalQty: number;
  tenTotal: number;
  tenReceived: number;
  tenBalance: number;
  labourDays: number;
  labourMinutes: number;
  labourTotal: number;
  labourReceived: number;
  labourBalance: number;
  /** Total customer receivable (Ledger + Chak + 5PKR + 10PKR) */
  totalCustomerReceivable: number;
  /** Net balance across customer modules (without mixing worker payroll liability) */
  totalCustomerReceived: number;
  totalCustomerGross: number;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface AppDataContextValue {
  loading: boolean;
  customers: Customer[];
  ledgerEntries: LedgerEntry[];
  chakBills: ChakBill[];
  chakPayments: ChakPayment[];
  pieceEntries: PieceEntry[];
  labourWorkers: LabourWorker[];
  labourEntries: LabourEntry[];
  settings: BusinessSettings;
  auditLogs: AuditLogEntry[];
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  refreshAll: () => Promise<void>;

  getCustomerById: (id: string) => Customer | undefined;
  getCustomerBalances: (customerId: string) => CustomerBalances;

  saveCustomer: (input: {
    id?: string;
    name: string;
    phone: string;
    address?: string;
    notes?: string;
    role?: CustomerRole;
    folderKey?: PageKey;
  }) => Promise<Customer>;
  saveCustomersBulk: (
    items: Array<{name: string; phone: string}>,
    folderKey?: PageKey
  ) => Promise<Customer[]>;
  assignCustomerToFolder: (customerId: string, folderKey: PageKey) => Promise<void>;
  removeCustomerFromLedger: (customerId: string) => Promise<void>;
  removeCustomerFromChak: (customerId: string) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;

  saveLedgerEntry: (input: Omit<LedgerEntry, 'id' | 'createdAt' | 'updatedAt' | 'timestamp'> & {id?: string}) => Promise<LedgerEntry>;
  deleteLedgerEntry: (id: string) => Promise<void>;

  saveChakBill: (input: Omit<ChakBill, 'id' | 'billNumber' | 'createdAt' | 'updatedAt' | 'timestamp'> & {id?: string; billNumber?: string}) => Promise<ChakBill>;
  deleteChakBill: (id: string) => Promise<void>;

  saveChakPayment: (input: Omit<ChakPayment, 'id' | 'createdAt' | 'updatedAt' | 'timestamp'> & {id?: string}) => Promise<ChakPayment>;
  deleteChakPayment: (id: string) => Promise<void>;

  savePieceEntry: (input: Omit<PieceEntry, 'id' | 'createdAt' | 'updatedAt' | 'timestamp'> & {id?: string}) => Promise<PieceEntry>;
  deletePieceEntry: (id: string) => Promise<void>;

  saveLabourWorker: (input: Omit<LabourWorker, 'id' | 'createdAt' | 'updatedAt'> & {id?: string}) => Promise<LabourWorker>;
  deleteLabourWorker: (id: string) => Promise<void>;

  saveLabourEntry: (input: Omit<LabourEntry, 'id' | 'createdAt' | 'updatedAt' | 'timestamp'> & {id?: string}) => Promise<LabourEntry>;
  deleteLabourEntry: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<BusinessSettings>) => Promise<BusinessSettings>;
  restoreBackup: (snapshot: AppDatabaseSnapshot) => Promise<void>;
  getPieceEntriesByBucket: (bucket: PieceBucket) => PieceEntry[];
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export const AppDataProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [chakBills, setChakBills] = useState<ChakBill[]>([]);
  const [chakPayments, setChakPayments] = useState<ChakPayment[]>([]);
  const [pieceEntries, setPieceEntries] = useState<PieceEntry[]>([]);
  const [labourWorkers, setLabourWorkers] = useState<LabourWorker[]>([]);
  const [labourEntries, setLabourEntries] = useState<LabourEntry[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = generateId('T');
    setToasts((prev) => [...prev.slice(-3), {id, text, tone}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const data = await loadAllData();
      setCustomers(data.customers);
      setLedgerEntries(data.ledgerEntries);
      setChakBills(data.chakBills);
      setChakPayments(data.chakPayments);
      setPieceEntries(data.pieceEntries);
      setLabourWorkers(data.labourWorkers);
      setLabourEntries(data.labourEntries);
      setSettings(data.settings);
      setAuditLogs(data.auditLogs);
    } catch {
      notify(lt('ڈیٹا بیس لوڈ کرنے میں مسئلہ پیش آیا۔', 'Failed to load database.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    requestPersistentStorage();
    refreshAll();
  }, [refreshAll]);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const getCustomerById = useCallback((id: string) => customerMap.get(id), [customerMap]);

  const getCustomerBalances = useCallback(
    (customerId: string): CustomerBalances => {
      let ledgerOpening = 0;
      let ledgerCredit = 0;
      let ledgerPaid = 0;
      let ledgerReceived = 0;
      for (const e of ledgerEntries) {
        if (e.customerId !== customerId) continue;
        if (e.type === 'opening') ledgerOpening += e.amount;
        else if (e.type === 'credit') ledgerCredit += e.amount;
        else if (e.type === 'paid') ledgerPaid += e.amount;
        else if (e.type === 'received') ledgerReceived += e.amount;
      }
      const ledgerBalance = round2(ledgerOpening + ledgerCredit + ledgerPaid - ledgerReceived);

      let chakTotal = 0;
      let chakBillCount = 0;
      for (const b of chakBills) {
        if (b.archived || b.customerId !== customerId) continue;
        chakTotal += b.totalAmount;
        chakBillCount += 1;
      }
      let chakReceived = 0;
      for (const p of chakPayments) {
        if (p.archived || p.customerId !== customerId) continue;
        chakReceived += p.amount;
      }
      const chakBalance = round2(chakTotal - chakReceived);

      let fiveTotalQty = 0;
      let fiveTotal = 0;
      let fiveReceived = 0;
      let tenTotalQty = 0;
      let tenTotal = 0;
      let tenReceived = 0;
      for (const p of pieceEntries) {
        if (p.customerId !== customerId) continue;
        if (p.bucket === 'five') {
          if (p.kind === 'work') {
            fiveTotalQty += p.qty;
            fiveTotal += p.amount;
          } else {
            fiveReceived += p.amount;
          }
        } else {
          if (p.kind === 'work') {
            tenTotalQty += p.qty;
            tenTotal += p.amount;
          } else {
            tenReceived += p.amount;
          }
        }
      }
      const fiveBalance = round2(fiveTotal - fiveReceived);
      const tenBalance = round2(tenTotal - tenReceived);

      let labourDays = 0;
      let labourMinutes = 0;
      let labourTotal = 0;
      let labourReceived = 0;
      for (const l of labourEntries) {
        if (l.customerId !== customerId) continue;
        if (l.kind === 'attendance') {
          const isSpecial =
            l.entrySubtype === 'bundle' ||
            l.entrySubtype === 'opening' ||
            l.location === 'پرانا حساب' ||
            (l.description || '').startsWith('سابقہ /');
          if (!isSpecial && l.status !== 'absent') labourDays += 1;
          labourMinutes += l.totalMinutes ?? 0;
          labourTotal += l.amount;
        } else {
          labourReceived += l.amount;
        }
      }
      const labourBalance = round2(labourTotal - labourReceived);

      const totalCustomerGross = round2(ledgerOpening + ledgerCredit + ledgerPaid + chakTotal);
      const totalCustomerReceived = round2(ledgerReceived + chakReceived);
      const totalCustomerReceivable = round2(ledgerBalance + chakBalance);

      return {
        ledgerOpening: round2(ledgerOpening),
        ledgerCredit: round2(ledgerCredit),
        ledgerPaid: round2(ledgerPaid),
        ledgerReceived: round2(ledgerReceived),
        ledgerBalance,
        chakTotal: round2(chakTotal),
        chakReceived: round2(chakReceived),
        chakBalance,
        chakBillCount,
        fiveTotalQty: round2(fiveTotalQty),
        fiveTotal: round2(fiveTotal),
        fiveReceived: round2(fiveReceived),
        fiveBalance,
        tenTotalQty: round2(tenTotalQty),
        tenTotal: round2(tenTotal),
        tenReceived: round2(tenReceived),
        tenBalance,
        labourDays,
        labourMinutes,
        labourTotal: round2(labourTotal),
        labourReceived: round2(labourReceived),
        labourBalance,
        totalCustomerGross,
        totalCustomerReceived,
        totalCustomerReceivable,
      };
    },
    [ledgerEntries, chakBills, chakPayments, pieceEntries, labourEntries]
  );

  const pushLog = useCallback(async (log: AuditLogEntry) => {
    setAuditLogs((prev) => [log, ...prev].slice(0, 500));
  }, []);

  const saveCustomer: AppDataContextValue['saveCustomer'] = useCallback(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? customerMap.get(input.id) : undefined;
      if (existing) {
        const mergedFolders = input.folderKey
          ? Array.from(new Set([...(existing.folders ?? []), input.folderKey]))
          : existing.folders;
        const updated: Customer = {
          ...existing,
          name: input.name.trim(),
          phone: input.phone.trim(),
          address: (input.address ?? '').trim(),
          notes: (input.notes ?? '').trim(),
          role: input.role ?? existing.role,
          folders: mergedFolders,
          updatedAt: now,
        };
        await dbApi.putCustomer(updated);
        const log = await addAuditLog(
          'update',
          'customer',
          updated.id,
          lt(`کسٹمر اپڈیٹ: ${updated.name}`, `Customer updated: ${updated.name}`)
        );
        setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        await pushLog(log);
        notify(lt('کسٹمر کی معلومات محفوظ ہو گئیں۔', 'Customer details saved.'));
        return updated;
      }

      const seq = settings.nextCustomerSeq || 101;
      const newCustomer: Customer = {
        id: generateId('CUS'),
        code: `KH-${seq}`,
        name: input.name.trim(),
        phone: input.phone.trim(),
        address: (input.address ?? '').trim(),
        notes: (input.notes ?? '').trim(),
        role: input.role ?? (input.folderKey === 'labour' ? 'worker' : 'customer'),
        folders: input.folderKey ? [input.folderKey] : [],
        createdAt: now,
        updatedAt: now,
      };
      const nextSettings: BusinessSettings = {...settings, nextCustomerSeq: seq + 1};
      await Promise.all([dbApi.putCustomer(newCustomer), dbApi.putSettings(nextSettings)]);
      const log = await addAuditLog(
        'create',
        'customer',
        newCustomer.id,
        lt(
          `نیا کسٹمر: ${newCustomer.name} (${newCustomer.code})`,
          `New customer: ${newCustomer.name} (${newCustomer.code})`
        )
      );
      setCustomers((prev) => [newCustomer, ...prev]);
      setSettings(nextSettings);
      await pushLog(log);
      notify(
        lt(
          `کسٹمر "${newCustomer.name}" کامیابی سے رجسٹر ہو گیا۔`,
          `Customer "${newCustomer.name}" registered successfully.`
        )
      );
      return newCustomer;
    },
    [customerMap, settings, notify, pushLog]
  );

  const saveCustomersBulk: AppDataContextValue['saveCustomersBulk'] = useCallback(
    async (items, folderKey) => {
      if (items.length === 0) return [];
      const now = new Date().toISOString();
      let seq = settings.nextCustomerSeq || 101;
      const byPhone = new Map<string, Customer>();
      const byName = new Map<string, Customer>();
      for (const c of customers) {
        const digits = c.phone.replace(/\D/g, '');
        if (digits) byPhone.set(digits, c);
        byName.set(c.name.trim().toLowerCase(), c);
      }

      const added: Customer[] = [];
      const updatedMap = new Map<string, Customer>();
      const result: Customer[] = [];

      for (const item of items) {
        const cleanName = (item.name || item.phone || '').trim();
        const cleanPhone = (item.phone || '').trim();
        if (!cleanName) continue;
        const digits = cleanPhone.replace(/\D/g, '');
        const existing =
          (digits ? byPhone.get(digits) : undefined) || byName.get(cleanName.toLowerCase());

        if (existing) {
          const nextFolders = folderKey
            ? Array.from(new Set([...(existing.folders ?? []), folderKey]))
            : existing.folders;
          const updated: Customer = {
            ...existing,
            phone: existing.phone || cleanPhone,
            folders: nextFolders,
            updatedAt: now,
          };
          updatedMap.set(updated.id, updated);
          result.push(updated);
          continue;
        }

        const created: Customer = {
          id: generateId('CUS'),
          code: `KH-${seq}`,
          name: cleanName,
          phone: cleanPhone,
          address: '',
          notes: '',
          folders: folderKey ? [folderKey] : [],
          createdAt: now,
          updatedAt: now,
        };
        seq += 1;
        added.push(created);
        result.push(created);
        if (digits) byPhone.set(digits, created);
        byName.set(cleanName.toLowerCase(), created);
      }

      await Promise.all([
        ...added.map((c) => dbApi.putCustomer(c)),
        ...Array.from(updatedMap.values()).map((c) => dbApi.putCustomer(c)),
        ...(added.length > 0
          ? [dbApi.putSettings({...settings, nextCustomerSeq: seq})]
          : []),
      ]);

      if (added.length > 0) {
        setSettings((prev) => ({...prev, nextCustomerSeq: seq}));
      }
      setCustomers((prev) => {
        const mapped = prev.map((c) => updatedMap.get(c.id) ?? c);
        return [...added.reverse(), ...mapped];
      });

      if (added.length > 0) {
        const log = await addAuditLog(
          'create',
          'customer',
          added[0].id,
          lt(
            `کنٹیکٹس سے ${added.length} نئے کھاتے شامل کیے گئے`,
            `Added ${added.length} new accounts from contacts`
          )
        );
        await pushLog(log);
        notify(
          lt(
            `${added.length} نئے کسٹمر کھاتے شامل ہو گئے۔`,
            `${added.length} new customer accounts added.`
          )
        );
      } else if (result.length > 0) {
        notify(
          lt(
            'منتخب کنٹیکٹس عام کھاتہ میں شامل ہو گئے۔',
            'Selected contacts added to General Ledger.'
          )
        );
      }
      return result;
    },
    [customers, settings, notify, pushLog]
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      const target = customerMap.get(id);
      if (!target) return;
      const now = new Date().toISOString();
      const billsToArchive = chakBills.filter((b) => b.customerId === id && !b.archived);
      const paysToArchive = chakPayments.filter((p) => p.customerId === id && !p.archived);
      const archivedBills = billsToArchive.map((b) => ({
        ...b,
        archived: true,
        archivedCustomerName: target.name,
        archivedAt: now,
        updatedAt: now,
      }));
      const archivedPays = paysToArchive.map((p) => ({
        ...p,
        archived: true,
        archivedCustomerName: target.name,
        archivedAt: now,
        updatedAt: now,
      }));

      await Promise.all([
        ...archivedBills.map((b) => dbApi.putChakBill(b)),
        ...archivedPays.map((p) => dbApi.putChakPayment(p)),
        dbApi.deleteCustomer(id),
      ]);

      if (archivedBills.length > 0) {
        const map = new Map(archivedBills.map((b) => [b.id, b]));
        setChakBills((prev) => prev.map((b) => map.get(b.id) ?? b));
      }
      if (archivedPays.length > 0) {
        const map = new Map(archivedPays.map((p) => [p.id, p]));
        setChakPayments((prev) => prev.map((p) => map.get(p.id) ?? p));
      }

      const log = await addAuditLog(
        'delete',
        'customer',
        id,
        lt(`کسٹمر حذف: ${target.name}`, `Customer deleted: ${target.name}`)
      );
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      await pushLog(log);
      notify(lt('کسٹمر حذف کر دیا گیا۔', 'Customer deleted.'), 'info');
    },
    [customerMap, chakBills, chakPayments, notify, pushLog]
  );

  const saveLedgerEntry: AppDataContextValue['saveLedgerEntry'] = useCallback(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? ledgerEntries.find((e) => e.id === input.id) : undefined;
      const entry: LedgerEntry = {
        id: existing ? existing.id : generateId('LDG'),
        customerId: input.customerId,
        date: input.date || todayISO(),
        timestamp: existing ? existing.timestamp : now,
        type: input.type,
        amount: round2(input.amount),
        description: input.description.trim(),
        referenceNo: input.referenceNo.trim(),
        billImageDataUrl: input.billImageDataUrl,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      await dbApi.putLedgerEntry(entry);
      const log = await addAuditLog(
        existing ? 'update' : 'create',
        'ledger',
        entry.id,
        lt(
          `کھاتہ انٹری (${entry.type}): ${entry.amount} روپے`,
          `Ledger entry (${entry.type}): Rs. ${entry.amount}`
        )
      );
      setLedgerEntries((prev) =>
        existing
          ? prev.map((e) => (e.id === entry.id ? entry : e))
          : [entry, ...prev].sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      );
      await pushLog(log);
      notify(
        existing
          ? lt('کھاتہ انٹری اپڈیٹ ہو گئی۔', 'Ledger entry updated.')
          : lt('کھاتہ انٹری محفوظ ہو گئی۔', 'Ledger entry saved.')
      );
      return entry;
    },
    [ledgerEntries, notify, pushLog]
  );

  const deleteLedgerEntry = useCallback(
    async (id: string) => {
      const target = ledgerEntries.find((e) => e.id === id);
      await dbApi.deleteLedgerEntry(id);
      const log = await addAuditLog(
        'delete',
        'ledger',
        id,
        lt(
          `کھاتہ انٹری حذف: ${target?.amount ?? ''} روپے`,
          `Ledger entry deleted: Rs. ${target?.amount ?? ''}`
        )
      );
      setLedgerEntries((prev) => prev.filter((e) => e.id !== id));
      await pushLog(log);
      notify(lt('کھاتہ انٹری حذف کر دی گئی۔', 'Ledger entry deleted.'), 'info');
    },
    [ledgerEntries, notify, pushLog]
  );

  const saveChakBill: AppDataContextValue['saveChakBill'] = useCallback(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? chakBills.find((b) => b.id === input.id) : undefined;
      let billNumber = input.billNumber || existing?.billNumber;
      let nextSettings = settings;
      if (!billNumber) {
        const seq = settings.nextBillSeq || 1001;
        billNumber = `${settings.billPrefix || 'AH'}-${seq}`;
        nextSettings = {...settings, nextBillSeq: seq + 1};
        await dbApi.putSettings(nextSettings);
        setSettings(nextSettings);
      }

      const bill: ChakBill = {
        id: existing ? existing.id : generateId('CHK'),
        billNumber,
        customerId: input.customerId,
        date: input.date || todayISO(),
        timestamp: existing ? existing.timestamp : now,
        chakType: input.chakType,
        title: input.title.trim(),
        ratePerHundred: round2(input.ratePerHundred),
        items: input.items,
        totalQty: round2(input.totalQty),
        totalFeet: round2(input.totalFeet),
        totalHundreds: round2(input.totalHundreds),
        totalAmount: round2(input.totalAmount),
        notes: input.notes.trim(),
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      await dbApi.putChakBill(bill);
      const log = await addAuditLog(
        existing ? 'update' : 'create',
        'chakBill',
        bill.id,
        lt(
          `چک بل ${bill.billNumber} (${bill.chakType}): ${bill.totalAmount} روپے`,
          `Chak bill ${bill.billNumber} (${bill.chakType}): Rs. ${bill.totalAmount}`
        )
      );
      setChakBills((prev) =>
        existing ? prev.map((b) => (b.id === bill.id ? bill : b)) : [bill, ...prev]
      );
      await pushLog(log);
      notify(lt(`چک بل ${bill.billNumber} محفوظ ہو گیا۔`, `Chak bill ${bill.billNumber} saved.`));
      return bill;
    },
    [chakBills, settings, notify, pushLog]
  );

  const deleteChakBill = useCallback(
    async (id: string) => {
      const target = chakBills.find((b) => b.id === id);
      await dbApi.deleteChakBill(id);
      const log = await addAuditLog(
        'delete',
        'chakBill',
        id,
        lt(`چک بل حذف: ${target?.billNumber ?? id}`, `Chak bill deleted: ${target?.billNumber ?? id}`)
      );
      setChakBills((prev) => prev.filter((b) => b.id !== id));
      await pushLog(log);
      notify(lt('چک بل حذف کر دیا گیا۔', 'Chak bill deleted.'), 'info');
    },
    [chakBills, notify, pushLog]
  );

  const saveChakPayment: AppDataContextValue['saveChakPayment'] = useCallback(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? chakPayments.find((p) => p.id === input.id) : undefined;
      const payment: ChakPayment = {
        id: existing ? existing.id : generateId('CPY'),
        customerId: input.customerId,
        chakBillId: input.chakBillId,
        date: input.date || todayISO(),
        timestamp: existing ? existing.timestamp : now,
        amount: round2(input.amount),
        description: input.description.trim(),
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      await dbApi.putChakPayment(payment);
      const log = await addAuditLog(
        existing ? 'update' : 'create',
        'chakPayment',
        payment.id,
        lt(`چک وصولی: ${payment.amount} روپے`, `Chak payment received: Rs. ${payment.amount}`)
      );
      setChakPayments((prev) =>
        existing ? prev.map((p) => (p.id === payment.id ? payment : p)) : [payment, ...prev]
      );
      await pushLog(log);
      notify(lt('چک کی وصولی محفوظ ہو گئی۔', 'Chak payment saved.'));
      return payment;
    },
    [chakPayments, notify, pushLog]
  );

  const deleteChakPayment = useCallback(
    async (id: string) => {
      await dbApi.deleteChakPayment(id);
      const log = await addAuditLog('delete', 'chakPayment', id, lt('چک وصولی حذف', 'Chak payment deleted'));
      setChakPayments((prev) => prev.filter((p) => p.id !== id));
      await pushLog(log);
      notify(lt('چک وصولی حذف کر دی گئی۔', 'Chak payment deleted.'), 'info');
    },
    [notify, pushLog]
  );

  const savePieceEntry: AppDataContextValue['savePieceEntry'] = useCallback(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? pieceEntries.find((p) => p.id === input.id) : undefined;
      const entry: PieceEntry = {
        id: existing ? existing.id : generateId(input.bucket === 'five' ? 'P5' : 'P10'),
        bucket: input.bucket,
        customerId: input.customerId,
        date: input.date || todayISO(),
        timestamp: existing ? existing.timestamp : now,
        kind: input.kind,
        qty: round2(input.qty),
        unitRate: round2(input.unitRate),
        amount: round2(input.amount),
        description: input.description.trim(),
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      await dbApi.putPieceEntry(entry);
      const label =
        input.bucket === 'five'
          ? lt('5 روپے والا حساب', '5 PKR account')
          : lt('10 روپے والا حساب', '10 PKR account');
      const log = await addAuditLog(
        existing ? 'update' : 'create',
        `piece_${input.bucket}`,
        entry.id,
        lt(
          `${label} (${entry.kind === 'work' ? `${entry.qty} عدد` : 'وصولی'}): ${entry.amount} روپے`,
          `${label} (${entry.kind === 'work' ? `${entry.qty} pcs` : 'Payment'}): Rs. ${entry.amount}`
        )
      );
      setPieceEntries((prev) =>
        existing ? prev.map((p) => (p.id === entry.id ? entry : p)) : [entry, ...prev]
      );
      await pushLog(log);
      notify(
        entry.kind === 'work'
          ? lt('کام کی تعداد محفوظ ہو گئی۔', 'Work quantity saved.')
          : lt('وصولی محفوظ ہو گئی۔', 'Payment saved.')
      );
      return entry;
    },
    [pieceEntries, notify, pushLog]
  );

  const deletePieceEntry = useCallback(
    async (id: string) => {
      await dbApi.deletePieceEntry(id);
      const log = await addAuditLog('delete', 'pieceEntry', id, lt('عدد والی انٹری حذف', 'Piece entry deleted'));
      setPieceEntries((prev) => prev.filter((p) => p.id !== id));
      await pushLog(log);
      notify(lt('انٹری حذف کر دی گئی۔', 'Entry deleted.'), 'info');
    },
    [notify, pushLog]
  );

  const saveLabourWorker: AppDataContextValue['saveLabourWorker'] = useCallback(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? labourWorkers.find((w) => w.id === input.id) : undefined;
      const worker: LabourWorker = {
        id: existing ? existing.id : generateId('WRK'),
        customerId: input.customerId,
        workType: input.workType.trim(),
        dailyWage: round2(input.dailyWage),
        scheduledHours: round2(input.scheduledHours),
        scheduledStart: input.scheduledStart,
        scheduledEnd: input.scheduledEnd,
        overtimeRatePerHour: round2(input.overtimeRatePerHour),
        active: input.active,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      await dbApi.putLabourWorker(worker);
      const log = await addAuditLog(
        existing ? 'update' : 'create',
        'labourWorker',
        worker.id,
        lt(
          `مزدور ریکارڈ: ${worker.workType} (${worker.dailyWage} روپے یومیہ)`,
          `Worker record: ${worker.workType} (Rs. ${worker.dailyWage}/day)`
        )
      );
      setLabourWorkers((prev) =>
        existing ? prev.map((w) => (w.id === worker.id ? worker : w)) : [worker, ...prev]
      );
      await pushLog(log);
      notify(
        existing
          ? lt('مزدور کی تفصیل اپڈیٹ ہو گئی۔', 'Worker details updated.')
          : lt('مزدور کا کھاتہ بن گیا۔', 'Worker account created.')
      );
      return worker;
    },
    [labourWorkers, notify, pushLog]
  );

  const deleteLabourWorker = useCallback(
    async (id: string) => {
      await dbApi.deleteLabourWorker(id);
      const log = await addAuditLog('delete', 'labourWorker', id, lt('مزدور کھاتہ حذف', 'Worker account deleted'));
      setLabourWorkers((prev) => prev.filter((w) => w.id !== id));
      await pushLog(log);
      notify(lt('مزدور کا کھاتہ حذف کر دیا گیا۔', 'Worker account deleted.'), 'info');
    },
    [notify, pushLog]
  );

  const saveLabourEntry: AppDataContextValue['saveLabourEntry'] = useCallback(
    async (input) => {
      const now = new Date().toISOString();
      const existing = input.id ? labourEntries.find((e) => e.id === input.id) : undefined;
      const entry: LabourEntry = {
        ...input,
        id: existing ? existing.id : generateId('LBR'),
        date: input.date || todayISO(),
        timestamp: existing ? existing.timestamp : now,
        amount: round2(input.amount),
        description: input.description.trim(),
        isEdited: existing ? true : Boolean(input.isEdited),
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      await dbApi.putLabourEntry(entry);
      const log = await addAuditLog(
        existing ? 'update' : 'create',
        'labourEntry',
        entry.id,
        entry.kind === 'attendance'
          ? lt(
              `مزدور حاضری (${entry.date}): ${entry.amount} روپے`,
              `Labour attendance (${entry.date}): Rs. ${entry.amount}`
            )
          : lt(`مزدور وصولی: ${entry.amount} روپے`, `Labour payment: Rs. ${entry.amount}`)
      );
      setLabourEntries((prev) =>
        existing ? prev.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...prev]
      );
      await pushLog(log);
      notify(
        entry.kind === 'attendance'
          ? lt('حاضری اور مزدوری محفوظ ہو گئی۔', 'Attendance and wage saved.')
          : lt('مزدور وصولی محفوظ ہو گئی۔', 'Worker payment saved.')
      );
      return entry;
    },
    [labourEntries, notify, pushLog]
  );

  const deleteLabourEntry = useCallback(
    async (id: string) => {
      await dbApi.deleteLabourEntry(id);
      const log = await addAuditLog('delete', 'labourEntry', id, lt('مزدور انٹری حذف', 'Labour entry deleted'));
      setLabourEntries((prev) => prev.filter((e) => e.id !== id));
      await pushLog(log);
      notify(lt('مزدور انٹری حذف کر دی گئی۔', 'Labour entry deleted.'), 'info');
    },
    [notify, pushLog]
  );

  const updateSettings = useCallback(
    async (patch: Partial<BusinessSettings>) => {
      const updated: BusinessSettings = {...settings, ...patch, id: 'main'};
      await dbApi.putSettings(updated);
      const log = await addAuditLog(
        'settings',
        'settings',
        'main',
        lt('کاروباری سیٹنگز اپڈیٹ ہوئیں', 'Business settings updated')
      );
      setSettings(updated);
      await pushLog(log);
      notify(
        lt(
          'سیٹنگز محفوظ ہو گئیں۔ پرانی انٹریز کا ریٹ تبدیل نہیں ہوگا۔',
          'Settings saved. Past entries keep their original rates.'
        )
      );
      return updated;
    },
    [settings, notify, pushLog]
  );

  const restoreBackup = useCallback(
    async (snapshot: AppDatabaseSnapshot) => {
      await restoreFullBackupSnapshot(snapshot);
      await refreshAll();
      notify(
        lt(
          `بیک اپ کامیابی سے بحال ہو گیا (${snapshot.customers.length} کسٹمرز)۔`,
          `Backup restored successfully (${snapshot.customers.length} customers).`
        )
      );
    },
    [refreshAll, notify]
  );

  const getPieceEntriesByBucket = useCallback(
    (bucket: PieceBucket) => pieceEntries.filter((p) => p.bucket === bucket),
    [pieceEntries]
  );

  const assignCustomerToFolder = useCallback(
    async (customerId: string, folderKey: PageKey) => {
      const existing = customerMap.get(customerId);
      if (!existing) return;
      if (existing.folders?.includes(folderKey)) return;
      const updated: Customer = {
        ...existing,
        folders: Array.from(new Set([...(existing.folders ?? []), folderKey])),
        updatedAt: new Date().toISOString(),
      };
      await dbApi.putCustomer(updated);
      setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    },
    [customerMap]
  );

  const removeCustomerFromLedger = useCallback(
    async (customerId: string) => {
      const target = customerMap.get(customerId);
      if (!target) return;

      const entriesToDelete = ledgerEntries.filter((e) => e.customerId === customerId);
      await Promise.all(entriesToDelete.map((e) => dbApi.deleteLedgerEntry(e.id)));
      setLedgerEntries((prev) => prev.filter((e) => e.customerId !== customerId));

      const remainingFolders = (target.folders ?? []).filter((f) => f !== 'ledger');
      const hasOtherData =
        remainingFolders.length > 0 ||
        chakBills.some((b) => b.customerId === customerId) ||
        chakPayments.some((p) => p.customerId === customerId) ||
        pieceEntries.some((p) => p.customerId === customerId) ||
        labourWorkers.some((w) => w.customerId === customerId) ||
        labourEntries.some((l) => l.customerId === customerId);

      if (hasOtherData) {
        const updated: Customer = {
          ...target,
          folders: remainingFolders,
          updatedAt: new Date().toISOString(),
        };
        await dbApi.putCustomer(updated);
        setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        const log = await addAuditLog(
          'delete',
          'ledger',
          customerId,
          lt(
            `عام کھاتہ سے ہٹایا گیا: ${target.name} (${entriesToDelete.length} انٹریز حذف)`,
            `Removed from General Ledger: ${target.name} (${entriesToDelete.length} entries deleted)`
          )
        );
        await pushLog(log);
        notify(
          lt(
            `"${target.name}" عام کھاتہ سے ہٹا دیا گیا۔ باقی فولڈرز محفوظ ہیں۔`,
            `"${target.name}" removed from General Ledger. Other folders are safe.`
          ),
          'info'
        );
      } else {
        await dbApi.deleteCustomer(customerId);
        setCustomers((prev) => prev.filter((c) => c.id !== customerId));
        const log = await addAuditLog(
          'delete',
          'customer',
          customerId,
          lt(`کھاتہ مکمل حذف: ${target.name}`, `Account deleted completely: ${target.name}`)
        );
        await pushLog(log);
        notify(
          lt(
            `"${target.name}" کا کھاتہ حذف کر دیا گیا۔`,
            `Account for "${target.name}" deleted.`
          ),
          'info'
        );
      }
    },
    [customerMap, ledgerEntries, chakBills, chakPayments, pieceEntries, labourWorkers, labourEntries, notify, pushLog]
  );

  const removeCustomerFromChak = useCallback(
    async (customerId: string) => {
      const target = customerMap.get(customerId);
      if (!target) return;

      const now = new Date().toISOString();
      const billsToArchive = chakBills.filter((b) => b.customerId === customerId && !b.archived);
      const paysToArchive = chakPayments.filter((p) => p.customerId === customerId && !p.archived);
      const archivedBills = billsToArchive.map((b) => ({
        ...b,
        archived: true,
        archivedCustomerName: target.name,
        archivedAt: now,
        updatedAt: now,
      }));
      const archivedPays = paysToArchive.map((p) => ({
        ...p,
        archived: true,
        archivedCustomerName: target.name,
        archivedAt: now,
        updatedAt: now,
      }));

      await Promise.all([
        ...archivedBills.map((b) => dbApi.putChakBill(b)),
        ...archivedPays.map((p) => dbApi.putChakPayment(p)),
      ]);

      if (archivedBills.length > 0) {
        const map = new Map(archivedBills.map((b) => [b.id, b]));
        setChakBills((prev) => prev.map((b) => map.get(b.id) ?? b));
      }
      if (archivedPays.length > 0) {
        const map = new Map(archivedPays.map((p) => [p.id, p]));
        setChakPayments((prev) => prev.map((p) => map.get(p.id) ?? p));
      }

      const remainingFolders = (target.folders ?? []).filter((f) => f !== 'chak');
      const hasOtherData =
        remainingFolders.length > 0 ||
        ledgerEntries.some((e) => e.customerId === customerId) ||
        pieceEntries.some((p) => p.customerId === customerId) ||
        labourWorkers.some((w) => w.customerId === customerId) ||
        labourEntries.some((l) => l.customerId === customerId);

      if (hasOtherData) {
        const updated: Customer = {
          ...target,
          folders: remainingFolders,
          updatedAt: now,
        };
        await dbApi.putCustomer(updated);
        setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        const log = await addAuditLog(
          'delete',
          'chak',
          customerId,
          lt(
            `چک حساب سے ہٹایا گیا (ہسٹری میں محفوظ): ${target.name} (${archivedBills.length} بل، ${archivedPays.length} وصولیاں)`,
            `Removed from Chak (kept in history): ${target.name} (${archivedBills.length} bills, ${archivedPays.length} payments)`
          )
        );
        await pushLog(log);
        notify(
          lt(
            `"${target.name}" چک سے ہٹا دیا گیا — پرانا حساب ہسٹری میں محفوظ ہے۔`,
            `"${target.name}" removed from Chak — past records kept in history.`
          ),
          'info'
        );
      } else {
        await dbApi.deleteCustomer(customerId);
        setCustomers((prev) => prev.filter((c) => c.id !== customerId));
        const log = await addAuditLog(
          'delete',
          'customer',
          customerId,
          lt(
            `چک کسٹمر حذف (ہسٹری میں محفوظ): ${target.name}`,
            `Chak customer deleted (kept in history): ${target.name}`
          )
        );
        await pushLog(log);
        notify(
          lt(
            `"${target.name}" حذف ہو گیا — پرانا حساب ہسٹری میں محفوظ ہے۔`,
            `"${target.name}" deleted — past records kept in history.`
          ),
          'info'
        );
      }
    },
    [customerMap, ledgerEntries, chakBills, chakPayments, pieceEntries, labourWorkers, labourEntries, notify, pushLog]
  );

  const value: AppDataContextValue = {
    loading,
    customers,
    ledgerEntries,
    chakBills,
    chakPayments,
    pieceEntries,
    labourWorkers,
    labourEntries,
    settings,
    auditLogs,
    toasts,
    dismissToast,
    notify,
    refreshAll,
    getCustomerById,
    getCustomerBalances,
    saveCustomer,
    saveCustomersBulk,
    assignCustomerToFolder,
    removeCustomerFromLedger,
    removeCustomerFromChak,
    deleteCustomer,
    saveLedgerEntry,
    deleteLedgerEntry,
    saveChakBill,
    deleteChakBill,
    saveChakPayment,
    deleteChakPayment,
    savePieceEntry,
    deletePieceEntry,
    saveLabourWorker,
    deleteLabourWorker,
    saveLabourEntry,
    deleteLabourEntry,
    updateSettings,
    restoreBackup,
    getPieceEntriesByBucket,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
