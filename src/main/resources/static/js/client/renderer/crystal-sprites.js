// 입체형 크리스털 블록 스프라이트 (PRD §7.2 블록 스타일).
// 칸 크기마다 블록 종류별로 한 번만 그려 두고 drawImage로 찍어 60 FPS를 유지한다.

import { BLOCK_COLORS, rgba, shade } from './palette.js';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function createCanvas(size) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(size, size);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** 칸 하나 크기(px)의 크리스털 블록을 그린다. pad만큼 바깥 여백에 은은한 발광을 둔다. */
function drawCrystal(color, cell, pad, glow, lowEffects) {
  const size = cell + pad * 2;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const inset = Math.max(1, Math.round(cell * 0.04));
  const x = pad + inset;
  const y = pad + inset;
  const w = cell - inset * 2;
  const radius = Math.max(1.5, cell * 0.12);
  const bevel = Math.max(2, Math.round(cell * 0.16));

  // 은은한 발광 (모바일 최적화 모드에서는 끔)
  if (glow && !lowEffects) {
    ctx.save();
    ctx.shadowColor = rgba(color, 0.55);
    ctx.shadowBlur = cell * 0.45;
    roundedRect(ctx, x, y, w, w, radius);
    ctx.fillStyle = rgba(color, 0.9);
    ctx.fill();
    ctx.restore();
  }

  // 바탕: 기본은 그라데이션, 모바일 최적화 모드에서는 단색
  roundedRect(ctx, x, y, w, w, radius);
  if (lowEffects) {
    ctx.fillStyle = color;
  } else {
    const base = ctx.createLinearGradient(x, y, x + w, y + w);
    base.addColorStop(0, shade(color, 0.28));
    base.addColorStop(0.55, color);
    base.addColorStop(1, shade(color, -0.32));
    ctx.fillStyle = base;
  }
  ctx.fill();

  // 입체 모서리(베벨): 위·왼쪽은 밝게, 아래·오른쪽은 어둡게
  ctx.save();
  roundedRect(ctx, x, y, w, w, radius);
  ctx.clip();
  const facet = (points, style) => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
  };
  const r = x + w;
  const b = y + w;
  facet([x, y, r, y, r - bevel, y + bevel, x + bevel, y + bevel], lowEffects ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.38)');
  facet([x, y, x + bevel, y + bevel, x + bevel, b - bevel, x, b], lowEffects ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.16)');
  facet([x, b, x + bevel, b - bevel, r - bevel, b - bevel, r, b], lowEffects ? 'rgba(4, 8, 20, 0.30)' : 'rgba(4, 8, 20, 0.38)');
  facet([r, y, r, b, r - bevel, b - bevel, r - bevel, y + bevel], lowEffects ? 'rgba(4, 8, 20, 0.18)' : 'rgba(4, 8, 20, 0.24)');

  // 안쪽 결정면: 대각선 광택 (모바일 최적화 모드에서는 생략)
  if (!lowEffects) {
    const ix = x + bevel;
    const iw = w - bevel * 2;
    const shine = ctx.createLinearGradient(ix, ix - x + y, ix + iw, ix - x + y + iw);
    shine.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
    shine.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
    shine.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    shine.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
    ctx.fillStyle = shine;
    ctx.fillRect(ix, y + bevel, iw, iw);
  }
  ctx.restore();

  // 경계선: 빠른 플레이에서도 칸 경계가 분명하도록
  roundedRect(ctx, x + 0.5, y + 0.5, w - 1, w - 1, radius);
  ctx.lineWidth = 1;
  ctx.strokeStyle = shade(color, -0.45);
  ctx.stroke();
  roundedRect(ctx, x + bevel * 0.5, y + bevel * 0.5, w - bevel, w - bevel, radius * 0.6);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.stroke();

  // 반짝임 점
  if (!lowEffects) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(x + bevel * 1.25, y + bevel * 1.25, Math.max(0.8, cell * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

export class CrystalSprites {
  constructor() {
    this.cache = new Map();
  }

  /** {canvas, pad}를 돌려준다. canvas는 (cell + 2*pad) 크기이며 칸의 왼쪽 위에서 pad만큼 바깥쪽부터 그린다. */
  get(type, cell, { glow = true, lowEffects = false } = {}) {
    const useGlow = glow && !lowEffects;
    const key = `${type}:${cell}:${useGlow}:${lowEffects}`;
    let sprite = this.cache.get(key);
    if (!sprite) {
      const pad = useGlow ? Math.ceil(cell * 0.5) : 0;
      sprite = { canvas: drawCrystal(BLOCK_COLORS[type], cell, pad, useGlow, lowEffects), pad };
      this.cache.set(key, sprite);
    }
    return sprite;
  }

  clear() {
    this.cache.clear();
  }
}
