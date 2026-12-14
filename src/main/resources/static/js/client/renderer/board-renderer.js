// Canvas 보드 렌더러 (PRD §7). 엔진 상태를 읽기만 하며 게임 결과에 영향을 주지 않는다.
// 블록 이동과 회전은 칸 단위로 즉시 그리고, 연출은 고정·줄 제거 같은 이벤트에만 쓴다.

import { BOARD_WIDTH, PIECE_TYPES, VISIBLE_HEIGHT } from '../../engine/rules.js';
import { pieceCells, SHAPES } from '../../engine/pieces.js';
import { CrystalSprites } from './crystal-sprites.js';
import { BLOCK_COLORS, UI_COLORS, rgba } from './palette.js';

const VIEW_ROWS = VISIBLE_HEIGHT + 1; // 표시 영역 20행 + 숨김 영역 첫 행(row 20)
const LOCK_FLASH_MS = 160;
const CLEAR_FLASH_MS = 280;

export class BoardRenderer {
  constructor(canvas, sprites = new CrystalSprites()) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = sprites;
    this.cell = 0;
    this.cssCell = 0;
    this.effects = [];
    this.options = { ghost: true, reducedMotion: false, lowEffects: false };
  }

  setOptions(options) {
    this.options = { ...this.options, ...options };
  }

  effectiveDpr() {
    const raw = globalThis.devicePixelRatio || 1;
    return this.options.lowEffects ? Math.min(raw, 2) : raw;
  }

  /** 주어진 CSS 크기 안에 맞는 가장 큰 칸 크기로 캔버스를 맞춘다. */
  fit(maxCssWidth, maxCssHeight) {
    const dpr = this.effectiveDpr();
    const cssCell = Math.max(8, Math.floor(Math.min(maxCssWidth / BOARD_WIDTH, maxCssHeight / VIEW_ROWS)));
    const cell = Math.round(cssCell * dpr);
    if (cell === this.cell && cssCell === this.cssCell) return cssCell;
    this.cell = cell;
    this.cssCell = cssCell;
    this.canvas.width = cell * BOARD_WIDTH;
    this.canvas.height = cell * VIEW_ROWS;
    this.canvas.style.width = `${cssCell * BOARD_WIDTH}px`;
    this.canvas.style.height = `${cssCell * VIEW_ROWS}px`;
    this.sprites.clear();
    return cssCell;
  }

  /** 엔진 이벤트를 연출 효과로 바꾼다. */
  addEvents(events, now) {
    if (this.options.reducedMotion) return;
    for (const event of events) {
      if (event.type === 'lock') this.effects.push({ kind: 'lock', cells: event.cells, start: now, duration: LOCK_FLASH_MS });
      if (event.type === 'clear') this.effects.push({ kind: 'clear', rows: event.rows, start: now, duration: CLEAR_FLASH_MS });
    }
  }

  clearEffects() {
    this.effects = [];
  }

  rowTop(y) {
    return (VIEW_ROWS - 1 - y) * this.cell;
  }

  draw(game, now) {
    const { ctx, cell } = this;
    if (cell === 0) return;
    const width = cell * BOARD_WIDTH;
    const height = cell * VIEW_ROWS;
    ctx.clearRect(0, 0, width, height);

    // 보드 바탕과 격자
    if (this.options.lowEffects) {
      ctx.fillStyle = UI_COLORS.board;
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, '#0d1322');
      bg.addColorStop(1, UI_COLORS.board);
      ctx.fillStyle = bg;
    }
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(4, 7, 15, 0.55)';
    ctx.fillRect(0, 0, width, cell);

    ctx.strokeStyle = UI_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < BOARD_WIDTH; x++) {
      ctx.moveTo(x * cell + 0.5, cell);
      ctx.lineTo(x * cell + 0.5, height);
    }
    for (let y = 2; y < VIEW_ROWS; y++) {
      ctx.moveTo(0, y * cell + 0.5);
      ctx.lineTo(width, y * cell + 0.5);
    }
    ctx.stroke();

    // 숨김 영역 경계
    ctx.save();
    ctx.setLineDash([cell * 0.3, cell * 0.2]);
    ctx.strokeStyle = rgba(UI_COLORS.danger, 0.45);
    ctx.beginPath();
    ctx.moveTo(0, cell + 0.5);
    ctx.lineTo(width, cell + 0.5);
    ctx.stroke();
    ctx.restore();

    // 고정된 칸
    for (let y = 0; y < VIEW_ROWS; y++) {
      ctx.globalAlpha = y >= VISIBLE_HEIGHT ? 0.45 : 1;
      for (let x = 0; x < BOARD_WIDTH; x++) {
        const code = game.board[y * BOARD_WIDTH + x];
        if (code !== 0) this.drawCell(PIECE_TYPES[code - 1], x, y, false);
      }
    }
    ctx.globalAlpha = 1;

    // 고스트와 현재 블록
    if (game.piece && !game.gameOver) {
      if (this.options.ghost) this.drawGhost(game.ghostPiece());
      for (const [x, y] of pieceCells(game.piece)) {
        if (y < VIEW_ROWS) this.drawCell(game.piece.type, x, y, true);
      }
    }

    this.drawEffects(now);
  }

  drawCell(type, x, y, glow) {
    const sprite = this.sprites.get(type, this.cell, {
      glow: glow && !this.options.lowEffects,
      lowEffects: this.options.lowEffects,
    });
    this.ctx.drawImage(sprite.canvas, x * this.cell - sprite.pad, this.rowTop(y) - sprite.pad);
  }

  drawGhost(ghost) {
    const { ctx, cell } = this;
    const color = BLOCK_COLORS[ghost.type];
    const inset = Math.max(2, cell * 0.12);
    ctx.save();
    ctx.lineWidth = Math.max(1, cell * 0.06);
    for (const [x, y] of pieceCells(ghost)) {
      if (y >= VIEW_ROWS) continue;
      const left = x * cell + inset;
      const top = this.rowTop(y) + inset;
      const size = cell - inset * 2;
      ctx.fillStyle = rgba(color, 0.08);
      ctx.fillRect(left, top, size, size);
      ctx.strokeStyle = rgba(color, 0.6);
      ctx.setLineDash([size * 0.28, size * 0.16]);
      ctx.strokeRect(left + 0.5, top + 0.5, size - 1, size - 1);
    }
    ctx.restore();
  }

  drawEffects(now) {
    const { ctx, cell } = this;
    const width = cell * BOARD_WIDTH;
    this.effects = this.effects.filter((e) => now - e.start < e.duration);
    for (const effect of this.effects) {
      const t = (now - effect.start) / effect.duration;
      const alpha = (1 - t) * (1 - t);
      if (effect.kind === 'lock') {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.45 * alpha})`;
        for (const [x, y] of effect.cells) {
          if (y < VIEW_ROWS) ctx.fillRect(x * cell, this.rowTop(y), cell, cell);
        }
      } else {
        for (const y of effect.rows) {
          if (y >= VIEW_ROWS) continue;
          const top = this.rowTop(y);
          if (this.options.lowEffects) {
            ctx.fillStyle = `rgba(240, 253, 255, ${0.65 * alpha})`;
            ctx.fillRect(0, top, width, cell);
          } else {
            const grad = ctx.createLinearGradient(0, top, 0, top + cell);
            grad.addColorStop(0, rgba(UI_COLORS.brand, 0));
            grad.addColorStop(0.5, `rgba(240, 253, 255, ${0.85 * alpha})`);
            grad.addColorStop(1, rgba(UI_COLORS.brand, 0));
            ctx.fillStyle = grad;
            const spread = width * (0.5 + 0.5 * Math.min(1, t * 3));
            ctx.fillRect((width - spread) / 2, top - cell * 0.25, spread, cell * 1.5);
          }
        }
      }
    }
  }
}

/** NEXT와 HOLD 칸 (블록을 가운데 정렬해 그린다). */
export class PreviewRenderer {
  constructor(canvas, { slots, sprites = new CrystalSprites() }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.slots = slots;
    this.sprites = sprites;
    this.signature = '';
    this.lowEffects = false;
  }

  setOptions({ lowEffects = false } = {}) {
    if (this.lowEffects === lowEffects) return;
    this.lowEffects = lowEffects;
    this.signature = '';
  }

  fit(cssWidth, cssHeight) {
    const raw = globalThis.devicePixelRatio || 1;
    const dpr = this.lowEffects ? Math.min(raw, 2) : raw;
    const width = Math.round(cssWidth * dpr);
    const height = Math.round(cssHeight * dpr);
    if (width <= 0 || height <= 0) return;
    if (width === this.canvas.width && height === this.canvas.height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.signature = '';
  }

  /** types: 슬롯별 블록 종류(없으면 null). dimmed면 흐리게 그린다. */
  draw(types, { dimmed = false } = {}) {
    if (this.canvas.width === 0 || this.canvas.height === 0) return;
    const signature = `${types.join(',')}|${dimmed}|${this.lowEffects}|${this.canvas.width}x${this.canvas.height}`;
    if (signature === this.signature) return;
    this.signature = signature;
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const slotHeight = canvas.height / this.slots;
    types.forEach((type, index) => {
      if (!type) return;
      const emphasis = index === 0 ? 1 : 0.78;
      const cell = Math.max(4, Math.floor(Math.min(canvas.width / 5.2, slotHeight / 3) * emphasis));
      const cells = SHAPES[type][0];
      const xs = cells.map(([x]) => x);
      const ys = cells.map(([, y]) => y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const offsetX = (canvas.width - (maxX - minX + 1) * cell) / 2;
      const offsetY = index * slotHeight + (slotHeight - (maxY - minY + 1) * cell) / 2;
      ctx.globalAlpha = dimmed ? 0.3 : index === 0 ? 1 : 0.85;
      for (const [x, y] of cells) {
        const sprite = this.sprites.get(type, cell, {
          glow: !this.lowEffects && index === 0 && !dimmed,
          lowEffects: this.lowEffects,
        });
        ctx.drawImage(
          sprite.canvas,
          offsetX + (x - minX) * cell - sprite.pad,
          offsetY + (maxY - y) * cell - sprite.pad,
        );
      }
    });
    ctx.globalAlpha = 1;
  }
}
