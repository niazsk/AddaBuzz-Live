import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeFields,
  isSyncableUserDoc,
  mapFirestoreUserToRow,
  rowToPublicProfile,
  type FirestoreUserDoc,
} from './firestoreUsers';

test('decodeFields converts Firestore typed values', () => {
  const decoded = decodeFields({
    uid: { stringValue: 'u1' },
    count: { integerValue: '42' },
    ratio: { doubleValue: 1.5 },
    active: { booleanValue: true },
    seen: { timestampValue: '2026-12-10T10:00:00.000Z' },
    missing: { nullValue: null },
    frames: { arrayValue: { values: [{ stringValue: 'a' }, { stringValue: 'b' }] } },
  });
  assert.equal(decoded.uid, 'u1');
  assert.equal(decoded.count, 42);
  assert.equal(decoded.ratio, 1.5);
  assert.equal(decoded.active, true);
  assert.equal(decoded.seen, '2026-12-10T10:00:00.000Z');
  assert.equal(decoded.missing, null);
  assert.deepEqual(decoded.frames, ['a', 'b']);
});

function doc(overrides: Record<string, unknown> = {}): FirestoreUserDoc {
  return {
    uid: 'u1',
    updateTime: '2026-12-10T10:00:00.000Z',
    data: {
      uid: 'u1',
      platformId: '112301',
      username: 'Test_User',
      displayName: 'Test User',
      bio: 'hi',
      country: 'Bangladesh',
      gender: 'Female',
      accountType: 'AGENT',
      avatarColor: '#123456',
      coverGradient: 'linear-gradient(...)',
      followersCount: 7,
      followingCount: 3,
      visitorsCount: 11,
      isOnline: true,
      showPresence: true,
      lastActiveLabel: 'Online',
      isNewCreator: true,
      isSuspended: false,
      isHost: true,
      superAgentUid: 'sp1',
      hostAgencyUid: 'sp1',
      frameId: 'none',
      nameFrameId: 'none',
      ownedFrameIds: ['none', 'art'],
      ownedNameFrameIds: ['none'],
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-10T09:00:00.000Z',
      ...overrides,
    },
  };
}

test('mapFirestoreUserToRow maps and normalises a profile', () => {
  const row = mapFirestoreUserToRow(doc());
  assert.equal(row.uid, 'u1');
  assert.equal(row.platform_id, '112301');
  assert.equal(row.username, 'test_user');
  assert.equal(row.account_type, 'AGENT');
  assert.equal(row.followers_count, 7);
  assert.equal(row.visitors_count, 11);
  assert.equal(row.is_host, true);
  assert.deepEqual(row.owned_frame_ids, ['none', 'art']);
  assert.equal(row.firestore_updated_at, '2026-12-10T10:00:00.000Z');
  assert.equal(row.created_at, '2026-12-01T10:00:00.000Z');
});

test('mapFirestoreUserToRow rejects unknown role/gender values', () => {
  const row = mapFirestoreUserToRow(doc({ accountType: 'SUPERADMIN', gender: 'X' }));
  assert.equal(row.account_type, 'USER');
  assert.equal(row.gender, 'Prefer not to say');
});

test('isSyncableUserDoc requires platformId and username', () => {
  assert.equal(isSyncableUserDoc(doc()), true);
  assert.equal(isSyncableUserDoc(doc({ platformId: '' })), false);
  assert.equal(isSyncableUserDoc(doc({ username: '   ' })), false);
  assert.equal(isSyncableUserDoc(null), false);
});

test('rowToPublicProfile never exposes private columns', () => {
  const row = mapFirestoreUserToRow(doc());
  const profile = rowToPublicProfile(row) as Record<string, unknown>;
  assert.equal(profile.platformId, '112301');
  assert.equal(profile.accountType, 'AGENT');
  assert.equal('email' in profile, false);
  assert.equal('synced_at' in profile, false);
  assert.equal('firestore_updated_at' in profile, false);
});
