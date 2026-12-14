import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Control, InputController, KEY_BINDINGS, TIMING_PRESETS } from '../../../main/resources/static/js/client/input/input-controller.js';
import { Action } from '../../../main/resources/static/js/engine/rules.js';

/** script: { tick: [['press'|'release', control], ...] } → tick별 동작 */
function run(controller, script, lastTick) {
  const out = {};
  for (let tick = 0; tick <= lastTick; tick++) {
    for (const [kind, control] of script[tick] ?? []) controller[kind](control);
    const actions = controller.collect(tick);
    if (actions.length > 0) out[tick] = actions;
  }
  return out;
}

function ticksOf(out, action) {
  return Object.entries(out)
    .filter(([, actions]) => actions.includes(action))
    .map(([tick]) => Number(tick));
}

function started(timing = TIMING_PRESETS.normal) {
  const controller = new InputController(timing);
  controller.resume();
  return controller;
}

describe('DAS/ARR (§4.3)', () => {
  it('예시 1: tick 0에 누르면 tick 0, 10, 12, 14…에 이동한다', () => {
    const out = run(started(), { 0: [['press', Control.LEFT]] }, 20);
    assert.deepEqual(ticksOf(out, Action.MOVE_LEFT), [0, 10, 12, 14, 16, 18, 20]);
  });

  it('예시 2: 나중에 누른 키를 놓으면 반대 방향으로 즉시 1칸 이동하고 DAS를 다시 센다', () => {
    const out = run(
      started(),
      { 0: [['press', Control.LEFT]], 5: [['press', Control.RIGHT]], 20: [['release', Control.RIGHT]] },
      34,
    );
    assert.deepEqual(ticksOf(out, Action.MOVE_RIGHT), [5, 15, 17, 19]);
    assert.deepEqual(ticksOf(out, Action.MOVE_LEFT), [0, 20, 30, 32, 34]);
  });

  it('먼저 누른 키를 놓는 것은 현재 방향에 영향을 주지 않는다', () => {
    const out = run(
      started(),
      { 0: [['press', Control.LEFT]], 3: [['press', Control.RIGHT]], 6: [['release', Control.LEFT]] },
      15,
    );
    assert.deepEqual(ticksOf(out, Action.MOVE_LEFT), [0]);
    assert.deepEqual(ticksOf(out, Action.MOVE_RIGHT), [3, 13, 15]);
  });

  it('프리셋별 자동 이동 시점', () => {
    const expectations = {
      slow: [0, 12, 15, 18],
      normal: [0, 10, 12, 14, 16, 18],
      fast: [0, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    };
    for (const [name, timing] of Object.entries(TIMING_PRESETS)) {
      const out = run(started(timing), { 0: [['press', Control.RIGHT]] }, 18);
      assert.deepEqual(ticksOf(out, Action.MOVE_RIGHT), expectations[name], name);
    }
  });

  it('키를 놓으면 자동 이동이 멈춘다', () => {
    const out = run(started(), { 0: [['press', Control.LEFT]], 11: [['release', Control.LEFT]] }, 20);
    assert.deepEqual(ticksOf(out, Action.MOVE_LEFT), [0, 10]);
  });
});

describe('한 tick 안의 처리 순서 (§4.3)', () => {
  it('키 입력 동작을 도착 순서대로 처리한 뒤 자동 이동을 적용한다', () => {
    const controller = started();
    controller.press(Control.LEFT);
    controller.collect(0);
    for (let t = 1; t < 10; t++) controller.collect(t);
    controller.press(Control.ROTATE_CW);
    controller.press(Control.HARD_DROP);
    assert.deepEqual(controller.collect(10), [Action.ROTATE_CW, Action.HARD_DROP, Action.MOVE_LEFT]);
  });

  it('같은 tick의 키 입력은 도착 순서를 지킨다', () => {
    const controller = started();
    controller.press(Control.HOLD);
    controller.press(Control.SOFT_DROP);
    controller.press(Control.RIGHT);
    controller.press(Control.ROTATE_CCW);
    assert.deepEqual(controller.collect(0), [Action.HOLD, Action.SOFT_DROP_START, Action.MOVE_RIGHT, Action.ROTATE_CCW]);
  });
});

describe('소프트 드롭과 일시 정지 (§4.4)', () => {
  it('↓를 누르는 동안 소프트 드롭', () => {
    const out = run(started(), { 2: [['press', Control.SOFT_DROP]], 9: [['release', Control.SOFT_DROP]] }, 12);
    assert.deepEqual(out, { 2: [Action.SOFT_DROP_START], 9: [Action.SOFT_DROP_END] });
  });

  it('정지하면 눌린 키를 놓은 것으로 보고, 재개 첫 tick의 첫 동작으로 SOFT_DROP_END를 넣는다', () => {
    const controller = started();
    controller.press(Control.SOFT_DROP);
    controller.press(Control.LEFT);
    assert.deepEqual(controller.collect(0), [Action.SOFT_DROP_START, Action.MOVE_LEFT]);
    controller.suspend();
    controller.resume();
    controller.press(Control.SOFT_DROP); // 재개 첫 tick에 ↓를 새로 누른다
    assert.deepEqual(controller.collect(1), [Action.SOFT_DROP_END, Action.SOFT_DROP_START]);
    assert.equal(controller.softDropHeld, true);
    // 정지 전에 누른 ←는 놓은 것으로 처리돼 자동 이동이 없다
    for (let t = 2; t <= 20; t++) assert.deepEqual(controller.collect(t), []);
  });

  it('정지·카운트다운 중의 입력은 버리고, 그동안 누르고 있던 키는 재개 후 눌린 것으로 보지 않는다', () => {
    const controller = started();
    controller.collect(0);
    controller.suspend();
    controller.press(Control.LEFT); // 정지 중
    controller.press(Control.HARD_DROP);
    controller.press(Control.SOFT_DROP);
    controller.resume();
    assert.deepEqual(controller.collect(1), []);
    for (let t = 2; t <= 20; t++) assert.deepEqual(controller.collect(t), []);
    // 카운트다운 동안 누르고 있던 키를 재개 후 놓아도 아무 동작도 없다
    controller.release(Control.LEFT);
    controller.release(Control.SOFT_DROP);
    assert.deepEqual(controller.collect(21), []);
    // 새로 누르면 동작한다
    controller.press(Control.LEFT);
    assert.deepEqual(controller.collect(22), [Action.MOVE_LEFT]);
  });

  it('정지 전에 도착했지만 처리되지 않은 입력도 버린다', () => {
    const controller = started();
    controller.press(Control.HARD_DROP);
    controller.suspend();
    controller.resume();
    assert.deepEqual(controller.collect(0), []);
  });
});

describe('키 매핑', () => {
  it('event.code 기준으로 매핑한다', () => {
    assert.equal(KEY_BINDINGS.ArrowLeft, Control.LEFT);
    assert.equal(KEY_BINDINGS.ArrowUp, Control.ROTATE_CW);
    assert.equal(KEY_BINDINGS.KeyX, Control.ROTATE_CW);
    assert.equal(KEY_BINDINGS.KeyZ, Control.ROTATE_CCW);
    assert.equal(KEY_BINDINGS.Space, Control.HARD_DROP);
    assert.equal(KEY_BINDINGS.KeyC, Control.HOLD);
    assert.equal(KEY_BINDINGS.KeyP, Control.PAUSE);
    assert.equal(KEY_BINDINGS.Escape, Control.PAUSE);
    assert.equal(KEY_BINDINGS.ArrowDown, Control.SOFT_DROP);
  });

  it('같은 방향키를 연달아 누름 처리해도(키 반복) 한 번만 이동한다', () => {
    const controller = started();
    controller.press(Control.LEFT);
    controller.press(Control.LEFT);
    assert.deepEqual(controller.collect(0), [Action.MOVE_LEFT]);
  });
});

it('reset은 눌린 키와 정지로 생긴 소프트 드롭 종료를 모두 지운다', () => {
  const input = new InputController(TIMING_PRESETS.normal);
  input.resume();
  input.press(Control.SOFT_DROP);
  input.collect(0);
  input.reset();
  input.resume();
  assert.deepEqual(input.collect(1), []);
});
