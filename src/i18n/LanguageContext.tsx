import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

export type Locale = 'zh' | 'en';

const STORAGE_KEY = 'zhifan-site-lang';

function normalizeLocale(raw: string | null | undefined): Locale | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  if (lower === 'zh' || lower.startsWith('zh-')) return 'zh';
  return null;
}

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'zh';
  try {
    const queryLang = normalizeLocale(new URLSearchParams(window.location.search).get('lang'));
    if (queryLang) {
      try { window.localStorage.setItem(STORAGE_KEY, queryLang); } catch { /* Ignore storage quota/privacy mode */ }
      return queryLang;
    }
  } catch { /* Ignore malformed URL */ }
  try {
    const saved = normalizeLocale(window.localStorage.getItem(STORAGE_KEY));
    if (saved) return saved;
  } catch { /* Ignore restricted storage */ }
  return 'zh';
}

export interface LanguageContextValue {
  locale: Locale;
  isEn: boolean;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  pick: <T>(zh: T, en: T) => T;
}

const defaultPick = <T,>(zh: T, _en: T): T => zh;

const LanguageContext = createContext<LanguageContextValue>({
  locale: 'zh',
  isEn: false,
  setLocale: () => {},
  toggleLocale: () => {},
  pick: defaultPick,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch { /* Keep session in memory if storage is blocked */ }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((current) => {
      const next: Locale = current === 'zh' ? 'en' : 'zh';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch { /* Keep session in memory if storage is blocked */ }
      return next;
    });
  }, []);

  useLayoutEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
    document.documentElement.dataset.lang = locale;
  }, [locale]);

  const value = useMemo<LanguageContextValue>(() => {
    const isEn = locale === 'en';
    return {
      locale,
      isEn,
      setLocale,
      toggleLocale,
      pick: <T,>(zh: T, en: T): T => (isEn ? en : zh),
    };
  }, [locale, setLocale, toggleLocale]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
