export const ARCHIVE_ITEM_ID = 'abu-hamad-area-calculator_202612';
export const ARCHIVE_DETAILS_URL = `https://archive.org/details/${ARCHIVE_ITEM_ID}`;
export const ARCHIVE_EMBED_URL = `https://archive.org/embed/${ARCHIVE_ITEM_ID}`;
export const ARCHIVE_CACHE_KEY = 'archive_more_apps_cache_v3';

export const WHATSAPP_CONTACT_NUMBER = '923329106002';
export const WHATSAPP_DISPLAY_NUMBER = '03329106002';
export const PUBLIC_LIVE_APP_URL =
  'https://ais-pre-v67xnij2q3w2n24bcsz5et-333755380292.asia-northeast1.run.app';

export type ArchiveAppCategory = 'area' | 'chak' | 'khanqah' | 'hisab' | 'graphics' | 'other';

export interface ArchiveAppItem {
  id: string;
  fileName: string;
  title: string;
  urduSubtitle: string;
  description: string;
  sizeBytes: number;
  sizeLabel: string;
  downloadUrl: string;
  iconUrl?: string;
  category: ArchiveAppCategory;
  mtime: number;
}

export interface FetchArchiveAppsResult {
  apps: ArchiveAppItem[];
  source: 'live' | 'cache' | 'fallback';
  fetchedAt: number;
}

interface ArchiveRawFile {
  name?: string;
  size?: string | number;
  mtime?: string | number;
  format?: string;
}

interface ArchiveMetadataResponse {
  files?: ArchiveRawFile[];
}

export function buildArchiveMetadataApiUrl(): string {
  return `https://archive.org/metadata/${ARCHIVE_ITEM_ID}?t=${Date.now()}`;
}

export function buildArchiveDownloadUrl(fileName: string): string {
  return `https://archive.org/download/${ARCHIVE_ITEM_ID}/${encodeURIComponent(fileName)}`;
}

/**
 * Opens an external URL safely using an anchor tag (never window.open).
 */
export function openExternalUrl(url: string): void {
  if (typeof document === 'undefined' || !url) return;
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    setTimeout(() => {
      try {
        document.body.removeChild(anchor);
      } catch {
        // Ignore cleanup failure
      }
    }, 100);
  } catch {
    // Ignore navigation errors inside restricted WebViews
  }
}

/**
 * Returns the public shareable app URL, avoiding local/ais-dev preview hostnames.
 */
export function getShareableAppUrl(): string {
  if (typeof window === 'undefined') return PUBLIC_LIVE_APP_URL;
  const host = (window.location.hostname || '').toLowerCase();
  if (
    !host ||
    host.startsWith('ais-dev-') ||
    host.includes('ais-dev-') ||
    host === 'localhost' ||
    host === '127.0.0.1'
  ) {
    return PUBLIC_LIVE_APP_URL;
  }
  return window.location.origin;
}

