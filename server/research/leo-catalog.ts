import {createHash} from 'node:crypto';
import type {ResearchItem} from './feeds.ts';

export const leoCatalogUrl = 'https://raw.githubusercontent.com/spacelibres/LeoSOP/main/docs/leo-pnt-catalog.tsv';
export const leoCatalogPage = 'https://github.com/spacelibres/LeoSOP/blob/main/docs/leo-pnt-catalog.tsv';
const titleKey = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function identifiers(urls: string[]) {
  return urls.flatMap(url => {
    const u = new URL(url);
    const ax = u.hostname === 'arxiv.org' ? u.pathname.match(/^\/(?:abs|pdf)\/(\d{4}\.\d{4,5})(v\d+)?(?:\.pdf)?$/) : u.pathname.match(/^\/10\.48550\/arxiv\.(\d{4}\.\d{4,5})(v\d+)?$/i);
    if (ax) return [`arxiv:${ax[1]}`];
    return u.hostname === 'doi.org' ? [`doi:${decodeURIComponent(u.pathname.slice(1)).toLowerCase()}`] : [u.href];
  });
}

export function parseLeoCatalog(tsv: string, timestamp = new Date().toISOString()): ResearchItem[] {
  const lines = tsv.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  if (lines.shift() !== 'first_date\ttitle\ttopics\thas_abstract\tlinks\tqueries\tmentions') throw new Error('Invalid LeoSOP catalog header');
  if (!lines.length) throw new Error('Empty LeoSOP catalog');
  return lines.map((line, i) => {
    const fields = line.split('\t');
    const [published, title, topics, hasAbstract, links] = fields;
    if (fields.length !== 7 || !title || !/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(published) || !Number.isFinite(Date.parse(published)) || !['0','1'].includes(hasAbstract)) throw new Error(`Invalid LeoSOP catalog row ${i + 2}`);
    const urls = links.split(/\s+/);
    for (const url of urls) {const u = new URL(url); if (u.protocol !== 'https:' || u.username || u.password) throw new Error('Invalid catalog link');}
    const keys = identifiers(urls);
    const arxivId = keys.find(k => k.startsWith('arxiv:'))?.slice(6);
    const id = arxivId ? `arxiv:${arxivId}` : keys.find(k => k.startsWith('doi:')) ?? 'leosop:' + createHash('sha256').update(titleKey(title)).digest('hex');
    return {id, kind: 'paper', title, summary: '', published, updated: published,
      source: 'LeoSOP 文献目录', url: arxivId ? `https://arxiv.org/abs/${arxivId}` : urls[0],
      firstSeen: timestamp, lastSeen: timestamp,
      catalog: {sourceUrl: leoCatalogPage, links: urls, topics: topics.split(','), abstractAvailable: hasAbstract === '1'},
      ...(arxivId ? {arxivId, version: arxivId, pdfUrl: `https://arxiv.org/pdf/${arxivId}`} : {})};
  });
}

export function mergeLeoCatalog(existing: ResearchItem[], incoming: ResearchItem[]) {
  const items = new Map(existing.map(item => [item.id, item]));
  const aliases = new Map<string, string>();
  const index = (p: ResearchItem) => {
    aliases.set('title:' + titleKey(p.title), p.id);
    aliases.set(p.id, p.id);
    for (const key of identifiers([p.url, ...(p.catalog?.links ?? [])])) aliases.set(key, p.id);
  };
  existing.forEach(index);
  let added = 0, matched = 0;
  for (const next of incoming) {
    const keys = [next.id, ...identifiers(next.catalog!.links), 'title:' + titleKey(next.title)];
    const found = keys.map(k => aliases.get(k)).find(Boolean);
    const previous = found ? items.get(found) : undefined;
    const item = previous ? {...previous, catalog: next.catalog, lastSeen: next.lastSeen} : next;
    items.set(item.id, item); index(item);
    if (previous) matched++; else added++;
  }
  return {items: [...items.values()], added, matched};
}
