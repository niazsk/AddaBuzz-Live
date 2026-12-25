import assert from 'node:assert/strict';
import test from 'node:test';
import { fnv1a32, toAgoraChannel, toAgoraUid } from './agoraIds';

test('toAgoraUid is deterministic and within Agora RTC UID range', () => {
  const uid = toAgoraUid('firebase-user-123');
  assert.equal(uid, toAgoraUid('firebase-user-123'));
  assert.ok(Number.isInteger(uid) && uid >= 1 && uid <= 0xffffffff);
  assert.notEqual(toAgoraUid('firebase-user-123'), toAgoraUid('firebase-user-124'));
  assert.equal(fnv1a32('addabuzz:agora-uid:firebase-user-123'), uid);
});

test('toAgoraChannel preserves valid short room ids and sanitizes long ones', () => {
  assert.equal(toAgoraChannel('room_123'), 'room_123');
  const longId = `room_${'x'.repeat(120)}`;
  const channel = toAgoraChannel(longId);
  assert.ok(channel.length <= 63);
  assert.equal(channel, toAgoraChannel(longId));
  assert.match(channel, /^[A-Za-z0-9 !#$%&()+\-:;<=>?.@[\]^_{}|~,]+$/);
});
