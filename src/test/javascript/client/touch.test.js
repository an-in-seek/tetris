import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Control, InputController } from '../../../main/resources/static/js/client/input/input-controller.js';
import { createTouchController } from '../../../main/resources/static/js/client/input/touch.js';
import { Action } from '../../../main/resources/static/js/engine/rules.js';

function fakeTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
      return event;
    },
  };
}

function fakeButton(control) {
  const classes = new Set();
  const attrs = new Map([['data-control', control]]);
  const captured = [];
  const btn = {
    dataset: { control },
    captured,
    classes,
    attrs,
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      },
    },
    setAttribute(k, v) {
      attrs.set(k, v);
    },
    removeAttribute(k) {
      attrs.delete(k);
    },
    getAttribute(k) {
      return attrs.get(k) ?? null;
    },
    setPointerCapture(id) {
      captured.push(id);
    },
    closest(selector) {
      return selector === '[data-control]' ? btn : null;
    },
  };
  return btn;
}

function pointerEvent({ pointerId = 1, pointerType = 'touch', button = 0, target = null } = {}) {
  return {
    pointerId,
    pointerType,
    button,
    target,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

describe('터치·포인터 입력 계층 (§4.3)', () => {
  it('pointerdown과 pointerup으로 조작과 눌림 상태를 전달한다', () => {
    const container = fakeTarget();
    const win = fakeTarget();
    const leftBtn = fakeButton(Control.LEFT);
    const seen = [];
    const touch = createTouchController({
      container,
      windowTarget: win,
      onControl: (control, pressed) => seen.push([control, pressed]),
    });

    const down = container.dispatch('pointerdown', pointerEvent({ pointerId: 1, target: leftBtn }));
    assert.equal(down.defaultPrevented, true);
    assert.deepEqual(leftBtn.captured, [1]);
    assert.equal(leftBtn.classes.has('is-pressed'), true);
    assert.equal(touch.activeCount(), 1);

    container.dispatch('pointerup', pointerEvent({ pointerId: 1, target: leftBtn }));
    assert.equal(leftBtn.classes.has('is-pressed'), false);
    assert.equal(touch.activeCount(), 0);
    assert.deepEqual(seen, [
      [Control.LEFT, true],
      [Control.LEFT, false],
    ]);
    touch.destroy();
  });

  it('멀티터치: 이동 버튼을 누른 채로 회전해도 이동 DAS/ARR이 유지된다', () => {
    const container = fakeTarget();
    const win = fakeTarget();
    const leftBtn = fakeButton(Control.LEFT);
    const cwBtn = fakeButton(Control.ROTATE_CW);
    const input = new InputController();
    input.resume();

    const touch = createTouchController({
      container,
      windowTarget: win,
      onControl: (control, pressed) => (pressed ? input.press(control) : input.release(control)),
    });

    // tick 0: 왼쪽 이동 누름
    container.dispatch('pointerdown', pointerEvent({ pointerId: 1, target: leftBtn }));
    assert.deepEqual(input.collect(0), [Action.MOVE_LEFT]);

    // tick 1~4: 유지
    for (let t = 1; t < 5; t++) assert.deepEqual(input.collect(t), []);

    // tick 5: 왼쪽 이동을 누른 채 두 번째 손가락으로 시계 방향 회전
    container.dispatch('pointerdown', pointerEvent({ pointerId: 2, target: cwBtn }));
    assert.equal(touch.activeCount(), 2);
    assert.deepEqual(input.collect(5), [Action.ROTATE_CW]);

    // tick 6: 회전 손가락만 뗌 (왼쪽 이동은 계속 유지)
    container.dispatch('pointerup', pointerEvent({ pointerId: 2, target: cwBtn }));
    assert.equal(leftBtn.classes.has('is-pressed'), true);
    assert.equal(cwBtn.classes.has('is-pressed'), false);
    for (let t = 6; t < 10; t++) assert.deepEqual(input.collect(t), []);

    // tick 10, 12: DAS(10), ARR(2) 자동 이동이 끊기지 않고 동작한다
    assert.deepEqual(input.collect(10), [Action.MOVE_LEFT]);
    assert.deepEqual(input.collect(11), []);
    assert.deepEqual(input.collect(12), [Action.MOVE_LEFT]);

    // tick 13: 왼쪽 이동 손가락을 떼면 자동 이동 중단
    container.dispatch('pointerup', pointerEvent({ pointerId: 1, target: leftBtn }));
    assert.deepEqual(input.collect(13), []);
    assert.deepEqual(input.collect(14), []);
    touch.destroy();
  });

  it('같은 버튼을 두 손가락이 동시에 누르면 모두 떨어질 때만 release한다', () => {
    const container = fakeTarget();
    const softBtn = fakeButton(Control.SOFT_DROP);
    const seen = [];
    const touch = createTouchController({
      container,
      windowTarget: null,
      onControl: (control, pressed) => seen.push([control, pressed]),
    });

    container.dispatch('pointerdown', pointerEvent({ pointerId: 1, target: softBtn }));
    container.dispatch('pointerdown', pointerEvent({ pointerId: 2, target: softBtn }));
    container.dispatch('pointerup', pointerEvent({ pointerId: 1, target: softBtn }));
    assert.equal(softBtn.classes.has('is-pressed'), true);
    assert.deepEqual(seen, [[Control.SOFT_DROP, true]]);

    container.dispatch('pointerup', pointerEvent({ pointerId: 2, target: softBtn }));
    assert.equal(softBtn.classes.has('is-pressed'), false);
    assert.deepEqual(seen, [
      [Control.SOFT_DROP, true],
      [Control.SOFT_DROP, false],
    ]);
    touch.destroy();
  });

  it('pointercancel, lostpointercapture, window pointerup, releaseAll로 눌림이 풀린다', () => {
    const container = fakeTarget();
    const win = fakeTarget();
    const leftBtn = fakeButton(Control.LEFT);
    const rightBtn = fakeButton(Control.RIGHT);
    const seen = [];
    const touch = createTouchController({
      container,
      windowTarget: win,
      onControl: (control, pressed) => seen.push([control, pressed]),
    });

    container.dispatch('pointerdown', pointerEvent({ pointerId: 1, target: leftBtn }));
    container.dispatch('pointercancel', pointerEvent({ pointerId: 1 }));

    container.dispatch('pointerdown', pointerEvent({ pointerId: 2, target: rightBtn }));
    container.dispatch('lostpointercapture', pointerEvent({ pointerId: 2 }));

    container.dispatch('pointerdown', pointerEvent({ pointerId: 3, target: leftBtn }));
    win.dispatch('pointerup', pointerEvent({ pointerId: 3 }));

    container.dispatch('pointerdown', pointerEvent({ pointerId: 4, target: rightBtn }));
    touch.releaseAll({ notify: false });
    assert.equal(rightBtn.classes.has('is-pressed'), false);
    assert.equal(touch.activeCount(), 0);

    assert.deepEqual(seen, [
      [Control.LEFT, true],
      [Control.LEFT, false],
      [Control.RIGHT, true],
      [Control.RIGHT, false],
      [Control.LEFT, true],
      [Control.LEFT, false],
      [Control.RIGHT, true],
    ]);
    touch.destroy();
  });

  it('비활성 상태에서는 조작을 보내지 않고 기본 동작만 막는다', () => {
    const container = fakeTarget();
    const hardBtn = fakeButton(Control.HARD_DROP);
    const seen = [];
    const touch = createTouchController({
      container,
      windowTarget: null,
      isActive: () => false,
      onControl: (control, pressed) => seen.push([control, pressed]),
    });

    const e = container.dispatch('pointerdown', pointerEvent({ pointerId: 1, target: hardBtn }));
    assert.equal(e.defaultPrevented, true);
    assert.deepEqual(seen, []);
    assert.equal(hardBtn.classes.has('is-pressed'), false);
    touch.destroy();
  });

  it('마우스 비주버튼은 무시하고 contextmenu·selectstart 기본 동작을 막는다', () => {
    const container = fakeTarget();
    const holdBtn = fakeButton(Control.HOLD);
    const seen = [];
    const touch = createTouchController({
      container,
      windowTarget: null,
      onControl: (control, pressed) => seen.push([control, pressed]),
    });

    const rightClick = container.dispatch('pointerdown', pointerEvent({ pointerId: 1, pointerType: 'mouse', button: 2, target: holdBtn }));
    assert.equal(rightClick.defaultPrevented, false);
    assert.deepEqual(seen, []);

    const menu = container.dispatch('contextmenu', pointerEvent());
    const sel = container.dispatch('selectstart', pointerEvent());
    assert.equal(menu.defaultPrevented, true);
    assert.equal(sel.defaultPrevented, true);
    touch.destroy();
  });
});
