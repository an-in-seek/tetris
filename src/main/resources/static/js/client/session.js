// 게임 한 판: 엔진, 입력, 조작 이력 기록을 묶는다 (PRD §2.1 Client Shell).

import { Game } from '../engine/engine.js';
import { encodeInputLog } from '../engine/replay.js';
import { RULES_VERSION } from '../engine/rules.js';

export class Recorder {
  constructor() {
    this.entries = [];
  }

  /** 엔진이 상태를 바꿨다고 돌려준 동작만 기록한다(§5.10). */
  record(tick, appliedActions) {
    for (const action of appliedActions) this.entries.push({ tick, action });
  }

  toInputLog(endTick) {
    return encodeInputLog(this.entries, endTick);
  }
}

export class GameSession {
  constructor({ seed, gameId, input }) {
    this.seed = seed;
    this.gameId = gameId;
    this.input = input;
    this.game = new Game(seed);
    this.recorder = new Recorder();
  }

  get over() {
    return this.game.gameOver;
  }

  /** 1 tick 진행하고 그 tick의 엔진 이벤트를 돌려준다. */
  tick() {
    if (this.game.gameOver) return [];
    const tick = this.game.tick;
    const applied = this.game.step(this.input.collect(tick));
    this.recorder.record(tick, applied);
    return this.game.events;
  }

  result() {
    return {
      score: this.game.score,
      level: this.game.level,
      clearedLines: this.game.lines,
      playTicks: this.game.endTick ?? this.game.tick,
    };
  }

  /** 기록 등록 요청 본문 (§9.2) */
  registrationPayload(nickname) {
    const result = this.result();
    return {
      gameId: this.gameId,
      rulesVersion: RULES_VERSION,
      seed: this.seed,
      nickname,
      result,
      inputLog: this.recorder.toInputLog(result.playTicks),
    };
  }
}
