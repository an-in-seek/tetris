// 조작 이력 인코딩과 재생 (PRD §8.3, §13.1).

import { hashBoard } from './board.js';
import { Game } from './engine.js';

export const INPUT_LOG_FORMAT = 1;

/** [{tick, action}] (tick 오름차순) → {format, endTick, events: [[tick 차이, 동작 코드]]} */
export function encodeInputLog(entries, endTick) {
  let previous = 0;
  const events = entries.map(({ tick, action }) => {
    const delta = tick - previous;
    previous = tick;
    return [delta, action];
  });
  return { format: INPUT_LOG_FORMAT, endTick, events };
}

/** events → Map(tick → [동작 코드]) */
export function decodeEvents(events) {
  const byTick = new Map();
  let tick = 0;
  for (const [delta, action] of events) {
    tick += delta;
    const list = byTick.get(tick);
    if (list) list.push(action);
    else byTick.set(tick, [action]);
  }
  return byTick;
}

/** 시드와 조작 이력으로 게임을 처음부터 다시 진행한다. endTick까지 끝나지 않으면 그 상태로 멈춘다. */
export function replay(seed, inputLog) {
  const game = new Game(seed);
  const byTick = decodeEvents(inputLog.events);
  while (!game.gameOver && game.tick < inputLog.endTick) {
    game.step(byTick.get(game.tick) ?? []);
  }
  return game;
}

export function summarize(game) {
  return {
    score: game.score,
    level: game.level,
    clearedLines: game.lines,
    endTick: game.endTick,
    gameOverReason: game.gameOverReason,
    boardHash: hashBoard(game.board),
  };
}
