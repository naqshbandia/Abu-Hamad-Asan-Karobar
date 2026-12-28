import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Ban,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Home,
  KeyRound,
  LogOut,
  MessageCircle,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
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
import {auth, db, googleProvider, handleFirestoreError, OperationType} from './firebase';
import {
  ADMIN_EMAIL,
  buildWhatsAppHref,
  computeFormulaUnlockCode,
  LICENSE_CONFIG,
  normalizePhoneLast10,
} from './services/licenseService';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'}>;
}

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

type AdminSection = 'customers' | 'licenses' | 'devices' | 'inbox' | 'blacklist';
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
      hour12: true,
    });
  } catch {
    return '-';
  }
}

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // Ignore audio context autoplay errors
  }
}

export default function AdminDashboardApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState('');

  const [section, setSection] = useState<AdminSection>('customers');
  const [regFilter, setRegFilter] = useState<RegFilter>('all');
  const [search, setSearch] = useState('');
  const [showGenerator, setShowGenerator] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState('');

  // Live monitoring controls
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('abuhamad_admin_sound') !== 'off';
    } catch {
      return true;
    }
  });
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [wakeActive, setWakeActive] = useState(false);
  const wakeLockRef = useRef<{release: () => Promise<void>} | null>(null);
  const seenRegIdsRef = useRef<Set<string> | null>(null);
  const [newAlertsCount, setNewAlertsCount] = useState(0);

  const [registrations, setRegistrations] = useState<RegistrationRow[]>([]);
  const [licenses, setLicenses] = useState<LicenseRow[]>([]);
  const [blacklist, setBlacklist] = useState<BlacklistRow[]>([]);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);

  // Manual code generator & offline formula calculator
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualDeviceId, setManualDeviceId] = useState('');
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

  // Admin PWA Install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  const isAuthorizedAdmin =
    Boolean(user) &&
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    user?.emailVerified === true;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  const triggerLiveNotification = (title: string, body: string) => {
    if (soundOn) playAlertChime();
    showToast(`${title} — ${body}`);
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          icon: './admin-icon-192.png',
          badge: './admin-icon-192.png',
        });
      } catch {
        // Ignore if browser disallows constructor Notification on Android Chrome
      }
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as {standalone?: boolean}).standalone === true;
    setIsInstalled(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      showToast('ایڈمن کنٹرول ایپ انسٹال ہو گئی!');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      void wakeLockRef.current?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!authReady || !isAuthorizedAdmin) return;

    const unsubs = [
      onSnapshot(
        query(collection(db, 'registrations'), orderBy('updatedAt', 'desc'), limit(150)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as RegistrationRow);
          if (seenRegIdsRef.current === null) {
            seenRegIdsRef.current = new Set(rows.map((r) => r.id));
          } else {
            let fresh = 0;
            for (const row of rows) {
              if (!seenRegIdsRef.current.has(row.id)) {
                seenRegIdsRef.current.add(row.id);
                fresh += 1;
                if (row.status === 'pending') {
                  triggerLiveNotification(
                    'نئی کسٹمر رجسٹریشن',
                    `${row.name} (${row.phone}) — ID: ${row.deviceId}`
                  );
                }
              }
            }
            if (fresh > 0) setNewAlertsCount((c) => c + fresh);
          }
          setRegistrations(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'registrations')
      ),
      onSnapshot(
        query(collection(db, 'licenses'), orderBy('updatedAt', 'desc'), limit(150)),
        (snap) => setLicenses(snap.docs.map((d) => d.data() as LicenseRow)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'licenses')
      ),
      onSnapshot(
        query(collection(db, 'blacklist'), orderBy('updatedAt', 'desc'), limit(150)),
        (snap) => setBlacklist(snap.docs.map((d) => d.data() as BlacklistRow)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'blacklist')
      ),
      onSnapshot(
        query(collection(db, 'devices'), orderBy('lastSeenAt', 'desc'), limit(150)),
        (snap) => setDevices(snap.docs.map((d) => d.data() as DeviceRow)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'devices')
      ),
      onSnapshot(
        query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => setFeedback(snap.docs.map((d) => d.data() as FeedbackRow)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'feedback')
      ),
      onSnapshot(
        query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => setOrders(snap.docs.map((d) => d.data() as OrderRow)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      ),
    ];

    return () => unsubs.forEach((fn) => fn());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, isAuthorizedAdmin]);

  const blockedKeysSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of blacklist) {
      if (b.blocked) s.add(b.key);
    }
    return s;
  }, [blacklist]);

  const latestLicenseLookup = useMemo(() => {
    const byRegId = new Map<string, LicenseRow>();
    const byPhone = new Map<string, LicenseRow>();
    for (const lic of licenses) {
      if (lic.regId && !byRegId.has(lic.regId)) byRegId.set(lic.regId, lic);
      if (lic.phoneLast10 && !byPhone.has(lic.phoneLast10)) byPhone.set(lic.phoneLast10, lic);
    }
    return {byRegId, byPhone};
  }, [licenses]);

  const kpis = useMemo(() => {
    const total = registrations.length;
    const pending = registrations.filter((r) => r.status === 'pending').length;
    const verified = registrations.filter((r) => r.status === 'verified').length;
    const suspiciousIds = new Set<string>();
    for (const r of registrations) {
      if ((r.attempts || 0) > 0) suspiciousIds.add(r.deviceId || r.id);
    }
    for (const d of devices) {
      if ((d.attempts || 0) > 0) suspiciousIds.add(d.deviceId);
    }
    const blockedCount = blacklist.filter((b) => b.blocked).length;
    const inboxCount =
      feedback.filter((f) => f.status === 'new').length +
      orders.filter((o) => o.status === 'pending').length;
    return {
      total,
      pending,
      verified,
      suspicious: suspiciousIds.size,
      blockedCount,
      inboxCount,
    };
  }, [registrations, devices, blacklist, feedback, orders]);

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

  const suspiciousOnlyDevices = useMemo(() => {
    const coveredDeviceIds = new Set(
      registrations.filter((r) => (r.attempts || 0) > 0).map((r) => r.deviceId)
    );
    return filteredDevices.filter((d) => (d.attempts || 0) > 0 && !coveredDeviceIds.has(d.deviceId));
  }, [filteredDevices, registrations]);

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError('گوگل سائن ان مکمل نہیں ہو سکا۔ دوبارہ کوشش کریں۔');
    }
  };

  const handleInstallAdminPwa = async () => {
    if (!installPrompt) {
      showToast('براؤزر مینیو (⋮) کھول کر "Add to Home screen" یا "Install app" پر کلک کریں۔');
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleRequestNotification = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('اس براؤزر میں اسکرین نوٹیفکیشن دستیاب نہیں۔');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      triggerLiveNotification('اسکرین نوٹیفکیشن فعال ہو گئے', 'اب ہر نئی رجسٹریشن پر فوراً الرٹ ملے گا۔');
    }
  };

  const handleToggleWakeLock = async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: {request: (t: 'screen') => Promise<{release: () => Promise<void>}>};
      };
      if (!nav.wakeLock) {
        showToast('اس فون پر Wake Lock دستیاب نہیں۔');
        return;
      }
      if (wakeActive && wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        setWakeActive(false);
        showToast('اسکرین لاک نارمل کر دیا گیا۔');
      } else {
        wakeLockRef.current = await nav.wakeLock.request('screen');
        setWakeActive(true);
        showToast('اسکرین آن رکھنے کا موڈ فعال ہے!');
      }
    } catch {
      showToast('Wake Lock فعال نہ ہو سکا۔');
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    try {
      window.localStorage.setItem('abuhamad_admin_sound', next ? 'on' : 'off');
    } catch {
      // ignore
    }
    if (next) playAlertChime();
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`کوڈ (${code}) کاپی ہو گیا۔`);
    } catch {
      showToast('کاپی ممکن نہ ہوا۔');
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
      showToast(`منظور ہو گیا — نیا کوڈ (${code}) بن گیا!`);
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

  const handleDeleteRegistration = async (regId: string) => {
    try {
      await deleteDoc(doc(db, 'registrations', regId));
      setConfirmDeleteId('');
      showToast('رجسٹریشن حذف کر دی گئی۔');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `registrations/${regId}`);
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
      `آپ کا مستقل ان لاک کوڈ: *${code}*`,
      'ایپ کھول کر یہ کوڈ درج کریں۔ شکریہ!',
    ].join('\n');

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#031410] text-white flex items-center justify-center p-6">
        <div className="w-8 h-8 rounded-full border-2 border-[#eab308] border-t-transparent animate-spin" />
      </div>
    );
  }

  // Strictly authorized Google Sign-In Gate (NO hardcoded password or PIN)
  if (!user || !isAuthorizedAdmin) {
    return (
      <div
        dir="rtl"
        className="min-h-dvh bg-gradient-to-b from-[#041f19] via-[#031511] to-[#020d0a] flex items-center justify-center p-4"
      >
        <div className="w-full max-w-sm rounded-3xl bg-[#07241e] p-6 border border-[#eab308]/60 shadow-2xl text-center space-y-4 animate-enter">
          <div className="flex justify-center">
            <img
              src="./admin-icon-192.png"
              alt="ابوحماد ایڈمن کنٹرول ایپ"
              className="w-[78px] h-[78px] rounded-2xl border-2 border-[#eab308]/80 shadow-lg object-cover"
            />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#fde047]">
              ابوحماد گرافکس • ایڈمن کنٹرول ایپ
            </h1>
            <p className="text-xs text-[#99f6e4]/80 mt-1.5 leading-relaxed">
              صرف مجاز گوگل اکاؤنٹ (<span className="font-num">{ADMIN_EMAIL}</span>) سے لاگ ان کریں
            </p>
          </div>

          {user && !isAuthorizedAdmin && (
            <div className="rounded-xl bg-red-950/70 border border-red-500/50 p-3 text-xs font-bold text-red-200 space-y-2">
              <p>رسائی مسترد: {user.email} کو ایڈمن اجازت نہیں ہے۔</p>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="h-[34px] px-3 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                سائن آؤٹ کریں
              </button>
            </div>
          )}

          {authError && (
            <div className="rounded-xl bg-red-950/70 border border-red-500/50 p-2.5 text-xs font-bold text-red-200">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full h-[48px] rounded-2xl bg-gradient-to-b from-[#fde047] via-[#eab308] to-[#ca8a04] text-[#052019] font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            <ShieldCheck className="w-5 h-5" />
            <span>Google کے ساتھ ایڈمن لاگ ان</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="min-h-dvh bg-gradient-to-b from-[#041f19] via-[#031612] to-[#020f0c] text-white pb-12 overflow-x-clip"
    >
      <main className="max-w-lg mx-auto px-3 py-3 space-y-3">
        {/* Toast */}
        {toast && (
          <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-auto sm:bottom-6 sm:left-6 z-50 rounded-2xl bg-[#063228] text-[#fde047] border border-[#eab308] px-4 py-3 text-xs font-bold shadow-2xl text-center">
            {toast}
          </div>
        )}

        {/* Top Gold-Bordered Control Header (Screenshots 2) */}
        <header className="rounded-[22px] bg-[#041b16] border border-[#eab308]/80 p-3.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)] space-y-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-11 h-11 rounded-[14px] bg-[#eab308] text-[#062019] flex items-center justify-center shrink-0 shadow-sm">
                <Shield className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[15.5px] font-extrabold text-[#fde047] truncate">
                  ابوحماد گرافکس • ایڈمن کنٹرول ایپ
                </div>
                <div className="text-[11px] font-semibold text-[#5eead4]/85 truncate mt-0.5">
                  لائیو کسٹمر مانیٹرنگ، OTP و ریموٹ بلیک لسٹ
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-white/10">
            <a
              href="./index.html"
              className="h-[34px] px-3 rounded-xl bg-[#0a2c24] border border-[#eab308]/45 text-[#fde047] text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
              <span>مرکزی ایپ</span>
            </a>
            <button
              type="button"
              onClick={handleInstallAdminPwa}
              className={`h-[34px] px-3 rounded-xl text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                isInstalled
                  ? 'bg-[#064e3b] border-[#34d399]/50 text-[#d1fae5]'
                  : 'bg-[#eab308] border-[#fde047] text-[#052019]'
              }`}
            >
              {isInstalled ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>{isInstalled ? 'انسٹال ہے' : 'انسٹال'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGenerator((prev) => !prev)}
              aria-label="کوڈ جنریٹر"
              className="w-[34px] h-[34px] rounded-xl bg-[#0a2c24] border border-[#eab308]/45 text-[#fde047] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="h-[34px] px-3 rounded-xl bg-[#4c0519] border border-[#fb7185]/45 text-[#fda4af] text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer mr-auto"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>لاگ آؤٹ</span>
            </button>
          </div>
        </header>

        {/* Live Updates Banner */}
        {(newAlertsCount > 0 || kpis.pending > 0) && (
          <button
            type="button"
            onClick={() => {
              setNewAlertsCount(0);
              setSection('customers');
              setRegFilter('pending');
            }}
            className="w-full rounded-[18px] bg-[#042f26] border border-[#10b981]/80 px-4 py-2.5 text-center text-[13px] font-extrabold text-[#34d399] shadow-md cursor-pointer"
          >
            🔔{' '}
            {newAlertsCount > 0
              ? `ابھی ${newAlertsCount} نئی کسٹمر اپڈیٹس موصول ہوئیں!`
              : `${kpis.pending} نئے کسٹمرز منظوری و OTP کے انتظار میں ہیں`}
          </button>
        )}

        {/* Master Control Monitoring Panel */}
        <section className="rounded-[22px] bg-[#05231d] border border-[#10b981]/35 p-3.5 space-y-2.5 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-[14px] font-extrabold text-[#fde047]">
                کسٹمر ایڈیشن ماسٹر کنٹرول
              </div>
              <div className="text-[11.5px] font-bold text-white/85 flex items-center gap-1.5 flex-wrap">
                <span>قدرت اللہ خان</span>
                <span>•</span>
                <span className="font-num">{LICENSE_CONFIG.adminWhatsappNumber}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-[#34d399]">
                  <span className="w-2 h-2 rounded-full bg-[#10b981]" />
                  آن لائن
                </span>
              </div>
            </div>
            <span className="rounded-lg bg-[#042f26] border border-[#10b981]/45 px-2.5 py-1 text-[10.5px] font-bold text-[#6ee7b7] shrink-0">
              لائیو مانیٹرنگ فعال ہے
            </span>
          </div>

          <button
            type="button"
            onClick={handleRequestNotification}
            className={`w-full h-[40px] rounded-xl font-extrabold text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              notifPerm === 'granted'
                ? 'bg-[#059669] text-white'
                : 'bg-[#064e3b] border border-[#10b981]/50 text-[#d1fae5]'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>
              {notifPerm === 'granted'
                ? 'اسکرین نوٹیفکیشن فعال ہے ✓'
                : 'اسکرین نوٹیفکیشن فعال کریں'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleSound}
              className="h-[38px] rounded-xl bg-[#042f26] border border-[#10b981]/40 text-[#a7f3d0] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-red-300" />}
              <span>{soundOn ? 'آواز: آن' : 'آواز: بند'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerLiveNotification('ٹیسٹ الرٹ', 'آپ کے ایڈمن الرٹس صحیح کام کر رہے ہیں۔')
              }
              className="h-[38px] rounded-xl bg-[#182623] border border-white/15 text-[#fde047] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>ٹیسٹ الرٹ</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('inbox')}
              className="h-[38px] rounded-xl bg-[#0a261f] border border-[#eab308]/55 text-[#fde047] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer relative"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>ان باکس / پیغامات</span>
              {kpis.inboxCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#e11d48] text-white text-[10px] font-extrabold inline-flex items-center justify-center">
                  {kpis.inboxCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleWakeLock}
              className={`h-[38px] rounded-xl border text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                wakeActive
                  ? 'bg-[#854d0e]/50 border-[#fde047] text-[#fde047]'
                  : 'bg-[#182623] border-white/15 text-white/85'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{wakeActive ? 'اسکرین آن ہے' : 'اسکرین آن رکھیں'}</span>
            </button>
          </div>
        </section>

        {/* Newly Issued Code Highlight Strip */}
        {lastIssued && (
          <div className="rounded-2xl bg-[#06382b] border-2 border-[#34d399] p-3.5 space-y-2.5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11.5px] font-bold text-[#6ee7b7]">
                  کوڈ جاری ہو گیا — {lastIssued.name} ({lastIssued.phone})
                </div>
                <div className="text-2xl font-extrabold font-num tracking-[0.2em] text-[#fde047]">
                  {lastIssued.code}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastIssued(null)}
                className="text-xs font-bold text-white/60 hover:text-white cursor-pointer"
              >
                بند
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void copyCode(lastIssued.code)}
                className="flex-1 h-[38px] rounded-xl bg-white/10 border border-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
                className="flex-[1.5] h-[38px] rounded-xl bg-[#10b981] text-[#022c22] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4 fill-current" />
                <span>واٹس ایپ کوڈ بھیجیں</span>
              </a>
            </div>
          </div>
        )}

        {/* 2-Column KPI Cards Grid (Screenshot 3) */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSection('customers');
              setRegFilter('all');
            }}
            className={`rounded-[20px] bg-[#04241c] p-3.5 text-center border-2 cursor-pointer transition ${
              section === 'customers' && regFilter === 'all'
                ? 'border-[#fde047] shadow-[0_0_16px_rgba(250,204,21,0.25)]'
                : 'border-[#eab308]/55'
            }`}
          >
            <div className="text-[30px] font-extrabold font-num text-[#fde047] leading-none">
              {kpis.total}
            </div>
            <div className="text-[13px] font-extrabold text-white mt-1.5">کل کسٹمرز</div>
            <div className="text-[10.5px] font-bold text-[#fde047]/80 mt-0.5">فہرست کھولیں ▾</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('customers');
              setRegFilter('pending');
            }}
            className={`relative rounded-[20px] bg-[#052432] p-3.5 text-center border-2 cursor-pointer transition ${
              section === 'customers' && regFilter === 'pending'
                ? 'border-[#38bdf8]'
                : 'border-[#0284c7]/55'
            }`}
          >
            {kpis.pending > 0 && (
              <span className="absolute top-2 left-2 rounded-full bg-[#fde047] text-[#052019] px-2 py-0.5 text-[9.5px] font-extrabold">
                {kpis.pending} نیا
              </span>
            )}
            <div className="text-[30px] font-extrabold font-num text-[#38bdf8] leading-none">
              {kpis.pending}
            </div>
            <div className="text-[13px] font-extrabold text-white mt-1.5">نئے / OTP انتظار</div>
            <div className="text-[10.5px] font-bold text-[#7dd3fc] mt-0.5">فہرست کھولیں ▾</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('customers');
              setRegFilter('verified');
            }}
            className={`rounded-[20px] bg-[#052b21] p-3.5 text-center border-2 cursor-pointer transition ${
              section === 'customers' && regFilter === 'verified'
                ? 'border-[#34d399]'
                : 'border-[#10b981]/55'
            }`}
          >
            <div className="text-[30px] font-extrabold font-num text-[#34d399] leading-none">
              {kpis.verified}
            </div>
            <div className="text-[13px] font-extrabold text-white mt-1.5">تصدیق شدہ (ان لاک)</div>
            <div className="text-[10.5px] font-bold text-[#6ee7b7] mt-0.5">فہرست کھولیں ▾</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('customers');
              setRegFilter('suspicious');
            }}
            className={`rounded-[20px] bg-[#2a1d06] p-3.5 text-center border-2 cursor-pointer transition ${
              section === 'customers' && regFilter === 'suspicious'
                ? 'border-[#fbbf24]'
                : 'border-[#d97706]/55'
            }`}
          >
            <div className="text-[30px] font-extrabold font-num text-[#fbbf24] leading-none">
              {kpis.suspicious}
            </div>
            <div className="text-[13px] font-extrabold text-white mt-1.5">مشکوک الرٹ</div>
            <div className="text-[10.5px] font-bold text-[#fde68a] mt-0.5">فہرست کھولیں ▾</div>
          </button>

          <button
            type="button"
            onClick={() => setShowGenerator((prev) => !prev)}
            className={`rounded-[20px] bg-[#1a2208] p-3.5 text-center border-2 cursor-pointer transition ${
              showGenerator ? 'border-[#fde047]' : 'border-[#a16207]/60'
            }`}
          >
            <div className="flex justify-center text-[#fde047] h-[30px] items-center">
              <KeyRound className="w-7 h-7" />
            </div>
            <div className="text-[13px] font-extrabold text-[#fde047] mt-1.5">کوپن کوڈ جنریٹر</div>
            <div className="text-[10.5px] font-bold text-white/75 mt-0.5">کوڈ بنائیں ▾</div>
          </button>

          <button
            type="button"
            onClick={() => setSection('blacklist')}
            className={`rounded-[20px] bg-[#2d0c16] p-3.5 text-center border-2 cursor-pointer transition ${
              section === 'blacklist' ? 'border-[#fb7185]' : 'border-[#e11d48]/55'
            }`}
          >
            <div className="text-[30px] font-extrabold font-num text-[#fb7185] leading-none">
              {kpis.blockedCount}
            </div>
            <div className="text-[13px] font-extrabold text-white mt-1.5">ریموٹ بلیک لسٹ</div>
            <div className="text-[10.5px] font-bold text-[#fda4af] mt-0.5">فہرست کھولیں ▾</div>
          </button>
        </section>

        {/* Collapsible Formula Code Calculator & License Generator */}
        {showGenerator && (() => {
          const liveFormula = computeFormulaUnlockCode(manualPhone, manualDeviceId);
          const phoneDigits = manualPhone.replace(/\D/g, '');
          const last4 = phoneDigits.length >= 4 ? phoneDigits.slice(-4) : '';
          return (
            <form
              onSubmit={handleManualGenerate}
              className="rounded-[20px] bg-[#06281f] border border-[#eab308]/70 p-3.5 space-y-2.5 animate-enter"
            >
              <div className="text-sm font-extrabold text-[#fde047] inline-flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                <span>فارمولا کوڈ کیلکولیٹر (5050 + آخری 4 + Device ID)</span>
              </div>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="کسٹمر کا نام"
                className="w-full h-[42px] rounded-xl bg-[#031712] border border-white/20 px-3 text-sm text-white placeholder:text-white/45"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="tel"
                  required
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  placeholder="موبائل (03001234567)"
                  className="w-full h-[42px] rounded-xl bg-[#031712] border border-white/20 px-3 text-sm font-num text-left text-white placeholder:text-white/45"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={manualDeviceId}
                  onChange={(e) => setManualDeviceId(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="ڈیوائس ID (0437)"
                  className="w-full h-[42px] rounded-xl bg-[#031712] border border-white/20 px-3 text-sm font-num text-center text-white placeholder:text-white/45"
                />
              </div>

              {liveFormula && (
                <div className="rounded-xl bg-[#031410] border border-[#10b981] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#a7f3d0]">
                    <span className="font-num">5050 + {last4} + {Number(manualDeviceId)} =</span>
                    <span className="font-num text-2xl font-extrabold text-[#fde047] tracking-wider">
                      {liveFormula}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void copyCode(liveFormula)}
                      className="flex-1 h-[36px] rounded-xl bg-white/10 border border-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>کاپی</span>
                    </button>
                    <a
                      href={buildWhatsAppHref(
                        manualPhone,
                        welcomeMessage(manualName.trim() || 'کسٹمر', manualPhone.trim(), liveFormula)
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-[1.5] h-[36px] rounded-xl bg-[#059669] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5 fill-current" />
                      <span>واٹس ایپ کوڈ</span>
                    </a>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={manualBusy}
                className="w-full h-[40px] rounded-xl bg-gradient-to-b from-[#fde047] via-[#eab308] to-[#ca8a04] text-[#052019] font-extrabold text-xs cursor-pointer disabled:opacity-60"
              >
                {manualBusy ? 'بن رہا ہے...' : 'اختیاری: Firestore میں 6 ہندسوں کا کوڈ بھی محفوظ کریں'}
              </button>
            </form>
          );
        })()}

        {/* Section Switcher Pills */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {[
            {key: 'customers' as AdminSection, label: `کسٹمرز (${registrations.length})`},
            {key: 'licenses' as AdminSection, label: `لائسنسز (${licenses.length})`},
            {key: 'devices' as AdminSection, label: `ڈیوائسز (${devices.length})`},
            {key: 'inbox' as AdminSection, label: `ان باکس (${kpis.inboxCount})`},
            {key: 'blacklist' as AdminSection, label: `بلیک لسٹ (${kpis.blockedCount})`},
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key)}
              className={`h-[34px] px-3 rounded-xl text-[11.5px] font-bold shrink-0 cursor-pointer border ${
                section === item.key
                  ? 'bg-[#eab308] text-[#052019] border-[#fde047]'
                  : 'bg-[#06241d] text-white/80 border-white/15'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Search & Customer List Header Box (Screenshot 3) */}
        <div className="rounded-[20px] bg-[#041f19] border border-white/12 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-[#fde047]">
              تمام رجسٹرڈ کسٹمرز (Customer List)
            </span>
            <span className="text-white/70 font-bold">{filteredRegistrations.length} ریکارڈز</span>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-[#475569] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="نام، موبائل نمبر یا ڈیوائس آئی ڈی تلاش کریں..."
              className="w-full h-[44px] rounded-2xl bg-white text-[#092D26] pr-10 pl-3 text-sm font-semibold placeholder:text-[#64748b] focus:outline-none focus:ring-2 focus:ring-[#eab308]"
            />
          </div>
        </div>

        {/* Customers Tab (Screenshots 3 & 4 Cards) */}
        {section === 'customers' && (
          <div className="space-y-2.5">
            {filteredRegistrations.length === 0 &&
            !(regFilter === 'suspicious' && suspiciousOnlyDevices.length > 0) ? (
              <div className="rounded-[20px] bg-[#05231d] border border-white/12 p-8 text-center text-xs font-bold text-white/60">
                اس فلٹر میں کوئی ریکارڈ موجود نہیں۔
              </div>
            ) : (
              filteredRegistrations.map((r) => {
                const isBlocked =
                  r.status === 'blocked' ||
                  blockedKeysSet.has(r.phoneLast10) ||
                  blockedKeysSet.has(r.deviceId);
                const feeAmount =
                  r.feeType === 'reunlock'
                    ? LICENSE_CONFIG.reunlockFee
                    : LICENSE_CONFIG.newCustomerFee;
                const matchedLic =
                  latestLicenseLookup.byRegId.get(r.id) ||
                  latestLicenseLookup.byPhone.get(r.phoneLast10);
                return (
                  <article
                    key={r.id}
                    className={`rounded-[22px] bg-[#05231d] border p-3.5 space-y-2.5 shadow-lg ${
                      isBlocked
                        ? 'border-[#e11d48]/70'
                        : r.attempts > 0
                        ? 'border-[#f59e0b]/70'
                        : r.status === 'verified'
                        ? 'border-[#10b981]/60'
                        : 'border-[#10b981]/35'
                    }`}
                  >
                    {/* Card Top Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <span className="text-[15.5px] font-extrabold text-[#fde047] truncate">
                          {r.name}
                        </span>
                        <span className="rounded-md bg-white/10 border border-white/15 px-1.5 py-0.5 text-[10px] font-extrabold text-white/90 font-num">
                          {r.platform}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold shrink-0 inline-flex items-center gap-1 ${
                          isBlocked
                            ? 'bg-[#881337] text-[#fecdd3]'
                            : r.status === 'verified'
                            ? 'bg-[#065f46] text-[#a7f3d0]'
                            : 'bg-[#0369a1] text-[#e0f2fe]'
                        }`}
                      >
                        {isBlocked ? (
                          <Ban className="w-3 h-3" />
                        ) : r.status === 'verified' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>
                          {isBlocked
                            ? 'بلاک'
                            : r.status === 'verified'
                            ? 'تصدیق شدہ'
                            : 'نیا (OTP انتظار)'}
                        </span>
                      </span>
                    </div>

                    {/* Inner Dark Details Box */}
                    <div className="rounded-2xl bg-[#031410] border border-white/10 px-3 py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="font-bold text-white/90">
                          موبائل: <span className="font-num text-white">{r.phone}</span>
                        </div>
                        <div className="font-bold text-white/90">
                          ڈیوائس: <span className="font-num text-[#34d399]">ID: {r.deviceId}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-white/60">
                        <span className="font-bold text-[#fde68a]">
                          فیس: {feeAmount} روپے ({r.feeType === 'reunlock' ? 'پرانا' : 'نیا'})
                        </span>
                        <span className="font-num">{formatTs(r.updatedAt || r.createdAt)}</span>
                      </div>
                    </div>

                    {r.attempts > 0 && (
                      <div className="rounded-xl bg-[#451a03] border border-[#f59e0b]/45 px-2.5 py-1.5 text-[11px] font-bold text-[#fde68a]">
                        غلط کوششیں: {r.attempts} {r.lastError ? `· ${r.lastError}` : ''}
                      </div>
                    )}

                    {/* License Code & Action Row */}
                    {(() => {
                      const formulaCode = computeFormulaUnlockCode(r.phone, r.deviceId);
                      const activeCode = matchedLic?.code || formulaCode;
                      return (
                        <div className="space-y-2 pt-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-bold text-white/75">
                              {matchedLic ? 'لائسنس کوڈ:' : 'فارمولا OTP کوڈ:'}
                            </span>
                            {activeCode ? (
                              <div className="flex items-center gap-1.5">
                                <span className="rounded-lg bg-[#042f26] border border-[#10b981] px-3 py-1 font-num font-extrabold text-[15px] tracking-[0.14em] text-[#34d399]">
                                  {activeCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void copyCode(activeCode)}
                                  className="w-8 h-8 rounded-lg bg-[#0a2d25] border border-white/20 text-white flex items-center justify-center cursor-pointer"
                                  aria-label="کاپی"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="rounded-lg bg-[#3b2606] border border-[#d97706]/55 px-2.5 py-1 text-[11px] font-extrabold text-[#fde047]">
                                منظوری کے انتظار میں
                              </span>
                            )}
                          </div>

                          {/* Action Buttons */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activeCode && (
                              <a
                                href={buildWhatsAppHref(
                                  r.phone,
                                  welcomeMessage(r.name, r.phone, activeCode)
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 h-[38px] px-2.5 rounded-xl bg-[#059669] hover:bg-[#10b981] text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5"
                              >
                                <MessageCircle className="w-3.5 h-3.5 fill-current" />
                                <span>واٹس ایپ کوڈ</span>
                              </a>
                            )}

                            {matchedLic ? (
                              <button
                                type="button"
                                onClick={() => void handleResetDevice(matchedLic)}
                                className="flex-1 h-[38px] px-2.5 rounded-xl bg-[#0369a1] hover:bg-[#0284c7] text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>ڈیوائس ری سیٹ</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void issueLicenseForCustomer({
                                    name: r.name,
                                    phone: r.phone,
                                    regId: r.id,
                                  })
                                }
                                className="flex-1 h-[38px] px-3 rounded-xl bg-gradient-to-b from-[#fde047] via-[#eab308] to-[#ca8a04] text-[#052019] text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>منظور کریں</span>
                              </button>
                            )}

                        <button
                          type="button"
                          onClick={() =>
                            void setBlacklistStatus({
                              key: r.phoneLast10,
                              kind: 'phone',
                              blocked: !blockedKeysSet.has(r.phoneLast10),
                              regId: r.id,
                            })
                          }
                          className={`h-[38px] px-3 rounded-xl text-[12px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                            blockedKeysSet.has(r.phoneLast10)
                              ? 'bg-[#065f46] text-[#a7f3d0]'
                              : 'bg-[#e11d48] text-white'
                          }`}
                        >
                          {blockedKeysSet.has(r.phoneLast10) ? (
                            <Unlock className="w-3.5 h-3.5" />
                          ) : (
                            <Ban className="w-3.5 h-3.5" />
                          )}
                          <span>{blockedKeysSet.has(r.phoneLast10) ? 'ان بلاک' : 'فوری بلاک'}</span>
                        </button>

                        {confirmDeleteId === r.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteRegistration(r.id)}
                            className="h-[38px] px-2.5 rounded-xl bg-red-700 text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            تصدیق؟
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(r.id)}
                            aria-label="حذف کریں"
                            className="w-[38px] h-[38px] rounded-xl bg-[#041b16] border border-white/15 text-white/60 hover:text-red-400 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
                  </article>
                );
              })
            )}

            {regFilter === 'suspicious' &&
              suspiciousOnlyDevices.map((d) => (
                <article
                  key={`susp_${d.deviceId}`}
                  className="rounded-[22px] bg-[#241604] border border-[#f59e0b]/70 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-sm text-[#fde68a]">
                        {d.name || 'غیر رجسٹرڈ ڈیوائس'}
                      </div>
                      <div className="text-xs text-white/75 font-num mt-0.5">
                        {d.phone || '-'} · ID: {d.deviceId} · {d.platform}
                      </div>
                    </div>
                    <span className="rounded-full bg-[#b45309] text-white px-2.5 py-0.5 text-[10.5px] font-bold">
                      غلط کوششیں: {d.attempts}
                    </span>
                  </div>
                  {d.lastError && (
                    <div className="text-[11px] text-[#fde68a]/90">{d.lastError}</div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void setBlacklistStatus({
                        key: d.deviceId,
                        kind: 'device',
                        blocked: !blockedKeysSet.has(d.deviceId),
                      })
                    }
                    className={`h-[34px] px-3 rounded-xl text-xs font-extrabold cursor-pointer ${
                      blockedKeysSet.has(d.deviceId)
                        ? 'bg-[#065f46] text-[#a7f3d0]'
                        : 'bg-[#e11d48] text-white'
                    }`}
                  >
                    {blockedKeysSet.has(d.deviceId) ? 'ڈیوائس ان بلاک' : 'ڈیوائس بلاک'}
                  </button>
                </article>
              ))}
          </div>
        )}

        {/* Licenses Tab */}
        {section === 'licenses' && (
          <div className="space-y-2.5">
            {filteredLicenses.map((lic) => (
              <div
                key={lic.id}
                className="rounded-[20px] bg-[#05231d] border border-[#10b981]/35 p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm text-[#fde047]">
                      {lic.customerName || 'کسٹمر'}
                    </div>
                    <div className="text-xs text-white/75 font-num">{lic.phone}</div>
                    <div className="font-num font-extrabold text-lg text-[#34d399] tracking-widest mt-0.5">
                      {lic.code}
                    </div>
                  </div>
                  <div className="text-left space-y-1 text-[11px] font-bold">
                    <span
                      className={`rounded-full px-2.5 py-0.5 inline-block ${
                        lic.active ? 'bg-[#065f46] text-[#a7f3d0]' : 'bg-[#881337] text-[#fecdd3]'
                      }`}
                    >
                      {lic.active ? 'فعال' : 'معطل'}
                    </span>
                    <div className="text-white/65 font-num">
                      {lic.boundDeviceId ? `بائنڈ: ${lic.boundDeviceId}` : 'ان بائنڈ'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <a
                    href={buildWhatsAppHref(
                      lic.phone,
                      welcomeMessage(lic.customerName || 'کسٹمر', lic.phone, lic.code)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-[34px] px-3 rounded-xl bg-[#059669] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5 fill-current" />
                    <span>واٹس ایپ</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleResetDevice(lic)}
                    className="h-[34px] px-3 rounded-xl bg-[#0369a1] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>ڈیوائس ری سیٹ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleLicenseActive(lic)}
                    className={`h-[34px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                      lic.active ? 'bg-[#e11d48] text-white' : 'bg-[#065f46] text-[#a7f3d0]'
                    }`}
                  >
                    {lic.active ? 'کوڈ بند کریں' : 'کوڈ چالو کریں'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Devices Tab */}
        {section === 'devices' && (
          <div className="space-y-2">
            {filteredDevices.map((d) => (
              <div
                key={d.deviceId}
                className="rounded-[20px] bg-[#05231d] border border-white/12 p-3.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-[#fde047] truncate">
                    {d.name || 'نامعلوم'}{' '}
                    <span className="font-num text-xs text-[#34d399]">(ID: {d.deviceId})</span>
                  </div>
                  <div className="text-[11px] text-white/65 font-num truncate">
                    {d.phone || '-'} · {d.platform} · v{d.appVersion} · {formatTs(d.lastSeenAt)}
                  </div>
                  {d.lastError && <div className="text-[11px] text-[#fde68a] mt-0.5">{d.lastError}</div>}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void setBlacklistStatus({
                      key: d.deviceId,
                      kind: 'device',
                      blocked: !blockedKeysSet.has(d.deviceId),
                    })
                  }
                  className={`h-[34px] px-3 rounded-xl text-xs font-bold shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                    blockedKeysSet.has(d.deviceId)
                      ? 'bg-[#065f46] text-[#a7f3d0]'
                      : 'bg-[#e11d48] text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{blockedKeysSet.has(d.deviceId) ? 'ان بلاک' : 'بلاک'}</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Inbox Tab (Orders + Feedback) */}
        {section === 'inbox' && (
          <div className="space-y-3">
            <div className="text-xs font-extrabold text-[#fde047]">نئے آرڈرز ({orders.length})</div>
            {orders.map((o) => (
              <div
                key={o.id}
                className="rounded-[18px] bg-[#05231d] border border-white/12 p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-extrabold text-white">
                    {o.name} — {o.amount} روپے
                  </div>
                  <div className="text-[11px] text-white/60 font-num">
                    {o.phone} · ID: {o.deviceId} · {formatTs(o.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {o.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleOrderStatus(o, 'approved')}
                        className="h-[30px] px-2.5 rounded-lg bg-[#059669] text-white text-[11px] font-bold cursor-pointer"
                      >
                        منظور
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleOrderStatus(o, 'rejected')}
                        className="h-[30px] px-2.5 rounded-lg bg-[#e11d48] text-white text-[11px] font-bold cursor-pointer"
                      >
                        مسترد
                      </button>
                    </>
                  ) : (
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-bold">
                      {o.status === 'approved' ? 'منظور' : 'مسترد'}
                    </span>
                  )}
                </div>
              </div>
            ))}

            <div className="text-xs font-extrabold text-[#fde047] pt-2">
              فیڈبیک و الرٹس ({feedback.length})
            </div>
            {feedback.length === 0 ? (
              <div className="rounded-[18px] bg-[#05231d] border border-white/10 p-6 text-center text-xs text-white/55">
                کوئی پیغام موجود نہیں۔
              </div>
            ) : (
              feedback.map((fb) => (
                <div
                  key={fb.id}
                  className={`rounded-[18px] bg-[#05231d] border p-3 space-y-1.5 ${
                    fb.status === 'new' ? 'border-[#eab308]' : 'border-white/12'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#fde047]">
                    <span>
                      {fb.name || 'کسٹمر'} · <span className="font-num">{fb.phone || '-'}</span>
                    </span>
                    {fb.status === 'new' && (
                      <button
                        type="button"
                        onClick={() => void handleMarkFeedbackRead(fb)}
                        className="h-[26px] px-2 rounded-lg bg-[#059669] text-white text-[10.5px] font-bold cursor-pointer"
                      >
                        پڑھ لیا
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-white/90 leading-relaxed">{fb.message}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* Blacklist Tab */}
        {section === 'blacklist' && (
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
              className="rounded-[20px] bg-[#2d0c16] border border-[#e11d48]/55 p-3.5 space-y-2"
            >
              <div className="text-xs font-extrabold text-[#fda4af]">نیا نمبر یا ڈیوائس بلاک کریں</div>
              <select
                value={blKind}
                onChange={(e) => setBlKind(e.target.value as 'phone' | 'device')}
                className="w-full h-[38px] rounded-xl bg-[#1a050b] border border-[#fb7185]/35 px-3 text-xs font-bold text-white"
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
                className="w-full h-[38px] rounded-xl bg-[#1a050b] border border-[#fb7185]/35 px-3 text-sm font-num text-left text-white"
              />
              <input
                type="text"
                value={blReason}
                onChange={(e) => setBlReason(e.target.value)}
                placeholder="وجہ (اختیاری)"
                className="w-full h-[38px] rounded-xl bg-[#1a050b] border border-[#fb7185]/35 px-3 text-xs text-white"
              />
              <button
                type="submit"
                className="w-full h-[40px] rounded-xl bg-[#e11d48] text-white text-xs font-extrabold cursor-pointer"
              >
                فوری بلاک کریں
              </button>
            </form>

            {blacklist.map((b) => (
              <div
                key={b.key}
                className="rounded-[18px] bg-[#05231d] border border-white/12 p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-sm font-extrabold font-num text-white">
                    {b.key}{' '}
                    <span className="text-xs font-sans text-white/60">
                      ({b.kind === 'phone' ? 'فون' : 'ڈیوائس'})
                    </span>
                  </div>
                  <div className="text-[11px] text-white/60">{b.reason}</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void setBlacklistStatus({
                      key: b.key,
                      kind: b.kind,
                      blocked: !b.blocked,
                      reason: b.reason,
                    })
                  }
                  className={`h-[34px] px-3 rounded-xl text-xs font-extrabold cursor-pointer ${
                    b.blocked ? 'bg-[#059669] text-white' : 'bg-[#e11d48] text-white'
                  }`}
                >
                  {b.blocked ? 'ان بلاک' : 'دوبارہ بلاک'}
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
