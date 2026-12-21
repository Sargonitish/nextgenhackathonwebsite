/**
 * Lightweight smoke tests for public routes & SEO endpoints.
 * Usage: BASE_URL=http://localhost:3000 pnpm run smoke
 */
const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

interface Check {
  path: string;
  expectStatus: number[];
  expectText?: string;
}

const CHECKS: Check[] = [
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

async function run() {
  let failed = 0;
  for (const check of CHECKS) {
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
    } catch (err: any) {
      failed++;
      console.error(`ERROR ${check.path}: ${err?.message || err}`);
    }
  }

  if (failed > 0) {
    console.error(`\nSmoke test failed: ${failed}/${CHECKS.length} checks failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${CHECKS.length} smoke checks passed against ${BASE_URL}.`);
}

run();
