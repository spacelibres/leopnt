import {XMLParser, XMLValidator} from 'fast-xml-parser';
import type {Introduction} from '../../src/lib/research-introduction.ts';

export type ResearchItem = {
  id: string; kind: 'paper' | 'news'; title: string; url: string; source: string;
  published: string; updated: string; summary: string; authors?: string[];
  arxivId?: string; version?: string; pdfUrl?: string; pdfFile?: string;
  sha256?: string; pdfStatus?: string; pdfError?: string; firstSeen: string; lastSeen: string;
  introduction?: Introduction; translationStatus?: 'ready' | 'pending' | 'failed';
  catalog?: {sourceUrl: string; links: string[]; topics: string[]; abstractAvailable: boolean};
};
const array = (x: any): any[] => x == null ? [] : Array.isArray(x) ? x : [x];
const value = (x: any): string => typeof x === 'object' ? String(x?.['#text'] ?? '') : String(x ?? '');
const plain = (x: any) => value(x).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export function relevant(s: string) {
  // Natural pulsars and spacecraft XNAV are not Xona's commercial Pulsar system.
  if (!/xona/i.test(s) && /x[ -]?ray|\bxnav\b|pulsar timing|pulsar astronomy|magnetar|variable stars|extraterrestrial/i.test(s.slice(0, 240))) return false;
  if (/低軌道.{0,30}(測位|航法)|(?:orbite basse).{0,80}(positionnement|navigation)|(?:erdnah|erdorbit).{0,80}(ortung|navigation)/i.test(s)) return true;
  return /(leo[ -]?pnt|leopnt|低轨.{0,20}(导航|定位|授时)|(导航|定位|授时).{0,20}低轨|low[ -]earth[ -]orbit.{0,80}(position|navigat|timing)|\b(leo|starlink|oneweb|iridium|xona|centispace)\b.{0,100}(positioning|navigation|pseudorange|pnt|locali[sz]ation)|(?:positioning|navigation|pnt).{0,100}\b(leo|starlink|oneweb|iridium|xona)\b)/i.test(s);
}

export function parseFeed(xml: string, source: string, timestamp = new Date().toISOString()): {items: ResearchItem[]; total: number} {
  if (XMLValidator.validate(xml) !== true || /<!DOCTYPE/i.test(xml)) throw new Error('Invalid feed XML');
  // DTDs are rejected above, so only ordinary XML character entities are decoded.
  const data = new XMLParser({ignoreAttributes: false, processEntities: true, removeNSPrefix: true}).parse(xml);
  const atom = data.feed;
  if (!atom && !data.rss?.channel) throw new Error('Expected Atom or RSS feed');
  const entries = array(atom ? atom.entry : data.rss.channel.item);
  const items: ResearchItem[] = [];
  for (const e of entries) {
    const title = plain(e.title);
    const summary = plain(e.summary ?? e.description);
    const id = value(e.id);
    if (id.includes('/api/errors')) throw new Error(summary || 'arXiv API error');
    const match = id.match(/\/abs\/(\d{4}\.\d{4,5})(v\d+)?$/);
    const url = match ? `https://arxiv.org/abs/${match[1]}${match[2] ?? ''}` : value(e.link);
    try { if (!['https:', 'http:'].includes(new URL(url).protocol)) continue; } catch { continue; }
    if (!title || !relevant(title + ' ' + summary)) continue;
    const published = value(e.published ?? e.pubDate);
    items.push({id: match ? `arxiv:${match[1]}` : url, kind: match ? 'paper' : 'news',
      title, summary, url, source: match ? 'arXiv' : plain(e.source) || source,
      published: Number.isFinite(Date.parse(published)) ? new Date(published).toISOString() : timestamp,
      updated: value(e.updated) || published || timestamp,
      firstSeen: timestamp, lastSeen: timestamp,
      ...(match ? {arxivId: match[1], version: match[1] + (match[2] ?? ''),
        pdfUrl: `https://arxiv.org/pdf/${match[1]}${match[2] ?? ''}`,
        authors: array(e.author).map(a => plain(a.name))} : {}),
    });
  }
  return {items, total: Number(atom?.totalResults ?? entries.length)};
}

export function mergeItem(previous: ResearchItem | undefined, next: ResearchItem): ResearchItem {
  const result = {...previous, ...next, firstSeen: previous?.firstSeen ?? next.firstSeen};
  if (previous?.version && previous.version !== next.version) {
    delete result.pdfFile; delete result.sha256; delete result.pdfError;
    result.pdfStatus = 'pending';
  }
  return result;
}
