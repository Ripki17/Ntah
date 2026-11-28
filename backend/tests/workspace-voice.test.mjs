import test from 'node:test';
import assert from 'node:assert/strict';
import voice from '../lib/workspace-voice.js';

test('workspace voice target round-trips opaque workspace and channel IDs', () => {
  const key = voice.encodeWorkspaceVoiceTarget('ws_abcd_123', 'wch_a1_b2');
  assert.deepEqual(voice.decodeWorkspaceVoiceTarget(key), { workspaceId: 'ws_abcd_123', channelId: 'wch_a1_b2' });
});

test('workspace voice target rejects malformed and oversized values', () => {
  assert.equal(voice.decodeWorkspaceVoiceTarget('wsvoice_not-json'), null);
  assert.equal(voice.decodeWorkspaceVoiceTarget('not-a-voice-target'), null);
  assert.equal(voice.decodeWorkspaceVoiceTarget('wsvoice_' + 'A'.repeat(300)), null);
});

test('workspace voice joining requires connectVoice; publishing separately requires speak', () => {
  const workspace = {
    ownerId: 'owner',
    roles: [
      { id: 'listen', permissions: ['connectVoice'] },
      { id: 'speak', permissions: ['connectVoice', 'speak'] }
    ],
    members: [
      { userId: 'listener', roleIds: ['listen'] },
      { userId: 'speaker', roleIds: ['speak'] }
    ]
  };
  const voiceChannel = { type: 'voice', permissionOverwrites: [] };
  assert.equal(voice.canJoinWorkspaceVoice(workspace, 'listener', voiceChannel), true);
  assert.equal(voice.canPublishWorkspaceVoice(workspace, 'listener', voiceChannel), false);
  assert.equal(voice.canJoinWorkspaceVoice(workspace, 'speaker', voiceChannel), true);
  assert.equal(voice.canPublishWorkspaceVoice(workspace, 'speaker', voiceChannel), true);
  assert.equal(voice.canJoinWorkspaceVoice(workspace, 'outside', voiceChannel), false);
  assert.equal(voice.canJoinWorkspaceVoice(workspace, 'speaker', { type: 'text' }), false);
});


test('stage audience can listen without publishing; approved speaker can publish', () => {
  const workspace = {
    ownerId: 'owner',
    roles: [ { id: 'everyone', permissions: ['connectVoice'] } ],
    members: [ { userId: 'listener', roleIds: ['everyone'] } ]
  };
  const stage = { type: 'stage', permissionOverwrites: [{ type: 'role', id: 'everyone', allow: [], deny: ['speak'] }] };
  assert.equal(voice.canJoinWorkspaceVoice(workspace, 'listener', stage), true);
  assert.equal(voice.canPublishWorkspaceVoice(workspace, 'listener', stage, false), false);
  assert.equal(voice.canPublishWorkspaceVoice(workspace, 'listener', stage, true), true);
});


test('stage channel overwrite is respected when deciding who may publish', () => {
  const workspace = {
    ownerId: 'owner',
    roles: [
      { id: 'everyone', permissions: ['connectVoice', 'speak'] },
      { id: 'speaker-role', permissions: ['connectVoice', 'speak'] }
    ],
    members: [
      { userId: 'audience', roleIds: ['everyone'] },
      { userId: 'speaker', roleIds: ['everyone', 'speaker-role'] }
    ]
  };
  const stage = { type: 'stage', permissionOverwrites: [
    { type: 'role', id: 'everyone', allow: [], deny: ['speak'] },
    { type: 'role', id: 'speaker-role', allow: ['speak'], deny: [] }
  ] };
  assert.equal(voice.canPublishWorkspaceVoice(workspace, 'audience', stage, false), false);
  assert.equal(voice.canPublishWorkspaceVoice(workspace, 'speaker', stage, false), true);
});
