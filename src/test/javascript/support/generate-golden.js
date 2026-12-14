// 골든 리플레이 생성 스크립트 (PRD §13.1).
// 기대 결과는 rules_version을 올릴 때만 다시 만든다(§8.5). 실행: node src/test/javascript/support/generate-golden.js

import { mkdirSync, writeFileSync } from 'node:fs';

import { GameOverReason } from '../../../main/resources/static/js/engine/engine.js';
import { encodeInputLog, replay, summarize } from '../../../main/resources/static/js/engine/replay.js';
import { Action, RULES_VERSION } from '../../../main/resources/static/js/engine/rules.js';
import { Session, choosePlacement, playBotGame } from './bot.js';

const outDir = new URL('../../fixtures/replays/', import.meta.url);
mkdirSync(outDir, { recursive: true });

function save(name, description, session) {
  const inputLog = session.inputLog();
  const replayed = replay(session.seed, inputLog);
  const expected = summarize(replayed);
  if (JSON.stringify(expected) !== JSON.stringify(summarize(session.game))) {
    throw new Error(`${name}: 재생 결과가 원본과 다르다`);
  }
  const fixture = {
    name,
    description,
    rulesVersion: RULES_VERSION,
    seed: session.seed,
    inputLog,
    expected,
  };
  writeFileSync(new URL(`${name}.json`, outDir), `${JSON.stringify(fixture)}\n`);
  console.log(name, JSON.stringify(expected), `events=${inputLog.events.length}`);
}

/**
 * 블록 몇 개를 쌓은 뒤 가운데로 쌓아 올리면서, 매 블록마다 target 동작이 원하는 방식으로
 * 게임을 끝내는지 확인한다. 원하는 방식으로 끝나면 그 동작으로 게임을 끝낸다.
 */
function findEnding({ seedStart, warmupPieces, attempt }) {
  for (let seed = seedStart; seed < seedStart + 500; seed++) {
    const session = new Session(seed);
    let placed = 0;
    let done = false;
    while (!session.game.gameOver && !done) {
      if (placed < warmupPieces) {
        const plan = choosePlacement(session.game);
        session.step([...(plan ? plan.actions : []), Action.HARD_DROP]);
        placed++;
        continue;
      }
      const result = attempt(session);
      if (result === 'done') done = true;
      else if (result === 'fail') break;
      placed++;
    }
    if (done && session.game.gameOver) return session;
  }
  throw new Error('조건에 맞는 시드를 찾지 못했다');
}

// 1. 긴 게임: 줄 제거, 레벨 상승, 홀드, 소프트 드롭, 같은 tick 다중 동작을 포함한다.
save('long-bot-game', '자동 플레이 140블록 후 하드 드롭으로 종료', playBotGame(20261214, { pieceCount: 140 }));

// 2. 홀드로 꺼낸 블록의 Block Out
save(
  'hold-block-out',
  '홀드로 꺼낸 블록이 스폰 위치에서 막혀 종료. 마지막 이벤트가 HOLD이고 같은 tick에 끝난다',
  findEnding({
    seedStart: 100,
    warmupPieces: 3,
    attempt(session) {
      if (!session.game.holdUsed) {
        const hold = session.probe([Action.HOLD]);
        if (hold.gameOver && hold.reason === GameOverReason.BLOCK_OUT) {
          session.step([Action.HOLD]);
          return 'done';
        }
      }
      const drop = session.probe([Action.HARD_DROP]);
      if (drop.gameOver) return 'fail';
      session.step([Action.HARD_DROP]);
      session.step([]);
      return 'continue';
    },
  }),
);

// 3. 하드 드롭 후 Lock Out / 4. 하드 드롭 후 다음 블록의 Block Out
for (const [name, reason, description] of [
  ['hard-drop-lock-out', GameOverReason.LOCK_OUT, '하드 드롭한 블록이 모두 숨김 영역에 고정돼 Lock Out'],
  ['hard-drop-block-out', GameOverReason.BLOCK_OUT, '하드 드롭 후 다음 블록이 스폰 위치에서 막혀 Block Out'],
]) {
  save(
    name,
    description,
    findEnding({
      seedStart: reason === GameOverReason.LOCK_OUT ? 200 : 300,
      warmupPieces: 4,
      attempt(session) {
        for (const prefix of [[], [Action.MOVE_LEFT], [Action.MOVE_RIGHT], [Action.ROTATE_CW]]) {
          const result = session.probe([...prefix, Action.HARD_DROP]);
          if (result.gameOver && result.reason === reason) {
            session.step([...prefix, Action.HARD_DROP]);
            return 'done';
          }
        }
        const drop = session.probe([Action.HARD_DROP]);
        if (drop.gameOver) return 'fail';
        session.step([Action.HARD_DROP]);
        return 'continue';
      },
    }),
  );
}

// 5. Lock 판정 중 종료: 입력 없이 기다리다 Lock 판정에서 고정되며 끝난다.
save(
  'lock-phase-end',
  '마지막 블록을 입력 없이 두어 Lock 판정 중 고정되며 종료',
  findEnding({
    seedStart: 400,
    warmupPieces: 3,
    attempt(session) {
      const drop = session.probe([Action.HARD_DROP]);
      if (!drop.gameOver) {
        session.step([Action.HARD_DROP]);
        return 'continue';
      }
      // 하드 드롭하면 끝나는 상태: 대신 입력 없이 기다린다.
      while (!session.game.gameOver) {
        const events = session.step([]);
        if (events.some((e) => e.type === 'lock') && !session.game.gameOver) return 'fail';
      }
      return 'done';
    },
  }),
);

// 같은 입력 이력을 그대로 인코딩해도 결과가 같은지 한 번 더 확인
const check = playBotGame(7, { pieceCount: 10 });
const again = replay(7, encodeInputLog(check.entries, check.game.endTick));
if (summarize(again).boardHash !== summarize(check.game).boardHash) throw new Error('재현 실패');
