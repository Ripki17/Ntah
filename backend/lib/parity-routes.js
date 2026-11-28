'use strict';

const crypto = require('node:crypto');
const { evaluateAutomod } = require('./community-automod');
const { requestMembership, decideMembership } = require('./community-membership');

const ROLE_PERMISSIONS = Object.freeze([
  'viewChannel', 'readMessageHistory', 'sendMessages', 'addReactions', 'createThreads',
  'sendInThreads', 'manageMessages', 'manageChannels', 'manageRoles', 'manageWorkspace',
  'createInvite', 'mentionEveryone', 'connectVoice', 'speak', 'manageEvents', 'manageAutomod', 'manageStage', 'manageMembers'
]);
const CHANNEL_TYPES = new Set(['text', 'announcement', 'forum', 'voice', 'stage', 'category']);
const EXPIRY_OPTIONS = new Set([0, 3600, 86400, 604800, 2592000]);
const ROLE_COLORS = new Set(['default', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink']);

function normalizePermissions(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(x => typeof x === 'string' && ROLE_PERMISSIONS.includes(x)))];
}
function hasWorkspacePermission(workspace, userId, permission, channel = null) {
  if (!workspace || !workspace.members?.some(m => m.userId === userId)) return false;
  if (workspace.ownerId === userId) return true;
  const member = workspace.members.find(m => m.userId === userId);
  const roles = (workspace.roles || []).filter(r => (member.roleIds || []).includes(r.id));
  if (roles.some(r => (r.permissions || []).includes('manageWorkspace'))) return true;
  let allowed = roles.some(r => (r.permissions || []).includes(permission));
  if (channel) {
    for (const rule of channel.permissionOverwrites || []) {
      const applies = rule.type === 'member' ? rule.id === userId : roles.some(r => r.id === rule.id);
      if (!applies) continue;
      if ((rule.deny || []).includes(permission)) allowed = false;
      if ((rule.allow || []).includes(permission)) allowed = true;
    }
  }
  return allowed;
}
function highestRolePosition(workspace, userId) {
  if (workspace?.ownerId === userId) return Number.POSITIVE_INFINITY;
  const member = workspace?.members?.find(m => m.userId === userId);
  return Math.max(0, ...(workspace?.roles || []).filter(r => (member?.roleIds || []).includes(r.id)).map(r => Number(r.position) || 0));
}
function canManageRole(workspace, userId, role) {
  if (workspace?.ownerId === userId) return true;
  return hasWorkspacePermission(workspace, userId, 'manageRoles') && highestRolePosition(workspace, userId) > (Number(role?.position) || 0);
}
function normalizePoll(input) {
  if (!input || typeof input !== 'object') return null;
  const question = String(input.question || '').trim().slice(0, 180);
  const options = Array.isArray(input.options) ? [...new Set(input.options.map(x => String(x || '').trim().slice(0, 80)).filter(Boolean))].slice(0, 10) : [];
  if (!question || options.length < 2) return null;
  return { question, options, multiSelect: !!input.multiSelect, anonymous: input.anonymous !== false, votes: {}, createdAt: new Date().toISOString() };
}
function publicPoll(poll, viewerId) {
  if (!poll) return null;
  const votes = poll.votes || {};
  const counts = (poll.options || []).map((_, index) => Object.values(votes).reduce((sum, value) => sum + (Array.isArray(value) ? (value.includes(index) ? 1 : 0) : value === index ? 1 : 0), 0));
  const mine = votes[viewerId];
  return { question: poll.question, options: poll.options, multiSelect: !!poll.multiSelect, anonymous: poll.anonymous !== false, counts,
    totalVotes: Object.keys(votes).length, votedByMe: mine === undefined ? [] : (Array.isArray(mine) ? mine : [mine]),
    votes: poll.anonymous === false ? votes : undefined, createdAt: poll.createdAt };
}
function publicWorkspaceMessage(message, viewerId) {
  return { ...message, poll: publicPoll(message.poll, viewerId), mine: message.senderId === viewerId };
}
function safeWorkspace(workspace, userId) {
  const member = workspace.members.find(m => m.userId === userId);
  const perms = ROLE_PERMISSIONS.filter(p => hasWorkspacePermission(workspace, userId, p));
  return {
    id: workspace.id, name: workspace.name, description: workspace.description || '', iconUrl: workspace.iconUrl || null,
    ownerId: workspace.ownerId, visibility: workspace.visibility || 'invite', joinPolicy: workspace.joinPolicy === 'approval' ? 'approval' : 'instant', memberCount: workspace.members.length,
    createdAt: workspace.createdAt, roles: (workspace.roles || []).map(r => ({ id: r.id, name: r.name, color: r.color || 'default', position: r.position || 0, permissions: r.permissions || [] })),
    channels: (workspace.channels || []).filter(c => hasWorkspacePermission(workspace, userId, 'viewChannel', c)).sort((a,b) => (a.position||0)-(b.position||0)).map(c => ({ id:c.id, name:c.name, type:c.type, topic:c.topic||'', parentId:c.parentId||null, position:c.position||0 })),
    members: workspace.members.map(m => ({ userId:m.userId, roleIds:m.roleIds || [], user: null })),
    myRoleIds: member?.roleIds || [], myPermissions: perms
  };
}
function registerParityRoutes(app, ctx) {
  const { db: getDb, saveDb, requireUser, id, now, cleanText, audit, io, broadcastMessageUpdate, notifyUser } = ctx;
  const database = () => getDb();
  const getWorkspace = (workspaceId) => database().workspaces.find(w => w.id === workspaceId);
  const getChannel = (workspace, channelId) => workspace?.channels?.find(c => c.id === channelId);
  const ensureSpace = (req, res, workspaceId) => {
    const w = getWorkspace(workspaceId);
    if (!w || !w.members.some(m => m.userId === req.user.id)) { res.status(404).json({ error: 'Server tidak ditemukan atau kamu bukan anggota.' }); return null; }
    return w;
  };
  const requirePermission = (req, res, workspace, permission, channel = null) => {
    if (!hasWorkspacePermission(workspace, req.user.id, permission, channel)) { res.status(403).json({ error: 'Kamu tidak memiliki izin untuk tindakan ini.' }); return false; }
    return true;
  };
  const pushWorkspaceEvent = (workspace, channel, event, payload) => {
    if (channel) io.to(`workspace:${workspace.id}:channel:${channel.id}`).emit(event, payload);
    io.to(`workspace:${workspace.id}`).emit(event, payload);
  };
  const validSlug = value => /^[a-z0-9][a-z0-9-]{1,39}$/.test(value);

  // Discord-style servers (called Workspaces in R,K,A CHAT) with explicit roles and channel ACLs.
  app.get('/api/workspaces', requireUser, (req, res) => {
    const rows = database().workspaces.filter(w => w.visibility === 'public' || w.members.some(m => m.userId === req.user.id));
    res.json({ workspaces: rows.map(w => ({ id:w.id, name:w.name, description:w.description || '', iconUrl:w.iconUrl || null, visibility:w.visibility, joinPolicy:w.joinPolicy === 'approval' ? 'approval' : 'instant', memberCount:w.members.length, joined:w.members.some(m => m.userId === req.user.id), requestPending:(database().workspaceMembershipRequests || []).some(r => r.workspaceId === w.id && r.userId === req.user.id && r.status === 'pending'), ownerId:w.ownerId })) });
  });
  app.post('/api/workspaces', requireUser, async (req, res, next) => {
    try {
      const name = cleanText(req.body?.name, 80);
      if (name.length < 2) return res.status(400).json({ error: 'Nama server minimal 2 karakter.' });
      const everyoneRole = { id: id('role_'), name: '@everyone', color: 'default', position: 0, permissions: ['viewChannel','readMessageHistory','sendMessages','addReactions','createThreads','sendInThreads','connectVoice','speak'] };
      const adminRole = { id: id('role_'), name: 'Admin', color: 'purple', position: 100, permissions: [...ROLE_PERMISSIONS] };
      const general = { id: id('wch_'), name: 'general', type: 'text', topic: 'Percakapan umum', parentId: null, position: 0, permissionOverwrites: [] };
      const lounge = { id: id('wch_'), name: 'voice-lounge', type: 'voice', topic: 'Ruang suara', parentId: null, position: 1, permissionOverwrites: [] };
      const stage = { id: id('wch_'), name: 'stage', type: 'stage', topic: 'Panggung komunitas', parentId: null, position: 2, permissionOverwrites: [{ type: 'role', id: everyoneRole.id, allow: [], deny: ['speak'] }] };
      const workspace = { id: id('ws_'), name, description: cleanText(req.body?.description, 500), iconUrl: null, ownerId: req.user.id, visibility: req.body?.visibility === 'public' ? 'public' : 'invite', joinPolicy: req.body?.joinPolicy === 'approval' ? 'approval' : 'instant', createdAt: now(), updatedAt: now(), roles: [everyoneRole, adminRole], members: [{ userId:req.user.id, roleIds:[everyoneRole.id, adminRole.id], joinedAt:now() }], channels: [general, lounge, stage], invites: [] };
      database().workspaces.push(workspace); audit(req.user.id, 'workspace.create', workspace.id, name); await saveDb();
      res.status(201).json({ workspace: safeWorkspace(workspace, req.user.id) });
    } catch (e) { next(e); }
  });
  app.post('/api/workspaces/:workspaceId/join', requireUser, async (req, res, next) => {
    try {
      const w = getWorkspace(cleanText(req.params.workspaceId, 100));
      if (!w || w.visibility !== 'public') return res.status(404).json({ error: 'Server publik tidak ditemukan.' });
      if ((w.members || []).some(m => m.userId === req.user.id)) return res.json({ status: 'member', workspace: safeWorkspace(w, req.user.id) });
      if (w.joinPolicy === 'approval') {
        const result = requestMembership(w, req.user.id, database(), id, now);
        await saveDb();
        io.to(`workspace:${w.id}`).emit('workspace:membership-request:new', { workspaceId: w.id, requestId: result.request.id });
        return res.status(202).json({ status: 'pending', requestId: result.request.id });
      }
      const everyone = w.roles.find(r => r.name === '@everyone');
      w.members.push({ userId:req.user.id, roleIds:everyone?[everyone.id]:[], joinedAt:now() });
      audit(req.user.id, 'workspace.member.join', w.id); await saveDb();
      io.to(`user:${req.user.id}`).emit('workspace:membership', { workspaceId: w.id, status: 'approved' });
      res.json({ status: 'member', workspace:safeWorkspace(w,req.user.id) });
    } catch (e) { next(e); }
  });

  app.get('/api/workspaces/:workspaceId/membership-requests', requireUser, (req, res) => {
    const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
    if (!requirePermission(req, res, w, 'manageMembers')) return;
    const rows = (database().workspaceMembershipRequests || []).filter(row => row.workspaceId === w.id && row.status === 'pending')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(row => {
        const user = database().users.find(u => u.id === row.userId);
        return { id: row.id, userId: row.userId, createdAt: row.createdAt, user: user ? { id: user.id, username: user.username, displayName: user.displayName, photoUrl: user.photoUrl || null } : null };
      });
    res.json({ requests: rows });
  });

  app.post('/api/workspaces/:workspaceId/membership-requests/:requestId/decision', requireUser, async (req, res, next) => {
    try {
      const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
      if (!requirePermission(req, res, w, 'manageMembers')) return;
      const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : '';
      if (!decision) return res.status(400).json({ error: 'Keputusan harus approve atau reject.' });
      const request = (database().workspaceMembershipRequests || []).find(row => row.id === cleanText(req.params.requestId, 100) && row.workspaceId === w.id);
      if (!request || request.status !== 'pending') return res.status(404).json({ error: 'Permintaan tidak ditemukan atau sudah diproses.' });
      const result = decideMembership(w, request, req.user.id, decision, database(), now);
      if (!result) return res.status(409).json({ error: 'Permintaan tidak dapat diproses.' });
      audit(req.user.id, `workspace.membership.${decision}`, w.id, request.userId);
      await saveDb();
      const status = decision === 'approve' ? 'approved' : 'rejected';
      io.to(`user:${request.userId}`).emit('workspace:membership', { workspaceId: w.id, status });
      io.to(`workspace:${w.id}`).emit('workspace:membership-request:decision', { workspaceId: w.id, requestId: request.id, userId: request.userId, status });
      res.json({ ok: true, status, requestId: request.id });
    } catch (e) { next(e); }
  });

  app.delete('/api/workspaces/:workspaceId/members/:userId', requireUser, async (req, res, next) => {
    try {
      const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
      if (!requirePermission(req, res, w, 'manageMembers')) return;
      const targetId = cleanText(req.params.userId, 100);
      const target = (w.members || []).find(member => member.userId === targetId);
      if (!target) return res.status(404).json({ error: 'Anggota tidak ditemukan.' });
      if (targetId === req.user.id || targetId === w.ownerId) return res.status(403).json({ error: 'Pemilik tidak dapat dikeluarkan dan admin tidak dapat mengeluarkan dirinya melalui tindakan moderasi.' });
      if (w.ownerId !== req.user.id && highestRolePosition(w, req.user.id) <= highestRolePosition(w, targetId)) return res.status(403).json({ error: 'Role target sama atau lebih tinggi.' });
      w.members = w.members.filter(member => member.userId !== targetId);
      for (const channel of w.channels || []) channel.permissionOverwrites = (channel.permissionOverwrites || []).filter(rule => !(rule.type === 'member' && rule.id === targetId));
      audit(req.user.id, 'workspace.member.remove', w.id, targetId); await saveDb();
      io.to(`user:${targetId}`).emit('workspace:membership', { workspaceId: w.id, status: 'removed' });
      io.to(`workspace:${w.id}`).emit('workspace:member:removed', { workspaceId: w.id, userId: targetId, by: req.user.id });
      const targetSockets = io.in(`user:${targetId}`);
      for (const channel of w.channels || []) targetSockets.socketsLeave(`workspace:${w.id}:channel:${channel.id}`);
      targetSockets.socketsLeave(`workspace:${w.id}`);
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  app.post('/api/workspaces/:workspaceId/leave', requireUser, async (req, res, next) => {
    try {
      const w = getWorkspace(cleanText(req.params.workspaceId, 100));
      if (!w || !(w.members || []).some(member => member.userId === req.user.id)) return res.status(404).json({ error: 'Keanggotaan tidak ditemukan.' });
      if (w.ownerId === req.user.id) return res.status(403).json({ error: 'Pemilik harus memindahkan kepemilikan sebelum keluar.' });
      w.members = w.members.filter(member => member.userId !== req.user.id);
      await saveDb(); io.to(`workspace:${w.id}`).emit('workspace:member:left', { workspaceId: w.id, userId: req.user.id });
      const ownSockets = io.in(`user:${req.user.id}`);
      for (const channel of w.channels || []) ownSockets.socketsLeave(`workspace:${w.id}:channel:${channel.id}`);
      ownSockets.socketsLeave(`workspace:${w.id}`);
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  app.get('/api/workspaces/:workspaceId', requireUser, (req, res) => {
    const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
    const details = safeWorkspace(w, req.user.id);
    details.members = w.members.map(m => ({ userId:m.userId, roleIds:m.roleIds || [], user: (() => { const u=database().users.find(x=>x.id===m.userId); return u ? { id:u.id, username:u.username, displayName:u.displayName, photoUrl:u.photoUrl || null } : null; })() }));
    res.json({ workspace: details });
  });
  app.patch('/api/workspaces/:workspaceId', requireUser, async (req, res, next) => {
    try {
      const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
      if (!requirePermission(req, res, w, 'manageWorkspace')) return;
      if (req.body?.name !== undefined) { const name = cleanText(req.body.name, 80); if (name.length < 2) return res.status(400).json({ error:'Nama server minimal 2 karakter.' }); w.name = name; }
      if (req.body?.description !== undefined) w.description = cleanText(req.body.description, 500);
      if (req.body?.visibility !== undefined) w.visibility = req.body.visibility === 'public' ? 'public' : 'invite';
      if (req.body?.joinPolicy !== undefined) w.joinPolicy = req.body.joinPolicy === 'approval' ? 'approval' : 'instant';
      w.updatedAt = now(); audit(req.user.id, 'workspace.update', w.id); await saveDb(); res.json({ workspace:safeWorkspace(w, req.user.id) });
    } catch (e) { next(e); }
  });
  app.delete('/api/workspaces/:workspaceId', requireUser, async (req, res, next) => {
    try {
      const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
      if (w.ownerId !== req.user.id) return res.status(403).json({ error:'Hanya pemilik server yang dapat menghapusnya.' });
      const db = database(); db.workspaces = db.workspaces.filter(x => x.id !== w.id); db.workspaceMessages = db.workspaceMessages.filter(m => m.workspaceId !== w.id);
      audit(req.user.id, 'workspace.delete', w.id); await saveDb(); res.json({ ok:true });
    } catch (e) { next(e); }
  });

  // Roles are explicit; role assignment never grants permissions beyond the selected role.
  app.post('/api/workspaces/:workspaceId/roles', requireUser, async (req, res, next) => {
    try {
      const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
      if (!requirePermission(req, res, w, 'manageRoles')) return;
      const name = cleanText(req.body?.name, 32); if (!name || name.toLowerCase() === '@everyone') return res.status(400).json({ error:'Nama role tidak valid.' });
      const actorPosition = highestRolePosition(w, req.user.id);
      const requestedPosition = Math.max(1, Math.min(99, Number(req.body?.position)||1));
      const role = { id:id('role_'), name, color: ROLE_COLORS.has(req.body?.color) ? req.body.color : 'default', position: Math.min(requestedPosition, Number.isFinite(actorPosition) ? Math.max(1, actorPosition - 1) : 99), permissions: normalizePermissions(req.body?.permissions) };
      w.roles.push(role); audit(req.user.id, 'workspace.role.create', w.id, name); await saveDb(); res.status(201).json({ role });
    } catch (e) { next(e); }
  });
  app.patch('/api/workspaces/:workspaceId/roles/:roleId', requireUser, async (req, res, next) => {
    try {
      const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
      if (!requirePermission(req, res, w, 'manageRoles')) return;
      const role = w.roles.find(r => r.id === cleanText(req.params.roleId, 100)); if (!role || role.name === '@everyone') return res.status(404).json({ error:'Role tidak ditemukan atau tidak dapat diubah.' });
      if (!canManageRole(w, req.user.id, role)) return res.status(403).json({ error:'Role dengan posisi sama atau lebih tinggi tidak dapat diubah.' });
      if (req.body?.name !== undefined) { const name=cleanText(req.body.name,32); if (!name) return res.status(400).json({error:'Nama role wajib.'}); role.name=name; }
      if (req.body?.color !== undefined) role.color=ROLE_COLORS.has(req.body.color)?req.body.color:'default';
      if (req.body?.permissions !== undefined) role.permissions=normalizePermissions(req.body.permissions);
      if (req.body?.position !== undefined) role.position=Math.max(1,Math.min(99,Number(req.body.position)||1));
      await saveDb(); res.json({ role });
    } catch (e) { next(e); }
  });
  app.delete('/api/workspaces/:workspaceId/roles/:roleId', requireUser, async (req, res, next) => {
    try {
      const w = ensureSpace(req, res, cleanText(req.params.workspaceId, 100)); if (!w) return;
      if (!requirePermission(req, res, w, 'manageRoles')) return;
      const roleId=cleanText(req.params.roleId,100), role=w.roles.find(r=>r.id===roleId);
      if (!role || role.name==='@everyone') return res.status(404).json({error:'Role tidak ditemukan atau role bawaan.'});
      if (!canManageRole(w, req.user.id, role)) return res.status(403).json({error:'Role dengan posisi sama atau lebih tinggi tidak dapat dihapus.'});
      w.roles=w.roles.filter(r=>r.id!==roleId); for (const m of w.members) m.roleIds=(m.roleIds||[]).filter(x=>x!==roleId);
      await saveDb(); res.json({ok:true});
    } catch (e) { next(e); }
  });
  app.put('/api/workspaces/:workspaceId/members/:userId/roles', requireUser, async (req, res, next) => {
    try {
      const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100)); if(!w) return;
      if(!requirePermission(req,res,w,'manageRoles')) return;
      const userId=cleanText(req.params.userId,100), member=w.members.find(m=>m.userId===userId);
      if(!member) return res.status(404).json({error:'Anggota tidak ditemukan.'});
      const ids=Array.isArray(req.body?.roleIds)?[...new Set(req.body.roleIds.map(x=>cleanText(x,100)))]:[];
      const valid=ids.filter(rid=>{const role=w.roles.find(r=>r.id===rid && r.name!=='@everyone');return role && canManageRole(w,req.user.id,role);});
      const everyone=w.roles.find(r=>r.name==='@everyone'); member.roleIds=[...(everyone?[everyone.id]:[]),...valid];
      audit(req.user.id,'workspace.member.roles',w.id,userId); await saveDb(); res.json({member:{userId,roleIds:member.roleIds}});
    } catch(e){next(e);}
  });

  // Text, announcement, forum and voice channel management.
  app.post('/api/workspaces/:workspaceId/channels', requireUser, async (req, res, next) => {
    try {
      const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100)); if(!w) return;
      if(!requirePermission(req,res,w,'manageChannels')) return;
      const name=cleanText(req.body?.name,40).toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'');
      const type=CHANNEL_TYPES.has(req.body?.type)?req.body.type:'text';
      if(!validSlug(name)) return res.status(400).json({error:'Nama channel harus 2-40 karakter: huruf kecil, angka, atau tanda hubung.'});
      if(w.channels.some(c=>c.name===name)) return res.status(409).json({error:'Nama channel sudah digunakan.'});
      const parentId=cleanText(req.body?.parentId,100)||null; if(parentId&&!w.channels.some(c=>c.id===parentId&&c.type==='category'))return res.status(400).json({error:'Kategori induk tidak valid.'});
      const everyoneRole=w.roles.find(r=>r.name==='@everyone');
      const permissionOverwrites=type==='stage'&&everyoneRole?[{type:'role',id:everyoneRole.id,allow:[],deny:['speak']}]:[];
      const channel={id:id('wch_'),name,type,topic:cleanText(req.body?.topic,160),parentId,position:w.channels.length,permissionOverwrites};
      w.channels.push(channel); audit(req.user.id,'workspace.channel.create',w.id,`${type}:${name}`); await saveDb(); res.status(201).json({channel});
    } catch(e){next(e);}
  });
  app.patch('/api/workspaces/:workspaceId/channels/:channelId', requireUser, async (req,res,next)=>{
    try{
      const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100)); if(!w)return; if(!requirePermission(req,res,w,'manageChannels'))return;
      const ch=getChannel(w,cleanText(req.params.channelId,100)); if(!ch)return res.status(404).json({error:'Channel tidak ditemukan.'});
      if(req.body?.name!==undefined){const name=cleanText(req.body.name,40).toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'');if(!validSlug(name))return res.status(400).json({error:'Nama channel tidak valid.'});if(w.channels.some(x=>x.id!==ch.id&&x.name===name))return res.status(409).json({error:'Nama channel sudah digunakan.'});ch.name=name;}
      if(req.body?.topic!==undefined)ch.topic=cleanText(req.body.topic,160);
      if(req.body?.parentId!==undefined)ch.parentId=cleanText(req.body.parentId,100)||null;
      if(Array.isArray(req.body?.permissionOverwrites)){
        ch.permissionOverwrites=req.body.permissionOverwrites.slice(0,100).map(r=>({type:r.type==='member'?'member':'role',id:cleanText(r.id,100),allow:normalizePermissions(r.allow),deny:normalizePermissions(r.deny)})).filter(r=>r.id&&(r.type==='member'?w.members.some(m=>m.userId===r.id):w.roles.some(role=>role.id===r.id)));
      }
      await saveDb(); res.json({channel:ch});
    }catch(e){next(e);}
  });
  app.delete('/api/workspaces/:workspaceId/channels/:channelId', requireUser, async(req,res,next)=>{
    try{
      const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;if(!requirePermission(req,res,w,'manageChannels'))return;
      const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch)return res.status(404).json({error:'Channel tidak ditemukan.'});
      w.channels=w.channels.filter(c=>c.id!==ch.id); database().workspaceMessages=database().workspaceMessages.filter(m=>!(m.workspaceId===w.id&&m.channelId===ch.id)); await saveDb();res.json({ok:true});
    }catch(e){next(e);}
  });

  // Workspace invite links have server-side expiry, max-use enforcement and revocation.
  app.post('/api/workspaces/:workspaceId/invites', requireUser, async(req,res,next)=>{
    try{
      const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;if(!requirePermission(req,res,w,'createInvite'))return;
      const expiresHours=Math.max(1,Math.min(720,Number(req.body?.expiresHours)||168)),maxUses=Math.max(0,Math.min(500,Number(req.body?.maxUses)||0));
      const invite={id:id('wiv_'),code:crypto.randomBytes(12).toString('base64url'),createdBy:req.user.id,createdAt:now(),expiresAt:new Date(Date.now()+expiresHours*3600000).toISOString(),maxUses,uses:0};
      w.invites.push(invite);await saveDb();res.status(201).json({invite:{...invite,url:`${req.protocol}://${req.get('host')}/web/#/workspace/${invite.code}`}});
    }catch(e){next(e);}
  });
  app.post('/api/workspace-invites/:code/join', requireUser, async(req,res,next)=>{
    try{
      const code=cleanText(req.params.code,80),w=database().workspaces.find(x=>(x.invites||[]).some(i=>i.code===code));if(!w)return res.status(404).json({error:'Undangan tidak ditemukan.'});
      const invite=w.invites.find(i=>i.code===code);if(Date.parse(invite.expiresAt)<=Date.now()||(invite.maxUses>0&&invite.uses>=invite.maxUses))return res.status(410).json({error:'Undangan sudah kedaluwarsa atau mencapai batas.'});
      if(!w.members.some(m=>m.userId===req.user.id)){const everyone=w.roles.find(r=>r.name==='@everyone');w.members.push({userId:req.user.id,roleIds:everyone?[everyone.id]:[],joinedAt:now()});invite.uses++;await saveDb();}
      res.json({workspace:safeWorkspace(w,req.user.id)});
    }catch(e){next(e);}
  });
  app.delete('/api/workspaces/:workspaceId/invites/:inviteId', requireUser, async(req,res,next)=>{
    try{const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;if(!requirePermission(req,res,w,'manageWorkspace'))return;w.invites=(w.invites||[]).filter(i=>i.id!==cleanText(req.params.inviteId,100));await saveDb();res.json({ok:true});}catch(e){next(e);}
  });

  // Channel message history, reactions, threads and native polls.
  app.get('/api/workspaces/:workspaceId/channels/:channelId/messages', requireUser, (req,res)=>{
    const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch||!requirePermission(req,res,w,'viewChannel',ch)||!requirePermission(req,res,w,'readMessageHistory',ch))return res.status(404).json({error:'Channel tidak ditemukan.'});
    const rows=database().workspaceMessages.filter(m=>m.workspaceId===w.id&&m.channelId===ch.id&&!m.deletedAt&&(!m.threadId||m.threadId===m.id||req.query.threadId===m.threadId)).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).slice(-Math.max(1,Math.min(200,Number(req.query.limit)||100)));
    res.json({messages:rows.map(m=>publicWorkspaceMessage(m,req.user.id))});
  });
  const createChannelMessage=async(req,res,workspace,channel,threadId=null)=>{
    if(!requirePermission(req,res,workspace,'sendMessages',channel))return null;
    if(threadId&&!requirePermission(req,res,workspace,'sendInThreads',channel))return null;
    const text=cleanText(req.body?.text,4000);const poll=normalizePoll(req.body?.poll);
    if(!text&&!poll)return res.status(400).json({error:'Pesan atau polling wajib diisi.'}),null;
    if(['voice','stage','category'].includes(channel.type))return res.status(400).json({error:'Channel ini tidak menerima pesan teks.'}),null;
    if(req.body?.poll&&!poll)return res.status(400).json({error:'Polling perlu pertanyaan dan minimal dua opsi.'}),null;
    const msg={id:id('wmsg_'),workspaceId:workspace.id,channelId:channel.id,senderId:req.user.id,senderName:req.user.displayName,text,type:poll?'poll':'text',poll,threadId,replyCount:0,reactions:[],createdAt:now(),editedAt:null,deletedAt:null};
    const rules=(database().workspaceAutomodRules||[]).filter(r=>r.workspaceId===workspace.id);
    const recent=(database().workspaceMessages||[]).filter(m=>m.workspaceId===workspace.id&&m.channelId===channel.id&&m.senderId===req.user.id&&!m.deletedAt).slice(-20);
    const match=poll?null:evaluateAutomod(rules,text,recent,req.user.id);
    if(match){
      const queue={id:id('amq_'),workspaceId:workspace.id,channelId:channel.id,messageId:null,userId:req.user.id,ruleId:match.ruleId,ruleName:match.ruleName,reason:match.detail,action:match.action,status:'pending',contentSnippet:text.slice(0,500),createdAt:now()};
      (database().workspaceModerationQueue ||= []).push(queue);
      if(match.action==='block'){
        audit(req.user.id,'workspace.automod.block',queue.id,match.ruleName);
        await saveDb();
        return res.status(422).json({error:'Pesan ditahan oleh AutoMod komunitas.',code:'AUTOMOD_BLOCKED',rule:match.ruleName});
      }
      msg.moderationFlagged=true;queue.messageId=msg.id;
    }
    database().workspaceMessages.push(msg);if(threadId){const root=database().workspaceMessages.find(x=>x.id===threadId&&x.workspaceId===workspace.id&&x.channelId===channel.id);if(root)root.replyCount=(root.replyCount||0)+1;}
    await saveDb();pushWorkspaceEvent(workspace,channel,'workspace:message:new',msg);return res.status(201).json({message:{...msg,mine:true}});
  };
  app.post('/api/workspaces/:workspaceId/channels/:channelId/messages', requireUser, async(req,res,next)=>{
    try{const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch||!requirePermission(req,res,w,'viewChannel',ch))return res.status(404).json({error:'Channel tidak ditemukan.'});await createChannelMessage(req,res,w,ch);}catch(e){next(e);}
  });
  app.post('/api/workspaces/:workspaceId/channels/:channelId/threads', requireUser, async(req,res,next)=>{
    try{
      const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch||!requirePermission(req,res,w,'viewChannel',ch)||!requirePermission(req,res,w,'createThreads',ch))return res.status(404).json({error:'Channel tidak ditemukan atau tidak dapat membuat thread.'});
      const title=cleanText(req.body?.title,100),text=cleanText(req.body?.text,4000);if(!title||!text)return res.status(400).json({error:'Judul dan pesan awal thread wajib diisi.'});
      const msg={id:id('wmsg_'),workspaceId:w.id,channelId:ch.id,senderId:req.user.id,senderName:req.user.displayName,text,type:ch.type==='forum'?'forum_post':'thread',title,threadId:null,replyCount:0,reactions:[],createdAt:now(),editedAt:null,deletedAt:null};msg.threadId=msg.id;database().workspaceMessages.push(msg);await saveDb();pushWorkspaceEvent(w,ch,'workspace:thread:new',msg);res.status(201).json({thread:msg});
    }catch(e){next(e);}
  });
  app.get('/api/workspaces/:workspaceId/channels/:channelId/threads/:threadId', requireUser, (req,res)=>{
    const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch||!requirePermission(req,res,w,'viewChannel',ch)||!requirePermission(req,res,w,'readMessageHistory',ch))return res.status(404).json({error:'Channel tidak ditemukan.'});const threadId=cleanText(req.params.threadId,100);const root=database().workspaceMessages.find(m=>m.id===threadId&&m.workspaceId===w.id&&m.channelId===ch.id);if(!root)return res.status(404).json({error:'Thread tidak ditemukan.'});const replies=database().workspaceMessages.filter(m=>m.threadId===threadId&&m.id!==threadId&&!m.deletedAt).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));res.json({thread:publicWorkspaceMessage(root,req.user.id),replies:replies.map(m=>publicWorkspaceMessage(m,req.user.id))});
  });
  app.post('/api/workspaces/:workspaceId/channels/:channelId/threads/:threadId/messages', requireUser, async(req,res,next)=>{
    try{const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch||!requirePermission(req,res,w,'viewChannel',ch)||!requirePermission(req,res,w,'readMessageHistory',ch)||!database().workspaceMessages.some(m=>m.id===cleanText(req.params.threadId,100)&&m.workspaceId===w.id&&m.channelId===ch.id))return res.status(404).json({error:'Thread tidak ditemukan.'});await createChannelMessage(req,res,w,ch,cleanText(req.params.threadId,100));}catch(e){next(e);}
  });
  app.post('/api/workspaces/:workspaceId/channels/:channelId/messages/:messageId/reactions', requireUser, async(req,res,next)=>{
    try{const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch||!requirePermission(req,res,w,'viewChannel',ch))return res.status(404).json({error:'Channel tidak ditemukan.'});const m=database().workspaceMessages.find(x=>x.id===cleanText(req.params.messageId,100)&&x.workspaceId===w.id&&x.channelId===ch.id&&!x.deletedAt);if(!m)return res.status(404).json({error:'Pesan tidak ditemukan.'});if(!requirePermission(req,res,w,'addReactions',ch))return;const emoji=cleanText(req.body?.emoji,12);if(!emoji)return res.status(400).json({error:'Emoji wajib.'});m.reactions=m.reactions||[];const idx=m.reactions.findIndex(r=>r.userId===req.user.id);if(idx>=0&&m.reactions[idx].emoji===emoji)m.reactions.splice(idx,1);else if(idx>=0)m.reactions[idx].emoji=emoji;else m.reactions.push({userId:req.user.id,emoji,createdAt:now()});await saveDb();pushWorkspaceEvent(w,ch,'workspace:message:reactions',{messageId:m.id,reactions:m.reactions});res.json({reactions:m.reactions});}catch(e){next(e);}
  });
  app.post('/api/workspaces/:workspaceId/channels/:channelId/messages/:messageId/vote', requireUser, async(req,res,next)=>{
    try{const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch||!requirePermission(req,res,w,'viewChannel',ch))return res.status(404).json({error:'Channel tidak ditemukan.'});const m=database().workspaceMessages.find(x=>x.id===cleanText(req.params.messageId,100)&&x.workspaceId===w.id&&x.channelId===ch.id&&!x.deletedAt);if(!m||!m.poll)return res.status(404).json({error:'Polling tidak ditemukan.'});const option=Number(req.body?.option);if(!Number.isInteger(option)||option<0||option>=m.poll.options.length)return res.status(400).json({error:'Pilihan polling tidak valid.'});m.poll.votes=m.poll.votes||{};const prior=m.poll.votes[req.user.id];if(m.poll.multiSelect){const values=Array.isArray(prior)?prior:prior===undefined?[]:[prior];m.poll.votes[req.user.id]=values.includes(option)?values.filter(x=>x!==option):[...values,option].slice(0,m.poll.options.length);}else m.poll.votes[req.user.id]=option;await saveDb();const safePoll=publicPoll(m.poll,req.user.id);pushWorkspaceEvent(w,ch,'workspace:poll:vote',{messageId:m.id,poll:safePoll});res.json({poll:safePoll});}catch(e){next(e);}
  });
  app.patch('/api/workspaces/:workspaceId/channels/:channelId/messages/:messageId', requireUser, async(req,res,next)=>{
    try{const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch)return res.status(404).json({error:'Channel tidak ditemukan.'});if(!requirePermission(req,res,w,'viewChannel',ch))return;const m=database().workspaceMessages.find(x=>x.id===cleanText(req.params.messageId,100)&&x.workspaceId===w.id&&x.channelId===ch.id&&!x.deletedAt);if(!m)return res.status(404).json({error:'Pesan tidak ditemukan.'});if(m.senderId!==req.user.id&&!requirePermission(req,res,w,'manageMessages',ch))return res.status(403).json({error:'Tidak dapat mengedit pesan ini.'});const text=cleanText(req.body?.text,4000);if(!text)return res.status(400).json({error:'Pesan tidak boleh kosong.'});m.text=text;m.editedAt=now();await saveDb();pushWorkspaceEvent(w,ch,'workspace:message:update',m);res.json({message:m});}catch(e){next(e);}
  });
  app.delete('/api/workspaces/:workspaceId/channels/:channelId/messages/:messageId', requireUser, async(req,res,next)=>{
    try{const w=ensureSpace(req,res,cleanText(req.params.workspaceId,100));if(!w)return;const ch=getChannel(w,cleanText(req.params.channelId,100));if(!ch)return res.status(404).json({error:'Channel tidak ditemukan.'});if(!requirePermission(req,res,w,'viewChannel',ch))return;const m=database().workspaceMessages.find(x=>x.id===cleanText(req.params.messageId,100)&&x.workspaceId===w.id&&x.channelId===ch.id&&!x.deletedAt);if(!m)return res.status(404).json({error:'Pesan tidak ditemukan.'});if(m.senderId!==req.user.id&&!requirePermission(req,res,w,'manageMessages',ch))return res.status(403).json({error:'Tidak dapat menghapus pesan ini.'});m.deletedAt=now();m.text='';m.poll=null;await saveDb();pushWorkspaceEvent(w,ch,'workspace:message:delete',{messageId:m.id});res.json({ok:true});}catch(e){next(e);}
  });

  // Telegram-style chat folders: per-account, private metadata.
  app.get('/api/chat-folders', requireUser, (req,res)=>res.json({folders:database().chatFolders.filter(f=>f.userId===req.user.id).map(({userId,...f})=>f)}));
  app.put('/api/chat-folders', requireUser, async(req,res,next)=>{
    try{
      const input=Array.isArray(req.body?.folders)?req.body.folders.slice(0,20):[];const rows=[];
      for(const f of input){const name=cleanText(f?.name,32);if(!name)continue;const types=Array.isArray(f.types)?[...new Set(f.types.filter(x=>['direct','group','channel','bot'].includes(x)))]:['direct','group'];const conversationIds=Array.isArray(f.conversationIds)?[...new Set(f.conversationIds.map(x=>cleanText(x,100)).filter(id=>database().conversations.some(c=>c.id===id&&c.members.includes(req.user.id))))].slice(0,200):[];rows.push({id:cleanText(f.id,80)||id('folder_'),name,types,conversationIds,includeArchived:!!f.includeArchived,position:rows.length});}
      database().chatFolders=database().chatFolders.filter(f=>f.userId!==req.user.id).concat(rows.map(f=>({...f,userId:req.user.id,updatedAt:now()})));await saveDb();res.json({folders:rows});
    }catch(e){next(e);}
  });

  // Per-conversation disappearing messages. Group changes require a group manager.
  app.get('/api/conversations/:id/settings', requireUser, (req,res)=>{
    const c=database().conversations.find(x=>x.id===cleanText(req.params.id,100)&&x.members.includes(req.user.id));if(!c)return res.status(404).json({error:'Percakapan tidak ditemukan.'});res.json({settings:{disappearingSeconds:Number(c.disappearingSeconds)||0,pinnedMessageIds:c.pinnedMessageIds||[]}});
  });
  app.patch('/api/conversations/:id/settings', requireUser, async(req,res,next)=>{
    try{
      const c=database().conversations.find(x=>x.id===cleanText(req.params.id,100)&&x.members.includes(req.user.id));if(!c)return res.status(404).json({error:'Percakapan tidak ditemukan.'});
      if(c.type==='group'&&c.ownerId!==req.user.id&&!(c.admins||[]).includes(req.user.id))return res.status(403).json({error:'Hanya admin grup yang dapat mengubah timer pesan.'});
      if(req.body?.disappearingSeconds!==undefined){const value=Number(req.body.disappearingSeconds);if(!EXPIRY_OPTIONS.has(value))return res.status(400).json({error:'Pilih timer 0, 1 jam, 1 hari, 7 hari, atau 30 hari.'});c.disappearingSeconds=value;}
      await saveDb();for(const uid of c.members)io.to(`user:${uid}`).emit('conversation:settings',{id:c.id,disappearingSeconds:c.disappearingSeconds||0});res.json({settings:{disappearingSeconds:c.disappearingSeconds||0,pinnedMessageIds:c.pinnedMessageIds||[]}});
    }catch(e){next(e);}
  });
  const { canManageConversationPins } = require('./conversation-policy');
  app.get('/api/conversations/:id/pins', requireUser, (req,res)=>{
    const c=database().conversations.find(x=>x.id===cleanText(req.params.id,100)&&x.members.includes(req.user.id));
    if(!c)return res.status(404).json({error:'Percakapan tidak ditemukan.'});
    const pins=(c.pinnedMessageIds||[]).map(mid=>database().messages.find(m=>m.id===mid&&m.conversationId===c.id&&!m.deletedForEveryone&&!m.viewOnce&&!m.viewOnceText&&!m.encryption)).filter(Boolean)
      .map(m=>({...m,mine:m.senderId===req.user.id}));
    res.json({messages:pins, messageIds:pins.map(m=>m.id)});
  });
  app.post('/api/messages/:id/pin', requireUser, async(req,res,next)=>{
    try{
      const m=database().messages.find(x=>x.id===cleanText(req.params.id,100));
      const c=m&&database().conversations.find(x=>x.id===m.conversationId&&x.members.includes(req.user.id));
      if(!m||!c||m.deletedForEveryone||m.viewOnce||m.viewOnceText||m.encryption)return res.status(404).json({error:'Pesan tidak ditemukan atau tidak dapat disematkan.'});
      if(!canManageConversationPins(c,req.user.id))return res.status(403).json({error:'Hanya anggota percakapan atau admin grup yang dapat menyematkan pesan.'});
      c.pinnedMessageIds=c.pinnedMessageIds||[];
      if(!c.pinnedMessageIds.includes(m.id)){
        if(c.pinnedMessageIds.length>=3)return res.status(409).json({error:'Maksimal tiga pesan dapat disematkan dalam satu percakapan.'});
        c.pinnedMessageIds.push(m.id);
      }
      m.pinned=true;m.updatedAt=now();c.updatedAt=now();
      await saveDb();
      const event={conversationId:c.id,messageId:m.id,pinned:true,pinnedMessageIds:[...c.pinnedMessageIds],by:req.user.id,createdAt:now()};
      io.to(c.id).emit('message:pinned',event);
      for(const uid of c.members||[])notifyUser?.(uid,{t:'pin_event',mid:m.id,cid:c.id,pinned:true,by:req.user.id});
      broadcastMessageUpdate?.(m);
      res.json({ok:true,pinned:true,pinnedMessageIds:[...c.pinnedMessageIds]});
    }catch(e){next(e);}
  });
  app.delete('/api/messages/:id/pin', requireUser, async(req,res,next)=>{
    try{
      const m=database().messages.find(x=>x.id===cleanText(req.params.id,100));
      const c=m&&database().conversations.find(x=>x.id===m.conversationId&&x.members.includes(req.user.id));
      if(!m||!c)return res.status(404).json({error:'Pesan tidak ditemukan.'});
      if(!canManageConversationPins(c,req.user.id))return res.status(403).json({error:'Hanya anggota percakapan atau admin grup yang dapat melepas sematan.'});
      c.pinnedMessageIds=(c.pinnedMessageIds||[]).filter(x=>x!==m.id);
      m.pinned=false;m.updatedAt=now();c.updatedAt=now();
      await saveDb();
      const event={conversationId:c.id,messageId:m.id,pinned:false,pinnedMessageIds:[...c.pinnedMessageIds],by:req.user.id,createdAt:now()};
      io.to(c.id).emit('message:pinned',event);
      for(const uid of c.members||[])notifyUser?.(uid,{t:'pin_event',mid:m.id,cid:c.id,pinned:false,by:req.user.id});
      broadcastMessageUpdate?.(m);
      res.json({ok:true,pinned:false,pinnedMessageIds:[...c.pinnedMessageIds]});
    }catch(e){next(e);}
  });

}

module.exports = { registerParityRoutes, normalizePermissions, hasWorkspacePermission, highestRolePosition, canManageRole, normalizePoll, publicPoll, ROLE_PERMISSIONS };
