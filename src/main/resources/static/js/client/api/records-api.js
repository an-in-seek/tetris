// 기록 등록 API 클라이언트 (PRD §9.2).

export const RECORDS_ENDPOINT = '/api/v1/game-records';

/** 서버가 응답하지 않으면 이 시간 뒤에 실패로 보고 대기열에 보관한다 (§4.5). */
export const REQUEST_TIMEOUT_MS = 10_000;

/**
 * 결과 종류:
 * - registered: 201(새로 등록) 또는 200(같은 gameId 재등록). recordId, rank 포함
 * - rejected: 400, 409, 413. 다시 보내도 결과가 같다
 * - unavailable: 네트워크 오류나 그 밖의 응답. 나중에 다시 보낸다
 */
export async function postGameRecord(payload, fetchImpl = globalThis.fetch.bind(globalThis)) {
  let response;
  try {
    response = await fetchImpl(RECORDS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, application/problem+json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { kind: 'unavailable' };
  }
  const body = await readJson(response);
  if (response.status === 201 || response.status === 200) {
    if (body && Number.isInteger(body.rank)) {
      return {
        kind: 'registered',
        duplicate: response.status === 200,
        recordId: body.recordId,
        rank: body.rank,
        playDurationMs: body.playDurationMs,
      };
    }
    return { kind: 'unavailable', status: response.status };
  }
  if (response.status === 400 || response.status === 409 || response.status === 413) {
    return { kind: 'rejected', status: response.status, type: body?.type ?? null, detail: body?.detail ?? null };
  }
  return { kind: 'unavailable', status: response.status };
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** 거부 사유를 사용자에게 보여 줄 문장으로 바꾼다 (§4.5). */
export function rejectionMessage(result) {
  if (result.status === 409) {
    return '게임 규칙이 업데이트되어 이 기록은 등록할 수 없습니다. 페이지를 새로 고친 뒤 다시 플레이해 주세요.';
  }
  if (result.status === 413) return '기록이 너무 커서 등록할 수 없습니다.';
  if (result.type === 'urn:luminoxel:problem:invalid-nickname') {
    return result.detail ?? '닉네임은 2~12자의 한글, 영문, 숫자, _, -만 쓸 수 있습니다.';
  }
  return '기록 형식이 올바르지 않아 등록할 수 없습니다.';
}
