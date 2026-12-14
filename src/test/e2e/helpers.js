import { expect } from '@playwright/test';

/** 게임 화면을 열고 준비 카운트다운이 끝나 플레이 상태가 될 때까지 기다린다. */
export async function openGame(page, seed) {
  await page.goto(seed === undefined ? '/game' : `/game?seed=${seed}`);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
}

/** 하드 드롭을 반복해 게임을 끝낸다. */
export async function playUntilGameOver(page) {
  for (let i = 0; i < 80; i++) {
    if ((await page.locator('body').getAttribute('data-state')) === 'over') break;
    await page.keyboard.press('Space');
    await page.waitForTimeout(40);
  }
  await expect(page.locator('body')).toHaveAttribute('data-state', 'over');
  await expect(page.locator('#gameover-dialog')).toBeVisible();
}

export function uniqueNickname(prefix) {
  return `${prefix}${Math.floor(Math.random() * 1e6)}`.slice(0, 12);
}
