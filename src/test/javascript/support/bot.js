// 골든 리플레이 생성용 자동 플레이어. 엔진만 쓰며 결과는 시드에 따라 결정적이다.

import { BOARD_HEIGHT, BOARD_WIDTH, Action } from '../../../main/resources/static/js/engine/rules.js';
import { Game } from '../../../main/resources/static/js/engine/engine.js';
import { pieceCells } from '../../../main/resources/static/js/engine/pieces.js';
import { encodeInputLog, replay } from '../../../main/resources/static/js/engine/replay.js';

/** 게임을 진행하며 상태를 바꾼 동작을 (tick, action)으로 모은다. */
export class Session {
  constructor(seed) {
    this.seed = seed;
    this.game = new Game(seed);
    this.entries = [];
  }

  step(actions = []) {
    const tick = this.game.tick;
    for (const action of this.game.step(actions)) this.entries.push({ tick, action });
    return this.game.events;
  }

  inputLog() {
    return encodeInputLog(this.entries, this.game.endTick ?? this.game.tick);
  }

  /** 지금 상태에서 actions를 넣으면 어떻게 되는지 원본을 건드리지 않고 확인한다. */
  probe(actions) {
    const copy = replay(this.seed, encodeInputLog(this.entries, this.game.tick));
    const applied = copy.step(actions);
    return { applied, gameOver: copy.gameOver, reason: copy.gameOverReason };
  }
}

function evaluateBoard(board) {
  const heights = new Array(BOARD_WIDTH).fill(0);
  let holes = 0;
  for (let x = 0; x < BOARD_WIDTH; x++) {
    let seenBlock = false;
    for (let y = BOARD_HEIGHT - 1; y >= 0; y--) {
      const filled = board[y * BOARD_WIDTH + x] !== 0;
      if (filled && !seenBlock) {
        heights[x] = y + 1;
        seenBlock = true;
      } else if (!filled && seenBlock) {
        holes++;
      }
    }
  }
  const aggregate = heights.reduce((a, b) => a + b, 0);
  let bumpiness = 0;
  for (let x = 0; x < BOARD_WIDTH - 1; x++) bumpiness += Math.abs(heights[x] - heights[x + 1]);
  return { aggregate, holes, bumpiness, maxHeight: Math.max(...heights) };
}

function countAndClear(board) {
  let lines = 0;
  for (let y = 0; y < BOARD_HEIGHT; y++) {
    let full = true;
    for (let x = 0; x < BOARD_WIDTH; x++) {
      if (board[y * BOARD_WIDTH + x] === 0) {
        full = false;
        break;
      }
    }
    if (full) {
      board.copyWithin(y * BOARD_WIDTH, (y + 1) * BOARD_WIDTH);
      board.fill(0, (BOARD_HEIGHT - 1) * BOARD_WIDTH);
      lines++;
      y--;
    }
  }
  return lines;
}

/** 현재 블록의 회전과 좌우 이동 계획 중 가장 좋은 것을 고른다. */
export function choosePlacement(game) {
  let best = null;
  for (const rotationPlan of [[], [Action.ROTATE_CW], [Action.ROTATE_CW, Action.ROTATE_CW], [Action.ROTATE_CCW]]) {
    for (let shift = -6; shift <= 6; shift++) {
      const probe = Object.create(Game.prototype);
      Object.assign(probe, {
        board: game.board.slice(),
        piece: { ...game.piece },
        lockResets: 0,
        lockTimer: 30,
        lowestRow: game.lowestRow,
      });
      const actions = [];
      let ok = true;
      for (const rotate of rotationPlan) {
        if (!probe.apply(rotate)) ok = false;
        actions.push(rotate);
      }
      const moveAction = shift < 0 ? Action.MOVE_LEFT : Action.MOVE_RIGHT;
      for (let i = 0; i < Math.abs(shift); i++) {
        if (!probe.apply(moveAction)) ok = false;
        actions.push(moveAction);
      }
      if (!ok) continue;
      const landed = { ...probe.piece, y: probe.piece.y - probe.dropDistance() };
      for (const [x, y] of pieceCells(landed)) probe.board[y * BOARD_WIDTH + x] = 1;
      const lines = countAndClear(probe.board);
      const f = evaluateBoard(probe.board);
      const score = -0.51 * f.aggregate + 0.76 * lines - 0.36 * f.holes - 0.18 * f.bumpiness;
      if (best === null || score > best.score) best = { score, actions };
    }
  }
  return best;
}

/**
 * 블록 pieceCount개를 잘 쌓은 뒤 게임이 끝날 때까지 가운데에 하드 드롭한다.
 * 동작은 여러 tick에 나눠 넣고, 일부 블록은 소프트 드롭으로 내린다.
 */
export function playBotGame(seed, { pieceCount = 120 } = {}) {
  const session = new Session(seed);
  let placed = 0;
  while (!session.game.gameOver) {
    if (placed >= pieceCount) {
      session.step([Action.HARD_DROP]);
      continue;
    }
    if (placed % 11 === 5 && !session.game.holdUsed) session.step([Action.HOLD]);
    const plan = choosePlacement(session.game);
    const actions = plan ? plan.actions : [];
    if (placed % 5 === 2) {
      // 회전, 이동, 하드 드롭을 한 tick에 넣어 같은 tick 처리 순서도 재현 범위에 넣는다.
      session.step([...actions, Action.HARD_DROP]);
      placed++;
      continue;
    }
    for (let i = 0; i < actions.length && !session.game.gameOver; i++) {
      if (i % 3 === 2) session.step([]);
      session.step([actions[i]]);
    }
    if (session.game.gameOver) break;
    if (placed % 4 === 3) {
      session.step([Action.SOFT_DROP_START]);
      let locked = false;
      while (!locked && !session.game.gameOver) {
        locked = session.step([]).some((e) => e.type === 'lock');
      }
      session.step([Action.SOFT_DROP_END]);
    } else {
      session.step([Action.HARD_DROP]);
    }
    placed++;
  }
  return session;
}
