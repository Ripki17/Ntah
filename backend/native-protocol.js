'use strict';
const extendedFeaturePolicy = require('./lib/extended-feature-policy');

const { recordDirectMessageStreak, directMessageStreakState } = require('./lib/streaks');
const { MAX_GROUP_MEMBERS, planGroupMemberAdditions } = require('./lib/group-capacity');

/*
 * Native R,K,A CHAT protocol adapter.
 *
 * Implements the JSON-over-WebSocket protocol used by the Android source in
 * app/src/main/java/com/chatku/app/Net.kt. The endpoint is /native; Socket.IO
 * for the web client remains available on /socket.io.
 *
 * This adapter intentionally uses the same application database as the REST
 * website so user profiles, conversations, messages, media, statuses, calls,
 * channels, bots, reminders and store objects can be shared where their models
 * overlap. It does not implement end-to-end encryption; TLS is required.
 */
const crypto = require('node:crypto');
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { validatePublicHttpsUrl, requestPublicHttps } = require('./lib/safe-outbound');
const { normalizeCipherEnvelope } = require('./lib/e2ee-envelope');
const nativeUploadPolicy = require('./lib/native-resumable-upload-policy');
const { canViewStory, normalizeStoryAudience } = require('./lib/story-policy');
const { createPushDelivery, notificationPreferences } = require('./lib/push-delivery');
const { buildIceServers } = require('./lib/ice-config');
const { publicMessageSchema, validateMessageEnvelope, validateMessageAction } = require('./lib/message-types');
const { nativeMessageForClient, validVersionCode } = require('./lib/message-compatibility');
const { resolveRichType, nativeStateForMember, applyRichAction } = require('./lib/rich-interactions');
const { createRichPresentation, normalizeRichPresentation } = require('./lib/rich-envelope');
const { WebSocketServer, WebSocket } = require('ws');
const { buildPresenceEvent, canSendTyping, createTypingThrottle } = require('./lib/realtime-policy');
const { createBotPairCode, consumeBotPairCode } = require('./lib/bot-pairing');
const { requestAssistant } = require('./lib/rka-ai-assistant');

