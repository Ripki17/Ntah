'use strict';

require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const conversationPreferencesPolicy = require('./lib/conversation-preferences');
const personalInboxPolicy = require('./lib/personal-inbox-policy');
const threadPolicy = require('./lib/thread-policy');
const resumableUploadPolicy = require('./lib/resumable-upload-policy');
const http = require('node:http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { Server } = require('socket.io');
const nodemailer = require('nodemailer');
const QRCode = require('qrcode');
const { fetchPublicHtml, parseOpenGraph } = require('./lib/safe-outbound');
const { normalizeCipherEnvelope, normalizePublicDeviceBundle } = require('./lib/e2ee-envelope');
const { normalizeStoryAudience, canViewStory } = require('./lib/story-policy');
const { registerParityRoutes, hasWorkspacePermission } = require('./lib/parity-routes');
const { normalizeScheduledAt } = require('./lib/schedule-policy');
const { registerCommunityAdvancedRoutes } = require('./lib/community-advanced');
const { registerExtendedPlatformRoutes } = require('./lib/extended-platform-routes');
const { registerAdminPanelRoutes } = require('./lib/admin-panel-routes');
const extendedFeaturePolicy = require('./lib/extended-feature-policy');
const { decodeWorkspaceVoiceTarget, canJoinWorkspaceVoice, canPublishWorkspaceVoice } = require('./lib/workspace-voice');
const { MAX_GROUP_MEMBERS, planGroupMemberAdditions } = require('./lib/group-capacity');
const { MAX_STICKER_REACTIONS, addStickerReaction, removeStickerReaction } = require('./lib/sticker-reactions');
const { validateMessageEnvelope } = require('./lib/message-types');
const { CURRENT_CLIENT_VERSION_CODE, messageForClient, validVersionCode } = require('./lib/message-compatibility');
const { resolveRichType, publicState: publicRichState, nativeStateForMember, applyRichAction, payloadOf: richPayloadOf, mergedPollVotes } = require('./lib/rich-interactions');
const { createRichPresentation, normalizeRichPresentation, presentationForRecipient } = require('./lib/rich-envelope');
const { privacyMode, buildPresenceEvent, canSendTyping, createTypingThrottle } = require('./lib/realtime-policy');
const { buildIceServers } = require('./lib/ice-config');
const { parseLiveKitUrl } = require('./lib/livekit-config');
const authSessions = require('./lib/auth-sessions');
const { authorizePreKeyClaim, claimOneTimePreKey, mergePublishedPreKeys } = require('./lib/e2ee-prekeys');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || './data');
const DB_FILE = path.join(DATA_DIR, 'rka-chat-db.json');
// Shared media/upload settings must exist before optional route modules are registered.
// Keep the limit bounded to prevent accidental or hostile oversized upload settings.
const MEDIA_DIR = path.join(DATA_DIR, 'media');
fs.mkdirSync(MEDIA_DIR, { recursive: true, mode: 0o700 });
const requestedMaxUploadBytes = Number(process.env.MAX_UPLOAD_BYTES || 25 * 1024 * 1024);
const MAX_UPLOAD_BYTES = Number.isFinite(requestedMaxUploadBytes)
  ? Math.max(1024 * 1024, Math.min(100 * 1024 * 1024, requestedMaxUploadBytes))
  : 25 * 1024 * 1024;
const DB_DRIVER = String(process.env.DB_DRIVER || (process.env.DATABASE_URL ? 'postgres' : 'json')).toLowerCase();
const JWT_SECRET = process.env.JWT_SECRET || '';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const requestedMaxMessageLength = Number.parseInt(process.env.MAX_MESSAGE_LENGTH || '4000', 10);
const MAX_MESSAGE_LENGTH = Number.isFinite(requestedMaxMessageLength)
  ? Math.max(250, Math.min(10000, requestedMaxMessageLength))
  : 4000;
const allowedOrigins = (process.env.CORS_ORIGIN || process.env.PUBLIC_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);

if (JWT_SECRET.length < 32) {
  console.error('Startup blocked: set JWT_SECRET to a random secret of at least 32 characters in .env.');
  process.exit(1);
}
if (ADMIN_PASSWORD.length < 16) {
  console.error('Startup blocked: ADMIN_PASSWORD must be at least 16 characters.');
  process.exit(1);
}
if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(ADMIN_USERNAME)) {
  console.error('Startup blocked: ADMIN_USERNAME must be 3-32 letters, numbers, dots, underscores or hyphens.');
  process.exit(1);
}

const blankDb = () => ({
  schemaVersion: 1,
  users: [],
  conversations: [],
  messages: [],
  audit: [],
  statuses: [],
  nativeStreaks: [],
  media: [],
  contacts: [],
  blocks: [],
  reports: [],
  receipts: [],
  starredMessages: [],
  devices: [],
  sessions: [],
  pushTokens: [],
  pushQueue: [],
  calls: [],
  channels: [],
  channelPosts: [],
  bots: [],
  reminders: [],
  shopProducts: [],
  stickerPacks: [],
  announcements: [],
  nativeSchedules: [],
  nativeTimers: [],
  nativeShops: [],
  nativeQuickReplies: [],
  nativeRichStates: [],
  nativeOrders: [],
  nativeReports: [],
  nativeNotices: [],
  nativeChannelMutes: [],
  nativeBotUpdates: [],
  emailOtps: [],
  groupInvites: [],
  moderationAppeals: [],
  liveLocations: [],
  e2eeDevices: [],
  botInstalls: [],
  botReviews: [],
  groupCallRooms: [],
  workspaces: [],
  workspaceMessages: [],
  workspaceEvents: [],
  workspaceAutomodRules: [],
  workspaceModerationQueue: [],
  workspaceStageSpeakers: [],
  workspaceMembershipRequests: [],
  chatFolders: [],
  conversationPreferences: [],
  personalInboxItems: [],
  threadReplies: [],
  conversationDrafts: [],
  mediaUploads: [],
  messageEdits: [],
  communityEvents: [],
  communityEventRsvps: [],
  mediaTranscripts: [],
  stickerPackInstalls: [],
  mediaVersions: [],
  settings: {
    registrationOpen: String(process.env.REGISTRATION_OPEN || 'true').toLowerCase() !== 'false',
    maxMessageLength: MAX_MESSAGE_LENGTH,
    maxUploadBytes: MAX_UPLOAD_BYTES,
    statusLifetimeHours: 24,
    messageEditMinutes: 15,
    defaultDisappearingSeconds: 0,
    brand: 'R,K,A CHAT'
  }
});

fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
let db;
try {
  // PostgreSQL deployments load their authoritative state asynchronously after
  // connecting. Do not make a legacy JSON file a hard boot dependency.
  db = DB_DRIVER === 'postgres'
    ? blankDb()
    : (fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : blankDb());
  for (const key of ['users', 'conversations', 'messages', 'audit', 'statuses', 'nativeStreaks', 'media', 'contacts', 'blocks', 'reports', 'receipts', 'starredMessages', 'devices', 'sessions', 'pushTokens', 'pushQueue', 'calls', 'channels', 'channelPosts', 'bots', 'reminders', 'shopProducts', 'stickerPacks', 'announcements', 'nativeSchedules', 'nativeTimers', 'nativeShops', 'nativeQuickReplies', 'nativeRichStates', 'nativeOrders', 'nativeReports', 'nativeNotices', 'nativeChannelMutes', 'nativeBotUpdates', 'emailOtps', 'groupInvites', 'moderationAppeals', 'liveLocations', 'e2eeDevices', 'botInstalls', 'botReviews', 'groupCallRooms', 'workspaces', 'workspaceMessages', 'workspaceEvents', 'workspaceAutomodRules', 'workspaceModerationQueue', 'workspaceStageSpeakers', 'workspaceMembershipRequests', 'chatFolders', 'conversationPreferences', 'personalInboxItems', 'threadReplies', 'conversationDrafts', 'mediaUploads', 'messageEdits', 'communityEvents', 'communityEventRsvps', 'mediaTranscripts', 'stickerPackInstalls', 'mediaVersions']) if (!Array.isArray(db[key])) db[key] = [];
  db.settings = { ...blankDb().settings, ...(db.settings || {}) };
} catch (err) {
  console.error('Could not read database JSON; refusing to overwrite potentially damaged data:', err.message);
  process.exit(1);
}
let saveQueue = Promise.resolve();
let persistence = null;
let resolveDbReady;
let rejectDbReady;
const dbReady = new Promise((resolve, reject) => { resolveDbReady = resolve; rejectDbReady = reject; });
function saveDb() {
  saveQueue = saveQueue.then(async () => {
    if (DB_DRIVER === 'postgres') {
      await dbReady;
      await persistence.save(db);
      return;
    }
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
    await fs.promises.rename(tmp, DB_FILE);
  });
  return saveQueue;
}
async function initializePersistence() {
  if (!['json', 'postgres'].includes(DB_DRIVER)) throw new Error('DB_DRIVER harus json atau postgres.');
  if (DB_DRIVER === 'json') { resolveDbReady(); return; }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL wajib diisi ketika DB_DRIVER=postgres.');
  const { PostgresStateStore } = require('./lib/postgres-state-store');
  persistence = new PostgresStateStore({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSLMODE === 'require' });
  await persistence.connect();
  const stored = await persistence.load();
  if (stored) {
    for (const key of Object.keys(db)) delete db[key];
    Object.assign(db, stored);
  } else if (fs.existsSync(DB_FILE) && String(process.env.PG_IMPORT_JSON_ON_EMPTY || 'true').toLowerCase() !== 'false') {
    const imported = JSON.parse(await fs.promises.readFile(DB_FILE, 'utf8'));
    for (const key of Object.keys(db)) delete db[key];
    Object.assign(db, imported);
    await persistence.save(db);
    console.log('[database] imported existing JSON state into PostgreSQL');
  } else {
    await persistence.save(db);
  }
  for (const key of ['users', 'conversations', 'messages', 'audit', 'statuses', 'nativeStreaks', 'media', 'contacts', 'blocks', 'reports', 'receipts', 'starredMessages', 'devices', 'sessions', 'pushTokens', 'pushQueue', 'calls', 'channels', 'channelPosts', 'bots', 'reminders', 'shopProducts', 'stickerPacks', 'announcements', 'nativeSchedules', 'nativeTimers', 'nativeShops', 'nativeQuickReplies', 'nativeRichStates', 'nativeOrders', 'nativeReports', 'nativeNotices', 'nativeChannelMutes', 'nativeBotUpdates', 'emailOtps', 'groupInvites', 'moderationAppeals', 'liveLocations', 'e2eeDevices', 'botInstalls', 'botReviews', 'groupCallRooms', 'workspaces', 'workspaceMessages', 'workspaceEvents', 'workspaceAutomodRules', 'workspaceModerationQueue', 'workspaceStageSpeakers', 'workspaceMembershipRequests', 'chatFolders', 'conversationPreferences', 'personalInboxItems', 'threadReplies', 'conversationDrafts', 'mediaUploads', 'messageEdits', 'communityEvents', 'communityEventRsvps', 'mediaTranscripts', 'stickerPackInstalls', 'mediaVersions']) if (!Array.isArray(db[key])) db[key] = [];
  db.settings = { ...blankDb().settings, ...(db.settings || {}) };
  resolveDbReady();
}
function id(prefix = '') { return prefix + crypto.randomUUID().replaceAll('-', ''); }
function now() { return new Date().toISOString(); }
function safeUser(u) {
  if (!u || !u.id) return null;
  return { id: u.id, username: u.username, publicHandle: u.publicHandle || u.username, displayName: u.displayName, bio: u.bio || '', photoUrl: u.photoUrl || null, profileColor: u.profileColor || null,
    profileBanner: u.profileBanner || null, profileEffect: u.profileEffect || 'none', avatarDecoration: u.avatarDecoration || 'none', profileTheme: u.profileTheme || 'default', statusEmoji: u.statusEmoji || '',
    tags: Array.isArray(u.moderationTags) ? u.moderationTags.filter(t => ['verified','scam','fake','impersonation','spam'].includes(t)) : [],
    createdAt: u.createdAt, lastSeenAt: u.lastSeenAt || null, banned: !!u.banned };
}
function accountSummary(u) { return { ...safeUser(u), settings: u.settings || {}, email: u.email || null, emailVerified: !!u.emailVerifiedAt }; }
function safeCompare(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function issueToken(payload, expiresIn) { return jwt.sign(payload, JWT_SECRET, { expiresIn, issuer: 'rka-chat' }); }
function issueUserSession(user, req, overrides = {}) {
  const previousActive = (db.sessions || []).filter(row => row.userId === user.id && authSessions.isAuthSessionActive(row)).map(row => row.id);
  const session = authSessions.createAuthSession(db, {
    userId: user.id,
    deviceId: overrides.deviceId || req?.body?.deviceId || req?.headers?.['x-rka-device-id'],
    deviceName: overrides.deviceName || req?.body?.deviceName || req?.headers?.['x-rka-device-name'] || 'Perangkat baru',
    platform: overrides.platform || req?.body?.platform || 'unknown',
    userAgent: req?.headers?.['user-agent'] || ''
  }, { id: id('ses_') });
  // Enforce the per-account session cap for already-connected Web sockets too.
  for (const sid of previousActive) {
    const previous = db.sessions.find(row => row.id === sid && row.userId === user.id);
    if (previous && !authSessions.isAuthSessionActive(previous)) {
      io.in(`session:${sid}`).disconnectSockets(true);
      audit(user.id, 'auth.session.cap_revoke', sid, 'oldest session revoked by active-session cap');
    }
  }
  const token = issueToken({ sub: user.id, role: 'user', authVersion: user.authVersion || 0, sid: session.id, ...(session.deviceId ? { deviceId: session.deviceId } : {}) }, '7d');
  audit(user.id, 'auth.session.create', session.id, `${session.platform} session created`);
  return { token, session: authSessions.publicAuthSession(session, session.id) };
}
function readToken(token) { return jwt.verify(token, JWT_SECRET, { issuer: 'rka-chat' }); }
function audit(actor, action, target = '', details = '') {
  db.audit.unshift({ id: id('aud_'), actor, action, target: String(target).slice(0, 128), details: String(details).slice(0, 300), createdAt: now() });
  if (db.audit.length > 5000) db.audit.length = 5000;
}
function findConversationFor(userId, conversationId) {
  const c = db.conversations.find(x => x.id === conversationId && x.members.includes(userId));
  return c || null;
}

function getConversationPreferences(userId, conversationId) {
  const row = db.conversationPreferences.find(x => x.userId === userId && x.conversationId === conversationId);
  return {
    ...conversationPreferencesPolicy.defaults(),
    ...(row ? {
      archived: !!row.archived, favorite: !!row.favorite, pinned: !!row.pinned,
      muted: !!row.muted, theme: row.theme || 'default'
    } : {})
  };
}
function setConversationPreferences(userId, conversationId, patch) {
  const current = db.conversationPreferences.find(x => x.userId === userId && x.conversationId === conversationId);
  const merged = conversationPreferencesPolicy.mergePreferences(current, patch);
  if (current) Object.assign(current, merged, { updatedAt: now() });
  else db.conversationPreferences.push({ userId, conversationId, ...merged, createdAt: now(), updatedAt: now() });
  return merged;
}
function unreadCountFor(userId, conversationId) {
  return db.messages.filter(m => m.conversationId === conversationId && m.senderId !== userId &&
    !m.deletedForEveryone && !(m.hiddenFor || []).includes(userId) &&
    !(m.readBy || []).includes(userId) &&
    !db.receipts.some(r => r.messageId === m.id && r.userId === userId && r.state === 'read')).length;
}
function publicConversation(c, me) {
  const other = c.members.filter(m => m !== me).map(uid => db.users.find(u => u.id === uid)).filter(Boolean).map(safeUser)[0] || null;
  const latest = db.messages.filter(m => m.conversationId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
  return { id: c.id, type: c.type, name: c.name || null, description: c.description || '', photoUrl: c.photoUrl || null, ownerId: c.ownerId || null, admins: c.admins || [], members: c.members, pinnedMessageIds: c.pinnedMessageIds || [], createdAt: c.createdAt, other, disappearingSeconds: Number(c.disappearingSeconds || 0), theme: c.theme || 'default', preferences: getConversationPreferences(me, c.id), unreadCount: unreadCountFor(me, c.id), lastMessage: latest ? { id: latest.id, senderId: latest.senderId, type: latest.type || 'text', text: latest.text || '', mediaId: latest.mediaId || null, createdAt: latest.createdAt } : null };
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: allowedOrigins.length ? allowedOrigins : false, methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling'],
  // /native is a separate raw JSON WebSocket endpoint used by the Android client.
  destroyUpgrade: false
});
let nativeProtocol = null;

// Emit each message separately so every connected client receives either the
// original structured payload or a text fallback based on its own renderer version.
function emitConversationMessage(conversationId, message, extra = {}) {
  const room = String(conversationId || '');
  if (!room) return 0;
  let delivered = 0;
  for (const socket of io.sockets.sockets.values()) {
    if (!socket.rooms.has(room)) continue;
    const adapted = messageForClient(message, socket.data?.clientVersionCode || 0);
    socket.emit('message:new', { ...adapted, ...extra });
    delivered++;
  }
  return delivered;
}

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'], styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'", 'ws:', 'wss:', 'https:'], mediaSrc: ["'self'", 'blob:'], fontSrc: ["'self'", 'data:'],
  objectSrc: ["'none'"], frameAncestors: ["'none'"], upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
} } }));
app.use(cors({ origin(origin, cb) {
  if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
  return cb(new Error('Origin not allowed by CORS policy'));
} }));
app.use(express.json({ limit: '256kb', strict: true }));
app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

registerParityRoutes(app, { db: () => db, saveDb, requireUser, requireAdmin, id, now, cleanText, audit, io, broadcastMessageUpdate: message => nativeProtocol?.broadcastMessageUpdate?.(message), notifyUser: (uid, payload) => nativeProtocol?.notifyUser?.(uid, payload) });
registerCommunityAdvancedRoutes(app, { db: () => db, saveDb, requireUser, id, now, cleanText, audit, io });
registerExtendedPlatformRoutes(app, { db: () => db, saveDb, requireUser, id, now, cleanText, audit, io, safeUser, findConversationFor, mediaDir: () => MEDIA_DIR, maxUploadBytes: MAX_UPLOAD_BYTES });
registerAdminPanelRoutes(app, { db, saveDb, requireAdmin, id, now, cleanText, audit, io, crypto, authSessions, nativeProtocol: () => nativeProtocol, adminUsername: ADMIN_USERNAME, publicOrigin: process.env.PUBLIC_ORIGIN || '' });
app.use('/web', express.static(path.join(PUBLIC_DIR, 'web'), { index: 'index.html', maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Terlalu banyak percobaan. Coba lagi nanti.' } });
const adminLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Terlalu banyak percobaan login admin.' } });

function requireAuth(req, res, next) {
  const raw = String(req.headers.authorization || '');
  const token = raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: 'Perlu login.' });
  try {
    req.auth = readToken(token);
    if (req.auth.role === 'user') {
      const u = db.users.find(x => x.id === req.auth.sub);
      if (!u) return res.status(401).json({ error: 'Akun tidak ditemukan.' });
      if (u.banned) return res.status(403).json({ error: 'Akun ditangguhkan oleh admin.' });
      // Password recovery increments authVersion, invalidating every previously issued JWT.
      if (Number(req.auth.authVersion || 0) !== Number(u.authVersion || 0)) return res.status(401).json({ error: 'Sesi dicabut. Silakan login kembali.' });
      if (req.auth.sid) {
        const session = authSessions.findAuthSession(db, u.id, req.auth.sid);
        if (!session) return res.status(401).json({ error: 'Sesi perangkat telah dicabut atau kedaluwarsa.' });
        // Persist last activity at most once every five minutes to avoid a disk write per request.
        if (Date.now() - (Date.parse(session.lastSeenAt || '') || 0) > 5 * 60 * 1000) {
          session.lastSeenAt = now();
          saveDb().catch(err => console.error('session activity save failed:', err.message));
        }
        req.session = session;
      } else if (req.auth.deviceId) {
        const registeredDevice = db.devices.find(d => d.userId === u.id && d.deviceId === req.auth.deviceId);
        if (registeredDevice && registeredDevice.active === false) return res.status(401).json({ error: 'Perangkat ini telah dicabut.' });
      }
      req.user = u;
    } else if (req.auth.role !== 'admin') return res.status(403).json({ error: 'Akses ditolak.' });
    next();
  } catch { return res.status(401).json({ error: 'Sesi tidak valid atau kedaluwarsa.' }); }
}
function requireUser(req, res, next) {
  return requireAuth(req, res, () => req.auth.role !== 'user' ? res.status(403).json({ error: 'Endpoint ini hanya untuk akun pengguna.' }) : next());
}
function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => req.auth.role !== 'admin' ? res.status(403).json({ error: 'Khusus admin.' }) : next());
}
function cleanText(value, max) { return String(value ?? '').trim().slice(0, max); }

app.get('/api/health', (_req, res) => res.json({ ok: true, brand: 'R,K,A CHAT', database: DB_DRIVER, timestamp: now() }));
app.get('/api/config', (_req, res) => {
  const adminConfig = db.adminConfig && typeof db.adminConfig === 'object' ? db.adminConfig : {};
  res.json({ brand: 'R,K,A CHAT', registrationOpen: !!db.settings.registrationOpen, maxMessageLength: db.settings.maxMessageLength, emailOtpEnabled: !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS), webClient: '/web', maintenance: adminConfig.maint || { on: false, message: '', eta: 0 }, update: adminConfig.update || null, verInfo: adminConfig.verInfo || null, features: adminConfig.features || db.settings.features || {} });
});

// Email OTP authentication. OTPs are hashed at rest, expire in 10 minutes,
// and are rate-limited by the existing auth limiter. SMTP must be configured.
const otpTransport = process.env.SMTP_HOST ? nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
  auth: { user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '' },
  connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
}) : null;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_MS = 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function otpDigest(email, purpose, code) {
  return crypto.createHmac('sha256', JWT_SECRET).update(`${purpose}:${email}:${code}`).digest('hex');
}
async function sendEmailOtp(email, code, purpose) {
  if (!otpTransport || !process.env.SMTP_FROM) throw Object.assign(new Error('Email OTP belum aktif. Admin harus mengatur SMTP_HOST, SMTP_USER, SMTP_PASS, dan SMTP_FROM.'), { status: 503 });
  const intent = purpose === 'recovery' ? 'pemulihan akun' : purpose === 'upgrade' ? 'menghubungkan email ke akun' : 'pendaftaran akun';
  await otpTransport.sendMail({
    from: process.env.SMTP_FROM, to: email, subject: `Kode verifikasi R,K,A CHAT`,
    text: `Kode OTP untuk ${intent} R,K,A CHAT: ${code}\n\nKode berlaku 10 menit dan hanya dapat digunakan sekali. Jangan berikan kode ini kepada siapa pun. Jika kamu tidak meminta kode ini, abaikan email ini.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px"><h2>R,K,A CHAT</h2><p>Kode OTP untuk ${intent}:</p><div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:18px;background:#f2f5f7;border-radius:12px;text-align:center">${code}</div><p>Kode berlaku 10 menit dan hanya dapat digunakan sekali.</p><p>Jangan berikan kode ini kepada siapa pun.</p></div>`
  });
}
function validEmail(v) { const e = cleanText(v, 254).toLowerCase(); return EMAIL_RE.test(e) && e.length <= 254 ? e : ''; }
function pruneEmailOtps() {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  db.emailOtps = (db.emailOtps || []).filter(x => Date.parse(x.createdAt || 0) > cutoff && !x.usedAt);
}
function makeOtp() { return String(crypto.randomInt(0, 1000000)).padStart(6, '0'); }
function findOtp(email, purpose, userId = null) {
  return (db.emailOtps || []).filter(x => x.email === email && x.purpose === purpose && (!userId || x.userId === userId) && !x.usedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
}
async function createOtp({ email, purpose, userId = null, pending = null }) {
  pruneEmailOtps();
  const prior = findOtp(email, purpose, userId);
  if (prior && Date.now() - Date.parse(prior.createdAt) < OTP_RESEND_MS) throw Object.assign(new Error('Tunggu 60 detik sebelum meminta OTP baru.'), { status: 429 });
  const code = makeOtp();
  const row = { id: id('otp_'), email, purpose, userId, codeHash: otpDigest(email, purpose, code), createdAt: now(), expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(), attempts: 0, pending };
  await sendEmailOtp(email, code, purpose);
  db.emailOtps.push(row);
  await saveDb();
}
function consumeOtp(email, purpose, code, userId = null) {
  const row = findOtp(email, purpose, userId);
  if (!row || Date.parse(row.expiresAt) < Date.now() || row.attempts >= 5) return null;
  row.attempts += 1;
  if (!safeCompare(row.codeHash, otpDigest(email, purpose, String(code || '').trim()))) return null;
  row.usedAt = now();
  return row;
}
function requireNativeAccount(req, res, next) {
  const raw = String(req.headers.authorization || '');
  const parts = raw.startsWith('Bearer ') ? raw.slice(7).split(':') : [];
  if (parts.length !== 3) return res.status(401).json({ error: 'Sesi perangkat tidak valid.' });
  const [uid, token, did] = parts;
  const user = db.users.find(x => x.id === uid && x.nativeToken && safeCompare(x.nativeToken, token));
  const device = db.devices.find(x => x.userId === uid && x.native && x.deviceId === did && x.active !== false);
  if (!user || user.banned || !device) return res.status(401).json({ error: 'Sesi perangkat tidak valid atau telah dicabut.' });
  req.user = user; req.nativeDevice = device; next();
}

// Exchange the native device credential delivered by an explicitly approved QR pairing
// for a short-lived browser JWT. The device must already exist and be active.
app.post('/api/auth/native-exchange', authLimiter, requireNativeAccount, async (req, res, next) => {
  try {
    const webDeviceId = `web_${crypto.randomUUID().replaceAll('-', '')}`;
    const issued = issueUserSession(req.user, req, { deviceId: webDeviceId, deviceName: cleanText(req.body?.deviceName || 'R,K,A CHAT Web', 100), platform: 'web' });
    req.nativeDevice.lastSeenAt = now();
    await saveDb();
    res.json({ ...issued, user: accountSummary(req.user), deviceId: webDeviceId });
  } catch (error) { next(error); }
});

const qrLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: 'draft-7', legacyHeaders: false });
app.post('/api/link/qr', qrLimiter, async (req, res, next) => {
  try {
    const code = cleanText(req.body?.code, 16).toUpperCase();
    if (!/^[A-F0-9]{8,16}$/.test(code)) return res.status(400).json({ error: 'Kode pairing tidak valid.' });
    const dataUrl = await QRCode.toDataURL(`rka-chat://link/${code}`, { errorCorrectionLevel: 'M', margin: 2, width: 280, color: { dark: '#071522', light: '#FFFFFF' } });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ dataUrl, expiresIn: 120 });
  } catch (e) { next(e); }
});

