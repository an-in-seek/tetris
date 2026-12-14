import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GameLoop, MAX_CATCH_UP_TICKS, TICK_MS } from '../../../main/resources/static/js/client/game-loop.js';
import { createGameId, createSeed, parseSeed } from '../../../main/resources/static/js/client/ids.js';
import { Control, InputController } from '../../../main/resources/static/js/client/input/input-controller.js';
import { createKeyboardHandler } from '../../../main/resources/static/js/client/input/keyboard.js';
import { GameSession, Recorder } from '../../../main/resources/static/js/client/session.js';
import { decodeEvents, replay, summarize } from '../../../main/resources/static/js/engine/replay.js';
import { Action } from '../../../main/resources/static/js/engine/rules.js';

function newSession(seed = 1) {
  const input = new InputController();
  input.resume();
  return { session: new GameSession({ seed, gameId: createGameId(), input }), input };
}

describe('조작 이력 기록 (§5.10, §8.3)', () => {
  it('실패한 이동·회전과 O 회전은 기록하지 않는다', () => {
    const { session, input } = newSession(1); // 첫 블록 J
    for (let i = 0; i < 6; i++) {
      input.press(Control.LEFT);
      input.release(Control.LEFT);
      session.tick();
    }
    const moves = session.recorder.entries.filter((e) => e.action === Action.MOVE_LEFT);
    assert.equal(moves.length, 3); // x 3 → 0, 나머지 세 번은 벽에 막힘
  });

  it('이미 쓴 홀드는 기록하지 않고, 게임을 끝낸 홀드는 기록한다', () => {
    const { session, input } = newSession(1);
    input.press(Control.HOLD);
    input.press(Control.HOLD);
    session.tick();
    assert.deepEqual(session.recorder.entries.map((e) => e.action), [Action.HOLD]);

    session.game.holdUsed = false;
    session.game.hold = 'I';
    session.game.board[20 * 10 + 6] = 1;
    input.press(Control.HOLD);
    session.tick();
    assert.equal(session.over, true);
    assert.deepEqual(session.recorder.entries.at(-1), { tick: 1, action: Action.HOLD });
    assert.equal(session.result().playTicks, 2);
  });

  it('tick 차이로 인코딩하고, 재생하면 같은 결과가 나온다', () => {
    const recorder = new Recorder();
    recorder.record(12, [Action.MOVE_LEFT]);
    recorder.record(12, [Action.ROTATE_CW]);
    recorder.record(42, [Action.HARD_DROP]);
    assert.deepEqual(recorder.toInputLog(50), { format: 1, endTick: 50, events: [[12, 0], [0, 2], [30, 6]] });
    assert.deepEqual([...decodeEvents([[12, 0], [0, 2], [30, 6]])], [[12, [0, 2]], [42, [6]]]);
  });

  it('입력으로 진행한 게임의 등록 본문을 재생하면 같은 결과다', () => {
    const { session, input } = newSession(424242);
    const script = [Control.LEFT, Control.ROTATE_CW, Control.HARD_DROP, Control.RIGHT, Control.HOLD, Control.HARD_DROP];
    let step = 0;
    while (!session.over) {
      if (session.game.tick % 7 === 0) {
        const control = script[step++ % script.length];
        input.press(control);
        input.release(control);
      }
      session.tick();
    }
    const payload = session.registrationPayload('테스터');
    assert.equal(payload.result.playTicks, payload.inputLog.endTick);
    const replayed = summarize(replay(payload.seed, payload.inputLog));
    assert.deepEqual(
      { score: replayed.score, level: replayed.level, clearedLines: replayed.clearedLines, playTicks: replayed.endTick },
      payload.result,
    );
  });
});

describe('게임 루프 (§12)', () => {
  function fakeClock() {
    const clock = { time: 0, callbacks: [] };
    clock.now = () => clock.time;
    clock.requestFrame = (cb) => {
      clock.callbacks.push(cb);
      return clock.callbacks.length;
    };
    clock.cancelFrame = () => {};
    clock.advance = (ms) => {
      clock.time += ms;
      const pending = clock.callbacks;
      clock.callbacks = [];
      pending.forEach((cb) => cb());
    };
    return clock;
  }

  it('1/60초마다 tick 하나, 한 프레임 최대 5 tick, 초과분은 버린다', () => {
    const clock = fakeClock();
    let ticks = 0;
    const loop = new GameLoop({ onTick: () => ticks++, ...clock });
    loop.start();
    clock.advance(TICK_MS * 3 + 1);
    assert.equal(ticks, 3);
    clock.advance(1000);
    assert.equal(ticks, 3 + MAX_CATCH_UP_TICKS);
    clock.advance(TICK_MS);
    assert.equal(ticks, 3 + MAX_CATCH_UP_TICKS + 1);
  });

  it('정지하면 tick이 진행되지 않는다', () => {
    const clock = fakeClock();
    let ticks = 0;
    const loop = new GameLoop({ onTick: () => ticks++, ...clock });
    loop.start();
    clock.advance(TICK_MS * 2);
    loop.stop();
    clock.advance(5000);
    assert.equal(ticks, 2);
    loop.start();
    clock.advance(TICK_MS);
    assert.equal(ticks, 3);
  });
});

describe('키보드 처리', () => {
  function event(type, code, repeat = false) {
    return { type, code, repeat, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  }

  it('event.code로 판정하고 OS 키 반복은 무시하며 기본 동작을 막는다', () => {
    const seen = [];
    const handle = createKeyboardHandler({ onControl: (control, pressed) => seen.push([control, pressed]) });
    const down = event('keydown', 'ArrowLeft');
    handle(down);
    const repeated = event('keydown', 'ArrowLeft', true);
    handle(repeated);
    handle(event('keyup', 'ArrowLeft'));
    handle(event('keydown', 'KeyQ'));
    assert.deepEqual(seen, [[Control.LEFT, true], [Control.LEFT, false]]);
    assert.equal(down.defaultPrevented, true);
    assert.equal(repeated.defaultPrevented, true);
  });

  it('비활성 상태에서는 키를 가로채지 않는다', () => {
    const seen = [];
    const handle = createKeyboardHandler({ onControl: (c) => seen.push(c), isActive: () => false });
    const e = event('keydown', 'Space');
    handle(e);
    assert.deepEqual(seen, []);
    assert.equal(e.defaultPrevented, false);
  });
});

describe('게임 ID와 시드', () => {
  it('getRandomValues()로 UUID v4를 만든다', () => {
    let calls = 0;
    const fakeCrypto = {
      getRandomValues(array) {
        calls++;
        array.fill(0xff);
        return array;
      },
    };
    const id = createGameId(fakeCrypto);
    assert.equal(calls, 1);
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(id, 'ffffffff-ffff-4fff-bfff-ffffffffffff');
    for (let i = 0; i < 100; i++) {
      assert.match(createGameId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });

  it('시드는 uint32다', () => {
    for (let i = 0; i < 100; i++) {
      const seed = createSeed();
      assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff);
    }
    assert.equal(parseSeed('4294967295'), 4294967295);
    assert.equal(parseSeed('4294967296'), null);
    assert.equal(parseSeed('-1'), null);
    assert.equal(parseSeed('1.5'), null);
    assert.equal(parseSeed(null), null);
  });
});
