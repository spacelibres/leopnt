/** Kept aligned with the site's language menu; usable by Node without importing Vue. */
export const researchLanguages = {
  zh: 'zh-CN', 'zh-TW': 'zh-TW', en: 'en', ja: 'ja', ko: 'ko', es: 'es', fr: 'fr', de: 'de',
  it: 'it', pt: 'pt', ru: 'ru', ar: 'ar', fa: 'fa', he: 'iw', hi: 'hi', id: 'id', nl: 'nl',
  pl: 'pl', th: 'th', tr: 'tr', uk: 'uk', vi: 'vi',
} as const;
export type ResearchLocale = keyof typeof researchLanguages;
export type Introduction = {title: string; summary: string; locale: string; sourceHash: string;
  translatedAt: string; provider: string; basis: 'abstract' | 'headline'};

export function introductionSource(item: {title: string; summary: string; source: string; kind: string}) {
  let summary = item.summary.replace(/&nbsp;|&#160;|&#xA0;/gi, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  if (item.kind === 'news') summary = summary.replace(/<[^>]*>/g, ' ');
  summary = summary.replace(/\s+/g, ' ').trim();
  const baseTitle = item.title.endsWith(' - ' + item.source) ? item.title.slice(0, -item.source.length - 3) : item.title;
  if ([baseTitle, item.title, baseTitle + ' ' + item.source].includes(summary)) summary = '';
  // Extract complete leading sentences, without synthesizing claims or changing numbers.
  const sentences = summary.match(/[^.!?]+[.!?](?:\s+|$)|.+$/g) ?? [summary];
  let intro = '';
  for (const sentence of sentences) {
    if (intro && (intro + sentence).length > 1100) break;
    intro += sentence;
    if (intro.length >= 700) break;
  }
  if (intro.length > 1500) intro = intro.slice(0, 1490).replace(/\s+\S*$/, '') + '…';
  return {title: item.title, summary: intro.trim() || baseTitle, basis: summary ? 'abstract' as const : 'headline' as const};
}
