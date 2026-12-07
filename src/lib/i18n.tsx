'use client';

import {createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {localeLoaders} from './locale-loaders';

type Language = {
  tag: string;
  nativeName: string;
  shortName: string;
  dir: 'ltr' | 'rtl';
};

export const languages = {
  zh: {tag: 'zh-CN', nativeName: '中文', shortName: '中文', dir: 'ltr'},
  'zh-TW': {tag: 'zh-TW', nativeName: '繁體中文', shortName: '繁中', dir: 'ltr'},
  en: {tag: 'en', nativeName: 'English', shortName: 'EN', dir: 'ltr'},
  ja: {tag: 'ja', nativeName: '日本語', shortName: '日本語', dir: 'ltr'},
  ko: {tag: 'ko', nativeName: '한국어', shortName: '한국어', dir: 'ltr'},
  es: {tag: 'es', nativeName: 'Español', shortName: 'ES', dir: 'ltr'},
  fr: {tag: 'fr', nativeName: 'Français', shortName: 'FR', dir: 'ltr'},
  de: {tag: 'de', nativeName: 'Deutsch', shortName: 'DE', dir: 'ltr'},
  it: {tag: 'it', nativeName: 'Italiano', shortName: 'IT', dir: 'ltr'},
  pt: {tag: 'pt', nativeName: 'Português', shortName: 'PT', dir: 'ltr'},
  ru: {tag: 'ru', nativeName: 'Русский', shortName: 'RU', dir: 'ltr'},
  ar: {tag: 'ar', nativeName: 'العربية', shortName: 'AR', dir: 'rtl'},
  fa: {tag: 'fa', nativeName: 'فارسی', shortName: 'FA', dir: 'rtl'},
  he: {tag: 'he', nativeName: 'עברית', shortName: 'HE', dir: 'rtl'},
  hi: {tag: 'hi', nativeName: 'हिन्दी', shortName: 'HI', dir: 'ltr'},
  id: {tag: 'id', nativeName: 'Bahasa Indonesia', shortName: 'ID', dir: 'ltr'},
  nl: {tag: 'nl', nativeName: 'Nederlands', shortName: 'NL', dir: 'ltr'},
  pl: {tag: 'pl', nativeName: 'Polski', shortName: 'PL', dir: 'ltr'},
  th: {tag: 'th', nativeName: 'ไทย', shortName: 'TH', dir: 'ltr'},
  tr: {tag: 'tr', nativeName: 'Türkçe', shortName: 'TR', dir: 'ltr'},
  uk: {tag: 'uk', nativeName: 'Українська', shortName: 'UK', dir: 'ltr'},
  vi: {tag: 'vi', nativeName: 'Tiếng Việt', shortName: 'VI', dir: 'ltr'},
} satisfies Record<string, Language>;

export type Locale = keyof typeof languages;
export type Dictionary = Record<string, string>;
export type Translate = (zh: string, en: string, translations?: Partial<Record<Locale, string>>) => string;

export const locales = Object.keys(languages) as Locale[];
const storageKey = 'LEOPNT-language';
const alias: Record<string, Locale> = {
  zh: 'zh', 'zh-cn': 'zh', 'zh-hans': 'zh', 'zh-sg': 'zh',
  'zh-tw': 'zh-TW', 'zh-hk': 'zh-TW', 'zh-mo': 'zh-TW', 'zh-hant': 'zh-TW',
  in: 'id', iw: 'he',
};
export const localeTag = (locale: Locale) => languages[locale].tag;
export const nextLocale = (locale: Locale) => locales[(locales.indexOf(locale) + 1) % locales.length];

function detectLocale(): Locale {
  if (typeof navigator === 'undefined') return 'en';
  const tags = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
  for (const tag of tags) {
    const lower = tag.toLowerCase();
    if (alias[lower]) return alias[lower];
    const base = lower.split('-')[0];
    if (base in languages) return base as Locale;
  }
  return 'en';
}

function storedLocale(value: string | null): Locale | null {
  return locales.find(locale => locale === value) ?? null;
}

type LanguageContextValue = {
  locale: Locale;
  t: Translate;
  tr: (zh: string) => string;
  setLocale: (locale: Locale) => void;
  dictionary: Dictionary | null;
};

const LanguageContext = createContext<LanguageContextValue>({
  locale: 'zh',
  t: (zh) => zh,
  tr: (zh) => zh,
  setLocale: () => {},
  dictionary: null,
});

export function LanguageProvider({children}: {children: ReactNode}) {
  const [locale, setLanguage] = useState<Locale>('zh');
  const [dictionary, setDictionary] = useState<Dictionary | null>(null);

  useEffect(() => {
    try {
      const saved = storedLocale(localStorage.getItem(storageKey));
      setLanguage(saved ?? detectLocale());
    } catch {
      setLanguage(detectLocale());
    }
    const sync = (event: StorageEvent) => {
      if (event.key === null) {
        setLanguage(detectLocale());
        return;
      }
      if (event.key !== storageKey) return;
      const next = storedLocale(event.newValue);
      if (next) setLanguage(next);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    let active = true;
    setDictionary(null);
    if (locale === 'zh') return () => {active = false;};
    const loader = localeLoaders[locale as keyof typeof localeLoaders];
    if (!loader) return () => {active = false;};
    loader().then(value => {
      if (active) setDictionary(value as Dictionary);
    }).catch(() => {
      if (active) setDictionary(null);
    });
    return () => {active = false;};
  }, [locale]);

  useEffect(() => {
    document.documentElement.lang = localeTag(locale);
    document.documentElement.dir = languages[locale].dir;
  }, [locale]);

  const setLocale = useCallback((choice: Locale) => {
    setLanguage(choice);
    try { localStorage.setItem(storageKey, choice); } catch {}
  }, []);

  const t = useCallback<Translate>((zh, en, translations) => {
    if (locale === 'zh') return zh;
    if (locale === 'en') return translations?.en ?? en;
    return dictionary?.[zh] ?? translations?.[locale] ?? en;
  }, [dictionary, locale]);

  const tr = useCallback((zh: string) => {
    if (locale === 'zh') return zh;
    return dictionary?.[zh] ?? zh;
  }, [dictionary, locale]);

  const value = useMemo(() => ({locale, t, tr, setLocale, dictionary}), [dictionary, locale, setLocale, t, tr]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
