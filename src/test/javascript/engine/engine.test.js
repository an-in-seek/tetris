import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Game, GameOverReason } from '../../../main/resources/static/js/engine/engine.js';
import { SPAWN_ORIGIN, pieceCells } from '../../../main/resources/static/js/engine/pieces.js';
import {
  Action,
  GRAVITY_TABLE,
  PIECE_TYPES,
  gravityInterval,
  levelForLines,
} from '../../../main/resources/static/js/engine/rules.js';
import { cellsOf, fillRows, gameWith, isFilled, setPiece, stepTimes } from '../support/engine-helpers.js';

const SPAWN_TABLE = {
  I: [[3, 20], [4, 20], [5, 20], [6, 20]],
  O: [[4, 20], [5, 20], [4, 21], [5, 21]],
  T: [[3, 20], [4, 20], [5, 20], [4, 21]],
  S: [[3, 20], [4, 20], [4, 21], [5, 21]],
  Z: [[4, 20], [5, 20], [3, 21], [4, 21]],
  J: [[3, 20], [4, 20], [5, 20], [3, 21]],
  L: [[3, 20], [4, 20], [5, 20], [5, 21]],
};

const sortCells = (cells) => [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0]);

describe('스폰 (§5.3)', () => {
  it('블록별 스폰 칸이 표와 같다', () => {
    for (const type of PIECE_TYPES) {
      const cells = pieceCells({ type, rotation: 0, ...SPAWN_ORIGIN[type] });
      assert.deepEqual(sortCells(cells), sortCells(SPAWN_TABLE[type]), type);
    }
  });

  it('바로 아래가 비어 있으면 스폰 직후 1행 내려온다', () => {
    for (const type of PIECE_TYPES) {
      const game = new Game(1);
      game.spawn(type);
      const expected = SPAWN_TABLE[type].map(([x, y]) => [x, y - 1]);
      assert.deepEqual(cellsOf(game), sortCells(expected), type);
    }
  });

  it('바로 아래가 막혀 있으면 스폰 위치에 그대로 있다', () => {
    const game = new Game(1);
    fillRows(game, [...Array(19).fill('X.X.X.X.X.'), 'XXXXXXXXX.']);
    game.spawn('T');
    assert.deepEqual(cellsOf(game), sortCells(SPAWN_TABLE.T));
  });

  it('스폰 위치가 막혀 있으면 Block Out으로 끝난다', () => {
    for (const type of PIECE_TYPES) {
      const game = new Game(1);
      game.board[20 * 10 + 4] = 1;
      game.spawn(type);
      assert.equal(game.gameOver, true, type);
      assert.equal(game.gameOverReason, GameOverReason.BLOCK_OUT);
    }
  });

  it('첫 블록은 시드의 7-Bag 첫 블록이다', () => {
    assert.equal(new Game(1).piece.type, 'J');
    assert.deepEqual(new Game(1).nextQueue(5), ['Z', 'I', 'O', 'T', 'S']);
  });
});

describe('이동과 충돌', () => {
  it('벽에 닿으면 이동이 실패하고 기록 대상이 아니다', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, 10);
    const applied = game.step([Action.MOVE_LEFT, Action.MOVE_LEFT, Action.MOVE_LEFT, Action.MOVE_LEFT]);
    assert.deepEqual(applied, [Action.MOVE_LEFT, Action.MOVE_LEFT, Action.MOVE_LEFT]);
    assert.equal(game.piece.x, 0);
  });

  it('오른쪽 벽과 기존 블록에 막힌다', () => {
    const game = gameWith();
    setPiece(game, 'O', 0, 6, 10);
    assert.deepEqual(game.step([Action.MOVE_RIGHT, Action.MOVE_RIGHT, Action.MOVE_RIGHT]), [Action.MOVE_RIGHT, Action.MOVE_RIGHT]);
    assert.equal(game.piece.x, 8);

    const blocked = gameWith();
    setPiece(blocked, 'O', 0, 4, 10);
    blocked.board[10 * 10 + 6] = 1;
    assert.deepEqual(blocked.step([Action.MOVE_RIGHT]), []);
  });

  it('바닥 아래로는 내려가지 않는다', () => {
    const game = gameWith();
    setPiece(game, 'I', 0, 3, -2);
    assert.equal(game.dropDistance(), 0);
    assert.equal(game.isGrounded(), true);
  });
});

