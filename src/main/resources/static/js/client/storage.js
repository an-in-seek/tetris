// LocalStorage에 두는 작은 값들: 설정, 개인 최고 점수, 마지막 닉네임 (PRD §7.3, §7.5, §7.6).

import { TIMING_PRESETS } from './input/input-controller.js';

const SETTINGS_KEY = 'luminoxel.settings';
const NICKNAME_KEY = 'luminoxel.nickname';
const bestScoreKey = (rulesVersion) => `luminoxel.bestScore.v${rulesVersion}`;

export const DEFAULT_SETTINGS = Object.freeze({
  timing: 'normal',
  ghost: true,
  reducedMotion: 'system',
  effects: 'auto',
});

function read(storage, key) {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(storage, key, value) {
  try {
    storage?.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function createStore(storage = globalThis.localStorage) {
  return {
    loadSettings() {
      let saved = {};
      try {
        saved = JSON.parse(read(storage, SETTINGS_KEY) ?? '{}') ?? {};
      } catch {
        saved = {};
      }
      return {
        timing: saved.timing in TIMING_PRESETS ? saved.timing : DEFAULT_SETTINGS.timing,
        ghost: typeof saved.ghost === 'boolean' ? saved.ghost : DEFAULT_SETTINGS.ghost,
        reducedMotion: ['system', 'on', 'off'].includes(saved.reducedMotion)
          ? saved.reducedMotion
          : DEFAULT_SETTINGS.reducedMotion,
        effects: ['auto', 'high', 'low'].includes(saved.effects) ? saved.effects : DEFAULT_SETTINGS.effects,
      };
    },
    saveSettings(settings) {
      return write(storage, SETTINGS_KEY, JSON.stringify(settings));
    },
    bestScore(rulesVersion) {
      const value = Number(read(storage, bestScoreKey(rulesVersion)));
      return Number.isSafeInteger(value) && value > 0 ? value : 0;
    },
    /** 최고 점수를 갱신했으면 true */
    recordScore(rulesVersion, score) {
      if (score <= this.bestScore(rulesVersion)) return false;
      write(storage, bestScoreKey(rulesVersion), String(score));
      return true;
    },
    nickname() {
      return read(storage, NICKNAME_KEY) ?? '';
    },
    saveNickname(nickname) {
      write(storage, NICKNAME_KEY, nickname);
    },
  };
}
