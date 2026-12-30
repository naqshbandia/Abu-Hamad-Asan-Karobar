import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {db} from '../firebase';
import {isCapacitorNative} from './otaUpdate';
import {getActiveLanguage} from '../i18n/LanguageContext';

const lt = (ur: string, en: string) => (getActiveLanguage() === 'en' ? en : ur);

export const ADMIN_EMAIL = 'mirakhel2023@gmail.com';

export const COLLECTIONS = {
  registrations: 'asan_karobar_registrations',
  licenses: 'asan_karobar_licenses',
  blacklist: 'asan_karobar_blacklist',
  devices: 'asan_karobar_devices',
  feedback: 'asan_karobar_feedback',
} as const;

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
  failedAttempts: number;
  status: 'unregistered' | 'pending' | 'suspicious' | 'verified' | 'blocked';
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

export function normalizeDigits(value: string): string {
  return (value || '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, '');
}

/**
 * Extracts a 6-digit license code from direct typing or pasted WhatsApp text
 * (supports Urdu/Arabic digits, spaces, and dashes such as "123 456" or "123-456").
 */
export function extractSixDigitCode(raw: string): string {
  const ascii = (raw || '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const grouped = ascii.match(/(?<!\d)(\d[\s-]?){5}\d(?!\d)/);
  if (grouped) {
    const cleaned = grouped[0].replace(/\D/g, '');
    if (cleaned.length === 6) return cleaned;
  }
  const exactSix = ascii.match(/\b(\d{6})\b/);
  if (exactSix) return exactSix[1];
  return ascii.replace(/\D/g, '').slice(0, 6);
}

export function normalizePhoneDigits(phone: string): string {
  return normalizeDigits(phone);
}

export function normalizePhoneLast10(phone: string): string {
  const digits = normalizePhoneDigits(phone);
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

export function buildRegistrationId(phoneLast10: string, deviceId: string): string {
  return `reg_${phoneLast10}_${deviceId}`;
}

export function formatPhoneForWhatsApp(phone: string): string {
  const digits = normalizePhoneDigits(phone);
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
    failedAttempts: 0,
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
      failedAttempts:
        typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts)
          ? parsed.failedAttempts
          : 0,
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

export function resetLocalLicenseState(): LocalLicenseState {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LICENSE_STATE_KEY);
    } catch {
      // Ignore storage access issues
    }
  }
  return getLocalLicenseState();
}

/**
 * Checks remote blacklist in asan_karobar_blacklist across:
 * 1) full cleaned phone digits
 * 2) phoneLast10
 * 3) 4-digit deviceId
 */
