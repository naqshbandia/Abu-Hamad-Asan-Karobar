import {
  doc,
  getDoc,
  increment,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {db} from '../firebase';
import {isCapacitorNative} from './otaUpdate';

export const ADMIN_EMAIL = 'mirakhel2023@gmail.com';
export const LICENSE_CONFIG = {
  newCustomerFee: 300,
  reunlockFee: 100,
  easypaisaNumber: '03329106002',
  easypaisaAccountTitle: 'Qudrat Ullah Khan',
  adminWhatsappNumber: '03329106002',
} as const;

const DEVICE_ID_KEY = 'abuhamad_device_id';
const LICENSE_STATE_KEY = 'abuhamad_license_state';

export type ClientPlatform = 'APK' | 'PWA' | 'WEB';

export interface LocalLicenseState {
  unlocked: boolean;
  locked: boolean;
  blocked: boolean;
  blockReason: string;
  regId: string;
  name: string;
  phone: string;
  phoneLast10: string;
  licenseId: string;
  deviceId: string;
  unlockedAt: string;
  status: 'unregistered' | 'pending' | 'verified' | 'blocked';
}

export interface VerifyLicenseResult {
  ok: boolean;
  reason?:
    | 'offline'
    | 'invalid_input'
    | 'blocked'
    | 'invalid_code'
    | 'inactive'
    | 'bound_other_device'
    | 'error';
  message: string;
  state?: LocalLicenseState;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return '1000';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[0-9]{4}$/.test(existing)) {
      return existing;
    }
    const buf = new Uint32Array(1);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(buf);
    } else {
      buf[0] = Math.floor(Math.random() * 9000);
    }
    const generated = String(1000 + (buf[0] % 9000));
    window.localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return '1000';
  }
}

export function normalizePhoneLast10(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

/**
 * Computes the owner's deterministic offline license formula:
 * 5050 + last 4 digits of mobile number + 4-digit Device ID
 */
export function computeFormulaUnlockCode(phone: string, deviceId: string): string {
  const phoneDigits = (phone || '').replace(/\D/g, '');
  const devDigits = (deviceId || '').replace(/\D/g, '');
  if (phoneDigits.length < 4 || !devDigits) return '';
  const last4 = Number(phoneDigits.slice(-4));
  const devNum = Number(devDigits);
  if (!Number.isFinite(last4) || !Number.isFinite(devNum)) return '';
  return String(5050 + last4 + devNum);
}

export function formatPhoneForWhatsApp(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `92${digits.slice(1)}`;
  if (digits.length === 10) return `92${digits}`;
  return digits;
}

export function buildWhatsAppHref(phone: string, text: string): string {
  const clean = formatPhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(text);
  return clean ? `https://wa.me/${clean}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function detectPlatform(): ClientPlatform {
  if (typeof window === 'undefined') return 'WEB';
  if (isCapacitorNative()) return 'APK';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as {standalone?: boolean}).standalone === true;
  return isStandalone ? 'PWA' : 'WEB';
}

export function getLocalLicenseState(): LocalLicenseState {
  const deviceId = getOrCreateDeviceId();
  const fallback: LocalLicenseState = {
    unlocked: false,
    locked: false,
    blocked: false,
    blockReason: '',
    regId: '',
    name: '',
    phone: '',
    phoneLast10: '',
    licenseId: '',
    deviceId,
    unlockedAt: '',
    status: 'unregistered',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(LICENSE_STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LocalLicenseState>;
    return {
      ...fallback,
      ...parsed,
      deviceId,
    };
  } catch {
    return fallback;
  }
}

export function saveLocalLicenseState(next: LocalLicenseState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LICENSE_STATE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function setLocalAppLocked(locked: boolean): LocalLicenseState {
  const current = getLocalLicenseState();
  const next: LocalLicenseState = {...current, locked};
  saveLocalLicenseState(next);
  return next;
}

function makeDocId(prefix: string, phoneLast10: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}_${phoneLast10}_${Date.now().toString(36).toUpperCase()}_${rand}`;
}

export async function checkBlacklistOnline(
  phoneLast10: string,
  deviceId: string
): Promise<{blocked: boolean; reason: string}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {blocked: false, reason: ''};
  }
  const keys = [deviceId, phoneLast10].filter((k) => /^[0-9]{4,15}$/.test(k));
  for (const key of keys) {
    try {
      const snap = await getDoc(doc(db, 'blacklist', key));
      if (snap.exists() && snap.data()?.blocked === true) {
        return {
          blocked: true,
          reason: String(snap.data()?.reason || 'ایڈمن کی طرف سے رسائی معطل کر دی گئی ہے۔'),
        };
      }
    } catch {
      // Ignore transient offline errors
    }
  }
  return {blocked: false, reason: ''};
}