describe('회전 (§5.4)', () => {
  it('O 블록 회전은 실패로 처리한다', () => {
    const game = gameWith();
    setPiece(game, 'O', 0, 4, 10);
    assert.deepEqual(game.step([Action.ROTATE_CW, Action.ROTATE_CCW]), []);
    assert.equal(game.piece.rotation, 0);
  });

  it('T의 기본 회전은 0 → R → 2 → L → 0 순서다', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, 10);
    const states = [];
    for (let i = 0; i < 4; i++) {
      game.step([Action.ROTATE_CW]);
      states.push(game.piece.rotation);
    }
    assert.deepEqual(states, [1, 2, 3, 0]);
    game.step([Action.ROTATE_CCW]);
    assert.equal(game.piece.rotation, 3);
  });

  // 앞선 후보를 막고 k번째 후보만 열어 두었을 때 정확히 k번째 오프셋으로 회전하는지 확인한다.
  const JLSTZ = {
    '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  };
  const I = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  };

  for (const type of ['J', 'L', 'S', 'T', 'Z', 'I']) {
    const table = type === 'I' ? I : JLSTZ;
    it(`${type}: 모든 회전 방향에서 킥 후보를 표의 순서대로 시험한다`, () => {
      let verified = 0;
      for (const [key, kicks] of Object.entries(table)) {
        const [from, to] = key.split('>').map(Number);
        const delta = (to - from + 4) % 4;
        const action = delta === 1 ? Action.ROTATE_CW : Action.ROTATE_CCW;
        const origin = { type, rotation: from, x: 3, y: 10 };
        const key2 = ([x, y]) => `${x},${y}`;
        const current = new Set(pieceCells(origin).map(key2));
        for (let k = 0; k < kicks.length; k++) {
          const target = new Set(
            pieceCells({ type, rotation: to, x: origin.x + kicks[k][0], y: origin.y + kicks[k][1] }).map(key2),
          );
          const blockers = new Set();
          let possible = true;
          for (let j = 0; j < k; j++) {
            const earlier = pieceCells({ type, rotation: to, x: origin.x + kicks[j][0], y: origin.y + kicks[j][1] })
              .map(key2)
              .filter((c) => !target.has(c) && !current.has(c));
            if (earlier.length === 0) {
              possible = false;
              break;
            }
            earlier.forEach((c) => blockers.add(c));
          }
          if (!possible) continue;
          const game = gameWith();
          setPiece(game, type, from, origin.x, origin.y);
          for (const c of blockers) {
            const [x, y] = c.split(',').map(Number);
            game.board[y * 10 + x] = 1;
          }
          assert.deepEqual(game.step([action]), [action], `${type} ${key} 후보 ${k + 1}`);
          assert.equal(game.piece.rotation, to);
          assert.deepEqual([game.piece.x - origin.x, game.piece.y - origin.y], kicks[k], `${type} ${key} 후보 ${k + 1}`);
          verified++;
        }
      }
      assert.ok(verified >= 24, `검증한 후보 수 ${verified}`);
    });
  }

  it('모든 후보가 막히면 회전하지 않는다', () => {
    const game = gameWith({ rows: Array(20).fill('XXX...XXXX') });
    setPiece(game, 'I', 1, 2, 0);
    assert.deepEqual(game.step([Action.ROTATE_CW]), []);
    assert.equal(game.piece.rotation, 1);
  });
});

