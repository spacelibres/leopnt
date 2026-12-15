import {onScopeDispose, shallowRef, watch} from 'vue';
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

function initialLocale(): Locale {
  try {
    return storedLocale(localStorage.getItem(storageKey)) ?? detectLocale();
  } catch {
    return detectLocale();
  }
}

const locale = shallowRef<Locale>(initialLocale());
const dictionary = shallowRef<Dictionary | null>(null);

export function initializeLanguage() {
  function sync(event: StorageEvent) {
    if (event.key === null) locale.value = detectLocale();
    if (event.key === storageKey) locale.value = storedLocale(event.newValue) ?? detectLocale();
  }
  window.addEventListener('storage', sync);
  onScopeDispose(() => window.removeEventListener('storage', sync));

  watch(locale, async (choice, _, onCleanup) => {
    document.documentElement.lang = localeTag(choice);
    document.documentElement.dir = languages[choice].dir;
    dictionary.value = null;
    if (choice === 'zh') return;
    let current = true;
    onCleanup(() => { current = false; });
    try {
      const entries = await localeLoaders[choice]();
      if (current) dictionary.value = entries;
    } catch {
      // Use the English text until a dictionary is available.
    }
  }, {immediate: true});
}

function setLocale(choice: Locale) {
  locale.value = choice;
  try { localStorage.setItem(storageKey, choice); } catch {}
}

const t: Translate = (zh, en, translations) => {
  if (locale.value === 'zh') return zh;
  if (locale.value === 'en') return translations?.en ?? en;
  return dictionary.value?.[zh] ?? translations?.[locale.value] ?? en;
};

const language = {
  get locale() { return locale.value; },
  get dictionary() { return dictionary.value; },
  t, setLocale,
  tr: (zh: string) => locale.value === 'zh' ? zh : dictionary.value?.[zh] ?? zh,
};

export const useLanguage = () => language;
