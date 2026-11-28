import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../lib/story-policy.js';

const db = { contacts: [{ ownerId: 'owner', contactUserId: 'friend' }] };

test('story audiences normalize and deduplicate selected recipients', () => {
  assert.deepEqual(policy.normalizeStoryAudience('selected', ['a', 'a', '', 'b']), {
    mode: 'selected', allowedUserIds: ['a', 'b']
  });
  assert.equal(policy.normalizeStoryAudience('not-a-mode').mode, 'everyone');
});

test('story audience supports everyone, contacts, selected, and owner-only', () => {
  const blocked = () => false;
  assert.equal(policy.canViewStory('stranger', { userId: 'owner' }, db, blocked), true);
  assert.equal(policy.canViewStory('friend', { userId: 'owner', audience: { mode: 'contacts' } }, db, blocked), true);
  assert.equal(policy.canViewStory('stranger', { userId: 'owner', audience: { mode: 'contacts' } }, db, blocked), false);
  assert.equal(policy.canViewStory('friend', { userId: 'owner', audience: { mode: 'selected', allowedUserIds: ['friend'] } }, db, blocked), true);
  assert.equal(policy.canViewStory('friend', { userId: 'owner', audience: { mode: 'only_me' } }, db, blocked), false);
  assert.equal(policy.canViewStory('owner', { userId: 'owner', audience: { mode: 'only_me' } }, db, blocked), true);
});

test('blocked users cannot see a story even when its audience is everyone', () => {
  assert.equal(policy.canViewStory('blocked', { userId: 'owner' }, db, (owner, viewer) => owner === 'owner' && viewer === 'blocked'), false);
});
