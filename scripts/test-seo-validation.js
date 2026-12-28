const fs = require('fs');
const path = require('path');

function runValidation() {
  console.log('=== TECHNICAL SEO AUDIT & VALIDATION REPORT ===\n');

  let failures = 0;
  function assertCheck(condition, label) {
    if (!condition) {
      failures += 1;
      console.error(`   [FAIL] ${label}`);
    } else {
      console.log(`   [PASS] ${label}`);
    }
  }

  // 1. Dynamic app/robots.ts check
  const robotsTsPath = path.join(__dirname, '..', 'app', 'robots.ts');
  if (fs.existsSync(robotsTsPath)) {
    const robots = fs.readFileSync(robotsTsPath, 'utf8');
    console.log('1. Checking app/robots.ts:');
    assertCheck(robots.includes("userAgent: '*'"), "userAgent: '*' configured");
    assertCheck(robots.includes("allow: '/'"), "allow: '/' configured");
    assertCheck(robots.includes("'/admin'") || robots.includes("'/admin/'"), 'Disallow admin routes configured');
    assertCheck(robots.includes('/sitemap.xml'), 'Sitemap directive present');
  } else {
    failures += 1;
    console.error('1. [FAIL] app/robots.ts missing');
  }

  // 2. Dynamic app/sitemap.ts check
  const sitemapTsPath = path.join(__dirname, '..', 'app', 'sitemap.ts');
  if (fs.existsSync(sitemapTsPath)) {
    const sitemap = fs.readFileSync(sitemapTsPath, 'utf8');
    console.log('\n2. Checking app/sitemap.ts:');
    assertCheck(sitemap.includes('export default async function sitemap'), 'Dynamic sitemap export present');
    assertCheck(sitemap.includes('/register'), 'Includes /register');
    assertCheck(sitemap.includes('/certificate'), 'Includes /certificate');
    assertCheck(sitemap.includes('/find-registration'), 'Includes /find-registration');
    assertCheck(sitemap.includes('/live'), 'Includes /live');
    assertCheck(sitemap.includes('/results'), 'Includes /results');
    assertCheck(sitemap.includes('/tracks/'), 'Includes dynamic /tracks/ entries');
  } else {
    failures += 1;
    console.error('\n2. [FAIL] app/sitemap.ts missing');
  }

  // 3. GSC HTML Verification file
  const gscHtmlPath = path.join(__dirname, '..', 'public', 'googleaa3aca20d0729753.html');
  console.log('\n3. Checking GSC HTML verification file:');
  assertCheck(fs.existsSync(gscHtmlPath), 'public/googleaa3aca20d0729753.html exists');

  // 4. Icons and Manifest
  const icons = [
    'favicon.ico',
    'favicon-32x32.png',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
    'og-image.png',
    'site.webmanifest',
    '404.html',
  ];
  console.log('\n4. Checking Visual SEO & PWA assets:');
  icons.forEach((icon) => {
    const p = path.join(__dirname, '..', 'public', icon);
    const exists = fs.existsSync(p);
    const size = exists ? fs.statSync(p).size : 0;
    assertCheck(exists && size > 0, `${icon} (${size} bytes)`);
  });

  // 5. Check lib/seo.ts exports and structured data
  const seoTsPath = path.join(__dirname, '..', 'lib', 'seo.ts');
  console.log('\n5. Checking Structured Data (JSON-LD) in lib/seo.ts:');
  if (fs.existsSync(seoTsPath)) {
    const seoContent = fs.readFileSync(seoTsPath, 'utf8');
    assertCheck(seoContent.includes('@graph'), 'Schema Graph present');
    assertCheck(seoContent.includes('WebSite'), 'Schema.org/WebSite present');
    assertCheck(seoContent.includes('Organization'), 'Schema.org/Organization present');
    assertCheck(seoContent.includes('Hackathon'), 'Schema.org/Hackathon present');
    assertCheck(seoContent.includes('FAQPage'), 'Schema.org/FAQPage present');
    assertCheck(seoContent.includes('BreadcrumbList'), 'Schema.org/BreadcrumbList present');
  } else {
    failures += 1;
    console.error('   [FAIL] lib/seo.ts missing');
  }

  // 6. Check DNS prefetch in app/layout.tsx
  const layoutPath = path.join(__dirname, '..', 'app', 'layout.tsx');
  console.log('\n6. Checking Core Web Vitals & Network Handshake:');
  if (fs.existsSync(layoutPath)) {
    const layoutContent = fs.readFileSync(layoutPath, 'utf8');
    assertCheck(layoutContent.includes('rel="dns-prefetch"'), 'DNS prefetch configured in app/layout.tsx');
  } else {
    failures += 1;
    console.error('   [FAIL] app/layout.tsx missing');
  }

  // 7. Check Sub-route Breadcrumbs
  console.log('\n7. Checking Sub-Route Breadcrumb Structured Data:');
  const subLayouts = [
    ['app/register/layout.tsx', path.join(__dirname, '..', 'app', 'register', 'layout.tsx')],
    ['app/find-registration/layout.tsx', path.join(__dirname, '..', 'app', 'find-registration', 'layout.tsx')],
    ['app/live/layout.tsx', path.join(__dirname, '..', 'app', 'live', 'layout.tsx')],
  ];
  for (const [label, filePath] of subLayouts) {
    const ok =
      fs.existsSync(filePath) &&
      fs.readFileSync(filePath, 'utf8').includes('generateBreadcrumbJsonLd');
    assertCheck(ok, `${label} includes generateBreadcrumbJsonLd`);
  }

  if (failures > 0) {
    console.error(`\n=== SEO VALIDATION FAILED (${failures} check(s) failed) ===`);
    process.exit(1);
  }

  console.log('\n=== ALL TECHNICAL SEO CHECKS PASSED ===');
}

runValidation();
