// 터치·포인터 입력 계층 (PRD §4.3): Pointer Events 기반 멀티터치 지원.
// 이동 버튼을 누른 채 회전 등을 동시에 누를 수 있으며, DOM 전역 객체 없이도 테스트할 수 있다.

import { Control } from './input-controller.js';

const VALID_CONTROLS = new Set(Object.values(Control));

/**
 * 터치 조작 컨테이너에 Pointer Events 리스너를 연결한다.
 * - 각 버튼은 `data-control` 속성으로 논리 조작(Control 값)을 지정한다.
 * - pointerId 단위로 눌린 버튼을 추적하므로, 한 손가락으로 이동을 누른 채 다른 손가락으로 회전할 수 있다.
 * - 같은 조작을 여러 포인터가 동시에 누른 경우, 모든 포인터가 떨어졌을 때만 release를 보낸다.
 */
export function createTouchController({
  container,
  onControl,
  isActive = () => true,
  windowTarget = globalThis.window ?? null,
}) {
  /** @type {Map<number, { control: string, button: Element }>} */
  const pointers = new Map();
  /** @type {Map<string, number>} */
  const controlCounts = new Map();
  /** @type {Map<Element, number>} */
  const buttonCounts = new Map();

  function setPressed(button, pressed) {
    button.classList?.toggle('is-pressed', pressed);
    if (button.setAttribute) {
      if (pressed) button.setAttribute('data-pressed', 'true');
      else button.removeAttribute?.('data-pressed');
    }
  }

  function pressPointer(pointerId, control, button) {
    if (pointers.has(pointerId)) releasePointer(pointerId);
    pointers.set(pointerId, { control, button });

    const btnNext = (buttonCounts.get(button) ?? 0) + 1;
    buttonCounts.set(button, btnNext);
    if (btnNext === 1) setPressed(button, true);

    const ctrlNext = (controlCounts.get(control) ?? 0) + 1;
    controlCounts.set(control, ctrlNext);
    if (ctrlNext === 1) onControl(control, true);
  }

  function releasePointer(pointerId, { notify = true } = {}) {
    const entry = pointers.get(pointerId);
    if (!entry) return;
    pointers.delete(pointerId);

    const { control, button } = entry;
    const btnNext = (buttonCounts.get(button) ?? 1) - 1;
    if (btnNext <= 0) {
      buttonCounts.delete(button);
      setPressed(button, false);
    } else {
      buttonCounts.set(button, btnNext);
    }

    const ctrlNext = (controlCounts.get(control) ?? 1) - 1;
    if (ctrlNext <= 0) {
      controlCounts.delete(control);
      if (notify) onControl(control, false);
    } else {
      controlCounts.set(control, ctrlNext);
    }
  }

  function releaseAll({ notify = true } = {}) {
    for (const pointerId of [...pointers.keys()]) {
      releasePointer(pointerId, { notify });
    }
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const button = event.target?.closest?.('[data-control]');
    if (!button) return;
    const control = button.dataset?.control ?? button.getAttribute?.('data-control');
    if (!VALID_CONTROLS.has(control)) return;
    // 조작 버튼 위에서는 스크롤·더블탭 확대·텍스트 선택·포커스 이동을 항상 막는다 (§4.3).
    event.preventDefault?.();
    if (!isActive(event)) return;
    try {
      button.setPointerCapture?.(event.pointerId);
    } catch {
      // 합성 이벤트나 캡처를 지원하지 않는 환경에서도 정상 동작한다.
    }
    pressPointer(event.pointerId, control, button);
  }

  function onPointerEnd(event) {
    if (!pointers.has(event.pointerId)) return;
    releasePointer(event.pointerId);
  }

  function preventDefault(event) {
    event.preventDefault?.();
  }

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointerup', onPointerEnd);
  container.addEventListener('pointercancel', onPointerEnd);
  container.addEventListener('lostpointercapture', onPointerEnd);
  container.addEventListener('contextmenu', preventDefault);
  container.addEventListener('selectstart', preventDefault);

  if (windowTarget && windowTarget !== container && typeof windowTarget.addEventListener === 'function') {
    windowTarget.addEventListener('pointerup', onPointerEnd);
    windowTarget.addEventListener('pointercancel', onPointerEnd);
  }

  return {
    releaseAll,
    activeCount() {
      return pointers.size;
    },
    destroy() {
      releaseAll({ notify: false });
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointerup', onPointerEnd);
      container.removeEventListener('pointercancel', onPointerEnd);
      container.removeEventListener('lostpointercapture', onPointerEnd);
      container.removeEventListener('contextmenu', preventDefault);
      container.removeEventListener('selectstart', preventDefault);
      if (windowTarget && windowTarget !== container && typeof windowTarget.removeEventListener === 'function') {
        windowTarget.removeEventListener('pointerup', onPointerEnd);
        windowTarget.removeEventListener('pointercancel', onPointerEnd);
      }
    },
  };
}
