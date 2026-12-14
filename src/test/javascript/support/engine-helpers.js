// 엔진 테스트 도우미: 원하는 보드와 블록 상태를 직접 만든다.

import { cellIndex, typeCode } from '../../../main/resources/static/js/engine/board.js';
import { Game } from '../../../main/resources/static/js/engine/engine.js';
import { lowestRow, pieceCells } from '../../../main/resources/static/js/engine/pieces.js';
import { LOCK_DELAY_TICKS } from '../../../main/resources/static/js/engine/rules.js';

/**
 * rows는 아래(row 0)부터 위로 적은 문자열 배열이다. 'X'는 채운 칸, '.'는 빈 칸.
 * 예: ['XXXXXXXXX.'] → row 0의 col 9만 빈 칸.
 */
export function gameWith({ seed = 1, rows = [] } = {}) {
  const game = new Game(seed);
  fillRows(game, rows);
  return game;
}

export function fillRows(game, rows) {
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      game.board[cellIndex(x, y)] = ch === '.' ? 0 : typeCode('T');
    });
  });
}

/** 현재 블록을 직접 놓고, 스폰 직후와 같은 Lock 관련 상태로 초기화한다. */
export function setPiece(game, type, rotation, x, y) {
  game.piece = { type, rotation, x, y };
  game.gravityCounter = 0;
  game.lockTimer = LOCK_DELAY_TICKS;
  game.lockResets = 0;
  game.lowestRow = lowestRow(game.piece);
  return game.piece;
}

export function cellsOf(game) {
  return pieceCells(game.piece).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

export function stepTimes(game, count, actions = []) {
  for (let i = 0; i < count; i++) game.step(actions);
}

export function isFilled(game, x, y) {
  return game.board[cellIndex(x, y)] !== 0;
}
