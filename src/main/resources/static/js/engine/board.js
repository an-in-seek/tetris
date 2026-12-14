// 10 × 40 보드 (PRD §5.1). 칸 값 0은 빈 칸, 1~7은 블록 종류(PIECE_TYPES 순서 + 1).

import { BOARD_HEIGHT, BOARD_WIDTH, PIECE_TYPES } from './rules.js';

export function createBoard() {
  return new Uint8Array(BOARD_WIDTH * BOARD_HEIGHT);
}

export function cellIndex(x, y) {
  return y * BOARD_WIDTH + x;
}

export function typeCode(type) {
  return PIECE_TYPES.indexOf(type) + 1;
}

export function typeFromCode(code) {
  return code === 0 ? null : PIECE_TYPES[code - 1];
}

export function isBlocked(board, x, y) {
  if (x < 0 || x >= BOARD_WIDTH || y < 0 || y >= BOARD_HEIGHT) return true;
  return board[cellIndex(x, y)] !== 0;
}

export function collides(board, cells) {
  for (const [x, y] of cells) {
    if (isBlocked(board, x, y)) return true;
  }
  return false;
}

function isRowFull(board, y) {
  for (let x = 0; x < BOARD_WIDTH; x++) {
    if (board[cellIndex(x, y)] === 0) return false;
  }
  return true;
}

/** 꽉 찬 행을 지우고 위 행을 내린다. 지운 행 번호(지우기 전 기준, 오름차순)를 돌려준다. */
export function clearFullRows(board) {
  const cleared = [];
  let write = 0;
  for (let read = 0; read < BOARD_HEIGHT; read++) {
    if (isRowFull(board, read)) {
      cleared.push(read);
      continue;
    }
    if (write !== read) {
      board.copyWithin(cellIndex(0, write), cellIndex(0, read), cellIndex(0, read + 1));
    }
    write++;
  }
  board.fill(0, cellIndex(0, write));
  return cleared;
}

/** 보드 상태의 FNV-1a 32비트 해시 (골든 리플레이 비교용). */
export function hashBoard(board) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < board.length; i++) {
    hash ^= board[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
