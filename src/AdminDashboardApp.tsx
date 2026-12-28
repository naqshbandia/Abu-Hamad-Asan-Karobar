import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  LogOut,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Unlock,
  Users,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {BrandLogo} from './components/BrandLogo';
import {auth, db, googleProvider, handleFirestoreError, OperationType} from './firebase';
import {
  ADMIN_EMAIL,
  buildWhatsAppHref,
  normalizePhoneLast10,
} from './services/licenseService';

interface RegistrationRow {
  id: string;
  name: string;
  phone: string;
  phoneLast10: string;
  deviceId: string;
  platform: 'APK' | 'PWA' | 'WEB';
  status: 'pending' | 'verified' | 'blocked';
  feeType: 'new' | 'reunlock';
  attempts: number;
  lastError: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface LicenseRow {
  id: string;
  phone: string;
  phoneLast10: string;
  code: string;
  customerName: string;
  active: boolean;
  boundDeviceId: string;
  regId: string;
  notes: string;
  boundAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface BlacklistRow {
  key: string;
  kind: 'phone' | 'device';
  blocked: boolean;
  reason: string;
  updatedAt?: Timestamp | null;
}

interface DeviceRow {
  deviceId: string;
  name: string;
  phone: string;
  phoneLast10: string;
  platform: 'APK' | 'PWA' | 'WEB';
  appVersion: string;
  blocked: boolean;
  attempts: number;
  lastError: string;
  lastSeenAt?: Timestamp | null;
}

interface FeedbackRow {
  id: string;
  name: string;
  phone: string;
  deviceId: string;
  message: string;
  type: 'feedback' | 'alert' | 'support';
  status: 'new' | 'read';
  createdAt?: Timestamp | null;
}

interface OrderRow {
  id: string;
  name: string;
  phone: string;
  phoneLast10: string;
  deviceId: string;
  plan: 'new' | 'reunlock';
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  note: string;
  createdAt?: Timestamp | null;
}

type AdminTab = 'registrations' | 'licenses' | 'devices' | 'orders' | 'feedback' | 'blacklist';
type RegFilter = 'all' | 'pending' | 'verified' | 'suspicious' | 'blocked';

function generateSixDigitCode(): string {
  const buf = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  } else {
    buf[0] = Math.floor(Math.random() * 900000);
  }
  return String(100000 + (buf[0] % 900000));
}

function formatTs(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '-';
  try {
    return ts.toDate().toLocaleString('en-PK', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export default function AdminDashboardApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState('');

  const [tab, setTab] = useState<AdminTab>('registrations');
  const [regFilter, setRegFilter] = useState<RegFilter>('all');
  const [search, setSearch] = useState('');

  const [registrations, setRegistrations] = useState<RegistrationRow[]>([]);
  const [licenses, setLicenses] = useState<LicenseRow[]>([]);
  const [blacklist, setBlacklist] = useState<BlacklistRow[]>([]);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);

  // Manual code generator form
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualBusy, setManualBusy] = useState(false);
  const [lastIssued, setLastIssued] = useState<{
    name: string;
    phone: string;
    code: string;
    licenseId: string;
  } | null>(null);

  // Manual blacklist form
  const [blKey, setBlKey] = useState('');
  const [blKind, setBlKind] = useState<'phone' | 'device'>('phone');
  const [blReason, setBlReason] = useState('');

  const isAuthorizedAdmin =
    Boolean(user) &&
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    user?.emailVerified === true;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !isAuthorizedAdmin) return;

