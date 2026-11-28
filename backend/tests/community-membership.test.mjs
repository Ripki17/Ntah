import test from 'node:test';
import assert from 'node:assert/strict';
import membership from '../lib/community-membership.js';

const makeId = prefix => `${prefix}${Math.random().toString(36).slice(2)}`;
const now = () => '2026-11-25T00:00:00.000Z';

test('membership request is idempotent while pending and does not add a member', () => {
  const db = { workspaceMembershipRequests: [] };
  const ws = { id: 'ws1', members: [], roles: [{ id: 'everyone', name: '@everyone' }] };
  const first = membership.requestMembership(ws, 'user1', db, makeId, now);
  const second = membership.requestMembership(ws, 'user1', db, makeId, now);
  assert.equal(first.status, 'pending');
  assert.equal(second.request.id, first.request.id);
  assert.equal(db.workspaceMembershipRequests.length, 1);
  assert.equal(ws.members.length, 0);
});

test('approved membership request adds exactly one member with base role', () => {
  const db = { workspaceMembershipRequests: [] };
  const ws = { id: 'ws1', members: [], roles: [{ id: 'everyone', name: '@everyone' }] };
  const { request } = membership.requestMembership(ws, 'user1', db, makeId, now);
  assert.equal(membership.decideMembership(ws, request, 'admin', 'approve', db, now).status, 'approved');
  assert.deepEqual(ws.members, [{ userId: 'user1', roleIds: ['everyone'], joinedAt: now() }]);
  assert.equal(membership.decideMembership(ws, request, 'admin', 'approve', db, now), null);
});

test('rejected membership request never adds a member', () => {
  const db = { workspaceMembershipRequests: [] };
  const ws = { id: 'ws1', members: [], roles: [] };
  const { request } = membership.requestMembership(ws, 'user1', db, makeId, now);
  membership.decideMembership(ws, request, 'admin', 'reject', db, now);
  assert.equal(request.status, 'rejected');
  assert.equal(ws.members.length, 0);
});
