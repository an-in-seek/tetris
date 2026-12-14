// rules_version 1 수치 (PRD §5, §6). 이 파일의 값이 바뀌면 RULES_VERSION을 올린다(§8.5).

export const RULES_VERSION = 1;

export const TICKS_PER_SECOND = 60;

export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 40;
export const VISIBLE_HEIGHT = 20;

export const LOCK_DELAY_TICKS = 30;
export const MAX_LOCK_RESETS = 15;
export const SOFT_DROP_MAX_INTERVAL = 2;

export const SOFT_DROP_POINTS_PER_ROW = 1;
export const HARD_DROP_POINTS_PER_ROW = 2;
export const LINE_CLEAR_POINTS = Object.freeze([0, 100, 300, 500, 800]);
export const LINES_PER_LEVEL = 10;

// 레벨 1~14의 중력 간격(tick). 14 이상은 마지막 값을 쓴다(§6.2).
export const GRAVITY_TABLE = Object.freeze([60, 48, 38, 31, 25, 20, 16, 13, 10, 8, 6, 5, 4, 3]);

export const PIECE_TYPES = Object.freeze(['I', 'O', 'T', 'S', 'Z', 'J', 'L']);

// 논리 동작 코드 (§5.10)
export const Action = Object.freeze({
  MOVE_LEFT: 0,
  MOVE_RIGHT: 1,
  ROTATE_CW: 2,
  ROTATE_CCW: 3,
  SOFT_DROP_START: 4,
  SOFT_DROP_END: 5,
  HARD_DROP: 6,
  HOLD: 7,
});

export const ACTION_COUNT = 8;

export function gravityInterval(level) {
  const index = level < GRAVITY_TABLE.length ? level - 1 : GRAVITY_TABLE.length - 1;
  return GRAVITY_TABLE[index];
}

export function levelForLines(clearedLines) {
  return Math.floor(clearedLines / LINES_PER_LEVEL) + 1;
}

export function lineClearPoints(lineCount, levelBeforeClear) {
  return LINE_CLEAR_POINTS[lineCount] * levelBeforeClear;
}
