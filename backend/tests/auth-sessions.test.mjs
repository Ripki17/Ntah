import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createAuthSession, findAuthSession, isAuthSessionActive, publicAuthSession, revokeAllAuthSessions, revokeAuthSession, MAX_ACTIVE_SESSIONS } = require('../lib/auth-sessions.js');

test('session binds to account and has bounded expiry and sanitized device metadata', () => {
  const db = {};
  const session = createAuthSession(db, { userId: 'u1', deviceId: 'android:123', deviceName: ' Pixel\n8 ', platform: 'ANDROID', userAgent: 'Agent\u0000' }, { now: 1000, id: 'ses_a' });
  assert.equal(session.userId, 'u1');
  assert.equal(session.deviceId, 'android:123');
  assert.equal(session.deviceName, 'Pixel 8');
  assert.equal(session.platform, 'android');
  assert.equal(Date.parse(session.expiresAt), 1000 + 7 * 86400000);
  assert.equal(findAuthSession(db, 'u2', 'ses_a', 1001), null);
  assert.equal(findAuthSession(db, 'u1', 'ses_a', 1001).id, 'ses_a');
});

test('revocation blocks subsequent authentication and is idempotent', () => {
  const db = {};
  createAuthSession(db, { userId: 'u1' }, { now: 1000, id: 'ses_a' });
  assert.equal(revokeAuthSession(db, 'u1', 'ses_a', 2000), true);
  assert.equal(revokeAuthSession(db, 'u1', 'ses_a', 3000), false);
  assert.equal(isAuthSessionActive(db.sessions[0], 4000), false);
  assert.equal(findAuthSession(db, 'u1', 'ses_a', 4000), null);
});

test('account-wide revoke affects every active session but not another account', () => {
  const db = {};
  createAuthSession(db, { userId: 'u1' }, { now: 1000, id: 'a' });
  createAuthSession(db, { userId: 'u1' }, { now: 1000, id: 'b' });
  createAuthSession(db, { userId: 'u2' }, { now: 1000, id: 'c' });
  assert.equal(revokeAllAuthSessions(db, 'u1', 5000), 2);
  assert.equal(findAuthSession(db, 'u2', 'c', 5001).id, 'c');
});

test('session cap revokes the least recently active session', () => {
  const db = {};
  for (let i = 0; i < MAX_ACTIVE_SESSIONS; i++) createAuthSession(db, { userId: 'u1', deviceName: `d${i}` }, { now: 1000 + i * 10, id: `s${i}` });
  db.sessions[0].lastSeenAt = new Date(1).toISOString();
  const next = createAuthSession(db, { userId: 'u1' }, { now: 5000, id: 'new' });
  assert.equal(next.id, 'new');
  assert.equal(isAuthSessionActive(db.sessions.find(s => s.id === 's0'), 5001), false);
  assert.equal(db.sessions.filter(s => s.userId === 'u1' && isAuthSessionActive(s, 5001)).length, MAX_ACTIVE_SESSIONS);
});

test('public session representation never exposes user agent or account internals', () => {
  const session = { id: 's1', userId: 'u1', deviceId: 'd1', deviceName: 'Phone', platform: 'android', userAgent: 'secret agent', createdAt: 'a', lastSeenAt: 'b', expiresAt: 'c' };
  const out = publicAuthSession(session, 's1');
  assert.equal(out.current, true);
  assert.equal('userAgent' in out, false);
  assert.equal('userId' in out, false);
});
