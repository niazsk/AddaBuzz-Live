import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiUrl, liveApiUrl } from './apiBase';

test('apiUrl normalizes relative paths when VITE_API_BASE_URL is unset', () => {
  assert.equal(apiUrl('/api/health'), '/api/health');
  assert.equal(apiUrl('api/media/session-token'), '/api/media/session-token');
});

test('liveApiUrl normalizes relative paths when no live base is configured', () => {
  assert.equal(liveApiUrl('/api/dm/events'), '/api/dm/events');
  assert.equal(liveApiUrl('api/golden-flower/events'), '/api/golden-flower/events');
});
