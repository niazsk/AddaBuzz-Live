import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FixedWindowRateLimiter, SECURITY_HEADERS } from './rateLimit';

test('FixedWindowRateLimiter allows requests up to max and resets after window', () => {
  const limiter = new FixedWindowRateLimiter(3, 1000);
  const t0 = 10_000;

  const r1 = limiter.check('1.2.3.4', t0);
  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 2);

  const r2 = limiter.check('1.2.3.4', t0 + 100);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 1);

  const r3 = limiter.check('1.2.3.4', t0 + 200);
  assert.equal(r3.allowed, true);
  assert.equal(r3.remaining, 0);

  const blocked = limiter.check('1.2.3.4', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // Separate client key is unaffected
  const other = limiter.check('5.6.7.8', t0 + 300);
  assert.equal(other.allowed, true);

  // Window resets after 1000ms
  const reset = limiter.check('1.2.3.4', t0 + 1000);
  assert.equal(reset.allowed, true);
  assert.equal(reset.remaining, 2);
});

test('SECURITY_HEADERS includes core hardening headers', () => {
  assert.equal(SECURITY_HEADERS['X-Content-Type-Options'], 'nosniff');
  assert.equal(SECURITY_HEADERS['X-Frame-Options'], 'SAMEORIGIN');
  assert.ok(SECURITY_HEADERS['Permissions-Policy'].includes('camera=(self)'));
});