export async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function buildWhatsAppSupportUrl(message?: string): string {
  const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
  const text =
    message ||
    (isEn
      ? 'Assalam-o-Alaikum! I need guidance regarding the AbuHamad Asaan Karobar app.'
      : 'السلام علیکم! مجھے ابو حماد آسان کاروبار ایپ کے بارے میں رہنمائی چاہیے۔');
  return `https://wa.me/${WHATSAPP_CONTACT_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function buildCustomAppWhatsAppUrl(): string {
  const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
  const text = isEn
    ? 'Assalam-o-Alaikum! I would like information about building a custom Android app for my business.'
    : 'السلام علیکم! مجھے اپنے کاروبار کے لیے کسٹم اینڈرائیڈ ایپ بنوانے کے بارے میں معلومات چاہیے۔';
  return `https://api.whatsapp.com/send?phone=${WHATSAPP_CONTACT_NUMBER}&text=${encodeURIComponent(
    text
  )}`;
}

export const FALLBACK_ARCHIVE_APPS: ArchiveAppItem[] = [
  {
    id: 'fallback-area-calculator',
    fileName: ' Abu-Hamad Area calculator.apk',
    title: 'Abu-Hamad Area calculator',
    urduSubtitle: 'زمین، پلاٹ اور رقبے کی پیمائش کا کیلکولیٹر',
    description:
      'مربع فٹ، مرلہ، کنال، ایکڑ اور گز کی درست پیمائش، لاگت حساب اور آسان ریکارڈ کے لیے ابوحماد گرافکس کی آفیشل ایپ۔',
    sizeBytes: 9094286,
    sizeLabel: '8.67 MB',
    downloadUrl:
      'https://archive.org/download/abu-hamad-area-calculator_202612/%20Abu-Hamad%20Area%20calculator.apk',
    category: 'area',
    mtime: 3,
  },
  {
    id: 'fallback-chack-calculator',
    fileName: ' Chack Calculator.apk',
    title: 'Chack Calculator',
    urduSubtitle: 'لکڑی و چک پیمائش اور خودکار بلنگ ایپ',
    description:
      'لکڑی، چک اور پیمائشی کاروبار کے لیے تیز حساب، آٹو ریٹ کیلکولیشن اور محفوظ بلنگ کی سہولت۔',
    sizeBytes: 129652,
    sizeLabel: '127 KB',
    downloadUrl:
      'https://archive.org/download/abu-hamad-area-calculator_202612/%20Chack%20Calculator.apk',
    category: 'chak',
    mtime: 2,
  },
  {
    id: 'fallback-khanqah-darul-falah',
    fileName: 'Khanqah-Darul-Falah (1).apk',
    title: 'Khanqah Darul Falah',
    urduSubtitle: 'دینی و روحانی آفیشل اینڈرائیڈ ایپ',
    description:
      'خانقاہ دارالفلاح کے بیانات، اوقات اور دینی معلومات کے لیے تیار کردہ آفیشل اینڈرائیڈ ایپ۔',
    sizeBytes: 7400927,
    sizeLabel: '7.06 MB',
    downloadUrl:
      'https://archive.org/download/abu-hamad-area-calculator_202612/Khanqah-Darul-Falah%20(1).apk',
    category: 'khanqah',
    mtime: 1,
  },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'APK';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeStem(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/\(\s*\d+\s*\)/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function detectCategory(fileName: string): ArchiveAppCategory {
  const lower = fileName.toLowerCase();
  if (lower.includes('area') || lower.includes('raqba') || lower.includes('plot')) return 'area';
  if (lower.includes('chack') || lower.includes('chak') || lower.includes('wood')) return 'chak';
  if (lower.includes('khanqah') || lower.includes('darul') || lower.includes('falah')) return 'khanqah';
  if (lower.includes('hisab') || lower.includes('karobar') || lower.includes('khata') || lower.includes('ledger')) {
    return 'hisab';
  }
  if (lower.includes('grfx') || lower.includes('graphic') || lower.includes('design')) return 'graphics';
  return 'other';
}

function getDisplayTitle(fileName: string): string {
  const cleaned = fileName
    .trim()
    .replace(/\.apk$/i, '')
    .replace(/\s*\(\d+\)\s*$/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.toLowerCase().includes('khanqah')) return 'Khanqah Darul Falah';
  if (cleaned.toLowerCase().includes('area')) return 'Abu-Hamad Area calculator';
  if (cleaned.toLowerCase().includes('chack') || cleaned.toLowerCase().includes('chak')) {
    return 'Chack Calculator';
  }
  return cleaned || 'Abu-Hamad App';
}

function getUrduSubtitle(category: ArchiveAppCategory): string {
  switch (category) {
    case 'area':
      return 'زمین، پلاٹ اور رقبے کی پیمائش کا کیلکولیٹر';
    case 'chak':
      return 'لکڑی و چک پیمائش اور خودکار بلنگ ایپ';
    case 'khanqah':
      return 'دینی و روحانی آفیشل اینڈرائیڈ ایپ';
    case 'hisab':
      return 'آف لائن کھاتہ، بلنگ اور حساب کتاب ایپ';
    case 'graphics':
      return 'ابوحماد گرافکس کی خصوصی ڈیزائن ایپ';
    default:
      return 'ابوحماد گرافکس کی آفیشل اینڈرائیڈ ایپ';
  }
}

function getDescription(category: ArchiveAppCategory, title: string): string {
  switch (category) {
    case 'area':
      return 'مربع فٹ، مرلہ، کنال، ایکڑ اور گز کی درست پیمائش، لاگت حساب اور آسان ریکارڈ کے لیے ابوحماد گرافکس کی آفیشل ایپ۔';
    case 'chak':
      return 'لکڑی، چک اور پیمائشی کاروبار کے لیے تیز حساب، آٹو ریٹ کیلکولیشن اور محفوظ بلنگ کی سہولت۔';
    case 'khanqah':
      return 'خانقاہ دارالفلاح کے بیانات، اوقات اور دینی معلومات کے لیے تیار کردہ آفیشل اینڈرائیڈ ایپ۔';
    case 'hisab':
      return 'کاروباری لین دین، ادھار کھاتہ اور پی ڈی ایف رسیدوں کے لیے آسان آف لائن ایپ۔';
    case 'graphics':
      return 'گرافکس ڈیزائن، پرنٹنگ اور موبائل کاموں کے لیے تیار کردہ مفید اینڈرائیڈ ایپ۔';
    default:
      return `${title} — ابوحماد گرافکس (Abu-Hamad Grfx) کی جانب سے تیار کردہ آفیشل اینڈرائیڈ ایپ۔`;
  }
}

function getCategoryRank(category: ArchiveAppCategory): number {
  switch (category) {
    case 'area':
      return 1;
    case 'chak':
      return 2;
    case 'khanqah':
      return 3;
    default:
      return 4;
  }
}

function sortArchiveApps(apps: ArchiveAppItem[]): ArchiveAppItem[] {
  return [...apps].sort((a, b) => {
    const rankDiff = getCategoryRank(a.category) - getCategoryRank(b.category);
    if (rankDiff !== 0) return rankDiff;
    return (b.mtime || 0) - (a.mtime || 0);
  });
}

function isImageFile(name: string): boolean {
  if (!name || name.toLowerCase().includes('__ia_thumb')) return false;
  return /\.(png|jpg|jpeg|webp|svg)$/i.test(name);
}

export function getCachedArchiveApps(): {apps: ArchiveAppItem[]; fetchedAt: number} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ARCHIVE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {apps?: ArchiveAppItem[]; fetchedAt?: number};
    if (!Array.isArray(parsed.apps) || parsed.apps.length === 0) return null;
    return {
      apps: parsed.apps,
      fetchedAt: typeof parsed.fetchedAt === 'number' ? parsed.fetchedAt : 0,
    };
  } catch {
    return null;
  }
}

function saveCachedArchiveApps(apps: ArchiveAppItem[], fetchedAt: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ARCHIVE_CACHE_KEY, JSON.stringify({apps, fetchedAt}));
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchArchiveMoreApps(): Promise<FetchArchiveAppsResult> {
  const cached = getCachedArchiveApps();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      apps: cached?.apps?.length ? cached.apps : FALLBACK_ARCHIVE_APPS,
      source: cached?.apps?.length ? 'cache' : 'fallback',
      fetchedAt: cached?.fetchedAt || 0,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(buildArchiveMetadataApiUrl(), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Archive HTTP ${res.status}`);
    }

    const data = (await res.json()) as ArchiveMetadataResponse;
    const files = Array.isArray(data.files) ? data.files : [];

    const imageByStem = new Map<string, string>();
    const imageList: Array<{stem: string; url: string}> = [];

    for (const file of files) {
      const name = typeof file.name === 'string' ? file.name : '';
      if (!isImageFile(name)) continue;
      const stem = normalizeStem(name);
      const url = buildArchiveDownloadUrl(name);
      if (stem && !imageByStem.has(stem)) {
        imageByStem.set(stem, url);
      }
      if (stem) {
        imageList.push({stem, url});
      }
    }

    const apkFiles = files.filter(
      (f) => typeof f.name === 'string' && /\.apk$/i.test(f.name)
    );

    if (apkFiles.length === 0) {
      throw new Error('No APK files found');
    }

    const mapped: ArchiveAppItem[] = apkFiles.map((f, idx) => {
      const fileName = String(f.name);
      const sizeBytes = Number(f.size) || 0;
      const mtime = Number(f.mtime) || 0;
      const category = detectCategory(fileName);
      const title = getDisplayTitle(fileName);
      const stem = normalizeStem(fileName);

      let iconUrl = imageByStem.get(stem);
      if (!iconUrl && stem) {
        const fuzzy = imageList.find(
          (img) => img.stem.includes(stem) || stem.includes(img.stem)
        );
        iconUrl = fuzzy?.url;
      }

      return {
        id: `apk-${idx}-${stem || 'app'}`,
        fileName,
        title,
        urduSubtitle: getUrduSubtitle(category),
        description: getDescription(category, title),
        sizeBytes,
        sizeLabel: formatBytes(sizeBytes),
        downloadUrl: buildArchiveDownloadUrl(fileName),
        iconUrl,
        category,
        mtime,
      };
    });

    const sorted = sortArchiveApps(mapped);
    const fetchedAt = Date.now();
    saveCachedArchiveApps(sorted, fetchedAt);

    return {
      apps: sorted,
      source: 'live',
      fetchedAt,
    };
  } catch {
    return {
      apps: cached?.apps?.length ? cached.apps : FALLBACK_ARCHIVE_APPS,
      source: cached?.apps?.length ? 'cache' : 'fallback',
      fetchedAt: cached?.fetchedAt || 0,
    };
  }
}