app.post('/api/auth/email/register/request', authLimiter, async (req, res, next) => {
  try {
    if (!db.settings.registrationOpen) return res.status(403).json({ error: 'Pendaftaran sedang ditutup admin.' });
    const email = validEmail(req.body?.email), username = cleanText(req.body?.username, 24).toLowerCase();
    const displayName = cleanText(req.body?.displayName || username, 48), password = String(req.body?.password || '');
    if (!email) return res.status(400).json({ error: 'Alamat email tidak valid.' });
    if (!/^[a-z0-9_.-]{3,24}$/.test(username)) return res.status(400).json({ error: 'Username 3-24 karakter: huruf kecil, angka, titik, garis bawah atau tanda hubung.' });
    if (!displayName) return res.status(400).json({ error: 'Nama tampilan wajib diisi.' });
    if (password.length < 10 || password.length > 128) return res.status(400).json({ error: 'Password harus 10-128 karakter.' });
    if (db.users.some(u => u.email === email || u.username === username)) return res.status(409).json({ error: 'Email atau username sudah digunakan.' });
    const passwordHash = await bcrypt.hash(password, 12);
    await createOtp({ email, purpose: 'register', pending: { username, displayName, passwordHash } });
    res.status(202).json({ ok: true, expiresIn: 600, message: 'OTP dikirim ke email.' });
  } catch (e) { next(e); }
});
app.post('/api/auth/email/register/verify', authLimiter, async (req, res, next) => {
  try {
    const email = validEmail(req.body?.email), row = email && consumeOtp(email, 'register', req.body?.otp);
    if (!row) { await saveDb(); return res.status(400).json({ error: 'OTP salah, kedaluwarsa, atau sudah digunakan.' }); }
    if (db.users.some(u => u.email === email || u.username === row.pending?.username)) return res.status(409).json({ error: 'Email atau username sudah digunakan.' });
    const pending = row.pending || {};
    const user = { id: id('usr_'), username: pending.username, displayName: pending.displayName, email, emailVerifiedAt: now(), bio: '', photoUrl: null, profileColor: null, profileTheme: 'default', profileEffect: 'none', avatarDecoration: 'none', statusEmoji: '', settings: {}, passwordHash: pending.passwordHash, createdAt: now(), lastSeenAt: now(), banned: false, nativeProvisioned: false };
    db.users.push(user); audit(user.id, 'user.register.email', user.id, email);
    const issued = issueUserSession(user, req, { platform: 'email' }); await saveDb();
    res.status(201).json({ ...issued, user: accountSummary(user) });
  } catch (e) { next(e); }
});
app.post('/api/auth/email/login', authLimiter, async (req, res, next) => {
  try {
    const identifier = cleanText(req.body?.email || req.body?.username, 254).toLowerCase();
    const password = String(req.body?.password || '');
    const user = db.users.find(u => (u.email && u.email === identifier) || u.username === identifier);
    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Email/username atau password salah.' });
    if (!user.emailVerifiedAt) return res.status(403).json({ error: 'Email belum diverifikasi. Selesaikan verifikasi OTP.' });
    if (user.banned) return res.status(403).json({ error: 'Akun ditangguhkan oleh admin.' });
    user.lastSeenAt = now(); const issued = issueUserSession(user, req, { platform: 'email' }); await saveDb();
    res.json({ ...issued, user: accountSummary(user) });
  } catch (e) { next(e); }
});
app.post('/api/auth/native-session', requireUser, async (req, res, next) => {
  try {
    const did = cleanText(req.body?.deviceId, 120) || crypto.randomUUID().replaceAll('-', '');
    const deviceName = cleanText(req.body?.deviceName || 'R,K,A CHAT Android', 100);
    if (!/^[A-Za-z0-9_.-]{3,120}$/.test(did)) return res.status(400).json({ error: 'ID perangkat tidak valid.' });
    let device = db.devices.find(d => d.userId === req.user.id && d.native && d.deviceId === did);
    const active = db.devices.filter(d => d.userId === req.user.id && d.native && d.active !== false && d.deviceId !== did);
    if (!device && active.length >= 4) return res.status(409).json({ error: 'Batas empat perangkat tercapai. Keluarkan perangkat lama terlebih dahulu.' });
    if (device && device.active === false && active.length >= 4) return res.status(409).json({ error: 'Batas empat perangkat aktif tercapai. Keluarkan perangkat lama terlebih dahulu.' });
    if (!req.user.nativeToken) req.user.nativeToken = crypto.randomBytes(32).toString('hex');
    req.user.nativeProvisioned = true;
    if (!device) { device = { id: id('ds_'), userId: req.user.id, deviceId: did, name: deviceName, createdAt: now(), lastSeenAt: now(), active: true, native: true }; db.devices.push(device); }
    else { device.name = deviceName; device.lastSeenAt = now(); device.active = true; device.revokedAt = null; }
    if (req.auth?.sid) authSessions.revokeAuthSession(db, req.user.id, req.auth.sid);
    await saveDb(); res.json({ id: req.user.id, token: req.user.nativeToken, deviceId: did, user: accountSummary(req.user) });
  } catch (e) { next(e); }
});
app.post('/api/auth/email/upgrade/request', requireNativeAccount, authLimiter, async (req, res, next) => {
  try {
    const email = validEmail(req.body?.email), password = String(req.body?.password || '');
    if (!email) return res.status(400).json({ error: 'Alamat email tidak valid.' });
    if (password.length < 10 || password.length > 128) return res.status(400).json({ error: 'Password harus 10-128 karakter.' });
    if (db.users.some(u => u.email === email && u.id !== req.user.id)) return res.status(409).json({ error: 'Email sudah digunakan akun lain.' });
    const passwordHash = await bcrypt.hash(password, 12);
    await createOtp({ email, purpose: 'upgrade', userId: req.user.id, pending: { passwordHash } });
    res.status(202).json({ ok: true, expiresIn: 600, message: 'OTP dikirim ke email.' });
  } catch (e) { next(e); }
});
app.post('/api/auth/email/upgrade/verify', requireNativeAccount, authLimiter, async (req, res, next) => {
  try {
    const email = validEmail(req.body?.email), row = email && consumeOtp(email, 'upgrade', req.body?.otp, req.user.id);
    if (!row) { await saveDb(); return res.status(400).json({ error: 'OTP salah, kedaluwarsa, atau sudah digunakan.' }); }
    if (db.users.some(u => u.email === email && u.id !== req.user.id)) return res.status(409).json({ error: 'Email sudah digunakan akun lain.' });
    req.user.email = email; req.user.emailVerifiedAt = now(); req.user.passwordHash = row.pending?.passwordHash;
    audit(req.user.id, 'user.email.upgrade', req.user.id, email); await saveDb(); res.json({ ok: true, user: accountSummary(req.user) });
  } catch (e) { next(e); }
});
app.post('/api/auth/email/recovery/request', authLimiter, async (req, res, next) => {
  try {
    const email = validEmail(req.body?.email);
    if (!email) return res.status(200).json({ ok: true, message: 'Jika email terdaftar, kode pemulihan akan dikirim.' });
    const user = db.users.find(u => u.email === email && u.emailVerifiedAt && !u.banned);
    if (user) await createOtp({ email, purpose: 'recovery', userId: user.id });
    res.status(200).json({ ok: true, message: 'Jika email terdaftar, kode pemulihan akan dikirim.' });
  } catch (e) { if (e.status === 429) return res.status(429).json({ error: e.message }); next(e); }
});
app.post('/api/auth/email/recovery/complete', authLimiter, async (req, res, next) => {
  try {
    const email = validEmail(req.body?.email), password = String(req.body?.newPassword || '');
    if (password.length < 10 || password.length > 128) return res.status(400).json({ error: 'Password baru harus 10-128 karakter.' });
    const user = db.users.find(u => u.email === email && u.emailVerifiedAt && !u.banned);
    const row = email && user && consumeOtp(email, 'recovery', req.body?.otp, user.id);
    if (!row) { await saveDb(); return res.status(400).json({ error: 'OTP salah, kedaluwarsa, atau tidak dapat digunakan.' }); }
    user.passwordHash = await bcrypt.hash(password, 12); user.passwordChangedAt = now(); user.authVersion = (user.authVersion || 0) + 1; authSessions.revokeAllAuthSessions(db, user.id);
    // Revoke previous native devices; user signs in again with email and password.
    for (const d of db.devices.filter(x => x.userId === user.id && x.active !== false)) { d.active = false; d.revokedAt = now(); }
    db.pushTokens = db.pushTokens.filter(row => row.userId !== user.id);
    for (const bundle of db.e2eeDevices.filter(x => x.userId === user.id && !x.revokedAt)) bundle.revokedAt = now();
    user.nativeToken = crypto.randomBytes(32).toString('hex');
    audit(user.id, 'user.password.recovery', user.id, 'Email OTP'); await saveDb();
    io.in(`user:${user.id}`).disconnectSockets(true); nativeProtocol?.disconnectUser?.(user.id, 'password_recovered');
    res.json({ ok: true, message: 'Password diperbarui. Login kembali untuk menautkan perangkat.' });
  } catch (e) { next(e); }
});
app.get('/api/auth/account', requireUser, (req, res) => res.json({ account: accountSummary(req.user) }));

app.post('/api/auth/register', authLimiter, async (req, res, next) => {
  try {
    if (!db.settings.registrationOpen) return res.status(403).json({ error: 'Pendaftaran sedang ditutup admin.' });
    const username = cleanText(req.body?.username, 24).toLowerCase();
    const displayName = cleanText(req.body?.displayName || req.body?.username, 48);
    const password = String(req.body?.password || '');
    if (!/^[a-z0-9_.-]{3,24}$/.test(username)) return res.status(400).json({ error: 'Username 3-24 karakter: huruf kecil, angka, titik, garis bawah atau tanda hubung.' });
    if (displayName.length < 1) return res.status(400).json({ error: 'Nama tampilan wajib diisi.' });
    if (password.length < 10 || password.length > 128) return res.status(400).json({ error: 'Password harus 10-128 karakter.' });
    if (db.users.some(u => u.username === username)) return res.status(409).json({ error: 'Username sudah dipakai.' });
    const passwordHash = await bcrypt.hash(password, 12);
    // Recheck after async hashing to avoid duplicate usernames on concurrent registrations.
    if (db.users.some(u => u.username === username)) return res.status(409).json({ error: 'Username sudah dipakai.' });
    const user = { id: id('usr_'), username, displayName, bio: '', photoUrl: null, profileColor: null, settings: {}, passwordHash, createdAt: now(), lastSeenAt: now(), banned: false };
    db.users.push(user); audit(user.id, 'user.register', user.id, username); const issued = issueUserSession(user, req, { platform: 'web' }); await saveDb();
    return res.status(201).json({ ...issued, user: safeUser(user) });
  } catch (e) { next(e); }
});

app.post('/api/auth/login', authLimiter, async (req, res, next) => {
  try {
    const username = cleanText(req.body?.username, 24).toLowerCase();
    const password = String(req.body?.password || '');
    const user = db.users.find(u => u.username === username);
    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Username atau password salah.' });
    if (user.banned) return res.status(403).json({ error: 'Akun ditangguhkan oleh admin.' });
    user.lastSeenAt = now(); const issued = issueUserSession(user, req, { platform: 'web' }); await saveDb();
    return res.json({ ...issued, user: safeUser(user) });
  } catch (e) { next(e); }
});

app.post('/api/admin/login', adminLimiter, (req, res) => {
  const username = String(req.body?.username || '');
  const password = String(req.body?.password || '');
  if (!safeCompare(username, ADMIN_USERNAME) || !safeCompare(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: 'Username atau password admin salah.' });
  }
  audit('admin', 'admin.login', username, 'Admin login berhasil');
  saveDb().catch(err => console.error('audit save failed:', err.message));
  return res.json({ token: issueToken({ sub: ADMIN_USERNAME, role: 'admin' }, '8h'), admin: { username: ADMIN_USERNAME } });
});

app.get('/api/me', requireUser, (req, res) => res.json({ user: accountSummary(req.user) }));
app.patch('/api/me', requireUser, async (req, res, next) => {
  try {
    const name = req.body?.displayName === undefined ? req.user.displayName : cleanText(req.body?.displayName, 48);
    const bio = req.body?.bio === undefined ? (req.user.bio || '') : cleanText(req.body?.bio, 160);
    if (!name) return res.status(400).json({ error: 'Nama tampilan tidak boleh kosong.' });
    req.user.displayName = name; req.user.bio = bio;
    if (req.body?.photoUrl !== undefined) req.user.photoUrl = cleanText(req.body.photoUrl, 300) || null;
    if (req.body?.profileColor !== undefined) req.user.profileColor = cleanText(req.body.profileColor, 24) || null;
    if (req.body?.profileBanner !== undefined) req.user.profileBanner = cleanText(req.body.profileBanner, 500) || null;
    if (req.body?.profileEffect !== undefined) { const v = cleanText(req.body.profileEffect, 24); if (!['none','glow','wave','sparkle','gradient'].includes(v)) return res.status(400).json({ error: 'Efek profil tidak dikenal.' }); req.user.profileEffect = v; }
    if (req.body?.avatarDecoration !== undefined) { const v = cleanText(req.body.avatarDecoration, 24); if (!['none','ring','orbit','halo','animated'].includes(v)) return res.status(400).json({ error: 'Dekorasi avatar tidak dikenal.' }); req.user.avatarDecoration = v; }
    if (req.body?.profileTheme !== undefined) { const v = cleanText(req.body.profileTheme, 24); if (!['default','midnight','aurora','ocean','sunset','forest'].includes(v)) return res.status(400).json({ error: 'Tema profil tidak dikenal.' }); req.user.profileTheme = v; }
    if (req.body?.statusEmoji !== undefined) req.user.statusEmoji = cleanText(req.body.statusEmoji, 16);
    await saveDb(); res.json({ user: safeUser(req.user) });
  } catch (e) { next(e); }
});

const linkPreviewCache = new Map();
const linkPreviewLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });
app.get('/api/link-preview', requireUser, linkPreviewLimiter, async (req, res, next) => {
  try {
    const raw = cleanText(req.query.url, 2048);
    if (!raw) return res.status(400).json({ error: 'URL wajib diisi.' });
    const cacheKey = raw;
    const cached = linkPreviewCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return res.json({ preview: cached.value });
    const { url, html } = await fetchPublicHtml(raw);
    const preview = parseOpenGraph(html, url);
    linkPreviewCache.set(cacheKey, { value: preview, expiresAt: Date.now() + 10 * 60 * 1000 });
    if (linkPreviewCache.size > 500) for (const [key, item] of linkPreviewCache) if (item.expiresAt <= Date.now()) linkPreviewCache.delete(key);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.json({ preview });
  } catch (e) { res.status(422).json({ error: e.message || 'Pratinjau tautan tidak tersedia.' }); }
});

app.get('/api/users', requireUser, (req, res) => {
  // Exact ID/username lookup only; do not expose a searchable global user directory.
  const q = cleanText(req.query.q, 100).replace(/^@/, '').toLowerCase();
  if (q.length < 3) return res.status(400).json({ error: 'Masukkan ID atau username lengkap.' });
  const user = db.users.find(u => u.id !== req.user.id && !u.banned &&
    (String(u.id).toLowerCase() === q || String(u.username || '').toLowerCase() === q));
  res.json({ users: user ? [safeUser(user)] : [] });
});

app.get('/api/conversations', requireUser, (req, res) => {
  const conversations = db.conversations.filter(c => c.members.includes(req.user.id))
    .map(c => publicConversation(c, req.user.id))
    .sort((a, b) => (b.lastMessage?.createdAt || b.createdAt).localeCompare(a.lastMessage?.createdAt || a.createdAt));
  res.json({ conversations });
});

app.post('/api/conversations/direct', requireUser, async (req, res, next) => {
  try {
    const targetId = cleanText(req.body?.userId, 100);
    const target = db.users.find(u => u.id === targetId && !u.banned);
    if (!target) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    if (target.id === req.user.id) return res.status(400).json({ error: 'Tidak bisa membuat chat dengan akun sendiri.' });
    let c = db.conversations.find(x => x.type === 'direct' && x.members.length === 2 && x.members.includes(req.user.id) && x.members.includes(target.id));
    if (!c) { c = { id: id('cv_'), type: 'direct', members: [req.user.id, target.id], createdAt: now() }; db.conversations.push(c); await saveDb(); }
    res.json({ conversation: publicConversation(c, req.user.id) });
  } catch (e) { next(e); }
});

// Group invite links: only admins/owners can issue them; each code can expire
// and can be capped/revoked. The raw code is returned only once to its creator.
app.post('/api/groups/:id/invites', requireUser, async (req, res, next) => {
  try {
    const group = db.conversations.find(c => c.id === cleanText(req.params.id, 100) && c.type === 'group' && c.members.includes(req.user.id));
    if (!group) return res.status(404).json({ error: 'Grup tidak ditemukan.' });
    if (group.ownerId !== req.user.id && !(group.admins || []).includes(req.user.id)) return res.status(403).json({ error: 'Hanya admin grup yang dapat membuat tautan undangan.' });
    const code = crypto.randomBytes(18).toString('base64url');
    const hours = Math.max(1, Math.min(720, Number(req.body?.expiresHours || 168)));
    const maxUses = Math.max(0, Math.min(5000, Number(req.body?.maxUses || 0)));
    const row = { id: id('ginv_'), groupId: group.id, codeHash: crypto.createHash('sha256').update(code).digest('hex'), createdBy: req.user.id, createdAt: now(), expiresAt: new Date(Date.now() + hours * 3600000).toISOString(), maxUses, uses: 0, revokedAt: null };
    db.groupInvites.push(row); await saveDb();
    const origin = String(process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, '');
    res.status(201).json({ invite: { code, url: `${origin}/web/#/join/${code}`, expiresAt: row.expiresAt, maxUses } });
  } catch (e) { next(e); }
});
app.post('/api/native/groups/:id/invites', requireNativeAccount, async (req, res, next) => {
  try {
    const group = db.conversations.find(c => c.id === cleanText(req.params.id, 100) && c.type === 'group' && c.members.includes(req.user.id));
    if (!group) return res.status(404).json({ error: 'Grup tidak ditemukan.' });
    if (group.ownerId !== req.user.id && !(group.admins || []).includes(req.user.id)) return res.status(403).json({ error: 'Hanya admin grup yang dapat membuat tautan undangan.' });
    const code = crypto.randomBytes(18).toString('base64url');
    const hours = Math.max(1, Math.min(720, Number(req.body?.expiresHours || 168)));
    const maxUses = Math.max(0, Math.min(5000, Number(req.body?.maxUses || 0)));
    const row = { id: id('ginv_'), groupId: group.id, codeHash: crypto.createHash('sha256').update(code).digest('hex'), createdBy: req.user.id, createdAt: now(), expiresAt: new Date(Date.now() + hours * 3600000).toISOString(), maxUses, uses: 0, revokedAt: null };
    db.groupInvites.push(row); await saveDb();
    const origin = String(process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, '');
    res.status(201).json({ invite: { code, url: `${origin}/web/#/join/${code}`, expiresAt: row.expiresAt, maxUses } });
  } catch (e) { next(e); }
});
app.post('/api/native/group-invites/:code/join', requireNativeAccount, async (req, res, next) => {
  try {
    const code = cleanText(req.params.code, 100), hash = crypto.createHash('sha256').update(code).digest('hex');
    const invite = db.groupInvites.find(x => safeCompare(x.codeHash, hash) && !x.revokedAt && Date.parse(x.expiresAt) > Date.now() && (!x.maxUses || x.uses < x.maxUses));
    const group = invite && db.conversations.find(c => c.id === invite.groupId && c.type === 'group');
    if (!invite || !group) return res.status(404).json({ error: 'Tautan undangan tidak berlaku.' });
    if (!group.members.includes(req.user.id)) { if (group.members.length >= MAX_GROUP_MEMBERS) return res.status(409).json({ error: 'Grup sudah mencapai batas 1.500 anggota.' }); group.members.push(req.user.id); invite.uses += 1; audit(req.user.id, 'group.invite.join.native', group.id, invite.id); await saveDb(); nativeProtocol?.broadcastGroup?.(group); }
    res.json({ ok: true, groupId: group.id });
  } catch (e) { next(e); }
});

app.get('/api/group-invites/:code', requireUser, (req, res) => {
  const code = cleanText(req.params.code, 100), hash = crypto.createHash('sha256').update(code).digest('hex');
  const inv = db.groupInvites.find(x => safeCompare(x.codeHash, hash) && !x.revokedAt && Date.parse(x.expiresAt) > Date.now() && (!x.maxUses || x.uses < x.maxUses));
  const group = inv && db.conversations.find(c => c.id === inv.groupId && c.type === 'group');
  if (!inv || !group) return res.status(404).json({ error: 'Tautan undangan tidak berlaku.' });
  res.json({ group: { id: group.id, name: group.name || 'Grup', description: group.description || '', memberCount: group.members.length }, expiresAt: inv.expiresAt });
});
app.post('/api/group-invites/:code/join', requireUser, async (req, res, next) => {
  try {
    const code = cleanText(req.params.code, 100), hash = crypto.createHash('sha256').update(code).digest('hex');
    const inv = db.groupInvites.find(x => safeCompare(x.codeHash, hash) && !x.revokedAt && Date.parse(x.expiresAt) > Date.now() && (!x.maxUses || x.uses < x.maxUses));
    const group = inv && db.conversations.find(c => c.id === inv.groupId && c.type === 'group');
    if (!inv || !group) return res.status(404).json({ error: 'Tautan undangan tidak berlaku.' });
    if (!group.members.includes(req.user.id)) { if (group.members.length >= MAX_GROUP_MEMBERS) return res.status(409).json({ error: 'Grup sudah mencapai batas 1.500 anggota.' }); group.members.push(req.user.id); inv.uses += 1; audit(req.user.id, 'group.invite.join', group.id, inv.id); await saveDb(); nativeProtocol?.broadcastGroup?.(group); }
    res.json({ ok: true, group: publicConversation(group, req.user.id) });
  } catch (e) { next(e); }
});
app.delete('/api/groups/:id/invites/:inviteId', requireUser, async (req, res, next) => {
  try {
    const group = db.conversations.find(c => c.id === cleanText(req.params.id, 100) && c.type === 'group' && c.members.includes(req.user.id));
    if (!group || (group.ownerId !== req.user.id && !(group.admins || []).includes(req.user.id))) return res.status(403).json({ error: 'Tidak punya izin.' });
    const invite = db.groupInvites.find(x => x.id === cleanText(req.params.inviteId, 100) && x.groupId === group.id);
    if (!invite) return res.status(404).json({ error: 'Undangan tidak ditemukan.' });
    invite.revokedAt = now(); await saveDb(); res.json({ ok: true });
  } catch (e) { next(e); }
});

