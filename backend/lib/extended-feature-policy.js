'use strict';

const MAX_RECURRENCES = 100;
const MAX_RECURRENCE_HORIZON_MS = 365 * 24 * 60 * 60 * 1000;

function normalizeRecurrence(input, firstAt, nowMs = Date.now()) {
  if (!input || input === false || input.frequency === 'none') return null;
  const frequency = String(input.frequency || '').toLowerCase();
  if (!['daily', 'weekly', 'monthly'].includes(frequency)) throw new TypeError('Pengulangan harus daily, weekly, atau monthly.');
  const interval = Math.max(1, Math.min(12, Number.parseInt(input.interval || '1', 10) || 1));
  const occurrences = Math.max(2, Math.min(MAX_RECURRENCES, Number.parseInt(input.occurrences || '10', 10) || 10));
  const until = input.until ? Date.parse(input.until) : null;
  if (until !== null && (!Number.isFinite(until) || until <= firstAt || until > nowMs + MAX_RECURRENCE_HORIZON_MS)) throw new TypeError('Tanggal akhir pengulangan tidak valid atau melewati satu tahun.');
  return { frequency, interval, remainingOccurrences: occurrences - 1, dayOfMonth: new Date(Number(firstAt)).getUTCDate(), until: until ? new Date(until).toISOString() : null, createdAt: new Date(nowMs).toISOString() };
}

function nextRecurringAt(currentAt, recurrence) {
  if (!recurrence || Number(recurrence.remainingOccurrences) <= 0) return null;
  const date = new Date(Number(currentAt));
  if (!Number.isFinite(date.getTime())) return null;
  const interval = Math.max(1, Math.min(12, Number(recurrence.interval) || 1));
  if (recurrence.frequency === 'daily') date.setUTCDate(date.getUTCDate() + interval);
  else if (recurrence.frequency === 'weekly') date.setUTCDate(date.getUTCDate() + 7 * interval);
  else if (recurrence.frequency === 'monthly') {
    const originalDay = Math.max(1, Math.min(31, Number(recurrence.dayOfMonth) || date.getUTCDate()));
    date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() + interval);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(originalDay, lastDay));
  } else return null;
  const next = date.getTime();
  if (recurrence.until && next > Date.parse(recurrence.until)) return null;
  return next;
}

function normalizePublicHandle(value) {
  const handle = String(value || '').trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9][a-z0-9_.-]{2,23}$/.test(handle) ? handle : null;
}

function normalizeTranscript(value) {
  const text = String(value ?? '').replace(/\u0000/g, '').trim();
  if (!text || text.length > 12000) throw new TypeError('Transkrip harus berisi 1–12.000 karakter.');
  return text;
}

function normalizeEditSnapshot(message, at = new Date().toISOString()) {
  if (!message || typeof message.text !== 'string' || message.encryption || message.encrypted || message.viewOnce || message.viewOnceText || message.deletedForEveryone) return null;
  const text = message.text.slice(0, 10000);
  if (!text) return null;
  return { text, editedAt: at };
}

function normalizeForwardPrivacy(input = {}) {
  const mode = String(input.mode || 'attributed').toLowerCase();
  if (!['attributed', 'copy'].includes(mode)) throw new TypeError('Mode forward harus attributed atau copy.');
  return { mode, includeCaption: input.includeCaption !== false };
}

function hasStickerPackAccess(database, userId, mediaId) {
  if (!database || typeof userId !== 'string' || typeof mediaId !== 'string') return false;
  const installed = new Set((database.stickerPackInstalls || []).filter(row => row.userId === userId).map(row => row.packId));
  return (database.stickerPacks || []).some(pack =>
    (pack.visibility === 'public' || installed.has(pack.id)) && Array.isArray(pack.mediaIds) && pack.mediaIds.includes(mediaId)
  );
}

function normalizeMediaEdit(input, kind) {
  const start = Number(input?.startSeconds ?? input?.start ?? 0);
  const duration = Number(input?.durationSeconds ?? input?.duration);
  const maxDuration = kind === 'gif' ? 12 : kind === 'video' ? 60 : 600;
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(duration) || duration <= 0 || duration > maxDuration || start + duration > 3600) {
    throw new TypeError(`Rentang ${kind} tidak valid. Durasi maksimal ${maxDuration} detik.`);
  }
  return { start, duration };
}

module.exports = {
  MAX_RECURRENCES,
  MAX_RECURRENCE_HORIZON_MS,
  normalizeRecurrence,
  nextRecurringAt,
  normalizePublicHandle,
  normalizeTranscript,
  normalizeEditSnapshot,
  normalizeForwardPrivacy,
  hasStickerPackAccess,
  normalizeMediaEdit
};
