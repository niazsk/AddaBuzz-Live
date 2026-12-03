import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { extractBearerToken, verifyFirebaseIdToken } from './firebaseIdToken';

function b64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

function signToken(
  payload: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'RS256', kid: 'kid_1' }
): string {
  const h = b64Url(JSON.stringify(header));
  const p = b64Url(JSON.stringify(payload));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${h}.${p}`);
  signer.end();
  const sig = signer.sign(privateKey);
  return `${h}.${p}.${b64Url(sig)}`;
}

test('extractBearerToken parses Bearer header cleanly', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('bearer  xyz '), 'xyz');
  assert.equal(extractBearerToken('Basic abc'), null);
  assert.equal(extractBearerToken(undefined), null);
});

test('verifyFirebaseIdToken accepts valid RS256 token and extracts uid', async () => {
  const now = 1_700_000_000;
  const token = signToken({
    aud: 'addabuzz-live-usa',
    iss: 'https://securetoken.google.com/addabuzz-live-usa',
    sub: 'user_123',
    email: 'test@example.com',
    iat: now - 10,
    exp: now + 3600,
  });

  const user = await verifyFirebaseIdToken(token, {
    projectId: 'addabuzz-live-usa',
    nowSeconds: now,
    certs: { kid_1: publicPem },
  });

  assert.deepEqual(user, { uid: 'user_123', email: 'test@example.com' });
});

test('verifyFirebaseIdToken rejects expired, wrong-audience, and tampered tokens', async () => {
  const now = 1_700_000_000;
  const expired = signToken({
    aud: 'addabuzz-live-usa',
    iss: 'https://securetoken.google.com/addabuzz-live-usa',
    sub: 'user_123',
    iat: now - 4000,
    exp: now - 1,
  });
  await assert.rejects(
    () =>
      verifyFirebaseIdToken(expired, {
        projectId: 'addabuzz-live-usa',
        nowSeconds: now,
        certs: { kid_1: publicPem },
      }),
    /expired/
  );

  const wrongAud = signToken({
    aud: 'other-project',
    iss: 'https://securetoken.google.com/addabuzz-live-usa',
    sub: 'user_123',
    iat: now - 10,
    exp: now + 3600,
  });
  await assert.rejects(
    () =>
      verifyFirebaseIdToken(wrongAud, {
        projectId: 'addabuzz-live-usa',
        nowSeconds: now,
        certs: { kid_1: publicPem },
      }),
    /audience/
  );

  const valid = signToken({
    aud: 'addabuzz-live-usa',
    iss: 'https://securetoken.google.com/addabuzz-live-usa',
    sub: 'user_123',
    iat: now - 10,
    exp: now + 3600,
  });
  const tampered = valid.slice(0, -4) + 'AAAA';
  await assert.rejects(
    () =>
      verifyFirebaseIdToken(tampered, {
        projectId: 'addabuzz-live-usa',
        nowSeconds: now,
        certs: { kid_1: publicPem },
      }),
    /signature/
  );
});
