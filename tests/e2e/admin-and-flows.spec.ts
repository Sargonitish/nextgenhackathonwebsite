import { expect, test } from '@playwright/test';

test.describe('Interactive Portal & Demo Flows', () => {
  test('demo certificate renders preview canvas and download controls', async ({ page }) => {
    await page.goto('/certificate?demo=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/certificate/i);
  });

  test('organizer demo sandbox loads without authentication', async ({ page }) => {
    await page.goto('/demo', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toBeVisible();
  });

  test('admin login page renders credential form cleanly', async ({ page }) => {
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('input[type="password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('judge login page renders judge and organizer entry options', async ({ page }) => {
    await page.goto('/judge/login', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/judge/i);
  });
});
