// 비주얼 아이덴티티 (PRD §7.2). 블록 배정은 공식 가이드라인과 어느 블록도 겹치지 않는다.

export const BLOCK_COLORS = Object.freeze({
  I: '#FBBF24', // 앰버 골드
  O: '#C084FC', // 라벤더 퍼플
  T: '#2DD4BF', // 네온 민트
  S: '#FB923C', // 네온 오렌지
  Z: '#38BDF8', // 스카이 블루
  J: '#A3E635', // 라임 그린
  L: '#FB7185', // 코랄 핑크
});

export const UI_COLORS = Object.freeze({
  background: '#080C18',
  board: '#111827',
  grid: '#202B40',
  brand: '#22D3EE',
  accent: '#A78BFA',
  text: '#F1F5F9',
  muted: '#94A3B8',
  success: '#34D399',
  danger: '#FB7185',
});

export function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** amount > 0이면 흰색 쪽으로, < 0이면 검은색 쪽으로 섞는다. */
export function shade(hex, amount) {
  const target = amount > 0 ? 255 : 0;
  const t = Math.abs(amount);
  const [r, g, b] = hexToRgb(hex).map((c) => Math.round(c + (target - c) * t));
  return `rgb(${r}, ${g}, ${b})`;
}

export function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
