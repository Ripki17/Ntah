import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../lib/conversation-policy.js';

test('direct conversation members can pin; outsiders cannot', () => {
  const direct = { type: 'direct', members: ['a', 'b'] };
  assert.equal(policy.canManageConversationPins(direct, 'a'), true);
  assert.equal(policy.canManageConversationPins(direct, 'x'), false);
});

test('group pin permission is limited to owner and admins', () => {
  const group = { type: 'group', ownerId: 'owner', admins: ['admin'], members: ['owner', 'admin', 'member'] };
  assert.equal(policy.canManageConversationPins(group, 'owner'), true);
  assert.equal(policy.canManageConversationPins(group, 'admin'), true);
  assert.equal(policy.canManageConversationPins(group, 'member'), false);
});