module.exports = function attachNativeProtocol(ctx) {
  const { server, app, io, db, saveDb, id, now, safeUser, audit, cleanText, DATA_DIR, MEDIA_DIR, MAX_UPLOAD_BYTES, bcrypt, JWT_SECRET, broadcastPresence: broadcastPresenceFromServer } = ctx;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024, perMessageDeflate: false });
  const sockets = new Set();
  const online = new Map();
  const pendingLinks = new Map();
  const linkLookups = new Map();
  const rateBuckets = new WeakMap();
  const recoveryAttempts = new Map();
  const typingThrottle = createTypingThrottle();
  let fcmAuth = null;
  let fcmProject = process.env.FCM_PROJECT_ID || '';
  function configuredIceServers(userId) { return buildIceServers(process.env, userId); }
  const defaultColor = 0xff128c7e;
  const MAX_TEXT = Math.max(250, Math.min(10000, Number(db.settings.maxMessageLength || 4000)));
  const MEDIA_TYPES = new Set(['image','video','audio','audio_stream','voice_note','document','file','sticker','lottie_sticker','ptv','gif_media','video_clip']);
  const sysBotId = 'bot_asisten';
  const nativeUploadDir = path.join(DATA_DIR, 'uploads');
  fs.mkdirSync(nativeUploadDir, { recursive: true, mode: 0o700 });

  for (const key of ['messageEdits', 'communityEvents', 'communityEventRsvps', 'mediaTranscripts', 'stickerPackInstalls', 'mediaVersions', 'mediaUploads', 'sessions', 'nativeSchedules', 'nativeTimers', 'nativeShops', 'nativeQuickReplies', 'nativeRichStates', 'nativeOrders', 'nativeReports', 'nativeNotices', 'nativeBotUpdates', 'botPairCodes', 'liveLocations', 'e2eeDevices', 'botInstalls', 'groupCallRooms', 'pushQueue']) {
    if (!Array.isArray(db[key])) db[key] = [];
  }
  if (!db.settings.features || typeof db.settings.features !== 'object') {
    db.settings.features = { media: true, calls: true, groups: true, bots: true, statuses: true, stickers: true, messages: true };
  }

  function ms(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const n = Date.parse(value || '');
    return Number.isFinite(n) ? n : 0;
  }
  function iso(value = Date.now()) { return new Date(value).toISOString(); }
  function send(ws, obj) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try { ws.send(JSON.stringify(obj)); return true; } catch { return false; }
  }
  function sendUser(uid, obj, except = null) {
    let count = 0;
    for (const ws of online.get(String(uid)) || []) {
      if (ws === except) continue;
      const outgoing = obj?.t === 'msg' && obj.m
        ? { ...obj, m: nativeMessageForClient(obj.m, ws.clientVersionCode) }
        : obj;
      if (send(ws, outgoing)) count++;
    }
    return count;
  }
  function broadcastAll(obj) {
    for (const ws of sockets) if (ws.authUserId) send(ws, obj);
  }
  function reply(ws, request, obj) {
    const out = { ...obj };
    if (request && request.rid) out.rid = String(request.rid).slice(0, 100);
    send(ws, out);
  }
  function error(ws, request, message, code = 'invalid') {
    reply(ws, request, { t: 'err', code, error: message, msg: message });
  }
  function cleanId(v, max = 100) { return cleanText(v, max).trim(); }
  function validId(v) { return /^[A-Za-z0-9_.-]{3,80}$/.test(String(v || '')); }
  function safeEqual(a, b) {
    const x = Buffer.from(String(a ?? '')); const y = Buffer.from(String(b ?? ''));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  }
  async function sendFcmToken(row, payload) {
    const keyFile = process.env.FCM_SERVICE_ACCOUNT_FILE;
    if (!keyFile) return { ok: false, error: 'FCM_SERVICE_ACCOUNT_FILE belum dikonfigurasi.' };
    if (!fcmAuth) {
      const { GoogleAuth } = require('google-auth-library');
      fcmAuth = new GoogleAuth({ keyFile: path.resolve(__dirname, keyFile), scopes: ['https://www.googleapis.com/auth/firebase.messaging'] });
    }
    const client = await fcmAuth.getClient();
    const tokenInfo = await client.getAccessToken();
    const accessToken = typeof tokenInfo === 'string' ? tokenInfo : tokenInfo?.token;
    if (!accessToken) throw new Error('FCM OAuth access token tidak tersedia.');
    if (!fcmProject) fcmProject = await fcmAuth.getProjectId();
    if (!fcmProject) throw new Error('FCM project ID tidak ditemukan.');
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(fcmProject)}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { token: row.token, data: payload, android: { priority: 'HIGH', ttl: '300s' } } })
    });
    if (response.ok) return { ok: true };
    const detail = await response.json().catch(() => ({}));
    const fcmCode = detail?.error?.details?.find?.(x => x['@type']?.includes('FcmError'))?.errorCode;
    if (fcmCode === 'UNREGISTERED' || detail?.error?.status === 'NOT_FOUND' || response.status === 404) return { ok: false, invalidToken: true };
    throw new Error(`FCM HTTP ${response.status}: ${String(detail?.error?.message || 'provider_error').slice(0, 220)}`);
  }
  const pushDelivery = createPushDelivery({ db, saveDb, sendToToken: sendFcmToken });
  async function pushUser(userId, data) { return pushDelivery.enqueue(userId, data); }
  let pushWorkerTicks = 0;
  const pushWorker = setInterval(() => {
    pushWorkerTicks++;
    pushDelivery.drain(20).catch(error => console.warn('[FCM worker]', String(error.message || error).slice(0, 250)));
    if (pushWorkerTicks % 2400 === 0) { pushDelivery.prune(); saveDb().catch(() => {}); }
  }, 1500);
  if (typeof pushWorker.unref === 'function') pushWorker.unref();
  function checkRate(ws, limit = 160, windowMs = 60000) {
    const nowMs = Date.now();
    let b = rateBuckets.get(ws);
    if (!b || nowMs - b.start > windowMs) { b = { start: nowMs, n: 0 }; rateBuckets.set(ws, b); }
    b.n++;
    return b.n <= limit;
  }
  function findUser(uid) { return db.users.find(u => u.id === uid) || null; }
  if (!findUser(sysBotId)) {
    db.users.push({ id: sysBotId, username: sysBotId, displayName: 'Asisten R,K,A CHAT', bio: 'Asisten resmi R,K,A CHAT', passwordHash: null, photoUrl: null, profileColor: null, nativeColor: defaultColor, photoData: '', createdAt: now(), lastSeenAt: now(), banned: false, settings: {}, nativeToken: crypto.randomBytes(32).toString('hex'), nativeBot: true, nativeProvisioned: true });
    saveDb().catch(e => console.warn('[native protocol] assistant user bootstrap failed:', e.message));
  }
  function profile(u, viewerId = null) {
    if (!u) return null;
    const presence = viewerId && viewerId !== u.id ? buildPresenceEvent(u, viewerId, isOnline(u.id), db) : null;
    const nativeShop = db.nativeShops.find(s => s.userId === u.id);
    const restShop = db.shopProducts.some(p => p.ownerId === u.id && p.active !== false);
    return {
      id: u.id,
      username: u.username || '',
      name: u.displayName || u.username || 'Pengguna',
      about: u.bio || '',
      tags: Array.isArray(u.moderationTags) ? u.moderationTags.filter(t => ['verified','scam','fake','impersonation','spam'].includes(t)) : [],
      color: Number(u.nativeColor || u.profileColorInt || defaultColor),
      photo: u.photoData || '',
      seen: presence && !presence.hiddenSeen ? Number(presence.seen || 0) : 0,
      ver: u.nativeVerified ? 1 : 0,
      vnote: u.nativeVerificationNote || '',
      bot: u.nativeBot ? 1 : 0,
      shop: !!(nativeShop || restShop) ? 1 : 0,
      online: presence && !presence.hiddenOnline ? !!presence.online : false
    };
  }
  // A client must never receive a global directory of every account. Profiles are
  // visible only when the viewer explicitly added the account, shares a group/chat,
  // or is subscribed to one of the account's channels.
  function relatedUserIds(viewerId) {
    const ids = new Set();
    for (const contact of db.contacts || []) {
      if (contact.ownerId === viewerId && contact.contactUserId) ids.add(contact.contactUserId);
    }
    for (const conv of db.conversations || []) {
      if (Array.isArray(conv.members) && conv.members.includes(viewerId)) {
        for (const memberId of conv.members) if (memberId !== viewerId) ids.add(memberId);
      }
    }
    for (const channel of db.channels || []) {
      const members = Array.isArray(channel.members) ? channel.members : [];
      const joined = members.some(member => (typeof member === 'string' ? member : member?.userId) === viewerId);
      if (joined) {
        if (channel.ownerId && channel.ownerId !== viewerId) ids.add(channel.ownerId);
        for (const adminId of channel.admins || []) if (adminId !== viewerId) ids.add(adminId);
      }
    }
    return ids;
  }
  function profileList(viewerId) {
    const allowed = relatedUserIds(viewerId);
    return db.users.filter(u => allowed.has(u.id) && !u.banned).slice(0, 3000).map(u => profile(u, viewerId));
  }
  // Reverse lookup: notify only accounts that added this user, share a chat/group,
  // or are members of a channel where this user is an owner/admin.
  function profileViewerIds(userId) {
    const viewers = new Set();
    for (const contact of db.contacts || []) {
      if (contact.contactUserId === userId && contact.ownerId !== userId) viewers.add(contact.ownerId);
    }
    for (const conv of db.conversations || []) {
      if (Array.isArray(conv.members) && conv.members.includes(userId)) {
        for (const memberId of conv.members) if (memberId !== userId) viewers.add(memberId);
      }
    }
    for (const channel of db.channels || []) {
      const members = Array.isArray(channel.members) ? channel.members : [];
      const joined = members.some(member => (typeof member === 'string' ? member : member?.userId) === userId);
      if (joined) {
        // Subscribers can see the channel owner/admin profiles.
        if (channel.ownerId && channel.ownerId !== userId) {
          for (const member of members) {
            const memberId = typeof member === 'string' ? member : member?.userId;
            if (memberId && memberId !== userId) viewers.add(memberId);
          }
        }
      }
      if ((channel.ownerId === userId || (channel.admins || []).includes(userId))) {
        for (const member of members) {
          const memberId = typeof member === 'string' ? member : member?.userId;
          if (memberId && memberId !== userId) viewers.add(memberId);
        }
      }
    }
    return viewers;
  }
  function sendProfileToRelated(userId, payload) {
    for (const viewerId of profileViewerIds(userId)) {
      const viewer = findUser(viewerId);
      if (viewer && !viewer.banned) {
        const outgoing = payload?.t === 'user' ? { ...payload, u: profile(findUser(userId), viewerId) } : payload;
        sendUser(viewerId, outgoing);
      }
    }
  }
  function isOnline(uid) { return [...(online.get(String(uid)) || [])].some(ws => ws.readyState === WebSocket.OPEN && ws.active !== false); }
  function notifyPresence(userId, onlineState) {
    if (typeof broadcastPresenceFromServer === 'function') return broadcastPresenceFromServer(String(userId), !!onlineState);
    const subject = findUser(String(userId));
    if (!subject) return;
    for (const viewerId of profileViewerIds(String(userId))) {
      const event = buildPresenceEvent(subject, viewerId, !!onlineState, db);
      if (event) sendUser(viewerId, event);
    }
  }
  function ownMembership(u, c) { return !!c && Array.isArray(c.members) && c.members.includes(u); }
  function findConvById(convId) { return db.conversations.find(c => c.id === convId) || null; }
  function findDirect(a, b) {
    return db.conversations.find(c => c.type !== 'group' && Array.isArray(c.members) && c.members.length === 2 && c.members.includes(a) && c.members.includes(b)) || null;
  }
  function directId(a, b) { return 'dm_' + crypto.createHash('sha256').update([a, b].sort().join(':')).digest('hex').slice(0, 24); }
  function ensureDirect(a, b) {
    let c = findDirect(a, b);
    if (c) return c;
    c = { id: directId(a, b), type: 'direct', members: [a, b], createdAt: now(), ownerId: null, admins: [], native: true };
    db.conversations.push(c);
    return c;
  }
  function nativeChatKey(c, uid) {
    if (!c) return '';
    if (c.type === 'group') return c.id;
    return c.members.find(x => x !== uid) || c.id;
  }
  function canAccessConv(uid, c) { return !!c && ownMembership(uid, c); }
  function featureAllowed(name) { return db.settings.features?.[name] !== false; }
  function groupObject(c) {
    const roleMap = {};
    for (const member of c.members || []) {
      if (member === c.ownerId) roleMap[member] = 'owner';
      else if ((c.admins || []).includes(member)) roleMap[member] = 'admin';
      else roleMap[member] = c.roles?.[member] || 'member';
    }
    const owner = findUser(c.ownerId);
    return { id: c.id, name: c.name || 'Grup', color: Number(c.nativeColor || defaultColor), members: c.members || [], roles: roleMap, photo: c.nativePhoto || '', ver: c.verified ? 1 : 0, vnote: c.vnote || '', owner: c.ownerId || '' };
  }
  function channelMembers(ch) {
    if (!Array.isArray(ch.members)) ch.members = [];
    return ch.members;
  }
  function chRole(ch, uid) { const row = channelMembers(ch).find(m => (typeof m === 'string' ? m : m.userId) === uid); return (row && typeof row === 'object' ? row.role : null) || (ch.ownerId === uid ? 'owner' : null) || (Array.isArray(ch.admins) && ch.admins.includes(uid) ? 'admin' : null) || (row ? 'member' : null); }
  function chJoined(ch, uid) { return !!chRole(ch, uid); }
  function chCanPost(ch, uid) { const role = chRole(ch, uid); return role === 'owner' || role === 'admin' || !!ch.allowMemberPosts; }
  function chMute(uid, cid) { return !!db.nativeChannelMutes?.find(x => x.userId === uid && x.channelId === cid)?.mute; }
  function setChMute(uid, cid, mute) {
    if (!Array.isArray(db.nativeChannelMutes)) db.nativeChannelMutes = [];
    let row = db.nativeChannelMutes.find(x => x.userId === uid && x.channelId === cid);
    if (!row) { row = { userId: uid, channelId: cid, mute: !!mute }; db.nativeChannelMutes.push(row); }
    row.mute = !!mute;
  }
  function chPosts(ch) { return db.channelPosts.filter(p => p.channelId === ch.id || p.cid === ch.id); }
  function nativePost(p, uid) {
    const ch = db.channels.find(c => c.id === (p.channelId || p.cid));
    const authorId = p.authorId || p.author || '';
    const author = findUser(authorId);
    const reacts = {};
    const reactions = Array.isArray(p.reactions) ? p.reactions : [];
    for (const r of reactions) reacts[r.emoji || r.e || 'like'] = (reacts[r.emoji || r.e || 'like'] || 0) + 1;
    let poll = p.nativePoll || null;
    if (!poll && (p.nativeK === 7 || p.k === 7 || (p.pollOptions || []).length)) {
      const votes = p.votes || {};
      poll = { opts: p.pollOptions || [], votes, closed: p.closed ? 1 : 0, multi: !!p.multi };
    }
    return {
      id: p.id, cid: ch?.id || p.channelId || p.cid || '', author: authorId,
      k: Number(p.nativeK ?? p.k ?? (p.mediaId ? 1 : 0)), body: p.nativeBody ?? p.text ?? p.body ?? '',
      media: p.mediaId || p.media || null, dur: Number(p.dur || 0), ts: Number(p.nativeTs || ms(p.createdAt) || p.ts || Date.now()),
      edited: !!(p.edited || p.updatedAt && p.updatedAt !== p.createdAt), deleted: !!(p.deletedAt || p.deleted),
      views: Number(p.nativeViews || (p.views || []).length || 0), reacts,
      mine: reactions.find(r => r.userId === uid)?.emoji || '',
      an: author?.displayName || author?.username || '', av: author?.nativeVerified ? 1 : 0,
      reply: p.reply || p.replyTo ? { id: p.reply || p.replyTo } : null,
      pin: p.pinned || p.nativePinned ? 1 : 0, poll
    };
  }
  function nativeChan(ch, uid) {
    const members = channelMembers(ch);
    const posts = chPosts(ch).filter(p => !p.deletedAt && !p.deleted).sort((a, b) => (ms(a.createdAt) || a.nativeTs || a.ts || 0) - (ms(b.createdAt) || b.nativeTs || b.ts || 0));
    const last = posts.length ? posts[posts.length - 1] : null;
    const owner = findUser(ch.ownerId);
    return {
      id: ch.id, name: ch.name || 'Saluran', about: ch.about || ch.description || '', photo: ch.nativePhoto || ch.photo || '',
      cat: ch.cat || 'umum', owner: ch.ownerId || '', ownerName: owner?.displayName || owner?.username || '', ownerVer: owner?.nativeVerified ? 1 : 0,
      subs: members.length, created: ms(ch.createdAt) || ch.nativeCreated || Date.now(), verified: !!ch.nativeVerified,
      role: chJoined(ch, uid) ? chRole(ch, uid) : null,
      lastTs: last ? (last.nativeTs || ms(last.createdAt) || last.ts || 0) : (ms(ch.updatedAt) || ms(ch.createdAt) || 0),
      mute: chMute(uid, ch.id), last: last ? nativePost(last, uid) : null,
      open: !!(ch.nativeOpen ?? ch.allowMemberPosts), vnote: ch.vnote || ''
    };
  }
  function reactionMap(m) {
    const out = {};
    const src = Array.isArray(m.reactions) ? m.reactions : [];
    for (const r of src) { if (r && r.type === 'sticker') continue; const key = r.emoji || r.e || 'like'; out[key] = (out[key] || 0) + 1; }
    return out;
  }
  function msgStatus(m, uid) {
    if (m.senderId === uid) return Number(m.nativeStatus || 1);
    const receipts = (db.receipts || []).filter(r => r.messageId === m.id && r.userId === uid);
    if (receipts.some(r => r.state === 'read')) return 3;
    if (receipts.some(r => r.state === 'delivered')) return 2;
    return Math.max(2, Number(m.nativeStatus || 2));
  }
  function messageForSocket(message, versionCode) {
    // Lazy import keeps the compatibility contract shared with REST while this
    // adapter controls native-WebSocket conversion separately.
    return require('./lib/message-compatibility').messageForClient(message, versionCode);
  }
  function emitSocketMessageToConversation(conversation, message, extra = {}) {
    if (!conversation?.id || !message) return 0;
    let delivered = 0;
    for (const socket of io?.sockets?.sockets?.values?.() || []) {
      if (!socket.rooms?.has(conversation.id)) continue;
      socket.emit('message:new', messageForSocket({ ...message, ...extra }, socket.data?.clientVersionCode));
      delivered++;
    }
    return delivered;
  }
  function nativeMessage(m, uid) {
    const c = findConvById(m.conversationId);
    const senderId = m.senderId || m.sender || '';
    const onceOpened = (m.viewOnceOpenedBy || []).includes(uid);
    const isViewOnce = !!(m.viewOnce || m.viewOnceText);
    const once = isViewOnce ? (onceOpened ? 2 : 1) : Number(m.nativeOnce || 0);
    const hideViewOnceText = !!m.viewOnceText && uid !== senderId;
    const presentation = (m.encryption || m.encrypted) ? null : (m.presentation || normalizeRichPresentation(m));
    return {
      id: m.id, chat: nativeChatKey(c, uid), sender: senderId,
      k: Number(m.nativeK ?? ({ text: 0, image: 1, audio: 2, audio_stream: 2, video: 3, video_clip: 3, ptv: 3, file: 4, document: 4, document_with_caption: 4, interactive: 5, button_reply: 5, list_reply: 5, sticker: 6, gif_media: 6, rich: 7, template: 7, location: 7, contact: 7, contacts: 7, poll: 7, event: 7, product: 7, product_catalog: 7, product_variant: 7, catalog_message: 7, order: 7, rich_card: 7, rich_response: 7, carousel: 7, quiz: 7, task: 7, task_update: 7, checklist: 7, album: 7, file_bundle: 7, audio_transcript: 7, sticker_pack: 7, code_block: 7, table: 7, map: 7, latex: 7 }[m.messageType || m.type] ?? (m.payload ? 7 : 0))),
      body: (m.encryption || m.encrypted || hideViewOnceText) ? '' : ((m.messageType || m.type) === 'document_with_caption' ? String(m.payload?.caption || m.payload?.fileName || m.payload?.filename || m.text || '') : (m.payload && !['text','image','audio','video','file','document','sticker'].includes(m.messageType || m.type) ? JSON.stringify({ ...m.payload, _rkaSchema: 'rka.rich.v1', _rkaType: presentation?.kind || m.payload._rkaType || m.payload.k || m.payload.type || m.messageType || m.type }) : (m.nativeBody ?? m.text ?? (m.payload ? JSON.stringify({ ...m.payload, _rkaSchema: 'rka.rich.v1' }) : '')))), rp: presentation ? { schema: presentation.schema, version: presentation.version, contract: presentation.contract, layout: presentation.layout, kind: presentation.kind, renderer: presentation.renderer } : null, enc: m.encryption || (m.encrypted ? { opaque: true } : null), media: m.mediaId || '', dur: Number(m.nativeDur || m.dur || 0),
      ts: Number(m.nativeTs || ms(m.createdAt) || Date.now()), upd: Number(m.nativeUpdatedAt || ms(m.updatedAt) || ms(m.createdAt) || Date.now()),
      s: msgStatus(m, uid), reply: m.replyTo || '', g: c?.type === 'group', fwd: !!m.forwarded,
      edited: !!(m.editedAt || m.edited), deleted: !!m.deletedForEveryone,
      reactions: JSON.stringify(reactionMap(m)), pinned: !!m.pinned, once, viewed: onceOpened,
      exp: Number(m.nativeExpiresAt || ms(m.expiresAt) || 0)
    };
  }
  function toUserMessage(m, uid) { sendUser(uid, { t: 'msg', m: nativeMessage(m, uid) }); }
  function broadcastConversation(c, m, currentWs = null) {
    for (const uid of c.members) {
      const frame = { t: 'msg', m: nativeMessage(m, uid) };
      if (uid === m.senderId && currentWs) {
        const ack = { t: 'ack', id: m.id, s: Number(m.nativeStatus || 1) };
        // The sender socket is excluded from sendUser below to avoid echoing its own
        // message. Deliver the ACK directly to that socket as well as other devices.
        send(currentWs, ack);
        sendUser(uid, ack, currentWs);
      }
      sendUser(uid, frame, uid === m.senderId ? currentWs : null);
    }
    try {
      const baseMessage = m.encryption ? { ...m, presentation: null } : { ...m, presentation: m.presentation || normalizeRichPresentation(m) };
      const socketMessage = m.viewOnceText ? { ...baseMessage, text: '', nativeBody: '', viewOnceAvailable: true } : baseMessage;
      for (const socket of io?.sockets?.sockets?.values?.() || []) {
        if (socket.rooms?.has(c.id)) socket.emit('message:new', messageForSocket(socketMessage, socket.data?.clientVersionCode));
      }
    } catch {}
  }
  function hasBlockedEitherWay(a, b) {
    return (db.blocks || []).some(x => (x.ownerId === a && x.blockedUserId === b) || (x.ownerId === b && x.blockedUserId === a));
  }
  function getTimer(c, sender) {
    return Number(c?.expireSeconds || 0);
  }
  function deriveWebhookSecret(bot) {
    return crypto.createHmac('sha256', String(JWT_SECRET || '')).update(`${bot.id}:${bot.webhookSecretNonce || ''}`).digest('hex');
  }
  async function dispatchBotWebhook(botId, update) {
    const bot = db.bots.find(x => x.id === botId && x.enabled !== false);
    if (!bot?.webhookUrl || !bot.webhookSecretNonce) return;
    try {
      const url = await validatePublicHttpsUrl(bot.webhookUrl);
      const body = JSON.stringify({ update_id: update.update_id, message: update.message });
      const timestamp = String(Date.now());
      const secret = deriveWebhookSecret(bot);
      const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
      const response = await requestPublicHttps(url, {
        method: 'POST', timeoutMs: 5000, maxBytes: 64 * 1024, body,
        headers: { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)), 'User-Agent': 'RKA-CHAT-BotWebhook/2.2', 'X-RKA-Timestamp': timestamp, 'X-RKA-Signature': `sha256=${signature}` }
      });
      if (response.statusCode >= 200 && response.statusCode < 300) { update.webhookDelivered = true; update.webhookDeliveredAt = now(); await saveDb(); }
      else console.warn(`[bot webhook] ${botId} returned HTTP ${response.statusCode}; polling fallback retained`);
    } catch (e) { console.warn(`[bot webhook] ${botId} delivery failed: ${e.message}; polling fallback retained`); }
  }
  function queueBotUpdate(botId, message, sender) {
    if (!Array.isArray(db.nativeBotUpdates)) db.nativeBotUpdates = [];
    db.nativeBotUpdateSeq = Number(db.nativeBotUpdateSeq || 0) + 1;
    const quoted = message.replyTo ? db.messages.find(row => row.id === message.replyTo && row.conversationId === message.conversationId) : null;
    const publicQuoted = quoted ? {
      message_id: quoted.id,
      from: { id: quoted.senderId, username: quoted.senderId, first_name: quoted.senderName || quoted.senderId },
      chat: { id: sender.id, type: 'private' },
      date: Math.floor(ms(quoted.createdAt) / 1000),
      text: String(quoted.nativeBody ?? quoted.text ?? ''),
      message_type: quoted.messageType || quoted.type || 'text',
      payload: quoted.payload || undefined,
      media_id: quoted.mediaId || undefined
    } : undefined;
    const update = {
      update_id: db.nativeBotUpdateSeq,
      botId,
      createdAt: now(),
      message: {
        message_id: message.id,
        from: { id: sender.id, username: sender.username || '', first_name: sender.displayName || sender.username || 'Pengguna' },
        chat: { id: sender.id, type: 'private' },
        date: Math.floor(ms(message.createdAt) / 1000),
        text: String(message.nativeBody ?? message.text ?? ''),
        type: Number(message.nativeK || 0),
        message_type: message.messageType || message.type || 'text',
        payload: message.payload || undefined,
        media_id: message.mediaId || undefined,
        reply_to_message_id: message.replyTo || undefined,
        reply_to_message: publicQuoted
      }
    };
    db.nativeBotUpdates.push(update);
    if (db.nativeBotUpdates.length > 50000) db.nativeBotUpdates.splice(0, db.nativeBotUpdates.length - 50000);
    void dispatchBotWebhook(botId, update);
    return update;
  }
  async function assistantReply(userId, conversationId) {
    try {
      const history = db.messages.filter(m => m.conversationId === conversationId && !m.deletedForEveryone)
        .slice(-6).map(m => `${m.senderId === sysBotId ? 'Asisten R,K,A CHAT' : 'Pengguna'}: ${String(m.nativeBody ?? m.text ?? '').slice(0, 600)}`)
        .filter(line => line.trim());
      const prompt = [
        'Kamu adalah Asisten bawaan R,K,A CHAT. Jawab dalam bahasa pengguna, jelas, ramah, sesuai usia, dan akurat. Jangan mengarang fakta. Tolak permintaan eksplisit seksual, self-harm, instruksi senjata/bahan peledak, atau kekerasan grafis; tawarkan informasi pencegahan yang aman.',
        'Riwayat percakapan terbaru:',
        ...history,
        'Berikan balasan untuk pesan terakhir pengguna.'
      ].join('\n');
      const result = await requestAssistant({ db, userId, text: prompt, provider: process.env.RKA_AI_PROVIDER || 'rotate', timeoutMs: Math.max(5000, Math.min(60000, Number(process.env.RKA_AI_TIMEOUT_MS || 25000))) });
      await saveDb();
      const answer = result.answer;
      if (!findUser(userId) || !findUser(sysBotId)) return;
      await deliverMessage(sysBotId, userId, false, { id: id('msg_'), body: answer.slice(0, MAX_TEXT), k: 0, ts: Date.now() }, null);
    } catch (e) {
      console.warn('[assistant]', String(e.message || e).slice(0, 240));
      const c = findDirect(sysBotId, userId);
      if (c && findUser(userId)) await deliverMessage(sysBotId, userId, false, { id: id('msg_'), body: 'Maaf, Asisten R,K,A CHAT sedang mengalami gangguan. Coba lagi nanti.', k: 0, ts: Date.now() }, null).catch(() => {});
    }
  }

  async function deliverMessage(senderId, to, g, fields, currentWs = null) {
    if (!featureAllowed('messages')) throw Object.assign(new Error('Pengiriman pesan sedang dinonaktifkan administrator.'), { code: 'restricted', feature: 'messages' });
    const targetId = cleanId(to, 100);
    if (!targetId || !validId(targetId)) throw new Error('Tujuan chat tidak valid.');
    let c;
    if (g) {
      c = findConvById(targetId);
      if (!c || c.type !== 'group' || !canAccessConv(senderId, c)) throw new Error('Grup tidak ditemukan atau kamu bukan anggota.');
      if (!featureAllowed('groups')) throw Object.assign(new Error('Fitur grup dinonaktifkan administrator.'), { code: 'restricted', feature: 'group' });
    } else {
      const target = findUser(targetId);
      if (!target || target.banned) throw Object.assign(new Error('Pengguna tidak ditemukan.'), { code: 'nouser' });
      if (targetId === senderId) throw new Error('Tidak dapat mengirim pesan ke diri sendiri.');
      if (hasBlockedEitherWay(senderId, targetId)) throw Object.assign(new Error('Pesan tidak dapat dikirim karena pemblokiran.'), { code: 'notallowed' });
      c = ensureDirect(senderId, targetId);
    }
    const encryption = fields.enc ? normalizeCipherEnvelope(fields.enc) : null;
    if (fields.enc && !encryption) throw Object.assign(new Error('Encrypted envelope tidak valid.'), { code: 'bad_envelope' });
    if (encryption && (targetId === sysBotId || db.users.find(u => u.id === targetId)?.nativeBot)) throw Object.assign(new Error('Pesan E2EE tidak dapat dikirim ke bot.'), { code: 'notallowed' });
    const body = encryption ? '' : String(fields.body || '').slice(0, MAX_TEXT);
    const messageType = String(fields.messageType || ({ 0: 'text', 1: 'image', 2: 'audio', 3: 'video', 4: 'file', 5: 'interactive', 6: 'sticker', 7: 'rich' })[Number(fields.k || 0)] || 'text').toLowerCase();
    let payload = fields.payload && typeof fields.payload === 'object' && !Array.isArray(fields.payload) ? fields.payload : null;
    if (!payload && ['interactive','rich'].includes(messageType)) { try { const parsed = JSON.parse(body); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) payload = parsed; } catch {} }
    const mediaId = cleanId(fields.media, 120) || null;
    const effectiveType = messageType === 'rich' ? String(payload?._rkaType || payload?.k || payload?.type || 'rich').toLowerCase() : messageType;
    let richReplyTo = cleanId(fields.reply, 120) || null;
    const linkedMessageTargets = {
      comment_message: ['targetMessageId', 'Pesan target komentar'],
      question_response_message: ['questionMessageId', 'Pesan pertanyaan'],
      status_question_answer_message: ['statusMessageId', 'Pesan status'],
      poll_add_option_message: ['pollMessageId', 'Pesan polling'],
      event_response: ['eventMessageId', 'Pesan acara'],
      ai_feedback_message: ['targetMessageId', 'Pesan target']
    };
    if (linkedMessageTargets[effectiveType]) {
      const [fieldName, label] = linkedMessageTargets[effectiveType];
      const targetMessageId = cleanId(payload?.[fieldName], 120);
      const targetMessage = targetMessageId ? db.messages.find(row => row.id === targetMessageId && row.conversationId === c.id) : null;
      if (!targetMessage) throw Object.assign(new Error(`${label} tidak ditemukan di percakapan ini.`), { code: 'bad_message' });
      const expected = { question_response_message: ['question_message'], poll_add_option_message: ['poll','poll_creation','poll_snapshot'], event_response: ['event','event_invitation','scheduled_call_creation'], ai_feedback_message: ['ai_rich_response','ai_artifact_card','text','rich'] }[effectiveType];
      if (expected && !expected.includes(String(targetMessage.messageType || targetMessage.type || '').toLowerCase())) throw Object.assign(new Error(`${label} memiliki tipe yang tidak sesuai.`), { code: 'bad_message' });
      richReplyTo = targetMessage.id;
    }
    if (!encryption) {
      const checked = validateMessageEnvelope({ type: messageType, text: body, media_id: mediaId, payload });
      if (!checked.ok) throw Object.assign(new Error(checked.error), { code: 'bad_message' });
    }
    const k = Math.max(0, Math.min(7, Number(fields.k || (['text'].includes(messageType) ? 0 : MEDIA_TYPES.has(messageType) ? ({image:1,audio:2,audio_stream:2,voice_note:2,video:3,document:4,file:4,sticker:6,lottie_sticker:6,audio_sticker_message:6,ptv:3,gif_media:6,video_clip:3}[messageType] || 4) : ['interactive','button_reply','list_reply','buttons_message','list_message','interactive_message','native_flow_message'].includes(messageType) ? 5 : 7))));
    if (k > 0 && mediaId && !db.media.some(x => x.id === mediaId && x.ownerId === senderId)) throw new Error('Media belum diunggah atau bukan milik akun ini.');
    if (['album','file_bundle','media_gallery','sticker_pack_message'].includes(effectiveType)) {
      const refs = Array.isArray(payload?.items) ? payload.items.map(item => typeof item === 'string' ? item : (item?.mediaId || item?.media_id)).filter(Boolean).slice(0, 20) : [];
      if (!refs.length || refs.some(ref => !db.media.some(media => media.id === cleanId(ref, 120) && media.ownerId === senderId))) throw new Error('Semua media di album/galeri/paket harus diunggah oleh akun pengirim.');
    }
    if (effectiveType === 'carousel_message') {
      const refs = (Array.isArray(payload?.cards) ? payload.cards : []).map(card => card?.mediaId || card?.media_id || card?.imageMediaId || '').filter(Boolean).slice(0, 10);
      if (refs.some(ref => !db.media.some(media => media.id === cleanId(ref, 120) && media.ownerId === senderId))) throw new Error('Media carousel harus diunggah oleh akun pengirim.');
    }
    const additionalMediaRefs = [];
    if (['music_message','audio_sticker_message'].includes(effectiveType) && payload?.audioMediaId) additionalMediaRefs.push(payload.audioMediaId);
    if (effectiveType === 'music_message' && payload?.artworkMediaId) additionalMediaRefs.push(payload.artworkMediaId);
    if (effectiveType === 'status_prompt_message' && payload?.sampleMediaId) additionalMediaRefs.push(payload.sampleMediaId);
    if (effectiveType === 'motion_photo') additionalMediaRefs.push(payload?.stillMediaId, payload?.motionMediaId);
    if (effectiveType === 'sticker_annotation') {
      additionalMediaRefs.push(payload?.targetMediaId);
      for (const annotation of payload?.annotations || []) if (annotation?.stickerMediaId) additionalMediaRefs.push(annotation.stickerMediaId);
    }
    if (effectiveType === 'status_quoted_message' && payload?.thumbnailMediaId) additionalMediaRefs.push(payload.thumbnailMediaId);
    if (effectiveType === 'ai_media_collection') for (const item of payload?.items || []) additionalMediaRefs.push(item?.mediaId || item?.media_id);
    if (effectiveType === 'ai_reel_collection') for (const item of payload?.reels || []) additionalMediaRefs.push(item?.mediaId || item?.videoMediaId, item?.thumbnailMediaId);
    if (effectiveType === 'ai_artifact_card' && (payload?.mediaId || payload?.media_id)) additionalMediaRefs.push(payload.mediaId || payload.media_id);
    if (effectiveType === 'ai_image_grid') for (const item of payload?.items || []) additionalMediaRefs.push(item?.mediaId || item?.media_id);
    if (effectiveType === 'ai_inline_image') additionalMediaRefs.push(payload?.mediaId || payload?.media_id);
    if (additionalMediaRefs.some(ref => !db.media.some(media => media.id === cleanId(ref, 120) && media.ownerId === senderId))) throw new Error('Media tambahan harus diunggah oleh akun pengirim.');
    if (k > 0 && !featureAllowed('media') && mediaId) throw Object.assign(new Error('Pengiriman media dinonaktifkan administrator.'), { code: 'restricted', feature: 'media' });
    const messageId = cleanId(fields.id, 120) || id('msg_');
    if (!validId(messageId)) throw new Error('ID pesan tidak valid.');
    const exists = db.messages.find(m => m.id === messageId);
    if (exists) { sendUser(senderId, { t: 'ack', id: messageId, s: Number(exists.nativeStatus || 1) }); return exists; }
    const ts = Math.max(Date.now() - 300000, Math.min(Date.now() + 30000, Number(fields.ts || Date.now())));
    const expireSeconds = getTimer(c, senderId);
    const m = {
      id: messageId, conversationId: c.id, senderId, senderName: findUser(senderId)?.displayName || '',
      text: body, nativeBody: body, encryption, payload, messageType, presentation: encryption ? null : createRichPresentation({ type: effectiveType, text: body, payload, mediaId }),
      mediaId, replyTo: richReplyTo, forwarded: !!fields.fwd, viewOnce: !!fields.once, viewOnceOpenedBy: [],
      reactions: [], hiddenFor: [], deletedForEveryone: false, editedAt: null, createdAt: iso(ts), updatedAt: iso(ts),
      native: true, nativeK: k, nativeDur: Math.max(0, Number(fields.dur || 0)), nativeTs: ts, nativeUpdatedAt: Date.now(), nativeStatus: 1,
      nativeExpiresAt: expireSeconds > 0 ? Date.now() + expireSeconds * 1000 : 0
    };
    if (!Array.isArray(c.members)) c.members = [];
    if (!c.members.includes(senderId)) c.members.push(senderId);
    db.messages.push(m);
    const streakState = targetId !== sysBotId ? recordDirectMessageStreak(db, c, senderId, ts) : null;
    if (!encryption && targetId !== sysBotId && db.bots.some(b => b.id === targetId && b.enabled !== false)) {
      queueBotUpdate(targetId, m, findUser(senderId) || { id: senderId, username: senderId, displayName: senderId });
    }
    await saveDb();
    broadcastConversation(c, m, currentWs);
    if (streakState) {
      for (const memberId of c.members) {
        const peerId = c.members.find(x => x !== memberId) || '';
        sendUser(memberId, { t: 'streak', s: { ...streakState, chat: peerId, todayMine: streakState.todaySenders.includes(memberId), todayPeer: streakState.todaySenders.includes(peerId) } });
      }
    }
    for (const memberId of c.members) {
      if (memberId !== senderId && !isOnline(memberId)) {
        const sender = findUser(senderId);
        pushUser(memberId, { t: 'message', peer: senderId, chat: nativeChatKey(c, memberId), name: sender?.displayName || sender?.username || 'Pesan baru' }).catch(() => {});
      }
    }
    if (!encryption && targetId === sysBotId && senderId !== sysBotId && Number(m.nativeK || 0) === 0 && String(m.nativeBody || m.text || '').trim()) {
      setImmediate(() => assistantReply(senderId, c.id).catch(e => console.warn('[assistant]', e.message)));
    }
    return m;
  }
  function statusPayload(s, viewerId) {
    const rawColor = s.nativeColor ?? s.color ?? defaultColor;
    const normalizedColor = typeof rawColor === 'string' && /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(rawColor) ? (rawColor.length === 7 ? (0xff000000 | parseInt(rawColor.slice(1), 16)) : (parseInt(rawColor.slice(1), 16) | 0)) : Number(rawColor);
    return {
      id: s.id, author: s.userId || s.author, text: s.nativeText ?? s.text ?? '', color: Number.isFinite(normalizedColor) ? normalizedColor : defaultColor,
      ts: Number(s.nativeTs || ms(s.createdAt) || Date.now()), viewed: (s.views || []).some(v => v.userId === viewerId),
      k: Number(s.nativeK ?? s.k ?? (s.mediaId ? 1 : 0)), media: s.mediaId || s.nativeMedia || '', dur: Number(s.nativeDur || s.dur || 0),
      musicTitle: s.music?.title || s.nativeMusicTitle || '', musicArtist: s.music?.artist || s.nativeMusicArtist || '',
      musicUrl: s.music?.url || s.nativeMusicUrl || '', musicProvider: s.music?.provider || s.nativeMusicProvider || '',
      upd: Number(s.nativeUpdatedAt || ms(s.updatedAt) || ms(s.createdAt) || Date.now())
    };
  }
  function getNativeStatus(idValue) { return db.statuses.find(s => s.id === idValue && Date.parse(s.expiresAt || '2999-01-01') > Date.now()) || null; }
  function pushStatus(s) {
    const authorId = s.userId || s.author;
    for (const u of db.users) {
      if (u.id !== authorId && !u.banned && userHasStatusAccess(u.id, s)) {
        sendUser(u.id, { t: 'status', s: statusPayload(s, u.id) });
      }
    }
    sendUser(authorId, { t: 'status', s: statusPayload(s, authorId) });
  }
  function userHasStatusAccess(uid, s) { return !!findUser(uid) && canViewStory(uid, s, db, hasBlockedEitherWay); }
  function broadcastGroup(c) { for (const uid of c.members || []) sendUser(uid, { t: 'group', g: groupObject(c) }); }
  function chBroadcast(ch, event) {
    const members = channelMembers(ch).map(m => typeof m === 'string' ? m : m.userId).filter(Boolean);
    for (const uid of members) sendUser(uid, event);
    // Channel discovery is public, but realtime posts only go to followers.
  }
  function channelPublic(ch, uid) { return nativeChan(ch, uid); }
  function newChannel(owner, name, about, cat, open, photo) {
    const members = [{ userId: owner.id, role: 'owner', joinedAt: now() }];
    const ch = {
      id: id('chn_'), name, description: about, about, cat: cat || 'umum', ownerId: owner.id, members,
      visibility: 'public', nativeProtocol: true, nativeOpen: !!open, allowMemberPosts: !!open,
      nativePhoto: photo || '', createdAt: now(), updatedAt: now(), pinnedPostId: null, nativeViews: []
    };
    db.channels.push(ch);
    return ch;
  }
  function postToChannel(ch, user, body) {
    const post = {
      id: body.id || id('post_'), channelId: ch.id, cid: ch.id, authorId: user.id, author: user.id,
      text: body.body || '', nativeBody: body.body || '', nativeK: Number(body.k || 0), k: Number(body.k || 0), nativeTs: Date.now(),
      createdAt: now(), updatedAt: now(), mediaId: body.media || null, dur: Number(body.dur || 0), reply: body.reply || null,
      reactions: [], views: [], votes: {}, pollOptions: [], nativePoll: null, pinned: false, deletedAt: null
    };
    if (post.nativeK === 7) {
      try {
        const j = JSON.parse(post.nativeBody || '{}');
        post.pollOptions = Array.isArray(j.opts) ? j.opts.slice(0, 10) : [];
        post.multi = !!j.multi;
        post.nativePoll = { opts: post.pollOptions, votes: {}, closed: 0, multi: post.multi };
      } catch {}
    }
    db.channelPosts.push(post);
    ch.updatedAt = now();
    return post;
  }
  function pushChannelInfo(ch) {
    for (const uid of channelMembers(ch).map(m => typeof m === 'string' ? m : m.userId).filter(Boolean)) {
      sendUser(uid, { t: 'ch_info', c: channelPublic(ch, uid) });
    }
  }
  function publicBot(b) {
    return { id: b.id, name: b.name || '', about: b.about || b.description || '', pub: !!b.pub, cmds: b.cmds || [], users: Number(b.users || 0) };
  }
  async function aiTask(ws, req) {
    const apiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '';
    const endpoint = process.env.AI_BASE_URL || 'https://api.openai.com/v1/chat/completions';
    const model = process.env.AI_MODEL || 'gpt-4o-mini';
    if (!apiKey) return reply(ws, req, { t: 'ai_task_error', error: 'Asisten AI belum dikonfigurasi. Isi AI_API_KEY dan AI_MODEL pada .env.' });
    const kind = cleanText(req.kind, 24);
    const texts = Array.isArray(req.texts) ? req.texts.map(x => cleanText(x, 1000)).slice(0, 100) : [];
    const lang = cleanText(req.lang, 50), tone = cleanText(req.tone, 30);
    const promptMap = {
      summarize: 'Ringkas percakapan berikut dalam poin-poin jelas. Jangan menambah fakta.',
      tasks: 'Ambil hanya tugas atau tindakan nyata yang disebut dalam percakapan. Satu item per baris, atau TIDAK ADA.',
      reply: 'Beri tiga saran balasan singkat yang relevan. Satu saran per baris.',
      rewrite: 'Tulis ulang teks berikut dengan gaya ' + (tone || 'jelas') + ', pertahankan makna.',
      translate: 'Terjemahkan teks berikut ke bahasa ' + (lang || 'Indonesia') + ', pertahankan makna.'
    };
    if (!promptMap[kind]) return reply(ws, req, { t: 'ai_task_error', error: 'Jenis tugas AI tidak didukung.' });
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages: [{ role: 'system', content: promptMap[kind] }, { role: 'user', content: texts.join('\n').slice(0, 50000) }], temperature: 0.4 })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message || `AI provider HTTP ${response.status}`);
      const text = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!text) throw new Error('Provider AI tidak mengembalikan teks.');
      reply(ws, req, { t: 'ai_task_ok', text: text.slice(0, 12000) });
    } catch (e) { reply(ws, req, { t: 'ai_task_error', error: `Tugas AI gagal: ${String(e.message || e).slice(0, 240)}` }); }
  }

  async function authenticate(ws, req) {
    const uid = cleanId(req.id, 80);
    const token = String(req.token || '').slice(0, 256);
    const deviceName = cleanText(req.device || 'Perangkat Android', 100) || 'Perangkat Android';
    const did = cleanId(req.did || '', 120) || crypto.createHash('sha256').update(deviceName + '|' + String(req.v || '')).digest('hex').slice(0, 28);
    if (!validId(uid)) return error(ws, req, 'ID akun tidak valid.', 'badid');
    if (!featureAllowed('messages')) return error(ws, req, 'Server sedang menonaktifkan layanan pesan.', 'maintenance');
    let user = findUser(uid);
    if (!user && token) user = db.users.find(u => u.nativeToken && safeEqual(u.nativeToken, token));
    // Never let a tokenless native registration silently take over a web account
    // that shares the requested ID. Web accounts must authenticate through web login.
    if (user && !user.nativeProvisioned && !user.nativeToken && !token) {
      return error(ws, req, 'ID ini sudah dipakai akun web. Gunakan akun native yang sudah terdaftar atau metode tautan akun.', 'account_exists');
    }
    if (!user) {
      if (token) return error(ws, req, 'Token tidak valid.', 'badtoken');
      if (String(db.settings.registrationOpen).toLowerCase() === 'false' || db.settings.registrationOpen === false) return error(ws, req, 'Pendaftaran akun baru sedang ditutup.', 'registration_closed');
      user = {
        id: uid, username: `rk_${uid.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 20) || crypto.randomBytes(4).toString('hex')}`,
        displayName: cleanText(req.name || `Tamu-${uid.slice(0, 4).toUpperCase()}`, 48), bio: cleanText(req.about || 'Halo! Saya pakai R,K,A CHAT', 160),
        passwordHash: null, photoUrl: null, profileColor: null, nativeColor: Number(req.color || defaultColor), photoData: '',
        createdAt: now(), lastSeenAt: now(), banned: false, settings: {}, nativeToken: crypto.randomBytes(32).toString('hex'),
        nativeProvisioned: true, nativeBot: false, nativeSeen: Date.now()
      };
      // Avoid collision in the REST username namespace.
      if (db.users.some(u => u.username === user.username)) user.username = `rk_${crypto.randomBytes(8).toString('hex')}`;
      db.users.push(user);
      audit(user.id, 'native.account.create', user.id, deviceName);
      await saveDb();
    } else {
      if (user.banned) { send(ws, { t: 'banned', reason: 'Akun ditangguhkan administrator.' }); try { ws.close(4008, 'banned'); } catch {} return; }
      if (user.nativeToken && token !== user.nativeToken) return error(ws, req, 'Token ditolak. Pulihkan atau tautkan perangkat.', 'badtoken');
      if (!user.nativeToken && !token) user.nativeToken = crypto.randomBytes(32).toString('hex');
      if (!user.nativeProvisioned) user.nativeProvisioned = true;
      if (req.name && !user.nativeProfileClaimed && !token) user.displayName = cleanText(req.name, 48) || user.displayName;
      if (req.about && !user.nativeProfileClaimed && !token) user.bio = cleanText(req.about, 160);
      if (req.color && !user.nativeProfileClaimed && !token) user.nativeColor = Number(req.color) || defaultColor;
    }
    if (!user.nativeToken) user.nativeToken = crypto.randomBytes(32).toString('hex');
    if (token && token !== user.nativeToken) return error(ws, req, 'Token ditolak.', 'badtoken');
    const activeDevices = db.devices.filter(d => d.userId === user.id && d.native && d.active !== false);
    let dev = db.devices.find(d => d.userId === user.id && d.native && d.deviceId === did);
    if (!dev && activeDevices.length >= 4) return error(ws, req, 'Batas empat perangkat tercapai. Keluarkan perangkat lama dulu.', 'device_limit');
    if (dev && dev.active === false && activeDevices.filter(d => d.deviceId !== did).length >= 4) return error(ws, req, 'Batas empat perangkat aktif tercapai. Keluarkan perangkat lama dulu.', 'device_limit');
    if (!dev) {
      dev = { id: id('ds_'), userId: user.id, deviceId: did, name: deviceName, createdAt: now(), lastSeenAt: now(), active: true, native: true };
      db.devices.push(dev);
    } else { dev.name = deviceName; dev.lastSeenAt = now(); dev.active = true; dev.revokedAt = null; }
    ws.authUserId = user.id; ws.deviceId = dev.deviceId; ws.deviceRecordId = dev.id;
    ws.clientVersionCode = validVersionCode(req.v);
    ws.active = req.active !== false;
    ws.authAt = Date.now();
    if (!online.has(user.id)) online.set(user.id, new Set());
    online.get(user.id).add(ws);
    user.lastSeenAt = now(); user.nativeSeen = Date.now();
    await saveDb();
    send(ws, {
      t: 'authok', token: user.nativeToken, did: dev.deviceId, has_pin: !!user.nativePinHash,
      me: profile(user, user.id), users: profileList(user.id), privacy: { lastSeen: user.settings?.lastSeen ?? 'everyone', onlineStatus: user.settings?.onlineStatus ?? 'everyone', typingIndicators: user.settings?.typingIndicators !== false }, notifications: notificationPreferences(user), ice_servers: configuredIceServers(user.id)
    });
    send(ws, { t: 'groups', list: db.conversations.filter(c => c.type === 'group' && canAccessConv(user.id, c)).map(groupObject) });
    const timerMap = {};
    for (const c of db.conversations.filter(x => canAccessConv(user.id, x))) {
      if (c.expireSeconds) timerMap[nativeChatKey(c, user.id)] = Number(c.expireSeconds);
    }
    send(ws, { t: 'timers', map: timerMap });
    notifyPresence(user.id, true);
    // Sync channel subscriptions and pull the first message/status batch.
    const mine = db.channels.filter(ch => chJoined(ch, user.id)).map(ch => nativeChan(ch, user.id));
    send(ws, { t: 'ch_mine', list: mine });
    if (db.settings.maintenance === true) send(ws, { t: 'maintenance', text: db.settings.maintenanceMessage || 'Server sedang dalam pemeliharaan.' });
    if (db.settings.noticeText) send(ws, { t: 'notice', n: { id: 'server-notice', title: 'Pengumuman', body: String(db.settings.noticeText).slice(0, 1000) } });
  }

  async function sync(ws, req) {
    const uid = ws.authUserId;
    const since = Math.max(0, Number(req.since || 0));
    const members = new Set(db.conversations.filter(c => canAccessConv(uid, c)).map(c => c.id));
    const rows = db.messages.filter(m => members.has(m.conversationId) && !(m.hiddenFor || []).includes(uid) && Math.max(ms(m.createdAt), Number(m.nativeUpdatedAt || 0), ms(m.updatedAt)) > since)
      .sort((a, b) => Math.max(ms(a.createdAt), Number(a.nativeUpdatedAt || 0)) - Math.max(ms(b.createdAt), Number(b.nativeUpdatedAt || 0)));
    const page = rows.slice(0, 180);
    const statuses = db.statuses.filter(s => Date.parse(s.expiresAt || '2999-01-01') > Date.now() && userHasStatusAccess(uid, s) && Math.max(ms(s.createdAt), Number(s.nativeUpdatedAt || 0)) > since).map(s => statusPayload(s, uid));
    // Only include direct-chat streaks for conversations this authenticated user belongs to.
    const streaks = db.conversations.filter(c => c.type === 'direct' && canAccessConv(uid, c)).map(c => {
      const state = directMessageStreakState(db, c, uid);
      if (!state) return null;
      const peer = c.members.find(x => x !== uid) || '';
      return { ...state, chat: nativeChatKey(c, uid), todayMine: state.todaySenders.includes(uid), todayPeer: state.todaySenders.includes(peer) };
    }).filter(Boolean);
    send(ws, { t: 'batch', msgs: page.map(m => nativeMessageForClient(nativeMessage(m, uid), ws.clientVersionCode)), statuses, streaks, more: rows.length > page.length });
    const blocks = db.blocks.filter(b => b.ownerId === uid).map(b => b.blockedUserId);
    send(ws, { t: 'blocks', list: blocks });
    const myTimers = {};
    for (const c of db.conversations.filter(x => canAccessConv(uid, x) && Number(x.expireSeconds || 0) > 0)) myTimers[nativeChatKey(c, uid)] = Number(c.expireSeconds);
    send(ws, { t: 'timers', map: myTimers });
  }

  async function setStatus(ws, req) {
    if (!featureAllowed('statuses')) throw Object.assign(new Error('Status dinonaktifkan administrator.'), { code: 'restricted', feature: 'status' });
    const uid = ws.authUserId, sid = cleanId(req.id, 120);
    const k = Math.max(0, Math.min(3, Number(req.k || 0)));
    const mid = k > 0 ? cleanId(req.media, 120) : null;
    if (mid && !db.media.some(m => m.id === mid && m.ownerId === uid)) throw new Error('Media status belum diunggah.');
    const audience = normalizeStoryAudience(req.audience, req.audienceUserIds);
    if (audience.mode === 'selected') {
      const known = new Set(db.users.filter(user => user.id !== uid && !user.banned).map(user => user.id));
      audience.allowedUserIds = audience.allowedUserIds.filter(userId => known.has(userId) && !hasBlockedEitherWay(uid, userId));
      if (!audience.allowedUserIds.length) throw new Error('Pilih minimal satu penerima yang valid untuk status ini.');
    }
    const musicTitle = cleanText(req.musicTitle, 100), musicArtist = cleanText(req.musicArtist, 100), musicUrlRaw = cleanText(req.musicUrl, 500);
    let music = null;
    if (musicTitle || musicArtist || musicUrlRaw) {
      let musicUrl = '';
      try {
        const u = new URL(musicUrlRaw);
        const allowedHosts = ['music.apple.com', 'open.spotify.com', 'music.youtube.com', 'youtu.be', 'youtube.com'];
        if (u.protocol === 'https:' && allowedHosts.some(h => u.hostname === h || u.hostname.endsWith('.' + h))) musicUrl = u.toString();
      } catch {}
      if (!musicTitle || !musicArtist || !musicUrl) throw new Error('Info lagu harus berisi judul, artis, dan tautan HTTPS dari layanan musik yang didukung.');
      music = { title: musicTitle, artist: musicArtist, url: musicUrl, provider: new URL(musicUrl).hostname };
    }
    const s = { id: sid || id('sts_'), userId: uid, author: uid, audience, text: cleanText(req.text, 700), nativeText: cleanText(req.text, 700), color: String(Number(req.color || defaultColor)), nativeColor: Number(req.color || defaultColor), kind: k ? ({ 1: 'image', 2: 'audio', 3: 'video' }[k]) : 'text', mediaId: mid, nativeK: k, nativeDur: Math.max(0, Number(req.dur || 0)), nativeTs: Number(req.ts || Date.now()), nativeUpdatedAt: Date.now(), music, nativeMusicTitle: music?.title || '', nativeMusicArtist: music?.artist || '', nativeMusicUrl: music?.url || '', nativeMusicProvider: music?.provider || '', views: [], likes: [], createdAt: now(), expiresAt: iso(Date.now() + Math.max(1, Math.min(168, Number(db.settings.statusLifetimeHours || 24))) * 60 * 60 * 1000) };
    const prev = db.statuses.findIndex(x => x.id === s.id);
    if (prev >= 0) db.statuses.splice(prev, 1);
    db.statuses.push(s); await saveDb(); pushStatus(s);
  }

  async function handleChannel(ws, req) {
    const uid = ws.authUserId;
    const t = req.t;
    const cid = cleanId(req.id || req.cid, 100);
    const ch = db.channels.find(x => x.id === cid);
    const member = ch && chJoined(ch, uid);
    const owner = ch && ch.ownerId === uid;
    const admin = ch && (chRole(ch, uid) === 'admin' || owner);
    const post = db.channelPosts.find(p => p.id === cleanId(req.pid || req.id, 120) && (p.channelId === cid || p.cid === cid)) || db.channelPosts.find(p => p.id === cleanId(req.id, 120));
    switch (t) {
      case 'ch_mine': return reply(ws, req, { t: 'ch_mine', list: db.channels.filter(c => chJoined(c, uid)).map(c => nativeChan(c, uid)) });
      case 'ch_list': {
        const q = cleanText(req.q, 80).toLowerCase(), cat = cleanText(req.cat, 40), offset = Math.max(0, Number(req.offset || 0)), limit = Math.max(1, Math.min(60, Number(req.limit || 30)));
        let list = db.channels.filter(c => c.visibility !== 'private' || chJoined(c, uid)).filter(c => !cat || (c.cat || 'umum') === cat).filter(c => !q || c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q));
        if (req.sort === 'new') list.sort((a,b) => ms(b.createdAt)-ms(a.createdAt));
        else if (req.sort === 'name') list.sort((a,b) => String(a.name).localeCompare(String(b.name)));
        else list.sort((a,b) => channelMembers(b).length - channelMembers(a).length || ms(b.updatedAt)-ms(a.updatedAt));
        return reply(ws, req, { t: 'ch_list', list: list.slice(offset, offset + limit).map(c => nativeChan(c, uid)), total: list.length });
      }
      case 'ch_create': {
        const name = cleanText(req.name, 40); if (!name) throw new Error('Nama saluran wajib diisi.');
        const ch = newChannel(findUser(uid), name, cleanText(req.about, 300), cleanText(req.cat || 'umum', 32), !!req.open, cleanText(req.photo, 300000));
        await saveDb(); pushChannelInfo(ch); return reply(ws, req, { t: 'ch_ok', c: nativeChan(ch, uid) });
      }
      case 'ch_get': {
        if (!ch) return reply(ws, req, { t: 'ch_not_found', error: 'Saluran tidak ditemukan.' });
        if (ch.visibility === 'private' && !member) throw new Error('Saluran privat.');
        return reply(ws, req, { t: 'ch_get', c: nativeChan(ch, uid) });
      }
      case 'ch_history': {
        if (!ch || (ch.visibility === 'private' && !member)) throw new Error('Saluran tidak ditemukan.');
        let rows = chPosts(ch).filter(p => !p.deletedAt && !p.deleted).sort((a,b) => (a.nativeTs || ms(a.createdAt)) - (b.nativeTs || ms(b.createdAt)));
        const before = Number(req.before || 0); if (before) rows = rows.filter(p => (p.nativeTs || ms(p.createdAt)) < before);
        const limit = Math.max(1, Math.min(80, Number(req.limit || 25))); const more = rows.length > limit; rows = rows.slice(-limit);
        const pins = chPosts(ch).filter(p => p.pinned || p.nativePinned).map(p => nativePost(p, uid));
        return reply(ws, req, { t: 'ch_history', posts: rows.map(p => nativePost(p, uid)), pins, more });
      }
      case 'ch_join': {
        if (!ch || ch.visibility === 'private') throw new Error('Saluran tidak ditemukan atau privat.');
        if (!member) channelMembers(ch).push({ userId: uid, role: 'member', joinedAt: now() });
        await saveDb(); pushChannelInfo(ch); return reply(ws, req, { t: 'ch_ok' });
      }
      case 'ch_leave': {
        if (!ch || owner) throw new Error('Pemilik tidak dapat berhenti mengikuti salurannya sendiri.');
        ch.members = channelMembers(ch).filter(m => (typeof m === 'string' ? m : m.userId) !== uid);
        await saveDb(); sendUser(uid, { t: 'ch_left', id: ch.id, deleted: false }); pushChannelInfo(ch); return reply(ws, req, { t: 'ch_ok' });
      }
      case 'ch_mute': {
        if (!ch || !member) throw new Error('Ikuti saluran terlebih dahulu.');
        setChMute(uid, ch.id, !!req.on); await saveDb(); return reply(ws, req, { t: 'ch_ok' });
      }
      case 'ch_post': {
        const target = db.channels.find(c => c.id === cleanId(req.cid, 100));
        if (!target || !chJoined(target, uid)) throw new Error('Ikuti saluran terlebih dahulu.');
        if (!chCanPost(target, uid)) throw Object.assign(new Error('Kamu tidak punya izin memposting di saluran ini.'), { code: 'notadmin' });
        if (!featureAllowed('media') && Number(req.k) > 0) throw Object.assign(new Error('Media dinonaktifkan administrator.'), { code: 'restricted', feature: 'media' });
        const mediaId = cleanId(req.media, 120) || null;
        if (mediaId && !db.media.some(m => m.id === mediaId && m.ownerId === uid)) throw new Error('Media belum diunggah.');
        const p = postToChannel(target, findUser(uid), { id: cleanId(req.id, 120), body: cleanText(req.body, 5000), k: req.k, media: mediaId, dur: req.dur, reply: req.reply });
        await saveDb();
        const event = { t: 'ch_post', name: target.name, p: nativePost(p, uid) };
        chBroadcast(target, event);
        return reply(ws, req, { t: 'ch_ok' });
      }
      case 'ch_view': {
        const ids = Array.isArray(req.ids) ? req.ids.map(x => cleanId(x, 120)).slice(0, 100) : [];
        for (const pid of ids) { const p = db.channelPosts.find(x => x.id === pid); if (p) { p.views = Array.isArray(p.views) ? p.views : []; if (!p.views.some(v => v.userId === uid)) p.views.push({ userId: uid, createdAt: now() }); p.nativeViews = p.views.length; } }
        await saveDb(); return reply(ws, req, { t: 'ch_ok' });
      }
      case 'ch_delete': {
        if (!ch || !owner) throw Object.assign(new Error('Hanya pemilik yang dapat menghapus saluran.'), { code: 'notadmin' });
        for (const m of channelMembers(ch)) sendUser(typeof m === 'string' ? m : m.userId, { t: 'ch_left', id: ch.id, deleted: true });
        db.channels = db.channels.filter(x => x.id !== ch.id); db.channelPosts = db.channelPosts.filter(p => p.channelId !== ch.id && p.cid !== ch.id); await saveDb(); return reply(ws, req, { t: 'ch_ok' });
      }
      case 'ch_stats': {
        if (!ch || !admin) throw Object.assign(new Error('Khusus pemilik/admin saluran.'), { code: 'notadmin' });
        const rows = chPosts(ch); const totalViews = rows.reduce((n,p) => n + (p.views || []).length, 0);
        const series = Array.from({length:14}, (_,i) => { const day = Date.now() - (13-i)*86400000; return channelMembers(ch).filter(m => ms(m.joinedAt) >= day && ms(m.joinedAt) < day+86400000).length; });
        const top = rows.slice().sort((a,b) => (b.views||[]).length-(a.views||[]).length).slice(0,5).map(p => ({ ...nativePost(p,uid), views:(p.views||[]).length, reacts:(p.reactions||[]).length }));
        return reply(ws, req, { t:'ch_stats', subs:channelMembers(ch).length, joined7:channelMembers(ch).filter(m => ms(m.joinedAt) > Date.now()-7*86400000).length, avgViews:rows.length?Math.round(totalViews/rows.length):0, reach:channelMembers(ch).length?Math.min(100,Math.round(totalViews/channelMembers(ch).length)):0, posts:rows.length, reacts:rows.reduce((n,p)=>n+(p.reactions||[]).length,0), series, top });
      }
      case 'ch_report': {
        if (!ch) throw new Error('Saluran tidak ditemukan.');
        db.nativeReports.push({ id:id('rpt_'), type:'channel', channelId:ch.id, reporterId:uid, reason:cleanText(req.reason,200), createdAt:now(), status:'open' }); await saveDb(); return reply(ws, req, { t:'ch_ok' });
      }
      case 'ch_edit': {
        if (!ch || !admin) throw Object.assign(new Error('Khusus pemilik/admin saluran.'), { code: 'notadmin' });
        if (req.name !== undefined) { const v=cleanText(req.name,40); if (!v) throw new Error('Nama saluran wajib diisi.'); ch.name=v; }
        if (req.about !== undefined) { ch.about=cleanText(req.about,300); ch.description=ch.about; }
        if (req.cat !== undefined) ch.cat=cleanText(req.cat,32);
        if (req.photo !== undefined) ch.nativePhoto=cleanText(req.photo,300000);
        if (owner && req.open !== undefined) { ch.nativeOpen=!!req.open; ch.allowMemberPosts=!!req.open; }
        ch.updatedAt=now(); await saveDb(); pushChannelInfo(ch); return reply(ws, req, {t:'ch_ok'});
      }
      case 'ch_react': {
        const p0 = db.channelPosts.find(p => p.id === cleanId(req.pid,120)); if (!p0) throw new Error('Posting tidak ditemukan.');
        const targetCh = db.channels.find(c => c.id === (p0.channelId || p0.cid));
        if (!targetCh || !chJoined(targetCh, uid)) throw new Error('Ikuti saluran terlebih dahulu untuk memberi reaksi.');
        p0.reactions=Array.isArray(p0.reactions)?p0.reactions:[]; const emo=cleanText(req.e,16);
        if (!emo) throw new Error('Reaksi tidak valid.');
        const ri=p0.reactions.findIndex(r=>r.userId===uid); if (ri>=0 && p0.reactions[ri].emoji===emo) p0.reactions.splice(ri,1); else if (ri>=0) p0.reactions[ri].emoji=emo; else p0.reactions.push({userId:uid,emoji:emo,createdAt:now()});
        await saveDb(); chBroadcast(targetCh,{t:'ch_upd',p:nativePost(p0,uid)}); return reply(ws,req,{t:'ch_ok'});
      }
      case 'ch_pin': {
        if (!post || !ch) throw new Error('Posting tidak ditemukan.'); if (!admin) throw Object.assign(new Error('Khusus admin saluran.'),{code:'notadmin'});
        post.pinned=!!req.on; post.nativePinned=!!req.on; if (req.on) ch.pinnedPostId=post.id; else if (ch.pinnedPostId===post.id) ch.pinnedPostId=null;
        await saveDb(); chBroadcast(ch,{t:'ch_upd',p:nativePost(post,uid)}); return reply(ws,req,{t:'ch_ok'});
      }
      case 'ch_close_poll': {
        if (!post || !admin) throw Object.assign(new Error('Tidak dapat menutup polling.'),{code:'notadmin'});
        post.closed=true; if (post.nativePoll) post.nativePoll.closed=1; await saveDb(); const c0=db.channels.find(c=>c.id===post.channelId); if(c0) chBroadcast(c0,{t:'ch_upd',p:nativePost(post,uid)}); return reply(ws,req,{t:'ch_ok'});
      }
      case 'ch_edit_post': {
        if (!post || post.authorId !== uid || post.nativeK === 7) throw new Error('Posting tidak dapat diedit.');
        post.text=cleanText(req.body,5000); post.nativeBody=post.text; post.updatedAt=now(); post.edited=true; await saveDb(); const c0=db.channels.find(c=>c.id===post.channelId); if(c0) chBroadcast(c0,{t:'ch_upd',p:nativePost(post,uid)}); return reply(ws,req,{t:'ch_ok'});
      }
      case 'ch_del_post': {
        const p0=db.channelPosts.find(p=>p.id===cleanId(req.id,120)); const c0=p0&&db.channels.find(c=>c.id===p0.channelId);
        if(!p0||!c0||!(p0.authorId===uid||chCanPost(c0,uid))) throw Object.assign(new Error('Tidak punya izin menghapus posting.'),{code:'notadmin'});
        p0.deletedAt=now(); await saveDb(); chBroadcast(c0,{t:'ch_post_del',cid:c0.id,id:p0.id}); return reply(ws,req,{t:'ch_ok'});
      }
      case 'ch_vote': {
        const p0=db.channelPosts.find(p=>p.id===cleanId(req.pid,120)); if(!p0) throw new Error('Polling tidak ditemukan.');
        const options=Array.isArray(p0.pollOptions)&&p0.pollOptions.length?p0.pollOptions:(Array.isArray(p0.nativePoll?.opts)?p0.nativePoll.opts:[]);
        if(!options.length) throw new Error('Polling tidak ditemukan.');
        const c0=db.channels.find(c=>c.id===(p0.channelId||p0.cid)); if(!c0 || !chJoined(c0,uid)) throw new Error('Ikuti saluran terlebih dahulu untuk memberikan suara.');
        if(p0.closed||p0.nativePoll?.closed) throw new Error('Polling sudah ditutup.');
        p0.votes=p0.votes||{}; const selected=Array.isArray(req.opts)?req.opts.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<options.length).slice(0,10):[];
        if(!selected.length) throw new Error('Pilih setidaknya satu opsi polling yang valid.');
        p0.votes[uid]=selected; if(p0.nativePoll) p0.nativePoll.votes=p0.votes; await saveDb(); chBroadcast(c0,{t:'ch_upd',p:nativePost(p0,uid)}); return reply(ws,req,{t:'ch_ok'});
      }
      default: return false;
    }
  }

  async function handle(ws, req) {
    if (!req || typeof req !== 'object' || typeof req.t !== 'string') return;
    if (!checkRate(ws, 300, 60000)) { error(ws, req, 'Terlalu banyak permintaan.', 'ratelimit'); return; }
    const t = req.t;
    if (t === 'link_request') {
      const code = crypto.randomBytes(8).toString('hex').toUpperCase();
      const sid = id('sid_'); const exp = Date.now() + 120000;
      pendingLinks.set(code, { code, sid, ws, did: cleanId(req.did, 120) || crypto.randomUUID().replaceAll('-', ''), device: cleanText(req.name || req.device || 'Perangkat baru',100), exp, approved: false });
      send(ws, { t:'link_code', sid, code, exp }); return;
    }
    if (t === 'recover') {
      const accountId = cleanId(req.id, 80);
      const target = findUser(accountId); const pin = String(req.pin || '');
      const remote = String(ws._socket?.remoteAddress || 'unknown').slice(0, 80);
      const key = `${accountId}:${remote}`; const current = recoveryAttempts.get(key) || { count: 0, until: 0, start: Date.now() };
      if (current.until > Date.now()) { send(ws, { t: 'recover_fail', reason: 'locked', wait: Math.ceil((current.until - Date.now()) / 1000), left: 0 }); return; }
      const valid = !!(target && target.nativePinHash && /^\d{6}$/.test(pin) && await bcrypt.compare(pin, target.nativePinHash));
      if (!valid) {
        current.count += 1;
        if (current.count >= 5) { current.until = Date.now() + 15 * 60 * 1000; current.count = 0; }
        recoveryAttempts.set(key, current);
        send(ws, { t: 'recover_fail', reason: current.until > Date.now() ? 'locked' : 'invalid', wait: Math.ceil(Math.max(0, current.until - Date.now()) / 1000), left: current.until > Date.now() ? 0 : Math.max(0, 5 - current.count) }); return;
      }
      recoveryAttempts.delete(key);
      target.nativeToken=crypto.randomBytes(32).toString('hex'); target.nativeSeen=Date.now(); target.lastSeenAt=now();
      const did = cleanId(req.did, 120) || crypto.randomUUID().replaceAll('-', '');
      let currentDevice = null;
      for (const d of db.devices) if (d.userId===target.id && d.native) {
        if (d.deviceId === did && !currentDevice) currentDevice = d;
        d.active=false; d.revokedAt=now();
      }
      if (currentDevice) { currentDevice.active = true; currentDevice.revokedAt = null; currentDevice.name = cleanText(req.device || 'Perangkat pemulihan',100); currentDevice.lastSeenAt = now(); }
      else db.devices.push({ id: id('ds_'), userId: target.id, deviceId: did, name: cleanText(req.device || 'Perangkat pemulihan',100), createdAt: now(), lastSeenAt: now(), active: true, native: true });
      for (const socket of online.get(target.id) || []) { send(socket, { t: 'err', code: 'renamed', msg: 'Akun dipulihkan dari perangkat lain.' }); try { socket.close(4004, 'account recovered'); } catch {} }
      await saveDb(); send(ws,{t:'recover_ok',id:target.id,token:target.nativeToken,did}); return;
    }
    if (t === 'auth') { await authenticate(ws,req); return; }
    if (!ws.authUserId) { error(ws, req, 'Autentikasi diperlukan.', 'unauthenticated'); return; }
    const uid = ws.authUserId;
    const me = findUser(uid);
    if (!me || me.banned) { send(ws,{t:'banned'}); try{ws.close(4008,'banned');}catch{} return; }

    switch (t) {
      case 'active': { ws.active = !!req.v; me.nativeSeen=Date.now(); me.lastSeenAt=now(); await saveDb(); notifyPresence(uid, isOnline(uid)); ws.callNotified = ws.callNotified || new Set(); for (const call of db.calls.filter(c => c.native && c.state === 'ringing' && (c.members || []).includes(uid) && c.initiatorId !== uid)) { if (ws.callNotified.has(call.id)) continue; ws.callNotified.add(call.id); const caller=findUser(call.initiatorId); send(ws,{t:'call_invite',from:call.initiatorId,to:uid,cid:call.id,video:call.type==='video',name:caller?.displayName||caller?.username||'Panggilan masuk'}); } return; }
      case 'push_register': {
        const token=cleanText(req.token,4096); if(token.length<20) return;
        db.pushTokens=db.pushTokens.filter(p=>!(p.userId===uid&&(p.token===token||p.deviceId===ws.deviceId))); db.pushTokens.push({id:id('push_'),userId:uid,deviceId:ws.deviceId,token,platform:'android',createdAt:now(),lastSeenAt:now()}); await saveDb(); return;
      }
      case 'sync': await sync(ws,req); return;
      case 'send': {
        try { await deliverMessage(uid, req.to || req.m?.to, !!(req.g ?? req.m?.g), req.m || req, ws); }
        catch(e){ error(ws,req,e.message,e.code||'send_failed'); }
        return;
      }
      case 'recv': case 'read': {
        const ids = Array.isArray(req.ids) ? req.ids.map(x=>cleanId(x,120)).slice(0,200) : [];
        for(const mid of ids){
          const m=db.messages.find(x=>x.id===mid); if(!m) continue; const c=findConvById(m.conversationId); if(!canAccessConv(uid,c)||m.senderId===uid) continue;
          db.receipts=db.receipts||[]; const state=t==='read'?'read':'delivered'; let r=db.receipts.find(x=>x.messageId===mid&&x.userId===uid&&x.state===state); if(!r) db.receipts.push({id:id('rcpt_'),messageId:mid,conversationId:c.id,userId:uid,state,createdAt:now()});
          m.nativeStatus=Math.max(Number(m.nativeStatus||1),t==='read'?3:2); m.nativeUpdatedAt=Date.now(); m.updatedAt=now();
          sendUser(m.senderId,{t:'ack',id:m.id,s:m.nativeStatus});
        }
        await saveDb(); return;
      }
      case 'typing': {
        const chat=cleanId(req.chat,100); let c=findConvById(chat); if(!c) c=findDirect(uid,chat); if(!c||!canAccessConv(uid,c)) return;
        const typing = !!req.rec;
        if (me.settings?.typingIndicators === false || !typingThrottle.allow(uid, c.id, typing)) return;
        for (const memberId of c.members) {
          if (memberId === uid || (db.blocks || []).some(b => (b.ownerId === uid && b.blockedUserId === memberId) || (b.ownerId === memberId && b.blockedUserId === uid))) continue;
          const recipient = findUser(memberId);
          if (!canSendTyping(me, recipient)) continue;
          sendUser(memberId,{t:'typing',chat:nativeChatKey(c,memberId),from:uid,rec:typing});
        }
        return;
      }
      case 'edit': {
        const m=db.messages.find(x=>x.id===cleanId(req.id,120)); const c=m&&findConvById(m.conversationId);
        if(!m||m.senderId!==uid||m.deletedForEveryone||!canAccessConv(uid,c)) return error(ws,req,'Pesan tidak dapat diedit.','notallowed');
        const editWindow=Number(db.settings.messageEditMinutes||15)*60000; if(Date.now()-ms(m.createdAt)>editWindow) return error(ws,req,'Batas waktu edit pesan sudah lewat.','notallowed');
        const nextText=cleanText(req.body,MAX_TEXT);
        if (m.text !== nextText && !m.encrypted && !m.encryption && !m.viewOnce && !m.viewOnceText) {
          db.messageEdits=Array.isArray(db.messageEdits)?db.messageEdits:[];
          db.messageEdits.push({id:id('medit_'),messageId:m.id,conversationId:c.id,editorId:uid,text:String(m.text||'').slice(0,10000),editedAt:now(),revision:Number(m.revisionCount||0)+1});
          m.revisionCount=Number(m.revisionCount||0)+1;
          const edits=db.messageEdits.filter(x=>x.messageId===m.id).sort((a,b)=>ms(b.createdAt)-ms(a.createdAt));
          const keep=new Set(edits.slice(0,20).map(x=>x.id)); db.messageEdits=db.messageEdits.filter(x=>x.messageId!==m.id||keep.has(x.id));
        }
        m.text=nextText; m.nativeBody=m.text; m.editedAt=now(); m.updatedAt=now(); m.nativeUpdatedAt=Date.now(); await saveDb(); for(const member of c.members) sendUser(member,{t:'msg',m:nativeMessage(m,member)}); return;
      }
      case 'del': {
        const m=db.messages.find(x=>x.id===cleanId(req.id,120)); const c=m&&findConvById(m.conversationId);
        if(!m||m.senderId!==uid||!canAccessConv(uid,c)) return error(ws,req,'Pesan tidak dapat dihapus.','notallowed');
        m.deletedForEveryone=true; m.text=''; m.nativeBody=''; m.mediaId=null; m.updatedAt=now(); m.nativeUpdatedAt=Date.now(); await saveDb(); for(const member of c.members) sendUser(member,{t:'msg',m:nativeMessage(m,member)}); return;
      }
      case 'react': {
        const m=db.messages.find(x=>x.id===cleanId(req.id,120)); const c=m&&findConvById(m.conversationId); if(!m||!canAccessConv(uid,c)) return;
        m.reactions=Array.isArray(m.reactions)?m.reactions:[]; const emoji=cleanText(req.e,16); const ri=m.reactions.findIndex(r=>r.userId===uid);
        if(ri>=0&&m.reactions[ri].emoji===emoji)m.reactions.splice(ri,1); else if(ri>=0)m.reactions[ri].emoji=emoji; else m.reactions.push({userId:uid,emoji,createdAt:now()});
        m.nativeUpdatedAt=Date.now();m.updatedAt=now();await saveDb();for(const member of c.members)sendUser(member,{t:'msg',m:nativeMessage(m,member)});return;
      }
      case 'once_open': {
        const m=db.messages.find(x=>x.id===cleanId(req.id,120)); if(!m||!m.viewOnce||m.senderId===uid)return;
        const c=findConvById(m.conversationId); if(!canAccessConv(uid,c))return;
        m.viewOnceOpenedBy=Array.isArray(m.viewOnceOpenedBy)?m.viewOnceOpenedBy:[]; if(!m.viewOnceOpenedBy.includes(uid))m.viewOnceOpenedBy.push(uid);
        m.nativeUpdatedAt=Date.now();m.updatedAt=now();await saveDb();for(const member of c.members)sendUser(member,{t:'msg',m:nativeMessage(m,member)});return;
      }
      case 'group_create': {
        if(!featureAllowed('groups'))return error(ws,req,'Fitur grup dinonaktifkan.','restricted');
        const gid=cleanId(req.id,100);if(!validId(gid))return error(ws,req,'ID grup tidak valid.');
        let c=findConvById(gid); if(!c){const ids=Array.isArray(req.members)?req.members.slice(0,MAX_GROUP_MEMBERS-1).map(x=>cleanId(x,80)).filter(x=>findUser(x)&&!findUser(x).banned):[];const members=[...new Set([uid,...ids])].slice(0,MAX_GROUP_MEMBERS);c={id:gid,type:'group',name:cleanText(req.name,80)||'Grup baru',members,ownerId:uid,admins:[uid],roles:{},nativeColor:Number(req.color||defaultColor),nativePhoto:'',createdAt:now(),native:true};db.conversations.push(c);}
        await saveDb();broadcastGroup(c);return;
      }
      case 'group_add': {
        const c=findConvById(cleanId(req.gid,100));if(!c||c.type!=='group'||(c.ownerId!==uid&&!(c.admins||[]).includes(uid)))return error(ws,req,'Hanya admin grup yang dapat menambah anggota.','notadmin');
        const ids=Array.isArray(req.members)?[...new Set(req.members.map(x=>cleanId(x,80)).filter(x=>findUser(x)&&!findUser(x).banned))]:[];const plan=planGroupMemberAdditions(c.members,ids);if(plan.exceedsLimit)return error(ws,req,`Grup dibatasi ${MAX_GROUP_MEMBERS.toLocaleString('id-ID')} anggota.`,'groupfull');for(const x of plan.additions)c.members.push(x);await saveDb();broadcastGroup(c);return;
      }
      case 'group_remove': {
        const c=findConvById(cleanId(req.gid,100)), target=cleanId(req.uid,80);if(!c||c.type!=='group')return error(ws,req,'Grup tidak ditemukan.');if(target!==uid&&c.ownerId!==uid&&!(c.admins||[]).includes(uid))return error(ws,req,'Tidak punya izin.','notadmin');if(target===c.ownerId&&uid!==c.ownerId)return error(ws,req,'Pemilik tidak bisa dikeluarkan.','notadmin');
        c.members=c.members.filter(x=>x!==target);c.admins=(c.admins||[]).filter(x=>x!==target);await saveDb();sendUser(target,{t:'group_removed',id:c.id,deleted:c.members.length===0});broadcastGroup(c);return;
      }
      case 'group_role': {
        const c=findConvById(cleanId(req.gid,100)), target=cleanId(req.uid,80), role=cleanText(req.role,20);if(!c||c.type!=='group'||(c.ownerId!==uid&&!(c.admins||[]).includes(uid)))return error(ws,req,'Hanya admin grup.','notadmin');
        c.roles=c.roles||{};if(role==='admin'){if(!c.admins.includes(target))c.admins.push(target);c.roles[target]='admin';}else{c.admins=(c.admins||[]).filter(x=>x!==target);c.roles[target]='member';}await saveDb();broadcastGroup(c);return;
      }
      case 'group_leave': {
        const c=findConvById(cleanId(req.gid,100));if(!c||c.type!=='group')return error(ws,req,'Grup tidak ditemukan.');if(c.ownerId===uid&&c.members.length>1)return error(ws,req,'Pemilik harus memindahkan kepemilikan sebelum keluar.','notadmin');
        c.members=c.members.filter(x=>x!==uid);c.admins=(c.admins||[]).filter(x=>x!==uid);await saveDb();send(ws,{t:'group_removed',id:c.id,deleted:c.members.length===0});broadcastGroup(c);return;
      }
      case 'group_edit': {
        const c=findConvById(cleanId(req.gid,100));if(!c||c.type!=='group'||(c.ownerId!==uid&&!(c.admins||[]).includes(uid)))return error(ws,req,'Hanya admin grup.','notadmin');if(req.name!==undefined)c.name=cleanText(req.name,80);if(req.photo!==undefined)c.nativePhoto=cleanText(req.photo,300000);await saveDb();broadcastGroup(c);return;
      }
      case 'devices_list': {
        const list=db.devices.filter(d=>d.userId===uid&&d.native&&d.active!==false).map(d=>({did:d.deviceId,name:d.name,created:ms(d.createdAt),seen:ms(d.lastSeenAt),current:d.deviceId===ws.deviceId,online:[...(online.get(uid)||[])].some(s=>s.deviceId===d.deviceId&&s.readyState===WebSocket.OPEN)}));send(ws,{t:'devices',list});return;
      }
      case 'device_revoke': {
        const did=cleanId(req.did,120);const d=db.devices.find(x=>x.userId===uid&&x.native&&x.deviceId===did&&x.active!==false);if(!d)return error(ws,req,'Perangkat tidak ditemukan.');if(d.deviceId===ws.deviceId)return error(ws,req,'Tidak dapat mengeluarkan perangkat ini.');d.active=false;d.revokedAt=now();db.pushTokens=db.pushTokens.filter(p=>!(p.userId===uid&&p.deviceId===did));for(const s of online.get(uid)||[])if(s.deviceId===did){send(s,{t:'err',code:'badtoken'});try{s.close(4004,'revoked');}catch{}}await saveDb();return;
      }
      case 'device_logout': {
        const d=db.devices.find(x=>x.id===ws.deviceRecordId);if(d){d.active=false;d.lastSeenAt=now();}await saveDb();try{ws.close(1000,'logout');}catch{}return;
      }
      case 'link_lookup': {
        const code=cleanText(req.code,16).replace(/^(?:rka-chat|chatku):\/\/link\//,'').toUpperCase();const link=pendingLinks.get(code);
        if(!link||link.exp<Date.now()||link.ws.readyState!==WebSocket.OPEN)return send(ws,{t:'link_info',ok:false,reason:'expired'});
        linkLookups.set(ws,code);send(ws,{t:'link_info',ok:true,name:link.device});return;
      }
      case 'link_approve': {
        const code=cleanText(req.code,16).toUpperCase();const link=pendingLinks.get(code);if(!link||link.exp<Date.now()||link.ws.readyState!==WebSocket.OPEN)return send(ws,{t:'link_result',ok:false,reason:'expired'});
        if (!me.nativeToken) me.nativeToken = crypto.randomBytes(32).toString('hex');
        const devices=db.devices.filter(d=>d.userId===uid&&d.native&&d.active!==false);const existing=devices.find(d=>d.deviceId===link.did&&d.active!==false);
        if(devices.length>=4&&!existing)return send(ws,{t:'link_result',ok:false,reason:'maxdevices'});
        if (!existing) db.devices.push({ id:id('ds_'), userId:uid, deviceId:link.did, name:link.device, createdAt:now(), lastSeenAt:now(), active:true, native:true });
        link.approved=true;link.userId=uid;send(link.ws,{t:'link_done',uid,token:me.nativeToken,did:link.did});send(ws,{t:'link_result',ok:true});pendingLinks.delete(code);linkLookups.delete(ws);await saveDb();return;
      }
      case 'account_delete': {
        if(!req.confirm)return error(ws,req,'Konfirmasi penghapusan akun diperlukan.');
        const ids=db.conversations.filter(c=>c.members.includes(uid)).map(c=>c.id);db.conversations=db.conversations.map(c=>({...c,members:c.members.filter(x=>x!==uid),admins:(c.admins||[]).filter(x=>x!==uid)})).filter(c=>c.members.length>0);
        db.messages=db.messages.filter(m=>m.senderId!==uid&&!ids.includes(m.conversationId));db.statuses=db.statuses.filter(s=>(s.userId||s.author)!==uid);db.devices=db.devices.filter(d=>d.userId!==uid);db.pushTokens=db.pushTokens.filter(p=>p.userId!==uid);db.pushQueue=(db.pushQueue||[]).filter(p=>p.userId!==uid);db.contacts=db.contacts.filter(c=>c.ownerId!==uid&&c.contactUserId!==uid);db.blocks=db.blocks.filter(b=>b.ownerId!==uid&&b.blockedUserId!==uid);db.users=db.users.filter(u=>u.id!==uid);await saveDb();sendUser(uid,{t:'account_deleted'});for(const s of online.get(uid)||[]){try{s.close(4004,'deleted');}catch{}}return;
      }
      case 'block': {
        const target=cleanId(req.uid,80);if(!findUser(target)||target===uid)return error(ws,req,'Target tidak valid.');db.blocks=db.blocks||[];
        if(req.on){if(!db.blocks.some(x=>x.ownerId===uid&&x.blockedUserId===target))db.blocks.push({id:id('blk_'),ownerId:uid,blockedUserId:target,createdAt:now()});}
        else db.blocks=db.blocks.filter(x=>!(x.ownerId===uid&&x.blockedUserId===target));await saveDb();send(ws,{t:'blocks',list:db.blocks.filter(x=>x.ownerId===uid).map(x=>x.blockedUserId)});return;
      }
      case 'report': {
        const target=cleanId(req.uid,80), category=cleanText(req.category||'other',32).toLowerCase();
        const allowed=['scam','fake','impersonation','spam','harassment','suspicious_link','illegal_content','other'];
        if(!findUser(target)||target===uid)return error(ws,req,'Target tidak valid.');
        if(!allowed.includes(category))return error(ws,req,'Kategori laporan tidak valid.');
        const messageId=cleanId(req.mid,120)||null;
        let evidence=null;
        if(messageId){
          evidence=db.messages.find(m=>m.id===messageId&&m.senderId===target&&findConvById(m.conversationId)?.members?.includes(uid));
          if(!evidence)return error(ws,req,'Pesan bukti tidak ditemukan atau bukan dikirim akun yang dilaporkan.');
        }
        const high=['scam','impersonation','illegal_content','suspicious_link'].includes(category);
        const report={id:id('rep_'),reporterId:uid,targetUserId:target,messageId,category,reason:cleanText(req.reason,500)||category,evidenceText:evidence?cleanText(evidence.nativeBody||evidence.text||'',1000):'',priority:high?'high':'normal',status:'open',createdAt:now(),dueAt:new Date(Date.now()+(high?30:24*60)*60000).toISOString()};
        db.reports.push(report);audit(uid,'native.report',target,`${category}: ${cleanText(req.reason,100)}`);await saveDb();send(ws,{t:'report_ok'});return;
      }
      case 'pin_set': {
        const pin=String(req.pin||'');if(!/^\d{6}$/.test(pin))return send(ws,{t:'pin_fail',reason:'format'});if(me.nativePinHash&&!(await bcrypt.compare(String(req.old||''),me.nativePinHash)))return send(ws,{t:'pin_fail',reason:'old',left:2});me.nativePinHash=await bcrypt.hash(pin,12);await saveDb();send(ws,{t:'pin_ok',has:true});return;
      }
      case 'pin_remove': {
        if(!me.nativePinHash)return send(ws,{t:'pin_fail',reason:'old',left:0});if(!(await bcrypt.compare(String(req.old||''),me.nativePinHash)))return send(ws,{t:'pin_fail',reason:'old',left:2});delete me.nativePinHash;await saveDb();send(ws,{t:'pin_ok',has:false});return;
      }
      case 'notice_ack': {
        if(!Array.isArray(db.nativeNotices))db.nativeNotices=[];db.nativeNotices.push({id:cleanId(req.id,120),userId:uid,ackAt:now()});return;
      }
      case 'profile_lookup': {
        const key=cleanId(req.id,100).replace(/^@/, '').toLowerCase();
        const u=db.users.find(x=>String(x.id).toLowerCase()===key||(x.username||'').toLowerCase()===key);
        if(!u||u.banned)return send(ws,{t:'err',code:'nouser',msg:'Pengguna tidak ditemukan.'});
        send(ws,{t:'profile_preview',u:profile(u, uid)});
        return;
      }
      case 'lookup': {
        const key=cleanId(req.id,100).replace(/^@/, '').toLowerCase();
        const u=db.users.find(x=>String(x.id).toLowerCase()===key||(x.username||'').toLowerCase()===key);
        if(!u||u.banned)return send(ws,{t:'err',code:'nouser',msg:'Pengguna tidak ditemukan.'});
        db.contacts = Array.isArray(db.contacts) ? db.contacts : [];
        if(!db.contacts.some(c=>c.ownerId===uid&&c.contactUserId===u.id)) {
          db.contacts.push({id:id('ct_'),ownerId:uid,contactUserId:u.id,createdAt:now()});
          await saveDb();
        }
        send(ws,{t:'user',u:profile(u, uid),added:true});
        const presence = buildPresenceEvent(u, uid, isOnline(u.id), db);
        if (presence) send(ws, presence);
        // The lookup is one-way: the target is not silently made a contact and
        // does not receive a profile broadcast unless they add this account too.
        return;
      }
      case 'privacy_settings': {
        me.settings = me.settings && typeof me.settings === 'object' ? me.settings : {};
        for (const key of ['lastSeen', 'onlineStatus']) {
          if (req[key] === undefined) continue;
          const value = req[key];
          if (!(typeof value === 'boolean' || ['everyone', 'contacts', 'nobody'].includes(String(value)))) return error(ws, req, `${key} harus everyone, contacts, atau nobody.`, 'invalid');
          me.settings[key] = typeof value === 'boolean' ? (value ? 'everyone' : 'nobody') : String(value);
        }
        if (req.typingIndicators !== undefined) {
          if (typeof req.typingIndicators !== 'boolean') return error(ws, req, 'typingIndicators harus boolean.', 'invalid');
          me.settings.typingIndicators = req.typingIndicators;
        }
        await saveDb();
        send(ws, { t: 'privacy_settings_ok', settings: { lastSeen: me.settings.lastSeen ?? 'everyone', onlineStatus: me.settings.onlineStatus ?? 'everyone', typingIndicators: me.settings.typingIndicators !== false }, rid: req.rid });
        notifyPresence(uid, isOnline(uid));
        return;
      }
      case 'profile': {
        if(req.name!==undefined)me.displayName=cleanText(req.name,48)||me.displayName;if(req.about!==undefined)me.bio=cleanText(req.about,160);if(req.color!==undefined)me.nativeColor=Number(req.color)||defaultColor;if(req.photo!==undefined)me.photoData=cleanText(req.photo,250000);me.nativeProfileClaimed=true;me.lastSeenAt=now();me.nativeSeen=Date.now();await saveDb();
        sendProfileToRelated(uid,{t:'user',u:profile(me),added:false});send(ws,{t:'user',u:profile(me,uid),added:false});return;
      }
      case 'status_post': await setStatus(ws,req); return;
      case 'status_del': {
        const s=db.statuses.find(x=>x.id===cleanId(req.id,120)&&(x.userId||x.author)===uid);if(!s)return;db.statuses=db.statuses.filter(x=>x.id!==s.id);await saveDb();broadcastAll({t:'status',s:{id:s.id,author:uid,deleted:true,upd:Date.now()}});return;
      }
      case 'status_view': {
        const s=getNativeStatus(cleanId(req.id,120));if(!s||!userHasStatusAccess(uid,s))return;s.views=Array.isArray(s.views)?s.views:[];if(!s.views.some(v=>v.userId===uid)){const view={userId:uid,createdAt:now()};s.views.push(view);await saveDb();sendUser(s.userId||s.author,{t:'status_view',id:s.id,from:uid,at:view.createdAt});}return;
      }
      case 'status_like': {
        const s=getNativeStatus(cleanId(req.id,120));if(!s||!userHasStatusAccess(uid,s))return;s.likes=Array.isArray(s.likes)?s.likes:[];const idx=s.likes.findIndex(v=>v.userId===uid);if(req.on===false&&idx>=0)s.likes.splice(idx,1);else if(req.on!==false&&idx<0)s.likes.push({userId:uid,createdAt:now()});await saveDb();sendUser(s.userId||s.author,{t:'status_like',id:s.id,from:uid,on:!!req.on});return;
      }
      case 'status_stats': {
        const s=getNativeStatus(cleanId(req.id,120));if(!s||(s.userId||s.author)!==uid)return error(ws,req,'Status tidak ditemukan.');const likes=s.likes||[];const views=s.views||[];const arr=views.map(v=>{const u=findUser(v.userId);return{id:v.userId,name:u?.displayName||u?.username||'Pengguna',liked:likes.some(l=>l.userId===v.userId)?1:0,ts:ms(v.createdAt)};});return reply(ws,req,{t:'status_stats',views:arr,lc:likes.length});
      }
      case 'live_loc_start': {
        const isGroup = !!req.g;
        let conversation = isGroup ? findConvById(cleanId(req.to, 100)) : findDirect(uid, cleanId(req.to, 100));
        if (!conversation || !canAccessConv(uid, conversation) || (isGroup && conversation.type !== 'group')) return error(ws, req, 'Percakapan lokasi tidak ditemukan.', 'notallowed');
        const latitude = Number(req.latitude), longitude = Number(req.longitude), accuracy = Number(req.accuracy || 0);
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100000) return error(ws, req, 'Koordinat lokasi tidak valid.');
        const durationMinutes = Math.max(5, Math.min(480, Number(req.durationMinutes || 60)));
        const startedAt = now(), expiresAt = iso(Date.now() + durationMinutes * 60000);
        const row = { id: id('live_'), conversationId: conversation.id, ownerId: uid, latitude, longitude, accuracy: Math.round(accuracy), startedAt, updatedAt: startedAt, expiresAt, active: true, native: true };
        const mapUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
        const message = { id: id('msg_'), conversationId: conversation.id, senderId: uid, senderName: findUser(uid)?.displayName || '', text: `📍 Lokasi langsung aktif\n${mapUrl}\nBerakhir: ${expiresAt}`, nativeBody: `📍 Lokasi langsung aktif\n${mapUrl}\nBerakhir: ${expiresAt}`, messageType: 'location', type: 'location', nativeK: 5, payload: { latitude, longitude, accuracy: row.accuracy, liveLocationId: row.id, startedAt, expiresAt, active: true }, presentation: createRichPresentation({ type: 'live_location', text: `📍 Lokasi langsung aktif\n${mapUrl}\nBerakhir: ${expiresAt}`, payload: { latitude, longitude, accuracy: row.accuracy, liveLocationId: row.id, startedAt, expiresAt, active: true } }), mediaId: null, createdAt: startedAt, updatedAt: startedAt, nativeTs: Date.now(), nativeUpdatedAt: Date.now(), reactions: [], hiddenFor: [], viewOnceOpenedBy: [] };
        row.messageId = message.id; db.liveLocations.push(row); db.messages.push(message); await saveDb(); broadcastConversation(conversation, message, ws);
        return reply(ws, req, { t: 'live_loc_started', id: row.id, expiresAt, messageId: message.id });
      }
      case 'live_loc_update': {
        const row = db.liveLocations.find(x => x.id === cleanId(req.id, 100) && x.ownerId === uid && x.active);
        if (!row || Date.parse(row.expiresAt) <= Date.now()) return error(ws, req, 'Berbagi lokasi sudah berakhir.');
        if (Date.now() - ms(row.updatedAt) < 8000) return error(ws, req, 'Tunggu beberapa detik sebelum pembaruan lokasi berikutnya.', 'rate');
        const latitude = Number(req.latitude), longitude = Number(req.longitude), accuracy = Number(req.accuracy || 0);
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100000) return error(ws, req, 'Koordinat lokasi tidak valid.');
        Object.assign(row, { latitude, longitude, accuracy: Math.round(accuracy), updatedAt: now() });
        const message = db.messages.find(x => x.id === row.messageId);
        if (message) { const url = `https://maps.google.com/?q=${latitude},${longitude}`; message.text = `📍 Lokasi langsung aktif\n${url}\nBerakhir: ${row.expiresAt}`; message.nativeBody = message.text; message.payload = { latitude, longitude, accuracy: row.accuracy, liveLocationId: row.id, startedAt: row.startedAt, expiresAt: row.expiresAt, active: true }; message.updatedAt = row.updatedAt; message.nativeUpdatedAt = Date.now(); const locationConversation = findConvById(row.conversationId); if (locationConversation) broadcastConversation(locationConversation, message, ws); }
        await saveDb(); for (const memberId of findConvById(row.conversationId)?.members || []) sendUser(memberId, { t: 'live_loc_update', location: { id: row.id, ownerId: uid, latitude, longitude, accuracy: row.accuracy, expiresAt: row.expiresAt, active: true } });
        return;
      }
      case 'live_loc_stop': {
        const row = db.liveLocations.find(x => x.id === cleanId(req.id, 100) && x.ownerId === uid && x.active);
        if (!row) return error(ws, req, 'Sesi lokasi aktif tidak ditemukan.');
        row.active = false; row.stoppedAt = now();
        const message = db.messages.find(x => x.id === row.messageId);
        if (message) { message.nativeBody = `📍 Berbagi lokasi berakhir\nhttps://maps.google.com/?q=${row.latitude},${row.longitude}`; message.text = message.nativeBody; message.payload = { latitude: row.latitude, longitude: row.longitude, accuracy: row.accuracy, liveLocationId: row.id, active: false }; message.updatedAt = row.stoppedAt; message.nativeUpdatedAt = Date.now(); const locationConversation = findConvById(row.conversationId); if (locationConversation) broadcastConversation(locationConversation, message, ws); }
        await saveDb(); for (const memberId of findConvById(row.conversationId)?.members || []) sendUser(memberId, { t: 'live_loc_stop', id: row.id, ownerId: uid });
        return reply(ws, req, { t: 'live_loc_stopped', id: row.id });
      }
      case 'call_invite': case 'call_ringing': case 'call_accept': case 'call_reject': case 'call_end': case 'call_sdp': case 'call_ice': {
        if(!featureAllowed('calls'))return error(ws,req,'Panggilan dinonaktifkan administrator.','restricted');
        const target=cleanId(req.to,80), cid=cleanId(req.cid,120);if(!findUser(target)||target===uid||!validId(cid))return error(ws,req,'Tujuan panggilan tidak valid.');
        let call=db.calls.find(x=>x.id===cid&&x.native);
        if(t==='call_invite'){
          if(call && call.initiatorId!==uid)return error(ws,req,'ID panggilan telah dipakai.');
          const c=findDirect(uid,target)||ensureDirect(uid,target);
          if(!call){call={id:cid,conversationId:c.id,initiatorId:uid,members:[target],type:req.video?'video':'audio',state:'ringing',createdAt:now(),expiresAt:iso(Date.now()+45000),native:true};db.calls.push(call);await saveDb();}
        } else {
          if(!call || (call.initiatorId!==uid && !(call.members||[]).includes(uid)) || (target!==call.initiatorId && !(call.members||[]).includes(target))) return error(ws,req,'Panggilan tidak ditemukan atau tidak punya izin.','notallowed');
        }
        const payload={...req,from:uid};delete payload.rid;sendUser(target,payload);
        // Bridge native Android JSON call signaling into the Web Client's Socket.IO
        // call contract, so Android and browser endpoints can negotiate one-to-one WebRTC.
        if (t === 'call_invite') {
          const caller = findUser(uid);
          io.to(`user:${target}`).emit('call:invite', { id: cid, conversationId: call.conversationId, initiatorId: uid, members: [target], type: call.type, state: call.state, expiresAt: call.expiresAt, caller: caller ? safeUser(caller) : null });
        } else if (t === 'call_sdp') {
          const type = req.type === 'answer' ? 'answer' : 'offer';
          io.to(`user:${target}`).emit('call:signal', { callId: cid, from: uid, payload: { type, description: { type, sdp: String(req.sdp || '').slice(0, 90000) } } });
        } else if (t === 'call_ice') {
          const candidate = req.cand && typeof req.cand === 'object' ? req.cand : null;
          if (candidate) io.to(`user:${target}`).emit('call:signal', { callId: cid, from: uid, payload: { type: 'ice', candidate } });
        }
        if(t==='call_invite'&&!isOnline(target)){const caller=findUser(uid);pushUser(target,{t:'call',peer:uid,video:req.video?'1':'0',name:caller?.displayName||caller?.username||'Panggilan masuk'}).catch(()=>{});}
        if(t==='call_accept'){call.state='accepted';call.acceptedAt=now();await saveDb();io.to(`user:${call.initiatorId}`).emit('call:state', call);}
        if(t==='call_reject'||t==='call_end'){if(call){call.state=t==='call_reject'?'rejected':'ended';call.endedAt=now();await saveDb();io.to(`user:${call.initiatorId}`).emit(t==='call_reject'?'call:state':'call:ended', t==='call_reject'?call:{callId:call.id,by:uid,endedAt:call.endedAt});}}
        return;
      }
      case 'rich_get': {
        const ids=Array.isArray(req.ids)?req.ids.map(x=>cleanId(x,120)).slice(0,100):[];
        for(const mid of ids){
          const m=db.messages.find(x=>x.id===mid), c=m&&findConvById(m.conversationId);
          if(!m||!canAccessConv(uid,c))continue;
          const state=nativeStateForMember(db,m,uid);
          send(ws,{t:'rich',id:mid,st:state});
        }return;
      }
      case 'rich_act': {
        const mid=cleanId(req.id,120),m=db.messages.find(x=>x.id===mid),c=m&&findConvById(m.conversationId);if(!m||!canAccessConv(uid,c))return error(ws,req,'Pesan interaktif tidak ditemukan.');
        let row=db.nativeRichStates.find(x=>x.id===mid);if(!row){row={id:mid,state:{}};db.nativeRichStates.push(row);}const state=row.state;const act=cleanText(req.act,32);
        if (state.closed && ['vote','toggle','add','del'].includes(act)) return error(ws,req,'Interaksi ini sudah ditutup.','closed');
        if(act==='vote'){
          let j={};try{j=m.payload||JSON.parse(m.nativeBody||m.text||'{}');}catch{}
          const options=Array.isArray(j.options)?j.options:Array.isArray(j.opts)?j.opts:Array.isArray(j.items)?j.items:[];
          const selected=(Array.isArray(req.opts)?req.opts:[Number(req.i||0)]).map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<options.length).slice(0,j.allowMultiple||j.multi?10:1);
          if(!selected.length||options.length<2)return error(ws,req,'Pilihan polling tidak valid.','badoption');
          if(['poll','poll_creation'].includes(resolveRichType(m))){
            db.pollVotes ||= [];
            let vote=db.pollVotes.find(v=>v.messageId===mid&&v.userId===uid);
            if(!vote){vote={id:id('pv_'),messageId:mid,conversationId:m.conversationId,userId:uid,createdAt:now()};db.pollVotes.push(vote);}
            vote.optionIndexes=selected;vote.updatedAt=now();
          } else { state.votes=state.votes||{};state.votes[uid]=selected; }
        }
        else if(act==='rsvp'){
          const status=cleanText(req.status,16);
          if(!['event','scheduled_call_creation'].includes(resolveRichType(m)))return error(ws,req,'Pesan bukan event.');
          if(m.payload?.cancelled||(m.payload?.endsAt&&Date.parse(m.payload.endsAt)<Date.now()))return error(ws,req,'Event sudah berakhir atau dibatalkan.');
          if(!['going','maybe','declined'].includes(status))return error(ws,req,'Status RSVP tidak valid.');
          db.eventRsvps ||= [];let r=db.eventRsvps.find(v=>v.messageId===mid&&v.userId===uid);
          if(!r){r={id:id('er_'),messageId:mid,conversationId:m.conversationId,userId:uid,createdAt:now()};db.eventRsvps.push(r);}
          r.status=status;r.updatedAt=now();
        }
        else if(act==='form_submit'){
          if(resolveRichType(m)!=='form')return error(ws,req,'Pesan bukan formulir.');
          db.formResponses ||= [];
          if(db.formResponses.some(v=>v.messageId===mid&&v.userId===uid))return error(ws,req,'Formulir sudah dikirim.');
          const answers=req.answers&&typeof req.answers==='object'&&!Array.isArray(req.answers)?req.answers:null;
          if(!answers)return error(ws,req,'Jawaban formulir tidak valid.');
          const fields=Array.isArray(m.payload?.fields)?m.payload.fields.slice(0,20):[];
          const clean={};for(const f of fields){const key=cleanText(f.id||f.name,64);if(!key)continue;const raw=answers[key];if(f.type==='boolean'){const value=raw===true||raw==='true';if(f.required&&!value)return error(ws,req,'Persetujuan wajib diberikan.');if(raw!==undefined)clean[key]=value;continue;}if(f.required&&(raw===undefined||(Array.isArray(raw)?raw.length===0:String(raw).trim()==='')))return error(ws,req,'Kolom wajib belum diisi.');if(raw===undefined||raw===null||raw==='')continue;if(f.type==='multiple'){if(!Array.isArray(raw)||raw.length>10||raw.some(x=>!(Array.isArray(f.options)&&f.options.some(o=>String(o)===String(x)))))return error(ws,req,'Pilihan formulir tidak tersedia.');clean[key]=[...new Set(raw.map(x=>cleanText(x,200)))];continue;}const value=cleanText(raw,2000);if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return error(ws,req,'Format email tidak valid.');if(f.type==='number'&&!Number.isFinite(Number(value)))return error(ws,req,'Nilai angka tidak valid.');if(f.type==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(value))return error(ws,req,'Format tanggal tidak valid.');if(f.type==='select'&&!(Array.isArray(f.options)&&f.options.some(x=>String(x)===value)))return error(ws,req,'Pilihan formulir tidak tersedia.');clean[key]=value;}
          db.formResponses.push({id:id('fr_'),messageId:mid,conversationId:m.conversationId,userId:uid,answers:clean,submittedAt:now()});
        }
        else if (['quiz_submit','task_toggle','task_add','task_delete','task_assign','task_close','cart_add','cart_remove','order_create','order_status','select_card','button','open_url','copy_text','status','toggle','add','del','close','poll_close','survey_submit','feedback_submit','reminder_ack','reminder_snooze'].includes(act)) {
          const applied=applyRichAction({db,message:m,userId:uid,request:req,now});
          if(!applied.ok)return error(ws,req,applied.error,applied.status===403?'notallowed':(applied.status===409?'conflict':'badaction'));
          Object.assign(state, applied.state);
          if(applied.result?.replyText){
            const reply={id:id('msg_'),conversationId:m.conversationId,senderId:uid,senderName:findUser(uid)?.displayName||'Pengguna',type:'text',messageType:'text',text:applied.result.replyText,mediaId:null,payload:null,presentation:createRichPresentation({type:'text',text:applied.result.replyText}),replyTo:m.id,forwarded:false,viewOnce:false,viewOnceText:false,viewOnceOpenedBy:[],hiddenFor:[],reactions:[],editedAt:null,deletedForEveryone:false,expiresAt:null,createdAt:now()};
            db.messages.push(reply);emitSocketMessageToConversation(c,reply,{mine:false});broadcastMessage(reply);
          }
        }
        else if(act==='button'||act==='open_url'){state.lastAction={by:uid,act,data:cleanText(req.data,500),at:now()};}
        state.updatedAt=Date.now();await saveDb();
        if(['poll','poll_creation'].includes(resolveRichType(m))){
          const options=Array.isArray(m.payload?.options)?m.payload.options:(Array.isArray(m.payload?.opts)?m.payload.opts:[]);
          const votes=(db.pollVotes||[]).filter(v=>v.messageId===mid),counts=options.map((o,i)=>({index:i,text:typeof o==='string'?o:(o?.text||''),votes:votes.filter(v=>(v.optionIndexes||[]).includes(i)).length}));
          state.votes={};for(const vote of votes)state.votes[vote.userId]=vote.optionIndexes||[];
          io.to(c.id).emit('message:interaction',{id:mid,conversationId:c.id,interactionType:'poll',summary:{options:counts,totalVoters:votes.length,totalVotes:counts.reduce((n,x)=>n+x.votes,0),closed:!!state.closed}});
        } else if(['event','scheduled_call_creation'].includes(resolveRichType(m))) {
          const rows=(db.eventRsvps||[]).filter(v=>v.messageId===mid),counts={going:rows.filter(v=>v.status==='going').length,maybe:rows.filter(v=>v.status==='maybe').length,declined:rows.filter(v=>v.status==='declined').length};
          state.rsvp={};for(const r of rows)state.rsvp[r.userId]=r.status;state.counts=counts;
          io.to(c.id).emit('message:interaction',{id:mid,conversationId:c.id,interactionType:resolveRichType(m),counts});
        } else if(resolveRichType(m)==='form') {
          const responseCount=(db.formResponses||[]).filter(v=>v.messageId===mid).length;
          io.to(c.id).emit('message:interaction',{id:mid,conversationId:c.id,interactionType:'form',responseCount});
        } else {
          // Native Android actions must invalidate Web render state too. Only public
          // aggregates are sent here; per-member answers/cart state travels via rich frames.
          const richType=resolveRichType(m);
          const richState=nativeStateForMember(db,m,uid);
          const summary={};
          if(richType==='quiz') summary.participants=Object.keys((db.nativeRichStates.find(x=>x.id===mid)?.state?.quizSubmissions)||{}).length;
          else if(['task','task_update','checklist','tasks'].includes(richType)) summary.items=richState.items||[];
          else if(['rich_card','carousel','interactive','rich_response'].includes(richType)) summary.actionCounts=richState.actionCounts||{};
          else if(['survey','bot_feedback','reminder'].includes(richType)) {
            const st=db.nativeRichStates.find(x=>x.id===mid)?.state||{};
            if(richType==='survey') summary.participants=Object.keys(st.surveySubmissions||{}).length;
            if(richType==='bot_feedback') { const scores=Object.values(st.feedbackSubmissions||{}).map(x=>Number(x.score)).filter(x=>x>=1&&x<=5); summary.total=scores.length; summary.average=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:0; }
            if(richType==='reminder') summary.updated=true;
          }
          io.to(c.id).emit('message:interaction',{id:mid,conversationId:c.id,interactionType:richType,summary});
        }
        for(const member of c.members){
          const memberState = nativeStateForMember(db, m, member);
          sendUser(member,{t:'rich',id:mid,st:memberState});
        }return;
      }
      case 'bot_list': {
        return reply(ws,req,{t:'bot_list',list:db.bots.filter(b=>b.ownerId===uid).map(publicBot)});
      }
      case 'bot_pair_code': {
        const botId = cleanId(req.id, 80);
        const bot = db.bots.find(x => x.id === botId && x.ownerId === uid && x.enabled !== false);
        if (!bot) return error(ws, req, 'Bot tidak ditemukan atau tidak aktif.');
        const issued = createBotPairCode(db, bot);
        await saveDb();
        return reply(ws, req, { t: 'bot_pair_code_ok', id: botId, code: issued.code, expiresAt: issued.expiresAt });
      }
      case 'bot_create': {
        if(!featureAllowed('bots'))return error(ws,req,'Pembuatan bot dinonaktifkan.','restricted');
        const name=cleanText(req.name,40), bid=cleanText(req.username,32).toLowerCase();if(!name||!/_bot$/.test(bid)||! /^[a-z0-9_]{4,32}$/.test(bid))return error(ws,req,'ID bot harus berakhiran _bot dan hanya berisi huruf kecil, angka, dan garis bawah.');if(db.bots.some(b=>b.id===bid))return error(ws,req,'ID bot sudah dipakai.');
        const token=crypto.randomBytes(32).toString('hex');const b={id:bid,ownerId:uid,name,about:cleanText(req.about,140),description:cleanText(req.about,140),pub:false,cmds:[],tokenHash:crypto.createHash('sha256').update(token).digest('hex'),tokenPreview:token.slice(0,8),createdAt:now(),users:0,enabled:true};db.bots.push(b);
        let bu=findUser(bid);if(!bu){bu={id:bid,username:bid,displayName:name,bio:b.about,passwordHash:null,photoUrl:null,profileColor:null,nativeColor:defaultColor,photoData:'',createdAt:now(),lastSeenAt:now(),banned:false,settings:{},nativeProvisioned:true,nativeBot:true,nativeToken:crypto.randomBytes(32).toString('hex')};db.users.push(bu);}else{bu.nativeBot=true;bu.displayName=name;bu.bio=b.about;}
        await saveDb();return reply(ws,req,{t:'bot_create_ok',bot:{...publicBot(b),token}});
      }
      case 'bot_edit': {
        const b=db.bots.find(x=>x.id===cleanId(req.id,80)&&x.ownerId===uid);if(!b)return error(ws,req,'Bot tidak ditemukan.');if(req.name!==undefined)b.name=cleanText(req.name,40);if(req.about!==undefined){b.about=cleanText(req.about,140);b.description=b.about;}if(req.pub!==undefined)b.pub=!!req.pub;if(req.cmds!==undefined)b.cmds=Array.isArray(req.cmds)?req.cmds.slice(0,60).map(x=>({c:cleanText(x.c,30),d:cleanText(x.d,120)})):[];await saveDb();return reply(ws,req,{t:'bot_edit_ok',bot:publicBot(b)});
      }
      case 'bot_rotate': {
        const b=db.bots.find(x=>x.id===cleanId(req.id,80)&&x.ownerId===uid);if(!b)return error(ws,req,'Bot tidak ditemukan.');const token=crypto.randomBytes(32).toString('hex');b.tokenHash=crypto.createHash('sha256').update(token).digest('hex');b.tokenPreview=token.slice(0,8);await saveDb();return reply(ws,req,{t:'bot_rotate_ok',token});
      }
      case 'bot_delete': {
        const b=db.bots.find(x=>x.id===cleanId(req.id,80)&&x.ownerId===uid);if(!b)return error(ws,req,'Bot tidak ditemukan.');db.bots=db.bots.filter(x=>x.id!==b.id);const bu=findUser(b.id);if(bu){bu.banned=true;bu.nativeToken='';bu.displayName='Bot dihapus';}await saveDb();return reply(ws,req,{t:'bot_delete_ok'});
      }
      case 'bot_dir': {
        const q=cleanText(req.q,80).toLowerCase();const list=db.bots.filter(b=>b.pub&&b.enabled!==false&&(!q||b.name.toLowerCase().includes(q)||b.id.toLowerCase().includes(q))).slice(0,100).map(publicBot);return reply(ws,req,{t:'bot_dir',list});
      }
      case 'shop_get': {
        const target=cleanId(req.uid,80)||uid;const shop=db.nativeShops.find(s=>s.userId===target)||null;const products=db.shopProducts.filter(p=>p.ownerId===target&&(p.active!==false)).map(p=>({id:p.id,name:p.name,price:Number(p.price||0),stock:p.stock??null,descr:p.descr||p.description||'',media:p.media||p.mediaId||null,active:p.active!==false}));return reply(ws,req,{t:'shop_get',shop:shop?{name:shop.name,about:shop.about,hours:shop.hours,open:!!shop.open,userId:target}:null,products});
      }
      case 'shop_save': {
        const name=cleanText(req.name,50);if(!name)return error(ws,req,'Nama toko wajib diisi.');let s=db.nativeShops.find(x=>x.userId===uid);if(!s){s={userId:uid,createdAt:now()};db.nativeShops.push(s);}s.name=name;s.about=cleanText(req.about,300);s.hours=cleanText(req.hours,80);s.open=!!req.open;s.updatedAt=now();await saveDb();return reply(ws,req,{t:'shop_save_ok',shop:s});
      }
      case 'prod_save': {
        const name=cleanText(req.name,80),price=Number(req.price);if(!name||!Number.isFinite(price)||price<0)return error(ws,req,'Nama produk dan harga tidak valid.');let p=db.shopProducts.find(x=>x.id===cleanId(req.id,100)&&x.ownerId===uid);if(!p){p={id:id('prd_'),ownerId:uid,createdAt:now()};db.shopProducts.push(p);}p.name=name;p.price=Math.round(price);p.stock=req.stock===undefined||req.stock===null?null:Math.max(0,Math.min(1000000,Number(req.stock)||0));p.descr=cleanText(req.descr,400);p.description=p.descr;p.media=cleanId(req.media,120)||p.media||null;p.mediaId=p.media;p.active=req.active!==false;p.updatedAt=now();await saveDb();return reply(ws,req,{t:'prod_save_ok',product:{id:p.id,name:p.name,price:p.price,stock:p.stock,descr:p.descr,media:p.media,active:p.active}});
      }
      case 'prod_del': {
        const p=db.shopProducts.find(x=>x.id===cleanId(req.id,100)&&x.ownerId===uid);if(!p)return error(ws,req,'Produk tidak ditemukan.');db.shopProducts=db.shopProducts.filter(x=>x.id!==p.id);await saveDb();return reply(ws,req,{t:'prod_del_ok'});
      }
      case 'qr_list': return reply(ws,req,{t:'qr_list',list:db.nativeQuickReplies.filter(x=>x.userId===uid).map(({userId,...r})=>r)});
      case 'qr_save': {
        const shortcut=cleanText(req.shortcut,24).replace(/^\//,'').toLowerCase(),body=cleanText(req.body,1000);if(!/^[a-z0-9_.-]{1,24}$/.test(shortcut)||!body)return error(ws,req,'Jalan pintas dan isi balasan wajib diisi.');let r=db.nativeQuickReplies.find(x=>x.id===cleanId(req.id,120)&&x.userId===uid);if(!r){r={id:id('qr_'),userId:uid,createdAt:now()};db.nativeQuickReplies.push(r);}r.shortcut=shortcut;r.body=body;r.updatedAt=now();await saveDb();return reply(ws,req,{t:'qr_save_ok',reply:{id:r.id,shortcut:r.shortcut,body:r.body}});
      }
      case 'qr_del': {
        const r=db.nativeQuickReplies.find(x=>x.id===cleanId(req.id,120)&&x.userId===uid);if(!r)return error(ws,req,'Balasan tidak ditemukan.');db.nativeQuickReplies=db.nativeQuickReplies.filter(x=>x.id!==r.id);await saveDb();return reply(ws,req,{t:'qr_del_ok'});
      }
      case 'timer_set': {
        const chat=cleanId(req.chat,100);const sec=Math.max(0,Math.min(7776000,Number(req.sec||0)));let c=findConvById(chat);if(!c)c=findDirect(uid,chat);if(!c||!canAccessConv(uid,c))return error(ws,req,'Percakapan tidak ditemukan.');c.expireSeconds=sec;c.updatedAt=now();await saveDb();const map={};for(const member of c.members){const key=nativeChatKey(c,member);sendUser(member,{t:'timer',chat:key,sec});map[key]=sec;}return reply(ws,req,{t:'timer_set_ok',chat,sec});
      }
      case 'sched_add': {
        const at=Number(req.at);if(!Number.isFinite(at)||at<Date.now()+30000||at>Date.now()+365*86400000)return error(ws,req,'Waktu jadwal harus 30 detik sampai satu tahun dari sekarang.');let recurrence=null;try{recurrence=extendedFeaturePolicy.normalizeRecurrence(req.recurrence,at);}catch(e){return error(ws,req,e.message);}const row={id:id('sch_'),userId:uid,to:cleanId(req.to,100),g:!!req.g,ch:cleanId(req.ch,100),k:Math.max(0,Math.min(7,Number(req.k||0))),body:cleanText(req.body,MAX_TEXT),at,recurrence,createdAt:now(),status:'pending'};db.nativeSchedules.push(row);await saveDb();return reply(ws,req,{t:'sched_add_ok',schedule:row});
      }
      case 'sched_list': return reply(ws,req,{t:'sched_list',list:db.nativeSchedules.filter(x=>x.userId===uid&&x.status==='pending').sort((a,b)=>a.at-b.at)});
      case 'sched_del': {
        const row=db.nativeSchedules.find(x=>x.id===cleanId(req.id,100)&&x.userId===uid&&x.status==='pending');if(!row)return error(ws,req,'Jadwal tidak ditemukan.');row.status='cancelled';await saveDb();return reply(ws,req,{t:'sched_del_ok'});
      }
      case 'remind_add': {
        const at=Number(req.at);if(!Number.isFinite(at)||at<Date.now()+1000||at>Date.now()+365*86400000)return error(ws,req,'Waktu pengingat tidak valid.');const row={id:id('rem_'),userId:uid,text:cleanText(req.text,280),at,dueAt:iso(at),status:'pending',createdAt:now()};db.reminders.push(row);await saveDb();return reply(ws,req,{t:'remind_add_ok',reminder:row});
      }
      case 'remind_list': return reply(ws,req,{t:'remind_list',list:db.reminders.filter(x=>x.userId===uid&&x.status!=='done'&&x.status!=='cancelled').map(r=>({id:r.id,text:r.text,at:Number(r.at||ms(r.dueAt))}))});
      case 'remind_del': {
        const r=db.reminders.find(x=>x.id===cleanId(req.id,100)&&x.userId===uid);if(!r)return error(ws,req,'Pengingat tidak ditemukan.');r.status='cancelled';await saveDb();return reply(ws,req,{t:'remind_del_ok'});
      }
      case 'ai_task': await aiTask(ws,req); return;
      default: {
        const channelHandled=await handleChannel(ws,req);if(channelHandled!==false)return;
        return error(ws, req, `Tipe permintaan belum didukung oleh server mandiri: ${t}`, 'unsupported');
      }
    }
  }

  // Native media bridge required by the Android client. The app sends
  // PUT/GET /media/:id with Authorization: Bearer <uid>:<nativeToken>:<deviceId>.
  // REST's /api/media/* JWT contract is intentionally separate.
  function nativeHttpUser(req) {
    const raw = String(req.headers.authorization || '');
    if (!raw.startsWith('Bearer ')) return null;
    const parts = raw.slice(7).split(':');
    if (parts.length !== 3) return null;
    const [uid, token, did] = parts;
    if (!validId(uid) || !token || !did) return null;
    const user = findUser(uid);
    if (!user || user.banned || !user.nativeToken || !safeEqual(user.nativeToken, token)) return null;
    const device = db.devices.find(d => d.userId === uid && d.native && d.deviceId === did && d.active !== false);
    return device ? user : null;
  }
  function requireNativeHttp(req, res, next) {
    const user = nativeHttpUser(req);
    if (!user) return res.status(401).json({ error: 'Sesi perangkat R,K,A CHAT tidak valid atau sudah dicabut.' });
    req.nativeUser = user;
    next();
  }

  // Native resumable uploads use the same persisted upload-session table as
  // Web, but authenticate with the existing device token so older REST-JWT
  // refresh flows are not required to transfer media.
  const NATIVE_UPLOAD_CHUNK_BYTES = nativeUploadPolicy.CHUNK_BYTES;
  app.post('/media/uploads/init', requireNativeHttp, async (req, res, next) => {
    try {
      const normalized = nativeUploadPolicy.normalizeNativeUploadInit(req.body || {}, MAX_UPLOAD_BYTES);
      const existingMedia = db.media.find(row => row.id === normalized.mediaId);
      if (existingMedia) {
        if (existingMedia.ownerId !== req.nativeUser.id) return res.status(409).json({ error: 'ID media sudah digunakan.' });
        return res.json({ completed: true, mediaId: existingMedia.id, size: existingMedia.size });
      }
      if (db.mediaUploads.some(item => item.mediaId === normalized.mediaId && item.ownerId !== req.nativeUser.id && item.state === 'uploading')) return res.status(409).json({ error: 'ID media sedang digunakan sesi upload lain.' });
      let row = db.mediaUploads.find(item => item.native && item.mediaId === normalized.mediaId && item.ownerId === req.nativeUser.id && item.state === 'uploading');
      if (row && Date.parse(row.expiresAt) <= Date.now()) { const expiredId = row.id; row.state = 'expired'; row.expiredAt = now(); row = null; await fs.promises.rm(path.join(nativeUploadDir, expiredId), { recursive: true, force: true }); }
      if (row && (row.totalBytes !== normalized.totalBytes || row.fileName !== normalized.fileName)) return res.status(409).json({ error: 'Metadata upload tidak cocok dengan sesi sebelumnya.' });
      if (!row) {
        row = { id: id('nupl_'), ownerId: req.nativeUser.id, native: true, mediaId: normalized.mediaId, ...normalized,
          received: [], createdAt: now(), updatedAt: now(), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), state: 'uploading' };
        db.mediaUploads.push(row);
        await saveDb();
      }
      res.status(row.received.length ? 200 : 201).json({ uploadId: row.id, mediaId: row.mediaId, chunkBytes: row.chunkBytes, totalChunks: row.totalChunks, nextIndex: row.received.length, expiresAt: row.expiresAt });
    } catch (error) { if (error instanceof TypeError) return res.status(400).json({ error: error.message }); next(error); }
  });
  app.put('/media/uploads/:id/chunks/:index', requireNativeHttp, express.raw({ type: 'application/octet-stream', limit: NATIVE_UPLOAD_CHUNK_BYTES }), async (req, res, next) => {
    try {
      const row = db.mediaUploads.find(item => item.id === cleanId(req.params.id, 120) && item.native && item.ownerId === req.nativeUser.id && item.state === 'uploading');
      if (!row || Date.parse(row.expiresAt) <= Date.now()) return res.status(404).json({ error: 'Sesi upload tidak ditemukan atau kedaluwarsa.' });
      const index = Number(req.params.index), expected = nativeUploadPolicy.expectedChunkSize(row, index);
      if (expected < 1 || !Number.isInteger(index)) return res.status(400).json({ error: 'Indeks chunk tidak valid.' });
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (body.length !== expected) return res.status(400).json({ error: `Ukuran chunk harus tepat ${expected} byte.` });
      const nextIndex = row.received.length;
      const sessionDir = path.join(nativeUploadDir, row.id);
      await fs.promises.mkdir(sessionDir, { recursive: true, mode: 0o700 });
      const partPath = path.join(sessionDir, `${String(index).padStart(6, '0')}.part`);
      if (index < nextIndex) {
        const prior = await fs.promises.readFile(partPath).catch(() => null);
        if (!prior || !prior.equals(body)) return res.status(409).json({ error: 'Retry chunk berbeda dari chunk yang sudah tersimpan.' });
        return res.json({ ok: true, replayed: true, receivedChunks: row.received.length, totalChunks: row.totalChunks, nextIndex: row.received.length });
      }
      if (index > nextIndex) return res.status(409).json({ error: `Chunk tidak berurutan. Chunk berikutnya: ${nextIndex}.` });
      try { await fs.promises.writeFile(partPath, body, { flag: 'wx', mode: 0o600 }); }
      catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const prior = await fs.promises.readFile(partPath);
        if (!prior.equals(body)) return res.status(409).json({ error: 'Chunk tersimpan sebagian dan berbeda dari retry.' });
      }
      row.received.push({ index, size: body.length }); row.updatedAt = now();
      await saveDb();
      res.json({ ok: true, receivedChunks: row.received.length, totalChunks: row.totalChunks, nextIndex: row.received.length });
    } catch (error) { next(error); }
  });
  app.post('/media/uploads/:id/complete', requireNativeHttp, async (req, res, next) => {
    try {
      const row = db.mediaUploads.find(item => item.id === cleanId(req.params.id, 120) && item.native && item.ownerId === req.nativeUser.id);
      if (!row) return res.status(404).json({ error: 'Sesi upload tidak ditemukan.' });
      const existing = db.media.find(item => item.id === row.mediaId && item.ownerId === req.nativeUser.id);
      if (row.state === 'completed' && existing) return res.json({ id: existing.id, size: existing.size, mime: existing.mime, existing: true });
      if (row.state !== 'uploading' || Date.parse(row.expiresAt) <= Date.now()) return res.status(404).json({ error: 'Sesi upload tidak aktif atau kedaluwarsa.' });
      if (row.received.length !== row.totalChunks || row.received.some((chunk, index) => chunk.index !== index)) return res.status(409).json({ error: 'Upload belum lengkap.' });
      const sessionDir = path.join(nativeUploadDir, row.id), chunks = [];
      for (let index = 0; index < row.totalChunks; index++) chunks.push(await fs.promises.readFile(path.join(sessionDir, `${String(index).padStart(6, '0')}.part`)));
      const data = Buffer.concat(chunks);
      if (data.length !== row.totalBytes) return res.status(409).json({ error: 'Ukuran file hasil gabungan tidak sesuai.' });
      const detected = sniffNativeMedia(data), diskName = `${crypto.randomUUID()}${detected.ext}`;
      await fs.promises.writeFile(path.join(MEDIA_DIR, diskName), data, { flag: 'wx', mode: 0o600 });
      const media = { id: row.mediaId, ownerId: req.nativeUser.id, originalName: row.fileName, mime: detected.mime, size: data.length, diskName, createdAt: now(), native: true, uploadSessionId: row.id };
      db.media.push(media); row.state = 'completed'; row.completedAt = now();
      try { await saveDb(); } catch (error) { db.media = db.media.filter(item => item.id !== media.id); await fs.promises.unlink(path.join(MEDIA_DIR, diskName)).catch(() => {}); row.state = 'uploading'; throw error; }
      await fs.promises.rm(sessionDir, { recursive: true, force: true });
      res.status(201).json({ id: media.id, size: media.size, mime: media.mime });
    } catch (error) { next(error); }
  });
  app.delete('/media/uploads/:id', requireNativeHttp, async (req, res, next) => {
    try {
      const row = db.mediaUploads.find(item => item.id === cleanId(req.params.id, 120) && item.native && item.ownerId === req.nativeUser.id && item.state === 'uploading');
      if (!row) return res.status(404).json({ error: 'Sesi upload tidak ditemukan.' });
      row.state = 'cancelled'; row.cancelledAt = now(); await saveDb();
      await fs.promises.rm(path.join(nativeUploadDir, row.id), { recursive: true, force: true });
      res.json({ ok: true });
    } catch (error) { next(error); }
  });
  function sniffNativeMedia(buf) {
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: '.jpg' };
    if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return { mime: 'image/png', ext: '.png' };
    if (buf.length >= 6 && ['GIF87a', 'GIF89a'].includes(buf.subarray(0, 6).toString('ascii'))) return { mime: 'image/gif', ext: '.gif' };
    if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { mime: 'image/webp', ext: '.webp' };
    if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') return { mime: 'video/mp4', ext: '.mp4' };
    if (buf.length >= 3 && buf.subarray(0, 3).toString('ascii') === 'ID3') return { mime: 'audio/mpeg', ext: '.mp3' };
    if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return { mime: 'audio/mpeg', ext: '.mp3' };
    if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'OggS') return { mime: 'audio/ogg', ext: '.ogg' };
    if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF') return { mime: 'application/pdf', ext: '.pdf' };
    if (buf.length >= 4 && buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) return { mime: 'application/zip', ext: '.zip' };
    return { mime: 'application/octet-stream', ext: '.bin' };
  }
  function nativeMediaCanRead(uid, media) {
    if (!media) return false;
    if (media.ownerId === uid) return true;
    const linkedMessage = db.messages.some(m => {
      if ((m.hiddenFor || []).includes(uid) || (m.viewOnce && (m.viewOnceOpenedBy || []).includes(uid)) || m.deletedForEveryone || !canAccessConv(uid, findConvById(m.conversationId))) return false;
      if (m.mediaId === media.id) return true;
      const type = resolveRichType(m), payload = richPayloadOf(m);
      return ['album','file_bundle'].includes(type) && Array.isArray(payload.items) && payload.items.some(item => (typeof item === 'string' ? item : (item?.mediaId || item?.media_id)) === media.id);
    });
    if (linkedMessage) return true;
    const linkedStatus = db.statuses.some(st => st.mediaId === media.id && Date.parse(st.expiresAt || '2999-01-01') > Date.now() && userHasStatusAccess(uid, st));
    if (linkedStatus) return true;
    const linkedChannel = db.channelPosts.some(post => (post.mediaId || post.nativeMedia) === media.id && chJoined(db.channels.find(ch => ch.id === (post.channelId || post.cid)), uid));
    if (linkedChannel) return true;
    // Published store product images are public by design; private uploads are not.
    return db.shopProducts.some(prod => (prod.mediaId || prod.media) === media.id && prod.active !== false);
  }
  app.put('/media/:id', requireNativeHttp, express.raw({ type: 'application/octet-stream', limit: MAX_UPLOAD_BYTES }), async (req, res, next) => {
    let diskName = null;
    try {
      const mediaId = cleanId(req.params.id, 120);
      if (!validId(mediaId)) return res.status(400).json({ error: 'ID media tidak valid.' });
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'Berkas media kosong atau Content-Type bukan application/octet-stream.' });
      if (req.body.length > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'Berkas melebihi batas ukuran.' });
      const prior = db.media.find(m => m.id === mediaId);
      if (prior) {
        if (prior.ownerId !== req.nativeUser.id) return res.status(409).json({ error: 'ID media sudah digunakan.' });
        // Idempotent retry: the first upload was committed, so do not duplicate bytes.
        return res.status(200).json({ id: prior.id, size: prior.size, existing: true });
      }
      const detected = sniffNativeMedia(req.body);
      diskName = `${crypto.randomUUID()}${detected.ext}`;
      await fs.promises.writeFile(path.join(MEDIA_DIR, diskName), req.body, { flag: 'wx', mode: 0o600 });
      db.media.push({ id: mediaId, ownerId: req.nativeUser.id, originalName: mediaId + detected.ext, mime: detected.mime, size: req.body.length, diskName, createdAt: now(), native: true });
      try { await saveDb(); }
      catch (e) { db.media = db.media.filter(m => m.id !== mediaId); await fs.promises.unlink(path.join(MEDIA_DIR, diskName)).catch(() => {}); throw e; }
      return res.status(201).json({ id: mediaId, size: req.body.length, mime: detected.mime });
    } catch (e) { return next(e); }
  });
  app.get('/media/:id', requireNativeHttp, (req, res, next) => {
    try {
      const mediaId = cleanId(req.params.id, 120);
      const media = db.media.find(m => m.id === mediaId);
      if (!media || !nativeMediaCanRead(req.nativeUser.id, media)) return res.status(404).json({ error: 'Media tidak ditemukan atau kamu tidak punya izin mengaksesnya.' });
      const filePath = path.join(MEDIA_DIR, media.diskName);
      res.setHeader('Content-Type', media.mime || 'application/octet-stream');
      res.setHeader('Content-Length', String(media.size));
      res.setHeader('Content-Disposition', `inline; filename="${path.basename(media.originalName || media.id).replace(/["\\\r\n]/g, '_')}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      fs.createReadStream(filePath).on('error', next).pipe(res);
    } catch (e) { return next(e); }
  });

  // Raw WebSocket endpoint is deliberately separate from Socket.IO's /socket.io.
  server.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try { pathname = new URL(req.url, 'http://localhost').pathname; } catch {}
    if (pathname !== '/native') return;
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
  });

  wss.on('connection', ws => {
    sockets.add(ws); ws.active = true;
    ws.on('message', raw => {
      let req;
      try { req = JSON.parse(raw.toString('utf8')); } catch { send(ws,{t:'err',code:'badjson',error:'Format JSON tidak valid.'}); return; }
      Promise.resolve(handle(ws,req)).catch(e => {
        console.error('[native protocol]', e?.stack || e);
        error(ws,req,e?.message || 'Kesalahan server.',e?.code || 'server_error');
      });
    });
    ws.on('error', err => console.warn('[native ws]', err.message));
    ws.on('close', async () => {
      sockets.delete(ws);
      const uid=ws.authUserId;
      if(uid){
        const set=online.get(uid);set?.delete(ws);if(set&&set.size===0){online.delete(uid);const u=findUser(uid);if(u){u.lastSeenAt=now();u.nativeSeen=Date.now();}notifyPresence(uid, false);}
        const dev=db.devices.find(d=>d.id===ws.deviceRecordId);if(dev){dev.lastSeenAt=now();}
        saveDb().catch(e=>console.error('native close save failed:',e.message));
      }
      for(const [code,link] of pendingLinks){if(link.ws===ws||link.exp<Date.now())pendingLinks.delete(code);}
      linkLookups.delete(ws);
    });
  });

  // Lightweight REST Bot API for external bot processes. Tokens are stored as hashes.
  function findBotByToken(req) {
    const raw=String(req.headers.authorization||'');if(!raw.startsWith('Bearer '))return null;
    const token=raw.slice(7).trim();if(token.length<20||token.length>4096)return null;
    const digest=crypto.createHash('sha256').update(token).digest('hex');
    return db.bots.find(b=>b.enabled!==false&&safeEqual(b.tokenHash||'',digest))||null;
  }
  function requireBot(req,res,next) {
    const bot=findBotByToken(req);if(!bot)return res.status(401).json({ok:false,error:'Token bot tidak valid atau sudah diputar.'});
    const u=findUser(bot.id);if(!u||u.banned)return res.status(403).json({ok:false,error:'Bot dinonaktifkan.'});
    req.rkaBot=bot;req.rkaBotUser=u;next();
  }
  const botPairRate = new Map();
  app.post('/api/bot/v1/pair', (req,res)=>{
    const ip = String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 100);
    const at = Date.now();
    let bucket = botPairRate.get(ip);
    if (!bucket || at - bucket.startAt > 60_000) { bucket = { startAt: at, count: 0 }; botPairRate.set(ip, bucket); }
    bucket.count++;
    if (bucket.count > 8) return res.status(429).json({ ok:false, error:'Terlalu banyak percobaan pairing. Coba lagi satu menit.' });
    if (botPairRate.size > 1000) {
      for (const [key, value] of botPairRate) if (at - value.startAt > 5 * 60_000) botPairRate.delete(key);
    }
    const paired = consumeBotPairCode(db, req.body?.code, { now: at, findBotUser: findUser });
    if (!paired.ok) {
      if (paired.status === 410) saveDb().catch(() => {});
      return res.status(paired.status).json({ ok:false, error:paired.error });
    }
    const botUser = findUser(paired.id);
    if (!botUser || botUser.banned) {
      db.botPairCodes = db.botPairCodes.filter(row => row.botId !== paired.id);
      return res.status(410).json({ ok:false, error:'Bot sudah tidak tersedia.' });
    }
    saveDb().then(() => res.json({ ok:true, result:{ id:paired.id, name:paired.name, ownerId:paired.ownerId, token:paired.token } })).catch(error => res.status(500).json({ ok:false, error:'Gagal menyimpan pairing bot.' }));
  });
  app.get('/api/bot/v1/me', requireBot, (req,res)=>res.json({ok:true,result:{id:req.rkaBot.id,name:req.rkaBot.name,about:req.rkaBot.about||'',ownerId:req.rkaBot.ownerId,commands:req.rkaBot.cmds||[]}}));
  app.get('/api/bot/v1/schema', requireBot, (req,res)=>res.json({ok:true,result:publicMessageSchema()}));
  app.patch('/api/bot/v1/profile', requireBot, async (req,res,next)=>{
    try {
      if (req.body?.public !== undefined) req.rkaBot.pub = !!req.body.public;
      if (req.body?.description !== undefined) req.rkaBot.description = cleanText(req.body.description, 300);
      if (req.body?.name !== undefined) req.rkaBot.name = cleanText(req.body.name, 80);
      await saveDb();
      res.json({ok:true,result:{id:req.rkaBot.id,public:!!req.rkaBot.pub,name:req.rkaBot.name,description:req.rkaBot.description||''}});
    } catch (e) { next(e); }
  });
  app.put('/api/bot/v1/inlineResults', requireBot, async (req,res,next)=>{
    try {
      const results = Array.isArray(req.body?.results) ? req.body.results.slice(0, 30) : [];
      for (const item of results) {
        if (!item || !cleanText(item.id, 80) || !cleanText(item.title, 100) || !cleanText(item.text, 2000)) return res.status(400).json({ok:false,error:'Setiap inline result perlu id, title, dan text.'});
      }
      req.rkaBot.inlineEnabled = !!req.body?.enabled;
      req.rkaBot.inlineResults = results.map(x=>({id:cleanText(x.id,80),title:cleanText(x.title,100),description:cleanText(x.description,160),text:cleanText(x.text,2000)}));
      await saveDb();
      res.json({ok:true,result:{enabled:req.rkaBot.inlineEnabled,results:req.rkaBot.inlineResults}});
    } catch (e) { next(e); }
  });
  app.get('/api/bot/v1/webhook', requireBot, (req,res)=>res.json({ok:true,result:{enabled:!!req.rkaBot.webhookUrl,url:req.rkaBot.webhookUrl||null}}));
  app.post('/api/bot/v1/setWebhook', requireBot, async (req,res,next)=>{
    try {
      const raw=cleanText(req.body?.url,2048);
      if(!raw){req.rkaBot.webhookUrl=null;req.rkaBot.webhookSecretNonce=null;await saveDb();return res.json({ok:true,result:{enabled:false}});}
      const url=await validatePublicHttpsUrl(raw);
      const nonce=crypto.randomBytes(24).toString('hex');
      req.rkaBot.webhookUrl=url.toString();req.rkaBot.webhookSecretNonce=nonce;
      await saveDb();
      return res.json({ok:true,result:{enabled:true,url:req.rkaBot.webhookUrl,secret:deriveWebhookSecret(req.rkaBot),note:'Secret hanya ditampilkan saat konfigurasi/rotasi webhook. Simpan pada secret manager.'}});
    }catch(e){return res.status(400).json({ok:false,error:e.message||'Webhook URL tidak valid.'});}
  });
  app.get('/api/bot/v1/updates', requireBot, (req,res)=>{
    const offset=Math.max(0,Number.parseInt(String(req.query.offset||'0'),10)||0);
    const limit=Math.max(1,Math.min(100,Number.parseInt(String(req.query.limit||'50'),10)||50));
    const rows=(db.nativeBotUpdates||[]).filter(x=>x.botId===req.rkaBot.id&&x.update_id>offset&&!(req.rkaBot.webhookUrl&&x.webhookDelivered)).sort((a,b)=>a.update_id-b.update_id).slice(0,limit);
    res.json({ok:true,result:rows.map(x=>({update_id:x.update_id,message:x.message})),next_offset:rows.length?rows[rows.length-1].update_id:offset});
  });
  app.post('/api/bot/v1/sendMessage', requireBot, async (req,res,next)=>{
    try {
      const chatId=cleanId(req.body?.chat_id||req.body?.chatId,100),text=cleanText(req.body?.text,MAX_TEXT);
      if(!chatId||!text)return res.status(400).json({ok:false,error:'chat_id dan text wajib diisi.'});
      const c=findDirect(req.rkaBot.id,chatId);
      if(!c||!c.members.includes(chatId)||!db.messages.some(m=>m.conversationId===c.id&&m.senderId===chatId))return res.status(403).json({ok:false,error:'Bot hanya dapat membalas pengguna yang sudah memulai obrolan.'});
      const m=await deliverMessage(req.rkaBot.id,chatId,false,{id:id('msg_'),body:text,k:0,ts:Date.now()},null);
      res.json({ok:true,result:{message_id:m.id,chat:{id:chatId},text:m.nativeBody||m.text}});
    } catch(e){next(e);}
  });
  app.post('/api/bot/v1/media', require('express').raw({type:'application/octet-stream',limit:MAX_UPLOAD_BYTES}), async (req,res,next)=>{
    try {
      const bot=findBotByToken(req);if(!bot)return res.status(401).json({ok:false,error:'Token bot tidak valid.'});
      if(!Buffer.isBuffer(req.body)||!req.body.length)return res.status(400).json({ok:false,error:'Berkas kosong.'});
      if(req.body.length>MAX_UPLOAD_BYTES)return res.status(413).json({ok:false,error:'Berkas terlalu besar.'});
      const mime=cleanText(req.headers['x-content-type']||'application/octet-stream',100).toLowerCase();
      const extMap={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif','audio/mpeg':'.mp3','audio/mp4':'.m4a','audio/ogg':'.ogg','video/mp4':'.mp4','application/pdf':'.pdf','application/octet-stream':'.bin'};
      if(!extMap[mime])return res.status(415).json({ok:false,error:'Content type tidak diizinkan.'});
      const mediaId=id('med_'),diskName=`${crypto.randomUUID()}${extMap[mime]}`;
      await fs.promises.writeFile(path.join(MEDIA_DIR,diskName),req.body,{flag:'wx',mode:0o600});
      const row={id:mediaId,ownerId:bot.id,originalName:cleanText(req.headers['x-file-name']||mediaId,120),mime,size:req.body.length,diskName,createdAt:now(),native:true};
      db.media.push(row);await saveDb();res.status(201).json({ok:true,result:{media_id:mediaId,mime,size:row.size}});
    }catch(e){next(e);}
  });
  const botActionRate = new Map();
  function allowBotAction(botId) {
    const at = Date.now();
    let bucket = botActionRate.get(String(botId));
    if (!bucket || at - bucket.startedAt >= 60_000) {
      bucket = { startedAt: at, count: 0 };
      botActionRate.set(String(botId), bucket);
    }
    bucket.count++;
    if (botActionRate.size > 2000) {
      for (const [key, value] of botActionRate) if (at - value.startedAt >= 5 * 60_000) botActionRate.delete(key);
    }
    return bucket.count <= 60;
  }
  function botStartedDirectChat(botId, chatId) {
    const conversation = findDirect(botId, chatId);
    if (!conversation || !conversation.members.includes(chatId) || hasBlockedEitherWay(botId, chatId)) return null;
    if (!db.messages.some(row => row.conversationId === conversation.id && row.senderId === chatId)) return null;
    return conversation;
  }
  app.post('/api/bot/v1/reactToMessage', requireBot, async (req,res,next)=>{
    try {
      if (!featureAllowed('messages')) return res.status(403).json({ok:false,error:'Pengiriman/interaksi pesan sedang dinonaktifkan administrator.'});
      if (!allowBotAction(req.rkaBot.id)) return res.status(429).json({ok:false,error:'Batas aksi bot tercapai. Coba lagi setelah satu menit.'});
      const checked = validateMessageAction({ type: 'reaction', messageId: req.body?.message_id || req.body?.messageId, emoji: req.body?.emoji });
      if (!checked.ok) return res.status(400).json({ok:false,error:checked.error});
      const chatId = cleanId(req.body?.chat_id || req.body?.chatId, 100);
      const conversation = chatId ? botStartedDirectChat(req.rkaBot.id, chatId) : null;
      if (!conversation) return res.status(403).json({ok:false,error:'Bot hanya dapat berinteraksi dengan pengguna yang sudah memulai obrolan.'});
      const message = db.messages.find(row => row.id === checked.messageId && row.conversationId === conversation.id);
      if (!message || message.deletedForEveryone || (message.hiddenFor || []).includes(req.rkaBot.id)) return res.status(404).json({ok:false,error:'Pesan target tidak ditemukan.'});
      if (message.viewOnce || message.viewOnceText) return res.status(400).json({ok:false,error:'Pesan sekali lihat tidak mendukung reaksi bot.'});
      message.reactions = Array.isArray(message.reactions) ? message.reactions : [];
      const current = message.reactions.findIndex(row => row.userId === req.rkaBot.id && (!row.type || row.type === 'emoji'));
      if (current >= 0 && message.reactions[current].emoji === checked.emoji) message.reactions.splice(current, 1);
      else if (current >= 0) Object.assign(message.reactions[current], { emoji: checked.emoji, updatedAt: now() });
      else message.reactions.push({ userId: req.rkaBot.id, username: req.rkaBotUser.displayName || req.rkaBotUser.username || req.rkaBot.name || 'Bot', emoji: checked.emoji, createdAt: now() });
      await saveDb();
      io.to(conversation.id).emit('message:reactions', { id: message.id, conversationId: conversation.id, reactions: message.reactions });
      for (const memberId of conversation.members || []) sendUser(memberId, { t: 'msg', m: nativeMessage(message, memberId) });
      res.json({ok:true,result:{message_id:message.id,reactions:message.reactions}});
    } catch (e) { next(e); }
  });

  app.post('/api/bot/v1/votePoll', requireBot, async (req,res,next)=>{
    try {
      if (!featureAllowed('messages')) return res.status(403).json({ok:false,error:'Interaksi polling sedang dinonaktifkan administrator.'});
      if (!allowBotAction(req.rkaBot.id)) return res.status(429).json({ok:false,error:'Batas aksi bot tercapai. Coba lagi setelah satu menit.'});
      const checked = validateMessageAction({ type: 'poll_update', messageId: req.body?.message_id || req.body?.messageId, optionIndexes: req.body?.option_indexes || req.body?.optionIndexes || (req.body?.option_index === undefined ? [] : [req.body.option_index]) });
      if (!checked.ok) return res.status(400).json({ok:false,error:checked.error});
      const chatId = cleanId(req.body?.chat_id || req.body?.chatId, 100);
      const conversation = chatId ? botStartedDirectChat(req.rkaBot.id, chatId) : null;
      if (!conversation) return res.status(403).json({ok:false,error:'Bot hanya dapat berinteraksi dengan pengguna yang sudah memulai obrolan.'});
      const message = db.messages.find(row => row.id === checked.messageId && row.conversationId === conversation.id);
      if (!message || message.deletedForEveryone || (message.hiddenFor || []).includes(req.rkaBot.id)) return res.status(404).json({ok:false,error:'Polling tidak ditemukan.'});
      if (!['poll','poll_creation'].includes(resolveRichType(message))) return res.status(400).json({ok:false,error:'Pesan target bukan polling yang dapat dipilih.'});
      const payload = message.payload && typeof message.payload === 'object' ? message.payload : {};
      const options = Array.isArray(payload.options) ? payload.options : (Array.isArray(payload.opts) ? payload.opts : []);
      if (options.length < 2 || options.length > 12 || checked.optionIndexes.some(index => index >= options.length)) return res.status(400).json({ok:false,error:'Pilihan polling tidak valid.'});
      const stateRow = (db.nativeRichStates || []).find(row => row.id === message.id);
      const closed = !!payload.closed || !!stateRow?.state?.closed || (payload.closesAt && Date.parse(payload.closesAt) <= Date.now());
      if (closed) return res.status(409).json({ok:false,error:'Polling sudah ditutup.'});
      const multi = !!(payload.allowMultiple || payload.multi);
      if (!multi && checked.optionIndexes.length > 1) return res.status(400).json({ok:false,error:'Polling ini hanya mengizinkan satu pilihan.'});
      db.pollVotes ||= [];
      let vote = db.pollVotes.find(row => row.messageId === message.id && row.userId === req.rkaBot.id);
      if (!vote) { vote = { id: id('pv_'), messageId: message.id, conversationId: conversation.id, userId: req.rkaBot.id, createdAt: now() }; db.pollVotes.push(vote); }
      vote.optionIndexes = checked.optionIndexes;
      vote.updatedAt = now();
      if (stateRow) { stateRow.state ||= {}; stateRow.state.votes ||= {}; stateRow.state.votes[req.rkaBot.id] = checked.optionIndexes; stateRow.state.updatedAt = Date.now(); }
      await saveDb();
      const votesByUser = new Map();
      for (const row of db.pollVotes.filter(item => item.messageId === message.id)) votesByUser.set(row.userId, row.optionIndexes || []);
      for (const row of db.nativeRichStates || []) if (row.id === message.id) for (const [userId, indexes] of Object.entries(row.state?.votes || {})) votesByUser.set(userId, indexes || []);
      const summaryOptions = options.map((option, index) => ({ index, text: cleanText(typeof option === 'string' ? option : option?.text, 160), votes: [...votesByUser.values()].filter(indexes => indexes.includes(index)).length }));
      const summary = { options: summaryOptions, totalVoters: votesByUser.size, totalVotes: summaryOptions.reduce((sum, option) => sum + option.votes, 0), closed: false };
      io.to(conversation.id).emit('message:interaction', { id: message.id, conversationId: conversation.id, interactionType: 'poll', summary });
      for (const memberId of conversation.members || []) sendUser(memberId, { t: 'rich', id: message.id, st: nativeStateForMember(db, message, memberId) });
      res.json({ok:true,result:{message_id:message.id,...summary,myVotes:checked.optionIndexes}});
    } catch (e) { next(e); }
  });

  app.post('/api/bot/v1/sendStructuredMessage', requireBot, async (req,res,next)=>{
    try {
      const checked = validateMessageEnvelope(req.body || {});
      if (!checked.ok) return res.status(400).json({ok:false,error:checked.error});
      const chatId = cleanId(req.body?.chat_id || req.body?.chatId, 100);
      if (!chatId) return res.status(400).json({ok:false,error:'chat_id wajib diisi.'});
      const c = findDirect(req.rkaBot.id, chatId);
      if (!c || !c.members.includes(chatId) || !db.messages.some(m=>m.conversationId===c.id&&m.senderId===chatId)) return res.status(403).json({ok:false,error:'Bot hanya dapat membalas pengguna yang sudah memulai obrolan.'});
      if (['event_response','ai_feedback_message'].includes(checked.type)) {
        const targetId = cleanId(checked.type === 'event_response' ? checked.payload?.eventMessageId : checked.payload?.targetMessageId, 120);
        const target = targetId ? db.messages.find(row => row.id === targetId && row.conversationId === c.id) : null;
        const targetType = String(target?.messageType || target?.type || '').toLowerCase();
        const allowed = checked.type === 'event_response' ? ['event','event_invitation','scheduled_call_creation'] : ['ai_rich_response','ai_artifact_card','text','rich'];
        if (!target || !allowed.includes(targetType)) return res.status(400).json({ok:false,error:'Pesan target tidak ditemukan atau tipenya tidak sesuai.'});
      }
      const mediaId = cleanId(req.body?.media_id || req.body?.mediaId, 120) || null;
      if (mediaId && !db.media.some(m=>m.id===mediaId&&m.ownerId===req.rkaBot.id)) return res.status(404).json({ok:false,error:'Media tidak ditemukan atau bukan milik bot ini.'});
      const type = checked.type;
      if (['media_gallery','sticker_pack_message'].includes(type)) {
        const refs = (checked.payload?.items || []).map(item => typeof item === 'string' ? item : (item?.mediaId || item?.media_id)).filter(Boolean);
        if (refs.length < (type === 'media_gallery' ? 2 : 1) || refs.some(ref => !db.media.some(m => m.id === cleanId(ref, 120) && m.ownerId === req.rkaBot.id))) return res.status(404).json({ok:false,error:'Semua media harus diunggah oleh bot ini.'});
      }
      if (type === 'carousel_message') {
        const refs = (checked.payload?.cards || []).map(card => card?.mediaId || card?.media_id || card?.imageMediaId || '').filter(Boolean);
        if (refs.some(ref => !db.media.some(m => m.id === cleanId(ref, 120) && m.ownerId === req.rkaBot.id))) return res.status(404).json({ok:false,error:'Media carousel harus diunggah oleh bot ini.'});
      }
      const additionalMediaRefs = [];
      if (['music_message','audio_sticker_message'].includes(type) && checked.payload?.audioMediaId) additionalMediaRefs.push(checked.payload.audioMediaId);
      if (type === 'music_message' && checked.payload?.artworkMediaId) additionalMediaRefs.push(checked.payload.artworkMediaId);
      if (type === 'status_prompt_message' && checked.payload?.sampleMediaId) additionalMediaRefs.push(checked.payload.sampleMediaId);
      if (type === 'motion_photo') additionalMediaRefs.push(checked.payload?.stillMediaId, checked.payload?.motionMediaId);
      if (type === 'sticker_annotation') {
        additionalMediaRefs.push(checked.payload?.targetMediaId);
        for (const annotation of checked.payload?.annotations || []) if (annotation?.stickerMediaId) additionalMediaRefs.push(annotation.stickerMediaId);
      }
      if (type === 'status_quoted_message' && checked.payload?.thumbnailMediaId) additionalMediaRefs.push(checked.payload.thumbnailMediaId);
      if (type === 'ai_media_collection') for (const item of checked.payload?.items || []) additionalMediaRefs.push(item?.mediaId || item?.media_id);
      if (type === 'ai_reel_collection') for (const item of checked.payload?.reels || []) additionalMediaRefs.push(item?.mediaId || item?.videoMediaId, item?.thumbnailMediaId);
      if (type === 'ai_artifact_card' && (checked.payload?.mediaId || checked.payload?.media_id)) additionalMediaRefs.push(checked.payload.mediaId || checked.payload.media_id);
      if (type === 'ai_image_grid') for (const item of checked.payload?.items || []) additionalMediaRefs.push(item?.mediaId || item?.media_id);
      if (type === 'ai_inline_image') additionalMediaRefs.push(checked.payload?.mediaId || checked.payload?.media_id);
      if (type === 'event_cover_card') additionalMediaRefs.push(checked.payload?.coverMediaId);
      if (type === 'newsletter_admin_profile_card') additionalMediaRefs.push(checked.payload?.avatarMediaId);
      if (['poll', 'poll_creation'].includes(type)) for (const option of checked.payload?.options || checked.payload?.opts || []) { if (option && typeof option === 'object') additionalMediaRefs.push(option.mediaId || option.media_id); }
      if (additionalMediaRefs.some(ref => ref && !db.media.some(m => m.id === cleanId(ref, 120) && m.ownerId === req.rkaBot.id))) return res.status(404).json({ok:false,error:'Media tambahan tidak ditemukan atau bukan milik bot ini.'});
      const k = type === 'text' ? 0 : ['image','photo','instant_image_message'].includes(type) ? 1 : ['audio','audio_stream','voice_note'].includes(type) ? 2 : ['video','ptv','instant_video_message'].includes(type) ? 3 : ['document','file'].includes(type) ? 4 : ['interactive','button_reply','list_reply','buttons_message','list_message','interactive_message','native_flow_message','question_message'].includes(type) ? 5 : ['sticker','lottie_sticker','audio_sticker_message'].includes(type) ? 6 : 7;
      const payload = checked.payload ? { ...checked.payload } : null;
      if (type === 'audio_sticker_message' && mediaId) payload.stickerMediaId = mediaId;
      const blankCaptionTypes = new Set(['music_message','audio_sticker_message','conditional_reveal_message','question_message','comment_message','status_prompt_message','motion_photo','sticker_annotation','question_response_message','status_question_answer_message','status_quoted_message','poll_add_option_message']);
      const body = type === 'text' ? String(req.body.text) : (blankCaptionTypes.has(type) ? '' : String(req.body.caption || payload?.text || payload?.body || payload?.question || payload?.title || ''));
      const m = await deliverMessage(req.rkaBot.id, chatId, false, {id:id('msg_'), body, k, messageType:type, payload, media:mediaId, dur:Number(req.body?.duration||0), ts:Date.now()}, null);
      res.status(201).json({ok:true,result:{message_id:m.id,chat:{id:chatId},type, payload:m.payload||null, text:m.nativeBody||m.text}});
    } catch(e) { next(e); }
  });
  app.post('/api/bot/v1/sendMedia', requireBot, async (req,res,next)=>{
    try {
      const chatId=cleanId(req.body?.chat_id||req.body?.chatId,100),mediaId=cleanId(req.body?.media_id||req.body?.mediaId,120);
      const kind=cleanText(req.body?.type||'document',16).toLowerCase();const k=({photo:1,image:1,audio:2,voice_note:2,audio_stream:2,video:3,document:4,file:4,sticker:6,lottie_sticker:6})[kind];
      if(!chatId||!mediaId||!k)return res.status(400).json({ok:false,error:'chat_id, media_id, dan type (photo/audio/voice_note/video/document/sticker/lottie_sticker) wajib diisi.'});
      const c=findDirect(req.rkaBot.id,chatId);
      if(!c||!c.members.includes(chatId)||!db.messages.some(m=>m.conversationId===c.id&&m.senderId===chatId))return res.status(403).json({ok:false,error:'Bot hanya dapat membalas pengguna yang sudah memulai obrolan.'});
      if(!db.media.some(m=>m.id===mediaId&&m.ownerId===req.rkaBot.id))return res.status(404).json({ok:false,error:'Media tidak ditemukan atau bukan milik bot ini.'});
      const messageType = ({voice_note:'voice_note',audio_stream:'audio_stream',lottie_sticker:'lottie_sticker'})[kind] || ({photo:'image'})[kind] || kind;
      const checkedPayload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : null;
      const checked = validateMessageEnvelope({ type: messageType, text: cleanText(req.body?.caption,MAX_TEXT), media_id: mediaId, payload: checkedPayload });
      if (!checked.ok) return res.status(400).json({ok:false,error:checked.error});
      const m=await deliverMessage(req.rkaBot.id,chatId,false,{id:id('msg_'),body:cleanText(req.body?.caption,MAX_TEXT),k,media:mediaId,messageType,payload:checkedPayload,dur:Number(req.body?.duration||0),ts:Date.now()},null);
      res.json({ok:true,result:{message_id:m.id,chat:{id:chatId},media_id:mediaId,type:kind}});
    }catch(e){next(e);}
  });
  app.get('/api/bot/v1/media/:id', requireBot, async (req,res,next)=>{
    try {
      const m=db.media.find(x=>x.id===cleanId(req.params.id,120));if(!m)return res.status(404).json({ok:false,error:'Media tidak ditemukan.'});
      if(m.ownerId!==req.rkaBot.id&&!mediaAccessible(req.rkaBot.id,m.id,m))return res.status(403).json({ok:false,error:'Tidak punya izin mengakses media ini.'});
      res.setHeader('Content-Type',m.mime||'application/octet-stream');res.setHeader('Content-Length',String(m.size));res.setHeader('X-Content-Type-Options','nosniff');fs.createReadStream(path.join(MEDIA_DIR,m.diskName)).on('error',next).pipe(res);
    }catch(e){next(e);}
  });

  function mediaAccessible(uid, mediaId, mediaRow) {
    if(mediaRow.ownerId===uid)return true;
    const inMessage=db.messages.some(m=>m.mediaId===mediaId&&findConvById(m.conversationId)?.members?.includes(uid));
    const inStatus=db.statuses.some(s=>s.mediaId===mediaId&&userHasStatusAccess(uid,s));
    const inProduct=db.shopProducts.some(p=>(p.mediaId||p.media)===mediaId&&p.ownerId===uid);
    const inStickerPack=extendedFeaturePolicy.hasStickerPackAccess(db,uid,mediaId);
    const inChannel=db.channelPosts.some(p=>(p.mediaId||p.media)===mediaId&&channelMembers(db.channels.find(c=>c.id===p.channelId)||{}).some(x=>(typeof x==='string'?x:x.userId)===uid));
    return inMessage||inStatus||inProduct||inStickerPack||inChannel;
  }

  // Persisted background work for scheduled messages and reminders. It runs in
  // the server process; keep the Node application supervised by DirectAdmin.
  const scheduleTimer=setInterval(async()=>{
    const current=Date.now();let changed=false;
    const due=db.nativeSchedules.filter(s=>s.status==='pending'&&Number(s.at)<=current).slice(0,25);
    for(const s of due){
      try{
        if(s.ch){const ch=db.channels.find(c=>c.id===s.ch);const author=findUser(s.userId);if(ch&&author&&chCanPost(ch,s.userId)){const p=postToChannel(ch,author,{id:id('post_'),body:s.body,k:s.k,media:null,dur:0});chBroadcast(ch,{t:'ch_post',name:ch.name,p:nativePost(p,s.userId)});}}
        else if(findUser(s.userId))await deliverMessage(s.userId,s.to,s.g,{id:id('msg_'),body:s.body,k:s.k,ts:current},null);
        const nextAt=s.recurrence?extendedFeaturePolicy.nextRecurringAt(s.at,s.recurrence):null;
        if(nextAt){s.recurrence.remainingOccurrences=Math.max(0,Number(s.recurrence.remainingOccurrences)-1);s.lastSentAt=now();s.at=nextAt;s.runCount=(Number(s.runCount)||0)+1;s.status='pending';}
        else{s.status='sent';s.sentAt=now();s.runCount=(Number(s.runCount)||0)+1;}
      }catch(e){s.status='failed';s.error=String(e.message||e).slice(0,200);}
      changed=true;
    }
    for(const r of db.reminders.filter(x=>x.status==='pending'&&Number(x.at||ms(x.dueAt))<=current).slice(0,25)){
      const u=findUser(r.userId);if(u){
        let bot=findUser(sysBotId);if(!bot){bot={id:sysBotId,username:sysBotId,displayName:'Asisten R,K,A CHAT',bio:'Asisten resmi R,K,A CHAT',passwordHash:null,createdAt:now(),lastSeenAt:now(),banned:false,settings:{},nativeToken:crypto.randomBytes(32).toString('hex'),nativeBot:true,nativeProvisioned:true,nativeColor:defaultColor};db.users.push(bot);}
        const c=ensureDirect(sysBotId,u.id);const m={id:id('msg_'),conversationId:c.id,senderId:sysBotId,senderName:bot.displayName,text:`⏰ Pengingat: ${r.text}`,nativeBody:`⏰ Pengingat: ${r.text}`,messageType:'text',presentation:createRichPresentation({type:'text',text:`⏰ Pengingat: ${r.text}`}),mediaId:null,createdAt:now(),updatedAt:now(),native:true,nativeK:0,nativeTs:current,nativeUpdatedAt:current,nativeStatus:2,reactions:[],hiddenFor:[]};db.messages.push(m);for(const member of c.members)sendUser(member,{t:'msg',m:nativeMessage(m,member)});if(!isOnline(u.id))pushUser(u.id,{t:'message',peer:sysBotId,chat:sysBotId,name:'Pengingat'}).catch(()=>{});
      }
      r.status='done';r.doneAt=now();changed=true;
    }
    // Expire disappearing messages and 24-hour statuses.
    for(const m of db.messages){if(m.nativeExpiresAt&&m.nativeExpiresAt<=current&&!m.deletedForEveryone){m.deletedForEveryone=true;m.text='';m.nativeBody='';m.mediaId=null;m.nativeUpdatedAt=current;m.updatedAt=now();const c=findConvById(m.conversationId);if(c)for(const member of c.members)sendUser(member,{t:'msg',m:nativeMessage(m,member)});changed=true;}}
    const oldStatusCount=db.statuses.length;db.statuses=db.statuses.filter(s=>Date.parse(s.expiresAt||'2999-01-01')>current);if(db.statuses.length!==oldStatusCount)changed=true;
    for(const [code,link] of pendingLinks)if(link.exp<=current)pendingLinks.delete(code);
    if(changed)await saveDb().catch(e=>console.error('scheduled work save failed:',e.message));
  },5000);
  scheduleTimer.unref?.();

  return {
    notifyUser(userId, event) { return sendUser(String(userId), event); },
    disconnectUser(userId, reason = 'revoked') {
      let count = 0;
      for (const ws of [...(online.get(String(userId)) || [])]) { send(ws, { t: 'err', code: 'badtoken', msg: 'Sesi perangkat telah dicabut.' }); try { ws.close(4004, String(reason).slice(0, 80)); } catch {} count++; }
      return count;
    },
    disconnectDevice(userId, deviceId, reason = 'revoked') {
      let count = 0;
      for (const ws of [...(online.get(String(userId)) || [])]) if (ws.deviceId === String(deviceId)) { send(ws, { t: 'err', code: 'badtoken', msg: 'Perangkat telah dicabut.' }); try { ws.close(4004, String(reason).slice(0, 80)); } catch {} count++; }
      return count;
    },
    isNativeUserOnline(userId) { return isOnline(String(userId)); },
    broadcastMessage(m) {
      if (!m || !m.conversationId) return;
      const c=findConvById(m.conversationId);if(!c)return;
      for(const member of c.members) {
        sendUser(member,{t:'msg',m:nativeMessage(m,member)});
        if (member !== m.senderId && !isOnline(member)) { const sender=findUser(m.senderId); pushUser(member,{t:'message',peer:m.senderId,chat:nativeChatKey(c,member),name:sender?.displayName||sender?.username||'Pesan baru'}).catch(()=>{}); }
      }
    },
    broadcastMessageUpdate(m) {
      if (!m?.conversationId) return;
      const c = findConvById(m.conversationId); if (!c) return;
      for (const memberId of c.members || []) sendUser(memberId, { t: 'msg', m: nativeMessage(m, memberId) });
    },
    broadcastStatus(s, deleted = false) { if (!s) return; if (deleted) broadcastAll({ t: 'status', s: { id: s.id, author: s.userId || s.author, deleted: true, upd: Date.now() } }); else pushStatus(s); },
    notifyUserStatus(userId, banned = false, deleted = false) {
      if (banned) for (const ws of online.get(String(userId)) || []) { send(ws, { t: deleted ? 'account_deleted' : 'banned' }); try { ws.close(deleted ? 4004 : 4008, deleted ? 'deleted' : 'banned'); } catch {} }
      notifyPresence(userId, false);
    },
    broadcastGroup,
    removeGroupByAdmin(groupId) {
      const group = findConvById(String(groupId));
      if (!group || group.type !== 'group') return false;
      for (const member of [...(group.members || [])]) sendUser(member, { t: 'group_removed', id: group.id, deleted: true, byAdmin: true });
      const removedMessageIds = new Set(db.messages.filter(m => m.conversationId === group.id).map(m => m.id));
      db.conversations = db.conversations.filter(c => c.id !== group.id);
      db.messages = db.messages.filter(m => m.conversationId !== group.id);
      db.receipts = (db.receipts || []).filter(r => !removedMessageIds.has(r.messageId));
      return true;
    },
    getOnlineCount() { return [...online.values()].reduce((n,s)=>n+s.size,0); },
    close() { clearInterval(scheduleTimer); try { wss.close(); } catch {} }
  };
};
