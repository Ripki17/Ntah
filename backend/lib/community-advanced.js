'use strict';

const { hasWorkspacePermission } = require('./parity-routes');

const { normalizeAutomodRule, evaluateAutomod, AUTOMOD_TYPES, AUTOMOD_ACTIONS } = require('./community-automod');

const EVENT_STATUSES = new Set(['scheduled', 'cancelled']);
const RSVP_VALUES = new Set(['going', 'interested', 'not_going']);

function registerCommunityAdvancedRoutes(app, ctx) {
  const { db: getDb, saveDb, requireUser, id, now, cleanText, audit, io } = ctx;
  const db = () => getDb();
  const workspaceFor = (req, res) => {
    const w = db().workspaces.find(x => x.id === cleanText(req.params.workspaceId, 100));
    if (!w || !(w.members || []).some(m => m.userId === req.user.id)) {
      res.status(404).json({ error: 'Server tidak ditemukan atau kamu bukan anggota.' });
      return null;
    }
    return w;
  };
  const channelFor = (w, channelId) => (w.channels || []).find(c => c.id === cleanText(channelId, 100));
  const allowed = (w, userId, permission) => hasWorkspacePermission(w, userId, permission);
  const isStage = (w, channelId) => {
    const channel = channelFor(w, channelId);
    return channel && channel.type === 'stage' ? channel : null;
  };
  const cleanEvent = (event) => ({
    id: event.id, workspaceId: event.workspaceId, channelId: event.channelId,
    title: event.title, description: event.description, location: event.location,
    startAt: event.startAt, endAt: event.endAt, timezone: event.timezone,
    status: event.status, createdBy: event.createdBy, createdAt: event.createdAt,
    goingCount: (event.rsvps || []).filter(x => x.status === 'going').length,
    interestedCount: (event.rsvps || []).filter(x => x.status === 'interested').length,
    myRsvp: (event.rsvps || []).find(x => x.userId === event.viewerId)?.status || 'none'
  });

  // Scheduled community events with explicit RSVP states.
  app.get('/api/workspaces/:workspaceId/events', requireUser, (req, res) => {
    const w = workspaceFor(req, res); if (!w) return;
    const events = (db().workspaceEvents || []).filter(e => e.workspaceId === w.id && e.status !== 'deleted')
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .map(e => cleanEvent({ ...e, viewerId: req.user.id }));
    res.json({ events });
  });
  app.post('/api/workspaces/:workspaceId/events', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      if (!allowed(w, req.user.id, 'manageEvents')) return res.status(403).json({ error: 'Izin manageEvents diperlukan.' });
      const title = cleanText(req.body?.title, 120);
      const description = cleanText(req.body?.description, 2000);
      const channelId = cleanText(req.body?.channelId, 100);
      const channel = channelId ? channelFor(w, channelId) : null;
      const startMs = Date.parse(req.body?.startAt || '');
      const endMs = Date.parse(req.body?.endAt || '');
      if (title.length < 3) return res.status(400).json({ error: 'Judul event minimal 3 karakter.' });
      if (channelId && (!channel || channel.type === 'category')) return res.status(400).json({ error: 'Channel event tidak valid.' });
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < Date.now() - 60_000 || endMs <= startMs || endMs - startMs > 7 * 86400_000) {
        return res.status(400).json({ error: 'Waktu event tidak valid. Durasi maksimum 7 hari.' });
      }
      const event = {
        id: id('wev_'), workspaceId: w.id, channelId: channel?.id || null,
        title, description, location: cleanText(req.body?.location, 180),
        startAt: new Date(startMs).toISOString(), endAt: new Date(endMs).toISOString(),
        timezone: cleanText(req.body?.timezone || 'Asia/Jakarta', 64),
        status: 'scheduled', createdBy: req.user.id, createdAt: now(), rsvps: []
      };
      db().workspaceEvents.push(event); audit(req.user.id, 'workspace.event.create', event.id, event.title); await saveDb();
      io.to(`workspace:${w.id}`).emit('workspace:event:new', cleanEvent({ ...event, viewerId: req.user.id }));
      res.status(201).json({ event: cleanEvent({ ...event, viewerId: req.user.id }) });
    } catch (e) { next(e); }
  });
  app.patch('/api/workspaces/:workspaceId/events/:eventId', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      const event = (db().workspaceEvents || []).find(e => e.id === cleanText(req.params.eventId, 100) && e.workspaceId === w.id);
      if (!event) return res.status(404).json({ error: 'Event tidak ditemukan.' });
      if (event.createdBy !== req.user.id && !allowed(w, req.user.id, 'manageEvents')) return res.status(403).json({ error: 'Hanya pembuat atau pengelola event yang dapat mengubahnya.' });
      if (req.body?.title !== undefined) { const title = cleanText(req.body.title, 120); if (title.length < 3) return res.status(400).json({ error: 'Judul event minimal 3 karakter.' }); event.title = title; }
      if (req.body?.description !== undefined) event.description = cleanText(req.body.description, 2000);
      if (req.body?.location !== undefined) event.location = cleanText(req.body.location, 180);
      if (req.body?.status !== undefined) { if (!EVENT_STATUSES.has(req.body.status)) return res.status(400).json({ error: 'Status event tidak valid.' }); event.status = req.body.status; }
      if (req.body?.startAt !== undefined || req.body?.endAt !== undefined) {
        const startMs = Date.parse(req.body?.startAt ?? event.startAt), endMs = Date.parse(req.body?.endAt ?? event.endAt);
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs || endMs - startMs > 7 * 86400_000) return res.status(400).json({ error: 'Rentang waktu event tidak valid.' });
        event.startAt = new Date(startMs).toISOString(); event.endAt = new Date(endMs).toISOString();
      }
      event.updatedAt = now(); await saveDb(); io.to(`workspace:${w.id}`).emit('workspace:event:update', { id: event.id, status: event.status });
      res.json({ event: cleanEvent({ ...event, viewerId: req.user.id }) });
    } catch (e) { next(e); }
  });
  app.post('/api/workspaces/:workspaceId/events/:eventId/rsvp', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      const event = (db().workspaceEvents || []).find(e => e.id === cleanText(req.params.eventId, 100) && e.workspaceId === w.id && e.status === 'scheduled');
      if (!event) return res.status(404).json({ error: 'Event tidak ditemukan atau sudah dibatalkan.' });
      const status = String(req.body?.status || 'interested');
      if (!RSVP_VALUES.has(status)) return res.status(400).json({ error: 'Status RSVP tidak valid.' });
      const row = (event.rsvps || []).find(x => x.userId === req.user.id);
      if (row) { row.status = status; row.updatedAt = now(); }
      else { event.rsvps.push({ userId: req.user.id, status, createdAt: now() }); }
      await saveDb();
      io.to(`workspace:${w.id}`).emit('workspace:event:rsvp', { eventId: event.id, goingCount: event.rsvps.filter(x => x.status === 'going').length, interestedCount: event.rsvps.filter(x => x.status === 'interested').length });
      res.json({ event: cleanEvent({ ...event, viewerId: req.user.id }) });
    } catch (e) { next(e); }
  });

  // Disclosed community AutoMod. It only evaluates messages submitted to community channels.
  app.get('/api/workspaces/:workspaceId/automod/rules', requireUser, (req, res) => {
    const w = workspaceFor(req, res); if (!w) return;
    if (!allowed(w, req.user.id, 'manageAutomod')) return res.status(403).json({ error: 'Izin manageAutomod diperlukan.' });
    res.json({ rules: (db().workspaceAutomodRules || []).filter(r => r.workspaceId === w.id).map(({ workspaceId, ...r }) => r) });
  });
  app.post('/api/workspaces/:workspaceId/automod/rules', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      if (!allowed(w, req.user.id, 'manageAutomod')) return res.status(403).json({ error: 'Izin manageAutomod diperlukan.' });
      const rule = normalizeAutomodRule(req.body, id, now);
      if (!rule) return res.status(400).json({ error: 'Rule AutoMod tidak valid.' });
      rule.workspaceId = w.id; (db().workspaceAutomodRules ||= []).push(rule);
      audit(req.user.id, 'workspace.automod.rule.create', rule.id, `${rule.type}:${rule.action}`); await saveDb();
      res.status(201).json({ rule: { ...rule, workspaceId: undefined } });
    } catch (e) { next(e); }
  });
  app.patch('/api/workspaces/:workspaceId/automod/rules/:ruleId', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      if (!allowed(w, req.user.id, 'manageAutomod')) return res.status(403).json({ error: 'Izin manageAutomod diperlukan.' });
      const rule = (db().workspaceAutomodRules || []).find(r => r.id === cleanText(req.params.ruleId, 100) && r.workspaceId === w.id);
      if (!rule) return res.status(404).json({ error: 'Rule tidak ditemukan.' });
      if (typeof req.body?.enabled === 'boolean') rule.enabled = req.body.enabled;
      if (req.body?.action !== undefined) { if (!AUTOMOD_ACTIONS.has(req.body.action)) return res.status(400).json({ error: 'Aksi AutoMod tidak valid.' }); rule.action = req.body.action; }
      audit(req.user.id, 'workspace.automod.rule.update', rule.id); await saveDb(); res.json({ rule: { ...rule, workspaceId: undefined } });
    } catch (e) { next(e); }
  });
  app.delete('/api/workspaces/:workspaceId/automod/rules/:ruleId', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      if (!allowed(w, req.user.id, 'manageAutomod')) return res.status(403).json({ error: 'Izin manageAutomod diperlukan.' });
      const list = db().workspaceAutomodRules || []; const before = list.length;
      db().workspaceAutomodRules = list.filter(r => !(r.workspaceId === w.id && r.id === cleanText(req.params.ruleId, 100)));
      if (before === db().workspaceAutomodRules.length) return res.status(404).json({ error: 'Rule tidak ditemukan.' });
      audit(req.user.id, 'workspace.automod.rule.delete', req.params.ruleId); await saveDb(); res.json({ ok: true });
    } catch (e) { next(e); }
  });
  app.get('/api/workspaces/:workspaceId/automod/queue', requireUser, (req, res) => {
    const w = workspaceFor(req, res); if (!w) return;
    if (!allowed(w, req.user.id, 'manageAutomod')) return res.status(403).json({ error: 'Izin manageAutomod diperlukan.' });
    const rows = (db().workspaceModerationQueue || []).filter(x => x.workspaceId === w.id && x.status === 'pending').slice(-200).reverse();
    res.json({ items: rows.map(({ workspaceId, ...x }) => x) });
  });
  app.patch('/api/workspaces/:workspaceId/automod/queue/:itemId', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      if (!allowed(w, req.user.id, 'manageAutomod')) return res.status(403).json({ error: 'Izin manageAutomod diperlukan.' });
      const item = (db().workspaceModerationQueue || []).find(x => x.id === cleanText(req.params.itemId, 100) && x.workspaceId === w.id && x.status === 'pending');
      if (!item) return res.status(404).json({ error: 'Item antrean tidak ditemukan.' });
      const decision = String(req.body?.decision || 'dismiss');
      if (!['dismiss', 'remove'].includes(decision)) return res.status(400).json({ error: 'Keputusan tidak valid.' });
      item.status = decision === 'remove' ? 'removed' : 'dismissed'; item.reviewedBy = req.user.id; item.reviewedAt = now();
      if (decision === 'remove' && item.messageId) {
        const message = db().workspaceMessages.find(m => m.id === item.messageId && m.workspaceId === w.id && !m.deletedAt);
        if (message) { message.deletedAt = now(); message.text = ''; message.poll = null; io.to(`workspace:${w.id}:channel:${message.channelId}`).emit('workspace:message:delete', { messageId: message.id }); }
      }
      audit(req.user.id, `workspace.automod.queue.${decision}`, item.id, item.ruleName || ''); await saveDb(); res.json({ ok: true, status: item.status });
    } catch (e) { next(e); }
  });

  // Stage channels: listeners may join the SFU, speakers require a role or moderator approval.
  app.get('/api/workspaces/:workspaceId/channels/:channelId/stage', requireUser, (req, res) => {
    const w = workspaceFor(req, res); if (!w) return;
    const channel = isStage(w, req.params.channelId);
    if (!channel || !hasWorkspacePermission(w, req.user.id, 'connectVoice', channel)) return res.status(404).json({ error: 'Stage tidak ditemukan.' });
    const pending = (db().workspaceStageSpeakers || []).filter(x => x.workspaceId === w.id && x.channelId === channel.id && x.status === 'pending');
    const speakers = (db().workspaceStageSpeakers || []).filter(x => x.workspaceId === w.id && x.channelId === channel.id && x.status === 'approved');
    const canModerate = allowed(w, req.user.id, 'manageStage');
    const me = (db().workspaceStageSpeakers || []).find(x => x.workspaceId === w.id && x.channelId === channel.id && x.userId === req.user.id && ['pending', 'approved'].includes(x.status));
    const publicRows = rows => rows.map(x => ({ id: x.id, userId: x.userId, status: x.status, createdAt: x.createdAt, user: (() => { const u = db().users.find(y => y.id === x.userId); return u ? { id: u.id, username: u.username, displayName: u.displayName } : null; })() }));
    res.json({ stage: { canModerate, myStatus: me?.status || 'audience', speakers: publicRows(speakers), requests: canModerate ? publicRows(pending) : [] } });
  });
  app.post('/api/workspaces/:workspaceId/channels/:channelId/stage/request', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      const channel = isStage(w, req.params.channelId);
      if (!channel || !hasWorkspacePermission(w, req.user.id, 'connectVoice', channel)) return res.status(404).json({ error: 'Stage tidak ditemukan.' });
      const existing = (db().workspaceStageSpeakers || []).find(x => x.workspaceId === w.id && x.channelId === channel.id && x.userId === req.user.id && ['pending', 'approved'].includes(x.status));
      if (existing) return res.json({ request: { id: existing.id, status: existing.status } });
      const maySpeak = hasWorkspacePermission(w, req.user.id, 'speak', channel) || allowed(w, req.user.id, 'manageStage');
      const request = { id: id('stg_'), workspaceId: w.id, channelId: channel.id, userId: req.user.id, status: maySpeak ? 'approved' : 'pending', createdAt: now(), updatedAt: now() };
      (db().workspaceStageSpeakers ||= []).push(request); await saveDb();
      io.to(`workspace:${w.id}`).emit('workspace:stage:update', { channelId: channel.id });
      res.status(201).json({ request: { id: request.id, status: request.status } });
    } catch (e) { next(e); }
  });
  app.post('/api/workspaces/:workspaceId/channels/:channelId/stage/requests/:requestId/approve', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      const channel = isStage(w, req.params.channelId);
      if (!channel || !allowed(w, req.user.id, 'manageStage')) return res.status(403).json({ error: 'Izin manageStage diperlukan.' });
      const request = (db().workspaceStageSpeakers || []).find(x => x.id === cleanText(req.params.requestId, 100) && x.workspaceId === w.id && x.channelId === channel.id && x.status === 'pending');
      if (!request) return res.status(404).json({ error: 'Permintaan pembicara tidak ditemukan.' });
      request.status = 'approved'; request.reviewedBy = req.user.id; request.updatedAt = now(); audit(req.user.id, 'workspace.stage.approve', request.userId, channel.name); await saveDb();
      io.to(`workspace:${w.id}`).emit('workspace:stage:update', { channelId: channel.id }); res.json({ ok: true, status: request.status });
    } catch (e) { next(e); }
  });
  app.post('/api/workspaces/:workspaceId/channels/:channelId/stage/requests/:requestId/deny', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      const channel = isStage(w, req.params.channelId);
      if (!channel || !allowed(w, req.user.id, 'manageStage')) return res.status(403).json({ error: 'Izin manageStage diperlukan.' });
      const request = (db().workspaceStageSpeakers || []).find(x => x.id === cleanText(req.params.requestId, 100) && x.workspaceId === w.id && x.channelId === channel.id && x.status === 'pending');
      if (!request) return res.status(404).json({ error: 'Permintaan pembicara tidak ditemukan.' });
      request.status = 'denied'; request.reviewedBy = req.user.id; request.updatedAt = now(); audit(req.user.id, 'workspace.stage.deny', request.userId, channel.name); await saveDb();
      io.to(`workspace:${w.id}`).emit('workspace:stage:update', { channelId: channel.id }); res.json({ ok: true, status: request.status });
    } catch (e) { next(e); }
  });
  app.delete('/api/workspaces/:workspaceId/channels/:channelId/stage/speaker', requireUser, async (req, res, next) => {
    try {
      const w = workspaceFor(req, res); if (!w) return;
      const channel = isStage(w, req.params.channelId);
      if (!channel) return res.status(404).json({ error: 'Stage tidak ditemukan.' });
      const row = (db().workspaceStageSpeakers || []).find(x => x.workspaceId === w.id && x.channelId === channel.id && x.userId === req.user.id && ['pending', 'approved'].includes(x.status));
      if (!row) return res.status(404).json({ error: 'Kamu belum meminta menjadi pembicara.' });
      row.status = 'left'; row.updatedAt = now(); await saveDb();
      io.to(`workspace:${w.id}`).emit('workspace:stage:update', { channelId: channel.id }); res.json({ ok: true });
    } catch (e) { next(e); }
  });
}

module.exports = { registerCommunityAdvancedRoutes, normalizeAutomodRule, evaluateAutomod, AUTOMOD_TYPES, AUTOMOD_ACTIONS };
