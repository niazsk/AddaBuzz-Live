import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STUN_SERVERS,
  TURNIX_ICE_ENDPOINT,
  extractClientIp,
  fetchTurnixIceServers,
  resolveIceServers,
} from './iceServers';

test('extractClientIp prefers forwarded public IP and skips loopback', () => {
  assert.equal(
    extractClientIp({ 'x-forwarded-for': '203.0.113.10, 10.0.0.1' }, '127.0.0.1'),
    '203.0.113.10'
  );
  assert.equal(
    extractClientIp({ 'x-real-ip': '198.51.100.42' }, '127.0.0.1'),
    '198.51.100.42'
  );
  assert.equal(extractClientIp({}, '::ffff:192.0.2.5'), '192.0.2.5');
  assert.equal(extractClientIp({ 'x-forwarded-for': '127.0.0.1' }, '::1'), undefined);
});

test('fetchTurnixIceServers calls Turnix API with Bearer token and X-TURN-CLIENT-IP', async () => {
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;

  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(url);
    capturedInit = init;
    return new Response(
      JSON.stringify({
        iceServers: [
          { urls: ['stun:stun.turnix.io:3478'] },
          {
            urls: ['turn:eu.turnix.io:3478?transport=udp'],
            username: 'u1',
            credential: 'c1',
          },
        ],
        expiresAt: '2026-12-03T02:00:00Z',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const result = await fetchTurnixIceServers({
    apiToken: 'secret-token',
    clientIp: '203.0.113.10',
    roomId: 'room_abc_123',
    fetchImpl: mockFetch,
  });

  assert.equal(capturedUrl, TURNIX_ICE_ENDPOINT);
  assert.equal(capturedInit?.method, 'POST');
  assert.deepEqual(capturedInit?.headers, {
    Authorization: 'Bearer secret-token',
    'Content-Type': 'application/json',
    'X-TURN-CLIENT-IP': '203.0.113.10',
  });
  assert.equal(result.provider, 'turnix');
  assert.equal(result.expiresAt, '2026-12-03T02:00:00Z');
  assert.equal(result.iceServers.length, 2);
});

test('resolveIceServers falls back to static TURN or STUN when Turnix fails', async () => {
  let logged = false;
  const failingFetch = (async () => new Response('rate limited', { status: 429 })) as typeof fetch;

  const withStatic = await resolveIceServers({
    turnixApiToken: 'bad-token',
    turnUrl: 'turn.example.com:3478',
    turnUsername: 'user',
    turnCredential: 'pass',
    fetchImpl: failingFetch,
    onTurnixError: () => {
      logged = true;
    },
  });

  assert.equal(logged, true);
  assert.equal(withStatic.provider, 'static-turn');
  assert.equal(withStatic.iceServers.length, 2);

  const stunOnly = await resolveIceServers({
    fetchImpl: failingFetch,
  });
  assert.equal(stunOnly.provider, 'stun-only');
  assert.deepEqual(stunOnly.iceServers, DEFAULT_STUN_SERVERS);
});
