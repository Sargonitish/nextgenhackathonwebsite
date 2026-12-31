import { expect, test } from '@playwright/test';

test.describe('Public Site & Security Boundaries', () => {
  test('homepage renders without runtime errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(res?.status()).toBeLessThan(400);
    await expect(page.locator('body')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('/api/public/site never leaks admin or integration secrets', async ({ request }) => {
    const res = await request.get('/api/public/site');
    expect(res.status()).toBe(200);
    const bodyText = await res.text();
    expect(bodyText).not.toContain('organizerSignupCode');
    expect(bodyText).not.toContain('googleFormBackup');
    expect(bodyText).not.toContain('opsWebhook');
    expect(bodyText).not.toContain('SMTP_PASS');
  });

  test('protected APIs reject unauthenticated requests', async ({ request }) => {
    const endpoints = [
      '/api/admin/system-health',
      '/api/admin/backup/export',
      '/api/admin/stats',
      '/api/staff/checkin',
      '/api/judge/workspace',
    ];

    for (const ep of endpoints) {
      const res = await request.get(ep);
      expect([401, 403], `Expected 401/403 for ${ep}, got ${res.status()}`).toContain(res.status());
    }
  });

  test('protected portals redirect unauthenticated visitors to login', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);

    await page.goto('/organizer');
    await expect(page).toHaveURL(/\/organizer\/login/);

    await page.goto('/checkin');
    await expect(page).toHaveURL(/\/organizer\/login/);
  });

  test('key public and auth pages load cleanly', async ({ page }) => {
    const routes = [
      '/register',
      '/demo',
      '/live',
      '/results',
      '/projects',
      '/review',
      '/certificate?demo=1',
      '/admin/login',
      '/organizer/login',
      '/judge/login',
    ];

    for (const route of routes) {
      const pageErrors: string[] = [];
      page.removeAllListeners('pageerror');
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(res?.status(), `Route ${route} failed`).toBeLessThan(400);
      await expect(page.locator('body')).toBeVisible();
      expect(pageErrors, `Page errors on ${route}`).toEqual([]);
    }
  });
});
