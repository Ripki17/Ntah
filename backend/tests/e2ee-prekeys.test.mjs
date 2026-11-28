import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { authorizePreKeyClaim, claimOneTimePreKey, mergePublishedPreKeys } = require('../lib/e2ee-prekeys.js');

function bundle() { return { deviceId: 'device:alice', oneTimePreKeys: [{ id: 1, publicKey: 'key-1' }, { id: 2, publicKey: 'key-2' }] }; }

test('claim consumes exactly one key and returns the same key for an idempotent retry', () => {
  const row = bundle();
  const first = claimOneTimePreKey(row, { requestId: 'request-0001', requesterDeviceId: 'device:bob' }, () => '2026-01-01T00:00:00.000Z');
  const retry = claimOneTimePreKey(row, { requestId: 'request-0001', requesterDeviceId: 'device:bob' });
  assert.equal(first.ok, true);
  assert.deepEqual(first.oneTimePreKey, { id: 1, publicKey: 'key-1' });
  assert.equal(retry.replayed, true);
  assert.deepEqual(retry.oneTimePreKey, first.oneTimePreKey);
  assert.equal(row.oneTimePreKeys.length, 1);
  assert.deepEqual(row.consumedPreKeyIds, [1]);
});

test('same request id cannot be reused by a different device', () => {
  const row = bundle();
  claimOneTimePreKey(row, { requestId: 'request-0001', requesterDeviceId: 'device:bob' });
  assert.equal(claimOneTimePreKey(row, { requestId: 'request-0001', requesterDeviceId: 'device:mallory' }).error, 'request_id_conflict');
  assert.equal(row.oneTimePreKeys.length, 1);
});

test('claim rejects malformed request IDs, empty pools, and revoked devices', () => {
  const row = bundle();
  assert.equal(claimOneTimePreKey(row, { requestId: 'x' }).status, 400);
  assert.equal(claimOneTimePreKey({ deviceId: 'd', oneTimePreKeys: [] }, { requestId: 'request-0001' }).status, 409);
  assert.equal(claimOneTimePreKey({ ...row, revokedAt: 'today' }, { requestId: 'request-0001' }).status, 404);
});


test('claim authorization requires a registered active requester device', () => {
  const db = { e2eeDevices: [{ userId: 'bob', deviceId: 'device:bob', oneTimePreKeys: [] }] };
  assert.equal(authorizePreKeyClaim(db, { requesterUserId: 'bob', requesterDeviceId: 'device:bob' }).ok, true);
  assert.equal(authorizePreKeyClaim(db, { requesterUserId: 'bob', requesterDeviceId: 'device:missing' }).status, 403);
});

test('claim authorization rate limits all target bundles for one requester device', () => {
  const db = { e2eeDevices: [
    { userId: 'bob', deviceId: 'device:bob' },
    { userId: 'alice', deviceId: 'device:alice', preKeyClaims: Array.from({ length: 30 }, (_, i) => ({ requesterUserId: 'bob', requesterDeviceId: 'device:bob', claimedAt: new Date(100000 + i).toISOString() })) }
  ] };
  const result = authorizePreKeyClaim(db, { requesterUserId: 'bob', requesterDeviceId: 'device:bob' }, 120000);
  assert.equal(result.status, 429);
});


test('republishing a device bundle never resurrects consumed one-time prekeys', () => {
  const prior = { consumedPreKeyIds: [1], preKeyClaims: [{ requestId: 'request-0001' }] };
  const merged = mergePublishedPreKeys(prior, { oneTimePreKeys: [{ id: 1 }, { id: 2 }] });
  assert.deepEqual(merged.oneTimePreKeys, [{ id: 2 }]);
  assert.deepEqual(merged.consumedPreKeyIds, [1]);
  assert.equal(merged.preKeyClaims.length, 1);
});
