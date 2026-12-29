import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';

export type AppLanguage = 'ur' | 'en';
export const LANGUAGE_STORAGE_KEY = 'abuhamad_app_lang';

interface LanguageContextValue {
  lang: AppLanguage;
  isEn: boolean;
  dir: 'rtl' | 'ltr';
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  tr: (urdu: string, english: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'ur';
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'en' || saved === 'ur') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'ur';
}

export function getActiveLanguage(): AppLanguage {
  if (typeof document !== 'undefined') {
    const htmlLang = document.documentElement.lang;
    if (htmlLang === 'en') return 'en';
    if (htmlLang === 'ur') return 'ur';
  }
  return readInitialLanguage();
}

export const LanguageProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [lang, setLangState] = useState<AppLanguage>(readInitialLanguage);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
      } catch {
        // Ignore storage access errors
      }
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: AppLanguage = prev === 'ur' ? 'en' : 'ur';
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
        } catch {
          // Ignore storage access errors
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  }, [lang]);

  const tr = useCallback(
    (urdu: string, english: string) => (lang === 'en' ? english : urdu),
    [lang]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isEn: lang === 'en',
      dir: lang === 'en' ? 'ltr' : 'rtl',
      setLang,
      toggleLang,
      tr,
    }),
    [lang, setLang, toggleLang, tr]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'ur',
      isEn: false,
      dir: 'rtl',
      setLang: () => undefined,
      toggleLang: () => undefined,
      tr: (urdu) => urdu,
    };
  }
  return ctx;
}
