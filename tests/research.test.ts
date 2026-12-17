import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFeed, relevant, mergeItem} from '../server/research/feeds';
import {queryResearch} from '../server/research/query';

const atom = `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">
<opensearch:totalResults>201</opensearch:totalResults><entry><id>https://arxiv.org/abs/2601.12345v2</id>
<title>Starlink positioning with Doppler</title><summary>LEO navigation with real signals.</summary>
<published>2026-01-01T00:00:00Z</published><updated>2026-02-01T00:00:00Z</updated><author><name>A Researcher</name></author></entry></feed>`;

test('研究采集解析Atom命名空间、分页总数、作者和固定arXiv PDF地址', () => {
  const {items, total} = parseFeed(atom, 'source');
  assert.equal(total, 201); assert.equal(items.length, 1);
  assert.equal(items[0].id, 'arxiv:2601.12345'); assert.equal(items[0].version, '2601.12345v2');
  assert.equal(items[0].pdfUrl, 'https://arxiv.org/pdf/2601.12345v2');
  assert.deepEqual(items[0].authors, ['A Researcher']);
});
test('研究采集解析中文RSS并排除无关标题和危险链接', () => {
  const xml = `<rss><channel><item><title>低轨卫星导航增强测试</title><link>https://example.org/article</link><source>机构</source></item>
  <item><title>Starlink pricing</title><link>https://example.org/unrelated</link></item>
  <item><title>LEO-PNT navigation</title><link>javascript:alert(1)</link></item></channel></rss>`;
  assert.equal(parseFeed(xml, 'RSS').items.length, 1);
  assert.equal(parseFeed(xml, 'RSS').items[0].source, '机构');
  assert.equal(relevant('Starlink network pricing for broadband'), false);
  assert.equal(relevant('Pulsar navigation with the Crab X-ray pulsar in low Earth orbit'), false);
  assert.equal(relevant('Xona Pulsar LEO-PNT navigation signal'), true);
});
test('研究版本去重保留首次发现时间，新版必须重新下载PDF', () => {
  const item = parseFeed(atom, 'source', '2026-01-01').items[0];
  const old = {...item, firstSeen: '2025-12-31', pdfFile: 'pdf/old.pdf', sha256: 'old'};
  const same = mergeItem(old, {...item, lastSeen: '2026-02-01'});
  assert.equal(same.pdfFile, old.pdfFile); assert.equal(same.firstSeen, old.firstSeen);
  const updated = mergeItem(old, {...item, version: '2601.12345v3'});
  assert.equal(updated.pdfFile, undefined); assert.equal(updated.sha256, undefined);
  assert.equal(updated.pdfStatus, 'pending');
});
test('研究采集拒绝错误API响应和损坏XML，避免把失败当成无更新', () => {
  assert.throws(() => parseFeed('<feed><entry></feed>', 'broken'));
  assert.throws(() => parseFeed('<feed><entry><id>http://arxiv.org/api/errors#bad</id><summary>bad query</summary></entry></feed>', 'API'));
  assert.throws(() => parseFeed('<html><body>Access denied</body></html>', 'denied'));
});
test('研究采集识别本地语言标题并清理RSS编码HTML摘要', () => {
  assert.equal(relevant('低軌道衛星による測位の実験'), true);
  assert.equal(relevant('Satellite en orbite basse pour le positionnement'), true);
  assert.equal(relevant('Erdnahe Satelliten für Navigation'), true);
  const xml = '<rss><channel><item><title>LEO-PNT</title><link>https://example.org/a</link><description>&lt;a href="https://example.org/a"&gt;Navigation &amp; timing&lt;/a&gt;</description></item></channel></rss>';
  assert.equal(parseFeed(xml, 'RSS').items[0].summary, 'Navigation & timing');
  assert.throws(() => parseFeed('<!DOCTYPE rss [<!ENTITY x "value">]><rss><channel/></rss>', 'DTD'));
});
test('研究频道组合搜索、类型、排序、分页且不修改存储顺序', () => {
  const paper = parseFeed(atom, 'source').items[0];
  const items = [paper, {...paper, id: 'second', title: 'Other LEO paper', published: '2026-03-01', updated: '2026-01-01', source: 'Institute', pdfStatus: 'downloaded'},
    {...paper, id: 'news', kind: 'news' as const, title: 'LEO news', authors: undefined, source: 'Institute', published: '2026-04-01', updated: '2026-04-01'}];
  const result = queryResearch(items, new URLSearchParams('q=Institute&kind=paper&limit=1&sort=published'));
  assert.equal(result.total, 1); assert.equal(result.items[0].id, 'second');
  assert.deepEqual(result.stats, {all: 3, papers: 2, news: 1, pdfs: 1});
  assert.equal(queryResearch(items, new URLSearchParams('q=Researcher&kind=paper')).total, 2);
  assert.equal(queryResearch(items, new URLSearchParams('sort=updated&offset=1&limit=1')).items[0].id, paper.id);
  assert.equal(queryResearch(items, new URLSearchParams('limit=Infinity&offset=-1')).limit, 50);
  assert.equal(queryResearch(items, new URLSearchParams('limit=10000')).limit, 200);
  assert.equal(items[0].id, paper.id);
});
