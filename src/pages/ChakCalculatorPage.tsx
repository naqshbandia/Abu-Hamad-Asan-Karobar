import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  History,
  MapPin,
  MessageCircle,
  MessageSquare,
  Trash2,
  X,
} from 'lucide-react';
import {ConfirmModal} from '../components/ConfirmModal';
import {CustomerFormModal} from '../components/CustomerFormModal';
import {FolderCustomersList} from '../components/FolderCustomersList';
import {ReceiptPreviewModal, type ReceiptPreviewData} from '../components/ReceiptPreviewModal';
import {VoiceInputButton} from '../components/VoiceInputButton';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import type {ChakBill, ChakPayment, ChakType, Customer} from '../types/business';
import {
  calculateChakBillTotals,
  calculateChakRow,
  CHAK_SIZE_TABLE,
  CHAK_TYPES,
  describeBalance,
  formatDisplayDate,
  formatMoney,
  formatNumber,
  getChakCutting,
  getUrduWeekday,
  openWhatsAppShare,
  todayISO,
} from '../utils/format';

export const ChakCalculatorPage: React.FC<{initialCustomerId?: string}> = ({initialCustomerId}) => {
  const {tr, isEn, dir} = useLanguage();
  const {
    customers,
    chakBills,
    chakPayments,
    settings,
    getCustomerById,
    getCustomerBalances,
    saveChakBill,
    deleteChakBill,
    saveChakPayment,
    deleteChakPayment,
    assignCustomerToFolder,
    removeCustomerFromChak,
    notify,
  } = useAppData();

  const [customerId, setCustomerId] = useState(initialCustomerId || '');
  const [chakType, setChakType] = useState<ChakType>('ناڑی چک');
  const [date, setDate] = useState(todayISO());
  const [ratePerHundred, setRatePerHundred] = useState<number>(settings.chakRatePerHundred || 70);

  // Quick 3-input single-line calculator (Size + Qty + Payment Received)
  const [quickSize, setQuickSize] = useState<number>(10);
  const [quickQty, setQuickQty] = useState<string>('');
  const [quickReceived, setQuickReceived] = useState<string>('');
  const [quickTitle, setQuickTitle] = useState<string>('');

  // Full 14-size table hidden by default
  const [showFullTable, setShowFullTable] = useState(false);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [editingBillNumber, setEditingBillNumber] = useState<string | undefined>(undefined);

  const [deleteBillTarget, setDeleteBillTarget] = useState<ChakBill | null>(null);
  const [deletePayTarget, setDeletePayTarget] = useState<ChakPayment | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deleteCustomerTarget, setDeleteCustomerTarget] = useState<{
    customer: Customer;
    balance: number;
    billCount: number;
    payCount: number;
  } | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPreviewData | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  React.useEffect(() => {
    if (!editingBillId) setRatePerHundred(settings.chakRatePerHundred || 70);
  }, [settings.chakRatePerHundred, editingBillId]);

  const activeCustomerIds = useMemo(() => new Set(customers.map((c) => c.id)), [customers]);

  const chakCustomerIds = useMemo(() => {
    const s = new Set<string>();
    for (const b of chakBills) {
      if (!b.archived && activeCustomerIds.has(b.customerId)) s.add(b.customerId);
    }
    for (const p of chakPayments) {
      if (!p.archived && activeCustomerIds.has(p.customerId)) s.add(p.customerId);
    }
    return s;
  }, [chakBills, chakPayments, activeCustomerIds]);

  const deletedHistoryItems = useMemo(() => {
    type HistItem =
      | {kind: 'bill'; id: string; date: string; name: string; title: string; amount: number; raw: ChakBill}
      | {kind: 'payment'; id: string; date: string; name: string; title: string; amount: number; raw: ChakPayment};

    const items: HistItem[] = [];
    for (const b of chakBills) {
      const isOrphan = !activeCustomerIds.has(b.customerId);
      if (b.archived || isOrphan) {
        items.push({
          kind: 'bill',
          id: b.id,
          date: b.date,
          name: b.archivedCustomerName || getCustomerById(b.customerId)?.name || tr('حذف شدہ کسٹمر', 'Deleted Customer'),
          title: `${b.chakType} · ${b.title || b.billNumber}`,
          amount: b.totalAmount,
          raw: b,
        });
      }
    }
    for (const p of chakPayments) {
      const isOrphan = !activeCustomerIds.has(p.customerId);
      if (p.archived || isOrphan) {
        items.push({
          kind: 'payment',
          id: p.id,
          date: p.date,
          name: p.archivedCustomerName || getCustomerById(p.customerId)?.name || tr('حذف شدہ کسٹمر', 'Deleted Customer'),
          title: p.description || tr('ادائیگی / وصول', 'Payment / Received'),
          amount: p.amount,
          raw: p,
        });
      }
    }
    return items.sort((a, b) => b.date.localeCompare(a.date));
  }, [chakBills, chakPayments, activeCustomerIds, getCustomerById, tr]);

  const selectedCustomer = customerId ? getCustomerById(customerId) : undefined;
  const bal = customerId ? getCustomerBalances(customerId) : null;
  const balInfo = describeBalance(bal?.chakBalance ?? 0, 'work');

  const quickCutting = getChakCutting(quickSize);
  const quickCalc = useMemo(
    () =>
      calculateChakRow(
        quickSize,
        quickCutting,
        Number(quickQty) || 0,
        Number(ratePerHundred) || 0
      ),
    [quickSize, quickCutting, quickQty, ratePerHundred]
  );

  const tableTotals = useMemo(
    () => calculateChakBillTotals(quantities, Number(ratePerHundred) || 0),
    [quantities, ratePerHundred]
  );

  const customerBills = useMemo(
    () =>
      customerId
        ? chakBills
            .filter((b) => !b.archived && b.customerId === customerId)
            .slice()
            .sort((a, b) => a.date.localeCompare(b.date) || a.billNumber.localeCompare(b.billNumber))
        : [],
    [chakBills, customerId]
  );

  const customerPayments = useMemo(
    () =>
      customerId
        ? chakPayments
            .filter((p) => !p.archived && p.customerId === customerId)
            .slice()
            .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
        : [],
    [chakPayments, customerId]
  );

  // Combined live balance preview after saving current entry
  const pendingAddAmount = showFullTable ? tableTotals.totalAmount : quickCalc.amount;
  const pendingRecAmount = Math.max(0, Number(quickReceived) || 0);
  const projectedBalance = (bal?.chakBalance ?? 0) + pendingAddAmount - pendingRecAmount;
  const projectedInfo = describeBalance(projectedBalance, 'work');

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) return;

    const hasQty = showFullTable ? tableTotals.items.length > 0 : (Number(quickQty) || 0) > 0;
    const hasPay = pendingRecAmount > 0;

    if (!hasQty && !hasPay) {
      notify(tr('کم از کم تعداد یا وصولی درج کریں۔', 'Please enter quantity or payment received.'), 'error');
      return;
    }

    await assignCustomerToFolder(customerId, 'chak');

    let savedBill: ChakBill | null = null;
    if (hasQty) {
      const billData = showFullTable
        ? tableTotals
        : {
            items: [quickCalc],
            totalQty: quickCalc.qty,
            totalFeet: quickCalc.totalFeet,
            totalHundreds: quickCalc.hundreds,
            totalAmount: quickCalc.amount,
          };

      savedBill = await saveChakBill({
        id: editingBillId || undefined,
        billNumber: editingBillNumber,
        customerId,
        date: date || todayISO(),
        chakType,
        title: quickTitle.trim() || `${quickSize} فٹ`,
        ratePerHundred: Number(ratePerHundred) || settings.chakRatePerHundred || 70,
        items: billData.items,
        totalQty: billData.totalQty,
        totalFeet: billData.totalFeet,
        totalHundreds: billData.totalHundreds,
        totalAmount: billData.totalAmount,
        notes: '',
      });
    }

    if (hasPay) {
      await saveChakPayment({
        customerId,
        chakBillId: savedBill?.id,
        date: date || todayISO(),
        amount: pendingRecAmount,
        description: quickTitle.trim() || 'ادائیگی / وصول',
      });
    }

    setQuickQty('');
    setQuickReceived('');
    setQuickTitle('');
    setQuantities({});
    setEditingBillId(null);
    setEditingBillNumber(undefined);
    setShowFullTable(false);
  };

  const loadBillForEdit = (bill: ChakBill) => {
    setCustomerId(bill.customerId);
    setChakType(bill.chakType);
    setQuickTitle(bill.title);
    setDate(bill.date);
    setRatePerHundred(bill.ratePerHundred);
    setEditingBillId(bill.id);
    setEditingBillNumber(bill.billNumber);

    if (bill.items.length === 1) {
      setQuickSize(bill.items[0].size);
      setQuickQty(String(bill.items[0].qty));
      setShowFullTable(false);
    } else {
      const nextQty: Record<number, number> = {};
      for (const item of bill.items) nextQty[item.size] = item.qty;
      setQuantities(nextQty);
      setShowFullTable(true);
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const getChakShareText = () => {
    if (!selectedCustomer || !bal) return '';
    const abs = formatNumber(Math.abs(bal.chakBalance), 0);
    const lines = isEn
      ? [
          `Hello ${selectedCustomer.name}!`,
          `${settings.shopName} — Chak Account`,
          `Total Bills: ${bal.chakBillCount}`,
          `Total Chak Labour: Rs ${formatNumber(bal.chakTotal, 0)}`,
          `Paid / Received: Rs ${formatNumber(bal.chakReceived, 0)}`,
        ]
      : [
          `السلام علیکم ${selectedCustomer.name}!`,
          `${settings.shopName} — چک حساب`,
          `کل بل: ${bal.chakBillCount}`,
          `کل چک مزدوری: ${formatNumber(bal.chakTotal, 0)} روپے`,
          `ادائیگی / وصول: ${formatNumber(bal.chakReceived, 0)} روپے`,
        ];
    if (bal.chakBalance > 0) {
      lines.push(
        tr(`باقی رقم (ہم نے دینی ہے): ${abs} روپے`, `Balance Due (We Owe): Rs ${abs}`)
      );
    } else if (bal.chakBalance < 0) {
      lines.push(
        tr(`ایڈوانس (آپ کے ذمہ): ${abs} روپے`, `Advance (Receivable): Rs ${abs}`)
      );
    } else {
      lines.push(tr('حساب مکمل برابر ہے (0 روپے)', 'Account is settled (Rs 0)'));
    }
    lines.push(tr('شکریہ!', 'Thank you!'));
    return lines.join('\n');
  };

  const handleChakSms = () => {
    if (!selectedCustomer) return;
    const cleanPhone = selectedCustomer.phone.replace(/[^\d+]/g, '');
    const body = encodeURIComponent(getChakShareText());
    const a = document.createElement('a');
    a.href = cleanPhone ? `sms:${cleanPhone}?body=${body}` : `sms:?body=${body}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const openBillReceipt = (bill: ChakBill) => {
    const cust = getCustomerById(bill.customerId);
    const chakLabel = (t: ChakType) =>
      t === 'ناڑی چک'
        ? tr('ناڑی چک', 'Nari Chak')
        : t === 'کانا چک'
        ? tr('کانا چک', 'Kana Chak')
        : tr('پشاوری چک', 'Peshawari Chak');
    const upperItems = bill.items.filter((it) => it.size >= 12);
    const lowerItems = bill.items.filter((it) => it.size <= 11);
    const sumGroup = (items: typeof bill.items) => {
      const qty = items.reduce((s, it) => s + (it.qty || 0), 0);
      const feet = items.reduce((s, it) => s + (it.totalFeet || 0), 0);
      const hundreds = items.reduce((s, it) => s + (it.hundreds || 0), 0);
      const amount = items.reduce((s, it) => s + (it.amount || 0), 0);
      return {qty, feet, hundreds, amount};
    };
    const g1 = sumGroup(upperItems);
    const g2 = sumGroup(lowerItems);

    setReceipt({
      title: tr('چک مزدوری بل رسید', 'Chak Labour Bill Receipt'),
      subtitle: chakLabel(bill.chakType),
      badgeText: chakLabel(bill.chakType),
      billNumber: bill.billNumber,
      dateLabel: `${formatDisplayDate(bill.date, settings.dateFormat)} (${tr('بروز ', '')}${getUrduWeekday(bill.date)})`,
      partyLabel: tr('کسٹمر کا نام', 'Customer Name'),
      partyName: cust?.name || '-',
      partyPhone: cust?.phone || '',
      partyAddress: cust?.address || '',
      lastColTone: 'labour',
      dualTables: [
        {
          title: tr('سائز 18 تا 12 تک', 'Size 18 to 12 ft'),
          headerBg: '#0B192C',
          headerTextColor: '#E5CF97',
          borderColor: '#1B3B6F',
          totalBg: '#E8EFF8',
          totalTextColor: '#0B192C',
          summaryBg: '#F4F7FC',
          summaryBorderColor: '#B8CBE3',
          headers: isEn
            ? ['Size', 'Cut', 'Qty', 'Feet', '100s']
            : ['سائز', 'کٹنگ', 'تعداد', 'فٹواری', 'سینکڑے'],
          rows: upperItems.map((it) => [
            String(it.size),
            String(it.cutting),
            formatNumber(it.qty, 0),
            formatNumber(it.totalFeet, 0),
            formatNumber(it.hundreds, 2),
          ]),
          emptyText: tr('سائز 18 تا 12 کی کوئی مقدار نہیں', 'No items in 18–12 ft'),
          totalRow: [
            tr('کل ٹوٹل', 'Total'),
            '',
            formatNumber(g1.qty, 0),
            formatNumber(g1.feet, 0),
            formatNumber(g1.hundreds, 2),
          ],
          summaryLines: [
            {
              label: `${tr('فٹواری', 'Feet')} (${formatNumber(g1.feet, 0)}) | ${tr('ریٹ', 'Rate')} (${formatNumber(bill.ratePerHundred, 0)})`,
              value: formatMoney(g1.amount),
            },
            {
              label: tr('کل رقم (سائز 18 تا 12):', 'Total (Size 18–12):'),
              value: formatMoney(g1.amount),
              bold: true,
            },
          ],
        },
        {
          title: tr('سائز 11 تا 5 تک', 'Size 11 to 5 ft'),
          headerBg: '#8B6D2E',
          headerTextColor: '#FFFFFF',
          borderColor: '#C9A962',
          totalBg: '#FBF3E0',
          totalTextColor: '#6E5218',
          summaryBg: '#FDF9F0',
          summaryBorderColor: '#DFC27D',
          headers: isEn
            ? ['Size', 'Cut', 'Qty', 'Feet', '100s']
            : ['سائز', 'کٹنگ', 'تعداد', 'فٹواری', 'سینکڑے'],
          rows: lowerItems.map((it) => [
            String(it.size),
            String(it.cutting),
            formatNumber(it.qty, 0),
            formatNumber(it.totalFeet, 0),
            formatNumber(it.hundreds, 2),
          ]),
          emptyText: tr('سائز 11 تا 5 کی کوئی مقدار نہیں', 'No items in 11–5 ft'),
          totalRow: [
            tr('کل ٹوٹل', 'Total'),
            '',
            formatNumber(g2.qty, 0),
            formatNumber(g2.feet, 0),
            formatNumber(g2.hundreds, 2),
          ],
          summaryLines: [
            {
              label: `${tr('فٹواری', 'Feet')} (${formatNumber(g2.feet, 0)}) | ${tr('ریٹ', 'Rate')} (${formatNumber(bill.ratePerHundred, 0)})`,
              value: formatMoney(g2.amount),
            },
            {
              label: tr('کل رقم (سائز 11 تا 5):', 'Total (Size 11–5):'),
              value: formatMoney(g2.amount),
              bold: true,
            },
          ],
        },
      ],
      metricBoxes: [
        {
          label: tr('مجموعی تعداد (نگ)', 'Total Qty (pcs)'),
          value: formatNumber(bill.totalQty, 0),
          tone: 'default',
        },
        {
          label: tr('مجموعی فٹواری', 'Total Feet'),
          value: formatNumber(bill.totalFeet, 0),
          tone: 'sapphire',
        },
        {
          label: tr('مجموعی سینکڑے', 'Total Hundreds'),
          value: formatNumber(bill.totalHundreds, 2),
          tone: 'gold',
        },
      ],
      footerTotalLabel: tr('مجموعی کل بل رقم (قابلِ ادائیگی):', 'Grand Total Bill (Payable):'),
      footerTotalValue: formatMoney(bill.totalAmount),
      notes: bill.title || undefined,
      showSignature: true,
      fileNameBase: `${cust?.name || (isEn ? 'chak-bill' : 'چک-بل')}-${bill.billNumber}`,
    });
  };

  const openCombinedChakReport = () => {
    if (!selectedCustomer || !bal) return;
    const abs = formatNumber(Math.abs(bal.chakBalance), 0);
    setReceipt({
      title: tr('چک حساب اسٹیٹمنٹ', 'Chak Account Statement'),
      subtitle: tr(`کسٹمر کوڈ: ${selectedCustomer.code}`, `Customer Code: ${selectedCustomer.code}`),
      badgeText: tr('چک کھاتہ', 'Chak Ledger'),
      dateLabel: `${formatDisplayDate(todayISO(), settings.dateFormat)} (${tr('بروز ', '')}${getUrduWeekday(todayISO())})`,
      partyLabel: tr('کسٹمر کا نام', 'Customer Name'),
      partyName: selectedCustomer.name,
      partyPhone: selectedCustomer.phone,
      partyAddress: selectedCustomer.address,
      lastColTone: 'labour',
      dualTables: [
        {
          title: tr('چک بلز / مزدوری', 'Chak Bills / Labour'),
          headerBg: '#0B192C',
          headerTextColor: '#E5CF97',
          borderColor: '#1B3B6F',
          totalBg: '#E8EFF8',
          totalTextColor: '#0B192C',
          summaryBg: '#F4F7FC',
          summaryBorderColor: '#B8CBE3',
          headers: isEn ? ['Date', 'Bill / Feet', 'Amount'] : ['تاریخ', 'بل / تفصیل', 'رقم'],
          rows: customerBills.map((b) => [
            formatDisplayDate(b.date, settings.dateFormat),
            `${b.chakType}${b.title ? ` · ${b.title}` : ''}\n${formatNumber(b.totalFeet, 0)} ${tr('فٹ', 'ft')} · ${formatNumber(b.totalHundreds, 2)} ${tr('سینکڑے', '100s')}`,
            formatNumber(b.totalAmount, 0),
          ]),
          emptyText: tr('کوئی چک بل موجود نہیں', 'No bills yet'),
          totalRow: [
            tr('کل ٹوٹل', 'Total'),
            `${customerBills.length} ${tr('بل', 'bills')}`,
            formatNumber(bal.chakTotal, 0),
          ],
          summaryLines: [
            {
              label: tr('کل چک مزدوری', 'Total Chak Labour'),
              value: formatMoney(bal.chakTotal),
              bold: true,
            },
          ],
        },
        {
          title: tr('وصولی / ادائیگی / ایڈوانس', 'Paid / Received / Advance'),
          headerBg: '#8B6D2E',
          headerTextColor: '#FFFFFF',
          borderColor: '#C9A962',
          totalBg: '#FBF3E0',
          totalTextColor: '#6E5218',
          summaryBg: '#FDF9F0',
          summaryBorderColor: '#DFC27D',
          headers: isEn ? ['Date', 'Note', 'Amount'] : ['تاریخ', 'تفصیل / نوٹ', 'رقم'],
          rows: customerPayments.map((p) => [
            formatDisplayDate(p.date, settings.dateFormat),
            p.description || tr('ادائیگی / وصول', 'Paid / Received'),
            formatNumber(p.amount, 0),
          ]),
          emptyText: tr('کوئی ادائیگی درج نہیں', 'No payments yet'),
          totalRow: [
            tr('کل ٹوٹل', 'Total'),
            `${customerPayments.length} ${tr('وصولیاں', 'items')}`,
            formatNumber(bal.chakReceived, 0),
          ],
          summaryLines: [
            {
              label: tr('کل ادائیگی / وصول', 'Total Paid / Rec.'),
              value: formatMoney(bal.chakReceived),
              bold: true,
            },
          ],
        },
      ],
      metricBoxes: [
        {
          label: tr('کل چک بلز', 'Total Bills'),
          value: `${bal.chakBillCount}`,
          tone: 'default',
        },
        {
          label: tr('مجموعی مزدوری', 'Total Labour'),
          value: formatNumber(bal.chakTotal, 0),
          tone: 'sapphire',
        },
        {
          label: tr('مجموعی وصولی / ایڈوانس', 'Total Paid / Adv.'),
          value: formatNumber(bal.chakReceived, 0),
          tone: 'gold',
        },
      ],
      footerTotalLabel:
        bal.chakBalance > 0
          ? tr('باقی رقم (ہم نے دینی ہے)', 'Balance Due (We Owe)')
          : bal.chakBalance < 0
          ? tr('ایڈوانس (آپ کے ذمہ)', 'Advance (Receivable)')
          : tr('حساب مکمل برابر', 'Account Settled'),
      footerTotalValue: tr(`${abs} روپے`, `Rs ${abs}`),
      whatsappText: getChakShareText(),
      fileNameBase: selectedCustomer.name,
    });
  };

  const openDeleteCustomerModal = (customer: Customer) => {
    const b = getCustomerBalances(customer.id);
    const billCount = chakBills.filter((x) => !x.archived && x.customerId === customer.id).length;
    const payCount = chakPayments.filter((x) => !x.archived && x.customerId === customer.id).length;
    setDeleteCustomerTarget({
      customer,
      balance: b.chakBalance,
      billCount,
      payCount,
    });
  };

  const customerModals = (
    <>
      <CustomerFormModal
        open={!!editingCustomer}
        editing={editingCustomer}
        folderKey="chak"
        onClose={() => setEditingCustomer(null)}
      />
      <ConfirmModal
        open={!!deleteCustomerTarget}
        title={tr('چک کسٹمر حذف کریں', 'Delete Chak Customer')}
        message={
          deleteCustomerTarget
            ? (() => {
                const {customer: c, balance: balVal, billCount, payCount} = deleteCustomerTarget;
                const balWarning =
                  balVal > 0
                    ? tr(
                        ` توجہ: اس کھاتے میں ${formatNumber(balVal, 0)} روپے دینا باقی ہیں۔`,
                        ` Note: Rs ${formatNumber(balVal, 0)} is pending payable in this ledger.`
                      )
                    : balVal < 0
                    ? tr(
                        ` توجہ: اس کھاتے میں ${formatNumber(Math.abs(balVal), 0)} روپے ایڈوانس باقی ہیں۔`,
                        ` Note: Rs ${formatNumber(Math.abs(balVal), 0)} advance remains in this ledger.`
                      )
                    : '';
                const otherFolders = (c.folders ?? []).filter((f) => f !== 'chak').length > 0;
                const folderNote = otherFolders
                  ? tr(' باقی فولڈرز کا ریکارڈ محفوظ رہے گا۔', ' Records in other folders will stay safe.')
                  : '';
                return tr(
                  `کیا آپ واقعی "${c.name}" کو چک حساب سے حذف کرنا چاہتے ہیں؟ (${billCount} بل، ${payCount} وصولیاں "ہسٹری" میں محفوظ رہیں گی اور ہوم اسکرین پر نہیں دکھیں گی۔)${balWarning}${folderNote}`,
                  `Delete "${c.name}" from Chak account? (${billCount} bills, ${payCount} payments will move to History and be hidden from Home.)${balWarning}${folderNote}`
                );
              })()
            : ''
        }
        confirmLabel={tr('حذف کریں', 'Delete')}
        onCancel={() => setDeleteCustomerTarget(null)}
        onConfirm={async () => {
          if (deleteCustomerTarget) {
            const targetId = deleteCustomerTarget.customer.id;
            await removeCustomerFromChak(targetId);
            setDeleteCustomerTarget(null);
            if (customerId === targetId) {
              setCustomerId('');
              setQuickQty('');
              setQuickReceived('');
              setQuickTitle('');
              setQuantities({});
              setEditingBillId(null);
              setEditingBillNumber(undefined);
            }
          }
        }}
      />
      {showHistoryModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="no-print fixed inset-0 z-[105] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4 animate-fade-in"
          >
            <div className="w-full sm:max-w-lg max-h-[85vh] rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-[#0B192C]/10 overflow-hidden flex flex-col">
              <div className="w-10 h-1.5 bg-[#0B192C]/15 rounded-full mx-auto mt-2.5 sm:hidden" />
              <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B192C] text-white shrink-0">
                <div className="flex items-center gap-2">
                  <History className="w-5 h-5 text-[#E5CF97]" />
                  <div>
                    <h3 className="text-base font-bold">
                      {tr('چک ہسٹری (حذف شدہ ریکارڈ)', 'Chak History (Archived Records)')}
                    </h3>
                    <div className="text-[10px] text-white/75">
                      {tr(
                        'یہ ریکارڈ ہوم اسکرین کے کل حساب میں شامل نہیں ہوتے',
                        'These archived records are excluded from Home totals'
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistoryModal(false)}
                  className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
                  aria-label={tr('بند کریں', 'Close')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
                {deletedHistoryItems.length === 0 ? (
                  <div className="py-10 text-center text-xs sm:text-sm text-[#0B192C]/55">
                    {tr('کوئی حذف شدہ چک ریکارڈ موجود نہیں ہے۔', 'No archived chak records found.')}
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl bg-[#F2EFE9]/75 border border-[#C9A962]/40 px-3.5 py-2 flex items-center justify-between text-xs font-bold text-[#0B192C] tabular-nums">
                      <span>
                        {tr('کل بلز: ', 'Total Bills: ')}
                        {deletedHistoryItems.filter((i) => i.kind === 'bill').length}
                      </span>
                      <span>
                        {tr('کل وصولیاں: ', 'Total Payments: ')}
                        {formatMoney(
                          deletedHistoryItems
                            .filter((i) => i.kind === 'payment')
                            .reduce((s, i) => s + i.amount, 0)
                        )}
                      </span>
                    </div>
                    <div className="divide-y divide-[#0B192C]/8 rounded-xl border border-[#0B192C]/10 overflow-hidden">
                      {deletedHistoryItems.map((item) => (
                        <div
                          key={`${item.kind}-${item.id}`}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                            item.kind === 'payment' ? 'bg-[#EDF2F9]/40' : 'bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#0B192C] truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-[#0B192C]/65 truncate">
                              {item.title} · <span className="font-num">{formatDisplayDate(item.date, settings.dateFormat)}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className={`tabular-nums ${isEn ? 'text-right' : 'text-left'}`}>
                              <div
                                className={`text-xs sm:text-sm font-bold ${
                                  item.kind === 'payment' ? 'text-[#1B3B6F]' : 'text-[#0B192C]'
                                }`}
                              >
                                {formatMoney(item.amount, false)}
                              </div>
                              <div className="text-[9px] text-[#0B192C]/55">
                                {item.kind === 'payment' ? tr('وصولی', 'Payment') : tr('بل', 'Bill')}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                if (item.kind === 'bill') await deleteChakBill(item.id);
                                else await deleteChakPayment(item.id);
                              }}
                              className="w-8 h-8 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 flex items-center justify-center cursor-pointer"
                              aria-label={tr('مستقل حذف کریں', 'Delete permanently')}
                              title={tr('مستقل حذف کریں', 'Delete permanently')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );

  // Folder Customer Directory View
  if (!selectedCustomer || !bal) {
    return (
      <>
        <FolderCustomersList
          folderKey="chak"
          title={tr('چک حساب', 'Chak Calculator')}
          subtitle={tr(
            'اس فولڈر کے اپنے کسٹمرز · سائز 18 تا 5 فٹ (کٹنگ خودکار)',
            'Folder customers · Sizes 18 to 5 ft (auto cutting)'
          )}
          folderCustomerIds={chakCustomerIds}
          balanceMode="work"
          headerAction={
            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              className="h-[38px] px-3 rounded-xl bg-white border border-[#C9A962]/70 text-[#0B192C] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#F2EFE9] cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-[#8B6D2E]" />
              <span>{tr('ہسٹری', 'History')}</span>
              {deletedHistoryItems.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#0B192C] text-[#E5CF97] text-[10px] font-num leading-none">
                  {deletedHistoryItems.length}
                </span>
              )}
            </button>
          }
          getRowTotals={(cid) => {
            const b = getCustomerBalances(cid);
            return {
              gross: b.chakTotal,
              received: b.chakReceived,
              balance: b.chakBalance,
              extraLabel: b.chakBillCount > 0 ? `${b.chakBillCount} ${tr('بل', 'bills')}` : undefined,
            };
          }}
          onSelectCustomer={setCustomerId}
          onEditCustomer={(c) => setEditingCustomer(c)}
          onDeleteCustomer={openDeleteCustomerModal}
        />
        {customerModals}
      </>
    );
  }

  return (
    <div className="space-y-3.5 pb-6 animate-enter">
      {/* Sticky Top Back & PDF Bar */}
      <div className="sticky top-[56px] lg:top-0 z-20 -mx-3.5 px-3.5 py-2 bg-[#F2EFE9]/95 backdrop-blur-sm border-b border-[#0B192C]/8 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setCustomerId('');
            window.scrollTo({top: 0, behavior: 'auto'});
          }}
          className="h-[38px] px-3.5 rounded-xl bg-white border border-[#0B192C]/15 text-xs sm:text-sm font-bold text-[#0B192C] inline-flex items-center gap-1.5 hover:bg-[#F2EFE9] cursor-pointer shadow-xs"
        >
          <ArrowRight className={`w-4 h-4 ${isEn ? 'rotate-180' : ''}`} />
          <span>{tr('چک کسٹمرز', 'Chak Customers')}</span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openCombinedChakReport}
            className="h-[38px] px-3 rounded-xl bg-[#C9A962] text-[#0B192C] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#E5CF97] cursor-pointer shadow-xs"
          >
            <FileText className="w-4 h-4" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setEditingCustomer(selectedCustomer)}
            className="h-[38px] w-[38px] rounded-xl bg-white border border-[#0B192C]/15 text-[#0B192C] hover:bg-[#F2EFE9] flex items-center justify-center cursor-pointer shadow-xs"
            aria-label={tr('نام ترمیم کریں', 'Edit name')}
            title={tr('نام ترمیم کریں', 'Edit name')}
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => openDeleteCustomerModal(selectedCustomer)}
            className="h-[38px] w-[38px] rounded-xl bg-red-50 border border-red-200/70 text-red-700 hover:bg-red-100 flex items-center justify-center cursor-pointer shadow-xs"
            aria-label={tr('کسٹمر حذف کریں', 'Delete customer')}
            title={tr('کسٹمر حذف کریں', 'Delete customer')}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Customer Header + Live Balance Card */}
      <div className="rounded-2xl bg-[#0B192C] text-white p-4 border border-[#C9A962]/40 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#E5CF97] truncate">{selectedCustomer.name}</h2>
            <div className="text-xs text-white/75 flex items-center gap-1.5 flex-wrap">
              {selectedCustomer.address && (
                <span className="inline-flex items-center gap-0.5 text-[#E5CF97]/90">
                  <MapPin className="w-3 h-3" />
                  {selectedCustomer.address}
                </span>
              )}
              <span className="font-num">
                {selectedCustomer.phone || selectedCustomer.code} · {tr('ریٹ: ', 'Rate: ')}{ratePerHundred}/{tr('سینکڑا', '100')}
              </span>
            </div>
          </div>
          <div className={`shrink-0 ${isEn ? 'text-right' : 'text-left'}`}>
            <div className="text-[11px] text-[#E5CF97]">{balInfo.label}</div>
            <div className="text-xl font-bold tabular-nums">{tr(`${balInfo.formattedAbs} روپے`, `Rs ${balInfo.formattedAbs}`)}</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-center text-xs tabular-nums">
          <div>
            <div className="text-white/70">{tr('کل مزدوری', 'Total Labour')}</div>
            <div className="font-bold text-sm">{formatNumber(bal.chakTotal, 0)}</div>
          </div>
          <div>
            <div className="text-white/70">{tr('ادائیگی / وصول', 'Paid / Received')}</div>
            <div className="font-bold text-sm text-[#E5CF97]">{formatNumber(bal.chakReceived, 0)}</div>
          </div>
          <div>
            <div className="text-[#E5CF97]">{balInfo.shortLabel}</div>
            <div className="font-bold text-sm">{balInfo.formattedAbs}</div>
          </div>
        </div>
      </div>

      {/* SMS / WhatsApp Strip */}
      <div
        className={`rounded-2xl bg-white border border-[#0B192C]/10 shadow-xs grid grid-cols-2 divide-x ${
          isEn ? '' : 'divide-x-reverse'
        } divide-[#0B192C]/10`}
      >
        <button
          type="button"
          onClick={handleChakSms}
          className={`py-2.5 inline-flex items-center justify-center gap-2 text-xs font-bold text-[#0B192C] hover:bg-[#F2EFE9]/40 cursor-pointer ${
            isEn ? 'rounded-l-2xl' : 'rounded-r-2xl'
          }`}
        >
          <MessageSquare className="w-4 h-4 text-[#0B192C]" />
          <span>{tr('ایس ایم ایس', 'SMS')}</span>
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppShare(selectedCustomer.phone, getChakShareText())}
          className={`py-2.5 inline-flex items-center justify-center gap-2 text-xs font-bold text-[#1B3B6F] hover:bg-[#EDF2F9]/60 cursor-pointer ${
            isEn ? 'rounded-r-2xl' : 'rounded-l-2xl'
          }`}
        >
          <MessageCircle className="w-4 h-4 text-[#1B3B6F]" />
          <span>{tr('واٹس ایپ', 'WhatsApp')}</span>
        </button>
      </div>

      {/* Ultra-Simple 3-Input Single-Line Entry (Size + Qty + Payment Received) */}
      <form
        onSubmit={handleQuickSave}
        className="rounded-2xl bg-white p-4 border border-[#0B192C]/10 shadow-xs space-y-3"
      >
        {/* Native Overlay Date Picker + Weekday */}
        <label className="relative h-[46px] w-full rounded-xl bg-[#F2EFE9]/55 border border-[#0B192C]/15 px-3.5 flex items-center justify-between text-sm font-bold text-[#0B192C] cursor-pointer overflow-hidden">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#1B3B6F]" />
            <span>{tr('تاریخ', 'Date')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="font-num">{formatDisplayDate(date, settings.dateFormat)}</span>
            <span className="text-[#8B6D2E]">({tr('بروز ', '')}{getUrduWeekday(date)})</span>
          </span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>
        {/* 3 Chak Types */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F2EFE9]">
          {CHAK_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setChakType(t)}
              className={`h-[42px] rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                chakType === t ? 'bg-[#0B192C] text-[#E5CF97]' : 'text-[#0B192C]/75'
              }`}
            >
              {t === 'ناڑی چک'
                ? tr('ناڑی چک', 'Nari Chak')
                : t === 'کانا چک'
                ? tr('کانا چک', 'Kana Chak')
                : tr('پشاوری چک', 'Peshawari Chak')}
            </button>
          ))}
        </div>

        {!showFullTable ? (
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[#0B192C] mb-1.5">
                {tr('سائز (فٹ)', 'Size (ft)')}
              </label>
              <select
                value={quickSize}
                onChange={(e) => setQuickSize(Number(e.target.value))}
                className="w-full h-[54px] rounded-xl border-2 border-[#0B192C]/20 bg-[#F2EFE9]/40 px-2.5 text-base font-bold text-[#0B192C]"
              >
                {CHAK_SIZE_TABLE.map((row) => (
                  <option key={row.size} value={row.size}>
                    {row.size} {tr('فٹ', 'ft')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B192C] mb-1.5">{tr('تعداد', 'Quantity')}</label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={quickQty}
                onChange={(e) => setQuickQty(e.target.value)}
                placeholder="0"
                className="w-full h-[54px] rounded-xl border-2 border-[#0B192C]/20 bg-[#F2EFE9]/40 px-3 text-center text-xl font-bold font-num focus:outline-none focus:border-[#1B3B6F]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1B3B6F] mb-1.5">{tr('ادائیگی / وصول', 'Paid / Received')}</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={quickReceived}
                onChange={(e) => setQuickReceived(e.target.value)}
                placeholder="0"
                className="w-full h-[54px] rounded-xl border-2 border-[#1B3B6F]/45 bg-[#EDF2F9]/45 px-3 text-center text-xl font-bold font-num text-[#1B3B6F] focus:outline-none focus:border-[#1B3B6F]"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-[#0B192C]/15">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F2EFE9] text-[#0B192C]">
                    <th className={`px-2 py-2 ${isEn ? 'text-left' : 'text-right'}`}>{tr('سائز', 'Size')}</th>
                    <th className="px-2 py-2 text-center">{tr('کٹنگ', 'Cutting')}</th>
                    <th className="px-2 py-2 text-center">{tr('تعداد', 'Qty')}</th>
                    <th className={`px-2 py-2 ${isEn ? 'text-right' : 'text-left'}`}>{tr('مزدوری', 'Labour')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B192C]/10">
                  {CHAK_SIZE_TABLE.map(({size, cutting}) => {
                    const qty = quantities[size] || 0;
                    const rowAmt = ((qty * size * cutting) / 100) * (Number(ratePerHundred) || 0);
                    return (
                      <tr key={size} className={qty > 0 ? 'bg-[#1B3B6F]/8' : ''}>
                        <td className="px-2 py-1.5 font-bold">{size} {tr('فٹ', 'ft')}</td>
                        <td className="px-2 py-1.5 text-center font-num">{cutting}</td>
                        <td className="px-2 py-1 text-center">
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            value={qty === 0 ? '' : qty}
                            onChange={(e) =>
                              setQuantities((prev) => ({
                                ...prev,
                                [size]: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)),
                              }))
                            }
                            placeholder="0"
                            className="w-20 sm:w-24 h-[44px] rounded-xl border-2 border-[#0B192C]/20 bg-white text-center text-base font-bold font-num focus:outline-none focus:border-[#1B3B6F]"
                          />
                        </td>
                        <td className={`px-2 py-2 font-bold tabular-nums text-[#1B3B6F] ${isEn ? 'text-right' : 'text-left'}`}>
                          {qty > 0 ? formatNumber(rowAmt) : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1B3B6F] mb-1.5">
                {tr('ادائیگی / وصول (روپے)', 'Paid / Received (Rs)')}
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={quickReceived}
                onChange={(e) => setQuickReceived(e.target.value)}
                placeholder="0"
                className="w-full h-[52px] rounded-xl border-2 border-[#1B3B6F]/45 bg-[#EDF2F9]/45 px-3.5 text-lg font-bold font-num text-[#1B3B6F] focus:outline-none focus:border-[#1B3B6F]"
              />
            </div>
          </div>
        )}

        {/* Live Automatic Calculation Strip */}
        <div className="rounded-xl bg-[#F2EFE9]/75 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="text-[#0B192C]/80">
            {!showFullTable ? (
              <>
                {tr('کٹنگ: ', 'Cutting: ')}<strong>{quickCutting}</strong> · {tr('فٹ: ', 'Feet: ')}<strong>{formatNumber(quickCalc.totalFeet)}</strong> · {tr('مزدوری: ', 'Labour: ')}
                <strong className="text-[#0B192C]">{formatNumber(quickCalc.amount)}</strong>
              </>
            ) : (
              <>
                {tr('کل فٹ: ', 'Total Feet: ')}<strong>{formatNumber(tableTotals.totalFeet)}</strong> · {tr('مزدوری: ', 'Labour: ')}
                <strong className="text-[#0B192C]">{formatNumber(tableTotals.totalAmount)}</strong>
              </>
            )}
          </div>
          <div className={`font-bold ${projectedInfo.colorClass}`}>
            {tr('نیا ', 'New ')}{projectedInfo.shortLabel}: {projectedInfo.formattedAbs}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[160px] flex items-center gap-1.5">
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={tr('ایک لفظ نوٹ (اختیاری)', 'Short note (optional)')}
              className="flex-1 min-w-0 h-[48px] rounded-xl border border-[#0B192C]/20 px-3.5 text-sm sm:text-base focus:outline-none focus:border-[#1B3B6F]"
            />
            <VoiceInputButton
              onTranscript={(spoken) =>
                setQuickTitle((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))
              }
              className="w-[46px] h-[48px]"
            />
          </div>
          <button
            type="submit"
            className="h-[48px] px-7 rounded-xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white font-bold text-sm sm:text-base cursor-pointer whitespace-nowrap"
          >
            {editingBillId ? tr('اپڈیٹ کریں', 'Update') : tr('محفوظ کریں', 'Save')}
          </button>
        </div>

        {/* Toggle Full 14-row Table */}
        <button
          type="button"
          onClick={() => setShowFullTable((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B3B6F] hover:underline cursor-pointer"
        >
          {showFullTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>
            {showFullTable
              ? tr('سادہ 3 خانے دکھائیں', 'Show simple 3 inputs')
              : tr('مکمل جدول دیکھیں (18 تا 5 فٹ)', 'View full size table (18 to 5 ft)')}
          </span>
        </button>
      </form>

      {/* Side-by-Side Dual Account Tables (Chak Bills vs Payments/Advance) */}
      <div className="rounded-2xl bg-white border-2 border-[#0B192C] p-1 shadow-sm">
        <div className="rounded-xl border border-[#C9A962] p-2 sm:p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5 items-start">
            {/* Table 1: Chak Bills / Labour */}
            <div className="min-w-0 rounded-lg border border-[#1B3B6F] overflow-hidden bg-white">
              <div className="bg-[#0B192C] text-[#E5CF97] px-2 py-1.5 text-[10px] sm:text-xs font-extrabold text-center truncate">
                {tr('چک بلز / مزدوری', 'Bills / Labour')}
              </div>
              <div className="grid grid-cols-[1fr_auto] bg-[#0F223D] text-white text-[9px] sm:text-[10px] font-bold px-1.5 py-1">
                <div>{tr('بل / تاریخ', 'Bill / Date')}</div>
                <div className="text-center">{tr('رقم', 'Amt')}</div>
              </div>
              {customerBills.length === 0 ? (
                <div className="p-3 text-center text-[10px] text-[#0B192C]/50">
                  {tr('کوئی چک بل نہیں', 'No bills yet')}
                </div>
              ) : (
                <div className="divide-y divide-[#0B192C]/10 max-h-[420px] overflow-y-auto">
                  {customerBills.map((bill) => (
                    <div key={bill.id} className="p-1.5 hover:bg-[#EDF2F9]/50 space-y-1">
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0 leading-tight">
                          <div className="text-[10px] font-bold text-[#0B192C] truncate">
                            {bill.chakType}
                          </div>
                          <div className="text-[9px] text-[#0B192C]/65 font-num truncate">
                            {formatDisplayDate(bill.date, settings.dateFormat)} · {formatNumber(bill.totalFeet, 0)}{tr('ف', 'ft')}
                          </div>
                        </div>
                        <span className="text-[11px] font-extrabold text-[#0B192C] tabular-nums shrink-0">
                          {formatNumber(bill.totalAmount, 0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openBillReceipt(bill)}
                          className="p-1 rounded bg-[#C9A962]/25 text-[#0B192C] cursor-pointer"
                          aria-label={tr('رسید', 'Receipt')}
                        >
                          <FileText className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => loadBillForEdit(bill)}
                          className="p-1 rounded text-[#0B192C]/70 hover:bg-[#F2EFE9] cursor-pointer"
                          aria-label={tr('ترمیم', 'Edit')}
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteBillTarget(bill)}
                          className="p-1 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                          aria-label={tr('حذف', 'Delete')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="bg-[#E8EFF8] border-t border-[#1B3B6F] px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-extrabold text-[#0B192C]">
                <span className="truncate">{tr('کل مزدوری', 'Total')}</span>
                <span className="tabular-nums">{formatNumber(bal.chakTotal, 0)}</span>
              </div>
            </div>

            {/* Table 2: Payments / Received / Advance */}
            <div className="min-w-0 rounded-lg border border-[#C9A962] overflow-hidden bg-white">
              <div className="bg-[#8B6D2E] text-white px-2 py-1.5 text-[10px] sm:text-xs font-extrabold text-center truncate">
                {tr('وصولی / ادائیگی / ایڈوانس', 'Paid / Advance')}
              </div>
              <div className="grid grid-cols-[1fr_auto] bg-[#0F223D] text-white text-[9px] sm:text-[10px] font-bold px-1.5 py-1">
                <div>{tr('تاریخ و نوٹ', 'Date / Note')}</div>
                <div className="text-center">{tr('رقم', 'Amt')}</div>
              </div>
              {customerPayments.length === 0 ? (
                <div className="p-3 text-center text-[10px] text-[#0B192C]/50">
                  {tr('کوئی وصولی نہیں', 'No payments yet')}
                </div>
              ) : (
                <div className="divide-y divide-[#C9A962]/20 max-h-[420px] overflow-y-auto">
                  {customerPayments.map((p) => (
                    <div key={p.id} className="p-1.5 hover:bg-[#FDF8EC] flex items-center justify-between gap-1">
                      <div className="min-w-0 leading-tight">
                        <div className="text-[10px] font-bold text-[#0B192C] font-num truncate">
                          {formatDisplayDate(p.date, settings.dateFormat)}
                        </div>
                        <div className="text-[9px] text-[#6E5218] truncate mt-0.5">
                          {p.description || tr('ادائیگی / وصول', 'Paid / Received')}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <span className="text-[11px] font-extrabold text-[#6E5218] tabular-nums">
                          {formatNumber(p.amount, 0)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDeletePayTarget(p)}
                          className="p-1 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                          aria-label={tr('حذف', 'Delete')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="bg-[#FBF3E0] border-t border-[#C9A962] px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-extrabold text-[#6E5218]">
                <span className="truncate">{tr('کل وصولی', 'Total')}</span>
                <span className="tabular-nums">{formatNumber(bal.chakReceived, 0)}</span>
              </div>
            </div>
          </div>

          {/* 3 Summary Metric Boxes */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <div className="rounded-lg border border-[#94A3B8] bg-[#F8FAFC] px-2 py-1.5 text-center">
              <div className="text-[9px] sm:text-[10px] font-bold text-[#475569] truncate">
                {tr('کل چک بلز', 'Total Bills')}
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-[#0B192C] tabular-nums">
                {customerBills.length}
              </div>
            </div>
            <div className="rounded-lg border border-[#1B3B6F] bg-[#EDF2F9] px-2 py-1.5 text-center">
              <div className="text-[9px] sm:text-[10px] font-bold text-[#132E57] truncate">
                {tr('مجموعی مزدوری', 'Total Labour')}
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-[#0B192C] tabular-nums">
                {formatNumber(bal.chakTotal, 0)}
              </div>
            </div>
            <div className="rounded-lg border border-[#C9A962] bg-[#FDF8EC] px-2 py-1.5 text-center">
              <div className="text-[9px] sm:text-[10px] font-bold text-[#6E5218] truncate">
                {tr('مجموعی وصولی', 'Total Paid')}
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-[#0B192C] tabular-nums">
                {formatNumber(bal.chakReceived, 0)}
              </div>
            </div>
          </div>

          {/* Grand Total Banner */}
          <div className="rounded-lg bg-[#0B192C] border-2 border-[#C9A962] px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-extrabold text-[#E5CF97] truncate">
              {balInfo.label}
            </span>
            <span className="text-sm sm:text-base font-extrabold text-white tabular-nums shrink-0">
              {tr(`${balInfo.formattedAbs} روپے`, `Rs ${balInfo.formattedAbs}`)}
            </span>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={!!deleteBillTarget}
        title={tr('چک بل حذف کریں', 'Delete Chak Bill')}
        message={tr(
          `کیا آپ واقعی بل نمبر ${deleteBillTarget?.billNumber} حذف کرنا چاہتے ہیں؟`,
          `Are you sure you want to delete bill #${deleteBillTarget?.billNumber}?`
        )}
        confirmLabel={tr('حذف کریں', 'Delete')}
        onCancel={() => setDeleteBillTarget(null)}
        onConfirm={async () => {
          if (deleteBillTarget) {
            await deleteChakBill(deleteBillTarget.id);
            setDeleteBillTarget(null);
          }
        }}
      />
      <ConfirmModal
        open={!!deletePayTarget}
        title={tr('وصولی حذف کریں', 'Delete Payment')}
        message={tr(
          `کیا آپ واقعی ${formatMoney(deletePayTarget?.amount ?? 0)} کی وصولی حذف کرنا چاہتے ہیں؟`,
          `Are you sure you want to delete the payment of ${formatMoney(deletePayTarget?.amount ?? 0)}?`
        )}
        confirmLabel={tr('حذف کریں', 'Delete')}
        onCancel={() => setDeletePayTarget(null)}
        onConfirm={async () => {
          if (deletePayTarget) {
            await deleteChakPayment(deletePayTarget.id);
            setDeletePayTarget(null);
          }
        }}
      />
      {customerModals}
      <ReceiptPreviewModal data={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};
