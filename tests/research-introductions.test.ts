import {test} from 'node:test';
import assert from 'node:assert/strict';
import {researchLanguages, introductionSource} from '../src/lib/research-introduction';
import {parseTranslations, sourceHash, localizeItems, type IntroductionCache} from '../server/research/introductions';
import {queryResearch} from '../server/research/query';
import type {ResearchItem} from '../server/research/feeds';

const item: ResearchItem = {id: 'arxiv:2601.12345', arxivId: '2601.12345', version: '2601.12345v1', kind: 'paper',
  title: 'Starlink navigation', summary: 'This experiment reports 2.33 m accuracy under corrected orbit and clock conditions. It does not demonstrate centimetre accuracy.',
  source: 'arXiv', url: 'https://arxiv.org/abs/2601.12345', published: '2026-01-01', updated: '2026-01-01', firstSeen: '2026-01-01', lastSeen: '2026-01-01'};
test('文献简介覆盖站点22种语言并保留源中的数字和限制', () => {
  assert.equal(Object.keys(researchLanguages).length, 22);
  const source = introductionSource(item);
  assert.ok(source.summary.includes('2.33 m')); assert.ok(source.summary.includes('does not demonstrate'));
  assert.equal(source.basis, 'abstract');
  assert.equal(introductionSource({...item, kind: 'news', summary: 'Starlink navigation &nbsp; arXiv'}).basis, 'headline');
});
test('翻译响应逐条匹配，不以原文冒充缺失译文', () => {
  assert.deepEqual(parseTranslations([['星链导航', 'en'], ['定位简介', 'en']], 2), ['星链导航', '定位简介']);
  assert.deepEqual(parseTranslations(['A', 'B'], 2), ['A', 'B']);
  assert.throws(() => parseTranslations([['one']], 2)); assert.throws(() => parseTranslations([null], 1));
});
test('缓存命中对应语种，版本变更失效，中文可搜索且原文保持不变', () => {
  const cache: IntroductionCache = {updatedAt: '2026-01-02', items: {[item.id]: {translations: {zh: {
    locale: 'zh', title: '星链机会导航', summary: '在校正条件下达到米级定位。', basis: 'abstract',
    sourceHash: sourceHash(item), provider: 'google-web', translatedAt: '2026-01-02',
  }}}}};
  const translated = localizeItems([item], cache, 'zh'); assert.equal(translated.translation.ready, 1);
  assert.equal(translated.items[0].title, item.title);
  assert.equal(queryResearch(translated.items, new URLSearchParams('q=星链')).total, 1);
  assert.equal(localizeItems([{...item, version: '2601.12345v2'}], cache, 'zh').translation.pending, 1);
  assert.equal(localizeItems([item], cache, 'ja').translation.ready, 0);
});
