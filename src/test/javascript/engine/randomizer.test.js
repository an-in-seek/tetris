import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createPrng } from '../../../main/resources/static/js/engine/prng.js';
import { createRandomizer } from '../../../main/resources/static/js/engine/randomizer.js';
import { PIECE_TYPES } from '../../../main/resources/static/js/engine/rules.js';

// 널리 쓰이는 mulberry32 참조 구현 (0~1 실수 출력)
function referenceMulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('PRNG (mulberry32)', () => {
  it('참조 구현과 같은 uint32 수열을 낸다', () => {
    for (const seed of [0, 1, 42, 12345, 3141592653, 4294967295]) {
      const prng = createPrng(seed);
      const reference = referenceMulberry32(seed);
      for (let i = 0; i < 1000; i++) {
        assert.equal(prng.next(), reference() * 4294967296, `seed ${seed}, index ${i}`);
      }
    }
  });

  it('고정 테스트 벡터', () => {
    const prng = createPrng(1);
    assert.deepEqual([prng.next(), prng.next(), prng.next()], [2693262067, 11749833, 2265367787]);
  });
});

describe('7-Bag', () => {
  it('시드별 첫 14개 블록이 고정돼 있다', () => {
    const vectors = {
      0: 'TZLIJOSZOLJITS',
      1: 'JZIOTSLSTLOJZI',
      12345: 'TOSLJIZZLOITSJ',
      3141592653: 'JOZSLITIOJLSTZ',
      4294967295: 'ZJOISTLLIZOTJS',
    };
    for (const [seed, expected] of Object.entries(vectors)) {
      const randomizer = createRandomizer(Number(seed));
      const actual = Array.from({ length: 14 }, () => randomizer.next()).join('');
      assert.equal(actual, expected, `seed ${seed}`);
    }
  });

  it('가방마다 7종이 한 번씩 나온다', () => {
    const randomizer = createRandomizer(987654321);
    for (let bag = 0; bag < 200; bag++) {
      const pieces = Array.from({ length: 7 }, () => randomizer.next());
      assert.deepEqual([...pieces].sort(), [...PIECE_TYPES].sort());
    }
  });

  it('peek은 수열을 바꾸지 않는다', () => {
    const plain = createRandomizer(7);
    const peeking = createRandomizer(7);
    for (let i = 0; i < 50; i++) {
      peeking.peek(5);
      assert.deepEqual(peeking.peek(3), [plain.next(), ...plain.peek(2)]);
      peeking.next();
    }
  });
});
