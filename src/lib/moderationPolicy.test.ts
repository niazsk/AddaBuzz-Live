import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectProfanity, assertCleanText } from './profanity';
import {
  GAME_WIN_LIMIT,
  GAME_WIN_WINDOW_MS,
  gameWinLimitStatus,
  isGameWinKey,
  sumRecentGameWins,
} from './gameWinLimit';

test('profanity detector catches English, Bangla and romanized abuse', () => {
  assert.equal(detectProfanity('hello friend').flagged, false);
  assert.equal(detectProfanity('classic assassin').flagged, false);
  assert.equal(detectProfanity('you are a bitch').flagged, true);
  assert.equal(detectProfanity('f u c k this').flagged, true);
  assert.equal(detectProfanity('fuuuck').flagged, true);
  assert.equal(detectProfanity('sha*la madarchod').flagged, true);
  assert.equal(detectProfanity('তুই একটা খানকি').flagged, true);
  assert.equal(detectProfanity('chutiya khanki').flagged, true);
});

test('assertCleanText throws on abuse and passes clean text', () => {
  assert.throws(() => assertCleanText('you bastard'), /abusive/i);
  assert.doesNotThrow(() => assertCleanText('good morning'));
});

test('game win keys are recognised', () => {
  assert.equal(isGameWinKey('fm-w-abc'), true);
  assert.equal(isGameWinKey('gf-w-abc'), true);
  assert.equal(isGameWinKey('gift_abc'), false);
  assert.equal(isGameWinKey('fm-r-abc'), false);
});

test('24h game win window sums only recent wins', () => {
  const now = 1_700_000_000_000;
  const entries = [
    { amount: 2_000_000, createdAtMs: now - 1000 },
    { amount: 1_500_000, createdAtMs: now - 12 * 60 * 60 * 1000 },
    { amount: 9_000_000, createdAtMs: now - GAME_WIN_WINDOW_MS - 1 },
  ];
  assert.equal(sumRecentGameWins(entries, now), 3_500_000);
});

test('game play locks at 50L within 24h and unlocks after the window', () => {
  const now = 1_700_000_000_000;
  const below = gameWinLimitStatus([{ amount: 4_999_999, createdAtMs: now - 1000 }], now);
  assert.equal(below.locked, false);
  assert.equal(below.remaining, 1);

  const atLimit = gameWinLimitStatus(
    [
      { amount: 3_000_000, createdAtMs: now - 1000 },
      { amount: 2_000_000, createdAtMs: now - 5000 },
    ],
    now
  );
  assert.equal(GAME_WIN_LIMIT, 5_000_000);
  assert.equal(atLimit.locked, true);
  assert.equal(atLimit.wonInWindow, 5_000_000);
  assert.ok(atLimit.unlocksAtMs > now);

  const after = gameWinLimitStatus(
    [{ amount: 5_000_000, createdAtMs: now - GAME_WIN_WINDOW_MS - 1 }],
    now
  );
  assert.equal(after.locked, false);
});
