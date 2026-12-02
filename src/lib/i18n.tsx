'use client';

import {createContext, useCallback, useContext, useEffect, useState, type ReactNode} from 'react';

export type Translate = (zh: string, en: string) => string;
type Language = {tag: string; shortName: string; switchLabel: (t: Translate) => string; translate: Translate};

export const languages = {
  zh: {tag: 'zh-CN', shortName: '中文', switchLabel: t => t('切换到中文', 'Switch to Chinese'), translate: (zh) => zh},
  en: {tag: 'en', shortName: 'EN', switchLabel: t => t('切换到英文', 'Switch to English'), translate: (_zh, en) => en},
} satisfies Record<string, Language>;

export type Locale = keyof typeof languages;
const locales = Object.keys(languages) as Locale[];
const storageKey = 'LEOPNT-language';
export const localeTag = (locale: Locale) => languages[locale].tag;
export const nextLocale = (locale: Locale) => locales[(locales.indexOf(locale) + 1) % locales.length];
const storedLocale = (value: string | null): Locale =>
  locales.find(locale => locale === value) ?? 'zh';

type LanguageContextValue = {locale: Locale; t: Translate; setLocale: (locale: Locale) => void};
const LanguageContext = createContext<LanguageContextValue>({
  locale: 'zh', t: languages.zh.translate, setLocale: () => {},
});

export function LanguageProvider({children}: {children: ReactNode}) {
  const [locale, setLanguage] = useState<Locale>('zh');
  useEffect(() => {
    try { setLanguage(storedLocale(localStorage.getItem(storageKey))); } catch {}
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setLanguage(storedLocale(event.newValue));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => { document.documentElement.lang = localeTag(locale); }, [locale]);
  const setLocale = useCallback((choice: Locale) => {
    setLanguage(choice);
    try { localStorage.setItem(storageKey, choice); } catch {}
  }, []);
  return <LanguageContext.Provider value={{locale, t: languages[locale].translate, setLocale}}>
    {children}
  </LanguageContext.Provider>;
}

export function useLanguage() { return useContext(LanguageContext); }
