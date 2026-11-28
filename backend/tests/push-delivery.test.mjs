import test from 'node:test';
import assert from 'node:assert/strict';
import push from '../lib/push-delivery.js';

function fixture(extra = {}) {
  let clock = 1_800_000_000_000;
  let saves = 0;
  const db = {
    users: [{ id: 'u1', settings: {} }],
    devices: [],
    pushTokens: [{ id: 't1', userId: 'u1', token: 'x'.repeat(40) }],
    pushQueue: [],
    ...extra
  };
  const runtime = push.createPushDelivery({ db, saveDb: async () => { saves++; }, sendToToken: async () => ({ ok: true }), now: () => clock, maxAttempts: 2 });
  return { db, runtime, advance: ms => { clock += ms; }, saves: () => saves };
}

test('notification preference defaults and category routing', () => {
  const user = { settings: {} };
  assert.equal(push.notificationAllowed(user, { t: 'message' }), true);
  assert.equal(push.notificationAllowed(user, { t: 'call' }), true);
  user.settings.notificationPreferences = { enabled: true, messages: false };
  assert.equal(push.notificationAllowed(user, { t: 'message' }), false);
  assert.equal(push.notificationAllowed(user, { t: 'call' }), true);
});

test('notification preview is removed unless user enables it', () => {
  const user = { settings: { notificationPreferences: { showPreview: false } } };
  const hidden = push.buildPushPayload(user, { t: 'message', name: 'Alice', text: 'secret' });
  assert.equal(hidden.name, 'Pesan baru');
  assert.equal('text' in hidden, false);
  user.settings.notificationPreferences.showPreview = true;
  assert.equal(push.buildPushPayload(user, { name: 'Alice' }).name, 'Alice');
});

test('queue persists, delivers once per token and marks sent', async () => {
  const f = fixture();
  let calls = 0;
  const service = push.createPushDelivery({ db: f.db, saveDb: async () => {}, sendToToken: async () => { calls++; return { ok: true }; } });
  const queued = await service.enqueue('u1', { t: 'message', name: 'Pesan baru' });
  assert.equal(queued.queued, true);
  const first = await service.drain();
  assert.equal(first.processed, 1);
  assert.equal(calls, 1);
  assert.equal(f.db.pushQueue[0].state, 'sent');
  await service.drain();
  assert.equal(calls, 1);
});

test('disabled notification settings do not enqueue', async () => {
  const f = fixture();
  f.db.users[0].settings.notificationPreferences = { enabled: false };
  const result = await f.runtime.enqueue('u1', { t: 'message' });
  assert.deepEqual(result, { queued: false, reason: 'disabled' });
  assert.equal(f.db.pushQueue.length, 0);
});

test('transient provider failures retry with bounded attempts', async () => {
  const f = fixture();
  let attempts = 0;
  const service = push.createPushDelivery({ db: f.db, saveDb: async () => {}, sendToToken: async () => { attempts++; throw new Error('provider_down'); }, now: () => 1_800_000_000_000, maxAttempts: 2 });
  await service.enqueue('u1', { t: 'message' });
  await service.drain();
  assert.equal(f.db.pushQueue[0].state, 'pending');
  f.db.pushQueue[0].nextAttemptAt = 0;
  await service.drain();
  assert.equal(f.db.pushQueue[0].state, 'dead');
  assert.equal(attempts, 2);
});

test('invalid token and revoked device are cleaned up', async () => {
  const db = {
    users: [{ id: 'u1', settings: {} }],
    devices: [{ userId: 'u1', deviceId: 'd1', active: false }],
    pushTokens: [
      { id: 't1', userId: 'u1', deviceId: 'd1', token: 'a'.repeat(40) },
      { id: 't2', userId: 'u1', token: 'b'.repeat(40) }
    ], pushQueue: []
  };
  const service = push.createPushDelivery({ db, saveDb: async () => {}, sendToToken: async () => ({ ok: false, invalidToken: true }) });
  await service.enqueue('u1', { t: 'message' });
  await service.drain();
  assert.deepEqual(db.pushTokens, []);
  assert.equal(db.pushQueue[0].state, 'sent');
});
