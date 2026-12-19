import type {ResearchItem} from './feeds.ts';

export function queryResearch(items: ResearchItem[], params: URLSearchParams) {
  const q = (params.get('q') || '').trim().slice(0, 200).toLowerCase();
  const kind = params.get('kind');
  const integer = (name: string, fallback: number, max: number) => {
    const n = Number(params.get(name));
    return Number.isFinite(n) && n >= 0 && params.has(name) ? Math.min(max, Math.floor(n)) : fallback;
  };
  const limit = Math.max(1, integer('limit', 50, 200));
  const offset = integer('offset', 0, Number.MAX_SAFE_INTEGER);
  const sort = params.get('sort') === 'updated' ? 'updated' : 'published';
  const matches = items.filter(p => (!kind || p.kind === kind) && (!q ||
    `${p.title} ${p.summary} ${p.introduction?.title ?? ''} ${p.introduction?.summary ?? ''} ${p.source} ${(p.authors ?? []).join(' ')} ${(p.catalog?.topics ?? []).join(' ')}`.toLowerCase().includes(q)))
    .sort((a, b) => (Date.parse(b[sort]) || 0) - (Date.parse(a[sort]) || 0) || a.id.localeCompare(b.id));
  return {total: matches.length, offset, limit, sort, stats: {
    all: items.length, papers: items.filter(p => p.kind === 'paper').length,
    news: items.filter(p => p.kind === 'news').length,
    pdfs: items.filter(p => p.pdfStatus === 'downloaded').length,
  }, items: matches.slice(offset, offset + limit)};
}
