'use strict';

function requestMembership(workspace, userId, database, id, now) {
  if (!workspace || !userId) throw new Error('Workspace dan user wajib tersedia.');
  if ((workspace.members || []).some(member => member.userId === userId)) return { status: 'member', request: null };
  database.workspaceMembershipRequests ||= [];
  const existing = database.workspaceMembershipRequests.find(row => row.workspaceId === workspace.id && row.userId === userId && row.status === 'pending');
  if (existing) return { status: 'pending', request: existing };
  const request = {
    id: id('wmr_'), workspaceId: workspace.id, userId,
    status: 'pending', createdAt: now(), decidedAt: null, decidedBy: null
  };
  database.workspaceMembershipRequests.push(request);
  return { status: 'pending', request };
}

function decideMembership(workspace, request, actorId, decision, database, now) {
  if (!workspace || !request || request.workspaceId !== workspace.id || request.status !== 'pending') return null;
  if (decision !== 'approve' && decision !== 'reject') return null;
  request.status = decision === 'approve' ? 'approved' : 'rejected';
  request.decidedAt = now();
  request.decidedBy = actorId;
  if (decision === 'approve' && !(workspace.members || []).some(member => member.userId === request.userId)) {
    const everyone = (workspace.roles || []).find(role => role.name === '@everyone');
    workspace.members ||= [];
    workspace.members.push({ userId: request.userId, roleIds: everyone ? [everyone.id] : [], joinedAt: now() });
  }
  return request;
}

module.exports = { requestMembership, decideMembership };
