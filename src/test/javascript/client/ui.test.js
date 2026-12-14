import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatScore, formatTicks, resolveLowEffects, resolveReducedMotion } from '../../../main/resources/static/js/client/ui.js';

test('점수는 세 자리마다 쉼표를 넣는다', () => {
  assert.equal(formatScore(0), '0');
  assert.equal(formatScore(1234567), '1,234,567');
});

test('tick을 m:ss.cc로 표기한다 (60 tick = 1초)', () => {
  assert.equal(formatTicks(0), '0:00.00');
  assert.equal(formatTicks(85), '0:01.41');
  assert.equal(formatTicks(60 * 75 + 30), '1:15.50');
});

test('동작 줄이기 설정은 켜기·끄기가 시스템 설정보다 우선한다', () => {
  assert.equal(resolveReducedMotion('on'), true);
  assert.equal(resolveReducedMotion('off'), false);
  assert.equal(resolveReducedMotion('system'), false); // Node에는 matchMedia가 없다
});

test('그래픽 효과 설정은 낮음·높음이 자동보다 우선한다', () => {
  assert.equal(resolveLowEffects('low'), true);
  assert.equal(resolveLowEffects('high'), false);
  assert.equal(resolveLowEffects('auto'), false); // Node에는 matchMedia가 없다
});
