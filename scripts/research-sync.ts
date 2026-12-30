import {readFile, mkdir, open, unlink, stat, copyFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {fetch, ProxyAgent} from 'undici';
import {parseFeed, mergeItem, relevant, type ResearchItem} from '../server/research/feeds';
import {atomicWrite, readResearch, saveResearch, researchDir, type SourceStatus} from '../server/research/store';
import {translateIntroductions} from '../server/research/introductions.ts';
import {leoCatalogUrl, parseLeoCatalog, mergeLeoCatalog} from '../server/research/leo-catalog.ts';
import {retryDelay, collectionOutcome, researchSchedule} from '../server/research/schedule.ts';

// Configuration is trusted repository data, never supplied by public API callers.
const config = JSON.parse(await readFile(new URL('../research/leopnt/sources.json', import.meta.url), 'utf8'));
const reviews = JSON.parse(await readFile(new URL('../research/leopnt/scope-review.json', import.meta.url), 'utf8'));
const root = researchDir(); await mkdir(root, {recursive: true});
const lockPath = path.join(root, 'sync.lock');
let lock;
try {lock = await open(lockPath, 'wx'); await lock.writeFile(String(process.pid));}
catch (e: any) {
  if (e.code !== 'EEXIST') throw e;
  // A terminated process may leave a lock; verify the owner before recovery.
  const pid = Number(await readFile(lockPath, 'utf8'));
  let alive = true;
  try {process.kill(pid, 0);} catch (err: any) {if (err.code === 'ESRCH') alive = false;}
  if (alive) throw new Error('Research sync already running');
  await unlink(lockPath); lock = await open(lockPath, 'wx'); await lock.writeFile(String(process.pid));
}
const proxy = process.env.RESEARCH_HTTP_PROXY;
const dispatcher = proxy ? new ProxyAgent(proxy) : undefined;
let lastArxiv = 0;
async function download(url: string, limit: number): Promise<Buffer> {
  for (let attempt = 0; ; attempt++) {
    let retryAfter: string | null = null;
    try {
      if (new URL(url).hostname.endsWith('arxiv.org')) {
        await delay(Math.max(0, 3200 - (Date.now() - lastArxiv))); lastArxiv = Date.now();
      }
      const r = await fetch(url, {signal: AbortSignal.timeout(45000), redirect: 'follow',
        headers: {'User-Agent': 'LEOPNT-Research/1.0 (+https://leopnt.net)'}, ...(dispatcher ? {dispatcher} : {})});
      if (!r.ok) {retryAfter = r.headers.get('retry-after'); await r.body?.cancel(); throw new Error(`HTTP ${r.status}`);}
      const chunks: Uint8Array[] = []; let size = 0;
      if (!r.body) throw new Error('Empty response');
      for await (const chunk of r.body) {size += chunk.length; if (size > limit) throw new Error('Response size limit exceeded'); chunks.push(chunk);}
      return Buffer.concat(chunks);
    } catch (e) {if (attempt >= 2) throw e; await delay(retryDelay(attempt, retryAfter));}
  }
}

const startedAt = new Date().toISOString();
const runStatus = (value: Record<string, unknown>) => atomicWrite(path.join(root, 'last-run.json'), JSON.stringify({startedAt, schedule: researchSchedule, ...value}, null, 2));
try {
  await runStatus({status: 'running', stage: 'collection'});
  const state = await readResearch();
  const rejected = state.items.filter(p => p.kind === 'paper' && !p.catalog && !relevant(p.title + ' ' + p.summary));
  // Retain out-of-scope records for audit without promoting them as LEOPNT results.
  if (rejected.length) await atomicWrite(path.join(root, 'quarantined.json'), JSON.stringify(rejected, null, 2));
  const items = new Map(state.items.filter(p => !rejected.includes(p)).map(p => [p.id, p]));
  // Seed from the audited initial archive without redownloading metadata.
  const seed = JSON.parse(await readFile(new URL('../research/leopnt/catalog.json', import.meta.url), 'utf8'));
  for (const p of seed) if (!String(p.scope).startsWith('排除') && !items.has(`arxiv:${p.id}`)) {
    const pdfFile = p.pdf_status === 'downloaded' ? p.pdf_file : undefined;
    if (pdfFile && /^pdf\/\d{4}\.\d{4,5}(v\d+)?\.pdf$/.test(pdfFile)) {
      await mkdir(path.join(root, 'pdf'), {recursive: true});
      // Optional local bootstrap; server installs may import these PDFs separately.
      const target = path.join(root, pdfFile);
      if (!await stat(target).catch(() => null)) await copyFile(new URL('../research/leopnt/' + pdfFile, import.meta.url), target).catch(() => {});
    }
    items.set(`arxiv:${p.id}`, {id: `arxiv:${p.id}`, arxivId: p.id, kind: 'paper', title: p.title,
      summary: p.abstract, source: 'arXiv', url: p.abs_url, published: p.published, updated: p.updated,
      version: p.version, authors: p.authors, pdfUrl: p.pdf_url, firstSeen: p.downloaded_at || new Date().toISOString(),
      lastSeen: new Date().toISOString(), ...(pdfFile ? {pdfFile, sha256: p.sha256} : {})});
  }
  const statuses: SourceStatus[] = process.argv.includes('--catalog-only') ? state.sources.filter(s => !s.name.startsWith('LeoSOP')) : [];
  // User-selected bibliography is authoritative, including titles that keyword
  // feeds cannot recognize. Keep the bundled snapshot for offline operation.
  let catalogText = await readFile(new URL('../research/leopnt/leo-pnt-catalog.tsv', import.meta.url), 'utf8');
  try {
    const liveText = process.argv.includes('--offline-catalog') ? catalogText : (await download(leoCatalogUrl, 12 * 1024 * 1024)).toString('utf8');
    parseLeoCatalog(liveText); catalogText = liveText;
    statuses.push({name: 'LeoSOP 文献目录', status: 'ok', count: parseLeoCatalog(liveText).length});
  } catch (e) {statuses.push({name: 'LeoSOP 文献目录（随附快照）', status: 'failed', count: parseLeoCatalog(catalogText).length, error: String(e)});}
  const imported = mergeLeoCatalog([...items.values()], parseLeoCatalog(catalogText));
  items.clear(); for (const item of imported.items) items.set(item.id, item);
  console.info(JSON.stringify({leoCatalog: true, added: imported.added, matched: imported.matched}));
  await saveResearch({...state, items: [...items.values()]});
  for (const source of process.argv.includes('--catalog-only') ? [] : config.sources) {
    let count = 0, offset = 0;
    try {
      while (true) {
        const url = source.kind === 'arxiv' ? 'https://export.arxiv.org/api/query?' + new URLSearchParams({
          search_query: source.query, start: String(offset), max_results: '200', sortBy: 'lastUpdatedDate', sortOrder: 'descending',
        }) : source.url;
        const raw = (await download(url, 12 * 1024 * 1024)).toString('utf8');
        const parsed = parseFeed(raw, source.name);
        await atomicWrite(path.join(root, 'raw', `${source.id}-${offset}.xml`), raw);
        for (const item of parsed.items) {
          if (String(reviews[item.arxivId ?? ''] ?? '').startsWith('排除')) continue;
          const match = item.kind === 'paper' ? [...items.values()].find(p => p.catalog && (p.arxivId === item.arxivId && !!item.arxivId || p.title.toLowerCase() === item.title.toLowerCase())) : undefined;
          const key = match?.id ?? item.id;
          items.set(key, mergeItem(items.get(key), {...item, id: key})); count++;
        }
        if (source.kind !== 'arxiv') break;
        // API total includes entries filtered for relevance. Advance by the requested page size.
        offset += 200; if (offset >= parsed.total) break;
      }
      statuses.push({name: source.name, status: 'ok', count});
    } catch (e) {statuses.push({name: source.name, status: 'failed', count, error: String(e)});}
    console.info(JSON.stringify(statuses.at(-1)));
    await saveResearch({...state, items: [...items.values()], sources: statuses});
  }
  if (!process.argv.includes('--metadata-only')) for (const item of items.values()) {
    if (!item.pdfUrl || !item.version) continue;
    const filename = `pdf/${item.version}.pdf`; const file = path.join(root, filename);
    try {
      if (item.sha256 && (await stat(file).catch(() => null))) {
        const data = await readFile(file);
        if (createHash('sha256').update(data).digest('hex') === item.sha256) {item.pdfFile = filename; item.pdfStatus = 'downloaded'; continue;}
      }
      const data = await download(item.pdfUrl, 64 * 1024 * 1024);
      if (!data.subarray(0, 5).equals(Buffer.from('%PDF-')) || !data.subarray(-4096).includes(Buffer.from('%%EOF'))) throw new Error('Invalid or truncated PDF');
      await mkdir(path.dirname(file), {recursive: true});
      const temp = `${file}.part`; const {writeFile, rename} = await import('node:fs/promises');
      await writeFile(temp, data); await rename(temp, file);
      item.pdfFile = filename; item.sha256 = createHash('sha256').update(data).digest('hex'); item.pdfStatus = 'downloaded'; delete item.pdfError;
    } catch (e) {item.pdfStatus = 'failed'; item.pdfError = String(e);}
    await saveResearch({...state, items: [...items.values()], sources: statuses});
  }
  const updatedAt = new Date().toISOString();
  const final = {...state, updatedAt, items: [...items.values()].sort((a, b) => b.published.localeCompare(a.published)), sources: statuses};
  await saveResearch(final);
  const previous = new Map(state.items.map(p => [p.id, p.version]));
  const changed = final.items.filter(p => !previous.has(p.id) || previous.get(p.id) !== p.version);
  const day = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
  const lines = ['# LEOPNT 每日自动采集清单', '', `北京时间日期：${day}；完成：${updatedAt}`, '',
    `总条目 ${final.items.length}；本次新增或修订 ${changed.length}；PDF ${final.items.filter(p => p.pdfStatus === 'downloaded').length}；源失败 ${statuses.filter(s => s.status === 'failed').length}。`, '',
    '范围为配置源的关键词检索，非全球穷尽。此清单自动整理元数据，不对技术突破或精度作独立验证；新闻聚合链接保留发布者和来源。', '',
    ...changed.map(p => `- ${p.kind === 'paper' ? '论文' : '报道'} [${p.title.replace(/[\[\]]/g, '')}](${p.url}) · ${p.source} · ${p.published.slice(0, 10)}`), '',
    '## 源状态', ...statuses.map(s => `- ${s.name}: ${s.status}, ${s.count}${s.error ? ' · ' + s.error : ''}`)];
  await atomicWrite(path.join(root, 'reports', `${day}.md`), lines.join('\n') + '\n');
  console.info(JSON.stringify({updatedAt, items: final.items.length, changed: changed.length, sources: statuses}));
  if (!process.argv.includes('--metadata-only')) {
    await runStatus({status: 'running', stage: 'translation', collectedAt: updatedAt, items: final.items.length});
    const translated = await translateIntroductions(final.items);
    console.info(JSON.stringify({researchTranslationComplete: true, ...translated}));
    if (translated.failures) process.exitCode = 1;
  }
  const sourceFailures = statuses.filter(s => s.status === 'failed').length;
  const pdfFailures = process.argv.includes('--metadata-only') ? 0 : final.items.filter(p => p.pdfStatus === 'failed').length;
  const status = collectionOutcome(sourceFailures, pdfFailures, process.exitCode ? 1 : 0);
  await runStatus({status, stage: 'finished', finishedAt: new Date().toISOString(), items: final.items.length, sourceFailures, pdfFailures, translationFailed: Boolean(process.exitCode)});
  if (status === 'partial') process.exitCode = 1;
} catch (error) {
  await runStatus({status: 'failed', finishedAt: new Date().toISOString(), error: String(error)});
  throw error;
} finally {await dispatcher?.close(); await lock.close(); await unlink(lockPath);}
