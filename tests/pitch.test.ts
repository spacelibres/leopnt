import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pitchSlides} from '../src/lib/pitch-content';

test('融资路演遵守开源与不披露团队要求，区分已有能力和未来验证', () => {
  const text = JSON.stringify(pitchSlides);
  assert.ok(text.includes('核心项目持续开源'));
  assert.ok(text.includes('不以核心代码闭源换取收入'));
  assert.ok(!text.includes('团队'));
  assert.ok(text.includes('厘米级定位仍属于需要验证'));
  assert.ok(!pitchSlides.some(p => p.bars?.length));
  assert.ok(!text.includes('HARD PROBLEM'));
  assert.ok(pitchSlides.some(p => p.id === 'funding'));
  assert.ok(pitchSlides.some(p => p.id === 'business-model'));
  assert.equal(new Set(pitchSlides.map(p => p.id)).size, pitchSlides.length);
  assert.deepEqual([...new Set(pitchSlides.map(p => p.act))], ['context','technology','market','future']);
});
