// 결정적 게임 엔진 (PRD §5). DOM, 시계, Math.random에 의존하지 않는다.
// 같은 시드와 같은 tick별 동작 목록이면 언제나 같은 결과를 낸다.

import { clearFullRows, collides, createBoard, cellIndex, typeCode } from './board.js';
import { lowestRow, pieceCells, SPAWN_ORIGIN } from './pieces.js';
import { createRandomizer } from './randomizer.js';
import { kickCandidates } from './rotation.js';
import {
  Action,
  HARD_DROP_POINTS_PER_ROW,
  LOCK_DELAY_TICKS,
  MAX_LOCK_RESETS,
  SOFT_DROP_MAX_INTERVAL,
  SOFT_DROP_POINTS_PER_ROW,
  VISIBLE_HEIGHT,
  gravityInterval,
  levelForLines,
  lineClearPoints,
} from './rules.js';

export const GameOverReason = Object.freeze({
  BLOCK_OUT: 'blockOut',
  LOCK_OUT: 'lockOut',
});

export class Game {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.board = createBoard();
    this.randomizer = createRandomizer(this.seed);
    this.piece = null;
    this.hold = null;
    this.holdUsed = false;
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    /** 다음에 처리할 tick 번호 (= 처리한 tick 수) */
    this.tick = 0;
    this.gravityCounter = 0;
    this.lockTimer = LOCK_DELAY_TICKS;
    this.lockResets = 0;
    this.lowestRow = 0;
    this.softDrop = false;
    this.gameOver = false;
    this.gameOverReason = null;
    this.endTick = null;
    /** 마지막 step에서 일어난 일 (렌더링 연출용, 게임 결과에는 영향 없음) */
    this.events = [];
    this.spawn(this.randomizer.next());
  }

  /**
   * 1 tick을 진행한다 (§5.9). 상태를 바꾼 동작만 순서대로 돌려준다.
   * 돌려받은 동작이 조작 이력에 기록할 대상이다(§5.10).
   */
  step(actions = []) {
    if (this.gameOver) return [];
    this.events = [];
    const applied = [];
    for (const action of actions) {
      if (this.apply(action)) applied.push(action);
      if (this.gameOver) {
        this.finish();
        return applied;
      }
    }
    this.applyGravity();
    if (this.isGrounded()) {
      this.lockTimer -= 1;
      if (this.lockTimer <= 0) this.lock(0);
      if (this.gameOver) {
        this.finish();
        return applied;
      }
    }
    this.tick += 1;
    return applied;
  }

  apply(action) {
    switch (action) {
      case Action.MOVE_LEFT:
        return this.tryShift(-1);
      case Action.MOVE_RIGHT:
        return this.tryShift(1);
      case Action.ROTATE_CW:
        return this.tryRotate(1);
      case Action.ROTATE_CCW:
        return this.tryRotate(3);
      case Action.SOFT_DROP_START:
        this.softDrop = true;
        return true;
      case Action.SOFT_DROP_END:
        this.softDrop = false;
        return true;
      case Action.HARD_DROP:
        this.hardDrop();
        return true;
      case Action.HOLD:
        return this.tryHold();
      default:
        return false;
    }
  }

  isGrounded() {
    return this.piece !== null && this.fits({ ...this.piece, y: this.piece.y - 1 }) === false;
  }

  fits(piece) {
    return !collides(this.board, pieceCells(piece));
  }

  dropDistance() {
    if (this.piece === null) return 0;
    let distance = 0;
    while (this.fits({ ...this.piece, y: this.piece.y - distance - 1 })) distance++;
    return distance;
  }

  /** 고스트 블록 (§5.5). 렌더링 전용. */
  ghostPiece() {
    if (this.piece === null) return null;
    return { ...this.piece, y: this.piece.y - this.dropDistance() };
  }

  nextQueue(count = 5) {
    return this.randomizer.peek(count);
  }

  tryShift(dx) {
    if (this.piece === null) return false;
    const moved = { ...this.piece, x: this.piece.x + dx };
    if (!this.fits(moved)) return false;
    const wasGrounded = this.isGrounded();
    this.piece = moved;
    this.afterManipulation(wasGrounded);
    return true;
  }

  tryRotate(delta) {
    if (this.piece === null) return false;
    const from = this.piece.rotation;
    const to = (from + delta) % 4;
    for (const [kx, ky] of kickCandidates(this.piece.type, from, to)) {
      const rotated = { ...this.piece, rotation: to, x: this.piece.x + kx, y: this.piece.y + ky };
      if (this.fits(rotated)) {
        const wasGrounded = this.isGrounded();
        this.piece = rotated;
        this.afterManipulation(wasGrounded);
        return true;
      }
    }
    return false;
  }

  // Lock Delay 리셋 (§5.6)
  afterManipulation(wasGrounded) {
    if (wasGrounded && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = LOCK_DELAY_TICKS;
      this.lockResets += 1;
    }
    this.updateLowestRow();
  }

  updateLowestRow() {
    const row = lowestRow(this.piece);
    if (row < this.lowestRow) {
      this.lowestRow = row;
      this.lockResets = 0;
      this.lockTimer = LOCK_DELAY_TICKS;
    }
  }

  applyGravity() {
    const base = gravityInterval(this.level);
    const interval = this.softDrop ? Math.min(base, SOFT_DROP_MAX_INTERVAL) : base;
    this.gravityCounter += 1;
    if (this.gravityCounter < interval) return;
    this.gravityCounter = 0;
    if (this.isGrounded()) return;
    this.piece = { ...this.piece, y: this.piece.y - 1 };
    if (this.softDrop) this.score += SOFT_DROP_POINTS_PER_ROW;
    this.updateLowestRow();
  }

  hardDrop() {
    const distance = this.dropDistance();
    this.piece = { ...this.piece, y: this.piece.y - distance };
    this.score += distance * HARD_DROP_POINTS_PER_ROW;
    this.lock(distance);
  }

  tryHold() {
    if (this.holdUsed || this.piece === null) return false;
    const current = this.piece.type;
    const next = this.hold ?? this.randomizer.next();
    this.hold = current;
    this.holdUsed = true;
    this.events.push({ type: 'hold', piece: current });
    this.spawn(next);
    return true;
  }

  // 스폰 절차 (§5.3)
  spawn(type) {
    const origin = SPAWN_ORIGIN[type];
    const piece = { type, rotation: 0, x: origin.x, y: origin.y };
    this.piece = piece;
    if (!this.fits(piece)) {
      this.gameOver = true;
      this.gameOverReason = GameOverReason.BLOCK_OUT;
      return;
    }
    if (this.fits({ ...piece, y: piece.y - 1 })) {
      this.piece = { ...piece, y: piece.y - 1 };
    }
    this.gravityCounter = 0;
    this.lockTimer = LOCK_DELAY_TICKS;
    this.lockResets = 0;
    this.lowestRow = lowestRow(this.piece);
  }

  // 고정, 줄 제거, 게임 종료 (§5.8)
  lock(hardDropDistance) {
    const cells = pieceCells(this.piece);
    const code = typeCode(this.piece.type);
    for (const [x, y] of cells) this.board[cellIndex(x, y)] = code;
    this.events.push({ type: 'lock', piece: this.piece.type, cells, hardDropDistance });

    if (cells.every(([, y]) => y >= VISIBLE_HEIGHT)) {
      this.piece = null;
      this.gameOver = true;
      this.gameOverReason = GameOverReason.LOCK_OUT;
      return;
    }

    const cleared = clearFullRows(this.board);
    if (cleared.length > 0) {
      const levelBefore = this.level;
      this.score += lineClearPoints(cleared.length, levelBefore);
      this.lines += cleared.length;
      this.level = levelForLines(this.lines);
      this.events.push({ type: 'clear', rows: cleared, count: cleared.length });
      if (this.level !== levelBefore) this.events.push({ type: 'levelUp', level: this.level });
    }

    this.holdUsed = false;
    this.piece = null;
    this.spawn(this.randomizer.next());
  }

  finish() {
    this.endTick = this.tick + 1;
    this.events.push({ type: 'gameOver', reason: this.gameOverReason });
  }
}
