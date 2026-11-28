import test from 'node:test';
import assert from 'node:assert/strict';
import parity from '../lib/parity-routes.js';

const { normalizePermissions, hasWorkspacePermission, normalizePoll, ROLE_PERMISSIONS } = parity;

test('permission normalizer allows only known distinct permissions', () => {
  assert.deepEqual(normalizePermissions(['viewChannel', 'viewChannel', 'manageWorkspace', 'root']), ['viewChannel', 'manageWorkspace']);
  assert.equal(ROLE_PERMISSIONS.includes('sendMessages'), true);
});

test('workspace permission requires membership and respects channel deny/allow overrides', () => {
  const workspace = {
    ownerId: 'owner',
    roles: [
      { id: 'everyone', permissions: ['viewChannel', 'sendMessages'] },
      { id: 'mod', permissions: ['manageMessages'] }
    ],
    members: [
      { userId: 'owner', roleIds: ['everyone'] },
      { userId: 'user', roleIds: ['everyone', 'mod'] }
    ]
  };
  assert.equal(hasWorkspacePermission(workspace, 'outsider', 'viewChannel'), false);
  assert.equal(hasWorkspacePermission(workspace, 'owner', 'manageWorkspace'), true);
  assert.equal(hasWorkspacePermission(workspace, 'user', 'manageMessages'), true);
  assert.equal(hasWorkspacePermission(workspace, 'user', 'sendMessages', { permissionOverwrites: [{ type: 'member', id: 'user', deny: ['sendMessages'], allow: [] }] }), false);
  assert.equal(hasWorkspacePermission(workspace, 'user', 'sendMessages', { permissionOverwrites: [{ type: 'member', id: 'user', deny: ['sendMessages'], allow: ['sendMessages'] }] }), true);
});

test('poll normalization rejects malformed polls and clamps unique options', () => {
  assert.equal(normalizePoll({ question: 'Pick one', options: ['A'] }), null);
  const poll = normalizePoll({ question: '  Pick one  ', options: ['A', 'B', 'A', '', 'C'], multiSelect: true });
  assert.equal(poll.question, 'Pick one');
  assert.deepEqual(poll.options, ['A', 'B', 'C']);
  assert.equal(poll.multiSelect, true);
  assert.deepEqual(poll.votes, {});
});

test('anonymous poll response exposes counts but not voter identities', () => {
  const poll = { question: 'Q?', options: ['A','B'], anonymous: true, multiSelect: false, votes: { user1: 0, user2: 1 }, createdAt: '2026-01-01T00:00:00.000Z' };
  const view = parity.publicPoll(poll, 'user1');
  assert.deepEqual(view.counts, [1,1]);
  assert.deepEqual(view.votedByMe, [0]);
  assert.equal(Object.hasOwn(view, 'votes'), true);
  assert.equal(view.votes, undefined);
});

test('role hierarchy prevents moderators from editing or assigning higher roles', () => {
  const workspace = {
    ownerId: 'owner',
    roles: [
      { id: 'everyone', name: '@everyone', position: 0, permissions: ['viewChannel'] },
      { id: 'mod', name: 'Moderator', position: 10, permissions: ['manageRoles'] },
      { id: 'admin', name: 'Admin', position: 100, permissions: ['manageWorkspace'] }
    ],
    members: [ { userId: 'modUser', roleIds: ['everyone', 'mod'] } ]
  };
  assert.equal(parity.canManageRole(workspace, 'modUser', workspace.roles[1]), false);
  assert.equal(parity.canManageRole(workspace, 'modUser', workspace.roles[2]), false);
  assert.equal(parity.canManageRole(workspace, 'owner', workspace.roles[2]), true);
});


test('voice permissions are required to join a workspace voice room', () => {
  const workspace = {
    ownerId: 'owner',
    roles: [
      { id: 'listener', permissions: ['viewChannel', 'connectVoice'] },
      { id: 'speaker', permissions: ['viewChannel', 'connectVoice', 'speak'] }
    ],
    members: [
      { userId: 'listener-user', roleIds: ['listener'] },
      { userId: 'speaker-user', roleIds: ['speaker'] }
    ]
  };
  const voice = { type: 'voice', permissionOverwrites: [] };
  assert.equal(hasWorkspacePermission(workspace, 'listener-user', 'connectVoice', voice), true);
  assert.equal(hasWorkspacePermission(workspace, 'listener-user', 'speak', voice), false);
  assert.equal(hasWorkspacePermission(workspace, 'speaker-user', 'connectVoice', voice), true);
  assert.equal(hasWorkspacePermission(workspace, 'speaker-user', 'speak', voice), true);
});
