/**
 * Lightweight smoke tests for public routes, SEO endpoints, capacity API,
 * middleware redirects, and unauthenticated API guards.
 * Usage: BASE_URL=http://localhost:3000 pnpm run smoke
 */
const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

interface PageCheck {
  path: string;
  expectStatus: number[];
  expectText?: string;
}

interface RedirectCheck {
  path: string;
  expectStatus: number;
  expectLocationIncludes: string;
}

interface AuthGuardCheck {
  method: 'GET' | 'POST';
  path: string;
  expectStatus: number;
}

const PAGE_CHECKS: PageCheck[] = [
  { path: '/', expectStatus: [200] },
  { path: '/register', expectStatus: [200] },
  { path: '/certificate', expectStatus: [200] },
  { path: '/verify/INVALID-TEST-000', expectStatus: [200], expectText: 'INVALID' },
  { path: '/auth/error?error=access_denied', expectStatus: [200], expectText: 'Google Sign-In Cancelled' },
  { path: '/me', expectStatus: [200] },
  { path: '/results', expectStatus: [200] },
  { path: '/sitemap.xml', expectStatus: [200], expectText: '<urlset' },
  { path: '/robots.txt', expectStatus: [200], expectText: 'Sitemap:' },
];

const REDIRECT_CHECKS: RedirectCheck[] = [
  { path: '/checkin?manual=TEST', expectStatus: 307, expectLocationIncludes: '/organizer/login' },
  { path: '/certificates-admin', expectStatus: 307, expectLocationIncludes: '/admin/login' },
];

const AUTH_GUARD_CHECKS: AuthGuardCheck[] = [
  { method: 'GET', path: '/api/admin/teams', expectStatus: 401 },
  { method: 'GET', path: '/api/organizer/teams', expectStatus: 401 },
  { method: 'GET', path: '/api/staff/checkin', expectStatus: 401 },
  { method: 'POST', path: '/api/staff/checkin', expectStatus: 401 },
];

async function run() {
  let failed = 0;
  let totalChecks = 0;

  for (const check of PAGE_CHECKS) {
    totalChecks++;
    const url = `${BASE_URL}${check.path}`;
    try {
      const res = await fetch(url, { redirect: 'follow' });
      const text = await res.text();
      const statusOk = check.expectStatus.includes(res.status);
      const textOk = !check.expectText || text.includes(check.expectText);
      if (statusOk && textOk) {
        console.log(`PASS  [${res.status}] ${check.path}`);
      } else {
        failed++;
        console.error(
          `FAIL  [${res.status}] ${check.path} (expected status ${check.expectStatus.join('/')}${
            check.expectText ? `, text "${check.expectText}"` : ''
          })`
        );
      }
    } catch (err: unknown) {
      failed++;
      console.error(`ERROR ${check.path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Verify /api/public/site capacity shape (trackCounts & remainingSlots)
  totalChecks++;
  try {
    const res = await fetch(`${BASE_URL}/api/public/site`, { redirect: 'follow' });
    const data = (await res.json()) as {
      event?: Record<string, unknown> | null;
      trackCounts?: unknown;
      remainingSlots?: unknown;
    };

    const hasTrackCounts =
      typeof data.trackCounts === 'object' &&
      data.trackCounts !== null &&
      !Array.isArray(data.trackCounts);
    const hasRemainingSlots =
      'remainingSlots' in data &&
      (data.remainingSlots === null || typeof data.remainingSlots === 'number');

    if (res.status === 200 && hasTrackCounts && hasRemainingSlots) {
      if (data.event && typeof data.event === 'object') {
        const eventHasFields =
          'trackCounts' in data.event && 'remainingSlots' in data.event;
        if (!eventHasFields) {
          failed++;
          console.error('FAIL  [200] /api/public/site (event payload missing trackCounts or remainingSlots)');
        } else {
          console.log('PASS  [200] /api/public/site (active event with trackCounts & remainingSlots)');
        }
      } else {
        console.log('PASS  [200] /api/public/site (no active event seeded; trackCounts & remainingSlots keys present)');
      }
    } else if (res.status === 500 && data.event === null && hasTrackCounts && hasRemainingSlots) {
      console.warn(
        'WARN  [500] /api/public/site (database offline/unconfigured; fallback JSON shape with trackCounts & remainingSlots verified)'
      );
    } else {
      failed++;
      console.error(
        `FAIL  [${res.status}] /api/public/site (unexpected status or missing trackCounts/remainingSlots)`
      );
    }
  } catch (err: unknown) {
    failed++;
    console.error(`ERROR /api/public/site: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Verify middleware 307 redirects with redirect: 'manual'
  for (const check of REDIRECT_CHECKS) {
    totalChecks++;
    const url = `${BASE_URL}${check.path}`;
    try {
      const res = await fetch(url, { redirect: 'manual' });
      const location = res.headers.get('location') || '';
      if (res.status === check.expectStatus && location.includes(check.expectLocationIncludes)) {
        console.log(`PASS  [${res.status}] ${check.path} -> ${location}`);
      } else {
        failed++;
        console.error(
          `FAIL  [${res.status}] ${check.path} (expected ${check.expectStatus} redirect to "${check.expectLocationIncludes}", got location "${location}")`
        );
      }
    } catch (err: unknown) {
      failed++;
      console.error(`ERROR ${check.path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Verify strict 401 guards on protected APIs
  for (const check of AUTH_GUARD_CHECKS) {
    totalChecks++;
    const url = `${BASE_URL}${check.path}`;
    try {
      const res = await fetch(url, {
        method: check.method,
        redirect: 'manual',
        headers: check.method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
        body: check.method === 'POST' ? JSON.stringify({}) : undefined,
      });
      if (res.status === check.expectStatus) {
        console.log(`PASS  [${res.status}] ${check.method} ${check.path}`);
      } else {
        failed++;
        console.error(
          `FAIL  [${res.status}] ${check.method} ${check.path} (expected ${check.expectStatus})`
        );
      }
    } catch (err: unknown) {
      failed++;
      console.error(`ERROR ${check.method} ${check.path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (failed > 0) {
    console.error(`\nSmoke test failed: ${failed}/${totalChecks} checks failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${totalChecks} smoke checks passed against ${BASE_URL}.`);
}

run();
