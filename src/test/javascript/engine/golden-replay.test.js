// 골든 리플레이 (PRD §13.1): 시드와 조작 이력으로 재생한 결과가 고정된 기대 결과와 같은지 확인한다.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { decodeEvents, replay, summarize } from '../../../main/resources/static/js/engine/replay.js';
import { Action, RULES_VERSION } from '../../../main/resources/static/js/engine/rules.js';

const fixtureDir = new URL('../../fixtures/replays/', import.meta.url);
const fixtures = readdirSync(fixtureDir)
  .filter((name) => name.endsWith('.json'))
  .map((name) => JSON.parse(readFileSync(new URL(name, fixtureDir), 'utf8')));

function lastEvent(inputLog) {
  const byTick = decodeEvents(inputLog.events);
  const lastTick = Math.max(...byTick.keys());
  const actions = byTick.get(lastTick);
  return { tick: lastTick, action: actions[actions.length - 1] };
}

describe('골든 리플레이', () => {
  it('종료 경우별 골든 리플레이가 모두 있다', () => {
    const names = fixtures.map((f) => f.name).sort();
    assert.deepEqual(names, ['hard-drop-block-out', 'hard-drop-lock-out', 'hold-block-out', 'lock-phase-end', 'long-bot-game']);
  });

  for (const fixture of fixtures) {
    it(`${fixture.name}: ${fixture.description}`, () => {
      assert.equal(fixture.rulesVersion, RULES_VERSION, '규칙 버전이 바뀌면 골든 리플레이를 다시 만든다');
      const game = replay(fixture.seed, fixture.inputLog);
      assert.equal(game.gameOver, true);
      assert.deepEqual(summarize(game), fixture.expected);
      assert.equal(game.endTick, fixture.inputLog.endTick);
    });
  }

  it('홀드로 끝난 게임은 HOLD가 마지막 이벤트이고 endTick - 1에 기록돼 있다', () => {
    const fixture = fixtures.find((f) => f.name === 'hold-block-out');
    assert.deepEqual(lastEvent(fixture.inputLog), { tick: fixture.inputLog.endTick - 1, action: Action.HOLD });
    assert.equal(fixture.expected.gameOverReason, 'blockOut');
  });

  it('하드 드롭으로 끝난 게임은 HARD_DROP이 마지막 이벤트이고 endTick - 1에 기록돼 있다', () => {
    for (const name of ['hard-drop-lock-out', 'hard-drop-block-out']) {
      const fixture = fixtures.find((f) => f.name === name);
      assert.deepEqual(lastEvent(fixture.inputLog), { tick: fixture.inputLog.endTick - 1, action: Action.HARD_DROP }, name);
    }
  });

  it('Lock 판정 중 끝난 게임은 마지막 tick에 이벤트가 없다', () => {
    const fixture = fixtures.find((f) => f.name === 'lock-phase-end');
    assert.ok(lastEvent(fixture.inputLog).tick < fixture.inputLog.endTick - 1);
  });

  it('긴 게임은 줄 제거와 레벨 상승을 포함한다', () => {
    const fixture = fixtures.find((f) => f.name === 'long-bot-game');
    assert.ok(fixture.expected.clearedLines >= 40);
    assert.ok(fixture.expected.level >= 5);
    const actions = new Set(fixture.inputLog.events.map(([, action]) => action));
    for (const action of Object.values(Action)) assert.ok(actions.has(action), `동작 ${action} 포함`);
  });

  it('조작 이력이 하나라도 달라지면 결과가 달라진다', () => {
    const fixture = fixtures.find((f) => f.name === 'long-bot-game');
    const events = fixture.inputLog.events.map((e) => [...e]);
    const index = events.findIndex(([, action]) => action === Action.MOVE_LEFT);
    events[index][1] = Action.MOVE_RIGHT;
    const changed = summarize(replay(fixture.seed, { ...fixture.inputLog, events }));
    assert.notDeepEqual(changed, fixture.expected);
  });
});
