// 기록 등록과 재시도 흐름 (PRD §4.5, §7.5).

import { postGameRecord, rejectionMessage } from './records-api.js';

/**
 * 기록을 등록한다. 결과 종류:
 * - registered: 등록 성공(201 또는 200). rank로 순위를 표시한다. 대기열에서 지운다
 * - rejected: 400, 409, 413. message를 표시하고 대기열에서 지운다
 * - queued: 서버에 닿지 못해 대기열에 보관했다
 * - not-saved: 서버에도 닿지 못했고 대기열 저장도 실패했다
 */
export async function registerRecord(payload, { queue, post = postGameRecord }) {
  const result = await post(payload);
  if (result.kind === 'registered') {
    await queue.remove(payload.gameId).catch(() => {});
    return result;
  }
  if (result.kind === 'rejected') {
    await queue.remove(payload.gameId).catch(() => {});
    return { ...result, message: rejectionMessage(result) };
  }
  try {
    await queue.save(payload);
    return { kind: 'queued' };
  } catch {
    return { kind: 'not-saved' };
  }
}

/** 대기열의 기록을 다시 보낸다. 서버에 닿지 못한 기록은 그대로 둔다. */
export async function flushQueue({ queue, post = postGameRecord }) {
  let pending;
  try {
    pending = await queue.list();
  } catch {
    return [];
  }
  const outcomes = [];
  for (const payload of pending) {
    const result = await post(payload);
    if (result.kind === 'unavailable') {
      outcomes.push({ payload, result: { kind: 'queued' } });
      continue;
    }
    await queue.remove(payload.gameId).catch(() => {});
    outcomes.push({
      payload,
      result: result.kind === 'rejected' ? { ...result, message: rejectionMessage(result) } : result,
    });
  }
  return outcomes;
}

const NICKNAME_PATTERN = /^[가-힣A-Za-z0-9_-]{2,12}$/u;

/** 닉네임 규칙 (§8.4): 앞뒤 공백 제거, NFC 정규화 후 2~12자, 한글 완성형·영문·숫자·_·- */
export function normalizeNickname(raw) {
  const value = String(raw ?? '').trim().normalize('NFC');
  return { value, valid: NICKNAME_PATTERN.test(value) };
}
