import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { postGameRecord } from '../../../main/resources/static/js/client/api/records-api.js';
import { flushQueue, normalizeNickname, registerRecord } from '../../../main/resources/static/js/client/api/registration.js';
import { createMemoryStore } from '../../../main/resources/static/js/client/api/retry-queue.js';
import { createStore } from '../../../main/resources/static/js/client/storage.js';

const payload = (gameId = '2f6c1a8e-4b7d-4c1e-9a3f-0d5e6b7c8a91') => ({
  gameId,
  rulesVersion: 1,
  seed: 1,
  nickname: '테스터',
  result: { score: 100, level: 1, clearedLines: 1, playTicks: 10 },
  inputLog: { format: 1, endTick: 10, events: [[0, 6]] },
});

function respond(status, body) {
  return async () => ({ status, json: async () => body });
}

const post = (fetchImpl) => (p) => postGameRecord(p, fetchImpl);

describe('기록 등록 (§4.5, §7.5)', () => {
  it('201은 성공: 순위를 돌려주고 대기열에서 지운다', async () => {
    const queue = createMemoryStore();
    await queue.save(payload());
    const result = await registerRecord(payload(), {
      queue,
      post: post(respond(201, { recordId: 7, playDurationMs: 166, rank: 3 })),
    });
    assert.equal(result.kind, 'registered');
    assert.equal(result.rank, 3);
    assert.equal(result.duplicate, false);
    assert.equal(queue.items.size, 0);
  });

  it('첫 응답이 유실된 뒤 재시도해 200을 받아도 순위를 표시한다', async () => {
    const queue = createMemoryStore();
    const lost = await registerRecord(payload(), {
      queue,
      post: post(async () => {
        throw new TypeError('Failed to fetch');
      }),
    });
    assert.equal(lost.kind, 'queued');
    assert.equal(queue.items.size, 1);

    const outcomes = await flushQueue({ queue, post: post(respond(200, { recordId: 7, playDurationMs: 166, rank: 5 })) });
    assert.equal(outcomes.length, 1);
    assert.equal(outcomes[0].result.kind, 'registered');
    assert.equal(outcomes[0].result.rank, 5);
    assert.equal(outcomes[0].result.duplicate, true);
    assert.equal(queue.items.size, 0);
  });

  for (const [status, type, text] of [
    [409, 'urn:luminoxel:problem:rules-version-mismatch', '게임 규칙이 업데이트'],
    [400, 'urn:luminoxel:problem:invalid-request', '형식이 올바르지 않아'],
    [400, 'urn:luminoxel:problem:invalid-nickname', '닉네임'],
    [413, 'urn:luminoxel:problem:payload-too-large', '너무 커서'],
  ]) {
    it(`${status} (${type.split(':').at(-1)})는 안내 후 대기열에서 지운다`, async () => {
      const queue = createMemoryStore();
      await queue.save(payload());
      const result = await registerRecord(payload(), {
        queue,
        post: post(respond(status, { type, title: 'x', status, detail: '닉네임 규칙 위반' })),
      });
      assert.equal(result.kind, 'rejected');
      assert.match(result.message, new RegExp(text));
      assert.equal(queue.items.size, 0);

      await queue.save(payload());
      const outcomes = await flushQueue({ queue, post: post(respond(status, { type })) });
      assert.equal(outcomes[0].result.kind, 'rejected');
      assert.equal(queue.items.size, 0);
    });
  }

  it('네트워크 오류와 5xx는 대기열에 보관하고, 재시도 때도 남겨 둔다', async () => {
    const queue = createMemoryStore();
    const result = await registerRecord(payload(), { queue, post: post(respond(503, null)) });
    assert.equal(result.kind, 'queued');
    const outcomes = await flushQueue({
      queue,
      post: post(async () => {
        throw new TypeError('offline');
      }),
    });
    assert.equal(outcomes[0].result.kind, 'queued');
    assert.equal(queue.items.size, 1);
  });

  it('대기열 저장에 실패하면 not-saved를 돌려준다', async () => {
    const queue = createMemoryStore({ failOnSave: true });
    const result = await registerRecord(payload(), {
      queue,
      post: post(async () => {
        throw new TypeError('offline');
      }),
    });
    assert.equal(result.kind, 'not-saved');
  });

  it('요청 본문은 §9.2 형식의 JSON이다', async () => {
    let request;
    await postGameRecord(payload(), async (url, init) => {
      request = { url, init };
      return { status: 201, json: async () => ({ recordId: 1, playDurationMs: 0, rank: 1 }) };
    });
    assert.equal(request.url, '/api/v1/game-records');
    assert.equal(request.init.method, 'POST');
    assert.deepEqual(JSON.parse(request.init.body), payload());
  });
});

describe('닉네임 (§8.4)', () => {
  it('앞뒤 공백 제거와 NFC 정규화 후 2~12자', () => {
    assert.deepEqual(normalizeNickname('  블록장인 '), { value: '블록장인', valid: true });
    assert.equal(normalizeNickname('각가').value, '각가');
    assert.equal(normalizeNickname('각가').valid, true);
    assert.equal(normalizeNickname('a').valid, false);
    assert.equal(normalizeNickname('abcdefghijklm').valid, false);
    assert.equal(normalizeNickname('ab cd').valid, false);
    assert.equal(normalizeNickname('<b>x</b>').valid, false);
    assert.equal(normalizeNickname('ㄱㄴ').valid, false);
    assert.equal(normalizeNickname('Player_1-x').valid, true);
  });
});

describe('LocalStorage', () => {
  function memoryStorage() {
    const map = new Map();
    return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
  }

  it('개인 최고 점수는 rules_version별로 저장하고 갱신 여부를 알려 준다', () => {
    const store = createStore(memoryStorage());
    assert.equal(store.recordScore(1, 500), true);
    assert.equal(store.recordScore(1, 300), false);
    assert.equal(store.bestScore(1), 500);
    assert.equal(store.bestScore(2), 0);
  });

  it('설정 기본값과 잘못된 값 처리', () => {
    const storage = memoryStorage();
    const store = createStore(storage);
    assert.deepEqual(store.loadSettings(), { timing: 'normal', ghost: true, reducedMotion: 'system', effects: 'auto' });
    storage.setItem('luminoxel.settings', '{"timing":"turbo","ghost":false,"reducedMotion":"on","effects":"low"}');
    assert.deepEqual(store.loadSettings(), { timing: 'normal', ghost: false, reducedMotion: 'on', effects: 'low' });
    storage.setItem('luminoxel.settings', '{"effects":"ultra"}');
    assert.equal(store.loadSettings().effects, 'auto');
    storage.setItem('luminoxel.settings', 'not json');
    assert.equal(store.loadSettings().timing, 'normal');
  });

  it('localStorage를 쓸 수 없어도 예외를 던지지 않는다', () => {
    const broken = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
    };
    const store = createStore(broken);
    assert.equal(store.bestScore(1), 0);
    assert.equal(store.recordScore(1, 10), true);
    assert.equal(store.nickname(), '');
  });
});
