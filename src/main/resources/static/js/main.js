// 게임 화면 (PRD §7.4, §7.5, §4.4). 엔진·입력·렌더러를 묶어 한 판을 진행한다.

import { registerRecord, normalizeNickname } from './client/api/registration.js';
import { createIndexedDbStore } from './client/api/retry-queue.js';
import { GameLoop } from './client/game-loop.js';
import { createGameId, createSeed, parseSeed } from './client/ids.js';
import { Control, InputController, TIMING_PRESETS } from './client/input/input-controller.js';
import { createKeyboardHandler } from './client/input/keyboard.js';
import { createTouchController } from './client/input/touch.js';
import { BoardRenderer, PreviewRenderer } from './client/renderer/board-renderer.js';
import { CrystalSprites } from './client/renderer/crystal-sprites.js';
import { GameSession } from './client/session.js';
import { createStore } from './client/storage.js';
import { applyEffectsClass, applyMotionClass, bindSettingsDialog, flushPendingRecords, formatScore, formatTicks } from './client/ui.js';
import { RULES_VERSION, VISIBLE_HEIGHT } from './engine/rules.js';

const $ = (id) => document.getElementById(id);
const el = {
  body: document.body,
  arena: $('arena'),
  arenaInner: $('arena').querySelector('.arena-inner'),
  frame: $('board-frame'),
  board: $('board'),
  next: $('next'),
  hold: $('hold'),
  touchControls: $('touch-controls'),
  score: $('stat-score'),
  level: $('stat-level'),
  lines: $('stat-lines'),
  clearLabel: $('clear-label'),
  countdown: $('countdown'),
  countdownText: $('countdown-text'),
  pauseOverlay: $('pause-overlay'),
  pauseButton: $('pause-button'),
  resumeButton: $('resume-button'),
  settingsButton: $('settings-button'),
  gameOver: $('gameover-dialog'),
  finalScore: $('final-score'),
  bestBadge: $('best-badge'),
  finalLevel: $('final-level'),
  finalLines: $('final-lines'),
  finalTime: $('final-time'),
  finalBest: $('final-best'),
  registerForm: $('register-form'),
  nickname: $('nickname'),
  registerButton: $('register-button'),
  registerStatus: $('register-status'),
};

const store = createStore();
const queue = createIndexedDbStore();
let settings = store.loadSettings();
const input = new InputController(TIMING_PRESETS[settings.timing]);
const sprites = new CrystalSprites();
const boardRenderer = new BoardRenderer(el.board, sprites);
const nextRenderer = new PreviewRenderer(el.next, { slots: 5, sprites });
const holdRenderer = new PreviewRenderer(el.hold, { slots: 1, sprites });
const loop = new GameLoop({ onTick, onFrame: render });

let session = null;
let state = 'loading';
let countdownTimers = [];
let hud = { score: -1, level: -1, lines: -1 };
let registration = { busy: false, done: false };

function setState(next) {
  state = next;
  el.body.dataset.state = next;
  el.pauseButton.setAttribute('aria-label', next === 'paused' ? '계속하기' : '일시 정지');
}

function applySettings(next) {
  settings = next;
  input.setTiming(TIMING_PRESETS[settings.timing]);
  const reducedMotion = applyMotionClass(settings);
  const lowEffects = applyEffectsClass(settings);
  boardRenderer.setOptions({ ghost: settings.ghost, reducedMotion, lowEffects });
  nextRenderer.setOptions({ lowEffects });
  holdRenderer.setOptions({ lowEffects });
  sprites.clear();
  if (session) layout();
}

// --- 한 판 진행 -------------------------------------------------------------