// E2EE key directory and opaque ciphertext relay. The server stores public key
// material and ciphertext only; it never receives client private keys or plaintext.
function canSeeE2eeBundles(viewerId, ownerId) {
  if (viewerId === ownerId) return true;
  if ((db.contacts || []).some(c => c.ownerId === viewerId && c.contactUserId === ownerId)) return true;
  return (db.conversations || []).some(c => Array.isArray(c.members) && c.members.includes(viewerId) && c.members.includes(ownerId));
}
app.post('/api/e2ee/devices', requireUser, async (req, res, next) => {
  try {
    const bundle = normalizePublicDeviceBundle(req.body);
    if (!bundle) return res.status(400).json({ error: 'Paket kunci publik tidak valid. Private key tidak boleh dikirim ke server.' });
    const prior = db.e2eeDevices.find(x => x.userId === req.user.id && x.deviceId === bundle.deviceId);
    const row = { userId: req.user.id, ...mergePublishedPreKeys(prior, bundle), revokedAt: null };
    if (prior) Object.assign(prior, row); else db.e2eeDevices.push(row);
    audit(req.user.id, 'e2ee.device.publish', bundle.deviceId, 'public key bundle updated');
    await saveDb();
    res.status(201).json({ deviceId: bundle.deviceId, published: true, protocol: bundle.protocol });
  } catch (e) { next(e); }
});
app.get('/api/e2ee/bundles/:userId', requireUser, (req, res) => {
  const ownerId = cleanText(req.params.userId, 100);
  if (!canSeeE2eeBundles(req.user.id, ownerId)) return res.status(404).json({ error: 'Paket kunci tidak tersedia untuk relasi akun ini.' });
  const bundles = db.e2eeDevices.filter(x => x.userId === ownerId && !x.revokedAt).map(({ userId, deviceId, protocol, identityKey, signedPreKey, oneTimePreKeys, publishedAt }) => ({ userId, deviceId, protocol, identityKey, signedPreKey, oneTimePreKeyCount: Array.isArray(oneTimePreKeys) ? oneTimePreKeys.length : 0, publishedAt }));
  res.setHeader('Cache-Control', 'no-store');
  res.json({ bundles, preKeyClaimEndpoint: '/api/e2ee/bundles/:userId/:deviceId/claim' });
});
app.post('/api/e2ee/bundles/:userId/:deviceId/claim', requireUser, async (req, res, next) => {
  try {
    const ownerId = cleanText(req.params.userId, 100);
    if (!canSeeE2eeBundles(req.user.id, ownerId)) return res.status(404).json({ error: 'Paket kunci tidak tersedia untuk relasi akun ini.' });
    const bundle = db.e2eeDevices.find(row => row.userId === ownerId && row.deviceId === cleanText(req.params.deviceId, 120) && !row.revokedAt);
    if (!bundle) return res.status(404).json({ error: 'Perangkat E2EE tidak ditemukan.' });
    const requesterDeviceId = cleanText(req.body?.requesterDeviceId, 120);
    const authorization = authorizePreKeyClaim(db, { requesterUserId: req.user.id, requesterDeviceId, requestId: req.body?.requestId, targetBundle: bundle });
    if (!authorization.ok) return res.status(authorization.status).json({ error: authorization.error });
    const result = claimOneTimePreKey(bundle, { requestId: req.body?.requestId, requesterUserId: req.user.id, requesterDeviceId }, now);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    if (!result.replayed) audit(req.user.id, 'e2ee.prekey.claim', `${ownerId}:${bundle.deviceId}`, 'one-time prekey claimed');
    await saveDb();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ userId: ownerId, deviceId: bundle.deviceId, protocol: bundle.protocol, identityKey: bundle.identityKey, signedPreKey: bundle.signedPreKey, oneTimePreKey: result.oneTimePreKey, replayed: result.replayed, remainingPreKeys: bundle.oneTimePreKeys.length });
  } catch (e) { next(e); }
});
app.delete('/api/e2ee/devices/:deviceId', requireUser, async (req, res, next) => {
  try {
    const row = db.e2eeDevices.find(x => x.userId === req.user.id && x.deviceId === cleanText(req.params.deviceId, 120) && !x.revokedAt);
    if (!row) return res.status(404).json({ error: 'Perangkat E2EE tidak ditemukan.' });
    row.revokedAt = now(); audit(req.user.id, 'e2ee.device.revoke', row.deviceId, 'public bundle revoked'); await saveDb();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.get('/api/conversations/:id/messages', requireUser, (req, res) => {
  const c = findConversationFor(req.user.id, cleanText(req.params.id, 100));
  if (!c) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
  purgeExpiredMessages();
  const after = String(req.query.after || '');
  const before = String(req.query.before || '');
  const limit = Math.max(1, Math.min(200, Number.parseInt(req.query.limit || '100', 10) || 100));
  const rows = db.messages.filter(m => m.conversationId === c.id && !(m.hiddenFor || []).includes(req.user.id) && (!after || m.createdAt > after) && (!before || m.createdAt < before))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-limit);
  res.json({ messages: rows.map(m => {
    const opened = (m.viewOnceOpenedBy || []).includes(req.user.id);
    const isRecipientViewOnceText = !!m.viewOnceText && m.senderId !== req.user.id;
    return { ...m,
      text: (m.encryption || m.encrypted || isRecipientViewOnceText || (m.viewOnce && opened)) ? '' : m.text,
      payload: (m.encryption || m.encrypted || isRecipientViewOnceText) ? null : m.payload,
      presentation: presentationForRecipient(m, req.user.id),
      viewOnceAvailable: isRecipientViewOnceText && !opened,
      viewOnceOpened: isRecipientViewOnceText && opened,
      mine: m.senderId === req.user.id
    };
  }).map(m => messageForClient(m, validVersionCode(req.get('X-RKA-Client-Version')))) });
});

// Scheduled text messages: REST/Web parity with the native scheduler worker.
app.get('/api/scheduled-messages', requireUser, (req, res) => {
  const rows = (db.nativeSchedules || []).filter(x => x.userId === req.user.id && x.status === 'pending')
    .sort((a, b) => Number(a.at) - Number(b.at))
    .map(({ userId, ...row }) => row);
  res.json({ schedules: rows });
});
app.post('/api/conversations/:id/scheduled-messages', requireUser, async (req, res, next) => {
  try {
    const c = findConversationFor(req.user.id, cleanText(req.params.id, 100));
    if (!c) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    const body = cleanText(req.body?.text, Number(db.settings.maxMessageLength || MAX_MESSAGE_LENGTH));
    const at = normalizeScheduledAt(req.body?.scheduledAt);
    if (!body) return res.status(400).json({ error: 'Isi pesan wajib diisi.' });
    if (at === null) return res.status(400).json({ error: 'Jadwal harus 30 detik sampai satu tahun dari sekarang.' });
    if (c.type === 'group' && !featureAllowed('groups')) return res.status(403).json({ error: 'Fitur grup sedang dinonaktifkan.' });
    const isGroup = c.type === 'group';
    const target = isGroup ? c.id : c.members.find(uid => uid !== req.user.id);
    if (!target) return res.status(400).json({ error: 'Tujuan percakapan tidak valid.' });
    let recurrence = null;
    try { recurrence = extendedFeaturePolicy.normalizeRecurrence(req.body?.recurrence, at); }
    catch (e) { return res.status(400).json({ error: e.message }); }
    const row = { id: id('sch_'), userId: req.user.id, to: target, g: isGroup, ch: '', k: 0, body, at, recurrence, createdAt: now(), status: 'pending', source: 'web' };
    (db.nativeSchedules ||= []).push(row);
    await saveDb();
    const { userId, ...safe } = row;
    res.status(201).json({ schedule: safe });
  } catch (e) { next(e); }
});
app.delete('/api/scheduled-messages/:id', requireUser, async (req, res, next) => {
  try {
    const row = (db.nativeSchedules || []).find(x => x.id === cleanText(req.params.id, 100) && x.userId === req.user.id && x.status === 'pending');
    if (!row) return res.status(404).json({ error: 'Jadwal tidak ditemukan atau sudah diproses.' });
    row.status = 'cancelled'; row.cancelledAt = now();
    await saveDb();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Search is scoped to conversations the requester belongs to and excludes encrypted/view-once content.
app.get('/api/messages/search', requireUser, (req, res) => {
  const q = cleanText(req.query.q, 120).toLocaleLowerCase();
  const type = cleanText(req.query.type, 32).toLowerCase();
  const conversationId = cleanText(req.query.conversationId, 100);
  const senderId = cleanText(req.query.senderId, 100);
  const from = req.query.from ? Date.parse(String(req.query.from)) : NaN;
  const to = req.query.to ? Date.parse(String(req.query.to)) : NaN;
  if (q.length < 2 && !type && !conversationId && !senderId && !Number.isFinite(from) && !Number.isFinite(to)) return res.status(400).json({ error: 'Masukkan kata kunci atau filter pencarian.' });
  if ((Number.isFinite(from) && !Number.isFinite(Date.parse(String(req.query.from)))) || (Number.isFinite(to) && !Number.isFinite(Date.parse(String(req.query.to))))) return res.status(400).json({ error: 'Rentang tanggal pencarian tidak valid.' });
  const allowed = new Set(db.conversations.filter(c => c.members.includes(req.user.id)).map(c => c.id));
  if (conversationId && !allowed.has(conversationId)) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
  const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit || '50', 10) || 50));
  const messages = db.messages.filter(m => {
    if (!allowed.has(m.conversationId) || (conversationId && m.conversationId !== conversationId)) return false;
    if (m.deletedForEveryone || (m.hiddenFor || []).includes(req.user.id) || m.encryption || m.viewOnceText || (m.viewOnce && (m.viewOnceOpenedBy || []).includes(req.user.id))) return false;
    if (type && String(m.type || 'text').toLowerCase() !== type && String(m.payload?._rkaType || m.payload?.k || '').toLowerCase() !== type) return false;
    if (senderId && m.senderId !== senderId) return false;
    const stamp = Date.parse(m.createdAt || '') || 0;
    if (Number.isFinite(from) && stamp < from) return false;
    if (Number.isFinite(to) && stamp > to) return false;
    if (!q) return true;
    const media = m.mediaId ? db.media.find(x => x.id === m.mediaId) : null;
    const haystack = [m.text, m.senderName, m.type, media?.originalName, media?.mime, m.payload?.title, m.payload?.description, m.payload?.caption]
      .filter(Boolean).join(' ').toLocaleLowerCase();
    return haystack.includes(q);
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit)
    .map(m => ({ id: m.id, conversationId: m.conversationId, senderId: m.senderId, senderName: m.senderName,
      text: m.text, type: m.type || 'text', messageType: m.payload?._rkaType || m.payload?.k || m.type || 'text',
      mediaId: m.mediaId || null, mediaName: m.mediaId ? (db.media.find(x => x.id === m.mediaId)?.originalName || '') : '',
      createdAt: m.createdAt, replyTo: m.replyTo || null }));
  res.json({ messages, filters: { q, type: type || null, conversationId: conversationId || null, senderId: senderId || null, from: Number.isFinite(from) ? new Date(from).toISOString() : null, to: Number.isFinite(to) ? new Date(to).toISOString() : null } });
});

app.post('/api/conversations/:id/messages', requireUser, async (req, res, next) => {
  try {
    const conversationId = cleanText(req.params.id, 100);
    const c = findConversationFor(req.user.id, conversationId);
    if (!c) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    const messageType = cleanText(req.body?.type || 'text', 32).toLowerCase();
    const encryption = req.body?.encryptedEnvelope ? normalizeCipherEnvelope(req.body.encryptedEnvelope) : null;
    if (req.body?.encryptedEnvelope && !encryption) return res.status(400).json({ error: 'Encrypted envelope tidak valid.' });
    const text = encryption ? '' : cleanText(req.body?.text, Number(db.settings.maxMessageLength || MAX_MESSAGE_LENGTH));
    const mediaId = cleanText(req.body?.mediaId || req.body?.media_id, 100) || null;
    if (!encryption) {
      const checked = validateMessageEnvelope({ type: messageType, text, media_id: mediaId, payload: req.body?.payload, context: req.body?.context });
      if (!checked.ok) return res.status(400).json({ error: checked.error });
    }
    if (!text && !mediaId && !req.body?.payload && !encryption) return res.status(400).json({ error: 'Pesan kosong.' });
    if (encryption && c.members.some(memberId => db.users.find(u => u.id === memberId)?.nativeBot)) return res.status(400).json({ error: 'E2EE tidak mendukung percakapan bot.' });
    if (mediaId) { const media = db.media.find(x => x.id === mediaId && x.ownerId === req.user.id); if (!media) return res.status(404).json({ error: 'Media tidak ditemukan atau bukan milikmu.' }); }
    const effectiveType = messageType === 'rich' ? String(req.body?.payload?._rkaType || req.body?.payload?.k || req.body?.payload?.type || 'rich').toLowerCase() : messageType;
    const embeddedMediaIds = Array.isArray(req.body?.payload?.items) ? req.body.payload.items.map(item => typeof item === 'string' ? item : (item?.mediaId || item?.media_id)).filter(Boolean).map(x => cleanText(x, 100)).slice(0, 20) : [];
    if (['album', 'file_bundle', 'media_gallery', 'sticker_pack_message'].includes(effectiveType) && (!embeddedMediaIds.length || embeddedMediaIds.some(mediaRef => !db.media.some(x => x.id === mediaRef && x.ownerId === req.user.id)))) return res.status(404).json({ error: 'Semua media dalam album/galeri/paket harus terdaftar dan dimiliki akun pengirim.' });
    if (effectiveType === 'carousel_message') {
      const refs = (Array.isArray(req.body?.payload?.cards) ? req.body.payload.cards : []).map(card => card?.mediaId || card?.media_id || card?.imageMediaId || '').filter(Boolean).map(x => cleanText(x, 100));
      if (refs.some(mediaRef => !db.media.some(x => x.id === mediaRef && x.ownerId === req.user.id))) return res.status(404).json({ error: 'Media carousel harus terdaftar dan dimiliki akun pengirim.' });
    }
    const structuredMediaRefs = [];
    if (effectiveType === 'ai_media_collection') for (const item of req.body?.payload?.items || []) structuredMediaRefs.push(item?.mediaId || item?.media_id);
    if (effectiveType === 'ai_reel_collection') for (const item of req.body?.payload?.reels || []) structuredMediaRefs.push(item?.mediaId || item?.videoMediaId, item?.thumbnailMediaId);
    if (effectiveType === 'ai_artifact_card') structuredMediaRefs.push(req.body?.payload?.mediaId || req.body?.payload?.media_id);
    if (effectiveType === 'ai_image_grid') for (const item of req.body?.payload?.items || []) structuredMediaRefs.push(item?.mediaId || item?.media_id);
    if (effectiveType === 'ai_inline_image') structuredMediaRefs.push(req.body?.payload?.mediaId || req.body?.payload?.media_id);
    if (effectiveType === 'event_cover_card') structuredMediaRefs.push(req.body?.payload?.coverMediaId);
    if (effectiveType === 'newsletter_admin_profile_card') structuredMediaRefs.push(req.body?.payload?.avatarMediaId);
    if (['poll', 'poll_creation'].includes(effectiveType)) {
      for (const option of req.body?.payload?.options || req.body?.payload?.opts || []) {
        if (option && typeof option === 'object') structuredMediaRefs.push(option.mediaId || option.media_id);
      }
    }
    if (structuredMediaRefs.some(ref => ref && !db.media.some(x => x.id === cleanText(ref, 100) && x.ownerId === req.user.id))) return res.status(404).json({ error: 'Semua media kartu, polling, dan AI harus terdaftar serta dimiliki akun pengirim.' });
    const linkedId = effectiveType === 'event_response' ? cleanText(req.body?.payload?.eventMessageId, 100) : effectiveType === 'ai_feedback_message' ? cleanText(req.body?.payload?.targetMessageId, 100) : '';
    if (linkedId) {
      const target = db.messages.find(x => x.id === linkedId && x.conversationId === c.id);
      if (!target) return res.status(400).json({ error: 'Pesan target tidak ditemukan di percakapan ini.' });
      const targetType = String(target.messageType || target.type || '').toLowerCase();
      const allowed = effectiveType === 'event_response' ? ['event','event_invitation','scheduled_call_creation'] : ['ai_rich_response','ai_artifact_card','text','rich'];
      if (!allowed.includes(targetType)) return res.status(400).json({ error: 'Tipe pesan target tidak sesuai.' });
    }
    const replyTo = cleanText(req.body?.replyTo, 100) || null;
    if (replyTo && !db.messages.some(x => x.id === replyTo && x.conversationId === c.id)) return res.status(400).json({ error: 'Pesan yang dibalas tidak ditemukan di percakapan ini.' });
    const requestedExpiry = req.body?.expiresIn === undefined ? Number(c.disappearingSeconds || 0) : Number(req.body?.expiresIn || 0);
    const expiresIn = [0, 3600, 86400, 604800, 2592000].includes(requestedExpiry) ? requestedExpiry : 0;
    const viewOnceText = !!req.body?.viewOnceText;
    if (viewOnceText && (messageType !== 'text' || !text || mediaId || encryption)) return res.status(400).json({ error: 'Teks sekali lihat hanya mendukung pesan teks biasa.' });
    const messagePayload = (encryption || viewOnceText) ? null : (req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : null);
    const presentation = encryption ? null : createRichPresentation({ type: effectiveType, text, mediaId, payload: messagePayload });
    const m = { id: id('msg_'), conversationId, senderId: req.user.id, senderName: req.user.displayName, type: messageType, text, mediaId, payload: messagePayload, presentation, encryption, replyTo, forwarded: !!req.body?.forwarded, viewOnce: !!req.body?.viewOnce, viewOnceText, viewOnceOpenedBy: [], hiddenFor: [], reactions: [], editedAt: null, deletedForEveryone: false, expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null, createdAt: now() };
    db.messages.push(m); req.user.lastSeenAt = now(); await saveDb();
    const eventMessage = viewOnceText ? { ...m, text: '', nativeBody: '', payload: null, presentation: presentationForRecipient(m, ''), viewOnceAvailable: true } : m;
    emitConversationMessage(c.id, eventMessage, { mine: false });
    nativeProtocol?.broadcastMessage(m);
    res.status(201).json({ message: { ...m, mine: true } });
  } catch (e) { next(e); }
});


// Interactive rich-message state. Votes/RSVP/form answers are stored separately
// from the message payload so private respondent identities are never broadcast.
db.pollVotes ||= [];
db.eventRsvps ||= [];
db.formResponses ||= [];

function interactionMessageForUser(messageId, userId) {
  const found = messageByIdForUser(cleanText(messageId, 100), userId);
  if (!found || found.message.deletedForEveryone) return null;
  return found;
}
function interactionTypeOf(message) { return resolveRichType(message); }
function interactionCounts(message) {
  const options = Array.isArray(message.payload?.options) ? message.payload.options : (Array.isArray(message.payload?.opts) ? message.payload.opts : []);
  const nativeState = (db.nativeRichStates || []).find(x => x.id === message.id)?.state || {};
  // Both transports may mirror the same user vote in two stores; count each member once.
  const mergedVotes = mergedPollVotes(db, message.id);
  const rows = options.map((option, index) => ({
    index, text: cleanText(typeof option === 'string' ? option : option?.text, 160),
    votes: [...mergedVotes.values()].filter(indexes => indexes.includes(index)).length
  }));
  const totalVoters = mergedVotes.size;
  return { options: rows, totalVoters, totalVotes: rows.reduce((n, x) => n + x.votes, 0),
    closed: !!message.payload?.closed || !!nativeState.closed || (message.payload?.closesAt && Date.parse(message.payload.closesAt) <= Date.now()) };
}
function broadcastNativeRichInteraction(message, conversation) {
  if (!nativeProtocol?.notifyUser || !message || !conversation) return;
  for (const userId of conversation.members || []) {
    const state = nativeStateForMember(db, message, userId);
    nativeProtocol.notifyUser(userId, { t: 'rich', id: message.id, st: state });
  }
}
app.get('/api/messages/:id/interaction', requireUser, (req, res) => {
  const found = interactionMessageForUser(req.params.id, req.user.id);
  if (!found) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
  const m = found.message, p = richPayloadOf(m);
  if (['poll','poll_creation'].includes(interactionTypeOf(m))) {
    const mine = db.pollVotes.find(v => v.messageId === m.id && v.userId === req.user.id);
    const legacyMine = (db.nativeRichStates || []).find(v => v.id === m.id)?.state?.votes?.[req.user.id];
    return res.json({ type: 'poll', ...interactionCounts(m), myVotes: mine?.optionIndexes || legacyMine || [] });
  }
  if (['event','scheduled_call_creation'].includes(interactionTypeOf(m))) {
    const rows = db.eventRsvps.filter(v => v.messageId === m.id);
    return res.json({ type: 'event', counts: {
      going: rows.filter(v => v.status === 'going').length,
      maybe: rows.filter(v => v.status === 'maybe').length,
      declined: rows.filter(v => v.status === 'declined').length
    }, myStatus: rows.find(v => v.userId === req.user.id)?.status || null });
  }
  if (interactionTypeOf(m) === 'form') {
    const mine = db.formResponses.find(v => v.messageId === m.id && v.userId === req.user.id);
    return res.json({ type: 'form', submitted: !!mine, response: mine?.answers || null,
      fields: Array.isArray(p.fields) ? p.fields : [] });
  }
  const rich = publicRichState(db, m, req.user.id);
  if (['quiz','task','task_update','checklist','tasks','rich_card','carousel','interactive','rich_response','buttons_message','list_message','interactive_message','native_flow_message','catalog_message','product_catalog','product','product_variant','product_collection','shop_storefront','order','survey','bot_feedback','reminder'].includes(rich.type)) return res.json(rich);
  return res.status(400).json({ error: 'Pesan ini tidak memiliki interaksi khusus.' });
});

// Unified interactive actions for Web and native clients. All action ids are resolved
// against the message payload on the server; clients never submit executable code.
app.post('/api/messages/:id/actions', requireUser, async (req, res, next) => {
  try {
    const found = interactionMessageForUser(req.params.id, req.user.id);
    if (!found) return res.status(404).json({ error: 'Pesan interaktif tidak ditemukan.' });
    const message = found.message;
    const result = applyRichAction({ db, message, userId: req.user.id, request: req.body || {}, now });
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });
    let replyMessage = null;
    if (result.result?.replyText) {
      replyMessage = { id: id('msg_'), conversationId: message.conversationId, senderId: req.user.id,
        senderName: req.user.displayName, type: 'text', messageType: 'text', text: result.result.replyText, mediaId: null, payload: null, presentation: createRichPresentation({ type: 'text', text: result.result.replyText }),
        replyTo: message.id, forwarded: false, viewOnce: false, viewOnceText: false, viewOnceOpenedBy: [],
        hiddenFor: [], reactions: [], editedAt: null, deletedForEveryone: false, expiresAt: null, createdAt: now() };
      db.messages.push(replyMessage);
    }
    await saveDb();
    const richType = result.type;
    const summary = (() => {
      const st = result.state;
      if (richType === 'quiz') return { participants: Object.keys(st.quizSubmissions || {}).length };
      if (richType === 'study_quiz') return { participants: Object.keys(st.studyQuizResponses || {}).length };
      if (['task','task_update','checklist','tasks'].includes(richType)) return { items: (st.items || []).map(x => ({ ...x })), closed: !!st.closed, done: (st.items || []).filter(x => x.d).length, total: (st.items || []).length };
      if (['rich_card','carousel','interactive','rich_response'].includes(richType)) return { actionCounts: { ...(st.actionCounts || {}) }, selectedCardId: st.selectedCards?.[req.user.id] || null };
      if (['catalog_message','product_catalog','product','product_variant'].includes(richType)) return { orderCount: (st.orders || []).length };
      if (richType === 'order') return { orders: (st.orders || []).map(o => ({ id: o.id, status: o.status, updatedAt: o.updatedAt })) };
      if (richType === 'survey') return { participants: Object.keys(st.surveySubmissions || {}).length };
      if (richType === 'bot_feedback') { const scores = Object.values(st.feedbackSubmissions || {}).map(x => Number(x.score)).filter(x => Number.isInteger(x) && x >= 1 && x <= 5); return { total: scores.length, average: scores.length ? scores.reduce((a,b) => a+b,0)/scores.length : 0 }; }
      if (richType === 'reminder') return { updated: true };
      return {};
    })();
    io.to(message.conversationId).emit('message:interaction', { id: message.id, conversationId: message.conversationId, interactionType: richType, summary });
    broadcastNativeRichInteraction(message, found.conversation);
    if (replyMessage) {
      emitConversationMessage(message.conversationId, replyMessage, { mine: false });
      nativeProtocol?.broadcastMessage(replyMessage);
    }
    res.json({ ok: true, type: richType, ...result.result, summary });
  } catch (e) { next(e); }
});
app.post('/api/messages/:id/poll-votes', requireUser, async (req, res, next) => {
  try {
    const found = interactionMessageForUser(req.params.id, req.user.id);
    if (!found) return res.status(404).json({ error: 'Polling tidak ditemukan.' });
    const m = found.message, p = richPayloadOf(m);
    if (!['poll','poll_creation'].includes(interactionTypeOf(m))) return res.status(400).json({ error: 'Pesan bukan polling.' });
    const counts = interactionCounts(m);
    if (counts.closed) return res.status(409).json({ error: 'Polling sudah ditutup.' });
    const options = Array.isArray(p.options) ? p.options : [];
    const raw = Array.isArray(req.body?.optionIndexes) ? req.body.optionIndexes : [req.body?.optionIndex];
    const selected = [...new Set(raw.map(Number))];
    const max = (p.allowMultiple || p.multi) ? Math.min(options.length, 12) : 1;
    if (!selected.length || selected.length > max || selected.some(i => !Number.isInteger(i) || i < 0 || i >= options.length))
      return res.status(400).json({ error: 'Pilihan polling tidak valid.' });
    if ((m.messageType || m.type) === 'rich') {
      let legacy = (db.nativeRichStates ||= []).find(v => v.id === m.id);
      if (!legacy) { legacy = { id: m.id, state: {} }; db.nativeRichStates.push(legacy); }
      legacy.state.votes ||= {}; legacy.state.votes[req.user.id] = selected; legacy.state.updatedAt = Date.now();
    } else {
      let row = db.pollVotes.find(v => v.messageId === m.id && v.userId === req.user.id);
      if (!row) { row = { id: id('pv_'), messageId: m.id, conversationId: m.conversationId, userId: req.user.id, createdAt: now() }; db.pollVotes.push(row); }
      row.optionIndexes = selected; row.updatedAt = now();
    }
    await saveDb();
    const summary = interactionCounts(m);
    io.to(m.conversationId).emit('message:interaction', { id: m.id, conversationId: m.conversationId, interactionType: 'poll', summary });
    broadcastNativeRichInteraction(m, found.conversation);
    res.json({ ok: true, ...summary, myVotes: selected });
  } catch (e) { next(e); }
});
app.post('/api/messages/:id/poll-close', requireUser, async (req, res, next) => {
  try {
    const found = interactionMessageForUser(req.params.id, req.user.id);
    if (!found) return res.status(404).json({ error: 'Polling tidak ditemukan.' });
    const m = found.message;
    if (!['poll','poll_creation'].includes(interactionTypeOf(m))) return res.status(400).json({ error: 'Pesan bukan polling.' });
    if (m.senderId !== req.user.id) return res.status(403).json({ error: 'Hanya pembuat polling yang dapat menutupnya.' });
    m.payload = { ...(m.payload || {}), closed: true, closedAt: now() };
    await saveDb();
    const summary = interactionCounts(m);
    io.to(m.conversationId).emit('message:interaction', { id: m.id, conversationId: m.conversationId, interactionType: 'poll', summary });
    broadcastNativeRichInteraction(m, found.conversation);
    res.json({ ok: true, ...summary });
  } catch (e) { next(e); }
});
app.post('/api/messages/:id/event-rsvp', requireUser, async (req, res, next) => {
  try {
    const found = interactionMessageForUser(req.params.id, req.user.id);
    if (!found) return res.status(404).json({ error: 'Event tidak ditemukan.' });
    const m = found.message;
    if (!['event','scheduled_call_creation'].includes(interactionTypeOf(m))) return res.status(400).json({ error: 'Pesan bukan event.' });
    if (m.payload?.cancelled || (m.payload?.endsAt && Date.parse(m.payload.endsAt) < Date.now())) return res.status(409).json({ error: 'Event sudah berakhir atau dibatalkan.' });
    const status = cleanText(req.body?.status, 16).toLowerCase();
    if (!['going', 'maybe', 'declined'].includes(status)) return res.status(400).json({ error: 'Status RSVP tidak valid.' });
    let row = db.eventRsvps.find(v => v.messageId === m.id && v.userId === req.user.id);
    if (!row) { row = { id: id('er_'), messageId: m.id, conversationId: m.conversationId, userId: req.user.id, createdAt: now() }; db.eventRsvps.push(row); }
    row.status = status; row.updatedAt = now(); await saveDb();
    const rows = db.eventRsvps.filter(v => v.messageId === m.id);
    const counts = { going: rows.filter(v=>v.status==='going').length, maybe: rows.filter(v=>v.status==='maybe').length, declined: rows.filter(v=>v.status==='declined').length };
    io.to(m.conversationId).emit('message:interaction', { id: m.id, conversationId: m.conversationId, interactionType: 'event', counts });
    broadcastNativeRichInteraction(m, found.conversation);
    res.json({ ok: true, counts, myStatus: status });
  } catch (e) { next(e); }
});
app.post('/api/messages/:id/form-responses', requireUser, async (req, res, next) => {
  try {
    const found = interactionMessageForUser(req.params.id, req.user.id);
    if (!found) return res.status(404).json({ error: 'Formulir tidak ditemukan.' });
    const m = found.message, fields = Array.isArray(m.payload?.fields) ? m.payload.fields.slice(0, 20) : [];
    if (interactionTypeOf(m) !== 'form' || !fields.length) return res.status(400).json({ error: 'Pesan bukan formulir yang dapat diisi.' });
    if (db.formResponses.some(v => v.messageId === m.id && v.userId === req.user.id)) return res.status(409).json({ error: 'Kamu sudah mengirim jawaban formulir ini.' });
    const input = req.body?.answers;
    if (!input || typeof input !== 'object' || Array.isArray(input)) return res.status(400).json({ error: 'Jawaban formulir tidak valid.' });
    const answers = {};
    for (const field of fields) {
      const key = cleanText(field.id || field.name, 64);
      if (!key) continue;
      let value = input[key];
      const label = cleanText(field.label || key, 80);
      if (field.type === 'boolean') {
        const boolValue = value === true || value === 'true';
        if (field.required && !boolValue) return res.status(400).json({ error: `Kolom ${label} harus disetujui.` });
        if (value !== undefined && value !== null && value !== '') answers[key] = boolValue;
        continue;
      }
      if (field.required && (value === undefined || value === null || (Array.isArray(value) ? value.length === 0 : String(value).trim() === ''))) return res.status(400).json({ error: `Kolom ${label} wajib diisi.` });
      if (value === undefined || value === null || value === '') continue;
      if (Array.isArray(value)) value = [...new Set(value.slice(0, 10).map(x => cleanText(x, 200)))];
      else value = cleanText(value, field.type === 'textarea' ? 2000 : 300);
      if (typeof value === 'string' && !value) continue;
      if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return res.status(400).json({ error: `Format email pada ${label} tidak valid.` });
      if (field.type === 'number' && !Number.isFinite(Number(value))) return res.status(400).json({ error: `Nilai angka pada ${label} tidak valid.` });
      if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return res.status(400).json({ error: `Tanggal pada ${label} tidak valid.` });
      if (field.type === 'select' && !(Array.isArray(field.options) && field.options.some(option => String(option) === value))) return res.status(400).json({ error: `Pilihan pada ${label} tidak tersedia.` });
      if (field.type === 'multiple' && (!Array.isArray(value) || value.some(choice => !(Array.isArray(field.options) && field.options.some(option => String(option) === choice))))) return res.status(400).json({ error: `Pilihan pada ${label} tidak tersedia.` });
      answers[key] = value;
    }
    const row = { id: id('fr_'), messageId: m.id, conversationId: m.conversationId, userId: req.user.id, answers, submittedAt: now() };
    db.formResponses.push(row); await saveDb();
    const count = db.formResponses.filter(v => v.messageId === m.id).length;
    io.to(m.conversationId).emit('message:interaction', { id: m.id, conversationId: m.conversationId, interactionType: 'form', responseCount: count });
    broadcastNativeRichInteraction(m, found.conversation);
    res.status(201).json({ ok: true, submitted: true, submittedAt: row.submittedAt });
  } catch (e) { next(e); }
});

function validCoordinates(payload) {
  const latitude = Number(payload?.latitude), longitude = Number(payload?.longitude), accuracy = Number(payload?.accuracy || 0);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100000) return null;
  return { latitude, longitude, accuracy: Math.round(accuracy) };
}
function publicLiveLocation(row) {
  return { id: row.id, conversationId: row.conversationId, ownerId: row.ownerId, latitude: row.latitude, longitude: row.longitude, accuracy: row.accuracy, startedAt: row.startedAt, updatedAt: row.updatedAt, expiresAt: row.expiresAt, active: !!row.active };
}
app.get('/api/conversations/:id/live-locations', requireUser, (req, res) => {
  const c = findConversationFor(req.user.id, cleanText(req.params.id, 100));
  if (!c) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
  const rows = (db.liveLocations || []).filter(x => x.conversationId === c.id && x.active && Date.parse(x.expiresAt) > Date.now());
  res.json({ locations: rows.map(publicLiveLocation) });
});
app.post('/api/conversations/:id/live-locations', requireUser, async (req, res, next) => {
  try {
    const c = findConversationFor(req.user.id, cleanText(req.params.id, 100));
    if (!c) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    const coordinates = validCoordinates(req.body?.payload || req.body);
    if (!coordinates) return res.status(400).json({ error: 'Koordinat lokasi tidak valid.' });
    const requestedMinutes = Number(req.body?.durationMinutes || 60);
    const minutes = Number.isFinite(requestedMinutes) ? Math.max(5, Math.min(480, requestedMinutes)) : 60;
    const startedAt = now(), expiresAt = new Date(Date.now() + minutes * 60000).toISOString();
    const row = { id: id('live_'), conversationId: c.id, ownerId: req.user.id, ...coordinates, startedAt, updatedAt: startedAt, expiresAt, active: true };
    const locationText = `📍 Lokasi langsung\nhttps://maps.google.com/?q=${coordinates.latitude},${coordinates.longitude}`;
    const message = { id: id('msg_'), conversationId: c.id, senderId: req.user.id, senderName: req.user.displayName, type: 'location', messageType: 'location', text: locationText, nativeBody: locationText, nativeK: 0, mediaId: null, payload: { ...coordinates, liveLocationId: row.id, startedAt, expiresAt, active: true }, presentation: createRichPresentation({ type: 'live_location', text: locationText, payload: { ...coordinates, liveLocationId: row.id, startedAt, expiresAt, active: true } }), createdAt: startedAt, updatedAt: startedAt, reactions: [], hiddenFor: [], viewOnceOpenedBy: [] };
    row.messageId = message.id;
    db.liveLocations.push(row); db.messages.push(message); await saveDb();
    emitConversationMessage(c.id, message, { mine: true }); nativeProtocol?.broadcastMessage?.(message);
    res.status(201).json({ location: publicLiveLocation(row), message });
  } catch (e) { next(e); }
});
app.patch('/api/live-locations/:id', requireUser, async (req, res, next) => {
  try {
    const row = (db.liveLocations || []).find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id);
    if (!row || !row.active || Date.parse(row.expiresAt) <= Date.now()) return res.status(404).json({ error: 'Sesi live location tidak aktif atau tidak ditemukan.' });
    if (Date.now() - Date.parse(row.updatedAt) < 2500) return res.status(429).json({ error: 'Pembaruan lokasi terlalu cepat. Coba lagi beberapa detik.' });
    const coordinates = validCoordinates(req.body?.payload || req.body);
    if (!coordinates) return res.status(400).json({ error: 'Koordinat lokasi tidak valid.' });
    Object.assign(row, coordinates, { updatedAt: now() });
    const message = db.messages.find(x => x.id === row.messageId && x.conversationId === row.conversationId);
    if (message) { message.payload = { ...coordinates, liveLocationId: row.id, startedAt: row.startedAt, expiresAt: row.expiresAt, active: true }; message.text = `📍 Lokasi langsung diperbarui\nhttps://maps.google.com/?q=${coordinates.latitude},${coordinates.longitude}`; message.nativeBody = message.text; message.nativeK = 0; message.updatedAt = row.updatedAt; }
    await saveDb(); const data = publicLiveLocation(row);
    io.to(row.conversationId).emit('live-location:update', data);
    if (message) nativeProtocol?.broadcastMessage?.(message);
    res.json({ location: data });
  } catch (e) { next(e); }
});
app.post('/api/live-locations/:id/stop', requireUser, async (req, res, next) => {
  try {
    const row = (db.liveLocations || []).find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id);
    if (!row || !row.active) return res.status(404).json({ error: 'Sesi live location tidak ditemukan.' });
    row.active = false; row.stoppedAt = now();
    const message = db.messages.find(x => x.id === row.messageId);
    if (message?.payload) { message.payload.active = false; message.text = `📍 Live location berakhir\nhttps://maps.google.com/?q=${row.latitude},${row.longitude}`; message.nativeBody = message.text; message.nativeK = 0; message.updatedAt = row.stoppedAt; }
    await saveDb(); const data = publicLiveLocation(row);
    io.to(row.conversationId).emit('live-location:stop', data);
    if (message) nativeProtocol?.broadcastMessage?.(message);
    res.json({ ok: true, location: data });
  } catch (e) { next(e); }
});

