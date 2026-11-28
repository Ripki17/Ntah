'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const execFileAsync = promisify(execFile);
const policy = require('./extended-feature-policy');

const DOC_MIMES = new Set(['application/pdf', 'text/plain', 'text/markdown', 'text/csv', 'application/json', 'application/zip', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/octet-stream']);
const ALLOWED_EVENT_RSVP = new Set(['going', 'maybe', 'declined']);

function eventVisible(event, userId, database, findConversationFor) {
  if (event.visibility === 'public') return true;
  if (event.workspaceId) return (database.workspaces || []).some(w => w.id === event.workspaceId && w.members?.some(m => m.userId === userId));
  if (event.conversationId) return !!findConversationFor(userId, event.conversationId);
  return event.creatorId === userId;
}

function safePublicProfile(user) {
  if (!user || user.publicProfileVisible === false) return null;
  return {
    id: user.id,
    handle: user.publicHandle || user.username,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio || '',
    photoUrl: user.photoUrl || null,
    profileBanner: user.profileBanner || null,
    statusEmoji: user.statusEmoji || '',
    profileTheme: user.profileTheme || 'default',
    createdAt: user.createdAt
  };
}

function registerExtendedPlatformRoutes(app, ctx) {
  const {
    db: getDb, saveDb, requireUser, id, now, cleanText, audit, io,
    safeUser, findConversationFor, mediaDir, maxUploadBytes
  } = ctx;
  const database = () => getDb();
  const pushToConversation = (conversationId, event, payload) => {
    if (io) io.to(conversationId).emit(event, payload);
    const c = database().conversations.find(x => x.id === conversationId);
    for (const uid of c?.members || []) io?.to(`user:${uid}`).emit(event, payload);
  };
  const isAudioMessage = m => ['audio', 'ptv'].includes(String(m?.type || m?.messageType || '').toLowerCase()) || ['audio', 'audio_message', 'ptv'].includes(String(m?.payload?._rkaType || m?.payload?.k || '').toLowerCase());
  const isOwnedMedia = (mediaId, userId) => database().media.find(x => x.id === mediaId && x.ownerId === userId) || null;
  const canSeeMedia = (media, userId) => {
    if (!media) return false;
    if (media.ownerId === userId) return true;
    const shared = database().messages.some(m => {
      if (!findConversationFor(userId, m.conversationId) || m.deletedForEveryone || (m.hiddenFor || []).includes(userId)) return false;
      if (m.mediaId === media.id) return !(m.viewOnce && (m.viewOnceOpenedBy || []).includes(userId));
      const payload = m.payload || m.presentation?.payload || {};
      return ['album', 'file_bundle'].includes(String(m.type || payload._rkaType || '').toLowerCase()) && Array.isArray(payload.items) && payload.items.some(item => (typeof item === 'string' ? item : item?.mediaId || item?.media_id) === media.id);
    });
    return shared || database().statuses.some(s => s.mediaId === media.id && Date.parse(s.expiresAt) > Date.now() && s.userId === userId) ||
      database().channelPosts.some(p => p.mediaId === media.id && (database().channels.find(ch => ch.id === p.channelId)?.members || []).some(m => (typeof m === 'string' ? m : m.userId) === userId));
  };

  // Public handle/profile management. Public-profile data is deliberately narrower than account data.
  app.get('/api/me/public-profile', requireUser, (req, res) => {
    const u = req.user;
    res.json({ profile: { handle: u.publicHandle || u.username, visible: u.publicProfileVisible !== false, showMutualContacts: u.showMutualContacts !== false } });
  });
  app.patch('/api/me/public-profile', requireUser, async (req, res, next) => {
    try {
      if (req.body?.handle !== undefined) {
        const handle = policy.normalizePublicHandle(req.body.handle);
        if (!handle) return res.status(400).json({ error: 'Handle harus 3–24 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.' });
        if (database().users.some(u => u.id !== req.user.id && String(u.publicHandle || u.username || '').toLowerCase() === handle)) return res.status(409).json({ error: 'Handle sudah digunakan.' });
        req.user.publicHandle = handle;
      }
      if (req.body?.visible !== undefined) {
        if (typeof req.body.visible !== 'boolean') return res.status(400).json({ error: 'visible harus boolean.' });
        req.user.publicProfileVisible = req.body.visible;
      }
      if (req.body?.showMutualContacts !== undefined) {
        if (typeof req.body.showMutualContacts !== 'boolean') return res.status(400).json({ error: 'showMutualContacts harus boolean.' });
        req.user.showMutualContacts = req.body.showMutualContacts;
      }
      await saveDb(); audit(req.user.id, 'profile.public.update', req.user.id, req.user.publicHandle || req.user.username);
      res.json({ profile: { handle: req.user.publicHandle || req.user.username, visible: req.user.publicProfileVisible !== false, showMutualContacts: req.user.showMutualContacts !== false } });
    } catch (e) { next(e); }
  });
  app.get('/api/public/profiles/:handle', requireUser, (req, res) => {
    const handle = policy.normalizePublicHandle(req.params.handle);
    if (!handle) return res.status(404).json({ error: 'Profil tidak ditemukan.' });
    const user = database().users.find(u => String(u.publicHandle || u.username || '').toLowerCase() === handle && !u.banned);
    const profile = safePublicProfile(user);
    if (!profile) return res.status(404).json({ error: 'Profil tidak ditemukan atau disembunyikan.' });
    res.setHeader('Cache-Control', 'private, max-age=30');
    res.json({ profile });
  });

  // Mutual groups and privacy-respecting mutual-contact counts.
  app.get('/api/users/:id/mutual', requireUser, (req, res) => {
    const targetId = cleanText(req.params.id, 100);
    const target = database().users.find(u => u.id === targetId && !u.banned);
    if (!target || target.id === req.user.id) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    const groups = database().conversations.filter(c => c.type === 'group' && c.members?.includes(req.user.id) && c.members?.includes(target.id))
      .slice(0, 50).map(c => ({ id: c.id, name: c.name || 'Grup', memberCount: c.members.length }));
    const myContacts = new Set(database().contacts.filter(c => c.ownerId === req.user.id).map(c => c.contactUserId));
    const theirContacts = new Set(database().contacts.filter(c => c.ownerId === target.id).map(c => c.contactUserId));
    const mutualIds = [...myContacts].filter(uid => uid !== req.user.id && uid !== target.id && theirContacts.has(uid));
    const canShowMutual = target.showMutualContacts !== false;
    const mutualContacts = canShowMutual ? mutualIds.slice(0, 20).map(uid => safePublicProfile(database().users.find(u => u.id === uid))).filter(Boolean) : [];
    res.json({ mutualGroups: groups, mutualGroupCount: groups.length, mutualContactCount: canShowMutual ? mutualIds.length : null, mutualContacts });
  });

  // Channel discovery only exposes explicitly public channels and safe metadata.
  app.get('/api/channels/discover', requireUser, (req, res) => {
    const q = cleanText(req.query.q, 80).toLocaleLowerCase();
    const sort = ['newest', 'popular'].includes(String(req.query.sort)) ? String(req.query.sort) : 'popular';
    const rows = database().channels.filter(ch => ch.visibility === 'public' && (!q || `${ch.name} ${ch.description || ''} ${ch.cat || ''}`.toLocaleLowerCase().includes(q)))
      .sort((a, b) => sort === 'newest' ? String(b.createdAt).localeCompare(String(a.createdAt)) : (b.members?.length || 0) - (a.members?.length || 0))
      .slice(0, 50).map(ch => ({ id: ch.id, name: ch.name, description: ch.description || '', category: ch.cat || 'Umum', photoUrl: ch.photoUrl || ch.nativePhoto || null, memberCount: (ch.members || []).length, joined: (ch.members || []).some(m => (typeof m === 'string' ? m : m.userId) === req.user.id), createdAt: ch.createdAt }));
    res.json({ channels: rows });
  });

  // Community calendar: events can be public, workspace-scoped, or conversation-scoped.
  app.get('/api/community/events', requireUser, (req, res) => {
    const from = req.query.from ? Date.parse(String(req.query.from)) : Date.now() - 30 * 86400000;
    const to = req.query.to ? Date.parse(String(req.query.to)) : Date.now() + 180 * 86400000;
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > 370 * 86400000) return res.status(400).json({ error: 'Rentang kalender tidak valid; maksimal 370 hari.' });
    const events = (database().communityEvents || []).filter(e => !e.deletedAt && Date.parse(e.endsAt) >= from && Date.parse(e.startsAt) <= to && eventVisible(e, req.user.id, database(), findConversationFor))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 300).map(e => {
        const rsvps = (database().communityEventRsvps || []).filter(r => r.eventId === e.id);
        return { ...e, creatorId: undefined, attendees: { going: rsvps.filter(r => r.status === 'going').length, maybe: rsvps.filter(r => r.status === 'maybe').length }, myStatus: rsvps.find(r => r.userId === req.user.id)?.status || null };
      });
    res.json({ events });
  });
  app.post('/api/community/events', requireUser, async (req, res, next) => {
    try {
      const title = cleanText(req.body?.title, 120), description = cleanText(req.body?.description, 2000);
      const startsAt = Date.parse(String(req.body?.startsAt || '')), endsAt = Date.parse(String(req.body?.endsAt || ''));
      if (!title || !Number.isFinite(startsAt) || !Number.isFinite(endsAt) || startsAt < Date.now() - 60000 || endsAt <= startsAt || endsAt - startsAt > 7 * 86400000 || startsAt > Date.now() + 365 * 86400000) return res.status(400).json({ error: 'Judul atau waktu acara tidak valid.' });
      const workspaceId = cleanText(req.body?.workspaceId, 100), conversationId = cleanText(req.body?.conversationId, 100);
      let visibility = req.body?.visibility === 'public' ? 'public' : 'members';
      if (workspaceId) {
        const workspace = database().workspaces.find(w => w.id === workspaceId && w.members?.some(m => m.userId === req.user.id));
        if (!workspace || !require('../lib/parity-routes').hasWorkspacePermission(workspace, req.user.id, 'manageEvents')) return res.status(403).json({ error: 'Izin manageEvents diperlukan di workspace.' });
        visibility = 'members';
      }
      if (conversationId) {
        const conversation = findConversationFor(req.user.id, conversationId);
        if (!conversation) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
        if (conversation.type === 'group' && conversation.ownerId !== req.user.id && !(conversation.admins || []).includes(req.user.id)) return res.status(403).json({ error: 'Hanya admin grup yang dapat membuat event.' });
        visibility = 'members';
      }
      const event = { id: id('evt_'), creatorId: req.user.id, title, description, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(), location: cleanText(req.body?.location, 240), visibility, workspaceId: workspaceId || null, conversationId: conversationId || null, createdAt: now(), updatedAt: now() };
      (database().communityEvents ||= []).push(event); await saveDb();
      if (workspaceId) io?.to(`workspace:${workspaceId}`).emit('community:event:new', { event });
      if (conversationId) pushToConversation(conversationId, 'community:event:new', { event });
      res.status(201).json({ event });
    } catch (e) { next(e); }
  });
  app.post('/api/community/events/:id/rsvp', requireUser, async (req, res, next) => {
    try {
      const event = (database().communityEvents || []).find(x => x.id === cleanText(req.params.id, 100));
      if (!event || event.deletedAt || !eventVisible(event, req.user.id, database(), findConversationFor)) return res.status(404).json({ error: 'Acara tidak ditemukan.' });
      const status = cleanText(req.body?.status, 16);
      if (!ALLOWED_EVENT_RSVP.has(status)) return res.status(400).json({ error: 'Status RSVP tidak valid.' });
      database().communityEventRsvps ||= [];
      let row = database().communityEventRsvps.find(x => x.eventId === event.id && x.userId === req.user.id);
      if (!row) { row = { id: id('ersvp_'), eventId: event.id, userId: req.user.id, createdAt: now() }; database().communityEventRsvps.push(row); }
      row.status = status; row.updatedAt = now(); await saveDb();
      const counts = { going: 0, maybe: 0, declined: 0 };
      for (const r of database().communityEventRsvps.filter(x => x.eventId === event.id)) counts[r.status]++;
      const payload = { eventId: event.id, counts, userId: req.user.id, status };
      if (event.workspaceId) io?.to(`workspace:${event.workspaceId}`).emit('community:event:rsvp', payload);
      if (event.conversationId) pushToConversation(event.conversationId, 'community:event:rsvp', payload);
      res.json({ ok: true, status, counts });
    } catch (e) { next(e); }
  });
  app.delete('/api/community/events/:id', requireUser, async (req, res, next) => {
    try {
      const event = (database().communityEvents || []).find(x => x.id === cleanText(req.params.id, 100));
      if (!event || event.creatorId !== req.user.id) return res.status(404).json({ error: 'Acara tidak ditemukan atau bukan milikmu.' });
      event.deletedAt = now(); await saveDb();
      database().communityEventRsvps = (database().communityEventRsvps || []).filter(x => x.eventId !== event.id);
      await saveDb(); res.json({ ok: true });
    } catch (e) { next(e); }
  });

  // Message revision history: old plaintext is kept only for ordinary, non-ephemeral messages.
  app.get('/api/messages/:id/history', requireUser, (req, res) => {
    const message = database().messages.find(m => m.id === cleanText(req.params.id, 100));
    if (!message || !findConversationFor(req.user.id, message.conversationId) || message.deletedForEveryone || (message.hiddenFor || []).includes(req.user.id) || message.encryption || message.encrypted || message.viewOnce || message.viewOnceText) return res.status(404).json({ error: 'Riwayat pesan tidak tersedia.' });
    const revisions = (database().messageEdits || []).filter(x => x.messageId === message.id).sort((a, b) => a.revision - b.revision).slice(-20);
    res.json({ messageId: message.id, current: { text: message.text || '', editedAt: message.editedAt || null }, revisions: revisions.map(x => ({ revision: x.revision, text: x.text, editedAt: x.editedAt })) });
  });

  // Explicit transcription uses either user-provided speech text or a configured OpenAI-compatible audio endpoint.
  app.get('/api/messages/:id/transcript', requireUser, (req, res) => {
    const message = database().messages.find(m => m.id === cleanText(req.params.id, 100));
    if (!message || !findConversationFor(req.user.id, message.conversationId) || (message.hiddenFor || []).includes(req.user.id) || message.encryption || message.encrypted || message.viewOnce || message.viewOnceText || message.deletedForEveryone || !isAudioMessage(message)) return res.status(404).json({ error: 'Transkrip tidak ditemukan untuk pesan ini.' });
    const row = (database().mediaTranscripts || []).find(x => x.messageId === message.id);
    res.json({ transcript: row ? { text: row.text, source: row.source, updatedAt: row.updatedAt, language: row.language || null } : null });
  });
  app.put('/api/messages/:id/transcript', requireUser, async (req, res, next) => {
    try {
      const message = database().messages.find(m => m.id === cleanText(req.params.id, 100));
      if (!message || message.senderId !== req.user.id || (message.hiddenFor || []).includes(req.user.id) || message.encryption || message.encrypted || message.viewOnce || message.viewOnceText || !isAudioMessage(message) || message.deletedForEveryone) return res.status(404).json({ error: 'Pesan audio milikmu tidak ditemukan.' });
      const text = policy.normalizeTranscript(req.body?.text);
      let row = (database().mediaTranscripts || []).find(x => x.messageId === message.id);
      if (!row) { row = { id: id('tr_'), messageId: message.id, conversationId: message.conversationId, ownerId: req.user.id, createdAt: now() }; (database().mediaTranscripts ||= []).push(row); }
      row.text = text; row.source = 'manual'; row.language = cleanText(req.body?.language, 16) || null; row.updatedAt = now(); await saveDb();
      pushToConversation(message.conversationId, 'message:transcript', { messageId: message.id, transcript: { text, source: row.source, updatedAt: row.updatedAt, language: row.language } });
      res.json({ transcript: { text, source: row.source, updatedAt: row.updatedAt, language: row.language } });
    } catch (e) { if (e instanceof TypeError) return res.status(400).json({ error: e.message }); next(e); }
  });
  app.post('/api/messages/:id/transcribe', requireUser, async (req, res, next) => {
    try {
      const message = database().messages.find(m => m.id === cleanText(req.params.id, 100));
      const conversation = message && findConversationFor(req.user.id, message.conversationId);
      if (!message || !conversation || message.senderId !== req.user.id || (message.hiddenFor || []).includes(req.user.id) || message.encryption || message.encrypted || message.viewOnce || message.viewOnceText || !isAudioMessage(message) || !message.mediaId || message.deletedForEveryone) return res.status(404).json({ error: 'Pesan audio milikmu tidak ditemukan.' });
      const endpoint = String(process.env.TRANSCRIPTION_API_URL || '').trim(), key = String(process.env.TRANSCRIPTION_API_KEY || '').trim();
      if (!endpoint || !key) return res.status(503).json({ error: 'Transkripsi otomatis belum dikonfigurasi. Atur TRANSCRIPTION_API_URL dan TRANSCRIPTION_API_KEY, atau simpan transkrip manual.' });
      let parsed; try { parsed = new URL(endpoint); } catch { return res.status(503).json({ error: 'Endpoint transkripsi tidak valid.' }); }
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return res.status(503).json({ error: 'Endpoint transkripsi harus URL HTTPS tanpa kredensial.' });
      const media = database().media.find(m => m.id === message.mediaId);
      if (!canSeeMedia(media, req.user.id)) return res.status(403).json({ error: 'Akses media tidak diizinkan.' });
      const filePath = path.join(mediaDir(), media.diskName), buffer = await fs.promises.readFile(filePath);
      if (buffer.length > 25 * 1024 * 1024) return res.status(413).json({ error: 'Audio terlalu besar untuk transkripsi.' });
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: media.mime || 'audio/mpeg' }), media.originalName || 'voice.m4a');
      form.append('model', String(process.env.TRANSCRIPTION_MODEL || 'whisper-1'));
      if (req.body?.language) form.append('language', cleanText(req.body.language, 16));
      const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(90000) });
      const responseJson = await response.json().catch(() => ({}));
      if (!response.ok) return res.status(502).json({ error: cleanText(responseJson.error?.message || responseJson.error || 'Provider transkripsi gagal.', 240) });
      const text = policy.normalizeTranscript(responseJson.text || responseJson.transcript || '');
      let row = (database().mediaTranscripts || []).find(x => x.messageId === message.id);
      if (!row) { row = { id: id('tr_'), messageId: message.id, conversationId: message.conversationId, ownerId: req.user.id, createdAt: now() }; (database().mediaTranscripts ||= []).push(row); }
      row.text = text; row.source = 'provider'; row.language = cleanText(responseJson.language || req.body?.language, 16) || null; row.updatedAt = now(); await saveDb();
      pushToConversation(message.conversationId, 'message:transcript', { messageId: message.id, transcript: { text, source: row.source, updatedAt: row.updatedAt, language: row.language } });
      res.json({ transcript: { text, source: row.source, updatedAt: row.updatedAt, language: row.language } });
    } catch (e) { if (e instanceof TypeError) return res.status(400).json({ error: e.message }); if (e.name === 'TimeoutError' || e.name === 'AbortError') return res.status(504).json({ error: 'Transkripsi melewati batas waktu.' }); next(e); }
  });

  // Sticker pack catalog/installation and owner-scoped pack editing.
  app.get('/api/stickers/discover', requireUser, (req, res) => {
    const q = cleanText(req.query.q, 80).toLocaleLowerCase();
    const packs = (database().stickerPacks || []).filter(p => p.visibility === 'public' && (!q || p.name.toLocaleLowerCase().includes(q)))
      .slice(0, 100).map(p => ({ id: p.id, name: p.name, coverMediaId: p.coverMediaId || p.mediaIds?.[0] || null, stickerCount: p.mediaIds?.length || 0, ownerId: p.ownerId }));
    res.json({ packs });
  });
  app.get('/api/stickers/installed', requireUser, (req, res) => {
    const installed = (database().stickerPackInstalls || []).filter(x => x.userId === req.user.id).map(x => x.packId);
    res.json({ packs: (database().stickerPacks || []).filter(p => installed.includes(p.id) || p.ownerId === req.user.id).map(p => ({ id: p.id, name: p.name, mediaIds: p.mediaIds || [], ownerId: p.ownerId, visibility: p.visibility || 'private' })) });
  });
  app.post('/api/stickers/packs/:id/install', requireUser, async (req, res, next) => {
    try {
      const pack = (database().stickerPacks || []).find(p => p.id === cleanText(req.params.id, 100) && (p.visibility === 'public' || p.ownerId === req.user.id));
      if (!pack) return res.status(404).json({ error: 'Paket stiker tidak ditemukan.' });
      database().stickerPackInstalls ||= [];
      if (!database().stickerPackInstalls.some(x => x.packId === pack.id && x.userId === req.user.id)) database().stickerPackInstalls.push({ id: id('stki_'), packId: pack.id, userId: req.user.id, installedAt: now() });
      await saveDb(); res.json({ ok: true, packId: pack.id });
    } catch (e) { next(e); }
  });
  app.delete('/api/stickers/packs/:id/install', requireUser, async (req, res, next) => {
    try { database().stickerPackInstalls = (database().stickerPackInstalls || []).filter(x => !(x.packId === cleanText(req.params.id, 100) && x.userId === req.user.id)); await saveDb(); res.json({ ok: true }); }
    catch (e) { next(e); }
  });
  app.patch('/api/stickers/packs/:id', requireUser, async (req, res, next) => {
    try {
      const pack = (database().stickerPacks || []).find(p => p.id === cleanText(req.params.id, 100) && p.ownerId === req.user.id);
      if (!pack) return res.status(404).json({ error: 'Paket stiker tidak ditemukan.' });
      if (req.body?.name !== undefined) { const name = cleanText(req.body.name, 80); if (!name) return res.status(400).json({ error: 'Nama paket wajib.' }); pack.name = name; }
      if (req.body?.visibility !== undefined) { if (!['public', 'private'].includes(req.body.visibility)) return res.status(400).json({ error: 'Visibilitas tidak valid.' }); pack.visibility = req.body.visibility; }
      if (req.body?.coverMediaId !== undefined) { const mid = cleanText(req.body.coverMediaId, 100); if (mid && !pack.mediaIds.includes(mid)) return res.status(400).json({ error: 'Cover harus menjadi anggota paket.' }); pack.coverMediaId = mid || null; }
      pack.updatedAt = now(); await saveDb(); res.json({ pack });
    } catch (e) { next(e); }
  });
  app.post('/api/stickers/packs/:id/items', requireUser, async (req, res, next) => {
    try {
      const pack = (database().stickerPacks || []).find(p => p.id === cleanText(req.params.id, 100) && p.ownerId === req.user.id);
      const media = isOwnedMedia(cleanText(req.body?.mediaId, 100), req.user.id);
      if (!pack || !media || !String(media.mime).startsWith('image/')) return res.status(404).json({ error: 'Paket atau media stiker tidak ditemukan.' });
      pack.mediaIds = [...new Set([...(pack.mediaIds || []), media.id])].slice(0, 120); pack.updatedAt = now(); await saveDb(); res.json({ pack });
    } catch (e) { next(e); }
  });
  app.delete('/api/stickers/packs/:id/items/:mediaId', requireUser, async (req, res, next) => {
    try {
      const pack = (database().stickerPacks || []).find(p => p.id === cleanText(req.params.id, 100) && p.ownerId === req.user.id);
      if (!pack) return res.status(404).json({ error: 'Paket stiker tidak ditemukan.' });
      pack.mediaIds = (pack.mediaIds || []).filter(x => x !== cleanText(req.params.mediaId, 100)); if (pack.coverMediaId === req.params.mediaId) pack.coverMediaId = pack.mediaIds[0] || null; await saveDb(); res.json({ pack });
    } catch (e) { next(e); }
  });

  // GIF search uses Tenor's high-safety content filter; no client-supplied URL is fetched.
  app.get('/api/media/gifs/search', requireUser, async (req, res) => {
    const q = cleanText(req.query.q, 80);
    if (q.length < 2) return res.status(400).json({ error: 'Masukkan minimal dua karakter untuk mencari GIF.' });
    const key = String(process.env.TENOR_API_KEY || '').trim();
    if (!key) return res.status(503).json({ error: 'GIF search belum dikonfigurasi. Isi TENOR_API_KEY di .env.' });
    try {
      const url = new URL('https://tenor.googleapis.com/v2/search');
      url.search = new URLSearchParams({ q, key, client_key: 'rka_chat', limit: '24', contentfilter: 'high', media_filter: 'gif,tinygif' }).toString();
      const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return res.status(502).json({ error: 'Penyedia GIF sedang tidak tersedia.' });
      const gifs = (data.results || []).map(x => ({ id: x.id, title: cleanText(x.content_description, 140), url: x.media_formats?.gif?.url || x.media_formats?.tinygif?.url || '', previewUrl: x.media_formats?.tinygif?.url || x.media_formats?.gif?.url || '' })).filter(x => /^https:\/\//.test(x.url)).slice(0, 24);
      res.setHeader('Cache-Control', 'private, max-age=60'); res.json({ gifs });
    } catch (_) { res.status(504).json({ error: 'Pencarian GIF melewati batas waktu.' }); }
  });

  // Album manager: membership can be edited only by the original sender, with media ownership checked.
  app.get('/api/messages/:id/album', requireUser, (req, res) => {
    const message = database().messages.find(m => m.id === cleanText(req.params.id, 100));
    if (!message || !findConversationFor(req.user.id, message.conversationId) || message.deletedForEveryone) return res.status(404).json({ error: 'Album tidak ditemukan.' });
    const payload = message.payload || message.presentation?.payload || {};
    if (!['album', 'file_bundle'].includes(String(message.type || payload._rkaType || '').toLowerCase())) return res.status(415).json({ error: 'Pesan ini bukan album.' });
    const items = (Array.isArray(payload.items) ? payload.items : []).map(item => typeof item === 'string' ? { mediaId: item } : item).map(item => {
      const media = database().media.find(x => x.id === (item.mediaId || item.media_id));
      return media && canSeeMedia(media, req.user.id) ? { mediaId: media.id, name: item.name || media.originalName, mime: media.mime, size: media.size } : null;
    }).filter(Boolean);
    res.json({ album: { messageId: message.id, owner: message.senderId === req.user.id, caption: message.text || '', items } });
  });
  app.patch('/api/messages/:id/album', requireUser, async (req, res, next) => {
    try {
      const message = database().messages.find(m => m.id === cleanText(req.params.id, 100));
      if (!message || message.senderId !== req.user.id || message.deletedForEveryone) return res.status(404).json({ error: 'Album milikmu tidak ditemukan.' });
      const payload = message.payload || message.presentation?.payload || {};
      if (!['album', 'file_bundle'].includes(String(message.type || payload._rkaType || '').toLowerCase())) return res.status(415).json({ error: 'Pesan ini bukan album.' });
      const mediaIds = Array.isArray(req.body?.mediaIds) ? [...new Set(req.body.mediaIds.map(x => cleanText(x, 100)).filter(Boolean))] : null;
      if (!mediaIds || mediaIds.length < 1 || mediaIds.length > 10) return res.status(400).json({ error: 'Album harus memiliki 1–10 media.' });
      const owned = new Map(database().media.filter(x => x.ownerId === req.user.id && mediaIds.includes(x.id)).map(x => [x.id, x]));
      if (owned.size !== mediaIds.length) return res.status(400).json({ error: 'Semua media album harus milik pengirim.' });
      payload.items = mediaIds.map(mid => { const media = owned.get(mid); return { mediaId: mid, name: media.originalName, mime: media.mime, size: media.size }; });
      message.payload = payload;
      if (message.presentation?.payload) message.presentation.payload.items = payload.items;
      if (req.body?.caption !== undefined) message.text = cleanText(req.body.caption, 1000);
      message.updatedAt = now(); await saveDb(); pushToConversation(message.conversationId, 'message:updated', message); res.json({ ok: true, message });
    } catch (e) { next(e); }
  });

  // Authenticated document preview metadata and immutable file versions.
  app.get('/api/media/:id/preview', requireUser, async (req, res) => {
    const media = database().media.find(x => x.id === cleanText(req.params.id, 100));
    if (!media || !canSeeMedia(media, req.user.id)) return res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
    const mime = String(media.mime || 'application/octet-stream');
    const result = { id: media.id, name: media.originalName, mime, size: media.size, previewType: mime === 'application/pdf' ? 'pdf' : mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : DOC_MIMES.has(mime) ? 'document' : 'download', url: `/api/media/${media.id}` };
    if (mime === 'text/plain' || mime === 'text/markdown') {
      try { result.text = (await fs.promises.readFile(path.join(mediaDir(), media.diskName), 'utf8')).slice(0, 50000); } catch { result.text = ''; }
    }
    res.json({ preview: result });
  });
  app.get('/api/media/:id/versions', requireUser, (req, res) => {
    const media = database().media.find(x => x.id === cleanText(req.params.id, 100));
    if (!media || media.ownerId !== req.user.id || !DOC_MIMES.has(media.mime)) return res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
    const rows = (database().mediaVersions || []).filter(x => x.rootMediaId === media.id).sort((a, b) => a.version - b.version);
    const versions = [{ version: 1, mediaId: media.id, name: media.originalName, size: media.size, createdAt: media.createdAt, current: rows.length ? false : true }, ...rows.map(x => ({ version: x.version, mediaId: x.mediaId, name: database().media.find(m => m.id === x.mediaId)?.originalName || 'Dokumen', size: database().media.find(m => m.id === x.mediaId)?.size || 0, createdAt: x.createdAt, note: x.note, current: false }))];
    const latest = versions.reduce((a, b) => a.version > b.version ? a : b); latest.current = true;
    res.json({ rootMediaId: media.id, currentMediaId: latest.mediaId, versions });
  });
  app.post('/api/media/:id/versions', requireUser, async (req, res, next) => {
    try {
      const root = database().media.find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id);
      const nextMedia = isOwnedMedia(cleanText(req.body?.mediaId, 100), req.user.id);
      if (!root || !DOC_MIMES.has(root.mime) || !nextMedia || !DOC_MIMES.has(nextMedia.mime)) return res.status(404).json({ error: 'Dokumen atau versi baru tidak ditemukan.' });
      const rows = database().mediaVersions || [];
      const version = Math.max(1, ...rows.filter(x => x.rootMediaId === root.id).map(x => x.version)) + 1;
      const row = { id: id('mver_'), rootMediaId: root.id, mediaId: nextMedia.id, ownerId: req.user.id, version, note: cleanText(req.body?.note, 240), createdAt: now() };
      (database().mediaVersions ||= []).push(row); await saveDb(); res.status(201).json({ version: row });
    } catch (e) { next(e); }
  });

  // FFmpeg-based trim/GIF tools. When FFmpeg is absent the API reports a clear disabled state.
  app.get('/api/media/tools/capabilities', requireUser, async (_req, res) => {
    try { await execFileAsync('ffmpeg', ['-version'], { timeout: 5000, maxBuffer: 1024 * 1024 }); res.json({ ffmpeg: true, videoTrim: true, audioTrim: true, gifMaker: true }); }
    catch { res.json({ ffmpeg: false, videoTrim: false, audioTrim: false, gifMaker: false, reason: 'FFmpeg belum terpasang di server.' }); }
  });
  async function createDerivative(req, res, kind, next) {
    let tempDir = null;
    try {
      const source = isOwnedMedia(cleanText(req.params.id, 100), req.user.id);
      if (!source) return res.status(404).json({ error: 'Media sumber harus milik akunmu.' });
      const mime = String(source.mime || '');
      if ((kind === 'video' || kind === 'gif') && !mime.startsWith('video/')) return res.status(415).json({ error: 'Media sumber harus berupa video.' });
      if (kind === 'audio' && !mime.startsWith('audio/')) return res.status(415).json({ error: 'Media sumber harus berupa audio.' });
      const range = policy.normalizeMediaEdit(req.body || {}, kind);
      const fileName = `${crypto.randomUUID()}${kind === 'gif' ? '.gif' : kind === 'audio' ? '.mp3' : '.mp4'}`;
      tempDir = await fs.promises.mkdtemp(path.join(mediaDir(), '.edit-'));
      const output = path.join(tempDir, fileName), input = path.join(mediaDir(), source.diskName);
      let args;
      if (kind === 'gif') args = ['-y', '-ss', String(range.start), '-i', input, '-t', String(range.duration), '-vf', 'fps=12,scale=480:-1:flags=lanczos', '-loop', '0', '-an', output];
      else if (kind === 'audio') args = ['-y', '-ss', String(range.start), '-i', input, '-t', String(range.duration), '-vn', '-codec:a', 'libmp3lame', '-b:a', '128k', output];
      else args = ['-y', '-ss', String(range.start), '-i', input, '-t', String(range.duration), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-c:a', 'aac', '-movflags', '+faststart', output];
      await execFileAsync('ffmpeg', args, { timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
      const stat = await fs.promises.stat(output);
      if (!stat.size || stat.size > Math.max(25 * 1024 * 1024, Number(maxUploadBytes) || 0)) return res.status(413).json({ error: 'Hasil edit melebihi batas penyimpanan.' });
      const savedName = `${crypto.randomUUID()}${path.extname(fileName)}`;
      await fs.promises.copyFile(output, path.join(mediaDir(), savedName), fs.constants.COPYFILE_EXCL);
      const mimeOut = kind === 'gif' ? 'image/gif' : kind === 'audio' ? 'audio/mpeg' : 'video/mp4';
      const row = { id: id('med_'), ownerId: req.user.id, originalName: `${path.parse(source.originalName || 'media').name}-${kind}${path.extname(fileName)}`, mime: mimeOut, size: stat.size, diskName: savedName, createdAt: now(), derivativeOf: source.id, edit: { kind, startSeconds: range.start, durationSeconds: range.duration } };
      database().media.push(row); await saveDb();
      res.status(201).json({ media: { id: row.id, originalName: row.originalName, mime: row.mime, size: row.size, url: `/api/media/${row.id}` } });
    } catch (e) {
      if (e.code === 'ENOENT') return res.status(503).json({ error: 'FFmpeg belum terpasang di server. Pasang FFmpeg untuk mengaktifkan editor media.' });
      if (e instanceof TypeError) return res.status(400).json({ error: e.message });
      if (e.killed || e.signal) return res.status(504).json({ error: 'Proses edit media melewati batas waktu.' });
      next(e);
    } finally { if (tempDir) await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {}); }
  }
  app.post('/api/media/:id/trim', requireUser, (req, res, next) => {
    const kind = cleanText(req.body?.kind, 12);
    if (!['video', 'audio'].includes(kind)) return res.status(400).json({ error: 'Pilih kind video atau audio.' });
    return createDerivative(req, res, kind, next);
  });
  app.post('/api/media/:id/make-gif', requireUser, (req, res, next) => createDerivative(req, res, 'gif', next));
  app.post('/api/media/:id/make-sticker', requireUser, async (req, res, next) => {
    let tempDir = null;
    try {
      const source = isOwnedMedia(cleanText(req.params.id, 100), req.user.id);
      if (!source || !String(source.mime || '').startsWith('image/')) return res.status(404).json({ error: 'Gambar sumber harus milik akunmu.' });
      tempDir = await fs.promises.mkdtemp(path.join(mediaDir(), '.sticker-'));
      const output = path.join(tempDir, `${crypto.randomUUID()}.webp`);
      const input = path.join(mediaDir(), source.diskName);
      await execFileAsync('ffmpeg', ['-y', '-i', input, '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', '-an', output], { timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
      const stat = await fs.promises.stat(output);
      if (!stat.size || stat.size > 1024 * 1024) return res.status(413).json({ error: 'Hasil stiker harus berukuran maksimal 1 MB.' });
      const diskName = `${crypto.randomUUID()}.webp`;
      await fs.promises.copyFile(output, path.join(mediaDir(), diskName), fs.constants.COPYFILE_EXCL);
      const row = { id: id('med_'), ownerId: req.user.id, originalName: `${path.parse(source.originalName || 'sticker').name}-sticker.webp`, mime: 'image/webp', size: stat.size, diskName, createdAt: now(), derivativeOf: source.id, edit: { kind: 'sticker', width: 512, height: 512 } };
      database().media.push(row); await saveDb();
      res.status(201).json({ media: { id: row.id, originalName: row.originalName, mime: row.mime, size: row.size, url: `/api/media/${row.id}` } });
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 1) return res.status(503).json({ error: 'FFmpeg dengan encoder libwebp belum tersedia di server.' });
      if (e.killed || e.signal) return res.status(504).json({ error: 'Konversi stiker melewati batas waktu.' });
      next(e);
    } finally { if (tempDir) await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {}); }
  });
}

module.exports = { registerExtendedPlatformRoutes, eventVisible, safePublicProfile };
