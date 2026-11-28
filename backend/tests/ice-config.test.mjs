import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import ice from '../lib/ice-config.js';

test('default ICE config advertises STUN only when TURN credentials are absent', () => {
  const result = ice.buildIceServers({}, 'alice', 1000);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].urls, ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']);
});

test('TURN requires temporary credential shared secret of at least 32 characters', () => {
  const without = ice.buildIceServers({ TURN_URLS: 'turn:turn.example.test:3478', TURN_SHARED_SECRET: 'too-short' }, 'alice', 1000);
  assert.equal(without.length, 1);
  const withSecret = ice.buildIceServers({ TURN_URLS: 'turn:turn.example.test:3478,turns:turn.example.test:5349', TURN_SHARED_SECRET: 's'.repeat(32) }, 'alice', 1000);
  assert.equal(withSecret.length, 2);
  assert.equal(withSecret[1].username, '4600:alice');
  assert.equal(withSecret[1].credential, crypto.createHmac('sha1', 's'.repeat(32)).update('4600:alice').digest('base64'));
});

test('TURN expiry is bounded and credentials are user-specific', () => {
  const env = { TURN_URLS: 'turn:relay.example.test', TURN_SHARED_SECRET: 's'.repeat(40), TURN_TTL_SECONDS: '999999' };
  const a = ice.buildIceServers(env, 'alice', 2000)[1];
  const b = ice.buildIceServers(env, 'bob', 2000)[1];
  assert.equal(a.username, '88400:alice');
  assert.notEqual(a.credential, b.credential);
});

test('only valid STUN/TURN URI schemes survive input normalization', () => {
  assert.deepEqual(ice.splitUrls('stun:a.test, https://bad.test, turns:b.test:5349,foo:c'), ['stun:a.test', 'turns:b.test:5349']);
});
