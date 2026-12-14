// 키보드 이벤트 → 조작 (PRD §4.3). OS 키 반복(event.repeat)은 무시한다.

import { KEY_BINDINGS } from './input-controller.js';

/**
 * keydown/keyup 리스너를 만든다.
 * isActive(event)가 false면 게임 키로 처리하지 않는다(예: 닉네임 입력 중).
 */
export function createKeyboardHandler({ onControl, isActive = () => true }) {
  return (event) => {
    const control = KEY_BINDINGS[event.code];
    if (control === undefined || !isActive(event)) return;
    event.preventDefault();
    const pressed = event.type === 'keydown';
    if (pressed && event.repeat) return;
    onControl(control, pressed);
  };
}