function newGame() {
  cancelCountdown();
  loop.stop();
  touch.releaseAll({ notify: false });
  input.reset();
  // ?seed= 는 테스트 서버(bootTestRun)에서만 받는다. 평소에는 PRD §5.2대로 무작위 시드를 쓴다.
  const forcedSeed = el.body.dataset.seedParameter === 'true' ? parseSeed(new URLSearchParams(location.search).get('seed')) : null;
  const seed = forcedSeed ?? createSeed();
  session = new GameSession({ seed, gameId: createGameId(), input });
  registration = { busy: false, done: false };
  boardRenderer.clearEffects();
  el.frame.classList.remove('danger', 'game-over');
  el.clearLabel.textContent = '';
  el.pauseOverlay.hidden = true;
  if (el.gameOver.open) el.gameOver.close();
  if (settingsDialog.dialog.open) settingsDialog.dialog.close();
  hud = { score: -1, level: -1, lines: -1 };
  render();
  setState('ready');
  runCountdown(['READY', 'GO'], 750, startPlaying);
}

function runCountdown(texts, stepMs, done) {
  cancelCountdown();
  const show = (text) => {
    el.countdownText.textContent = text;
    el.countdownText.classList.remove('tick');
    void el.countdownText.offsetWidth; // 애니메이션 다시 시작
    el.countdownText.classList.add('tick');
  };
  show(texts[0]); // 이전 카운트다운의 마지막 글자가 한 프레임이라도 보이지 않게 먼저 바꾼다
  el.countdown.hidden = false;
  texts.slice(1).forEach((text, index) => {
    countdownTimers.push(setTimeout(() => show(text), (index + 1) * stepMs));
  });
  countdownTimers.push(setTimeout(done, texts.length * stepMs));
}

function cancelCountdown() {
  countdownTimers.forEach(clearTimeout);
  countdownTimers = [];
  el.countdown.hidden = true;
}

function startPlaying() {
  if (document.hidden || !document.hasFocus()) {
    // 보이지 않거나 포커스가 없는 창에서는 키 입력이 닿지 않으므로 시작하지 않고 정지한다(§4.4).
    pause();
    return;
  }
  cancelCountdown();
  setState('playing');
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  input.resume();
  loop.start();
}

function pause() {
  if (!['ready', 'playing', 'resuming'].includes(state)) return;
  cancelCountdown();
  loop.stop();
  touch.releaseAll({ notify: false });
  input.suspend();
  setState('paused');
  el.pauseOverlay.hidden = false;
  el.resumeButton.focus({ preventScroll: true });
}

function resume() {
  if (state !== 'paused') return;
  el.pauseOverlay.hidden = true;
  setState('resuming');
  runCountdown(['3', '2', '1'], 1000, startPlaying);
}

function togglePause() {
  if (state === 'paused') resume();
  else pause();
}

function onTick() {
  const events = session.tick();
  if (events.length > 0) {
    boardRenderer.addEvents(events, performance.now());
    handleEvents(events);
  }
  if (session.over) finishGame();
}

const CLEAR_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'QUAD'];

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'clear') {
      el.clearLabel.textContent = CLEAR_NAMES[event.count];
      el.clearLabel.classList.remove('show', 'quad');
      void el.clearLabel.offsetWidth;
      el.clearLabel.classList.add('show');
      if (event.count === 4) el.clearLabel.classList.add('quad');
    }
    if (event.type === 'levelUp') {
      el.level.classList.remove('pulse');
      void el.level.offsetWidth;
      el.level.classList.add('pulse');
    }
    if (event.type === 'lock') el.frame.classList.toggle('danger', stackHeight() >= VISIBLE_HEIGHT - 4);
  }
}

function stackHeight() {
  const board = session.game.board;
  for (let y = board.length / 10 - 1; y >= 0; y--) {
    for (let x = 0; x < 10; x++) if (board[y * 10 + x] !== 0) return y + 1;
  }
  return 0;
}

// --- 그리기 ---------------------------------------------------------------

