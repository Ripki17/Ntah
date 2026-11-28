'use strict';

const PRESENCE_MODES = new Set(['everyone', 'contacts', 'nobody']);

function privacyMode(value, fallback = 'everyone') {
  if (value === true) return 'everyone';
  if (value === false) return 'nobody';
  const mode = String(value ?? '').trim().toLowerCase();
  return PRESENCE_MODES.has(mode) ? mode : fallback;
}

function isContactOf(subjectId, viewerId, db) {
  return (db?.contacts || []).some(row => row.ownerId === subjectId && row.contactUserId === viewerId);
}

function modeAllows(mode, subjectId, viewerId, db) {
  if (mode === 'nobody') return false;
  if (mode === 'contacts') return isContactOf(subjectId, viewerId, db);
  return true;
}

function buildPresenceEvent(subject, viewerId, online, db) {
  if (!subject || !viewerId || subject.id === viewerId) return null;
  const settings = subject.settings && typeof subject.settings === 'object' ? subject.settings : {};
  const showOnline = modeAllows(privacyMode(settings.onlineStatus), subject.id, viewerId, db);
  const showLastSeen = modeAllows(privacyMode(settings.lastSeen), subject.id, viewerId, db);
  return {
    t: 'presence',
    id: subject.id,
    online: showOnline ? !!online : null,
    hiddenOnline: !showOnline,
    ...(showLastSeen ? { seen: Number(subject.nativeSeen || Date.parse(subject.lastSeenAt || '') || 0) } : { hiddenSeen: true })
  };
}

function canSendTyping(sender, recipient) {
  if (!sender || !recipient) return false;
  if (sender.settings?.typingIndicators === false) return false;
  if (recipient.settings?.typingIndicators === false) return false;
  return true;
}

function createTypingThrottle({ minIntervalMs = 250, staleAfterMs = 5000, maxEntries = 8000 } = {}) {
  const entries = new Map();
  function prune(now) {
    for (const [key, value] of entries) {
      if (now - value.lastAt > staleAfterMs) entries.delete(key);
    }
    while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
  }
  return {
    allow(userId, conversationId, typing, at = Date.now()) {
      const key = `${String(userId)}:${String(conversationId)}`;
      const previous = entries.get(key);
      if (typing) {
        if (previous?.active && at - previous.lastAt < minIntervalMs) return false;
        entries.delete(key);
        entries.set(key, { active: true, lastAt: at });
        prune(at);
        return true;
      }
      if (!previous?.active) return false;
      entries.delete(key);
      entries.set(key, { active: false, lastAt: at });
      prune(at);
      return true;
    },
    size() { return entries.size; }
  };
}

module.exports = { PRESENCE_MODES, privacyMode, isContactOf, modeAllows, buildPresenceEvent, canSendTyping, createTypingThrottle };