async function upsertDeviceHeartbeat(params: {
  deviceId: string;
  name: string;
  phone: string;
  phoneLast10: string;
  platform: ClientPlatform;
  lastError?: string;
  incrementAttempt?: boolean;
}): Promise<void> {
  const ref = doc(db, 'devices', params.deviceId);
  const appVersion = String(import.meta.env.VITE_APP_VERSION || '0');
  try {
    if (params.incrementAttempt) {
      await updateDoc(ref, {
        name: params.name.slice(0, 160),
        phone: params.phone.slice(0, 24),
        phoneLast10: params.phoneLast10.slice(0, 10),
        platform: params.platform,
        appVersion: appVersion.slice(0, 32),
        attempts: increment(1),
        lastError: (params.lastError || '').slice(0, 200),
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        deviceId: params.deviceId,
        name: params.name.slice(0, 160),
        phone: params.phone.slice(0, 24),
        phoneLast10: params.phoneLast10.slice(0, 10),
        platform: params.platform,
        appVersion: appVersion.slice(0, 32),
        blocked: false,
        attempts: 0,
        lastError: '',
        lastSeenAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Fallback if device doc already exists on non-attempt register or doesn't exist yet on attempt
    if (!params.incrementAttempt) {
      try {
        await updateDoc(ref, {
          name: params.name.slice(0, 160),
          phone: params.phone.slice(0, 24),
          phoneLast10: params.phoneLast10.slice(0, 10),
          platform: params.platform,
          appVersion: appVersion.slice(0, 32),
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore non-critical device heartbeat errors
      }
    } else {
      try {
        await setDoc(ref, {
          deviceId: params.deviceId,
          name: params.name.slice(0, 160),
          phone: params.phone.slice(0, 24),
          phoneLast10: params.phoneLast10.slice(0, 10),
          platform: params.platform,
          appVersion: appVersion.slice(0, 32),
          blocked: false,
          attempts: 0,
          lastError: (params.lastError || '').slice(0, 200),
          lastSeenAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(ref, {
          attempts: increment(1),
          lastError: (params.lastError || '').slice(0, 200),
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore
      }
    }
  }
}

export async function submitRegistration(input: {
  name: string;
  phone: string;
  feeType?: 'new' | 'reunlock';
}): Promise<{ok: boolean; message: string; regId?: string; state?: LocalLicenseState}> {
  const cleanName = input.name.trim().slice(0, 160);
  const cleanPhone = input.phone.trim().slice(0, 24);
  const phoneLast10 = normalizePhoneLast10(cleanPhone);
  const deviceId = getOrCreateDeviceId();
  const platform = detectPlatform();
  const feeType = input.feeType ?? 'new';

  if (!cleanName) {
    return {ok: false, message: 'براہِ کرم اپنا پورا نام درج کریں۔'};
  }
  if (!phoneLast10) {
    return {ok: false, message: 'براہِ کرم درست 10 یا 11 ہندسوں کا موبائل نمبر درج کریں۔'};
  }

  const regId = makeDocId('reg', phoneLast10);

  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const bl = await checkBlacklistOnline(phoneLast10, deviceId);
      if (bl.blocked) {
        const blockedState: LocalLicenseState = {
          ...getLocalLicenseState(),
          blocked: true,
          blockReason: bl.reason,
          name: cleanName,
          phone: cleanPhone,
          phoneLast10,
          status: 'blocked',
        };
        saveLocalLicenseState(blockedState);
        return {ok: false, message: bl.reason, state: blockedState};
      }

      await setDoc(doc(db, 'registrations', regId), {
        id: regId,
        name: cleanName,
        phone: cleanPhone,
        phoneLast10,
        deviceId,
        platform,
        status: 'pending',
        feeType,
        attempts: 0,
        lastError: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const orderId = makeDocId('ord', phoneLast10);
      await setDoc(doc(db, 'orders', orderId), {
        id: orderId,
        name: cleanName,
        phone: cleanPhone,
        phoneLast10,
        deviceId,
        plan: feeType,
        amount: feeType === 'new' ? LICENSE_CONFIG.newCustomerFee : LICENSE_CONFIG.reunlockFee,
        status: 'pending',
        note: `Platform: ${platform}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await upsertDeviceHeartbeat({
        deviceId,
        name: cleanName,
        phone: cleanPhone,
        phoneLast10,
        platform,
      });
    } catch {
      // Proceed cleanly offline if Firebase is temporarily unreachable
    }
  }

  const nextState: LocalLicenseState = {
    ...getLocalLicenseState(),
    regId,
    name: cleanName,
    phone: cleanPhone,
    phoneLast10,
    deviceId,
    blocked: false,
    blockReason: '',
    status: 'pending',
  };
  saveLocalLicenseState(nextState);

  return {
    ok: true,
    regId,
    state: nextState,
    message: 'رجسٹریشن محفوظ ہو گئی! اب واٹس ایپ پر پیمنٹ اسکرین شاٹ بھیج کر اپنا کوڈ حاصل کریں۔',
  };
}

async function recordFailedAttempt(params: {
  regId: string;
  deviceId: string;
  name: string;
  phone: string;
  phoneLast10: string;
  reason: string;
}): Promise<void> {
  const platform = detectPlatform();
  if (params.regId) {
    try {
      await updateDoc(doc(db, 'registrations', params.regId), {
        attempts: increment(1),
        lastError: params.reason.slice(0, 200),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if regId is missing or deleted by admin
    }
  }
  await upsertDeviceHeartbeat({
    deviceId: params.deviceId,
    name: params.name,
    phone: params.phone,
    phoneLast10: params.phoneLast10,
    platform,
    lastError: params.reason,
    incrementAttempt: true,
  });
}

export async function verifyAndBindLicenseOnline(input: {
  phone: string;
  code: string;
  name?: string;
}): Promise<VerifyLicenseResult> {
  const cleanPhone = input.phone.trim().slice(0, 24);
  const phoneLast10 = normalizePhoneLast10(cleanPhone);
  const cleanCode = input.code.replace(/\D/g, '').trim();
  const deviceId = getOrCreateDeviceId();
  const current = getLocalLicenseState();
  const name = (input.name || current.name || '').trim().slice(0, 160);

  if (!phoneLast10 || cleanCode.length < 4 || cleanCode.length > 6) {
    return {
      ok: false,
      reason: 'invalid_input',
      message: 'براہِ کرم درست موبائل نمبر اور اپنا درست ان لاک کوڈ درج کریں۔',
    };
  }

  const isOnline = typeof navigator === 'undefined' || navigator.onLine;

  // 1. Check remote blacklist when online so admin blocks remain effective
  if (isOnline) {
    const bl = await checkBlacklistOnline(phoneLast10, deviceId);
    if (bl.blocked) {
      const blockedState: LocalLicenseState = {
        ...current,
        blocked: true,
        blockReason: bl.reason,
        phone: cleanPhone,
        phoneLast10,
        status: 'blocked',
      };
      saveLocalLicenseState(blockedState);
      return {
        ok: false,
        reason: 'blocked',
        message: bl.reason,
        state: blockedState,
      };
    }
  }

  // 2. Check owner's offline formula: 5050 + last4DigitsOfPhone + deviceId
  const formulaCode = computeFormulaUnlockCode(cleanPhone, deviceId);
  if (formulaCode && cleanCode === formulaCode) {
    if (isOnline) {
      void upsertDeviceHeartbeat({
        deviceId,
        name,
        phone: cleanPhone,
        phoneLast10,
        platform: detectPlatform(),
      });
    }
    const verifiedState: LocalLicenseState = {
      ...current,
      unlocked: true,
      locked: false,
      blocked: false,
      blockReason: '',
      name: name || current.name,
      phone: cleanPhone,
      phoneLast10,
      licenseId: `formula_${phoneLast10}_${deviceId}`,
      deviceId,
      unlockedAt: new Date().toISOString(),
      status: 'verified',
    };
    saveLocalLicenseState(verifiedState);
    return {
      ok: true,
      message: 'مبارک ہو! ایپ کامیابی سے ان لاک اور اس موبائل کے ساتھ محفوظ ہو گئی ہے۔',
      state: verifiedState,
    };
  }

  // 3. Fallback: check Firestore 6-digit license document if online
  if (!isOnline || cleanCode.length !== 6) {
    if (isOnline) {
      void recordFailedAttempt({
        regId: current.regId,
        deviceId,
        name,
        phone: cleanPhone,
        phoneLast10,
        reason: 'غلط ان لاک کوڈ',
      });
    }
    return {
      ok: false,
      reason: 'invalid_code',
      message: 'غلط موبائل نمبر یا کوڈ! براہِ کرم ایڈمن سے اپنا درست کوڈ حاصل کریں۔',
    };
  }

  const licenseId = `lic_${phoneLast10}_${cleanCode}`;
  const licRef = doc(db, 'licenses', licenseId);

  try {
    const outcome = await runTransaction(db, async (tx) => {
      const snap = await tx.get(licRef);
      if (!snap.exists()) {
        return {status: 'missing' as const};
      }
      const data = snap.data();
      if (data.active !== true) {
        return {status: 'inactive' as const};
      }
      const boundDeviceId = typeof data.boundDeviceId === 'string' ? data.boundDeviceId : '';
      if (boundDeviceId && boundDeviceId !== deviceId) {
        return {status: 'bound_other' as const, boundDeviceId};
      }
      if (!boundDeviceId) {
        tx.update(licRef, {
          boundDeviceId: deviceId,
          boundAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return {
        status: 'ok' as const,
        customerName: String(data.customerName || name),
        regId: String(data.regId || current.regId || ''),
      };
    });

    if (outcome.status === 'missing') {
      await recordFailedAttempt({
        regId: current.regId,
        deviceId,
        name,
        phone: cleanPhone,
        phoneLast10,
        reason: 'غلط 6 ہندسوں کا کوڈ',
      });
      return {
        ok: false,
        reason: 'invalid_code',
        message: 'غلط موبائل نمبر یا کوڈ! براہِ کرم ایڈمن سے درست 6 ہندسوں کا کوڈ حاصل کریں۔',
      };
    }

    if (outcome.status === 'inactive') {
      await recordFailedAttempt({
        regId: current.regId,
        deviceId,
        name,
        phone: cleanPhone,
        phoneLast10,
        reason: 'غیر فعال کوڈ استعمال کرنے کی کوشش',
      });
      return {
        ok: false,
        reason: 'inactive',
        message: 'یہ کوڈ غیر فعال کر دیا گیا ہے۔ براہِ کرم ایڈمن سے رابطہ کریں۔',
      };
    }

    if (outcome.status === 'bound_other') {
      await recordFailedAttempt({
        regId: current.regId,
        deviceId,
        name,
        phone: cleanPhone,
        phoneLast10,
        reason: `دوسرے فون پر کوڈ کی کوشش (پہلے سے ${outcome.boundDeviceId} پر بائنڈ)`,
      });
      return {
        ok: false,
        reason: 'bound_other_device',
        message: `یہ کوڈ پہلے سے دوسرے موبائل (${outcome.boundDeviceId}) پر رجسٹرڈ ہے۔ نئے موبائل کے لیے ایڈمن سے ڈیوائس ری سیٹ کروائیں۔`,
      };
    }

    await upsertDeviceHeartbeat({
      deviceId,
      name: outcome.customerName || name,
      phone: cleanPhone,
      phoneLast10,
      platform: detectPlatform(),
    });

    const verifiedState: LocalLicenseState = {
      ...current,
      unlocked: true,
      locked: false,
      blocked: false,
      blockReason: '',
      regId: outcome.regId || current.regId,
      name: outcome.customerName || name,
      phone: cleanPhone,
      phoneLast10,
      licenseId,
      deviceId,
      unlockedAt: new Date().toISOString(),
      status: 'verified',
    };
    saveLocalLicenseState(verifiedState);

    return {
      ok: true,
      message: 'مبارک ہو! ایپ کامیابی سے ان لاک اور اس موبائل کے ساتھ محفوظ ہو گئی ہے۔',
      state: verifiedState,
    };
  } catch {
    return {
      ok: false,
      reason: 'error',
      message: 'تصدیق کے دوران خرابی پیش آئی۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
    };
  }
}

export async function sendCustomerFeedback(input: {
  name: string;
  phone: string;
  message: string;
  type?: 'feedback' | 'alert' | 'support';
}): Promise<{ok: boolean; message: string}> {
  const cleanMsg = input.message.trim().slice(0, 1000);
  if (!cleanMsg) return {ok: false, message: 'پیغام لکھیں۔'};
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {ok: false, message: 'پیغام بھیجنے کے لیے انٹرنیٹ ضروری ہے۔'};
  }
  const id = `fb_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  try {
    await setDoc(doc(db, 'feedback', id), {
      id,
      name: (input.name || '').trim().slice(0, 160),
      phone: (input.phone || '').trim().slice(0, 24),
      deviceId: getOrCreateDeviceId(),
      message: cleanMsg,
      type: input.type || 'feedback',
      status: 'new',
      createdAt: serverTimestamp(),
    });
    return {ok: true, message: 'آپ کا پیغام ایڈمن کو بھیج دیا گیا۔ شکریہ!'};
  } catch {
    return {ok: false, message: 'پیغام بھیجنے میں مسئلہ پیش آیا۔'};
  }
}
