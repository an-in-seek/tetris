// 입력 계층 (PRD §4.3, §4.4): 키 입력을 tick 단위 논리 동작으로 바꾼다.
// DOM에 의존하지 않으므로 Node 테스트로 tick별 동작을 검증할 수 있다.

import { Action } from '../../engine/rules.js';

export const Control = Object.freeze({
  LEFT: 'left',
  RIGHT: 'right',
  SOFT_DROP: 'softDrop',
  ROTATE_CW: 'rotateCw',
  ROTATE_CCW: 'rotateCcw',
  HARD_DROP: 'hardDrop',
  HOLD: 'hold',
  PAUSE: 'pause',
});

/** event.code → 조작 (§4.3). 한글 입력 상태에서도 물리 키 위치로 판정한다. */
export const KEY_BINDINGS = Object.freeze({
  ArrowLeft: Control.LEFT,
  ArrowRight: Control.RIGHT,
  ArrowDown: Control.SOFT_DROP,
  ArrowUp: Control.ROTATE_CW,
  KeyX: Control.ROTATE_CW,
  KeyZ: Control.ROTATE_CCW,
  Space: Control.HARD_DROP,
  KeyC: Control.HOLD,
  KeyP: Control.PAUSE,
  Escape: Control.PAUSE,
});

export const TIMING_PRESETS = Object.freeze({
  slow: Object.freeze({ das: 12, arr: 3 }),
  normal: Object.freeze({ das: 10, arr: 2 }),
  fast: Object.freeze({ das: 8, arr: 1 }),
});

const SINGLE_ACTIONS = Object.freeze({
  [Control.ROTATE_CW]: Action.ROTATE_CW,
  [Control.ROTATE_CCW]: Action.ROTATE_CCW,
  [Control.HARD_DROP]: Action.HARD_DROP,
  [Control.HOLD]: Action.HOLD,
});

const MOVE_ACTION = Object.freeze({ [Control.LEFT]: Action.MOVE_LEFT, [Control.RIGHT]: Action.MOVE_RIGHT });

export class InputController {
  constructor(timing = TIMING_PRESETS.normal) {
    this.setTiming(timing);
    this.accepting = false;
    this.queue = [];
    this.heldDirections = [];
    this.activeDirection = null;
    this.dasStartTick = 0;
    this.softDropHeld = false;
    this.pendingSoftDropEnd = false;
  }

  setTiming({ das, arr }) {
    this.das = das;
    this.arr = arr;
  }

  press(control) {
    if (this.accepting) this.queue.push({ control, pressed: true });
  }

  release(control) {
    if (this.accepting) this.queue.push({ control, pressed: false });
  }

  /** 일시 정지: 눌린 키를 모두 놓은 것으로 보고, 이후 입력은 resume 전까지 버린다(§4.4). */
  suspend() {
    this.accepting = false;
    this.queue = [];
    this.heldDirections = [];
    this.activeDirection = null;
    if (this.softDropHeld) {
      this.softDropHeld = false;
      this.pendingSoftDropEnd = true;
    }
  }

  resume() {
    this.accepting = true;
  }

  /** 새 판: 정지와 같지만, 이전 판의 소프트 드롭 종료를 넘기지 않는다. */
  reset() {
    this.suspend();
    this.pendingSoftDropEnd = false;
  }

  /** tick 하나의 논리 동작 목록 (§4.3 한 tick 안의 처리 순서). */
  collect(tick) {
    const actions = [];
    // 0. 정지 때문에 생긴 소프트 드롭 종료
    if (this.pendingSoftDropEnd) {
      this.pendingSoftDropEnd = false;
      actions.push(Action.SOFT_DROP_END);
    }
    // 1. 이번 tick에 도착한 키 입력을 도착 순서대로
    const events = this.queue;
    this.queue = [];
    for (const { control, pressed } of events) {
      if (control === Control.LEFT || control === Control.RIGHT) {
        if (pressed) this.pressDirection(control, tick, actions);
        else this.releaseDirection(control, tick, actions);
      } else if (control === Control.SOFT_DROP) {
        if (pressed && !this.softDropHeld) {
          this.softDropHeld = true;
          actions.push(Action.SOFT_DROP_START);
        } else if (!pressed && this.softDropHeld) {
          this.softDropHeld = false;
          actions.push(Action.SOFT_DROP_END);
        }
      } else if (pressed && control in SINGLE_ACTIONS) {
        actions.push(SINGLE_ACTIONS[control]);
      }
    }
    // 2. 자동 이동 (DAS/ARR)
    if (this.activeDirection !== null) {
      const elapsed = tick - this.dasStartTick;
      if (elapsed >= this.das && (elapsed - this.das) % this.arr === 0) {
        actions.push(MOVE_ACTION[this.activeDirection]);
      }
    }
    return actions;
  }

  pressDirection(direction, tick, actions) {
    if (this.heldDirections.includes(direction)) return;
    this.heldDirections.push(direction);
    this.activeDirection = direction;
    this.dasStartTick = tick;
    actions.push(MOVE_ACTION[direction]);
  }

  releaseDirection(direction, tick, actions) {
    const index = this.heldDirections.indexOf(direction);
    if (index === -1) return;
    this.heldDirections.splice(index, 1);
    if (this.activeDirection !== direction) return;
    if (this.heldDirections.length > 0) {
      const other = this.heldDirections[this.heldDirections.length - 1];
      this.activeDirection = other;
      this.dasStartTick = tick;
      actions.push(MOVE_ACTION[other]);
    } else {
      this.activeDirection = null;
    }
  }
}
