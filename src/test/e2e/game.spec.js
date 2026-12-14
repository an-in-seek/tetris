// PRD §13.4 E2E 시나리오

import { readdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { openGame, playUntilGameOver, uniqueNickname } from './helpers.js';

test('메인 화면에서 게임을 시작하면 준비 카운트다운 뒤 플레이한다', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hero-title')).toHaveText('LUMINOXEL');
  await expect(page.locator('#best-score')).toHaveText('0');
  await page.locator('#start-button').click();
  await expect(page).toHaveURL(/\/game$/);
  await expect(page.locator('#countdown')).toBeVisible();
  await expect(page.locator('#countdown-text')).toHaveText(/READY|GO/);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#countdown')).toBeHidden();
});

test('키보드로 블록을 옮겨 줄을 지운다', async ({ page }) => {
  // 시드 2의 첫 블록: L, O, J, I → 바닥 한 줄을 채운다
  await openGame(page, 2);
  const plan = [
    ['ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'], // L: 시계 방향, 오른쪽 4칸 → col 8~9
    [], // O: col 4~5
    ['z', 'ArrowRight', 'ArrowRight', 'ArrowRight'], // J: 반시계 방향, 오른쪽 3칸 → col 6~7
    ['ArrowLeft', 'ArrowLeft', 'ArrowLeft'], // I: 왼쪽 3칸 → col 0~3
  ];
  for (const keys of plan) {
    for (const key of keys) await page.keyboard.press(key);
    await page.keyboard.press('Space');
    await page.waitForTimeout(80);
  }
  await expect(page.locator('#stat-lines')).toHaveText('1');
  await expect(page.locator('#clear-label')).toHaveText('SINGLE');
  await expect(page.locator('#stat-score')).toHaveText('248');
});

test('일시 정지하면 보드를 가리고, 재개하면 카운트다운 뒤 진행한다', async ({ page }) => {
  await openGame(page);
  await page.keyboard.press('p');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'paused');
  const overlay = page.locator('#pause-overlay');
  await expect(overlay).toBeVisible();
  // 오버레이가 보드, NEXT, HOLD를 모두 덮는다
  const cover = await overlay.boundingBox();
  for (const selector of ['#board', '#next', '#hold']) {
    const box = await page.locator(selector).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(cover.x);
    expect(box.y).toBeGreaterThanOrEqual(cover.y);
    expect(box.x + box.width).toBeLessThanOrEqual(cover.x + cover.width);
    expect(box.y + box.height).toBeLessThanOrEqual(cover.y + cover.height);
  }
  // 정지 중 입력은 버린다
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'resuming');
  await expect(page.locator('#countdown-text')).toHaveText(/[321]/);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing', { timeout: 6000 });
  await expect(page.locator('#stat-score')).toHaveText('0');
});

test('게임이 끝나면 결과를 보여 주고, 다시 시작할 수 있다', async ({ page }) => {
  await openGame(page, 7);
  await playUntilGameOver(page);
  await expect(page.locator('#final-score')).not.toHaveText('0');
  await expect(page.locator('#best-badge')).toBeVisible();
  await page.locator('#restart-button').click();
  await expect(page.locator('#gameover-dialog')).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#stat-score')).toHaveText('0');
});

test('기록을 등록하면 순위를 보여 주고 랭킹에 나온다', async ({ page }) => {
  const nickname = uniqueNickname('E2E_');
  await openGame(page);
  await playUntilGameOver(page);
  await page.locator('#nickname').fill(nickname);
  await page.locator('#register-button').click();
  await expect(page.locator('#register-status')).toHaveText(/랭킹 \d+위/);
  await expect(page.locator('#register-button')).toBeDisabled();
  await page.goto('/ranking');
  await expect(page.locator('.ranking-table')).toContainText(nickname);
});