describe('낙하 (§5.5, §6.2)', () => {
  it('레벨별 중력 간격 표', () => {
    assert.deepEqual(GRAVITY_TABLE, [60, 48, 38, 31, 25, 20, 16, 13, 10, 8, 6, 5, 4, 3]);
    assert.equal(gravityInterval(1), 60);
    assert.equal(gravityInterval(13), 4);
    assert.equal(gravityInterval(14), 3);
    assert.equal(gravityInterval(40), 3);
  });

  it('중력 간격마다 1행 내려온다', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, 10);
    stepTimes(game, 59);
    assert.equal(game.piece.y, 10);
    game.step();
    assert.equal(game.piece.y, 9);

    game.level = 5;
    stepTimes(game, 24);
    assert.equal(game.piece.y, 9);
    game.step();
    assert.equal(game.piece.y, 8);
  });

  it('소프트 드롭은 min(중력 간격, 2) tick마다 내려오고 행당 1점', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, 10);
    game.step([Action.SOFT_DROP_START]); // 카운터 1
    assert.equal(game.piece.y, 10);
    game.step(); // 카운터 2 → 낙하
    assert.equal(game.piece.y, 9);
    stepTimes(game, 4);
    assert.equal(game.piece.y, 7);
    assert.equal(game.score, 3);

    game.level = 14; // 간격 3 → 소프트 드롭도 2
    stepTimes(game, 2);
    assert.equal(game.piece.y, 6);
  });

  it('소프트 드롭 시작과 종료 때 중력 카운터를 초기화하지 않는다', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, 10);
    stepTimes(game, 30); // 카운터 30
    game.step([Action.SOFT_DROP_START]); // 카운터 31 ≥ 2 → 즉시 낙하
    assert.equal(game.piece.y, 9);
    assert.equal(game.gravityCounter, 0);

    game.step(); // 카운터 1
    game.step([Action.SOFT_DROP_END]); // 카운터 2, 간격 60
    assert.equal(game.gravityCounter, 2);
    assert.equal(game.piece.y, 9);
    stepTimes(game, 57);
    assert.equal(game.piece.y, 9);
    game.step(); // 카운터 60
    assert.equal(game.piece.y, 8);
  });

  it('하드 드롭은 바닥까지 내리고 즉시 고정하며 행당 2점', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, 10);
    game.step([Action.HARD_DROP]);
    assert.equal(game.score, 22);
    assert.ok(isFilled(game, 4, 1));
    assert.ok(isFilled(game, 3, 0) && isFilled(game, 4, 0) && isFilled(game, 5, 0));
  });

  it('고스트 블록은 하드 드롭 착지 위치다', () => {
    const game = gameWith({ rows: ['XXXXXXXXX.', 'XXXX......'] });
    setPiece(game, 'O', 0, 4, 12);
    assert.deepEqual(
      sortCells(pieceCells(game.ghostPiece())),
      sortCells([[4, 1], [5, 1], [4, 2], [5, 2]]),
    );
  });
});

describe('Lock Delay (§5.6)', () => {
  it('tick 100에 착지하고 입력이 없으면 tick 129에 고정된다', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, 0); // 칸 row 1~2, 아래가 비어 있다
    game.tick = 100;
    game.gravityCounter = 59;
    game.step(); // tick 100: 낙하 → 착지 → 타이머 29
    assert.equal(game.lockTimer, 29);
    while (game.tick < 129) {
      game.step();
      assert.ok(!game.events.some((e) => e.type === 'lock'), `tick ${game.tick - 1}에 고정되면 안 된다`);
    }
    game.step(); // tick 129
    assert.ok(game.events.some((e) => e.type === 'lock'));
  });

  it('리셋 15회 이후에는 이동해도 타이머가 리셋되지 않는다', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, -1); // 바닥에 착지
    let lockedAt = null;
    for (let t = 0; t < 60 && lockedAt === null; t++) {
      game.step([t % 2 === 0 ? Action.MOVE_LEFT : Action.MOVE_RIGHT]);
      if (game.events.some((e) => e.type === 'lock')) lockedAt = t;
      if (t === 14) assert.equal(game.lockResets, 15);
    }
    assert.equal(lockedAt, 43);
  });

  it('공중에 뜬 동안 타이머가 멈춘다', () => {
    const game = gameWith({ rows: ['XXXXX.....'] });
    setPiece(game, 'T', 0, 4, -1 + 1); // row 1~2, col 4~6, col 4가 받침
    assert.equal(game.isGrounded(), true);
    game.lockResets = 15;
    game.lockTimer = 20;
    game.step([Action.MOVE_RIGHT]); // col 5~7 → 공중
    assert.equal(game.isGrounded(), false);
    assert.equal(game.lockTimer, 20);
    stepTimes(game, 5);
    assert.equal(game.lockTimer, 20);
    game.step([Action.MOVE_LEFT]); // 다시 받침 위
    assert.equal(game.lockTimer, 19);
  });

  it('최저 도달 행이 낮아지면 리셋 횟수와 타이머를 초기화한다', () => {
    const game = gameWith({ rows: ['XXXXX.....'] });
    setPiece(game, 'T', 0, 4, 0);
    game.lockResets = 15;
    game.lockTimer = 5;
    game.step([Action.MOVE_RIGHT]);
    assert.equal(game.lockTimer, 5);
    game.gravityCounter = 59;
    game.step(); // 바닥으로 1행 낙하 → 최저 도달 행 갱신 → 착지 판정에서 29
    assert.equal(game.lockResets, 0);
    assert.equal(game.lockTimer, 29);
  });

  it('착지 상태에서 성공한 회전도 타이머를 리셋한다', () => {
    const game = gameWith();
    setPiece(game, 'T', 0, 3, -1);
    stepTimes(game, 10);
    assert.equal(game.lockTimer, 20);
    assert.deepEqual(game.step([Action.ROTATE_CW]), [Action.ROTATE_CW]); // 킥 (-1,+1)로 성공
    assert.equal(game.piece.rotation, 1);
    assert.equal(game.lockResets, 1);
    assert.equal(game.lockTimer, 29); // 30으로 리셋된 뒤 같은 tick의 Lock 판정에서 1 감소
  });
});

