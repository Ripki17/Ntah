'use strict';

const { hasWorkspacePermission } = require('./parity-routes');

function encodeWorkspaceVoiceTarget(workspaceId, channelId) {
  if (typeof workspaceId !== 'string' || !workspaceId || typeof channelId !== 'string' || !channelId) {
    throw new TypeError('workspaceId and channelId are required');
  }
  return `wsvoice_${Buffer.from(JSON.stringify({ workspaceId, channelId }), 'utf8').toString('base64url')}`;
}

function canJoinWorkspaceVoice(workspace, userId, channel) {
  return !!channel && ['voice', 'stage'].includes(channel.type) &&
    hasWorkspacePermission(workspace, userId, 'connectVoice', channel);
}

function canPublishWorkspaceVoice(workspace, userId, channel, approvedSpeaker = false) {
  if (!channel || !['voice', 'stage'].includes(channel.type)) return false;
  if (!hasWorkspacePermission(workspace, userId, 'connectVoice', channel)) return false;
  if (channel.type === 'stage') return approvedSpeaker || hasWorkspacePermission(workspace, userId, 'manageStage') || hasWorkspacePermission(workspace, userId, 'speak', channel);
  return hasWorkspacePermission(workspace, userId, 'speak', channel);
}

function decodeWorkspaceVoiceTarget(value) {
  if (typeof value !== 'string' || !value.startsWith('wsvoice_') || value.length > 180) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value.slice(8), 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.workspaceId !== 'string' || typeof parsed.channelId !== 'string') return null;
    if (!parsed.workspaceId || !parsed.channelId || parsed.workspaceId.length > 100 || parsed.channelId.length > 100) return null;
    return { workspaceId: parsed.workspaceId, channelId: parsed.channelId };
  } catch (_) {
    return null;
  }
}

module.exports = { encodeWorkspaceVoiceTarget, decodeWorkspaceVoiceTarget, canJoinWorkspaceVoice, canPublishWorkspaceVoice };
