import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {researchSchedule, retryDelay, collectionOutcome} from '../server/research/schedule.ts';

test('每日09:00明确使用上海时区，停机补跑、无随机延迟且失败补采受限', async () => {
  const timer = await readFile(new URL('../deploy/leopnt-research.timer', import.meta.url), 'utf8');
  const service = await readFile(new URL('../deploy/leopnt-research.service', import.meta.url), 'utf8');
  assert.ok(timer.includes('OnCalendar=' + researchSchedule.calendar));
  assert.ok(timer.includes('Persistent=true')); assert.ok(timer.includes('RandomizedDelaySec=0'));
  assert.ok(timer.includes('AccuracySec=1s'));
  assert.ok(service.includes('ExecStart=/usr/bin/npm run research:sync'));
  assert.ok(service.includes('Restart=on-failure')); assert.ok(service.includes('RestartSec=15min'));
  assert.ok(service.includes('StartLimitBurst=3')); assert.ok(service.includes('/opt/leopnt/shared/cache/research'));
});
test('限流重试遵守Retry-After并限制等待，部分失败不能报告完整成功', () => {
  const now = Date.parse('2026-01-01T00:00:00Z');
  assert.equal(retryDelay(0), 5000); assert.equal(retryDelay(1), 10000);
  assert.equal(retryDelay(0, '60'), 60000);
  assert.equal(retryDelay(0, 'Thu, 01 Jan 2026 00:02:00 GMT', now), 120000);
  assert.equal(retryDelay(0, '999999'), 300000);
  assert.equal(retryDelay(0, 'invalid', now), 5000);
  assert.equal(collectionOutcome(0, 0, 0), 'complete');
  assert.equal(collectionOutcome(1, 0, 0), 'partial');
  assert.equal(collectionOutcome(0, 1, 0), 'partial');
  assert.equal(collectionOutcome(0, 0, 1), 'partial');
});
test('全球采集源配置保留论文分页检索与多语种报道且标识唯一', async () => {
  const config = JSON.parse(await readFile(new URL('../research/leopnt/sources.json', import.meta.url), 'utf8'));
  assert.equal(new Set(config.sources.map((s: any) => s.id)).size, config.sources.length);
  assert.ok(config.sources.filter((s: any) => s.kind === 'arxiv').length >= 7);
  assert.ok(config.sources.filter((s: any) => s.kind === 'rss').length >= 11);
  for (const source of config.sources) if (source.kind === 'rss') assert.equal(new URL(source.url).protocol, 'https:');
});
