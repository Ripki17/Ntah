'use strict';

const crypto = require('node:crypto');

function notificationPreferences(user) {
  const raw = user?.settings?.notificationPreferences;
  const settings = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: settings.enabled !== false,
    messages: settings.messages !== false,
    calls: settings.calls !== false,
    reminders: settings.reminders !== false,
    showPreview: settings.showPreview === true
  };
}

function notificationAllowed(user, payload) {
  const prefs = notificationPreferences(user);
  if (!prefs.enabled) return false;
  const type = String(payload?.category || payload?.t || 'message');
  if (type === 'call' || type === 'call_invite') return prefs.calls;
  if (type === 'reminder') return prefs.reminders;
  return prefs.messages;
}

function buildPushPayload(user, payload) {
  const prefs = notificationPreferences(user);
  const out = Object.fromEntries(Object.entries(payload || {}).map(([key, value]) => [String(key), String(value ?? '')]));
  if (!prefs.showPreview) {
    if ('name' in out) out.name = 'Pesan baru';
    delete out.body;
    delete out.text;
    delete out.preview;
  }
  return out;
}

function createPushDelivery({ db, saveDb, sendToToken, now = () => Date.now(), maxAttempts = 8, maxQueue = 2000 }) {
  if (!Array.isArray(db.pushQueue)) db.pushQueue = [];
  let draining = false;

  async function enqueue(userId, payload) {
    const user = (db.users || []).find(row => row.id === userId && !row.banned);
    if (!user || !notificationAllowed(user, payload)) return { queued: false, reason: 'disabled' };
    const tokens = (db.pushTokens || []).filter(row => row.userId === userId && typeof row.token === 'string' && row.token.length > 20);
    if (!tokens.length) return { queued: false, reason: 'no_tokens' };
    const queue = db.pushQueue;
    const key = crypto.randomUUID();
    const item = {
      id: `pjob_${key}`,
      userId,
      payload: Object.fromEntries(Object.entries(payload || {}).map(([key, value]) => [String(key), String(value ?? '')])),
      state: 'pending',
      attempts: 0,
      deliveredTokenIds: [],
      createdAt: new Date(now()).toISOString(),
      nextAttemptAt: now(),
      lastError: ''
    };
    queue.push(item);
    if (queue.length > maxQueue) {
      const removable = queue.filter(row => row.state === 'sent' || row.state === 'dead').slice(0, queue.length - maxQueue);
      const removeIds = new Set(removable.map(row => row.id));
      db.pushQueue = queue.filter(row => !removeIds.has(row.id)).slice(-maxQueue);
    }
    await saveDb();
    return { queued: true, id: item.id };
  }

  async function drain(limit = 20) {
    if (draining) return { processed: 0, busy: true };
    draining = true;
    let processed = 0;
    try {
      const timestamp = now();
      const jobs = db.pushQueue.filter(row => row.state === 'pending' && Number(row.nextAttemptAt || 0) <= timestamp).slice(0, limit);
      for (const job of jobs) {
        const user = (db.users || []).find(row => row.id === job.userId && !row.banned);
        if (!user || !notificationAllowed(user, job.payload)) {
          job.state = 'dead'; job.lastError = 'notification_disabled_or_user_missing'; processed++; continue;
        }
        const tokens = (db.pushTokens || []).filter(row => row.userId === job.userId && typeof row.token === 'string' && row.token.length > 20);
        if (!tokens.length) { job.state = 'sent'; job.lastError = 'no_registered_tokens'; processed++; continue; }
        try {
          for (const tokenRow of tokens) {
            if ((job.deliveredTokenIds || []).includes(tokenRow.id)) continue;
            const device = tokenRow.deviceId ? (db.devices || []).find(row => row.userId === tokenRow.userId && row.deviceId === tokenRow.deviceId) : null;
            if (device && device.active === false) {
              db.pushTokens = db.pushTokens.filter(row => row.id !== tokenRow.id);
              continue;
            }
            const result = await sendToToken(tokenRow, buildPushPayload(user, job.payload));
            if (result?.invalidToken) {
              db.pushTokens = db.pushTokens.filter(row => row.id !== tokenRow.id);
              continue;
            }
            if (!result?.ok) throw new Error(result?.error || 'push_provider_failed');
            job.deliveredTokenIds ||= [];
            job.deliveredTokenIds.push(tokenRow.id);
            tokenRow.lastSeenAt = new Date(now()).toISOString();
          }
          job.state = 'sent'; job.sentAt = new Date(now()).toISOString(); job.lastError = '';
        } catch (error) {
          job.attempts = Number(job.attempts || 0) + 1;
          job.lastError = String(error?.message || error).slice(0, 300);
          if (job.attempts >= maxAttempts) job.state = 'dead';
          else {
            job.nextAttemptAt = now() + Math.min(60 * 60 * 1000, 1000 * (2 ** Math.min(job.attempts, 12))) + Math.floor(Math.random() * 500);
          }
        }
        processed++;
      }
      if (processed) await saveDb();
      return { processed, busy: false };
    } finally {
      draining = false;
    }
  }

  function prune(retainMs = 7 * 24 * 60 * 60 * 1000) {
    const cutoff = now() - retainMs;
    db.pushQueue = db.pushQueue.filter(row => {
      const stamp = Date.parse(row.sentAt || row.createdAt || '') || 0;
      return !(['sent', 'dead'].includes(row.state) && stamp < cutoff);
    });
  }

  return { enqueue, drain, prune };
}

module.exports = { notificationPreferences, notificationAllowed, buildPushPayload, createPushDelivery };