describe('고정, 줄 제거, 점수 (§5.8, §6.1)', () => {
  const fourRowsWithGap = ['XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.'];

  for (const [lines, points] of [[1, 100], [2, 300], [3, 500], [4, 800]]) {
    it(`${lines}줄 제거는 ${points} × 레벨`, () => {
      const game = gameWith({ rows: fourRowsWithGap.slice(0, lines) });
      setPiece(game, 'I', 1, 7, 10); // col 9 세로
      const before = game.score;
      game.step([Action.HARD_DROP]);
      const hardDrop = 10 * 2;
      assert.equal(game.lines, lines);
      assert.equal(game.score - before, points + hardDrop);
      const clear = game.events.find((e) => e.type === 'clear');
      assert.equal(clear.count, lines);
    });
  }

  it('떨어져 있는 줄을 함께 지우고 위 블록을 내린다', () => {
    const game = gameWith({ rows: ['XXXXXXXXX.', 'X.XXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXX..'] });
    setPiece(game, 'I', 1, 7, 10);
    game.step([Action.HARD_DROP]);
    assert.equal(game.lines, 2);
    // 남은 행: 원래 row 1 → row 0, 원래 row 3 → row 1
    assert.equal(isFilled(game, 1, 0), false);
    assert.equal(isFilled(game, 9, 0), true);
    assert.equal(isFilled(game, 8, 1), false);
    assert.equal(isFilled(game, 9, 1), true);
    assert.equal(isFilled(game, 0, 2), false);
  });

  it('줄 제거 점수는 제거 전 레벨을 쓴다 (누적 9줄 + Quad)', () => {
    const game = gameWith({ rows: fourRowsWithGap });
    game.lines = 9;
    game.level = levelForLines(9);
    setPiece(game, 'I', 1, 7, 0);
    game.step([Action.HARD_DROP]);
    assert.equal(game.score, 800);
    assert.equal(game.lines, 13);
    assert.equal(game.level, 2);
    assert.ok(game.events.some((e) => e.type === 'levelUp' && e.level === 2));
  });

  it('Lock Out을 줄 제거보다 먼저 판정한다', () => {
    const rows = [...Array(20).fill('XXXXXXXXX.'), 'XXXXXX....'];
    const game = gameWith({ rows });
    setPiece(game, 'I', 0, 6, 18); // row 20, col 6~9 → row 20이 꽉 찬다
    const applied = game.step([Action.HARD_DROP, Action.MOVE_LEFT]);
    assert.deepEqual(applied, [Action.HARD_DROP]);
    assert.equal(game.gameOver, true);
    assert.equal(game.gameOverReason, GameOverReason.LOCK_OUT);
    assert.equal(game.lines, 0);
    assert.equal(isFilled(game, 9, 20), true);
  });

  it('고정 후 다음 블록이 같은 tick에 스폰된다', () => {
    const game = new Game(1);
    const next = game.nextQueue(1)[0];
    game.step([Action.HARD_DROP]);
    assert.equal(game.piece.type, next);
  });
});

