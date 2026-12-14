// 등록 재시도 대기열 (PRD §4.5). localStorage 대신 IndexedDB에 보관한다.

const DB_NAME = 'luminoxel';
const STORE_NAME = 'pending-records';

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** IndexedDB 저장소. 열거나 쓰지 못하면 각 메서드의 Promise가 거부된다. */
export function createIndexedDbStore(indexedDbImpl = globalThis.indexedDB) {
  let dbPromise = null;

  function open() {
    if (!indexedDbImpl) return Promise.reject(new Error('IndexedDB를 쓸 수 없습니다.'));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = indexedDbImpl.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: 'gameId' });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      dbPromise.catch(() => {
        dbPromise = null;
      });
    }
    return dbPromise;
  }

  async function run(mode, operation) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const result = promisify(operation(tx.objectStore(STORE_NAME)));
      result.catch(() => {}); // 실패는 트랜잭션의 onerror/onabort로 알린다
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('트랜잭션이 중단되었습니다.'));
    });
  }

  return {
    save: (payload) => run('readwrite', (store) => store.put(payload)).then(() => undefined),
    remove: (gameId) => run('readwrite', (store) => store.delete(gameId)).then(() => undefined),
    list: () => run('readonly', (store) => store.getAll()),
  };
}

/** 테스트용 메모리 저장소 */
export function createMemoryStore({ failOnSave = false } = {}) {
  const items = new Map();
  return {
    items,
    async save(payload) {
      if (failOnSave) throw new Error('저장 공간이 부족합니다.');
      items.set(payload.gameId, structuredClone(payload));
    },
    async remove(gameId) {
      items.delete(gameId);
    },
    async list() {
      return [...items.values()].map((p) => structuredClone(p));
    },
  };
}
