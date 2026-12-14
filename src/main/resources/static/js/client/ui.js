// 화면 공통 도우미: 설정 대화상자, 알림, 숫자 표기. JS는 textContent만 쓴다(§8.4).

import { flushQueue } from './api/registration.js';

export function formatScore(value) {
  return Number(value).toLocaleString('en-US');
}

/** tick → m:ss.cc */
export function formatTicks(ticks) {
  const totalCentis = Math.floor((ticks * 100) / 60);
  const minutes = Math.floor(totalCentis / 6000);
  const seconds = Math.floor((totalCentis % 6000) / 100);
  const centis = totalCentis % 100;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function resolveReducedMotion(setting) {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** 모바일 기기 60 FPS 유지를 위해 발광·그라데이션 강도를 낮출지 결정한다 (§4.3). */
export function resolveLowEffects(setting) {
  if (setting === 'low') return true;
  if (setting === 'high') return false;
  return globalThis.matchMedia?.('(pointer: coarse), (max-width: 767px)').matches ?? false;
}

export function applyMotionClass(settings) {
  const reduced = resolveReducedMotion(settings.reducedMotion);
  document.body.classList.toggle('reduce-motion', reduced);
  return reduced;
}

export function applyEffectsClass(settings) {
  const low = resolveLowEffects(settings.effects);
  document.body.classList.toggle('low-effects', low);
  return low;
}

export function showToast(text, tone = 'info') {
  const region = document.getElementById('toasts');
  if (!region) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${tone}`;
  toast.textContent = text;
  region.append(toast);
  setTimeout(() => toast.classList.add('toast-hide'), 5200);
  setTimeout(() => toast.remove(), 5600);
}

/**
 * 설정 대화상자를 연결한다. open()으로 열고, 저장하면 onSave(settings)를 부른다.
 * 닫힐 때(저장·취소 모두) onClose()를 부른다.
 */
export function bindSettingsDialog(store, { onSave = () => {}, onClose = () => {} } = {}) {
  const dialog = document.getElementById('settings-dialog');
  const form = document.getElementById('settings-form');

  function fill(settings) {
    form.elements.timing.value = settings.timing;
    form.elements.ghost.checked = settings.ghost;
    form.elements.reducedMotion.value = settings.reducedMotion;
    if (form.elements.effects) form.elements.effects.value = settings.effects;
  }

  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'save') {
      const settings = {
        timing: form.elements.timing.value,
        ghost: form.elements.ghost.checked,
        reducedMotion: form.elements.reducedMotion.value,
        effects: form.elements.effects ? form.elements.effects.value : 'auto',
      };
      store.saveSettings(settings);
      onSave(store.loadSettings());
    }
    onClose();
  });

  return {
    dialog,
    open() {
      fill(store.loadSettings());
      dialog.returnValue = '';
      dialog.showModal();
    },
  };
}

/** 보관해 둔 등록 요청을 다시 보내고 결과를 알린다 (§4.5). */
export async function flushPendingRecords(queue) {
  const outcomes = await flushQueue({ queue });
  for (const { payload, result } of outcomes) {
    if (result.kind === 'registered') {
      showToast(
        `보관해 둔 기록을 등록했습니다: ${payload.nickname} · ${formatScore(payload.result.score)}점 · ${result.rank}위`,
        'success',
      );
    } else if (result.kind === 'rejected') {
      showToast(`보관해 둔 기록(${payload.nickname} · ${formatScore(payload.result.score)}점)을 등록하지 못했습니다. ${result.message}`, 'danger');
    }
  }
  return outcomes;
}