function render() {
  if (!session) return;
  const game = session.game;
  boardRenderer.draw(game, performance.now());
  nextRenderer.draw(game.nextQueue(5));
  holdRenderer.draw([game.hold], { dimmed: game.holdUsed });
  if (game.score !== hud.score) el.score.textContent = formatScore(game.score);
  if (game.level !== hud.level) el.level.textContent = String(game.level).padStart(2, '0');
  if (game.lines !== hud.lines) el.lines.textContent = String(game.lines);
  hud = { score: game.score, level: game.level, lines: game.lines };
}

function layout() {
  const arenaRect = el.arena.getBoundingClientRect();
  const side = el.next.closest('.side');
  const sideWidth = side.getBoundingClientRect().width;
  const arenaStyle = getComputedStyle(el.arena);
  const innerStyle = getComputedStyle(el.arenaInner);
  const frameStyle = getComputedStyle(el.frame);
  const gap = parseFloat(innerStyle.columnGap || innerStyle.gap) || 0;
  const sum = (style, ...props) => props.reduce((total, prop) => total + parseFloat(style[prop]), 0);
  // 보드 프레임의 안쪽 여백과 테두리만큼 캔버스가 차지할 수 있는 공간이 줄어든다.
  const frameX = sum(frameStyle, 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth');
  const frameY = sum(frameStyle, 'paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth');
  const maxHeight = arenaRect.height - sum(arenaStyle, 'paddingTop', 'paddingBottom') - frameY;
  const maxWidth = arenaRect.width - sum(arenaStyle, 'paddingLeft', 'paddingRight') - sideWidth - gap - frameX;
  if (maxWidth > 0 && maxHeight > 0) boardRenderer.fit(maxWidth, maxHeight);
  nextRenderer.fit(el.next.clientWidth, el.next.clientHeight);
  holdRenderer.fit(el.hold.clientWidth, el.hold.clientHeight);
  render();
}

// --- 게임 종료와 기록 등록 ---------------------------------------------------

function finishGame() {
  loop.stop();
  touch.releaseAll({ notify: false });
  input.suspend();
  setState('over');
  el.frame.classList.add('game-over');
  render();
  const result = session.result();
  const isBest = store.recordScore(RULES_VERSION, result.score);
  el.finalScore.textContent = formatScore(result.score);
  el.bestBadge.hidden = !isBest;
  el.finalLevel.textContent = String(result.level);
  el.finalLines.textContent = String(result.clearedLines);
  el.finalTime.textContent = formatTicks(result.playTicks);
  el.finalBest.textContent = formatScore(store.bestScore(RULES_VERSION));
  el.nickname.value = store.nickname();
  el.nickname.disabled = false;
  el.registerButton.disabled = false;
  el.registerButton.textContent = '기록 등록';
  setStatus('', '');
  setTimeout(() => {
    if (state !== 'over') return;
    el.gameOver.showModal();
    el.nickname.focus();
  }, 600);
}

function setStatus(text, tone) {
  el.registerStatus.textContent = text;
  el.registerStatus.dataset.tone = tone;
}

async function submitRecord(event) {
  event.preventDefault();
  if (registration.busy || registration.done || !session?.over) return;
  const nickname = normalizeNickname(el.nickname.value);
  if (!nickname.valid) {
    setStatus('닉네임은 2~12자의 한글, 영문, 숫자, _, -만 쓸 수 있습니다.', 'danger');
    el.nickname.focus();
    return;
  }
  el.nickname.value = nickname.value;
  store.saveNickname(nickname.value);
  // 응답을 기다리는 동안 새 판을 시작할 수 있으므로, 이 판의 상태만 바꾼다.
  const reg = registration;
  const current = session;
  reg.busy = true;
  el.registerButton.disabled = true;
  setStatus('등록하는 중…', 'info');

  const outcome = await registerRecord(current.registrationPayload(nickname.value), { queue });
  reg.busy = false;
  if (session !== current) return; // 이미 다음 판이다. 등록하지 못한 기록은 대기열이 다시 보낸다.
  switch (outcome.kind) {
    case 'registered':
      reg.done = true;
      el.nickname.disabled = true;
      el.registerButton.textContent = '등록 완료';
      setStatus(`등록했습니다! 이 PC 랭킹 ${outcome.rank}위입니다.`, 'success');
      break;
    case 'rejected':
      setStatus(outcome.message, 'danger');
      // 닉네임 문제는 고쳐서 다시 등록할 수 있다. 그 밖의 거부는 다시 보내도 결과가 같다.
      if (outcome.type === 'urn:luminoxel:problem:invalid-nickname') el.registerButton.disabled = false;
      else reg.done = true;
      break;
    case 'queued':
      el.registerButton.disabled = false;
      el.registerButton.textContent = '다시 시도';
      setStatus('서버에 연결하지 못했습니다. 기록을 보관했으며, 다시 시도하거나 다음에 메인·게임 화면을 열 때 자동으로 보냅니다.', 'warning');
      break;
    default:
      el.registerButton.disabled = false;
      el.registerButton.textContent = '다시 시도';
      setStatus('기록을 보관하지 못했습니다. 서버 연결을 확인한 뒤 다시 시도해 주세요.', 'danger');
  }
}

// --- 이벤트 연결 -------------------------------------------------------------

const settingsDialog = bindSettingsDialog(store, {
  onSave: applySettings,
  onClose: () => {
    if (state === 'paused') el.resumeButton.focus({ preventScroll: true });
  },
});

function anyDialogOpen() {
  return settingsDialog.dialog.open || el.gameOver.open;
}

const onKey = createKeyboardHandler({
  isActive(event) {
    if (anyDialogOpen() || state === 'over' || state === 'loading') return false;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) {
      return false;
    }
    // 정지 중에도 게임 키는 가로챈다. Space가 포커스된 버튼을 눌러 재개되지 않게 한다(§4.4).
    // 버튼은 Enter나 마우스로 누를 수 있다.
    return true;
  },
  onControl(control, pressed) {
    if (control === Control.PAUSE) {
      if (pressed) togglePause();
      return;
    }
    if (pressed) input.press(control);
    else input.release(control);
  },
});

