// 게임 ID와 시드 (PRD §5.2, §9.2).
// crypto.randomUUID()는 보안 컨텍스트에서만 쓸 수 있어 getRandomValues()로 UUID v4를 만든다.

export function createGameId(cryptoImpl = globalThis.crypto) {
  const bytes = new Uint8Array(16);
  cryptoImpl.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10xx
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createSeed(cryptoImpl = globalThis.crypto) {
  return cryptoImpl.getRandomValues(new Uint32Array(1))[0];
}

/** 테스트와 디버깅용 ?seed= 값. 0 ~ 4294967295 정수가 아니면 null. */
export function parseSeed(value) {
  if (value === null || !/^\d{1,10}$/.test(value)) return null;
  const seed = Number(value);
  return seed <= 0xffffffff ? seed : null;
}
