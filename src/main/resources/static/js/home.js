// 메인 화면 (PRD §7.3): 최고 점수, 게임 시작, 설정, 보관된 기록 재전송.

import { createIndexedDbStore } from './client/api/retry-queue.js';
import { CrystalSprites } from './client/renderer/crystal-sprites.js';
import { createStore } from './client/storage.js';
import { applyEffectsClass, applyMotionClass, bindSettingsDialog, flushPendingRecords, formatScore } from './client/ui.js';
import { SHAPES } from './engine/pieces.js';
import { RULES_VERSION } from './engine/rules.js';

const store = createStore();
let lowEffects = false;
function applyVisualSettings(settings) {
  applyMotionClass(settings);
  lowEffects = applyEffectsClass(settings);
  drawHero();
}
document.getElementById('best-score').textContent = formatScore(store.bestScore(RULES_VERSION));

const settingsDialog = bindSettingsDialog(store, { onSave: applyVisualSettings });
document.getElementById('settings-button').addEventListener('click', () => settingsDialog.open());

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Enter' || settingsDialog.dialog.open) return;
  if (event.target instanceof HTMLElement && event.target.closest('a, button, input, select')) return;
  document.getElementById('start-button').click();
});

// 장식용 크리스털 블록 구성 (각 블록: 위치 비율, 크기 배율, 기울기)
const ARRANGEMENT = [
  ['I', 0.2, 0.17, 1.0, -14],
  ['O', 0.76, 0.14, 0.85, 9],
  ['T', 0.52, 0.42, 1.3, -5],
  ['S', 0.17, 0.62, 0.85, 12],
  ['Z', 0.82, 0.5, 0.95, -11],
  ['J', 0.55, 0.8, 0.8, 15],
  ['L', 0.24, 0.9, 0.7, -18],
];

const canvas = document.getElementById('hero-canvas');
const sprites = new CrystalSprites();

function drawHero() {
  const rawDpr = window.devicePixelRatio || 1;
  const dpr = lowEffects ? Math.min(rawDpr, 2) : rawDpr;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const base = Math.min(canvas.width, canvas.height) * 0.075;
  for (const [type, px, py, scale, angle] of ARRANGEMENT) {
    const cell = Math.max(6, Math.round(base * scale));
    const cells = SHAPES[type][0];
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const w = (Math.max(...xs) - Math.min(...xs) + 1) * cell;
    const h = (Math.max(...ys) - Math.min(...ys) + 1) * cell;
    ctx.save();
    ctx.translate(px * canvas.width, py * canvas.height);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.globalAlpha = 0.55 + 0.45 * Math.min(1, scale);
    for (const [x, y] of cells) {
      const sprite = sprites.get(type, cell, { glow: !lowEffects, lowEffects });
      ctx.drawImage(
        sprite.canvas,
        -w / 2 + (x - Math.min(...xs)) * cell - sprite.pad,
        -h / 2 + (Math.max(...ys) - y) * cell - sprite.pad,
      );
    }
    ctx.restore();
  }
}

new ResizeObserver(drawHero).observe(canvas);
applyVisualSettings(store.loadSettings());

const queue = createIndexedDbStore();
globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener('change', () => applyVisualSettings(store.loadSettings()));
globalThis.matchMedia?.('(pointer: coarse), (max-width: 767px)').addEventListener('change', () => applyVisualSettings(store.loadSettings()));
window.addEventListener('pageshow', (event) => {
  if (event.persisted) flushPendingRecords(queue); // 뒤로 가기 캐시에서 돌아온 경우
});
flushPendingRecords(queue);
