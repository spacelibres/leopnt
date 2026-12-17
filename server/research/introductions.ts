import {readFile, open, unlink, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fetch, ProxyAgent} from 'undici';
import {researchLanguages, introductionSource, type Introduction, type ResearchLocale} from '../../src/lib/research-introduction.ts';
import {atomicWrite, researchDir} from './store.ts';
import type {ResearchItem} from './feeds.ts';

type Entry = {translations: Record<string, Introduction>; errors?: Record<string, string>};
export type IntroductionCache = {updatedAt: string | null; items: Record<string, Entry>};
export const sourceHash = (item: ResearchItem) => createHash('sha256').update(JSON.stringify([item.version, introductionSource(item)])).digest('hex');
export async function readIntroductions(): Promise<IntroductionCache> {
  try {return JSON.parse(await readFile(path.join(researchDir(), 'introductions.json'), 'utf8'));}
  catch (e: any) {if (e.code !== 'ENOENT') throw e; return {updatedAt: null, items: {}};}
}
export function localizeItems(items: ResearchItem[], cache: IntroductionCache, language: string) {
  const locale = Object.hasOwn(researchLanguages, language) ? language : 'en';
  let ready = 0, failed = 0;
  const localized = items.map(item => {
    const entry = cache.items[item.id]; const intro = entry?.translations[locale];
    if (intro && intro.sourceHash === sourceHash(item)) {ready++; return {...item, introduction: intro, translationStatus: 'ready' as const};}
    if (entry?.errors?.[locale]) failed++;
    return {...item, translationStatus: entry?.errors?.[locale] ? 'failed' as const : 'pending' as const};
  });
  return {items: localized, translation: {locale, ready, total: items.length, failed, pending: items.length - ready - failed, updatedAt: cache.updatedAt}};
}
export function parseTranslations(data: unknown, length: number): string[] {
  if (!Array.isArray(data) || data.length !== length) throw new Error('Unexpected translation batch length');
  return data.map(row => {
    const value = typeof row === 'string' ? row : Array.isArray(row) ? row[0] : null;
    if (typeof value !== 'string' || !value.trim()) throw new Error('Missing translation text');
    return value.trim();
  });
}

export async function translateIntroductions(items: ResearchItem[], selected = Object.keys(researchLanguages)) {
  await mkdir(researchDir(), {recursive: true});
  const lockFile = path.join(researchDir(), 'translation.lock');
  let lock;
  try {lock = await open(lockFile, 'wx');}
  catch (e: any) {
    if (e.code !== 'EEXIST') throw e;
    const pid = Number(await readFile(lockFile, 'utf8')); let alive = true;
    try {process.kill(pid, 0);} catch (err: any) {if (err.code === 'ESRCH') alive = false;}
    if (alive) throw new Error('Translation job already running');
    await unlink(lockFile); lock = await open(lockFile, 'wx');
  }
  await lock.writeFile(String(process.pid));
  const proxy = process.env.RESEARCH_HTTP_PROXY;
  const dispatcher = proxy ? new ProxyAgent(proxy) : undefined;
  const cache = await readIntroductions();
  let generated = 0, failures = 0;
  const save = async () => {cache.updatedAt = new Date().toISOString(); await atomicWrite(path.join(researchDir(), 'introductions.json'), JSON.stringify(cache));};
  try {
    for (const language of selected) {
      if (!Object.hasOwn(researchLanguages, language)) throw new Error('Unsupported research language: ' + language);
      const locale = language as ResearchLocale;
      const pending = items.filter(item => cache.items[item.id]?.translations[locale]?.sourceHash !== sourceHash(item));
      // Four records per request keep public translation requests small and sequential.
      for (let offset = 0; offset < pending.length; offset += 4) {
        const batch = pending.slice(offset, offset + 4);
        const texts = batch.flatMap(item => {const s = introductionSource(item); return [s.title, s.summary];});
        try {
          let translated: string[] = [];
          for (let attempt = 0; ; attempt++) {
            try {
              const body = new URLSearchParams(); for (const text of texts) body.append('q', text);
              // Same existing Google web-translation workflow used by scripts/build-i18n.mjs.
              const endpoint = 'https://clients5.google.com/translate_a/t?' + new URLSearchParams({client: 'dict-chrome-ex', sl: 'auto', tl: researchLanguages[locale]});
              const response = await fetch(endpoint, {method: 'POST', body, signal: AbortSignal.timeout(30000),
                headers: {'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'leopnt-i18n/1.0'}, ...(dispatcher ? {dispatcher} : {})});
              if (!response.ok) {await response.body?.cancel(); throw new Error('Translation HTTP ' + response.status);}
              translated = parseTranslations(await response.json(), texts.length); break;
            } catch (e) {if (attempt >= 2) throw e; await delay(3000 * (attempt + 1));}
          }
          for (let i = 0; i < batch.length; i++) {
            const item = batch[i]; const entry = cache.items[item.id] ??= {translations: {}};
            entry.translations[locale] = {title: translated[i * 2], summary: translated[i * 2 + 1], locale,
              sourceHash: sourceHash(item), basis: introductionSource(item).basis, translatedAt: new Date().toISOString(), provider: 'google-web'};
            if (entry.errors) delete entry.errors[locale]; generated++;
          }
        } catch (e) {
          for (const item of batch) {const entry = cache.items[item.id] ??= {translations: {}}; (entry.errors ??= {})[locale] = String(e); failures++;}
        }
        await save(); await delay(700);
      }
      console.info(JSON.stringify({researchTranslation: locale, ready: localizeItems(items, cache, locale).translation.ready, total: items.length}));
    }
    await save(); return {generated, failures};
  } finally {await dispatcher?.close(); await lock.close(); await unlink(lockFile);}
}
