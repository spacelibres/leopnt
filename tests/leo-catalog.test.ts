import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseLeoCatalog, mergeLeoCatalog} from '../server/research/leo-catalog.ts';
import {introductionSource} from '../src/lib/research-introduction.ts';
const snapshot = await readFile(new URL('../research/leopnt/leo-pnt-catalog.tsv', import.meta.url), 'utf8');
test('完整解析903条文献，保留日期精度与链接，不伪造摘要和PDF', () => {
  const items = parseLeoCatalog(snapshot);
  assert.equal(items.length, 903);
  assert.ok(items.every(p => p.kind === 'paper' && p.catalog?.links.length && !p.summary));
  assert.ok(items.some(p => /^\d{4}$/.test(p.published)));
  assert.ok(items.some(p => /^\d{4}-\d{2}$/.test(p.published)));
  assert.ok(items.filter(p => !p.arxivId).every(p => !p.pdfUrl));
  assert.equal(introductionSource(items[0]).basis, 'headline');
});
test('导入幂等、按别名标题去重且保留既有摘要版本及PDF', () => {
  const input = parseLeoCatalog(snapshot);
  const first = input.find(p => p.arxivId)!;
  const previous = {...first, catalog: undefined, summary: 'Original abstract.', version: first.arxivId + 'v3', pdfFile: 'pdf/existing.pdf', sha256: 'checksum'};
  const merged = mergeLeoCatalog([previous], input);
  const preserved = merged.items.find(p => p.id === previous.id)!;
  assert.equal(preserved.summary, previous.summary); assert.equal(preserved.version, previous.version);
  assert.equal(preserved.pdfFile, previous.pdfFile); assert.equal(preserved.sha256, previous.sha256);
  assert.ok(preserved.catalog);
  const repeated = mergeLeoCatalog(merged.items, input);
  assert.equal(repeated.added, 0); assert.equal(repeated.items.length, merged.items.length);
  const aliased = {...input[1], id: 'existing-id', url: 'https://example.org/paper', catalog: undefined};
  assert.equal(mergeLeoCatalog([aliased], [input[1]]).added, 0);
});
test('损坏目录和危险链接必须报错', () => {
  assert.throws(() => parseLeoCatalog('invalid'));
  assert.throws(() => parseLeoCatalog(snapshot.split('\n')[0]));
  assert.throws(() => parseLeoCatalog(snapshot.replace('https://arxiv.org/abs/2612.28345', 'javascript:alert(1)')));
});