const touch = createTouchController({
  container: el.touchControls,
  isActive() {
    return !anyDialogOpen() && state === 'playing';
  },
  onControl(control, pressed) {
    if (control === Control.PAUSE) {
      if (pressed) togglePause();
      return;
    }
    if (pressed) input.press(control);
    else input.release(control);
  },
});

window.addEventListener('keydown', onKey);
window.addEventListener('keyup', onKey);
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

el.pauseButton.addEventListener('click', (event) => {
  event.currentTarget.blur();
  togglePause();
});
el.resumeButton.addEventListener('click', resume);
$('pause-restart-button').addEventListener('click', newGame);
$('restart-button').addEventListener('click', newGame);
el.settingsButton.addEventListener('click', (event) => {
  event.currentTarget.blur();
  pause();
  settingsDialog.open();
});
$('pause-settings-button').addEventListener('click', () => settingsDialog.open());
// 게임 종료 창은 다시 시작이나 이동 버튼으로만 닫는다. Escape를 막고, 그래도 닫히면 다시 연다.
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && el.gameOver.open) event.preventDefault();
});
el.gameOver.addEventListener('cancel', (event) => event.preventDefault());
el.gameOver.addEventListener('close', () => {
  if (state === 'over') el.gameOver.showModal();
});
el.registerForm.addEventListener('submit', submitRecord);

new ResizeObserver(layout).observe(el.arena);
window.addEventListener('orientationchange', () => requestAnimationFrame(layout));
window.visualViewport?.addEventListener('resize', layout);

globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener('change', () => applySettings(settings));
globalThis.matchMedia?.('(pointer: coarse), (max-width: 767px)').addEventListener('change', () => applySettings(settings));
window.addEventListener('pageshow', (event) => {
  if (event.persisted) flushPendingRecords(queue); // 뒤로 가기 캐시에서 돌아온 경우
});

applySettings(settings);
newGame();
layout();
flushPendingRecords(queue);
