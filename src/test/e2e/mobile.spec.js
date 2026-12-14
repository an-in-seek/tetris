// 모바일 웹 호환성 E2E 시나리오 (PRD §4.3, Phase 7)

import { expect, test } from '@playwright/test';

import { openGame } from './helpers.js';

/** 지정한 data-control 버튼에 PointerEvent를 보낸다. */
async function sendPointer(page, control, type, pointerId = 1) {
  await page.locator(`[data-control="${control}"]`).evaluate(
    (btn, { type: eventType, pointerId: id }) => {
      btn.dispatchEvent(
        new PointerEvent(eventType, {
          bubbles: true,
          cancelable: true,
          pointerId: id,
          pointerType: 'touch',
          isPrimary: id === 1,
          button: 0,
        }),
      );
    },
    { type, pointerId },
  );
}

async function tapControl(page, control, pointerId = 1) {
  await sendPointer(page, control, 'pointerdown', pointerId);
  await page.waitForTimeout(30);
  await sendPointer(page, control, 'pointerup', pointerId);
}

test.describe('모바일 웹 호환성 (PRD §4.3)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('모바일 세로 화면에서 메인·랭킹·게임 화면이 가로로 넘치지 않고 터치 조작이 표시된다', async ({ page }) => {
    for (const url of ['/', '/ranking']) {
      await page.goto(url);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, url).toBeLessThanOrEqual(0);
    }

    await openGame(page);
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const overflowY = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(overflowX).toBeLessThanOrEqual(0);
    expect(overflowY).toBeLessThanOrEqual(0);

    await expect(page.locator('.controls-bar')).toBeHidden();
    await expect(page.locator('#touch-controls')).toBeVisible();

    for (const selector of [
      '#board',
      '#next',
      '#hold',
      '#stat-score',
      '#pause-button',
      '[data-control="left"]',
      '[data-control="right"]',
      '[data-control="softDrop"]',
      '[data-control="hardDrop"]',
      '[data-control="rotateCcw"]',
      '[data-control="rotateCw"]',
      '[data-control="hold"]',
    ]) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box.x, selector).toBeGreaterThanOrEqual(0);
      expect(box.y, selector).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, selector).toBeLessThanOrEqual(390.5);
      expect(box.y + box.height, selector).toBeLessThanOrEqual(844.5);
    }

    // 하드 드롭 버튼은 이동 버튼들과 떨어진 오른쪽 영역에 있다
    const movePad = await page.locator('.touch-pad-move').boundingBox();
    const hardDrop = await page.locator('[data-control="hardDrop"]').boundingBox();
    expect(hardDrop.x).toBeGreaterThan(movePad.x + movePad.width);
    expect(hardDrop.height).toBeGreaterThanOrEqual(44);
    expect(hardDrop.width).toBeGreaterThanOrEqual(44);
  });

  test('소형 세로(375x667)와 가로(844x390) 화면에서도 잘리지 않는다', async ({ page }) => {
    for (const size of [
      { width: 375, height: 667 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(size);
      await openGame(page);
      const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowX, `${size.width}x${size.height}`).toBeLessThanOrEqual(0);
      for (const selector of ['#board', '#next', '#hold', '[data-control="left"]', '[data-control="hardDrop"]']) {
        const box = await page.locator(selector).boundingBox();
        expect(box, `${size.width}x${size.height} ${selector}`).not.toBeNull();
        expect(box.x + box.width, `${size.width}x${size.height} ${selector}`).toBeLessThanOrEqual(size.width + 1);
        expect(box.y + box.height, `${size.width}x${size.height} ${selector}`).toBeLessThanOrEqual(size.height + 1);
      }
    }
  });

  test('터치 조작으로 블록을 이동·회전·하드 드롭해 줄을 지운다', async ({ page }) => {
    // 시드 2의 첫 블록: L, O, J, I → 바닥 한 줄을 채운다
    await openGame(page, 2);
    const plan = [
      ['rotateCw', 'right', 'right', 'right', 'right'],
      [],
      ['rotateCcw', 'right', 'right', 'right'],
      ['left', 'left', 'left'],
    ];
    for (const controls of plan) {
      for (const control of controls) await tapControl(page, control);
      await tapControl(page, 'hardDrop');
      await page.waitForTimeout(80);
    }
    await expect(page.locator('#stat-lines')).toHaveText('1');
    await expect(page.locator('#clear-label')).toHaveText('SINGLE');
    await expect(page.locator('#stat-score')).toHaveText('248');
  });

  test('멀티터치: 이동 버튼을 누른 채로 회전할 수 있다', async ({ page }) => {
    await openGame(page, 2);
    // 왼쪽 버튼을 누른 상태에서 시계 방향 회전을 동시에 누른다
    await sendPointer(page, 'left', 'pointerdown', 1);
    await expect(page.locator('[data-control="left"]')).toHaveClass(/is-pressed/);
    await page.waitForTimeout(40);
    await sendPointer(page, 'rotateCw', 'pointerdown', 2);
    await expect(page.locator('[data-control="rotateCw"]')).toHaveClass(/is-pressed/);
    await page.waitForTimeout(40);
    await sendPointer(page, 'rotateCw', 'pointerup', 2);
    await expect(page.locator('[data-control="left"]')).toHaveClass(/is-pressed/);
    await page.waitForTimeout(200); // DAS/ARR 동안 왼쪽으로 끝까지 이동
    await sendPointer(page, 'left', 'pointerup', 1);
    await tapControl(page, 'hardDrop');
    await expect(page.locator('#stat-score')).not.toHaveText('0');
  });

  test('모바일 일시 정지 시 보드를 가리고 터치 입력을 버린다', async ({ page }) => {
    await openGame(page);
    await page.locator('#pause-button').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'paused');
    const cover = await page.locator('#pause-overlay').boundingBox();
    for (const selector of ['#board', '#next', '#hold']) {
      const box = await page.locator(selector).boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(cover.x - 1);
      expect(box.y).toBeGreaterThanOrEqual(cover.y - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(cover.x + cover.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(cover.y + cover.height + 1);
    }
    await tapControl(page, 'hardDrop');
    await expect(page.locator('#stat-score')).toHaveText('0');
  });

  test('모바일에서 그래픽 효과 설정을 바꿀 수 있다', async ({ page }) => {
    await openGame(page);
    // 모바일에서는 기본(auto)으로 low-effects가 켜진다
    await expect(page.locator('body')).toHaveClass(/low-effects/);

    await page.locator('#settings-button').click();
    await expect(page.locator('#settings-dialog')).toBeVisible();
    await page.locator('label:has(input[name="effects"][value="high"])').click();
    await page.locator('#settings-form button[value="save"]').click();
    await expect(page.locator('body')).not.toHaveClass(/low-effects/);

    await page.locator('#pause-settings-button').click();
    await page.locator('label:has(input[name="effects"][value="low"])').click();
    await page.locator('#settings-form button[value="save"]').click();
    await expect(page.locator('body')).toHaveClass(/low-effects/);
  });
});
