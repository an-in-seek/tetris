// 고정 60Hz tick 게임 루프 (PRD §12). 화면 주사율과 상관없이 1/60초마다 tick 하나를 진행한다.

import { TICKS_PER_SECOND } from '../engine/rules.js';

export const TICK_MS = 1000 / TICKS_PER_SECOND;
export const MAX_CATCH_UP_TICKS = 5;

export class GameLoop {
  constructor({
    onTick,
    onFrame = () => {},
    now = () => performance.now(),
    requestFrame = (cb) => requestAnimationFrame(cb),
    cancelFrame = (id) => cancelAnimationFrame(id),
  }) {
    this.onTick = onTick;
    this.onFrame = onFrame;
    this.now = now;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
    this.running = false;
    this.frameId = null;
    this.accumulator = 0;
    this.last = 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.accumulator = 0;
    this.last = this.now();
    this.frameId = this.requestFrame(() => this.frame());
  }

  stop() {
    this.running = false;
    if (this.frameId !== null) this.cancelFrame(this.frameId);
    this.frameId = null;
  }

  frame() {
    if (!this.running) return;
    const current = this.now();
    this.accumulator += current - this.last;
    this.last = current;
    let ticks = 0;
    while (this.accumulator >= TICK_MS && ticks < MAX_CATCH_UP_TICKS && this.running) {
      this.accumulator -= TICK_MS;
      ticks++;
      this.onTick();
    }
    // 한 프레임에 따라잡는 tick은 최대 5개, 초과분은 버린다.
    if (this.accumulator >= TICK_MS) this.accumulator = 0;
    this.onFrame();
    if (this.running) this.frameId = this.requestFrame(() => this.frame());
  }
}