export async function checkBlacklistOnline(
  phoneLast10: string,
  deviceId: string,
  fullPhone?: string
): Promise<{blocked: boolean; reason: string}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {blocked: false, reason: ''};
  }
  const phoneDigits = normalizePhoneDigits(fullPhone || '');
  const uniqueKeys = Array.from(
    new Set(
      [phoneDigits, phoneLast10, deviceId].filter(
        (k) => typeof k === 'string' && /^[0-9]{4,15}$/.test(k)
      )
    )
  );

  for (const key of uniqueKeys) {
    try {
      const snap = await getDoc(doc(db, COLLECTIONS.blacklist, key));
      if (snap.exists() && snap.data()?.blocked === true) {
        return {
          blocked: true,
          reason: String(
            snap.data()?.reason ||
              lt(
                'ایڈمن کی طرف سے اس نمبر یا ڈیوائس کی رسائی معطل کر دی گئی ہے۔',
                'Access for this number or device has been suspended by the admin.'
              )
          ),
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
  platform: ClientPlatform;
  attempts: number;
}): Promise<void> {
  try {
    await setDoc(
      doc(db, COLLECTIONS.devices, params.deviceId),
      {
        deviceId: params.deviceId,
        name: params.name.slice(0, 160),
        phone: params.phone.slice(0, 24),
        platform: params.platform,
        appVersion: String(import.meta.env.VITE_APP_VERSION || '0').slice(0, 32),
        blocked: false,
        attempts: params.attempts,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {merge: true}
    );
  } catch {
    // Non-critical device telemetry; never block user registration/unlock
  }
}

export async function submitRegistration(input: {
  name: string;
  phone: string;
}): Promise<{ok: boolean; message: string; regId?: string; state?: LocalLicenseState}> {
  const cleanName = input.name.trim().slice(0, 160);
  const cleanPhone = input.phone.trim().slice(0, 24);
  const phoneLast10 = normalizePhoneLast10(cleanPhone);
  const deviceId = getOrCreateDeviceId();
  const platform = detectPlatform();

  if (!cleanName) {
    return {ok: false, message: lt('براہِ کرم اپنا پورا نام درج کریں۔', 'Please enter your full name.')};
  }
  if (!phoneLast10) {
    return {
      ok: false,
      message: lt(
        'براہِ کرم درست 10 یا 11 ہندسوں کا موبائل نمبر درج کریں۔',
        'Please enter a valid 10 or 11 digit mobile number.'
      ),
    };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      message: lt('رجسٹریشن کے لیے انٹرنیٹ کنکشن ضروری ہے۔', 'Internet connection is required for registration.'),
    };
  }

  const bl = await checkBlacklistOnline(phoneLast10, deviceId, cleanPhone);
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

  const regId = buildRegistrationId(phoneLast10, deviceId);

  try {
    // Exact schema required by master firestore.rules (no extra fields like couponCode/adminNote)
    await setDoc(doc(db, COLLECTIONS.registrations, regId), {
      id: regId,
      name: cleanName,
      phone: cleanPhone,
      deviceId,
      status: 'pending',
      platform,
      attempts: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    // If doc already exists for this phone+device, proceed smoothly to code entry screen
    if (!msg.includes('permission')) {
      return {
        ok: false,
        message: lt(
          'رجسٹریشن محفوظ کرنے میں مسئلہ پیش آیا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
          'Could not save registration. Please check your internet and try again.'
        ),
      };
    }
  }

  void upsertDeviceHeartbeat({
    deviceId,
    name: cleanName,
    phone: cleanPhone,
    platform,
    attempts: 0,
  });

  const nextState: LocalLicenseState = {
    ...getLocalLicenseState(),
    regId,
    name: cleanName,
    phone: cleanPhone,
    phoneLast10,
    deviceId,
    blocked: false,
    blockReason: '',
    failedAttempts: 0,
    status: 'pending',
  };
  saveLocalLicenseState(nextState);

  return {
    ok: true,
    regId,
    state: nextState,
    message: lt(
      'رجسٹریشن محفوظ ہو گئی! اب واٹس ایپ پر پیمنٹ اسکرین شاٹ بھیج کر 6 ہندسوں کا کوڈ حاصل کریں۔',
      'Registration saved! Send your payment screenshot on WhatsApp to receive your 6-digit code.'
    ),
  };
}

async function recordFailedAttempt(params: {
  regId: string;
  deviceId: string;
  name: string;
  phone: string;
  nextAttempts: number;
}): Promise<LocalLicenseState> {
  const current = getLocalLicenseState();
  const nextStatus = params.nextAttempts >= 3 ? 'suspicious' : current.status === 'verified' ? 'verified' : 'pending';
  const nextState: LocalLicenseState = {
    ...current,
    failedAttempts: params.nextAttempts,
    status: nextStatus === 'suspicious' ? 'suspicious' : current.status,
  };
  saveLocalLicenseState(nextState);

  if (params.regId) {
    try {
      await updateDoc(doc(db, COLLECTIONS.registrations, params.regId), {
        attempts: params.nextAttempts,
        ...(params.nextAttempts >= 3 ? {status: 'suspicious'} : {}),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if reg doc was deleted or missing
    }
  }

  void upsertDeviceHeartbeat({
    deviceId: params.deviceId,
    name: params.name,
    phone: params.phone,
    platform: detectPlatform(),
    attempts: params.nextAttempts,
  });

  return nextState;
}

/**
 * Verifies a 6-digit admin-issued license code strictly against
 * asan_karobar_licenses/lic_<phoneLast10>_<code>.
 * Zero client-side OTP/formula generation.
 */
export async function verifyAndBindLicenseOnline(input: {
  phone: string;
  code: string;
  name?: string;
}): Promise<VerifyLicenseResult> {
  const cleanPhone = input.phone.trim().slice(0, 24);
  const phoneLast10 = normalizePhoneLast10(cleanPhone);
  const cleanCode = normalizeDigits(input.code).trim();
  const deviceId = getOrCreateDeviceId();
  const current = getLocalLicenseState();
  const name = (input.name || current.name || '').trim().slice(0, 160);
  const regId = current.regId || (phoneLast10 ? buildRegistrationId(phoneLast10, deviceId) : '');

  if (!phoneLast10 || cleanCode.length !== 6) {
    return {
      ok: false,
      reason: 'invalid_input',
      message: lt(
        'براہِ کرم درست موبائل نمبر اور 6 ہندسوں کا کوڈ درج کریں۔',
        'Please enter a valid mobile number and 6-digit code.'
      ),
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      reason: 'offline',
      message: lt(
        'کوڈ کی پہلی بار تصدیق کے لیے انٹرنیٹ کنکشن ضروری ہے۔',
        'Internet connection is required for first-time code verification.'
      ),
    };
  }

  // 1. Check remote blacklist across phone, phoneLast10, and deviceId
  const bl = await checkBlacklistOnline(phoneLast10, deviceId, cleanPhone);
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

  const licenseId = `lic_${phoneLast10}_${cleanCode}`;
  const licRef = doc(db, COLLECTIONS.licenses, licenseId);

  try {
    const snap = await getDoc(licRef);

    if (!snap.exists()) {
      const nextAttempts = (current.failedAttempts || 0) + 1;
      const updated = await recordFailedAttempt({
        regId,
        deviceId,
        name,
        phone: cleanPhone,
        nextAttempts,
      });
      return {
        ok: false,
        reason: 'invalid_code',
        message:
          nextAttempts >= 3
            ? lt(
                '3 بار غلط کوڈ درج ہوا! ایڈمن (03329106002) سے درست 6 ہندسوں کا کوڈ حاصل کریں۔',
                'Wrong code entered 3 times! Please contact admin (03329106002) for a valid 6-digit code.'
              )
            : lt(
                'غلط موبائل نمبر یا کوڈ! براہِ کرم ایڈمن (03329106002) سے درست 6 ہندسوں کا کوڈ حاصل کریں۔',
                'Invalid mobile number or code! Please get the correct 6-digit code from admin (03329106002).'
              ),
        state: updated,
      };
    }

    const data = snap.data();

    if (data.active !== true) {
      const nextAttempts = (current.failedAttempts || 0) + 1;
      const updated = await recordFailedAttempt({
        regId,
        deviceId,
        name,
        phone: cleanPhone,
        nextAttempts,
      });
      return {
        ok: false,
        reason: 'inactive',
        message: lt(
          'یہ کوڈ غیر فعال کر دیا گیا ہے۔ براہِ کرم ایڈمن (03329106002) سے رابطہ کریں۔',
          'This code has been deactivated. Please contact admin (03329106002).'
        ),
        state: updated,
      };
    }

    const boundDeviceId = typeof data.boundDeviceId === 'string' ? data.boundDeviceId.trim() : '';

    if (boundDeviceId && boundDeviceId !== deviceId) {
      const nextAttempts = (current.failedAttempts || 0) + 1;
      const updated = await recordFailedAttempt({
        regId,
        deviceId,
        name,
        phone: cleanPhone,
        nextAttempts,
      });
      return {
        ok: false,
        reason: 'bound_other_device',
        message: lt(
          'یہ کوڈ پہلے دوسرے موبائل پر استعمال ہو چکا ہے، ایڈمن (03329106002) سے ڈیوائس ری سیٹ کروائیں۔',
          'This code is already bound to another phone. Ask admin (03329106002) to reset the device.'
        ),
        state: updated,
      };
    }

    if (!boundDeviceId) {
      try {
        await updateDoc(licRef, {
          boundDeviceId: deviceId,
          boundAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (bindErr) {
        const bindCode = (bindErr as {code?: string})?.code || '';
        const bindMsg = bindErr instanceof Error ? bindErr.message.toLowerCase() : '';
        if (bindCode === 'permission-denied' || bindMsg.includes('permission')) {
          // Compatibility fallback for rules that only allow ['boundDeviceId', 'updatedAt']
          await updateDoc(licRef, {
            boundDeviceId: deviceId,
            updatedAt: serverTimestamp(),
          });
        } else {
          throw bindErr;
        }
      }
    }

    void upsertDeviceHeartbeat({
      deviceId,
      name: String(data.customerName || name || ''),
      phone: cleanPhone,
      platform: detectPlatform(),
      attempts: 0,
    });

    const verifiedState: LocalLicenseState = {
      ...current,
      unlocked: true,
      locked: false,
      blocked: false,
      blockReason: '',
      regId,
      name: String(data.customerName || name || ''),
      phone: cleanPhone,
      phoneLast10,
      licenseId,
      deviceId,
      unlockedAt: new Date().toISOString(),
      failedAttempts: 0,
      status: 'verified',
    };
    saveLocalLicenseState(verifiedState);

    return {
      ok: true,
      message: lt(
        'مبارک ہو! ایپ کامیابی سے ان لاک اور اس موبائل کے ساتھ مستقل محفوظ ہو گئی ہے۔',
        'Congratulations! The app is unlocked and permanently bound to this device.'
      ),
      state: verifiedState,
    };
  } catch (err) {
    const errCode = (err as {code?: string})?.code || '';
    const errMsg = err instanceof Error ? err.message.toLowerCase() : '';
    console.error('License verification error:', errCode, err);
    if (errCode === 'permission-denied' || errMsg.includes('permission')) {
      return {
        ok: false,
        reason: 'error',
        message: lt(
          'لائسنس کی تصدیق یا ڈیوائس بائنڈنگ کی اجازت نہیں ملی۔ ایڈمن (03329106002) سے چیک کروائیں۔',
          'Permission denied while verifying or binding the license. Please check with admin (03329106002).'
        ),
      };
    }
    if (errCode === 'unavailable' || errMsg.includes('offline') || errMsg.includes('network')) {
      return {
        ok: false,
        reason: 'offline',
        message: lt(
          'سرور سے رابطہ نہیں ہو سکا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
          'Could not reach server. Please check your internet connection and try again.'
        ),
      };
    }
    return {
      ok: false,
      reason: 'error',
      message: lt(
        'تصدیق کے دوران خرابی پیش آئی۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
        'An error occurred during verification. Please check your internet and try again.'
      ),
    };
  }
}

/**
 * Sends customer help/feedback to asan_karobar_feedback with exact schema:
 * { id, name, phone?, message, status: "new", createdAt: serverTimestamp() }
 */
export async function sendCustomerFeedback(input: {
  name: string;
  phone?: string;
  message: string;
}): Promise<{ok: boolean; message: string}> {
  const cleanName = (input.name || '').trim().slice(0, 160);
  const cleanPhone = (input.phone || '').trim().slice(0, 24);
  const cleanMsg = (input.message || '').trim().slice(0, 1000);
  if (!cleanMsg) return {ok: false, message: lt('براہِ کرم اپنا پیغام لکھیں۔', 'Please enter your message.')};
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {ok: false, message: lt('پیغام بھیجنے کے لیے انٹرنیٹ ضروری ہے۔', 'Internet connection is required to send a message.')};
  }
  const id = `fb_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const payload: {
    id: string;
    name: string;
    phone?: string;
    message: string;
    status: 'new';
    createdAt: ReturnType<typeof serverTimestamp>;
  } = {
    id,
    name: cleanName || lt('کسٹمر', 'Customer'),
    message: cleanMsg,
    status: 'new',
    createdAt: serverTimestamp(),
  };
  if (cleanPhone) {
    payload.phone = cleanPhone;
  }
  try {
    await setDoc(doc(db, COLLECTIONS.feedback, id), payload);
    return {ok: true, message: lt('آپ کا پیغام ایڈمن کو بھیج دیا گیا۔ شکریہ!', 'Your message has been sent to the admin. Thank you!')};
  } catch {
    return {ok: false, message: lt('پیغام بھیجنے میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔', 'Failed to send message. Please try again.')};
  }
}
