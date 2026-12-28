export interface OtaVersionInfo {
  version: number;
  versionName: string;
  buildId: string;
  updatedAt: string;
  apkReleaseUrl: string;
  pwaUrl: string;
}

export interface OtaCheckResult {
  hasUpdate: boolean;
  currentVersion: number;
  isNativeApp: boolean;
  remote: OtaVersionInfo;
}

const DEFAULT_OTA_URL =
  'https://naqshbandia.github.io/Abu-Hamad-Asan-Karobar/ota/version.json';

export function getCurrentAppVersion(): number {
  const raw = Number(import.meta.env.VITE_APP_VERSION || '0');
  return Number.isFinite(raw) ? raw : 0;
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: {isNativePlatform?: () => boolean};
  };
  return Boolean(win.Capacitor?.isNativePlatform?.());
}

export async function checkForOtaUpdate(): Promise<OtaCheckResult | null> {
  if (typeof window === 'undefined') return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const isNativeApp = isCapacitorNative();
  const currentVersion = getCurrentAppVersion();
  const configuredUrl = import.meta.env.VITE_OTA_URL as string | undefined;

  const candidateUrls: string[] = [];
  if (configuredUrl) {
    candidateUrls.push(configuredUrl);
  } else {
    // Prefer same-origin ota/version.json when served from web/GitHub Pages
    if (!isNativeApp && window.location.protocol.startsWith('http')) {
      candidateUrls.push(`${import.meta.env.BASE_URL}ota/version.json`);
    }
    candidateUrls.push(DEFAULT_OTA_URL);
  }

  for (const url of candidateUrls) {
    try {
      const separator = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${separator}t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const data = (await res.json()) as Partial<OtaVersionInfo>;
      if (!data || typeof data.version !== 'number' || !Number.isFinite(data.version)) {
        continue;
      }
      const remote: OtaVersionInfo = {
        version: data.version,
        versionName: data.versionName || `1.0.${data.version}`,
        buildId: data.buildId || '',
        updatedAt: data.updatedAt || '',
        apkReleaseUrl:
          data.apkReleaseUrl ||
          'https://github.com/naqshbandia/Abu-Hamad-Asan-Karobar/releases/tag/latest-apk',
        pwaUrl:
          data.pwaUrl || 'https://naqshbandia.github.io/Abu-Hamad-Asan-Karobar/',
      };
      return {
        hasUpdate: currentVersion > 0 && remote.version > currentVersion,
        currentVersion,
        isNativeApp,
        remote,
      };
    } catch {
      // Ignore network/CORS errors silently when offline or before GitHub Pages is enabled
    }
  }

  return null;
}
