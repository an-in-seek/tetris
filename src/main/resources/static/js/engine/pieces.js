// 블록 모양과 스폰 위치 (PRD §5.3, §5.4).
// 모양은 SRS 경계 상자 안의 칸으로 정의한다. 정의는 위→아래(y-down) 행 순서로 적고,
// 보드 좌표(y-up)로 바꿀 때 상자의 왼쪽 아래를 원점(x, y)으로 삼는다.

const BASE_SHAPES = Object.freeze({
  // [상자 크기, 상태 0의 칸 (col, rowFromTop)]
  I: [4, [[0, 1], [1, 1], [2, 1], [3, 1]]],
  O: [2, [[0, 0], [1, 0], [0, 1], [1, 1]]],
  T: [3, [[1, 0], [0, 1], [1, 1], [2, 1]]],
  S: [3, [[1, 0], [2, 0], [0, 1], [1, 1]]],
  Z: [3, [[0, 0], [1, 0], [1, 1], [2, 1]]],
  J: [3, [[0, 0], [0, 1], [1, 1], [2, 1]]],
  L: [3, [[2, 0], [0, 1], [1, 1], [2, 1]]],
});

// 상자 왼쪽 아래 칸의 스폰 좌표. 이 위치에서 상태 0의 칸이 §5.3 표와 같다.
export const SPAWN_ORIGIN = Object.freeze({
  I: Object.freeze({ x: 3, y: 18 }),
  O: Object.freeze({ x: 4, y: 20 }),
  T: Object.freeze({ x: 3, y: 19 }),
  S: Object.freeze({ x: 3, y: 19 }),
  Z: Object.freeze({ x: 3, y: 19 }),
  J: Object.freeze({ x: 3, y: 19 }),
  L: Object.freeze({ x: 3, y: 19 }),
});

function buildRotations(size, cells) {
  const rotations = [];
  let current = cells;
  for (let r = 0; r < 4; r++) {
    // y-down 좌표를 y-up 상대 좌표로 바꾼다.
    rotations.push(Object.freeze(current.map(([cx, cy]) => Object.freeze([cx, size - 1 - cy]))));
    // 시계 방향 90도: (x, y) → (size-1-y, x) (y-down 기준)
    current = current.map(([cx, cy]) => [size - 1 - cy, cx]);
  }
  return Object.freeze(rotations);
}

/** SHAPES[type][rotation] = [[dx, dy], ...] (y-up, 상자 왼쪽 아래 기준) */
export const SHAPES = Object.freeze(
  Object.fromEntries(
    Object.entries(BASE_SHAPES).map(([type, [size, cells]]) => [type, buildRotations(size, cells)]),
  ),
);

export function pieceCells(piece) {
  return SHAPES[piece.type][piece.rotation].map(([dx, dy]) => [piece.x + dx, piece.y + dy]);
}

export function lowestRow(piece) {
  let min = Infinity;
  for (const [, dy] of SHAPES[piece.type][piece.rotation]) {
    if (dy < min) min = dy;
  }
  return piece.y + min;
}