describe('홀드 (§5.7)', () => {
  it('홀드 칸이 비어 있으면 다음 블록을 꺼낸다', () => {
    const game = new Game(1); // J, 다음 Z
    assert.deepEqual(game.step([Action.HOLD]), [Action.HOLD]);
    assert.equal(game.hold, 'J');
    assert.equal(game.piece.type, 'Z');
    assert.deepEqual(game.nextQueue(2), ['I', 'O']);
  });

  it('고정 전까지 한 번만 쓸 수 있고, 이미 쓴 홀드는 기록 대상이 아니다', () => {
    const game = new Game(1);
    game.step([Action.HOLD]);
    assert.deepEqual(game.step([Action.HOLD]), []);
    assert.equal(game.piece.type, 'Z');
    game.step([Action.HARD_DROP]); // 고정 → 홀드 사용 여부 초기화
    assert.equal(game.holdUsed, false);
    assert.deepEqual(game.step([Action.HOLD]), [Action.HOLD]);
    assert.equal(game.piece.type, 'J');
    assert.equal(game.hold, 'I');
  });

  it('홀드에서 꺼낸 블록은 스폰 위치에서 상태 0으로 시작한다', () => {
    const game = new Game(1);
    game.step([Action.ROTATE_CW, Action.MOVE_LEFT, Action.HOLD]);
    game.step([Action.HARD_DROP]);
    game.step([Action.HOLD]);
    assert.equal(game.piece.type, 'J');
    assert.equal(game.piece.rotation, 0);
    assert.equal(game.piece.x, SPAWN_ORIGIN.J.x);
  });
});

describe('같은 tick 처리와 게임 종료 (§5.9)', () => {
  it('하드 드롭 뒤 같은 tick의 남은 동작은 새 블록에 적용된다', () => {
    const game = new Game(1);
    const next = game.nextQueue(1)[0];
    game.step([Action.HARD_DROP, Action.MOVE_LEFT]);
    assert.equal(game.piece.type, next);
    assert.equal(game.piece.x, SPAWN_ORIGIN[next].x - 1);
  });

  it('홀드로 꺼낸 블록의 Block Out: 홀드는 기록 대상이고 endTick = 종료 tick + 1', () => {
    const game = new Game(1);
    stepTimes(game, 7);
    game.hold = 'I';
    game.board[20 * 10 + 6] = 1; // I 스폰 칸만 막는다
    const applied = game.step([Action.HOLD, Action.MOVE_LEFT]);
    assert.deepEqual(applied, [Action.HOLD]);
    assert.equal(game.gameOverReason, GameOverReason.BLOCK_OUT);
    assert.equal(game.endTick, 8);
    assert.deepEqual(game.step([Action.MOVE_LEFT]), []);
  });

  it('하드 드롭 후 다음 블록의 Block Out', () => {
    const game = new Game(1);
    stepTimes(game, 3);
    setPiece(game, 'I', 1, -2, 10);
    game.board[20 * 10 + 4] = 1;
    const applied = game.step([Action.HARD_DROP, Action.MOVE_LEFT]);
    assert.deepEqual(applied, [Action.HARD_DROP]);
    assert.equal(game.gameOverReason, GameOverReason.BLOCK_OUT);
    assert.equal(game.endTick, 4);
  });

  it('하드 드롭 후 Lock Out', () => {
    const game = gameWith({ rows: Array(20).fill('XXXXXXXXX.') });
    stepTimes(game, 0);
    setPiece(game, 'O', 0, 0, 20);
    game.step([Action.HARD_DROP]);
    assert.equal(game.gameOverReason, GameOverReason.LOCK_OUT);
    assert.equal(game.endTick, 1);
  });

  it('Lock 판정 중 종료: 남은 tick이 없어도 endTick = 종료 tick + 1', () => {
    const game = new Game(1);
    stepTimes(game, 5);
    setPiece(game, 'T', 0, 3, -1);
    game.lockTimer = 1;
    game.board[20 * 10 + 4] = 1;
    const applied = game.step([Action.MOVE_RIGHT]);
    assert.deepEqual(applied, [Action.MOVE_RIGHT]);
    // 착지 상태 이동으로 타이머가 30으로 리셋되므로 아직 끝나지 않는다
    assert.equal(game.gameOver, false);
    game.lockResets = 15;
    game.lockTimer = 1;
    game.step();
    assert.equal(game.gameOver, true);
    assert.equal(game.gameOverReason, GameOverReason.BLOCK_OUT);
    assert.equal(game.endTick, 7);
  });
});