// Expire shared locations even if the owner's browser closes without a final request.
const liveLocationExpiryTimer = setInterval(async () => {
  const expired = (db.liveLocations || []).filter(row => row.active && Date.parse(row.expiresAt) <= Date.now());
  if (!expired.length) return;
  for (const row of expired) {
    row.active = false; row.stoppedAt = now();
    const message = db.messages.find(m => m.id === row.messageId);
    if (message?.payload) {
      message.payload.active = false;
      message.text = `📍 Live location kedaluwarsa\nhttps://maps.google.com/?q=${row.latitude},${row.longitude}`;
      message.nativeBody = message.text; message.nativeK = 0; message.updatedAt = row.stoppedAt;
    }
    const snapshot = publicLiveLocation(row);
    io.to(row.conversationId).emit('live-location:stop', snapshot);
    if (message) nativeProtocol?.broadcastMessage?.(message);
  }
  await saveDb().catch(err => console.error('live location expiry save failed:', err.message));
}, 30_000);
liveLocationExpiryTimer.unref?.();

app.delete('/api/messages/:id', requireUser, async (req, res, next) => {
  try {
    const message = db.messages.find(m => m.id === cleanText(req.params.id, 100) && m.senderId === req.user.id);
    if (!message) return res.status(404).json({ error: 'Pesan tidak ditemukan atau bukan milikmu.' });
    message.hiddenFor = Array.isArray(message.hiddenFor) ? message.hiddenFor : [];
    if (!message.hiddenFor.includes(req.user.id)) message.hiddenFor.push(req.user.id);
    await saveDb();
    io.to(message.conversationId).emit('message:hidden', { id: message.id, conversationId: message.conversationId, userId: req.user.id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.get('/api/admin/overview', requireAdmin, (_req, res) => res.json({
  brand: 'R,K,A CHAT', users: db.users.length, emailAccounts: db.users.filter(u => !!u.emailVerifiedAt).length, guestAccounts: db.users.filter(u => !u.emailVerifiedAt && u.nativeProvisioned).length, openReports: db.reports.filter(r => r.status === 'open').length, pendingAppeals: (db.moderationAppeals || []).filter(r => r.status === 'open').length, bannedUsers: db.users.filter(u => u.banned).length,
  conversations: db.conversations.length, messages: db.messages.length, liveLocations: (db.liveLocations || []).filter(x => x.active && Date.parse(x.expiresAt) > Date.now()).length, audits: db.audit.length,
  registrationOpen: !!db.settings.registrationOpen, uptimeSeconds: Math.floor(process.uptime()), nodeVersion: process.version
}));
app.get('/api/admin/users', requireAdmin, (req, res) => {
  const q = cleanText(req.query.q, 60).toLowerCase();
  const users = db.users.filter(u => !q || u.username.includes(q) || u.displayName.toLowerCase().includes(q) || u.id.includes(q))
    .slice(-500).reverse().map(safeUser);
  res.json({ users });
});
app.post('/api/admin/users/:id/ban', requireAdmin, async (req, res, next) => {
  try {
    const u = db.users.find(x => x.id === req.params.id);
    if (!u) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    u.banned = true; audit(`admin:${ADMIN_USERNAME}`, 'user.ban', u.id, u.username); await saveDb();
    io.emit('admin:user-status', { id: u.id, banned: true });
    nativeProtocol?.notifyUserStatus?.(u.id, true);
    res.json({ user: safeUser(u) });
  } catch (e) { next(e); }
});
app.post('/api/admin/users/:id/unban', requireAdmin, async (req, res, next) => {
  try {
    const u = db.users.find(x => x.id === req.params.id);
    if (!u) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    u.banned = false; audit(`admin:${ADMIN_USERNAME}`, 'user.unban', u.id, u.username); await saveDb();
    io.emit('admin:user-status', { id: u.id, banned: false });
    nativeProtocol?.notifyUserStatus?.(u.id, false);
    res.json({ user: safeUser(u) });
  } catch (e) { next(e); }
});
app.delete('/api/admin/users/:id', requireAdmin, async (req, res, next) => {
  try {
    const userId = cleanText(req.params.id, 100);
    const index = db.users.findIndex(u => u.id === userId);
    if (index < 0) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    const [u] = db.users.splice(index, 1);
    const removedConvos = new Set(db.conversations.filter(c => c.members.includes(userId)).map(c => c.id));
    db.conversations = db.conversations.map(c => ({ ...c, members: c.members.filter(x => x !== userId) })).filter(c => c.members.length >= 2);
    db.messages = db.messages.filter(m => m.senderId !== userId && !removedConvos.has(m.conversationId));
    audit(`admin:${ADMIN_USERNAME}`, 'user.delete', userId, u.username); await saveDb();
    nativeProtocol?.notifyUserStatus?.(userId, true, true);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.get('/api/admin/audit', requireAdmin, (_req, res) => res.json({ entries: db.audit.slice(0, 300) }));
app.get('/api/admin/settings', requireAdmin, (_req, res) => res.json({ settings: db.settings }));
app.patch('/api/admin/settings', requireAdmin, async (req, res, next) => {
  try {
    const changes = [];
    if (typeof req.body?.registrationOpen === 'boolean') {
      db.settings.registrationOpen = req.body.registrationOpen;
      changes.push(`registrationOpen=${db.settings.registrationOpen}`);
    }
    if (req.body?.maxMessageLength !== undefined) {
      const n = Number(req.body.maxMessageLength);
      if (!Number.isInteger(n) || n < 100 || n > 10000) return res.status(400).json({ error: 'maxMessageLength harus bilangan bulat 100–10000.' });
      db.settings.maxMessageLength = n; changes.push(`maxMessageLength=${n}`);
    }
    if (req.body?.messageEditMinutes !== undefined) {
      const n = Number(req.body.messageEditMinutes);
      if (!Number.isInteger(n) || n < 1 || n > 120) return res.status(400).json({ error: 'messageEditMinutes harus bilangan bulat 1–120.' });
      db.settings.messageEditMinutes = n; changes.push(`messageEditMinutes=${n}`);
    }
    if (req.body?.statusLifetimeHours !== undefined) {
      const n = Number(req.body.statusLifetimeHours);
      if (!Number.isInteger(n) || n < 1 || n > 168) return res.status(400).json({ error: 'statusLifetimeHours harus bilangan bulat 1–168.' });
      db.settings.statusLifetimeHours = n; changes.push(`statusLifetimeHours=${n}`);
    }
    if (req.body?.features !== undefined) {
      const allowed = ['messages', 'groups', 'media', 'calls', 'statuses', 'bots', 'stickers'];
      if (!req.body.features || typeof req.body.features !== 'object' || Array.isArray(req.body.features)) return res.status(400).json({ error: 'features harus berupa objek boolean.' });
      db.settings.features = db.settings.features || {};
      for (const key of allowed) {
        if (req.body.features[key] !== undefined) {
          if (typeof req.body.features[key] !== 'boolean') return res.status(400).json({ error: `Fitur ${key} harus true/false.` });
          db.settings.features[key] = req.body.features[key];
          changes.push(`features.${key}=${req.body.features[key]}`);
        }
      }
    }
    if (changes.length) audit(`admin:${ADMIN_USERNAME}`, 'settings.update', 'server-config', changes.join(', ').slice(0, 300));
    await saveDb(); res.json({ settings: db.settings });
  } catch (e) { next(e); }
});

app.get('/api/admin/groups', requireAdmin, (_req, res) => {
  const groups = db.conversations.filter(c => c.type === 'group').slice(-500).reverse().map(c => {
    const owner = db.users.find(u => u.id === c.ownerId);
    const activeInvite = (db.groupInvites || []).some(invite => invite.groupId === c.id && !invite.revokedAt && (!invite.expiresAt || Date.parse(invite.expiresAt) > Date.now()));
    return {
      id: c.id, name: c.name || 'Grup', members: Array.isArray(c.members) ? c.members.length : 0,
      ownerId: c.ownerId || '', ownerName: owner?.displayName || owner?.username || '',
      verified: !!c.nativeVerified, ownerVerified: !!owner?.nativeVerified, adminVerified: !!c.nativeVerifiedBy,
      ownerVer: owner?.nativeVerified ? 1 : 0, manualVerify: !!c.nativeVerifiedBy,
      inviteCode: activeInvite ? 'active' : '', inviteUrl: '',
      createdAt: c.createdAt || null
    };
  });
  res.json({ groups });
});
app.delete('/api/admin/groups/:id', requireAdmin, async (req, res, next) => {
  try {
    const groupId = cleanText(req.params.id, 120);
    const group = db.conversations.find(c => c.id === groupId && c.type === 'group');
    if (!group) return res.status(404).json({ error: 'Grup tidak ditemukan.' });
    const snapshot = { id: group.id, name: group.name || 'Grup', members: [...(group.members || [])] };
    if (nativeProtocol?.removeGroupByAdmin) nativeProtocol.removeGroupByAdmin(groupId);
    else {
      db.conversations = db.conversations.filter(c => c.id !== groupId);
      db.messages = db.messages.filter(m => m.conversationId !== groupId);
    }
    audit(`admin:${ADMIN_USERNAME}`, 'group.delete', groupId, `${snapshot.name}; members=${snapshot.members.length}`);
    await saveDb(); res.json({ ok: true, group: snapshot });
  } catch (e) { next(e); }
});

app.get('/admin', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.get('/health', (_req, res) => res.json({ ok: true, brand: 'R,K,A CHAT', timestamp: now() }));

const typingThrottle = createTypingThrottle();
const socketOnlineCounts = new Map();
function relatedPresenceViewers(userId) {
  const viewers = new Set();
  for (const row of db.contacts || []) if (row.ownerId === userId && row.contactUserId !== userId) viewers.add(row.contactUserId);
  for (const conv of db.conversations || []) if (conv.members?.includes(userId)) for (const memberId of conv.members) if (memberId !== userId) viewers.add(memberId);
  for (const channel of db.channels || []) {
    const members = Array.isArray(channel.members) ? channel.members.map(m => typeof m === 'string' ? m : m?.userId) : [];
    if (members.includes(userId) || channel.ownerId === userId || (channel.admins || []).includes(userId)) {
      for (const memberId of members) if (memberId && memberId !== userId) viewers.add(memberId);
    }
  }
  return viewers;
}
function broadcastPresence(userId, online) {
  const actualOnline = !!online || (socketOnlineCounts.get(String(userId)) || 0) > 0;
  const subject = db.users.find(u => u.id === userId);
  if (!subject) return;
  for (const viewerId of relatedPresenceViewers(userId)) {
    const viewer = db.users.find(u => u.id === viewerId);
    if (!viewer || viewer.banned) continue;
    const event = buildPresenceEvent(subject, viewerId, actualOnline, db);
    if (!event) continue;
    io.to(`user:${viewerId}`).emit('presence', { userId, online: event.online, hiddenOnline: event.hiddenOnline, ...(Object.hasOwn(event, 'seen') ? { seen: event.seen } : {}), hiddenSeen: !!event.hiddenSeen });
    nativeProtocol?.notifyUser?.(viewerId, event);
  }
}

io.use((socket, next) => {
  try {
    const token = String(socket.handshake.auth?.token || '');
    const payload = readToken(token);
    if (payload.role !== 'user') return next(new Error('Akun pengguna diperlukan'));
    const user = db.users.find(u => u.id === payload.sub);
    if (!user || user.banned || Number(payload.authVersion || 0) !== Number(user.authVersion || 0)) return next(new Error('Akun tidak aktif'));
    if (payload.sid && !authSessions.findAuthSession(db, user.id, payload.sid)) return next(new Error('Sesi perangkat telah dicabut'));
    if (!payload.sid && payload.deviceId) {
      const registeredDevice = db.devices.find(d => d.userId === user.id && d.deviceId === payload.deviceId);
      if (registeredDevice && registeredDevice.active === false) return next(new Error('Perangkat telah dicabut'));
    }
    socket.data.userId = user.id;
    socket.data.clientVersionCode = validVersionCode(socket.handshake.auth?.clientVersionCode);
    socket.data.sessionId = payload.sid || null;
    next();
  } catch { next(new Error('Sesi tidak valid')); }
});
io.on('connection', socket => {
  socket.join(`user:${socket.data.userId}`);
  if (socket.data.sessionId) socket.join(`session:${socket.data.sessionId}`);
  socketOnlineCounts.set(socket.data.userId, (socketOnlineCounts.get(socket.data.userId) || 0) + 1);
  broadcastPresence(socket.data.userId, true);
  socket.on('disconnect', () => {
    const left = Math.max(0, (socketOnlineCounts.get(socket.data.userId) || 1) - 1);
    if (left) socketOnlineCounts.set(socket.data.userId, left); else socketOnlineCounts.delete(socket.data.userId);
    if (!left) broadcastPresence(socket.data.userId, nativeProtocol?.isNativeUserOnline?.(socket.data.userId) || false);
  });
  socket.on('join', conversationId => {
    const safeId = cleanText(conversationId, 100);
    if (findConversationFor(socket.data.userId, safeId)) socket.join(safeId);
  });
  socket.on('leave', conversationId => socket.leave(cleanText(conversationId, 100)));
  socket.on('workspace:join', data => {
    const workspaceId = cleanText(data?.workspaceId, 100);
    const channelId = cleanText(data?.channelId, 100);
    const workspace = db.workspaces.find(w => w.id === workspaceId && (w.members || []).some(m => m.userId === socket.data.userId));
    const channel = workspace?.channels?.find(c => c.id === channelId);
    if (!workspace || !channel) return;
    if (hasWorkspacePermission(workspace, socket.data.userId, 'viewChannel', channel) && hasWorkspacePermission(workspace, socket.data.userId, 'readMessageHistory', channel)) {
      socket.join(`workspace:${workspaceId}`);
      socket.join(`workspace:${workspaceId}:channel:${channelId}`);
    }
  });
  socket.on('workspace:leave', data => {
    const workspaceId = cleanText(data?.workspaceId, 100);
    const channelId = cleanText(data?.channelId, 100);
    socket.leave(`workspace:${workspaceId}:channel:${channelId}`);
    const prefix = `workspace:${workspaceId}:channel:`;
    if (![...socket.rooms].some(room => room.startsWith(prefix))) socket.leave(`workspace:${workspaceId}`);
  });
  socket.on('typing', data => {
    const senderId = socket.data.userId;
    const conversationId = cleanText(data?.conversationId, 100);
    const c = findConversationFor(senderId, conversationId);
    const sender = db.users.find(u => u.id === senderId);
    const typing = !!data?.typing;
    if (!c || !sender || sender.settings?.typingIndicators === false || !typingThrottle.allow(senderId, c.id, typing)) return;
    for (const recipientId of c.members || []) {
      if (recipientId === senderId || userBlockedEitherWay(senderId, recipientId)) continue;
      const recipient = db.users.find(u => u.id === recipientId);
      if (!canSendTyping(sender, recipient)) continue;
      io.to(`user:${recipientId}`).emit('typing', { conversationId: c.id, userId: senderId, displayName: sender.displayName, typing });
    }
  });
  socket.on('call:signal', data => {
    const callId = cleanText(data?.callId, 100);
    const call = db.calls.find(c => c.id === callId && (c.initiatorId === socket.data.userId || c.members.includes(socket.data.userId)) && ['ringing', 'accepted'].includes(c.state));
    const targetId = cleanText(data?.to, 100);
    const payload = data?.payload;
    if (!call || !targetId || (targetId !== call.initiatorId && !call.members.includes(targetId)) || !payload || typeof payload !== 'object') return;
    try { if (JSON.stringify(payload).length > 100000) return; } catch { return; }
    socket.to(`user:${targetId}`).emit('call:signal', { callId, from: socket.data.userId, payload });
    // If the peer is an Android native socket, bridge the WebRTC offer/answer/ICE
    // into the existing native call frames. All participants remain authenticated.
    if (payload.type === 'offer' || payload.type === 'answer') {
      nativeProtocol?.notifyUser?.(targetId, { t: 'call_sdp', cid: callId, to: targetId, type: payload.type, sdp: String(payload.description?.sdp || '').slice(0, 90000) });
    } else if (payload.type === 'ice' && payload.candidate) {
      nativeProtocol?.notifyUser?.(targetId, { t: 'call_ice', cid: callId, to: targetId, cand: payload.candidate });
    }
  });
  socket.on('call:end', async data => {
    const call = db.calls.find(c => c.id === cleanText(data?.callId, 100) && (c.initiatorId === socket.data.userId || c.members.includes(socket.data.userId)) && ['ringing', 'accepted'].includes(c.state));
    if (!call) return; call.state = 'ended'; call.endedAt = now(); await saveDb().catch(() => {});
    for (const uid of [call.initiatorId, ...call.members]) { io.to(`user:${uid}`).emit('call:ended', { callId: call.id, by: socket.data.userId, endedAt: call.endedAt }); nativeProtocol?.notifyUser?.(uid, { t: 'call_end', to: uid, cid: call.id }); }
  });
});

// -----------------------------------------------------------------------------
// Extended R,K,A CHAT API (v2). REST/Socket.IO and the native Android JSON
// WebSocket endpoint share the same database and media store.
// -----------------------------------------------------------------------------
const MIME_EXT = new Map([
  ['image/jpeg', '.jpg'], ['image/png', '.png'], ['image/webp', '.webp'], ['image/gif', '.gif'],
  ['audio/mpeg', '.mp3'], ['audio/mp4', '.m4a'], ['audio/ogg', '.ogg'], ['audio/webm', '.weba'],
  ['video/mp4', '.mp4'], ['video/webm', '.webm'], ['application/pdf', '.pdf'],
  ['text/plain', '.txt'], ['text/markdown', '.md'], ['text/csv', '.csv'], ['application/json', '.json'], ['application/zip', '.zip'], ['application/msword', '.doc'], ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'], ['application/vnd.ms-excel', '.xls'], ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xlsx'], ['application/vnd.ms-powerpoint', '.ppt'], ['application/vnd.openxmlformats-officedocument.presentationml.presentation', '.pptx'], ['application/octet-stream', '.bin']
]);
function purgeExpiredMessages() {
  const before = db.messages.length;
  const t = Date.now();
  db.messages = db.messages.filter(m => !m.expiresAt || Date.parse(m.expiresAt) > t);
  const sb = db.statuses.length;
  db.statuses = db.statuses.filter(s => Date.parse(s.expiresAt || s.createdAt) > t);
  if (before !== db.messages.length || sb !== db.statuses.length) saveDb().catch(e => console.error('expiry save failed:', e.message));
}
function conversationOr404(req, res, next) {
  const c = findConversationFor(req.user.id, cleanText(req.params.id, 100));
  if (!c) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
  req.conversation = c;
  next();
}

app.get('/api/conversations/:id/preferences', requireUser, conversationOr404, (req, res) => {
  res.json({ preferences: getConversationPreferences(req.user.id, req.conversation.id), theme: req.conversation.theme || 'default', disappearingSeconds: Number(req.conversation.disappearingSeconds || 0) });
});
app.put('/api/conversations/:id/preferences', requireUser, conversationOr404, async (req, res, next) => {
  try {
    const patch = conversationPreferencesPolicy.normalizePatch(req.body || {});
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'Tidak ada preferensi yang dapat diperbarui.' });
    const preferences = setConversationPreferences(req.user.id, req.conversation.id, patch);
    await saveDb();
    res.json({ ok: true, preferences });
  } catch (error) {
    if (error instanceof TypeError) return res.status(400).json({ error: error.message });
    next(error);
  }
});
app.patch('/api/conversations/:id/settings', requireUser, conversationOr404, async (req, res, next) => {
  try {
    const c = req.conversation;
    const body = req.body || {};
    if (body.disappearingSeconds !== undefined) {
      if (c.type === 'group' && c.ownerId !== req.user.id && !(c.admins || []).includes(req.user.id)) return res.status(403).json({ error: 'Hanya admin grup yang dapat mengubah timer pesan.' });
      const seconds = Number(body.disappearingSeconds);
      if (![0, 3600, 86400, 604800, 2592000].includes(seconds)) return res.status(400).json({ error: 'Timer harus 0, 1 jam, 1 hari, 7 hari, atau 30 hari.' });
      c.disappearingSeconds = seconds;
    }
    if (body.theme !== undefined) {
      const patch = conversationPreferencesPolicy.normalizePatch({ theme: body.theme });
      c.theme = patch.theme;
    }
    if (body.disappearingSeconds === undefined && body.theme === undefined) return res.status(400).json({ error: 'Tidak ada pengaturan yang dapat diperbarui.' });
    c.updatedAt = now();
    await saveDb();
    for (const memberId of c.members || []) {
      const payload = publicConversation(c, memberId);
      io.to(`user:${memberId}`).emit('conversation:updated', { conversation: payload });
      nativeProtocol?.notifyUser?.(memberId, { t: 'conversation_updated', c: payload });
    }
    res.json({ ok: true, conversation: publicConversation(c, req.user.id) });
  } catch (error) {
    if (error instanceof TypeError) return res.status(400).json({ error: error.message });
    next(error);
  }
});
function userBlockedEitherWay(a, b) {
  return db.blocks.some(x => (x.ownerId === a && x.blockedUserId === b) || (x.ownerId === b && x.blockedUserId === a));
}
function messageByIdForUser(messageId, userId) {
  const m = db.messages.find(x => x.id === messageId);
  if (!m) return null;
  const c = findConversationFor(userId, m.conversationId);
  return c ? { message: m, conversation: c } : null;
}
function channelMember(ch, userId) { return ch && (ch.visibility === 'public' || (ch.members || []).some(m => m.userId === userId)); }
function channelRole(ch, userId) { return (ch?.members || []).find(m => m.userId === userId)?.role || (ch?.ownerId === userId ? 'owner' : ''); }
function canManageChannel(ch, userId) { return ['owner', 'admin', 'moderator'].includes(channelRole(ch, userId)); }
function cleanIdList(value, max = 100) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(x => cleanText(x, 100)).filter(Boolean))].slice(0, max);
}
function statusPublic(s, viewerId) {
  return { id: s.id, userId: s.userId, username: db.users.find(u => u.id === s.userId)?.username || '', displayName: db.users.find(u => u.id === s.userId)?.displayName || 'Pengguna',
    text: s.text || '', mediaId: s.mediaId || null, color: s.color || '#128C7E', kind: s.kind || 'text',
    music: s.music ? { title: s.music.title || '', artist: s.music.artist || '', url: s.music.url || '', provider: s.music.provider || '' } : null,
    createdAt: s.createdAt, expiresAt: s.expiresAt,
    viewed: (s.views || []).some(v => v.userId === viewerId), views: s.userId === viewerId ? (s.views || []).length : undefined,
    likes: (s.likes || []).length, liked: (s.likes || []).some(v => v.userId === viewerId), mine: s.userId === viewerId,
    audience: s.userId === viewerId ? { mode: s.audience?.mode || 'everyone', allowedUserIds: s.audience?.allowedUserIds || [] } : undefined };
}

// User preferences and extended profile fields.
app.patch('/api/me/settings', requireUser, async (req, res, next) => {
  try {
    const allowed = ['lastSeen', 'readReceipts', 'typingIndicators', 'onlineStatus', 'notificationPreferences', 'autoDownloadMedia', 'theme', 'accentColor', 'wallpaperPreset', 'fontScale', 'mediaAutoDelete'];
    req.user.settings = req.user.settings && typeof req.user.settings === 'object' ? req.user.settings : {};
    for (const key of allowed) {
      if (!Object.prototype.hasOwnProperty.call(req.body || {}, key)) continue;
      if (key === 'lastSeen' || key === 'onlineStatus') {
        const raw = req.body[key];
        if (!(typeof raw === 'boolean' || ['everyone', 'contacts', 'nobody'].includes(String(raw)))) return res.status(400).json({ error: `${key} harus everyone, contacts, atau nobody.` });
        req.user.settings[key] = typeof raw === 'boolean' ? privacyMode(raw) : privacyMode(raw);
      } else if (key === 'typingIndicators' || key === 'readReceipts') {
        if (typeof req.body[key] !== 'boolean') return res.status(400).json({ error: `${key} harus bernilai boolean.` });
        req.user.settings[key] = req.body[key];
      } else if (key === 'notificationPreferences') {
        const value = req.body[key];
        if (!value || typeof value !== 'object' || Array.isArray(value)) return res.status(400).json({ error: 'notificationPreferences harus berupa objek.' });
        const previous = req.user.settings.notificationPreferences || {};
        const next = { ...previous };
        for (const field of ['enabled', 'messages', 'calls', 'reminders', 'showPreview']) {
          if (Object.prototype.hasOwnProperty.call(value, field)) {
            if (typeof value[field] !== 'boolean') return res.status(400).json({ error: `${field} harus bernilai boolean.` });
            next[field] = value[field];
          }
        }
        req.user.settings.notificationPreferences = next;
      } else req.user.settings[key] = req.body[key];
    }
    await saveDb(); res.json({ settings: req.user.settings });
  } catch (e) { next(e); }
});

// Group conversations. Existing direct-conversation endpoints remain backward compatible.
app.post('/api/conversations/group', requireUser, async (req, res, next) => {
  try {
    const name = cleanText(req.body?.name, 80);
    const inviteIds = cleanIdList(req.body?.memberIds, MAX_GROUP_MEMBERS - 1).filter(uid => uid !== req.user.id);
    if (name.length < 1) return res.status(400).json({ error: 'Nama grup wajib diisi.' });
    const valid = inviteIds.filter(uid => db.users.some(u => u.id === uid && !u.banned));
    const members = [...new Set([req.user.id, ...valid])];
    if (members.length < 2) return res.status(400).json({ error: 'Pilih setidaknya satu anggota lain.' });
    const c = { id: id('grp_'), type: 'group', name, description: cleanText(req.body?.description, 500), photoUrl: null, ownerId: req.user.id, admins: [req.user.id], members, createdAt: now() };
    db.conversations.push(c); audit(req.user.id, 'group.create', c.id, name); await saveDb();
    for (const uid of members) io.to(`user:${uid}`).emit('conversation:created', { conversation: publicConversation(c, uid) });
    res.status(201).json({ conversation: publicConversation(c, req.user.id) });
  } catch (e) { next(e); }
});
app.patch('/api/conversations/:id/group', requireUser, conversationOr404, async (req, res, next) => {
  try {
    const c = req.conversation;
    if (c.type !== 'group') return res.status(400).json({ error: 'Percakapan ini bukan grup.' });
    if (c.ownerId !== req.user.id && !(c.admins || []).includes(req.user.id)) return res.status(403).json({ error: 'Hanya admin grup yang dapat mengubah detail.' });
    if (req.body?.name !== undefined) { const n = cleanText(req.body.name, 80); if (!n) return res.status(400).json({ error: 'Nama grup wajib diisi.' }); c.name = n; }
    if (req.body?.description !== undefined) c.description = cleanText(req.body.description, 500);
    if (req.body?.photoUrl !== undefined) c.photoUrl = cleanText(req.body.photoUrl, 300) || null;
    c.updatedAt = now(); await saveDb();
    for (const uid of c.members) io.to(`user:${uid}`).emit('conversation:updated', { conversation: publicConversation(c, uid) });
    res.json({ conversation: publicConversation(c, req.user.id) });
  } catch (e) { next(e); }
});
app.post('/api/conversations/:id/members', requireUser, conversationOr404, async (req, res, next) => {
  try {
    const c = req.conversation;
    if (c.type !== 'group' || (c.ownerId !== req.user.id && !(c.admins || []).includes(req.user.id))) return res.status(403).json({ error: 'Hanya admin grup yang dapat menambah anggota.' });
    const candidates = cleanIdList(req.body?.userIds, MAX_GROUP_MEMBERS).filter(uid => db.users.some(u => u.id === uid && !u.banned));
    const plan = planGroupMemberAdditions(c.members, candidates);
    if (plan.exceedsLimit) return res.status(409).json({ error: `Penambahan melewati batas ${MAX_GROUP_MEMBERS.toLocaleString('id-ID')} anggota.`, remainingSlots: plan.remainingSlots });
    for (const uid of plan.additions) c.members.push(uid);
    await saveDb();
    nativeProtocol?.broadcastGroup(c);
    for (const uid of c.members) io.to(`user:${uid}`).emit('conversation:updated', { conversation: publicConversation(c, uid) });
    res.json({ conversation: publicConversation(c, req.user.id) });
  } catch (e) { next(e); }
});
app.delete('/api/conversations/:id/members/:userId', requireUser, conversationOr404, async (req, res, next) => {
  try {
    const c = req.conversation, targetId = cleanText(req.params.userId, 100);
    if (c.type !== 'group') return res.status(400).json({ error: 'Bukan grup.' });
    const canAdmin = c.ownerId === req.user.id || (c.admins || []).includes(req.user.id);
    if (targetId !== req.user.id && !canAdmin) return res.status(403).json({ error: 'Tidak punya izin menghapus anggota.' });
    if (targetId === c.ownerId && req.user.id !== c.ownerId) return res.status(403).json({ error: 'Pemilik grup tidak bisa dikeluarkan.' });
    c.members = c.members.filter(uid => uid !== targetId); c.admins = (c.admins || []).filter(uid => uid !== targetId);
    await saveDb();
    nativeProtocol?.broadcastGroup(c);
    io.to(`user:${targetId}`).emit('conversation:removed', { id: c.id });
    for (const uid of c.members) io.to(`user:${uid}`).emit('conversation:updated', { conversation: publicConversation(c, uid) });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// View-once text: deliver the body only once to each recipient. This is not
// screenshot-proof; clients must not claim that browser/OS capture is blocked.
app.post('/api/messages/:id/open-once-text', requireUser, async (req, res, next) => {
  try {
    const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
    if (!found || !found.message.viewOnceText) return res.status(404).json({ error: 'Teks sekali lihat tidak ditemukan.' });
    const m = found.message;
    if (m.senderId === req.user.id) return res.status(400).json({ error: 'Pengirim sudah dapat melihat salinan pesannya.' });
    m.viewOnceOpenedBy = Array.isArray(m.viewOnceOpenedBy) ? m.viewOnceOpenedBy : [];
    if (m.viewOnceOpenedBy.includes(req.user.id)) return res.status(410).json({ error: 'Teks ini sudah dibuka dan tidak dapat dibuka lagi.' });
    const text = String(m.text || '');
    if (!text || m.deletedForEveryone) return res.status(410).json({ error: 'Teks sudah tidak tersedia.' });
    m.viewOnceOpenedBy.push(req.user.id);
    await saveDb();
    io.to(m.conversationId).emit('message:view-once-opened', { id: m.id, conversationId: m.conversationId, userId: req.user.id });
    res.json({ text, openedAt: now() });
  } catch (e) { next(e); }
});

// Rich message operations: edit, delete for everyone, reactions, star, forward, read receipts.
app.patch('/api/messages/:id', requireUser, async (req, res, next) => {
  try {
    const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
    if (!found) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
    const m = found.message;
    if (m.senderId !== req.user.id) return res.status(403).json({ error: 'Hanya pengirim yang bisa mengedit pesan.' });
    if (m.deletedForEveryone) return res.status(400).json({ error: 'Pesan sudah dihapus.' });
    const editMs = Math.max(1, Number(db.settings.messageEditMinutes || 15)) * 60 * 1000;
    if (Date.now() - Date.parse(m.createdAt) > editMs) return res.status(403).json({ error: 'Batas waktu edit pesan sudah lewat.' });
    const text = cleanText(req.body?.text, Number(db.settings.maxMessageLength || MAX_MESSAGE_LENGTH));
    if (!text) return res.status(400).json({ error: 'Teks pesan tidak boleh kosong.' });
    if (!m.encryption && !m.encrypted && !m.viewOnce && !m.viewOnceText && typeof m.text === 'string' && m.text) {
      m.revisionCount = Math.max(0, Number(m.revisionCount) || 0) + 1;
      (db.messageEdits ||= []).push({ id: id('medit_'), messageId: m.id, revision: m.revisionCount, text: m.text.slice(0, 10000), editedAt: now(), editorId: req.user.id });
      const history = db.messageEdits.filter(x => x.messageId === m.id).sort((a, b) => b.revision - a.revision);
      const keep = new Set(history.slice(0, 20).map(x => x.id)); db.messageEdits = db.messageEdits.filter(x => x.messageId !== m.id || keep.has(x.id));
    }
    m.text = text; m.editedAt = now(); await saveDb();
    io.to(m.conversationId).emit('message:updated', { ...m });
    nativeProtocol?.broadcastMessage(m);
    res.json({ message: { ...m, mine: true } });
  } catch (e) { next(e); }
});
app.post('/api/messages/:id/delete-for-everyone', requireUser, async (req, res, next) => {
  try {
    const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
    if (!found) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
    const m = found.message;
    if (m.senderId !== req.user.id) return res.status(403).json({ error: 'Hanya pengirim yang bisa menghapus pesan untuk semua.' });
    m.deletedForEveryone = true; m.text = ''; m.mediaId = null; m.payload = null; m.deletedAt = now(); await saveDb();
    io.to(m.conversationId).emit('message:deleted', { id: m.id, conversationId: m.conversationId, forEveryone: true });
    nativeProtocol?.broadcastMessage(m);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.post('/api/messages/:id/reactions', requireUser, async (req, res, next) => {
  try {
    const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
    if (!found) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
    const emoji = cleanText(req.body?.emoji, 16);
    if (!emoji || emoji.length > 8) return res.status(400).json({ error: 'Emoji reaksi tidak valid.' });
    const m = found.message; m.reactions = Array.isArray(m.reactions) ? m.reactions : [];
    const index = m.reactions.findIndex(r => r.userId === req.user.id && (!r.type || r.type === 'emoji'));
    if (index >= 0 && m.reactions[index].emoji === emoji) m.reactions.splice(index, 1);
    else if (index >= 0) m.reactions[index].emoji = emoji;
    else m.reactions.push({ userId: req.user.id, username: req.user.username, emoji, createdAt: now() });
    await saveDb(); io.to(m.conversationId).emit('message:reactions', { id: m.id, conversationId: m.conversationId, reactions: m.reactions });
    nativeProtocol?.broadcastMessage(m);
    res.json({ id: m.id, reactions: m.reactions });
  } catch (e) { next(e); }
});
app.post('/api/messages/:id/sticker-reactions', requireUser, async (req, res, next) => {
  try {
    const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
    if (!found) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
    const m = found.message;
    if (m.deletedForEveryone || m.viewOnce || m.viewOnceText) return res.status(400).json({ error: 'Pesan ini tidak mendukung reaksi stiker.' });
    m.reactions = Array.isArray(m.reactions) ? m.reactions : [];
    const reactionId = cleanText(req.body?.reactionId, 100);
    if (reactionId) {
      const result = removeStickerReaction(m.reactions, reactionId, req.user.id);
      if (!result.ok) return res.status(404).json({ error: 'Reaksi stiker tidak ditemukan atau bukan milik akunmu.' });
      m.reactions = result.reactions;
    } else {
      const mediaId = cleanText(req.body?.mediaId, 100);
      const media = db.media.find(row => row.id === mediaId && row.ownerId === req.user.id && String(row.mime || '').startsWith('image/'));
      const inOwnPack = (db.stickerPacks || []).some(pack => pack.ownerId === req.user.id && Array.isArray(pack.mediaIds) && pack.mediaIds.includes(mediaId));
      if (!media || !inOwnPack) return res.status(400).json({ error: 'Pilih stiker gambar dari paket stiker milik akunmu.' });
      const result = addStickerReaction(m.reactions, { id: id('sreact_'), type: 'sticker', userId: req.user.id, username: req.user.username, mediaId, createdAt: now() });
      if (!result.ok) return res.status(409).json({ error: `Maksimal ${MAX_STICKER_REACTIONS} reaksi stiker per pesan.` });
      m.reactions = result.reactions;
    }
    await saveDb();
    io.to(m.conversationId).emit('message:reactions', { id: m.id, conversationId: m.conversationId, reactions: m.reactions });
    nativeProtocol?.broadcastMessage(m);
    res.json({ id: m.id, reactions: m.reactions, maxStickerReactions: MAX_STICKER_REACTIONS });
  } catch (e) { next(e); }
});

// Private Personal Inbox: notes, HTTPS links, messages and files saved by this account.
app.get('/api/personal-inbox', requireUser, (req, res) => {
  const collection = cleanText(req.query.collection, 40);
  const kind = cleanText(req.query.kind, 16);
  const items = db.personalInboxItems.filter(x => x.userId === req.user.id && (!collection || x.collection === collection) && (!kind || x.kind === kind))
    .sort((a,b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt))).slice(0, 300)
    .map(row => {
      const item = { ...row }; delete item.userId;
      if (row.messageId) {
        const found = messageByIdForUser(row.messageId, req.user.id);
        item.message = found && !found.message.deletedForEveryone && !found.message.encryption && !found.message.viewOnceText
          ? { id: found.message.id, text: found.message.text || '', type: found.message.type || 'text', createdAt: found.message.createdAt, senderName: found.message.senderName } : null;
      }
      if (row.mediaId) { const media = db.media.find(x => x.id === row.mediaId && x.ownerId === req.user.id); item.file = media ? { id: media.id, name: media.originalName, mime: media.mime, size: media.size } : null; }
      return item;
    });
  res.json({ items });
});
app.post('/api/personal-inbox', requireUser, async (req, res, next) => {
  try {
    const input = personalInboxPolicy.normalizeCreate(req.body || {});
    if (input.kind === 'message') {
      const found = messageByIdForUser(input.messageId, req.user.id);
      if (!found || found.message.deletedForEveryone || found.message.encryption || found.message.viewOnceText || found.message.viewOnce) return res.status(404).json({ error: 'Pesan tidak dapat disimpan ke Inbox.' });
    }
    if (input.kind === 'file') {
      const file = db.media.find(x => x.id === input.mediaId && x.ownerId === req.user.id);
      if (!file) return res.status(404).json({ error: 'File tidak ditemukan atau bukan milik akun ini.' });
    }
    if (input.kind === 'link') {
      const host = new URL(input.url).hostname.toLowerCase();
      if (['localhost','127.0.0.1','0.0.0.0','::1'].includes(host) || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return res.status(400).json({ error: 'Alamat lokal atau IP tidak dapat disimpan sebagai tautan Inbox.' });
    }
    const row = { id: id('inbox_'), userId: req.user.id, ...input, done: false, createdAt: now(), updatedAt: now() };
    db.personalInboxItems.push(row); await saveDb();
    io.to(`user:${req.user.id}`).emit('personal-inbox:updated', { id: row.id, action: 'created' });
    const safe = { ...row }; delete safe.userId;
    res.status(201).json({ item: safe });
  } catch (error) { if (error instanceof TypeError) return res.status(400).json({ error: error.message }); next(error); }
});
app.patch('/api/personal-inbox/:id', requireUser, async (req, res, next) => {
  try {
    const row = db.personalInboxItems.find(x => x.id === cleanText(req.params.id, 100) && x.userId === req.user.id);
    if (!row) return res.status(404).json({ error: 'Item Inbox tidak ditemukan.' });
    Object.assign(row, personalInboxPolicy.normalizePatch(req.body || {}), { updatedAt: now() });
    await saveDb(); const safe = { ...row }; delete safe.userId; res.json({ item: safe });
  } catch (error) { if (error instanceof TypeError) return res.status(400).json({ error: error.message }); next(error); }
});
app.delete('/api/personal-inbox/:id', requireUser, async (req, res, next) => {
  try {
    const itemId = cleanText(req.params.id, 100), existed = db.personalInboxItems.some(x => x.id === itemId && x.userId === req.user.id);
    db.personalInboxItems = db.personalInboxItems.filter(x => !(x.id === itemId && x.userId === req.user.id));
    if (!existed) return res.status(404).json({ error: 'Item Inbox tidak ditemukan.' });
    await saveDb(); res.json({ ok: true });
  } catch (error) { next(error); }
});

// Thread replies are isolated from the main timeline and only visible to conversation members.
app.get('/api/messages/:id/thread', requireUser, (req, res) => {
  const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
  if (!found || found.message.deletedForEveryone || found.message.encryption || found.message.viewOnceText) return res.status(404).json({ error: 'Pesan thread tidak ditemukan.' });
  const replies = db.threadReplies.filter(x => x.rootMessageId === found.message.id && !x.deletedAt)
    .sort((a,b) => a.createdAt.localeCompare(b.createdAt)).slice(0, 200)
    .map(x => ({ id: x.id, text: x.text, senderId: x.senderId, senderName: x.senderName, createdAt: x.createdAt, mine: x.senderId === req.user.id }));
  res.json({ root: { id: found.message.id, text: found.message.text || '', senderId: found.message.senderId, senderName: found.message.senderName, createdAt: found.message.createdAt }, replies, replyCount: replies.length });
});
app.post('/api/messages/:id/thread', requireUser, async (req, res, next) => {
  try {
    const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
    if (!found || found.message.deletedForEveryone || found.message.encryption || found.message.viewOnceText || found.message.viewOnce) return res.status(404).json({ error: 'Pesan thread tidak ditemukan atau tidak mendukung thread.' });
    const normalized = threadPolicy.normalizeThreadReply(req.body || {}, cleanText);
    const currentCount = db.threadReplies.filter(x => x.rootMessageId === found.message.id && !x.deletedAt).length;
    if (currentCount >= 500) return res.status(429).json({ error: 'Thread sudah mencapai batas 500 balasan.' });
    const reply = { id: id('thr_'), rootMessageId: found.message.id, conversationId: found.conversation.id, senderId: req.user.id, senderName: req.user.displayName || req.user.username, text: normalized.text, createdAt: now() };
    db.threadReplies.push(reply); await saveDb();
    const event = { ...reply, mine: false };
    for (const memberId of found.conversation.members || []) {
      io.to(`user:${memberId}`).emit('message:thread:reply', { rootMessageId: found.message.id, reply: { ...reply, mine: memberId === req.user.id } });
      if (memberId !== req.user.id) nativeProtocol?.notifyUser?.(memberId, { t: 'thread_reply', cid: found.conversation.id, root: found.message.id, id: reply.id, from: req.user.id, text: reply.text.slice(0, 500) });
    }
    res.status(201).json({ reply: event, replyCount: currentCount + 1 });
  } catch (error) { if (error instanceof TypeError) return res.status(400).json({ error: error.message }); next(error); }
});

// Account-scoped draft synchronization for linked Android/Web clients.
app.get('/api/conversations/:id/draft', requireUser, conversationOr404, (req,res) => {
  const row = db.conversationDrafts.find(x => x.userId === req.user.id && x.conversationId === req.conversation.id);
  res.json({ draft: row ? { text: row.text, replyTo: row.replyTo || null, updatedAt: row.updatedAt } : null });
});
app.put('/api/conversations/:id/draft', requireUser, conversationOr404, async (req,res,next) => {
  try {
    const text = cleanText(req.body?.text, 4000), replyTo = cleanText(req.body?.replyTo, 100) || null;
    if (replyTo && !db.messages.some(x => x.id === replyTo && x.conversationId === req.conversation.id && !x.deletedForEveryone)) return res.status(400).json({ error: 'Pesan balasan draft tidak valid.' });
    let row = db.conversationDrafts.find(x => x.userId === req.user.id && x.conversationId === req.conversation.id);
    if (!text && !replyTo) { db.conversationDrafts = db.conversationDrafts.filter(x => x !== row); await saveDb(); return res.json({ draft: null }); }
    if (!row) { row = { id: id('draft_'), userId: req.user.id, conversationId: req.conversation.id }; db.conversationDrafts.push(row); }
    row.text = text; row.replyTo = replyTo; row.updatedAt = now(); await saveDb(); res.json({ draft: { text: row.text, replyTo: row.replyTo, updatedAt: row.updatedAt } });
  } catch (error) { next(error); }
});
app.delete('/api/conversations/:id/draft', requireUser, conversationOr404, async (req,res,next) => {
  try { db.conversationDrafts = db.conversationDrafts.filter(x => !(x.userId === req.user.id && x.conversationId === req.conversation.id)); await saveDb(); res.json({ ok: true }); }
  catch(error) { next(error); }
});

// Per-message delivery information, scoped to participants and receipt settings.
app.get('/api/messages/:id/info', requireUser, (req,res) => {
  const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
  if (!found) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
  const m = found.message;
  const states = (db.receipts || []).filter(r => r.messageId === m.id).map(r => ({ userId: r.userId, state: r.state, createdAt: r.createdAt }));
  const members = (found.conversation.members || []).filter(userId => userId !== m.senderId).map(userId => {
    const user = db.users.find(x => x.id === userId);
    const readReceipts = user?.settings?.readReceipts !== false;
    const receipt = states.filter(x => x.userId === userId).sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    return { userId, displayName: user?.displayName || user?.username || 'Anggota', state: readReceipts ? (receipt?.state || 'sent') : 'hidden', createdAt: readReceipts ? (receipt?.createdAt || null) : null };
  });
  res.json({ messageId: m.id, sentAt: m.createdAt, members });
});

app.post('/api/messages/:id/star', requireUser, async (req, res, next) => {
  try {
    const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
    if (!found) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
    let row = db.starredMessages.find(s => s.userId === req.user.id && s.messageId === found.message.id);
    if (!row) { row = { id: id('star_'), userId: req.user.id, messageId: found.message.id, conversationId: found.conversation.id, createdAt: now() }; db.starredMessages.push(row); }
    await saveDb();
    const event = { messageId: found.message.id, conversationId: found.conversation.id, starred: true, by: req.user.id };
    io.to(`user:${req.user.id}`).emit('message:starred', event);
    nativeProtocol?.notifyUser?.(req.user.id, { t: 'star_event', mid: found.message.id, cid: found.conversation.id, starred: true });
    res.json({ ok: true, starred: true });
  } catch (e) { next(e); }
});
app.delete('/api/starred/:messageId', requireUser, async (req, res, next) => {
  try {
    const messageId = cleanText(req.params.messageId, 100);
    const existed = db.starredMessages.some(s => s.userId === req.user.id && s.messageId === messageId);
    db.starredMessages = db.starredMessages.filter(s => !(s.userId === req.user.id && s.messageId === messageId));
    await saveDb();
    if (existed) {
      io.to(`user:${req.user.id}`).emit('message:starred', { messageId, starred: false, by: req.user.id });
      nativeProtocol?.notifyUser?.(req.user.id, { t: 'star_event', mid: messageId, starred: false });
    }
    res.json({ ok: true, starred: false });
  }
  catch (e) { next(e); }
});
app.get('/api/starred', requireUser, (req, res) => {
  const items = db.starredMessages.filter(s => s.userId === req.user.id).map(s => ({ ...s, message: db.messages.find(m => m.id === s.messageId) || null }));
  res.json({ items: items.filter(x => x.message) });
});

// Pin endpoints are registered in lib/parity-routes.js so the REST and native event paths share one authorization policy.
app.post('/api/messages/:id/forward', requireUser, async (req, res, next) => {
  try {
    const found = messageByIdForUser(cleanText(req.params.id, 100), req.user.id);
    if (!found) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
    if (found.message.viewOnceText) return res.status(403).json({ error: 'Teks sekali lihat tidak dapat diteruskan.' });
    const targetId = cleanText(req.body?.conversationId, 100), target = findConversationFor(req.user.id, targetId);
    if (!target) return res.status(404).json({ error: 'Percakapan tujuan tidak ditemukan.' });
    const src = found.message;
    if (src.deletedForEveryone || src.viewOnce || src.encryption || src.viewOnceText) return res.status(403).json({ error: 'Pesan terhapus, sekali lihat, atau terenkripsi tidak dapat diteruskan.' });
    let privacy; try { privacy = extendedFeaturePolicy.normalizeForwardPrivacy(req.body?.privacy || {}); } catch (e) { return res.status(400).json({ error: e.message }); }
    const forwarded = { ...src, id: id('msg_'), conversationId: targetId, senderId: req.user.id, senderName: req.user.displayName, presentation: src.encryption ? null : (src.presentation || normalizeRichPresentation(src)), forwarded: privacy.mode === 'attributed', forwardedCopy: privacy.mode === 'copy', originalSenderName: privacy.mode === 'attributed' ? (src.senderName || '') : undefined, originalMessageId: undefined, replyTo: null, reactions: [], hiddenFor: [], viewOnce: false, viewOnceOpenedBy: [], createdAt: now(), editedAt: null };
    if (privacy.includeCaption === false) forwarded.text = '';
    db.messages.push(forwarded); await saveDb(); emitConversationMessage(targetId, forwarded); nativeProtocol?.broadcastMessage(forwarded); res.status(201).json({ message: { ...forwarded, mine: true } });
  } catch (e) { next(e); }
});
app.post('/api/conversations/:id/read', requireUser, conversationOr404, async (req, res, next) => {
  try {
    const c = req.conversation, upto = cleanText(req.body?.uptoMessageId, 100);
    const uptoMsg = upto ? db.messages.find(m => m.id === upto && m.conversationId === c.id) : null;
    const until = uptoMsg ? Date.parse(uptoMsg.createdAt) : Date.now();
    const ids = [];
    const sendReceipts = c.type !== 'direct' || req.user.settings?.readReceipts !== false;
    for (const m of db.messages) {
      if (m.conversationId !== c.id || m.senderId === req.user.id || Date.parse(m.createdAt) > until) continue;
      if (sendReceipts) {
        m.readBy = Array.isArray(m.readBy) ? m.readBy : [];
        if (!m.readBy.includes(req.user.id)) m.readBy.push(req.user.id);
        if (!db.receipts.some(r => r.messageId === m.id && r.userId === req.user.id && r.state === 'read')) db.receipts.push({ id: id('rcpt_'), messageId: m.id, conversationId: c.id, userId: req.user.id, state: 'read', createdAt: now() });
        ids.push(m.id);
      }
    }
    await saveDb();
    if (sendReceipts) io.to(c.id).emit('messages:read', { conversationId: c.id, userId: req.user.id, ids, readAt: now() });
    res.json({ ok: true, count: ids.length, receiptsSent: sendReceipts });
  } catch (e) { next(e); }
});
app.post('/api/conversations/:id/typing', requireUser, conversationOr404, (req, res) => {
  const typing = !!req.body?.typing;
  if (req.user.settings?.typingIndicators === false || !typingThrottle.allow(req.user.id, req.conversation.id, typing)) return res.json({ ok: true, throttled: true });
  let delivered = 0;
  for (const recipientId of req.conversation.members || []) {
    if (recipientId === req.user.id || userBlockedEitherWay(req.user.id, recipientId)) continue;
    const recipient = db.users.find(u => u.id === recipientId);
    if (!canSendTyping(req.user, recipient)) continue;
    io.to(`user:${recipientId}`).emit('typing', { conversationId: req.conversation.id, userId: req.user.id, displayName: req.user.displayName, typing });
    delivered++;
  }
  res.json({ ok: true, delivered });
});

// Contact book, block list, and abuse reports.
app.get('/api/contacts', requireUser, (req, res) => {
  const ids = db.contacts.filter(c => c.ownerId === req.user.id).map(c => c.contactUserId);
  res.json({ contacts: ids.map(uid => db.users.find(u => u.id === uid)).filter(Boolean).map(safeUser) });
});
app.post('/api/contacts', requireUser, async (req, res, next) => {
  try {
    const username = cleanText(req.body?.username, 24).toLowerCase(), targetId = cleanText(req.body?.userId, 100);
    const target = db.users.find(u => (targetId && u.id === targetId) || (username && u.username === username));
    if (!target || target.id === req.user.id) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    if (!db.contacts.some(c => c.ownerId === req.user.id && c.contactUserId === target.id)) db.contacts.push({ id: id('ct_'), ownerId: req.user.id, contactUserId: target.id, createdAt: now() });
    await saveDb(); res.status(201).json({ contact: safeUser(target) });
  } catch (e) { next(e); }
});
app.delete('/api/contacts/:userId', requireUser, async (req, res, next) => {
  try { db.contacts = db.contacts.filter(c => !(c.ownerId === req.user.id && c.contactUserId === cleanText(req.params.userId, 100))); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); }
});
app.get('/api/blocks', requireUser, (req, res) => res.json({ users: db.blocks.filter(b => b.ownerId === req.user.id).map(b => db.users.find(u => u.id === b.blockedUserId)).filter(Boolean).map(safeUser) }));
app.post('/api/blocks/:userId', requireUser, async (req, res, next) => {
  try { const targetId = cleanText(req.params.userId, 100); if (targetId === req.user.id || !db.users.some(u => u.id === targetId)) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' }); if (!db.blocks.some(b => b.ownerId === req.user.id && b.blockedUserId === targetId)) db.blocks.push({ id: id('blk_'), ownerId: req.user.id, blockedUserId: targetId, createdAt: now() }); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); }
});
app.delete('/api/blocks/:userId', requireUser, async (req, res, next) => {
  try { db.blocks = db.blocks.filter(b => !(b.ownerId === req.user.id && b.blockedUserId === cleanText(req.params.userId, 100))); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); }
});
app.post('/api/reports', requireUser, async (req, res, next) => {
  try {
    const targetUserId = cleanText(req.body?.targetUserId, 100), messageId = cleanText(req.body?.messageId, 100) || null;
    const reason = cleanText(req.body?.reason, 500);
    const category = cleanText(req.body?.category || 'other', 32).toLowerCase();
    const allowedCategories = ['scam','fake','impersonation','spam','harassment','suspicious_link','illegal_content','other'];
    if (!allowedCategories.includes(category)) return res.status(400).json({ error: 'Kategori laporan tidak valid.' });
    if (!db.users.some(u => u.id === targetUserId) || targetUserId === req.user.id) return res.status(400).json({ error: 'Target laporan tidak valid.' });
    if (messageId) {
      const found = messageByIdForUser(messageId, req.user.id);
      if (!found || found.message.senderId !== targetUserId) return res.status(404).json({ error: 'Bukti pesan tidak ditemukan atau bukan dikirim oleh akun yang dilaporkan.' });
    }
    if (!reason) return res.status(400).json({ error: 'Alasan laporan wajib diisi.' });
    const evidence = messageId ? db.messages.find(m => m.id === messageId) : null;
    const report = { id: id('rep_'), reporterId: req.user.id, targetUserId, messageId, category, reason, evidenceText: evidence ? cleanText(evidence.text || evidence.nativeBody || '', 1000) : cleanText(req.body?.evidenceText, 1000), priority: ['scam','impersonation','illegal_content','suspicious_link'].includes(category) ? 'high' : 'normal', status: 'open', createdAt: now(), dueAt: new Date(Date.now() + (['scam','impersonation','illegal_content','suspicious_link'].includes(category) ? 30 : 24 * 60) * 60000).toISOString() }; db.reports.push(report); audit(req.user.id, 'report.create', targetUserId, reason); await saveDb(); res.status(201).json({ reportId: report.id });
  } catch (e) { next(e); }
});

// Resumable chunk upload. Sessions are owner-scoped and chunks are accepted in order.
const UPLOAD_TMP_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true, mode: 0o700 });
const RESUMABLE_CHUNK_BYTES = resumableUploadPolicy.CHUNK_BYTES;
app.post('/api/media/uploads/init', requireUser, async (req,res,next) => {
  try {
    const normalized = resumableUploadPolicy.normalizeInit(req.body || {}, MAX_UPLOAD_BYTES);
    const allowed = MIME_EXT.has(normalized.mime);
    if (!allowed) return res.status(415).json({ error: 'Format file belum diizinkan untuk upload.' });
    if (normalized.requestedMediaId) {
      const existingMedia = db.media.find(m => m.id === normalized.requestedMediaId);
      if (existingMedia) {
        if (existingMedia.ownerId !== req.user.id) return res.status(409).json({ error: 'ID media sudah digunakan.' });
        return res.json({ completed: true, media: { id: existingMedia.id, originalName: existingMedia.originalName, mime: existingMedia.mime, size: existingMedia.size, url: `/api/media/${existingMedia.id}` } });
      }
      const existingUpload = db.mediaUploads.find(u => u.ownerId === req.user.id && u.requestedMediaId === normalized.requestedMediaId && u.state === 'uploading');
      if (existingUpload) {
        if (existingUpload.totalBytes !== normalized.totalBytes || existingUpload.mime !== normalized.mime || existingUpload.fileName !== normalized.fileName) return res.status(409).json({ error: 'ID media sedang dipakai untuk file berbeda.' });
        return res.json({ upload: { id: existingUpload.id, chunkBytes: existingUpload.chunkBytes, totalChunks: existingUpload.totalChunks, nextIndex: existingUpload.received.length, expiresAt: existingUpload.expiresAt } });
      }
    }
    const uploadId = id('upl_');
    const row = { id: uploadId, ownerId: req.user.id, ...normalized, received: [], createdAt: now(), expiresAt: new Date(Date.now() + 24*60*60*1000).toISOString(), state: 'uploading' };
    db.mediaUploads.push(row); await saveDb();
    res.status(201).json({ upload: { id: row.id, chunkBytes: row.chunkBytes, totalChunks: row.totalChunks, nextIndex: 0, expiresAt: row.expiresAt } });
  } catch (error) { if (error instanceof TypeError) return res.status(400).json({ error: error.message }); next(error); }
});
app.put('/api/media/uploads/:id/chunks/:index', requireUser, express.raw({ type: 'application/octet-stream', limit: RESUMABLE_CHUNK_BYTES }), async (req,res,next) => {
  try {
    const row = db.mediaUploads.find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id && x.state === 'uploading');
    if (!row || Date.parse(row.expiresAt) <= Date.now()) return res.status(404).json({ error: 'Sesi upload tidak ditemukan atau kedaluwarsa.' });
    const index = Number(req.params.index), expected = resumableUploadPolicy.expectedChunkSize(row, index);
    if (expected < 1) return res.status(400).json({ error: 'Indeks chunk tidak valid.' });
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!body.length || body.length !== expected) return res.status(400).json({ error: `Ukuran chunk harus tepat ${expected} byte.` });
    const nextIndex = row.received.length;
    if (index > nextIndex) return res.status(409).json({ error: `Chunk tidak berurutan. Chunk berikutnya: ${nextIndex}.` });
    const sessionDir = path.join(UPLOAD_TMP_DIR, row.id); await fs.promises.mkdir(sessionDir, { recursive: true, mode: 0o700 });
    const partPath = path.join(sessionDir, `${String(index).padStart(6,'0')}.part`);
    if (index < nextIndex) {
      const previous = await fs.promises.readFile(partPath).catch(() => null);
      if (!previous || !previous.equals(body)) return res.status(409).json({ error: 'Retry chunk berbeda dari data yang sudah diterima.' });
    } else {
      try { await fs.promises.writeFile(partPath, body, { mode: 0o600, flag: 'wx' }); }
      catch (writeError) {
        if (writeError.code !== 'EEXIST') throw writeError;
        const recovered = await fs.promises.readFile(partPath);
        if (!recovered.equals(body)) return res.status(409).json({ error: 'Chunk tersimpan dengan isi berbeda; batalkan upload dan mulai ulang.' });
      }
      row.received.push({ index, size: body.length });
    }
    row.updatedAt = now(); await saveDb();
    res.json({ ok: true, receivedChunks: row.received.length, totalChunks: row.totalChunks, nextIndex: row.received.length });
  } catch (error) { next(error); }
});
app.post('/api/media/uploads/:id/complete', requireUser, async (req,res,next) => {
  try {
    const row = db.mediaUploads.find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id && x.state === 'uploading');
    if (!row || Date.parse(row.expiresAt) <= Date.now()) return res.status(404).json({ error: 'Sesi upload tidak ditemukan atau kedaluwarsa.' });
    if (row.received.length !== row.totalChunks || row.received.some((chunk,index) => chunk.index !== index)) return res.status(409).json({ error: 'Upload belum lengkap.' });
    const sessionDir = path.join(UPLOAD_TMP_DIR, row.id), buffers = [];
    for (let index=0; index<row.totalChunks; index++) buffers.push(await fs.promises.readFile(path.join(sessionDir, `${String(index).padStart(6,'0')}.part`)));
    const data = Buffer.concat(buffers);
    if (data.length !== row.totalBytes) return res.status(409).json({ error: 'Ukuran gabungan chunk tidak sesuai dengan ukuran awal.' });
    const ext = MIME_EXT.get(row.mime); if (!ext) return res.status(415).json({ error: 'Format file tidak diizinkan.' });
    const mediaId = row.requestedMediaId || id('med_'), diskName = `${crypto.randomUUID()}${ext}`;
    if (db.media.some(m => m.id === mediaId)) return res.status(409).json({ error: 'ID media sudah selesai dipakai.' });
    await fs.promises.writeFile(path.join(MEDIA_DIR, diskName), data, { flag: 'wx', mode: 0o600 });
    const media = { id: mediaId, ownerId: req.user.id, originalName: row.fileName, mime: row.mime, size: data.length, diskName, createdAt: now(), uploadSessionId: row.id };
    db.media.push(media); row.state = 'completed'; row.completedAt = now(); await saveDb();
    await fs.promises.rm(sessionDir, { recursive: true, force: true });
    res.status(201).json({ media: { id: media.id, originalName: media.originalName, mime: media.mime, size: media.size, url: `/api/media/${media.id}`, createdAt: media.createdAt } });
  } catch (error) { next(error); }
});
app.delete('/api/media/uploads/:id', requireUser, async (req,res,next) => {
  try { const row=db.mediaUploads.find(x=>x.id===cleanText(req.params.id,100)&&x.ownerId===req.user.id&&x.state==='uploading'); if(!row)return res.status(404).json({error:'Sesi upload tidak ditemukan.'}); row.state='cancelled'; row.cancelledAt=now(); await saveDb(); await fs.promises.rm(path.join(UPLOAD_TMP_DIR,row.id),{recursive:true,force:true}); res.json({ok:true}); }
  catch(error){next(error);}
});

// Media uploads. Clients POST raw bytes as application/octet-stream and pass X-File-Name and X-Content-Type.
app.post('/api/media/upload', requireUser, express.raw({ type: 'application/octet-stream', limit: MAX_UPLOAD_BYTES }), async (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Body file kosong. Gunakan Content-Type: application/octet-stream.' });
    if (req.body.length > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'File melebihi batas ukuran.' });
    const mime = cleanText(req.headers['x-content-type'] || 'application/octet-stream', 100).toLowerCase();
    const ext = MIME_EXT.get(mime); if (!ext) return res.status(415).json({ error: 'Format file tidak diizinkan.' });
    const originalName = path.basename(cleanText(decodeURIComponent(String(req.headers['x-file-name'] || 'file')).replace(/\+/g, ' '), 140)).replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120) || 'file';
    const mediaId = row.requestedMediaId || id('med_'), diskName = `${crypto.randomUUID()}${ext}`;
    if (db.media.some(m => m.id === mediaId)) return res.status(409).json({ error: 'ID media sudah selesai dipakai.' });
    const dest = path.join(MEDIA_DIR, diskName);
    await fs.promises.writeFile(dest, req.body, { flag: 'wx', mode: 0o600 });
    const row = { id: mediaId, ownerId: req.user.id, originalName, mime, size: req.body.length, diskName, createdAt: now() };
    db.media.push(row); await saveDb();
    res.status(201).json({ media: { id: row.id, originalName, mime, size: row.size, url: `/api/media/${row.id}`, createdAt: row.createdAt } });
  } catch (e) { next(e); }
});
app.get('/api/media/:id', requireUser, async (req, res, next) => {
  try {
    const m = db.media.find(x => x.id === cleanText(req.params.id, 100));
    if (!m) return res.status(404).json({ error: 'Media tidak ditemukan.' });
    const shared = db.messages.some(msg => {
      if (!findConversationFor(req.user.id, msg.conversationId) || (msg.hiddenFor || []).includes(req.user.id) || msg.deletedForEveryone) return false;
      if (msg.mediaId === m.id) return !(msg.viewOnce && (msg.viewOnceOpenedBy || []).includes(req.user.id));
      const type = interactionTypeOf(msg), payload = richPayloadOf(msg);
      return ['album','file_bundle'].includes(type) && Array.isArray(payload.items) && payload.items.some(item => (typeof item === 'string' ? item : (item?.mediaId || item?.media_id)) === m.id);
    });
    const sharedAsStickerReaction = db.messages.some(msg => Array.isArray(msg.reactions) && msg.reactions.some(reaction => reaction.type === 'sticker' && reaction.mediaId === m.id) && findConversationFor(req.user.id, msg.conversationId));
    const sharedInStickerPack = extendedFeaturePolicy.hasStickerPackAccess(db, req.user.id, m.id);
    const sharedInStatus = db.statuses.some(st => st.mediaId === m.id && Date.parse(st.expiresAt) > Date.now() && canViewStory(req.user.id, st, db, userBlockedEitherWay));
    if (m.ownerId !== req.user.id && !shared && !sharedAsStickerReaction && !sharedInStickerPack && !sharedInStatus) return res.status(403).json({ error: 'Tidak punya izin melihat media ini.' });
    res.setHeader('Content-Type', m.mime); res.setHeader('Content-Length', String(m.size)); res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(m.originalName)}`); res.setHeader('X-Content-Type-Options', 'nosniff');
    fs.createReadStream(path.join(MEDIA_DIR, m.diskName)).on('error', next).pipe(res);
  } catch (e) { next(e); }
});

// 24-hour status/story feature.
app.get('/api/statuses', requireUser, (_req, res) => {
  purgeExpiredMessages();
  const rows = db.statuses.filter(s => Date.parse(s.expiresAt) > Date.now() && canViewStory(_req.user.id, s, db, userBlockedEitherWay)).map(s => statusPublic(s, _req.user.id));
  res.json({ statuses: rows });
});
app.post('/api/statuses', requireUser, async (req, res, next) => {
  try {
    const text = cleanText(req.body?.text, 700), mediaId = cleanText(req.body?.mediaId, 100) || null;
    if (!text && !mediaId) return res.status(400).json({ error: 'Status harus memiliki teks atau media.' });
    const media = mediaId ? db.media.find(m => m.id === mediaId && m.ownerId === req.user.id) : null;
    if (mediaId && (!media || !(String(media.mime || '').startsWith('image/') || String(media.mime || '').startsWith('video/')))) return res.status(404).json({ error: 'Media status tidak ditemukan atau formatnya tidak didukung.' });
    const detectedKind = media ? (String(media.mime || '').startsWith('video/') ? 'video' : 'image') : 'text';
    const requestedKind = cleanText(req.body?.kind || detectedKind, 20).toLowerCase();
    if (media && requestedKind !== detectedKind) return res.status(400).json({ error: 'Jenis media status tidak sesuai dengan file yang diunggah.' });
    if (!media && requestedKind !== 'text') return res.status(400).json({ error: 'Status teks harus menggunakan jenis text.' });
    const musicTitle = cleanText(req.body?.musicTitle, 100), musicArtist = cleanText(req.body?.musicArtist, 100);
    const musicUrlRaw = cleanText(req.body?.musicUrl, 500);
    let music = null;
    if (musicTitle || musicArtist || musicUrlRaw) {
      let musicUrl = '';
      try {
        const u = new URL(musicUrlRaw);
        const allowedHosts = ['music.apple.com', 'open.spotify.com', 'music.youtube.com', 'youtu.be', 'youtube.com'];
        if (u.protocol === 'https:' && allowedHosts.some(h => u.hostname === h || u.hostname.endsWith('.' + h))) musicUrl = u.toString();
      } catch {}
      if (!musicTitle || !musicArtist || !musicUrl) return res.status(400).json({ error: 'Info lagu wajib berisi judul, artis, dan tautan HTTPS dari layanan musik yang didukung.' });
      music = { title: musicTitle, artist: musicArtist, url: musicUrl, provider: new URL(musicUrl).hostname };
    }
    const audience = normalizeStoryAudience(req.body?.audience, req.body?.audienceUserIds);
    if (audience.mode === 'selected') {
      const known = new Set(db.users.map(user => user.id));
      audience.allowedUserIds = audience.allowedUserIds.filter(userId => known.has(userId) && userId !== req.user.id);
    }
    const s = { id: id('sts_'), userId: req.user.id, text, mediaId, color: cleanText(req.body?.color || '#128C7E', 24), kind: detectedKind, nativeK: detectedKind === 'video' ? 3 : detectedKind === 'image' ? 1 : 0, music, audience, views: [], likes: [], createdAt: now(), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() };
    db.statuses.push(s); await saveDb(); io.emit('status:new', statusPublic(s, req.user.id)); nativeProtocol?.broadcastStatus(s); res.status(201).json({ status: statusPublic(s, req.user.id) });
  } catch (e) { next(e); }
});
app.delete('/api/statuses/:id', requireUser, async (req, res, next) => {
  try { const i = db.statuses.findIndex(s => s.id === cleanText(req.params.id, 100) && (s.userId || s.author) === req.user.id); if (i < 0) return res.status(404).json({ error: 'Status tidak ditemukan.' }); const [removed] = db.statuses.splice(i, 1); await saveDb(); nativeProtocol?.broadcastStatus(removed, true); res.json({ ok: true }); }
  catch (e) { next(e); }
});
app.post('/api/statuses/:id/view', requireUser, async (req, res, next) => {
  try {
    const s = db.statuses.find(x => x.id === cleanText(req.params.id, 100) && Date.parse(x.expiresAt) > Date.now());
    if (!s || !canViewStory(req.user.id, s, db, userBlockedEitherWay)) return res.status(404).json({ error: 'Status tidak tersedia.' });
    let created = false;
    if (s.userId !== req.user.id) { s.views = s.views || []; if (!s.views.some(v => v.userId === req.user.id)) { const view = { userId: req.user.id, createdAt: now() }; s.views.push(view); created = true; await saveDb(); io.to(`user:${s.userId}`).emit('status:view', { statusId: s.id, userId: req.user.id, viewedAt: view.createdAt }); nativeProtocol?.notifyUser?.(s.userId, { t: 'status_view', id: s.id, from: req.user.id, at: view.createdAt }); } }
    res.json({ ok: true, created });
  } catch (e) { next(e); }
});
app.post('/api/statuses/:id/like', requireUser, async (req, res, next) => {
  try {
    const s = db.statuses.find(x => x.id === cleanText(req.params.id, 100) && Date.parse(x.expiresAt) > Date.now());
    if (!s || !canViewStory(req.user.id, s, db, userBlockedEitherWay)) return res.status(404).json({ error: 'Status tidak tersedia.' });
    s.likes = s.likes || []; const i = s.likes.findIndex(x => x.userId === req.user.id);
    if (i >= 0) s.likes.splice(i, 1); else s.likes.push({ userId: req.user.id, createdAt: now() });
    await saveDb(); const event = { statusId: s.id, userId: req.user.id, liked: i < 0 };
    io.to(`user:${s.userId}`).emit('status:like', event); nativeProtocol?.notifyUser?.(s.userId, { t: 'status_like', id: s.id, from: req.user.id, on: i < 0 });
    res.json({ ok: true, liked: i < 0 });
  } catch (e) { next(e); }
});
app.post('/api/statuses/:id/replies', requireUser, async (req, res, next) => {
  try {
    const story = db.statuses.find(x => x.id === cleanText(req.params.id, 100) && Date.parse(x.expiresAt) > Date.now());
    if (!story || !canViewStory(req.user.id, story, db, userBlockedEitherWay)) return res.status(404).json({ error: 'Status tidak tersedia.' });
    if (story.userId === req.user.id) return res.status(400).json({ error: 'Kamu tidak dapat membalas status sendiri.' });
    const text = cleanText(req.body?.text, 500); if (!text) return res.status(400).json({ error: 'Balasan tidak boleh kosong.' });
    let conversation = db.conversations.find(c => c.type !== 'group' && c.members?.length === 2 && c.members.includes(req.user.id) && c.members.includes(story.userId));
    if (!conversation) {
      const directId = 'dm_' + crypto.createHash('sha256').update([req.user.id, story.userId].sort().join(':')).digest('hex').slice(0, 24);
      conversation = { id: directId, type: 'direct', members: [req.user.id, story.userId], createdAt: now(), native: true };
      db.conversations.push(conversation);
    }
    const message = { id: id('msg_'), conversationId: conversation.id, senderId: req.user.id, senderName: req.user.displayName || req.user.username || '',
      text, nativeBody: text, type: 'story_reply', messageType: 'story_reply', payload: { _rkaType: 'story_reply', storyId: story.id, storyOwnerId: story.userId, storyText: String(story.text || '').slice(0, 280), storyMediaId: story.mediaId || null, storyKind: story.kind || 'text' },
      presentation: createRichPresentation({ type: 'story_reply', text, payload: { _rkaType: 'story_reply', storyId: story.id, storyOwnerId: story.userId, storyText: String(story.text || '').slice(0, 280), storyMediaId: story.mediaId || null, storyKind: story.kind || 'text' } }), mediaId: null, replyTo: null, reactions: [], hiddenFor: [], deletedForEveryone: false, editedAt: null, createdAt: now(), updatedAt: now(), native: true, nativeK: 7, nativeTs: Date.now(), nativeUpdatedAt: Date.now(), nativeStatus: 1 };
    db.messages.push(message); await saveDb(); emitConversationMessage(conversation.id, message, { mine: false }); nativeProtocol?.broadcastMessage?.(message);
    io.to(`user:${story.userId}`).emit('status:reply', { statusId: story.id, messageId: message.id, from: req.user.id });
    res.status(201).json({ ok: true, messageId: message.id, conversationId: conversation.id });
  } catch (e) { next(e); }
});
app.get('/api/statuses/:id/views', requireUser, (req, res) => { const s = db.statuses.find(x => x.id === cleanText(req.params.id, 100) && x.userId === req.user.id); if (!s) return res.status(404).json({ error: 'Status tidak ditemukan.' }); res.json({ views: (s.views || []).map(v => ({ ...v, user: safeUser(db.users.find(u => u.id === v.userId) || {}) })) }); });

// Push token storage (actual push delivery requires Firebase Cloud Messaging credentials and client setup).
app.post('/api/push/register', requireUser, async (req, res, next) => {
  try { const token = cleanText(req.body?.token, 4096), platform = cleanText(req.body?.platform || 'android', 16); if (token.length < 20) return res.status(400).json({ error: 'Token push tidak valid.' }); const deviceId = cleanText(req.body?.deviceId, 120) || null; db.pushTokens = db.pushTokens.filter(p => !(p.userId === req.user.id && (p.token === token || (deviceId && p.deviceId === deviceId)))); db.pushTokens.push({ id: id('push_'), userId: req.user.id, deviceId, token, platform, createdAt: now(), lastSeenAt: now() }); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); }
});
app.delete('/api/push/register', requireUser, async (req, res, next) => {
  try { const token = cleanText(req.body?.token, 4096); db.pushTokens = db.pushTokens.filter(p => !(p.userId === req.user.id && (!token || p.token === token))); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); }
});

// Account session inventory and immediate token revocation.
app.get('/api/sessions', requireUser, (req, res) => {
  const rows = (db.sessions || []).filter(row => row.userId === req.user.id && authSessions.isAuthSessionActive(row));
  rows.sort((a, b) => Date.parse(b.lastSeenAt || b.createdAt) - Date.parse(a.lastSeenAt || a.createdAt));
  const devices = db.devices.filter(device => device.userId === req.user.id).map(({ token, ...device }) => ({
    id: device.id, deviceId: device.deviceId, name: device.name || device.deviceName || 'Perangkat',
    platform: device.native ? 'android' : 'web', native: !!device.native, active: device.active !== false && !device.revokedAt,
    createdAt: device.createdAt || null, lastSeenAt: device.lastSeenAt || null, revokedAt: device.revokedAt || null
  }));
  res.setHeader('Cache-Control', 'no-store');
  res.json({ sessions: rows.map(row => authSessions.publicAuthSession(row, req.auth.sid || '')), devices, legacyTokenActive: !req.auth.sid });
});
app.delete('/api/sessions/:id', requireUser, async (req, res, next) => {
  try {
    const sid = cleanText(req.params.id, 120);
    if (!authSessions.revokeAuthSession(db, req.user.id, sid)) return res.status(404).json({ error: 'Sesi tidak ditemukan atau sudah dicabut.' });
    audit(req.user.id, 'auth.session.revoke', sid, 'session revoked by account owner');
    await saveDb();
    io.in(`session:${sid}`).disconnectSockets(true);
    res.json({ ok: true, revokedSessionId: sid });
  } catch (e) { next(e); }
});
app.post('/api/auth/logout', requireUser, async (req, res, next) => {
  try {
    if (req.auth.sid) { authSessions.revokeAuthSession(db, req.user.id, req.auth.sid); audit(req.user.id, 'auth.logout', req.auth.sid, 'current session revoked'); }
    else { req.user.authVersion = Number(req.user.authVersion || 0) + 1; authSessions.revokeAllAuthSessions(db, req.user.id); }
    await saveDb();
    if (req.auth.sid) io.in(`session:${req.auth.sid}`).disconnectSockets(true);
    res.json({ ok: true, message: 'Sesi ini telah dicabut.' });
  } catch (e) { next(e); }
});
app.post('/api/auth/logout-all', requireUser, async (req, res, next) => {
  try {
    req.user.authVersion = Number(req.user.authVersion || 0) + 1;
    const revokedSessions = authSessions.revokeAllAuthSessions(db, req.user.id);
    for (const device of db.devices.filter(row => row.userId === req.user.id && row.active !== false)) { device.active = false; device.revokedAt = now(); }
    db.pushTokens = db.pushTokens.filter(row => row.userId !== req.user.id);
    for (const bundle of db.e2eeDevices.filter(row => row.userId === req.user.id && !row.revokedAt)) bundle.revokedAt = now();
    if (req.user.nativeToken) req.user.nativeToken = crypto.randomBytes(32).toString('hex');
    audit(req.user.id, 'auth.logout_all', req.user.id, `${revokedSessions} sessions revoked`);
    await saveDb();
    io.in(`user:${req.user.id}`).disconnectSockets(true);
    nativeProtocol?.disconnectUser?.(req.user.id, 'logout_all');
    res.json({ ok: true, revokedSessions, message: 'Semua sesi dan perangkat telah dicabut. Login kembali pada perangkat yang masih digunakan.' });
  } catch (e) { next(e); }
});

// Device registry for UI and account security. Revoking a device removes its push tokens.
app.get('/api/devices', requireUser, (req, res) => res.json({ devices: db.devices.filter(d => d.userId === req.user.id).map(({ token, ...d }) => d) }));
app.post('/api/devices/register', requireUser, async (req, res, next) => {
  try { const deviceName = cleanText(req.body?.name || 'Android device', 100), deviceId = cleanText(req.body?.deviceId, 120) || id('dev_'); let d = db.devices.find(x => x.userId === req.user.id && x.deviceId === deviceId); if (!d) { d = { id: id('ds_'), userId: req.user.id, deviceId, name: deviceName, createdAt: now() }; db.devices.push(d); } d.lastSeenAt = now(); d.active = true; await saveDb(); res.json({ device: { ...d } }); }
  catch (e) { next(e); }
});
app.delete('/api/devices/:id', requireUser, async (req, res, next) => {
  try {
    const d = db.devices.find(x => x.id === cleanText(req.params.id, 100) && x.userId === req.user.id);
    if (!d) return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
    d.active = false; d.revokedAt = now();
    db.pushTokens = db.pushTokens.filter(p => !(p.userId === req.user.id && p.deviceId === d.deviceId));
    const revoked = [];
    for (const session of (db.sessions || [])) if (session.userId === req.user.id && session.deviceId === d.deviceId && !session.revokedAt) { session.revokedAt = now(); revoked.push(session.id); }
    for (const sid of revoked) io.in(`session:${sid}`).disconnectSockets(true);
    nativeProtocol?.disconnectDevice?.(req.user.id, d.deviceId, 'device_revoked');
    audit(req.user.id, 'auth.device.revoke', d.deviceId, 'device and associated sessions revoked');
    await saveDb(); res.json({ ok: true, revokedSessions: revoked.length });
  } catch (e) { next(e); }
});

// Return per-user WebRTC ICE configuration. TURN credentials are short-lived when a shared secret is configured.
app.get('/api/calls/ice', requireUser, (req, res) => {
  const iceServers = buildIceServers(process.env, req.user.id);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ iceServers, turnConfigured: iceServers.some(server => (Array.isArray(server.urls) ? server.urls : [server.urls]).some(url => /^(turn|turns):/i.test(String(url)))) });
});

// Voice/video calls currently support one-to-one conversations. Group calls need an SFU or mesh orchestration layer.
const callStartLimiter = rateLimit({ windowMs: 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false });
const callRingTimer = setInterval(async () => {
  const expired = db.calls.filter(c => !c.native && c.state === 'ringing' && c.expiresAt && Date.parse(c.expiresAt) <= Date.now());
  if (!expired.length) return;
  for (const call of expired) {
    call.state = 'ended'; call.endedAt = now();
    for (const uid of [call.initiatorId, ...(call.members || [])]) io.to(`user:${uid}`).emit('call:ended', { callId: call.id, by: 'system', endedAt: call.endedAt, reason: 'no-answer' });
  }
  await saveDb().catch(err => console.error('call expiry save failed:', err.message));
}, 5000);
callRingTimer.unref?.();
const mediaUploadCleanupTimer = setInterval(async () => {
  const current = Date.now();
  const expired = db.mediaUploads.filter(x => x.state === 'uploading' && Date.parse(x.expiresAt) <= current);
  const terminal = db.mediaUploads.filter(x => ['completed', 'cancelled', 'expired'].includes(x.state) && Date.parse(x.completedAt || x.cancelledAt || x.expiredAt || x.createdAt) < current - 60 * 60 * 1000);
  if (!expired.length && !terminal.length) return;
  for (const row of expired) { row.state = 'expired'; row.expiredAt = now(); }
  for (const row of [...expired, ...terminal]) await fs.promises.rm(path.join(UPLOAD_TMP_DIR, row.id), { recursive: true, force: true }).catch(() => {});
  if (expired.length) await saveDb().catch(error => console.warn('[media] expired upload cleanup failed:', error.message));
}, 15 * 60 * 1000);
mediaUploadCleanupTimer.unref?.();

const groupCallExpiryTimer = setInterval(async () => { const due = db.groupCallRooms.filter(x => x.state === 'active' && Date.parse(x.expiresAt) <= Date.now()); if (!due.length) return; for (const call of due) { call.state = 'ended'; call.endedAt = now(); call.participants = []; const c = db.conversations.find(x => x.id === call.conversationId); if (call.targetType === 'workspace') io.to(`workspace:${call.workspaceId}:channel:${call.channelId}`).emit('group-call:ended', { callId: call.id, conversationId: call.conversationId }); else if (c) io.to(c.id).emit('group-call:ended', { callId: call.id, conversationId: c.id }); } await saveDb().catch(err => console.error('group call expiry save failed:', err.message)); }, 30000);
groupCallExpiryTimer.unref?.();
app.get('/api/calls', requireUser, (req, res) => res.json({ calls: db.calls.filter(c => (c.members || []).includes(req.user.id) || c.initiatorId === req.user.id).slice(-100).reverse() }));
app.get('/api/calls/:id', requireUser, (req, res) => {
  const call = db.calls.find(c => c.id === cleanText(req.params.id, 100) && (c.initiatorId === req.user.id || (c.members || []).includes(req.user.id)));
  if (!call) return res.status(404).json({ error: 'Panggilan tidak ditemukan.' });
  res.json({ call });
});
app.post('/api/calls', requireUser, callStartLimiter, async (req, res, next) => {
  try {
    const conversationId = cleanText(req.body?.conversationId, 100), c = findConversationFor(req.user.id, conversationId);
    if (!c) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    if (c.type !== 'direct' || (c.members || []).length !== 2) return res.status(400).json({ error: 'Panggilan satu-lawan-satu hanya tersedia di chat pribadi.' });
    const callType = cleanText(req.body?.type || 'audio', 12); if (!['audio', 'video'].includes(callType)) return res.status(400).json({ error: 'Jenis panggilan tidak valid.' });
    const call = { id: id('call_'), conversationId, initiatorId: req.user.id, members: c.members.filter(uid => uid !== req.user.id), type: callType, state: 'ringing', createdAt: now(), expiresAt: new Date(Date.now() + 45_000).toISOString(), endedAt: null, interop: true };
    db.calls.push(call); await saveDb();
    for (const uid of call.members) {
      io.to(`user:${uid}`).emit('call:invite', { ...call, caller: safeUser(req.user) });
      nativeProtocol?.notifyUser?.(uid, { t: 'call_invite', from: req.user.id, to: uid, cid: call.id, video: callType === 'video', name: req.user.displayName || req.user.username || 'Panggilan masuk' });
    }
    res.status(201).json({ call });
  } catch (e) { next(e); }
});
app.post('/api/calls/:id/answer', requireUser, async (req, res, next) => {
  try {
    const c = db.calls.find(x => x.id === cleanText(req.params.id, 100) && x.members.includes(req.user.id) && x.state === 'ringing');
    if (!c || Date.parse(c.expiresAt || 0) <= Date.now()) return res.status(404).json({ error: 'Panggilan tidak tersedia atau sudah kedaluwarsa.' });
    const accepted = req.body?.accept !== false;
    c.state = accepted ? 'accepted' : 'rejected'; c.answeredBy = req.user.id; c.answeredAt = now(); await saveDb();
    for (const uid of [c.initiatorId, ...c.members]) io.to(`user:${uid}`).emit('call:state', c);
    if (c.native || nativeProtocol?.isNativeUserOnline?.(c.initiatorId)) nativeProtocol?.notifyUser?.(c.initiatorId, { t: accepted ? 'call_accept' : 'call_reject', to: c.initiatorId, cid: c.id });
    res.json({ call: c });
  } catch (e) { next(e); }
});
app.post('/api/calls/:id/signal', requireUser, async (req, res, next) => {
  try {
    const c = db.calls.find(x => x.id === cleanText(req.params.id, 100) && (x.members.includes(req.user.id) || x.initiatorId === req.user.id) && ['ringing', 'accepted'].includes(x.state));
    if (!c) return res.status(404).json({ error: 'Panggilan tidak aktif.' });
    const targetId = cleanText(req.body?.to, 100);
    if (targetId && targetId !== c.initiatorId && !c.members.includes(targetId)) return res.status(400).json({ error: 'Target signaling tidak valid.' });
    const payload = req.body?.payload;
    if (!payload || typeof payload !== 'object' || JSON.stringify(payload).length > 100000) return res.status(400).json({ error: 'Payload signaling tidak valid atau terlalu besar.' });
    const targets = targetId ? [targetId] : [c.initiatorId, ...c.members].filter(uid => uid !== req.user.id);
    for (const uid of targets) {
      io.to(`user:${uid}`).emit('call:signal', { callId: c.id, from: req.user.id, payload });
      if (payload.type === 'offer' || payload.type === 'answer') nativeProtocol?.notifyUser?.(uid, { t: 'call_sdp', cid: c.id, to: uid, type: payload.type, sdp: String(payload.description?.sdp || '').slice(0, 90000) });
      else if (payload.type === 'ice' && payload.candidate) nativeProtocol?.notifyUser?.(uid, { t: 'call_ice', cid: c.id, to: uid, cand: payload.candidate });
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.post('/api/calls/:id/end', requireUser, async (req, res, next) => {
  try {
    const c = db.calls.find(x => x.id === cleanText(req.params.id, 100) && (x.members.includes(req.user.id) || x.initiatorId === req.user.id));
    if (!c) return res.status(404).json({ error: 'Panggilan tidak ditemukan.' });
    c.state = 'ended'; c.endedAt = now(); await saveDb();
    for (const uid of [c.initiatorId, ...c.members]) { io.to(`user:${uid}`).emit('call:ended', { callId: c.id, by: req.user.id, endedAt: c.endedAt }); nativeProtocol?.notifyUser?.(uid, { t: 'call_end', to: uid, cid: c.id }); }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Group calling uses a dedicated LiveKit SFU. If LiveKit credentials are not
// configured, the feature stays unavailable instead of falling back to a mesh
// topology that can overload mobile devices.
function liveKitConfig() {
  const url = parseLiveKitUrl(process.env.LIVEKIT_URL);
  const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
  if (!url || !apiKey || apiSecret.length < 24) return null;
  return { url, apiKey, apiSecret };
}
function resolveGroupCallTarget(userId, rawTarget) {
  const targetKey = cleanText(rawTarget, 160);
  const conversation = findConversationFor(userId, targetKey);
  if (conversation?.type === 'group') return { type: 'conversation', key: conversation.id, room: conversation.id, conversation };
  if (!targetKey.startsWith('wsvoice_')) return null;
  const parsed = decodeWorkspaceVoiceTarget(targetKey);
  if (!parsed) return null;
  const workspaceId = cleanText(parsed.workspaceId, 100);
  const channelId = cleanText(parsed.channelId, 100);
  const workspace = db.workspaces.find(x => x.id === workspaceId);
  const channel = workspace?.channels?.find(x => x.id === channelId);
  if (!workspace || !channel || !canJoinWorkspaceVoice(workspace, userId, channel)) return null;
  return { type: 'workspace', key: targetKey, room: `workspace:${workspace.id}:channel:${channel.id}`, workspace, channel };
}
function resolveExistingGroupCallAccess(userId, call) {
  if (!call) return null;
  const target = resolveGroupCallTarget(userId, call.conversationId);
  if (!target) return null;
  if (call.targetType === 'workspace') {
    if (target.type !== 'workspace' || target.workspace.id !== call.workspaceId || target.channel.id !== call.channelId) return null;
  } else if (target.type !== 'conversation') return null;
  return target;
}
function signLiveKitJoinToken(call, user, canPublish = true) {
  const cfg = liveKitConfig();
  if (!cfg) throw new Error('Group call SFU belum dikonfigurasi. Atur LIVEKIT_URL, LIVEKIT_API_KEY, dan LIVEKIT_API_SECRET.');
  const issuedAt = Math.floor(Date.now() / 1000);
  const ttl = Math.max(300, Math.min(3600, Number(process.env.LIVEKIT_TOKEN_TTL_SECONDS || 900)));
  return jwt.sign({
    iss: cfg.apiKey, sub: user.id, name: cleanText(user.displayName || user.username, 64),
    nbf: issuedAt - 5, iat: issuedAt, exp: issuedAt + ttl,
    video: { roomJoin: true, room: call.roomName, canPublish: !!canPublish, canSubscribe: true, canPublishData: true }
  }, cfg.apiSecret, { algorithm: 'HS256' });
}
app.post('/api/conversations/:id/group-calls', requireUser, async (req, res, next) => {
  try {
    const target = resolveGroupCallTarget(req.user.id, req.params.id);
    if (!target) return res.status(404).json({ error: 'Grup atau voice channel tidak ditemukan, atau kamu tidak memiliki izin bergabung.' });
    if (!liveKitConfig()) return res.status(503).json({ error: 'Group call SFU belum dikonfigurasi administrator.' });
    const type = cleanText(req.body?.type || 'audio', 12);
    if (!['audio', 'video'].includes(type)) return res.status(400).json({ error: 'Jenis panggilan tidak valid.' });
    let call = db.groupCallRooms.find(x => x.conversationId === target.key && x.state === 'active' && Date.parse(x.expiresAt) > Date.now());
    if (call && ((call.targetType || 'conversation') !== target.type)) call = null;
    if (!call) {
      const ttl = Math.max(900, Math.min(14400, Number(process.env.LIVEKIT_ROOM_TTL_SECONDS || 14400)));
      call = { id: id('gcall_'), conversationId: target.key, targetType: target.type, ...(target.type === 'workspace' ? { workspaceId: target.workspace.id, channelId: target.channel.id } : {}), roomName: `rka_${crypto.randomUUID().replaceAll('-', '')}`, hostId: req.user.id, type, state: 'active', participants: [], createdAt: now(), expiresAt: new Date(Date.now() + ttl * 1000).toISOString() };
      db.groupCallRooms.push(call);
    }
    if (!call.participants.some(x => x.userId === req.user.id)) call.participants.push({ userId: req.user.id, joinedAt: now(), lastSeenAt: now() });
    await saveDb();
    io.to(target.room).emit('group-call:started', { callId: call.id, conversationId: call.conversationId, type: call.type, hostId: call.hostId, participantCount: call.participants.length, expiresAt: call.expiresAt });
    res.status(201).json({ call: { ...call, participantCount: call.participants.length } });
  } catch (e) { next(e); }
});
app.get('/api/conversations/:id/group-calls/current', requireUser, (req, res) => {
  const target = resolveGroupCallTarget(req.user.id, req.params.id);
  if (!target) return res.status(404).json({ error: 'Grup atau voice channel tidak ditemukan.' });
  const call = db.groupCallRooms.find(x => x.conversationId === target.key && (x.targetType || 'conversation') === target.type && x.state === 'active' && Date.parse(x.expiresAt) > Date.now());
  res.json({ call: call ? { id: call.id, conversationId: call.conversationId, type: call.type, hostId: call.hostId, participantCount: (call.participants || []).length, createdAt: call.createdAt, expiresAt: call.expiresAt } : null });
});
app.post('/api/group-calls/:id/token', requireUser, async (req, res, next) => {
  try {
    const call = db.groupCallRooms.find(x => x.id === cleanText(req.params.id, 100) && x.state === 'active' && Date.parse(x.expiresAt) > Date.now());
    const target = resolveExistingGroupCallAccess(req.user.id, call);
    if (!call || !target) return res.status(404).json({ error: 'Group call tidak aktif atau akses ditolak.' });
    const maxParticipants = Math.max(4, Math.min(50, Number(process.env.LIVEKIT_MAX_PARTICIPANTS || 20)));
    const existing = call.participants.some(x => x.userId === req.user.id);
    if (!existing && call.participants.length >= maxParticipants) return res.status(409).json({ error: 'Panggilan telah mencapai batas peserta.' });
    if (!existing) call.participants.push({ userId: req.user.id, joinedAt: now(), lastSeenAt: now() });
    else call.participants.find(x => x.userId === req.user.id).lastSeenAt = now();
    let canPublish = true;
    if (target.type === 'workspace') {
      const approved = (db.workspaceStageSpeakers || []).some(x => x.workspaceId === target.workspace.id && x.channelId === target.channel.id && x.userId === req.user.id && x.status === 'approved');
      canPublish = canPublishWorkspaceVoice(target.workspace, req.user.id, target.channel, approved);
    }
    const token = signLiveKitJoinToken(call, req.user, canPublish);
    await saveDb();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ url: liveKitConfig().url, token, permissions: { canPublish, canSubscribe: true }, call: { id: call.id, roomName: call.roomName, type: call.type, participantCount: call.participants.length } });
  } catch (e) { next(e); }
});
app.post('/api/group-calls/:id/leave', requireUser, async (req, res, next) => {
  try {
    const call = db.groupCallRooms.find(x => x.id === cleanText(req.params.id, 100) && x.state === 'active');
    if (!call || !resolveExistingGroupCallAccess(req.user.id, call)) return res.status(404).json({ error: 'Group call tidak ditemukan.' });
    call.participants = (call.participants || []).filter(x => x.userId !== req.user.id);
    call.updatedAt = now(); await saveDb(); res.json({ ok: true, participantCount: call.participants.length });
  } catch (e) { next(e); }
});
app.post('/api/group-calls/:id/end', requireUser, async (req, res, next) => {
  try {
    const call = db.groupCallRooms.find(x => x.id === cleanText(req.params.id, 100) && x.state === 'active');
    const target = resolveExistingGroupCallAccess(req.user.id, call);
    const mayManage = target?.type === 'workspace'
      ? hasWorkspacePermission(target.workspace, req.user.id, 'manageWorkspace')
      : !!target?.conversation && ((target.conversation.admins || []).includes(req.user.id) || target.conversation.ownerId === req.user.id);
    if (!call || !target || (call.hostId !== req.user.id && !mayManage)) return res.status(403).json({ error: 'Hanya host atau admin yang dapat mengakhiri panggilan.' });
    call.state = 'ended'; call.endedAt = now(); call.participants = []; await saveDb();
    io.to(target.room).emit('group-call:ended', { callId: call.id, conversationId: call.conversationId });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Channels and community posts (including reaction and simple poll support).
app.get('/api/channels', requireUser, (req, res) => res.json({ channels: db.channels.filter(ch => ch.visibility === 'public' || (ch.members || []).some(m => m.userId === req.user.id)).map(ch => ({ ...ch, memberCount: (ch.members || []).length, members: undefined })) }));
app.post('/api/channels', requireUser, async (req, res, next) => {
  try { const name = cleanText(req.body?.name, 80), description = cleanText(req.body?.description, 500), visibility = req.body?.visibility === 'private' ? 'private' : 'public'; if (!name) return res.status(400).json({ error: 'Nama channel wajib.' }); const ch = { id: id('chn_'), name, description, visibility, ownerId: req.user.id, members: [{ userId: req.user.id, role: 'owner', joinedAt: now() }], createdAt: now(), updatedAt: now(), pinnedPostId: null }; db.channels.push(ch); await saveDb(); res.status(201).json({ channel: ch }); }
  catch (e) { next(e); }
});
app.get('/api/channels/:id', requireUser, (req, res) => { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)); if (!channelMember(ch, req.user.id)) return res.status(404).json({ error: 'Channel tidak ditemukan.' }); res.json({ channel: ch }); });
app.post('/api/channels/:id/join', requireUser, async (req, res, next) => { try { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)); if (!ch || (ch.visibility === 'private' && !ch.members.some(m => m.userId === req.user.id))) return res.status(404).json({ error: 'Channel tidak ditemukan atau privat.' }); if (!ch.members.some(m => m.userId === req.user.id)) ch.members.push({ userId: req.user.id, role: 'member', joinedAt: now() }); await saveDb(); io.emit('channel:updated', { id: ch.id, memberCount: ch.members.length }); res.json({ channel: ch }); }
  catch (e) { next(e); } });
app.post('/api/channels/:id/leave', requireUser, async (req, res, next) => { try { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)); if (!ch || ch.ownerId === req.user.id) return res.status(400).json({ error: 'Channel tidak ditemukan atau pemilik tidak dapat keluar sebelum memindahkan kepemilikan.' }); ch.members = ch.members.filter(m => m.userId !== req.user.id); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); } });
app.get('/api/channels/:id/posts', requireUser, (req, res) => { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)); if (!channelMember(ch, req.user.id)) return res.status(404).json({ error: 'Channel tidak ditemukan.' }); const posts = db.channelPosts.filter(p => p.channelId === ch.id && !p.deletedAt).sort((a,b) => a.createdAt.localeCompare(b.createdAt)).slice(-100); res.json({ posts }); });
app.post('/api/channels/:id/posts', requireUser, async (req, res, next) => { try { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)); if (!channelMember(ch, req.user.id)) return res.status(404).json({ error: 'Channel tidak ditemukan.' }); if (ch.ownerId !== req.user.id && !(ch.allowMemberPosts && channelRole(ch, req.user.id))) return res.status(403).json({ error: 'Hanya pengelola channel yang bisa membuat posting.' }); const text = cleanText(req.body?.text, 5000), poll = Array.isArray(req.body?.pollOptions) ? req.body.pollOptions.map(x => cleanText(x, 120)).filter(Boolean).slice(0, 8) : []; if (!text && !req.body?.mediaId) return res.status(400).json({ error: 'Posting kosong.' }); const post = { id: id('post_'), channelId: ch.id, authorId: req.user.id, text, mediaId: cleanText(req.body?.mediaId, 100) || null, pollOptions: poll, votes: {}, reactions: [], pinned: false, createdAt: now(), updatedAt: now() }; db.channelPosts.push(post); await saveDb(); io.emit('channel:post', { post }); res.status(201).json({ post }); }
  catch (e) { next(e); } });
app.patch('/api/channels/:id/posts/:postId', requireUser, async (req, res, next) => { try { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)), p = db.channelPosts.find(x => x.id === cleanText(req.params.postId, 100) && x.channelId === ch?.id); if (!channelMember(ch, req.user.id) || !p || (p.authorId !== req.user.id && !canManageChannel(ch, req.user.id))) return res.status(404).json({ error: 'Posting tidak ditemukan atau akses ditolak.' }); if (req.body?.text !== undefined) p.text = cleanText(req.body.text, 5000); p.updatedAt = now(); await saveDb(); io.emit('channel:post-updated', { post: p }); res.json({ post: p }); }
  catch (e) { next(e); } });
app.delete('/api/channels/:id/posts/:postId', requireUser, async (req, res, next) => { try { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)), p = db.channelPosts.find(x => x.id === cleanText(req.params.postId, 100) && x.channelId === ch?.id); if (!channelMember(ch, req.user.id) || !p || (p.authorId !== req.user.id && !canManageChannel(ch, req.user.id))) return res.status(404).json({ error: 'Posting tidak ditemukan atau akses ditolak.' }); p.deletedAt = now(); await saveDb(); io.emit('channel:post-deleted', { id: p.id, channelId: ch.id }); res.json({ ok: true }); }
  catch (e) { next(e); } });
app.post('/api/channels/:id/posts/:postId/react', requireUser, async (req, res, next) => { try { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)), p = db.channelPosts.find(x => x.id === cleanText(req.params.postId, 100) && x.channelId === ch?.id); if (!channelMember(ch, req.user.id) || !p) return res.status(404).json({ error: 'Posting tidak ditemukan.' }); const emoji = cleanText(req.body?.emoji, 12); if (!emoji) return res.status(400).json({ error: 'Emoji wajib.' }); p.reactions = p.reactions || []; const i = p.reactions.findIndex(r => r.userId === req.user.id); if (i >= 0 && p.reactions[i].emoji === emoji) p.reactions.splice(i,1); else if (i >= 0) p.reactions[i].emoji = emoji; else p.reactions.push({ userId: req.user.id, emoji, createdAt: now() }); await saveDb(); io.emit('channel:post-reactions', { postId: p.id, reactions: p.reactions }); res.json({ reactions: p.reactions }); }
  catch (e) { next(e); } });
app.post('/api/channels/:id/posts/:postId/vote', requireUser, async (req, res, next) => { try { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)), p = db.channelPosts.find(x => x.id === cleanText(req.params.postId, 100) && x.channelId === ch?.id); if (!channelMember(ch, req.user.id) || !p || !p.pollOptions?.length) return res.status(404).json({ error: 'Polling tidak ditemukan.' }); const option = Number(req.body?.option); if (!Number.isInteger(option) || option < 0 || option >= p.pollOptions.length) return res.status(400).json({ error: 'Pilihan polling tidak valid.' }); p.votes = p.votes || {}; p.votes[req.user.id] = option; await saveDb(); io.emit('channel:poll-vote', { postId: p.id, votes: p.votes }); res.json({ votes: p.votes }); }
  catch (e) { next(e); } });
app.post('/api/channels/:id/posts/:postId/pin', requireUser, async (req, res, next) => { try { const ch = db.channels.find(x => x.id === cleanText(req.params.id, 100)), p = db.channelPosts.find(x => x.id === cleanText(req.params.postId, 100) && x.channelId === ch?.id); if (!ch || !p || !canManageChannel(ch, req.user.id)) return res.status(403).json({ error: 'Hanya pengelola channel yang dapat pin posting.' }); ch.pinnedPostId = p.id; p.pinned = true; await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); } });

// Marketplace ratings are only accepted from users who installed the public bot.
app.get('/api/bot-marketplace/:id/reviews', requireUser, (req, res) => {
  const bot = db.bots.find(x => x.id === cleanText(req.params.id, 100) && x.pub && x.enabled !== false);
  if (!bot) return res.status(404).json({ error: 'Bot publik tidak ditemukan.' });
  const rows = (db.botReviews || []).filter(x => x.botId === bot.id).slice(-100).reverse();
  res.json({ average: rows.length ? rows.reduce((n, x) => n + x.rating, 0) / rows.length : null, count: rows.length,
    reviews: rows.map(x => ({ rating: x.rating, comment: x.comment, createdAt: x.createdAt, user: safeUser(db.users.find(u => u.id === x.userId) || {}) })) });
});
app.post('/api/bot-marketplace/:id/reviews', requireUser, async (req, res, next) => {
  try {
    const bot = db.bots.find(x => x.id === cleanText(req.params.id, 100) && x.pub && x.enabled !== false);
    if (!bot) return res.status(404).json({ error: 'Bot publik tidak ditemukan.' });
    if (bot.ownerId === req.user.id || !db.botInstalls.some(x => x.userId === req.user.id && x.botId === bot.id)) return res.status(403).json({ error: 'Pasang bot terlebih dahulu; pemilik tidak dapat mengulas bot sendiri.' });
    const rating = Number(req.body?.rating); if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating harus 1 sampai 5.' });
    const comment = cleanText(req.body?.comment, 300);
    let row = (db.botReviews || []).find(x => x.botId === bot.id && x.userId === req.user.id);
    if (!row) { row = { id: id('brv_'), botId: bot.id, userId: req.user.id, createdAt: now() }; (db.botReviews ||= []).push(row); }
    row.rating = rating; row.comment = comment; row.updatedAt = now(); await saveDb(); audit(req.user.id, 'bot.review', bot.id, `rating:${rating}`);
    res.status(201).json({ ok: true, review: { rating: row.rating, comment: row.comment, updatedAt: row.updatedAt } });
  } catch (e) { next(e); }
});

// Public bot marketplace and inline result catalog. Bots remain sandboxed services;
// marketplace installation never grants a bot access to a user's private message history.
app.get('/api/bot-marketplace', requireUser, (req, res) => {
  const q = cleanText(req.query.q, 80).toLowerCase();
  const onlyInline = String(req.query.inline || '') === '1';
  const installed = new Set(db.botInstalls.filter(x => x.userId === req.user.id).map(x => x.botId));
  const bots = db.bots.filter(b => b.pub && b.enabled !== false && (!onlyInline || b.inlineEnabled) && (!q || `${b.name} ${b.description || ''} ${b.id}`.toLowerCase().includes(q)))
    .slice(0, 100).map(b => { const reviews=(db.botReviews||[]).filter(r=>r.botId===b.id); return { id: b.id, name: b.name, description: b.description || '', ownerId: b.ownerId, inlineEnabled: !!b.inlineEnabled, inlineResults: (b.inlineResults || []).slice(0, 20).map(x => ({ id: x.id, title: x.title, description: x.description || '', text: x.text })), installed: installed.has(b.id), reviewCount:reviews.length, rating:reviews.length?reviews.reduce((n,r)=>n+r.rating,0)/reviews.length:null }; });
  res.json({ bots });
});
app.post('/api/bot-marketplace/:id/install', requireUser, async (req, res, next) => {
  try {
    const bot = db.bots.find(x => x.id === cleanText(req.params.id, 100) && x.pub && x.enabled !== false);
    if (!bot) return res.status(404).json({ error: 'Bot publik tidak ditemukan.' });
    let row = db.botInstalls.find(x => x.userId === req.user.id && x.botId === bot.id);
    if (!row) { row = { userId: req.user.id, botId: bot.id, installedAt: now() }; db.botInstalls.push(row); bot.installCount = Number(bot.installCount || 0) + 1; }
    audit(req.user.id, 'bot.install', bot.id, bot.name); await saveDb(); res.status(201).json({ ok: true, installed: true });
  } catch (e) { next(e); }
});
app.delete('/api/bot-marketplace/:id/install', requireUser, async (req, res, next) => {
  try {
    const before = db.botInstalls.length;
    db.botInstalls = db.botInstalls.filter(x => !(x.userId === req.user.id && x.botId === cleanText(req.params.id, 100)));
    if (before === db.botInstalls.length) return res.status(404).json({ error: 'Bot belum dipasang.' });
    await saveDb(); res.json({ ok: true, installed: false });
  } catch (e) { next(e); }
});
app.patch('/api/bots/:id/inline', requireUser, async (req, res, next) => {
  try {
    const bot = db.bots.find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id);
    if (!bot) return res.status(404).json({ error: 'Bot tidak ditemukan.' });
    const results = Array.isArray(req.body?.results) ? req.body.results.slice(0, 30) : [];
    for (const item of results) {
      if (!item || !cleanText(item.id, 80) || !cleanText(item.title, 100) || !cleanText(item.text, 2000)) return res.status(400).json({ error: 'Setiap inline result perlu id, title, dan text.' });
    }
    bot.inlineEnabled = !!req.body?.enabled;
    bot.inlineResults = results.map(x => ({ id: cleanText(x.id, 80), title: cleanText(x.title, 100), description: cleanText(x.description, 160), text: cleanText(x.text, 2000) }));
    await saveDb(); res.json({ inlineEnabled: bot.inlineEnabled, results: bot.inlineResults });
  } catch (e) { next(e); }
});
app.post('/api/conversations/:id/inline-bot-result', requireUser, async (req, res, next) => {
  try {
    const conversation = findConversationFor(req.user.id, cleanText(req.params.id, 100));
    if (!conversation) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    const botId = cleanText(req.body?.botId, 100), resultId = cleanText(req.body?.resultId, 80);
    const bot = db.bots.find(x => x.id === botId && x.pub && x.enabled !== false && x.inlineEnabled);
    if (!bot || !db.botInstalls.some(x => x.userId === req.user.id && x.botId === bot.id)) return res.status(403).json({ error: 'Bot inline belum dipasang atau tidak publik.' });
    const result = (bot.inlineResults || []).find(x => x.id === resultId);
    if (!result) return res.status(404).json({ error: 'Hasil inline tidak ditemukan.' });
    if (result.text.length > Number(db.settings.maxMessageLength || MAX_MESSAGE_LENGTH)) return res.status(400).json({ error: 'Hasil inline terlalu panjang.' });
    const message = { id: id('msg_'), conversationId: conversation.id, senderId: req.user.id, senderName: req.user.displayName, type: 'text', messageType: 'text', text: result.text, nativeBody: result.text, presentation: createRichPresentation({ type: 'text', text: result.text }), nativeK: 0, viaBot: { id: bot.id, name: bot.name, resultId: result.id }, mediaId: null, createdAt: now(), updatedAt: now(), reactions: [], hiddenFor: [], viewOnceOpenedBy: [] };
    db.messages.push(message); await saveDb(); emitConversationMessage(conversation.id, message, { mine: false }); nativeProtocol?.broadcastMessage?.(message);
    res.status(201).json({ message: { ...message, mine: true } });
  } catch (e) { next(e); }
});

// Bot records and reminders. Bot execution itself must be provided by a worker/handler you control.
app.get('/api/bots', requireUser, (req, res) => res.json({ bots: db.bots.filter(b => b.ownerId === req.user.id).map(({ token, ...b }) => b) }));
app.post('/api/bots', requireUser, async (req, res, next) => { try { const name = cleanText(req.body?.name, 80); if (!name) return res.status(400).json({ error: 'Nama bot wajib.' }); const token = crypto.randomBytes(32).toString('hex'); const b = { id: id('bot_'), ownerId: req.user.id, name, description: cleanText(req.body?.description, 300), tokenHash: crypto.createHash('sha256').update(token).digest('hex'), tokenPreview: token.slice(0, 8), enabled: true, createdAt: now() }; db.bots.push(b); await saveDb(); res.status(201).json({ bot: { ...b, token: undefined }, token }); }
  catch (e) { next(e); } });
app.patch('/api/bots/:id', requireUser, async (req, res, next) => { try { const b = db.bots.find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id); if (!b) return res.status(404).json({ error: 'Bot tidak ditemukan.' }); if (req.body?.name !== undefined) b.name = cleanText(req.body.name, 80); if (req.body?.description !== undefined) b.description = cleanText(req.body.description, 300); if (typeof req.body?.enabled === 'boolean') b.enabled = req.body.enabled; if (typeof req.body?.pub === 'boolean') b.pub = req.body.pub; await saveDb(); const { tokenHash, ...out } = b; res.json({ bot: out }); }
  catch (e) { next(e); } });
app.post('/api/bots/:id/rotate-token', requireUser, async (req, res, next) => { try { const b = db.bots.find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id); if (!b) return res.status(404).json({ error: 'Bot tidak ditemukan.' }); const token = crypto.randomBytes(32).toString('hex'); b.tokenHash = crypto.createHash('sha256').update(token).digest('hex'); b.tokenPreview = token.slice(0,8); await saveDb(); res.json({ token }); }
  catch (e) { next(e); } });
app.delete('/api/bots/:id', requireUser, async (req, res, next) => { try { const count = db.bots.length; db.bots = db.bots.filter(b => !(b.id === cleanText(req.params.id, 100) && b.ownerId === req.user.id)); if (db.bots.length === count) return res.status(404).json({ error: 'Bot tidak ditemukan.' }); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); } });
app.get('/api/reminders', requireUser, (req, res) => res.json({ reminders: db.reminders.filter(r => r.userId === req.user.id).sort((a,b) => a.dueAt.localeCompare(b.dueAt)) }));
app.post('/api/reminders', requireUser, async (req, res, next) => { try { const text = cleanText(req.body?.text, 500), dueAt = new Date(req.body?.dueAt || '').toISOString(); if (!text) return res.status(400).json({ error: 'Isi pengingat wajib.' }); if (Date.parse(dueAt) <= Date.now()) return res.status(400).json({ error: 'Waktu pengingat harus di masa depan.' }); const r = { id: id('rem_'), userId: req.user.id, text, dueAt, done: false, createdAt: now() }; db.reminders.push(r); await saveDb(); res.status(201).json({ reminder: r }); }
  catch (e) { next(e); } });
app.patch('/api/reminders/:id', requireUser, async (req, res, next) => { try { const r = db.reminders.find(x => x.id === cleanText(req.params.id, 100) && x.userId === req.user.id); if (!r) return res.status(404).json({ error: 'Pengingat tidak ditemukan.' }); if (typeof req.body?.done === 'boolean') r.done = req.body.done; await saveDb(); res.json({ reminder: r }); }
  catch (e) { next(e); } });
app.delete('/api/reminders/:id', requireUser, async (req, res, next) => { try { db.reminders = db.reminders.filter(r => !(r.id === cleanText(req.params.id, 100) && r.userId === req.user.id)); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); } });

// Personal shop/catalog records; payment processing is intentionally not faked.
app.get('/api/shop/products', requireUser, (req, res) => { const ownerId = cleanText(req.query.ownerId, 100); res.json({ products: db.shopProducts.filter(p => p.active && (!ownerId || p.ownerId === ownerId)).slice(-200).reverse() }); });
app.post('/api/shop/products', requireUser, async (req, res, next) => { try { const name = cleanText(req.body?.name, 120), price = Number(req.body?.price); if (!name || !Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'Nama dan harga produk harus valid.' }); const p = { id: id('prd_'), ownerId: req.user.id, name, description: cleanText(req.body?.description, 1000), price: Math.round(price * 100) / 100, currency: cleanText(req.body?.currency || 'IDR', 3), mediaId: cleanText(req.body?.mediaId, 100) || null, active: true, createdAt: now(), updatedAt: now() }; db.shopProducts.push(p); await saveDb(); res.status(201).json({ product: p }); }
  catch (e) { next(e); } });
app.patch('/api/shop/products/:id', requireUser, async (req, res, next) => { try { const p = db.shopProducts.find(x => x.id === cleanText(req.params.id, 100) && x.ownerId === req.user.id); if (!p) return res.status(404).json({ error: 'Produk tidak ditemukan.' }); if (req.body?.name !== undefined) p.name = cleanText(req.body.name, 120); if (req.body?.description !== undefined) p.description = cleanText(req.body.description, 1000); if (req.body?.price !== undefined) { const price = Number(req.body.price); if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'Harga tidak valid.' }); p.price = Math.round(price * 100) / 100; } if (typeof req.body?.active === 'boolean') p.active = req.body.active; p.updatedAt = now(); await saveDb(); res.json({ product: p }); }
  catch (e) { next(e); } });
app.delete('/api/shop/products/:id', requireUser, async (req, res, next) => { try { db.shopProducts = db.shopProducts.filter(p => !(p.id === cleanText(req.params.id, 100) && p.ownerId === req.user.id)); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); } });

// Sticker packs use uploaded media IDs and can be consumed by sticker-capable clients.
app.get('/api/stickers/packs', requireUser, (req, res) => { const installed = new Set((db.stickerPackInstalls || []).filter(x => x.userId === req.user.id).map(x => x.packId)); res.json({ packs: (db.stickerPacks || []).filter(p => p.ownerId === req.user.id || installed.has(p.id) || p.visibility === 'public').map(({ ownerId, id: packId, ...p }) => ({ ...p, id: packId, ownerId, visibility: p.visibility || 'private' })) }); });
app.post('/api/stickers/packs', requireUser, async (req, res, next) => { try { db.stickerPacks = db.stickerPacks || []; const name = cleanText(req.body?.name, 80), mediaIds = cleanIdList(req.body?.mediaIds, 120); if (!name || !mediaIds.length) return res.status(400).json({ error: 'Nama paket dan setidaknya satu media stiker wajib.' }); if (mediaIds.some(mid => !db.media.some(m => m.id === mid && m.ownerId === req.user.id))) return res.status(400).json({ error: 'Paket hanya dapat memakai media milik sendiri.' }); const pack = { id: id('stk_'), ownerId: req.user.id, name, mediaIds, visibility: req.body?.visibility === 'public' ? 'public' : 'private', createdAt: now(), updatedAt: now() }; db.stickerPacks.push(pack); await saveDb(); res.status(201).json({ pack }); }
  catch (e) { next(e); } });

// Admin: review abuse reports, feature switches and persistent announcements.
app.get('/api/admin/reports', requireAdmin, (req, res) => {
  const status = cleanText(req.query.status, 20);
  const userReports = (db.reports || []).map(r => ({ ...r, kind: 'user', reporter: safeUser(db.users.find(u => u.id === r.reporterId) || {}), target: safeUser(db.users.find(u => u.id === r.targetUserId) || {}) }));
  const channelReports = (db.nativeReports || []).map(r => ({ ...r, kind: r.type || 'channel', reporter: safeUser(db.users.find(u => u.id === r.reporterId) || {}), target: { id: r.channelId || '', name: db.channels.find(c => c.id === r.channelId)?.name || 'Saluran' } }));
  res.json({ reports: [...userReports, ...channelReports].filter(r => !status || r.status === status).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 500) });
});
app.patch('/api/admin/reports/:id', requireAdmin, async (req, res, next) => { try {
  const reportId = cleanText(req.params.id, 100);
  const r = (db.reports || []).find(x => x.id === reportId) || (db.nativeReports || []).find(x => x.id === reportId);
  if (!r) return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
  const status = cleanText(req.body?.status, 20);
  if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) return res.status(400).json({ error: 'Status laporan tidak valid.' });
  r.status = status; r.reviewedBy = ADMIN_USERNAME; r.reviewedAt = now();
  audit(`admin:${ADMIN_USERNAME}`, 'report.review', r.id, status); await saveDb(); res.json({ report: r });
} catch (e) { next(e); } });
app.patch('/api/admin/users/:id/tags', requireAdmin, async (req, res, next) => {
  try {
    const user = db.users.find(u => u.id === cleanText(req.params.id, 100));
    if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    const allowed = new Set(['verified','scam','fake','impersonation','spam']);
    const tags = Array.isArray(req.body?.tags) ? [...new Set(req.body.tags.map(x => cleanText(x, 24)).filter(x => allowed.has(x)))].slice(0, 5) : null;
    if (!tags) return res.status(400).json({ error: 'tags harus berupa array.' });
    user.moderationTags = tags; user.moderationReviewedAt = now(); user.moderationReviewedBy = ADMIN_USERNAME;
    audit(`admin:${ADMIN_USERNAME}`, 'user.tags.update', user.id, tags.join(',')); await saveDb();
    res.json({ user: safeUser(user) });
  } catch (e) { next(e); }
});
app.post('/api/moderation/appeals', requireUser, async (req, res, next) => {
  try {
    const reason = cleanText(req.body?.reason, 1200);
    if (!reason) return res.status(400).json({ error: 'Alasan banding wajib diisi.' });
    const appeal = { id: id('apl_'), userId: req.user.id, reason, status: 'open', createdAt: now() };
    db.moderationAppeals.push(appeal); audit(req.user.id, 'moderation.appeal', req.user.id, reason.slice(0, 180)); await saveDb();
    res.status(201).json({ appealId: appeal.id, status: appeal.status });
  } catch (e) { next(e); }
});
app.get('/api/admin/appeals', requireAdmin, (_req, res) => res.json({ appeals: (db.moderationAppeals || []).slice(-500).reverse() }));
app.patch('/api/admin/appeals/:id', requireAdmin, async (req, res, next) => {
  try {
    const appeal = db.moderationAppeals.find(x => x.id === cleanText(req.params.id, 100));
    const status = cleanText(req.body?.status, 20);
    if (!appeal) return res.status(404).json({ error: 'Banding tidak ditemukan.' });
    if (!['reviewing','approved','rejected'].includes(status)) return res.status(400).json({ error: 'Status tidak valid.' });
    appeal.status = status; appeal.reviewedAt = now(); appeal.reviewedBy = ADMIN_USERNAME; audit(`admin:${ADMIN_USERNAME}`, 'moderation.appeal.review', appeal.id, status); await saveDb(); res.json({ appeal });
  } catch (e) { next(e); }
});

app.get('/api/admin/media', requireAdmin, (_req, res) => res.json({ media: db.media.slice(-500).reverse().map(m => ({ id: m.id, ownerId: m.ownerId, originalName: m.originalName, mime: m.mime, size: m.size, createdAt: m.createdAt })) }));
app.delete('/api/admin/media/:id', requireAdmin, async (req, res, next) => { try { const i = db.media.findIndex(m => m.id === cleanText(req.params.id, 100)); if (i < 0) return res.status(404).json({ error: 'Media tidak ditemukan.' }); const [m] = db.media.splice(i, 1); for (const msg of db.messages) if (msg.mediaId === m.id) { msg.mediaId = null; if (!msg.text) msg.text = '[Media dihapus administrator]'; } await fs.promises.unlink(path.join(MEDIA_DIR, m.diskName)).catch(() => {}); audit(`admin:${ADMIN_USERNAME}`, 'media.delete', m.id, m.originalName); await saveDb(); res.json({ ok: true }); }
  catch (e) { next(e); } });
app.get('/api/admin/realtime', requireAdmin, (_req, res) => res.json({ sockets: io.engine.clientsCount + (nativeProtocol?.getOnlineCount?.() || 0), uptimeSeconds: Math.floor(process.uptime()), memory: process.memoryUsage(), databaseBytes: Buffer.byteLength(JSON.stringify(db)), databaseDriver: DB_DRIVER, mediaCount: db.media.length }));
app.post('/api/admin/announcement', requireAdmin, async (req, res, next) => { try { const message = cleanText(req.body?.message, 500); if (!message) return res.status(400).json({ error: 'Pesan pengumuman kosong.' }); const item = { id: id('ann_'), message, createdAt: now(), createdBy: ADMIN_USERNAME }; db.announcements = db.announcements || []; db.announcements.unshift(item); db.announcements = db.announcements.slice(0, 100); audit(`admin:${ADMIN_USERNAME}`, 'announcement.create', item.id, message); await saveDb(); io.emit('announcement', item); res.status(201).json({ announcement: item }); }
  catch (e) { next(e); } });
app.get('/api/announcements', requireUser, (_req, res) => res.json({ announcements: (db.announcements || []).slice(0, 50) }));


// Native JSON-over-WebSocket adapter is attached after persistence is initialized.

app.use((err, _req, res, _next) => {
  if (err && err.message === 'Origin not allowed by CORS policy') return res.status(403).json({ error: 'Origin tidak diizinkan.' });
  if (err && (err.status === 413 || err.type === 'entity.too.large')) return res.status(413).json({ error: 'Berkas melebihi batas ukuran.' });
  if (err && err.status === 400 && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Body permintaan tidak valid.' });
  console.error('Request error:', err?.message || err);
  if (res.headersSent) return;
  res.status(500).json({ error: process.env.NODE_ENV === 'production' ? 'Terjadi kesalahan server.' : String(err?.message || 'Internal error') });
});

async function startServer() {
  await initializePersistence();
  nativeProtocol = require('./native-protocol')({
    broadcastPresence,
    server, app, io, db, saveDb, id, now, safeUser, audit, cleanText, DATA_DIR, MEDIA_DIR, MAX_UPLOAD_BYTES, bcrypt, JWT_SECRET
  });
  await saveDb();
  server.listen(PORT, HOST, () => {
    console.log(`R,K,A CHAT listening on ${HOST}:${PORT} (database=${DB_DRIVER})`);
    console.log(`Public origin: ${process.env.PUBLIC_ORIGIN || '(configure PUBLIC_ORIGIN in .env)'}`);
  });
}
startServer().catch(err => {
  console.error('Startup failed:', err?.stack || err);
  process.exitCode = 1;
});

const shutdown = async () => {
  server.close(async () => {
    try { await saveDb(); } catch (e) { console.error('Shutdown save failed:', e.message); }
    try { await persistence?.close?.(); } catch (e) { console.error('Database close failed:', e.message); }
    process.exit(0);
  });
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