test('등록 응답을 기다리는 중에 다시 시작해도 다음 판의 등록에는 영향이 없다', async ({ page }) => {
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  let held = false;
  await page.route('**/api/v1/game-records', async (route) => {
    if (!held) {
      held = true;
      await gate; // 첫 요청만 붙잡아 느린 서버를 흉내 낸다
    }
    await route.continue();
  });
  await openGame(page);
  await playUntilGameOver(page);
  await page.locator('#nickname').fill(uniqueNickname('SLOW_'));
  await page.locator('#register-button').click();
  await expect(page.locator('#register-status')).toHaveText('등록하는 중…');
  await page.locator('#restart-button').click();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  release(); // 이전 판의 응답이 다음 판 진행 중에 도착한다

  await playUntilGameOver(page);
  await expect(page.locator('#register-status')).toHaveText('');
  await expect(page.locator('#register-button')).toBeEnabled();
  await page.locator('#nickname').fill(uniqueNickname('NEXT_'));
  await page.locator('#register-button').click();
  await expect(page.locator('#register-status')).toHaveText(/랭킹 \d+위/);
});

test('게임 종료 창은 Escape로 닫히지 않는다', async ({ page }) => {
  await openGame(page);
  await playUntilGameOver(page);
  await page.locator('#nickname').fill('abc');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  await expect(page.locator('#gameover-dialog')).toBeVisible();
  await expect(page.locator('#restart-button')).toBeVisible();
});

test('잘못된 닉네임은 보내지 않고 안내한다', async ({ page }) => {
  await openGame(page);
  await playUntilGameOver(page);
  await page.locator('#nickname').fill('a');
  await page.locator('#register-button').click();
  await expect(page.locator('#register-status')).toHaveText(/2~12자/);
});

test('서버에 닿지 못해도 게임은 끝까지 진행되고, 재시도로 등록된다', async ({ page }) => {
  await page.route('**/api/v1/game-records', (route) => route.abort('connectionrefused'));
  const nickname = uniqueNickname('OFF_');
  await openGame(page);
  await playUntilGameOver(page);
  await page.locator('#nickname').fill(nickname);
  await page.locator('#register-button').click();
  await expect(page.locator('#register-status')).toHaveText(/보관했으며/);
  await expect(page.locator('#register-button')).toHaveText('다시 시도');

  await page.unroute('**/api/v1/game-records');
  await page.locator('#register-button').click();
  await expect(page.locator('#register-status')).toHaveText(/랭킹 \d+위/);
});

test('보관한 기록은 다음에 메인 화면을 열 때 자동으로 다시 보낸다', async ({ page }) => {
  await page.route('**/api/v1/game-records', (route) => route.abort('connectionrefused'));
  const nickname = uniqueNickname('AUTO_');
  await openGame(page);
  await playUntilGameOver(page);
  await page.locator('#nickname').fill(nickname);
  await page.locator('#register-button').click();
  await expect(page.locator('#register-status')).toHaveText(/보관했으며/);

  await page.unroute('**/api/v1/game-records');
  await page.goto('/');
  await expect(page.locator('.toast-success')).toContainText(nickname);
  await expect(page.locator('.toast-success')).toContainText(/\d+위/);
  await page.goto('/ranking');
  await expect(page.locator('.ranking-table')).toContainText(nickname);
});

test('골든 리플레이를 이 브라우저 엔진에서 재생해도 같은 결과가 나온다', async ({ page }) => {
  const dir = new URL('../fixtures/replays/', import.meta.url);
  const fixtures = readdirSync(dir).map((name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8')));
  await page.goto('/');
  const results = await page.evaluate(async (list) => {
    const { replay, summarize } = await import('/js/engine/replay.js');
    return list.map((f) => ({ name: f.name, summary: summarize(replay(f.seed, f.inputLog)) }));
  }, fixtures);
  for (const fixture of fixtures) {
    expect(results.find((r) => r.name === fixture.name).summary, fixture.name).toEqual(fixture.expected);
  }
});

test('PC 최소 너비 1024px에서 화면이 잘리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await openGame(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const selector of ['#board', '#next', '#hold', '#stat-score', '#pause-button']) {
    const box = await page.locator(selector).boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box.x + box.width, selector).toBeLessThanOrEqual(1024);
    expect(box.y + box.height, selector).toBeLessThanOrEqual(700);
  }
});
