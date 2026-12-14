// mulberry32 (PRD §5.2). 32비트 정수 연산만 써서 브라우저와 관계없이 같은 수열을 낸다.

export function createPrng(seed) {
  let state = seed >>> 0;
  return {
    /** 다음 uint32 값을 돌려준다. */
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (t ^ (t >>> 14)) >>> 0;
    },
  };
}
