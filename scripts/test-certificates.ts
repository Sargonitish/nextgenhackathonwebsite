import assert from 'node:assert/strict';
import {
  allocateNextCertId,
  generateCertVerifyToken,
  getCertVerifySecret,
  isMemberEligibleForCertificate,
  sanitizeCsvCell,
  signDownloadProof,
  verifyCertToken,
  verifyDownloadProof,
} from '../lib/certificate';
import { isAllowedRasterImageBuffer } from '../lib/imageValidation';

async function runUnitChecks() {
  console.log('1. Testing dedicated CERT_VERIFY_SECRET & fail-closed prod guard...');
  const origNodeEnv = process.env.NODE_ENV;
  const origCertSecret = process.env.CERT_VERIFY_SECRET;
  const origJwtSecret = process.env.JWT_SECRET;

  try {
    delete process.env.CERT_VERIFY_SECRET;
    process.env.JWT_SECRET = 'jwt-secret-should-never-be-used-as-fallback';
    (process.env as any).NODE_ENV = 'production';
    assert.throws(() => getCertVerifySecret(), /CERT_VERIFY_SECRET/);
  } finally {
    (process.env as any).NODE_ENV = origNodeEnv;
    if (origCertSecret !== undefined) process.env.CERT_VERIFY_SECRET = origCertSecret;
    else delete process.env.CERT_VERIFY_SECRET;
    if (origJwtSecret !== undefined) process.env.JWT_SECRET = origJwtSecret;
    else delete process.env.JWT_SECRET;
  }

  console.log('2. Testing 128-bit HMAC verifyToken & RangeError length guard...');
  process.env.CERT_VERIFY_SECRET = 'test-cert-verify-secret-minimum-32-chars';
  const token = generateCertVerifyToken('evt-1', 'HACKX-CERT-000001', 'Alice@Example.com');
  assert.equal(token.length, 32);
  assert.match(token, /^[0-9a-f]{32}$/);
  assert.equal(
    verifyCertToken('evt-1', 'HACKX-CERT-000001', 'alice@example.com', token),
    true
  );
  // Malformed / wrong-length tokens must return false without throwing RangeError
  assert.equal(verifyCertToken('evt-1', 'HACKX-CERT-000001', 'alice@example.com', 'short'), false);
  assert.equal(verifyCertToken('evt-1', 'HACKX-CERT-000001', 'alice@example.com', 'z'.repeat(32)), false);
  assert.equal(verifyCertToken('evt-1', 'HACKX-CERT-000001', 'alice@example.com', null), false);
  assert.equal(verifyCertToken('evt-2', 'HACKX-CERT-000001', 'alice@example.com', token), false);

  console.log('3. Testing downloadProof signing & verification...');
  const dlProof = signDownloadProof('HACKX-CERT-000001', 'Alice@Example.com');
  assert.equal(verifyDownloadProof('HACKX-CERT-000001', 'alice@example.com', dlProof), true);
  assert.equal(verifyDownloadProof('HACKX-CERT-000001', 'bob@example.com', dlProof), false);
  assert.equal(verifyDownloadProof('HACKX-CERT-000001', 'alice@example.com', 'bad.proof'), false);

  console.log('4. Testing eligibility rules...');
  assert.equal(
    isMemberEligibleForCertificate({ checkedIn: true, paymentStatus: 'free' }, { present: true }, 'checked_in_members'),
    true
  );
  assert.equal(
    isMemberEligibleForCertificate({ checkedIn: true, paymentStatus: 'free' }, { present: false }, 'checked_in_members'),
    false
  );
  assert.equal(
    isMemberEligibleForCertificate({ checkedIn: true, paymentStatus: 'pending' }, { present: true }, 'checked_in_members'),
    false
  );
  assert.equal(
    isMemberEligibleForCertificate({ checkedIn: true, paymentStatus: 'verified' }, { present: false }, 'checked_in_teams'),
    true
  );
  assert.equal(
    isMemberEligibleForCertificate({ checkedIn: false, paymentStatus: 'free' }, { present: false }, 'verified_teams'),
    true
  );

  console.log('5. Testing CSV formula injection sanitization...');
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(sanitizeCsvCell('+1234'), '"\'+1234"');
  assert.equal(sanitizeCsvCell('@evil'), '"\'@evil"');
  assert.equal(sanitizeCsvCell('Aarav Sharma'), '"Aarav Sharma"');

  console.log('6. Testing SVG block & raster image magic-byte validation...');
  const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  assert.equal(isAllowedRasterImageBuffer(svgBuf, 'image/svg+xml'), false);
  assert.equal(isAllowedRasterImageBuffer(svgBuf, 'image/png'), false);
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal(isAllowedRasterImageBuffer(pngHeader, 'image/png'), true);

  if (process.env.DATABASE_URL) {
    console.log('7. Testing 10-way concurrent allocateNextCertId against DB...');
    const ids = await Promise.all(
      Array.from({ length: 10 }, () => allocateNextCertId('TESTCERT'))
    );
    const uniqueIds = new Set(ids);
    assert.equal(uniqueIds.size, 10, `Expected 10 unique certIds, got ${ids.join(', ')}`);
  } else {
    console.log('7. Skipping DB concurrency check (DATABASE_URL not set).');
  }

  console.log('ALL CERTIFICATE UNIT CHECKS PASSED.');
}

runUnitChecks().catch((err) => {
  console.error('Certificate test failed:', err);
  process.exit(1);
});
