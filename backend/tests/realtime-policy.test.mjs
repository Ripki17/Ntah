import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../lib/realtime-policy.js';

const { privacyMode, buildPresenceEvent, canSendTyping, createTypingThrottle } = policy;

test('privacy modes normalize boolean and enum values safely', () => {
  assert.equal(privacyMode(false), 'nobody');
  assert.equal(privacyMode(true), 'everyone');
  assert.equal(privacyMode('contacts'), 'contacts');
  assert.equal(privacyMode('invalid'), 'everyone');
});

test('presence independently hides online state and last seen', () => {
  const db = { contacts: [{ ownerId: 'alice', contactUserId: 'bob' }] };
  const alice = { id: 'alice', settings: { onlineStatus: 'contacts', lastSeen: 'nobody' }, nativeSeen: 123 };
  assert.deepEqual(buildPresenceEvent(alice, 'bob', true, db), {
    t: 'presence', id: 'alice', online: true, hiddenOnline: false, hiddenSeen: true
  });
  assert.deepEqual(buildPresenceEvent(alice, 'carol', true, db), {
    t: 'presence', id: 'alice', online: null, hiddenOnline: true, hiddenSeen: true
  });
});

test('typing indicator preference applies to sender and recipient', () => {
  assert.equal(canSendTyping({ settings: {} }, { settings: {} }), true);
  assert.equal(canSendTyping({ settings: { typingIndicators: false } }, { settings: {} }), false);
  assert.equal(canSendTyping({ settings: {} }, { settings: { typingIndicators: false } }), false);
});

test('typing throttle permits bounded updates and a final stop event', () => {
  const gate = createTypingThrottle({ minIntervalMs: 250 });
  assert.equal(gate.allow('alice', 'chat1', true, 1000), true);
  assert.equal(gate.allow('alice', 'chat1', true, 1100), false);
  assert.equal(gate.allow('alice', 'chat1', true, 1300), true);
  assert.equal(gate.allow('alice', 'chat1', false, 1350), true);
  assert.equal(gate.allow('alice', 'chat1', false, 1400), false);
});
