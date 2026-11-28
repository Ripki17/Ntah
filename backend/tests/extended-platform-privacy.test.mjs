import test from 'node:test';
import assert from 'node:assert/strict';
import routes from '../lib/extended-platform-routes.js';
const { eventVisible, safePublicProfile } = routes;

test('community event visibility respects public, workspace and conversation membership', () => {
  const db = { workspaces: [{ id: 'ws1', members: [{ userId: 'u1' }] }] };
  const inConversation = (userId, conversationId) => userId === 'u1' && conversationId === 'cv1' ? { id: 'cv1' } : null;
  assert.equal(eventVisible({ visibility: 'public' }, 'stranger', db, inConversation), true);
  assert.equal(eventVisible({ workspaceId: 'ws1' }, 'u1', db, inConversation), true);
  assert.equal(eventVisible({ workspaceId: 'ws1' }, 'u2', db, inConversation), false);
  assert.equal(eventVisible({ conversationId: 'cv1' }, 'u1', db, inConversation), true);
  assert.equal(eventVisible({ conversationId: 'cv1' }, 'u2', db, inConversation), false);
});

test('public profile serializer omits account secrets and honors hidden profile state', () => {
  const user = { id: 'u1', username: 'rka', publicHandle: 'rka.dev', displayName: 'RKA', bio: 'hello', email: 'secret@example.test', passwordHash: 'secret', nativeToken: 'secret', publicProfileVisible: true };
  const profile = safePublicProfile(user);
  assert.equal(profile.handle, 'rka.dev');
  assert.equal(profile.displayName, 'RKA');
  assert.equal('email' in profile, false);
  assert.equal('passwordHash' in profile, false);
  assert.equal('nativeToken' in profile, false);
  assert.equal(safePublicProfile({ ...user, publicProfileVisible: false }), null);
});
