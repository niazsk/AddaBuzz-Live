import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiUrl } from './apiBase';

test('apiUrl normalizes relative paths when VITE_API_BASE_URL is unset', () => {
  assert.equal(apiUrl('/api/health'), '/api/health');
  assert.equal(apiUrl('api/media/session-token'), '/api/media/session-token');
});
