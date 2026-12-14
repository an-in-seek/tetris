// 7-Bag (PRD §5.2). 가방마다 기본 순서에서 시작해 Fisher-Yates로 섞는다.

import { createPrng } from './prng.js';
import { PIECE_TYPES } from './rules.js';

export function createRandomizer(seed) {
  const prng = createPrng(seed);
  const queue = [];

  function refill() {
    const bag = PIECE_TYPES.slice();
    for (let i = bag.length - 1; i >= 1; i--) {
      const j = prng.next() % (i + 1);
      const tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }
    queue.push(...bag);
  }

  return {
    next() {
      if (queue.length === 0) refill();
      return queue.shift();
    },
    /** 다음 count개를 꺼내지 않고 본다. 가방 생성 순서는 그대로라 수열에 영향이 없다. */
    peek(count) {
      while (queue.length < count) refill();
      return queue.slice(0, count);
    },
  };
}