    const unsubs = [
      onSnapshot(
        query(collection(db, 'registrations'), orderBy('updatedAt', 'desc'), limit(150)),
        (snap) => {
          setRegistrations(snap.docs.map((d) => d.data() as RegistrationRow));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'registrations')
      ),
      onSnapshot(
        query(collection(db, 'licenses'), orderBy('updatedAt', 'desc'), limit(150)),
        (snap) => {
          setLicenses(snap.docs.map((d) => d.data() as LicenseRow));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'licenses')
      ),
      onSnapshot(
        query(collection(db, 'blacklist'), orderBy('updatedAt', 'desc'), limit(150)),
        (snap) => {
          setBlacklist(snap.docs.map((d) => d.data() as BlacklistRow));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'blacklist')
      ),
      onSnapshot(
        query(collection(db, 'devices'), orderBy('lastSeenAt', 'desc'), limit(150)),
        (snap) => {
          setDevices(snap.docs.map((d) => d.data() as DeviceRow));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'devices')
      ),
      onSnapshot(
        query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          setFeedback(snap.docs.map((d) => d.data() as FeedbackRow));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'feedback')
      ),
      onSnapshot(
        query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          setOrders(snap.docs.map((d) => d.data() as OrderRow));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      ),
    ];

    return () => unsubs.forEach((fn) => fn());
  }, [authReady, isAuthorizedAdmin]);

  const blockedKeysSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of blacklist) {
      if (b.blocked) s.add(b.key);
    }
    return s;
  }, [blacklist]);

  const kpis = useMemo(() => {
    const total = registrations.length;
    const pending = registrations.filter((r) => r.status === 'pending').length;
    const verified = registrations.filter((r) => r.status === 'verified').length;
    const suspicious = registrations.filter((r) => (r.attempts || 0) > 0).length;
    const blockedCount = blacklist.filter((b) => b.blocked).length;
    return {total, pending, verified, suspicious, blockedCount};
  }, [registrations, blacklist]);

  const q = search.trim().toLowerCase();

  const filteredRegistrations = useMemo(() => {
    return registrations.filter((r) => {
      if (regFilter === 'pending' && r.status !== 'pending') return false;
      if (regFilter === 'verified' && r.status !== 'verified') return false;
      if (regFilter === 'suspicious' && (r.attempts || 0) <= 0) return false;
      if (
        regFilter === 'blocked' &&
        r.status !== 'blocked' &&
        !blockedKeysSet.has(r.phoneLast10) &&
        !blockedKeysSet.has(r.deviceId)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.phoneLast10.includes(q) ||
        r.deviceId.includes(q)
      );
    });
  }, [registrations, regFilter, q, blockedKeysSet]);

  const filteredLicenses = useMemo(() => {
    if (!q) return licenses;
    return licenses.filter(
      (l) =>
        l.customerName.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.phoneLast10.includes(q) ||
        l.code.includes(q) ||
        l.boundDeviceId.includes(q)
    );
  }, [licenses, q]);

  const filteredDevices = useMemo(() => {
    if (!q) return devices;
    return devices.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        d.deviceId.includes(q)
    );
  }, [devices, q]);

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError('گوگل سائن ان مکمل نہیں ہو سکا۔ دوبارہ کوشش کریں۔');
    }
  };

  const issueLicenseForCustomer = async (params: {
    name: string;
    phone: string;
    regId?: string;
  }) => {
    const phoneLast10 = normalizePhoneLast10(params.phone);
    if (!phoneLast10) {
      showToast('درست 10 یا 11 ہندسوں کا نمبر درج کریں۔');
      return;
    }
    const code = generateSixDigitCode();
    const licenseId = `lic_${phoneLast10}_${code}`;
    const cleanPhone = params.phone.trim();
    const cleanName = params.name.trim() || 'کسٹمر';

    try {
      await setDoc(doc(db, 'licenses', licenseId), {
        id: licenseId,
        phone: cleanPhone,
        phoneLast10,
        code,
        customerName: cleanName,
        active: true,
        boundDeviceId: '',
        regId: params.regId || '',
        notes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (params.regId) {
        await updateDoc(doc(db, 'registrations', params.regId), {
          status: 'verified',
          updatedAt: serverTimestamp(),
        });
      }

      setLastIssued({name: cleanName, phone: cleanPhone, code, licenseId});
      showToast(`نیا 6 ہندسوں کا کوڈ (${code}) محفوظ ہو گیا!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `licenses/${licenseId}`);
    }
  };

  const handleManualGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualBusy(true);
    try {
      await issueLicenseForCustomer({name: manualName, phone: manualPhone});
      setManualName('');
      setManualPhone('');
    } finally {
      setManualBusy(false);
    }
  };

  const handleResetDevice = async (lic: LicenseRow) => {
    try {
      await updateDoc(doc(db, 'licenses', lic.id), {
        boundDeviceId: '',
        updatedAt: serverTimestamp(),
      });
      showToast(`${lic.customerName} کی ڈیوائس بائنڈنگ ری سیٹ ہو گئی۔`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `licenses/${lic.id}`);
    }
  };

  const handleToggleLicenseActive = async (lic: LicenseRow) => {
    try {
      await updateDoc(doc(db, 'licenses', lic.id), {
        active: !lic.active,
        updatedAt: serverTimestamp(),
      });
      showToast(lic.active ? 'لائسنس معطل کر دیا گیا۔' : 'لائسنس دوبارہ فعال کر دیا گیا۔');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `licenses/${lic.id}`);
    }
  };

  const setBlacklistStatus = async (params: {
    key: string;
    kind: 'phone' | 'device';
    blocked: boolean;
    reason?: string;
    regId?: string;
  }) => {
    const cleanKey = params.key.replace(/\D/g, '');
    if (!/^[0-9]{4,15}$/.test(cleanKey)) {
      showToast('درست فون یا 4 ہندسوں کی Device ID لکھیں۔');
      return;
    }
    try {
      await setDoc(doc(db, 'blacklist', cleanKey), {
        key: cleanKey,
        kind: params.kind,
        blocked: params.blocked,
        reason: (params.reason || 'ایڈمن کی طرف سے بلاک').slice(0, 240),
        updatedAt: serverTimestamp(),
      });
      if (params.regId) {
        await updateDoc(doc(db, 'registrations', params.regId), {
          status: params.blocked ? 'blocked' : 'pending',
          updatedAt: serverTimestamp(),
        });
      }
      showToast(params.blocked ? `${cleanKey} بلاک کر دیا گیا۔` : `${cleanKey} ان بلاک کر دیا گیا۔`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `blacklist/${cleanKey}`);
    }
  };

  const handleOrderStatus = async (ord: OrderRow, status: 'approved' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'orders', ord.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      showToast(status === 'approved' ? 'آرڈر منظور ہو گیا۔' : 'آرڈر مسترد کر دیا گیا۔');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${ord.id}`);
    }
  };

  const handleMarkFeedbackRead = async (fb: FeedbackRow) => {
    try {
      await updateDoc(doc(db, 'feedback', fb.id), {status: 'read'});
      showToast('پیغام پڑھا ہوا مارک ہو گیا۔');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `feedback/${fb.id}`);
    }
  };

  const welcomeMessage = (name: string, phone: string, code: string) =>
    [
      `السلام علیکم ${name}!`,
      'آپ کی *ابوحماد آسان کاروبار* ایپ منظور ہو گئی ہے۔',
      `موبائل نمبر: ${phone}`,
      `آپ کا مستقل 6 ہندسوں کا کوڈ: *${code}*`,
      'ایپ کھول کر یہ نمبر اور کوڈ درج کریں۔ یہ کوڈ صرف آپ کے ایک موبائل کے لیے محفوظ رہے گا۔ شکریہ!',
    ].join('\n');

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#092D26] text-white flex items-center justify-center p-6">
        <div className="w-8 h-8 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
      </div>
    );
  }

  // Strictly authorized Google Sign-In Gate (NO hardcoded password or PIN)
  if (!user || !isAuthorizedAdmin) {
    return (
      <div dir="rtl" className="min-h-dvh bg-[#092D26] flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-6 border-2 border-[#D4AF37] shadow-2xl text-center space-y-4 animate-enter">
          <div className="flex justify-center">
            <BrandLogo size={68} />
          </div>
          <div>
            <h1 className="font-nastaliq text-2xl font-bold text-[#092D26]">
              ابوحماد ایڈمن پینل
            </h1>
            <p className="text-xs text-[#092D26]/65 mt-1">
              صرف مجاز گوگل اکاؤنٹ ({ADMIN_EMAIL}) سے لاگ ان کریں
            </p>
          </div>

          {user && !isAuthorizedAdmin && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-800 space-y-2">
              <p>رسائی مسترد: {user.email} کو ایڈمن اجازت نہیں ہے۔</p>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="h-[34px] px-3 rounded-lg bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                سائن آؤٹ کریں
              </button>
            </div>
          )}

          {authError && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs font-semibold text-red-800">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full h-[46px] rounded-2xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <ShieldCheck className="w-4 h-4 text-[#E4C56E]" />
            <span>Google کے ساتھ ایڈمن لاگ ان</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-dvh bg-[#F8F0DF] text-[#092D26] pb-12 overflow-x-clip">
      {/* Top Sticky Admin Header */}
      <header className="sticky top-0 z-30 bg-[#092D26] text-white px-4 h-[58px] border-b border-[#D4AF37]/35 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size={36} />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#E4C56E] truncate">ابوحماد ایڈمن پینل</div>
            <div className="text-[10px] text-white/65 truncate font-num">{user.email}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>لاگ آؤٹ</span>
        </button>
      </header>

      <main className="max-w-5xl mx-auto p-3.5 sm:p-6 space-y-4">
        {/* Toast */}
        {toast && (
          <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-auto sm:bottom-6 sm:left-6 z-50 rounded-xl bg-[#092D26] text-[#E4C56E] border border-[#D4AF37] px-4 py-3 text-xs font-bold shadow-2xl">
            {toast}
          </div>
        )}

        {/* Newly Issued Code Alert Strip */}
        {lastIssued && (
          <div className="rounded-2xl bg-emerald-50 border-2 border-[#155C47] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-[#155C47]">
                کوڈ جاری ہو گیا — {lastIssued.name} ({lastIssued.phone})
              </div>
              <div className="text-2xl font-bold font-num tracking-[0.2em] text-[#092D26]">
                {lastIssued.code}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(lastIssued.code);
                    showToast('کوڈ کاپی ہو گیا۔');
                  } catch {
                    showToast('کاپی ممکن نہ ہوا۔');
                  }
                }}
                className="h-[38px] px-3 rounded-xl bg-white border border-[#155C47]/30 text-xs font-bold text-[#092D26] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>کاپی</span>
              </button>
              <a
                href={buildWhatsAppHref(
                  lastIssued.phone,
                  welcomeMessage(lastIssued.name, lastIssued.phone, lastIssued.code)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="h-[38px] px-3.5 rounded-xl bg-[#25D366] text-[#092D26] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>واٹس ایپ پر بھیجیں</span>
              </a>
              <button
                type="button"
                onClick={() => setLastIssued(null)}
                className="h-[38px] px-3 rounded-xl bg-[#092D26]/10 text-xs font-bold cursor-pointer"
              >
                بند کریں
              </button>
            </div>
          </div>
        )}

        {/* KPI Filter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {[
            {key: 'all' as RegFilter, label: 'کل کسٹمرز', value: kpis.total, icon: Users, tone: 'text-[#092D26]'},
            {key: 'pending' as RegFilter, label: 'پینڈنگ درخواستیں', value: kpis.pending, icon: Clock, tone: 'text-[#8F6E17]'},
            {key: 'verified' as RegFilter, label: 'تصدیق شدہ صارفین', value: kpis.verified, icon: CheckCircle2, tone: 'text-[#155C47]'},
            {key: 'suspicious' as RegFilter, label: 'مشتبہ کوششیں', value: kpis.suspicious, icon: AlertTriangle, tone: 'text-orange-700'},
            {key: 'blocked' as RegFilter, label: 'بلیک لسٹ', value: kpis.blockedCount, icon: Ban, tone: 'text-red-700'},
          ].map((card) => {
            const Icon = card.icon;
            const active = tab === 'registrations' && regFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => {
                  setTab('registrations');
                  setRegFilter(card.key);
                }}
                className={`rounded-2xl bg-white p-3.5 border text-right shadow-xs cursor-pointer transition-all ${
                  active ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/40' : 'border-[#092D26]/10 hover:border-[#D4AF37]'
                }`}
              >
                <Icon className={`w-4 h-4 mb-1.5 ${card.tone}`} />
                <div className="text-xl font-bold font-num text-[#092D26]">{card.value}</div>
                <div className="text-[11px] font-semibold text-[#092D26]/65 truncate">{card.label}</div>
              </button>
            );
          })}
        </div>

        {/* Manual 6-Digit Code Generator */}
        <form
          onSubmit={handleManualGenerate}
          className="rounded-2xl bg-white p-4 border border-[#092D26]/10 shadow-xs space-y-3"
        >
          <div className="text-sm font-bold text-[#092D26] inline-flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#155C47]" />
            <span>دستی 6 ہندسوں کا مستقل کوڈ جنریٹر</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="کسٹمر کا نام"
              className="h-[42px] rounded-xl border border-[#092D26]/20 px-3 text-sm"
            />
            <input
              type="tel"
              required
              value={manualPhone}
              onChange={(e) => setManualPhone(e.target.value)}
              placeholder="موبائل نمبر (مثلاً 03001234567)"
              className="h-[42px] rounded-xl border border-[#092D26]/20 px-3 text-sm font-num text-right"
            />
            <button
              type="submit"
              disabled={manualBusy}
              className="h-[42px] rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
            >
              {manualBusy ? 'بن رہا ہے...' : '6 ہندسوں کا کوڈ بنائیں'}
            </button>
          </div>
        </form>

        {/* Search + Navigation Tabs */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#092D26]/50 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="نام، موبائل نمبر یا Device ID تلاش کریں..."
              className="w-full h-[44px] rounded-2xl bg-white border border-[#092D26]/15 pr-10 pl-3 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {[
              {key: 'registrations' as AdminTab, label: `رجسٹریشنز (${registrations.length})`, icon: Users},
              {key: 'licenses' as AdminTab, label: `لائسنسز (${licenses.length})`, icon: KeyRound},
              {key: 'devices' as AdminTab, label: `ڈیوائسز (${devices.length})`, icon: Smartphone},
              {key: 'orders' as AdminTab, label: `آرڈرز (${orders.length})`, icon: ShoppingBag},
              {key: 'feedback' as AdminTab, label: `فیڈبیک (${feedback.filter((f) => f.status === 'new').length})`, icon: MessageSquareText},
              {key: 'blacklist' as AdminTab, label: `بلیک لسٹ (${blacklist.filter((b) => b.blocked).length})`, icon: ShieldAlert},
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`h-[38px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                    tab === t.key
                      ? 'bg-[#092D26] text-[#E4C56E] border-[#D4AF37]'
                      : 'bg-white text-[#092D26]/80 border-[#092D26]/15'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        {tab === 'registrations' && (
          <div className="space-y-2.5">
            {filteredRegistrations.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center text-xs text-[#092D26]/60 border border-[#092D26]/10">
                اس فلٹر میں کوئی رجسٹریشن موجود نہیں۔
              </div>
            ) : (
              filteredRegistrations.map((r) => {
                const isBlocked =
                  r.status === 'blocked' ||
                  blockedKeysSet.has(r.phoneLast10) ||
                  blockedKeysSet.has(r.deviceId);
                return (
                  <div
                    key={r.id}
                    className={`rounded-2xl bg-white p-4 border shadow-xs space-y-2.5 ${
                      isBlocked
                        ? 'border-red-300 bg-red-50/30'
                        : r.attempts > 0
                        ? 'border-orange-300'
                        : 'border-[#092D26]/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-[#092D26]">{r.name}</div>
                        <div className="text-xs text-[#092D26]/70 font-num mt-0.5">
                          {r.phone} · ID: {r.deviceId} · {r.platform}
                        </div>
                        <div className="text-[11px] text-[#092D26]/55 mt-0.5">
                          {formatTs(r.updatedAt || r.createdAt)}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${
                            isBlocked
                              ? 'bg-red-100 text-red-800'
                              : r.status === 'verified'
                              ? 'bg-emerald-100 text-[#155C47]'
                              : 'bg-amber-100 text-[#8F6E17]'
                          }`}
                        >
                          {isBlocked ? 'بلاک' : r.status === 'verified' ? 'تصدیق شدہ' : 'پینڈنگ'}
                        </span>
                        {r.attempts > 0 && (
                          <span className="rounded-full bg-orange-100 text-orange-800 px-2.5 py-0.5">
                            غلط کوششیں: {r.attempts}
                          </span>
                        )}
                      </div>
                    </div>

                    {r.lastError && (
                      <div className="text-[11px] text-orange-800 bg-orange-50 rounded-lg px-2.5 py-1.5">
                        آخری خرابی: {r.lastError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          issueLicenseForCustomer({
                            name: r.name,
                            phone: r.phone,
                            regId: r.id,
                          })
                        }
                        className="h-[36px] px-3 rounded-xl bg-[#155C47] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>نیا 6 ہندسوں کا کوڈ بنائیں</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setBlacklistStatus({
                            key: r.phoneLast10,
                            kind: 'phone',
                            blocked: !blockedKeysSet.has(r.phoneLast10),
                            regId: r.id,
                          })
                        }
                        className={`h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                          blockedKeysSet.has(r.phoneLast10)
                            ? 'bg-emerald-100 text-[#155C47]'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {blockedKeysSet.has(r.phoneLast10) ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                        <span>{blockedKeysSet.has(r.phoneLast10) ? 'فون ان بلاک' : 'فون بلاک'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setBlacklistStatus({
                            key: r.deviceId,
                            kind: 'device',
                            blocked: !blockedKeysSet.has(r.deviceId),
                            regId: r.id,
                          })
                        }
                        className={`h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                          blockedKeysSet.has(r.deviceId)
                            ? 'bg-emerald-100 text-[#155C47]'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>{blockedKeysSet.has(r.deviceId) ? 'ڈیوائس ان بلاک' : 'ڈیوائس بلاک'}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'licenses' && (
          <div className="space-y-2.5">
            {filteredLicenses.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center text-xs text-[#092D26]/60 border border-[#092D26]/10">
                کوئی لائسنس کوڈ موجود نہیں۔
              </div>
            ) : (
              filteredLicenses.map((lic) => (
                <div key={lic.id} className="rounded-2xl bg-white p-4 border border-[#092D26]/10 shadow-xs space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#092D26]">{lic.customerName || 'کسٹمر'}</div>
                      <div className="text-xs text-[#092D26]/70 font-num">{lic.phone}</div>
                      <div className="text-xs font-bold text-[#155C47] font-num mt-1">
                        کوڈ: <span className="text-base tracking-wider">{lic.code}</span>
                      </div>
                    </div>
                    <div className="text-left space-y-1 text-[11px] font-bold">
                      <div
                        className={`rounded-full px-2.5 py-0.5 inline-block ${
                          lic.active ? 'bg-emerald-100 text-[#155C47]' : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {lic.active ? 'فعال' : 'معطل'}
                      </div>
                      <div className="text-[#092D26]/70 font-num">
                        {lic.boundDeviceId ? `بائنڈ: ${lic.boundDeviceId}` : 'کسی فون سے بائنڈ نہیں'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={buildWhatsAppHref(
                        lic.phone,
                        welcomeMessage(lic.customerName || 'کسٹمر', lic.phone, lic.code)
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-[34px] px-3 rounded-xl bg-[#25D366] text-[#092D26] text-xs font-bold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>واٹس ایپ</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleResetDevice(lic)}
                      className="h-[34px] px-3 rounded-xl bg-[#F8F0DF] border border-[#D4AF37] text-[#092D26] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>ڈیوائس ری سیٹ</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleLicenseActive(lic)}
                      className={`h-[34px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                        lic.active ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-[#155C47]'
                      }`}
                    >
                      {lic.active ? 'کوڈ بند کریں' : 'کوڈ چالو کریں'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'devices' && (
          <div className="space-y-2">
            {filteredDevices.map((d) => (
              <div key={d.deviceId} className="rounded-2xl bg-white p-3.5 border border-[#092D26]/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-[#092D26]">
                    {d.name || 'نامعلوم صارف'} <span className="font-num text-xs text-[#8F6E17]">(ID: {d.deviceId})</span>
                  </div>
                  <div className="text-[11px] text-[#092D26]/65 font-num">
                    {d.phone || '-'} · {d.platform} · v{d.appVersion} · {formatTs(d.lastSeenAt)}
                  </div>
                  {d.lastError && <div className="text-[11px] text-orange-700 mt-0.5">{d.lastError}</div>}
                </div>
                <div className="flex items-center gap-2">
                  {d.attempts > 0 && (
                    <span className="rounded-full bg-orange-100 text-orange-800 px-2.5 py-0.5 text-[11px] font-bold">
                      کوششیں: {d.attempts}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setBlacklistStatus({
                        key: d.deviceId,
                        kind: 'device',
                        blocked: !blockedKeysSet.has(d.deviceId),
                      })
                    }
                    className={`h-[34px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                      blockedKeysSet.has(d.deviceId) ? 'bg-emerald-100 text-[#155C47]' : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {blockedKeysSet.has(d.deviceId) ? 'ان بلاک' : 'بلاک'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'orders' && (
          <div className="space-y-2">
            {orders.map((o) => (
              <div key={o.id} className="rounded-2xl bg-white p-3.5 border border-[#092D26]/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm">{o.name} — {o.amount} روپے</div>
                  <div className="text-[11px] text-[#092D26]/65 font-num">
                    {o.phone} · ID: {o.deviceId} · {o.plan === 'new' ? 'نئی رجسٹریشن' : 'دوبارہ ان لاک'} · {formatTs(o.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    o.status === 'approved'
                      ? 'bg-emerald-100 text-[#155C47]'
                      : o.status === 'rejected'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-[#8F6E17]'
                  }`}>
                    {o.status === 'approved' ? 'منظور' : o.status === 'rejected' ? 'مسترد' : 'پینڈنگ'}
                  </span>
                  {o.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(o, 'approved')}
                        className="h-[32px] px-2.5 rounded-lg bg-[#155C47] text-white text-xs font-bold cursor-pointer"
                      >
                        منظور
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(o, 'rejected')}
                        className="h-[32px] px-2.5 rounded-lg bg-red-100 text-red-800 text-xs font-bold cursor-pointer"
                      >
                        مسترد
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'feedback' && (
          <div className="space-y-2">
            {feedback.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center text-xs text-[#092D26]/60 border border-[#092D26]/10">
                کوئی فیڈبیک یا الرٹ موجود نہیں۔
              </div>
            ) : (
              feedback.map((fb) => (
                <div key={fb.id} className={`rounded-2xl bg-white p-4 border space-y-1.5 ${fb.status === 'new' ? 'border-[#D4AF37]' : 'border-[#092D26]/10'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#092D26]">
                      {fb.name || 'کسٹمر'} · <span className="font-num">{fb.phone || '-'}</span> · ID: <span className="font-num">{fb.deviceId || '-'}</span>
                    </div>
                    {fb.status === 'new' && (
                      <button
                        type="button"
                        onClick={() => handleMarkFeedbackRead(fb)}
                        className="h-[28px] px-2.5 rounded-lg bg-[#155C47] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>پڑھ لیا</span>
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-[#092D26]/90 leading-relaxed">{fb.message}</p>
                  <div className="text-[10px] text-[#092D26]/50">{formatTs(fb.createdAt)}</div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'blacklist' && (
          <div className="space-y-3">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await setBlacklistStatus({
                  key: blKind === 'phone' ? normalizePhoneLast10(blKey) || blKey : blKey,
                  kind: blKind,
                  blocked: true,
                  reason: blReason || 'ایڈمن کی طرف سے بلاک',
                });
                setBlKey('');
                setBlReason('');
              }}
              className="rounded-2xl bg-white p-4 border border-[#092D26]/10 grid grid-cols-1 sm:grid-cols-4 gap-2"
            >
              <select
                value={blKind}
                onChange={(e) => setBlKind(e.target.value as 'phone' | 'device')}
                className="h-[40px] rounded-xl border border-[#092D26]/20 px-2.5 text-xs font-bold"
              >
                <option value="phone">فون نمبر</option>
                <option value="device">ڈیوائس آئی ڈی (4 ہندسے)</option>
              </select>
              <input
                type="text"
                required
                value={blKey}
                onChange={(e) => setBlKey(e.target.value)}
                placeholder={blKind === 'phone' ? '03001234567' : '4821'}
                className="h-[40px] rounded-xl border border-[#092D26]/20 px-3 text-sm font-num text-right"
              />
              <input
                type="text"
                value={blReason}
                onChange={(e) => setBlReason(e.target.value)}
                placeholder="وجہ (اختیاری)"
                className="h-[40px] rounded-xl border border-[#092D26]/20 px-3 text-xs"
              />
              <button
                type="submit"
                className="h-[40px] rounded-xl bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                بلاک کریں
              </button>
            </form>

            <div className="space-y-2">
              {blacklist.map((b) => (
                <div key={b.key} className="rounded-2xl bg-white p-3.5 border border-[#092D26]/10 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm font-num text-[#092D26]">
                      {b.key} <span className="text-xs font-sans text-[#092D26]/65">({b.kind === 'phone' ? 'فون' : 'ڈیوائس'})</span>
                    </div>
                    <div className="text-[11px] text-[#092D26]/65">{b.reason} · {formatTs(b.updatedAt)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBlacklistStatus({key: b.key, kind: b.kind, blocked: !b.blocked, reason: b.reason})}
                    className={`h-[34px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                      b.blocked ? 'bg-emerald-100 text-[#155C47]' : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {b.blocked ? 'ان بلاک کریں' : 'دوبارہ بلاک کریں'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
