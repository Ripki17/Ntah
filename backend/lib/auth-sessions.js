'use strict';

const crypto = require('node:crypto');

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ACTIVE_SESSIONS = 20;

function ensureSessions(db) {
  if (!Array.isArray(db.sessions)) db.sessions = [];
  return db.sessions;
}

function createAuthSession(db, input = {}, options = {}) {
  const sessions = ensureSessions(db);
  const nowMs = Number.isFinite(options.now) ? options.now : Date.now();
  const ttlMs = Math.max(60_000, Math.min(30 * 24 * 60 * 60 * 1000, Number(options.ttlMs) || DEFAULT_TTL_MS));
  const userId = String(input.userId || '').trim();
  if (!userId) throw new TypeError('userId wajib diisi.');

  // Prune expired/revoked records older than 90 days before enforcing the cap.
  const retainAfter = nowMs - 90 * 24 * 60 * 60 * 1000;
  db.sessions = sessions.filter(row => {
    const end = Date.parse(row.revokedAt || row.expiresAt || '');
    return !Number.isFinite(end) || end >= retainAfter || row.userId !== userId;
  });

  const active = db.sessions.filter(row => row.userId === userId && isAuthSessionActive(row, nowMs));
  if (active.length >= MAX_ACTIVE_SESSIONS) {
    active.sort((a, b) => Date.parse(a.lastSeenAt || a.createdAt) - Date.parse(b.lastSeenAt || b.createdAt));
    for (const row of active.slice(0, active.length - MAX_ACTIVE_SESSIONS + 1)) row.revokedAt = new Date(nowMs).toISOString();
  }

  const createdAt = new Date(nowMs).toISOString();
  const session = {
    id: String(options.id || `ses_${crypto.randomUUID().replaceAll('-', '')}`),
    userId,
    deviceId: normalizeDeviceId(input.deviceId),
    deviceName: normalizeLabel(input.deviceName || 'Perangkat baru', 100),
    platform: normalizeLabel(input.platform || 'unknown', 24).toLowerCase(),
    userAgent: normalizeLabel(input.userAgent || '', 180),
    createdAt,
    lastSeenAt: createdAt,
    expiresAt: new Date(nowMs + ttlMs).toISOString(),
    revokedAt: null
  };
  db.sessions.push(session);
  return session;
}

function normalizeDeviceId(value) {
  const candidate = String(value || '').trim().slice(0, 120);
  return /^[A-Za-z0-9_.:-]{3,120}$/.test(candidate) ? candidate : null;
}

function normalizeLabel(value, max) {
  return String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function isAuthSessionActive(session, now = Date.now()) {
  if (!session || session.revokedAt) return false;
  const expiry = Date.parse(session.expiresAt || '');
  return Number.isFinite(expiry) && expiry > now;
}

function findAuthSession(db, userId, sessionId, now = Date.now()) {
  const row = ensureSessions(db).find(item => item.id === sessionId && item.userId === userId);
  return isAuthSessionActive(row, now) ? row : null;
}

function revokeAuthSession(db, userId, sessionId, now = Date.now()) {
  const row = ensureSessions(db).find(item => item.id === sessionId && item.userId === userId);
  if (!row || row.revokedAt) return false;
  row.revokedAt = new Date(now).toISOString();
  return true;
}

function revokeAllAuthSessions(db, userId, now = Date.now()) {
  let count = 0;
  for (const row of ensureSessions(db)) {
    if (row.userId === userId && !row.revokedAt) {
      row.revokedAt = new Date(now).toISOString();
      count++;
    }
  }
  return count;
}

function publicAuthSession(session, currentSessionId = '') {
  if (!session) return null;
  return {
    id: session.id,
    deviceId: session.deviceId || null,
    deviceName: session.deviceName || 'Perangkat',
    platform: session.platform || 'unknown',
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    expiresAt: session.expiresAt,
    current: session.id === currentSessionId
  };
}

module.exports = {
  DEFAULT_TTL_MS,
  MAX_ACTIVE_SESSIONS,
  createAuthSession,
  findAuthSession,
  isAuthSessionActive,
  publicAuthSession,
  revokeAllAuthSessions,
  revokeAuthSession
};
