'use strict';

const MIN_SCHEDULE_LEAD_MS = 30_000;
const MAX_SCHEDULE_HORIZON_MS = 365 * 24 * 60 * 60 * 1000;

function normalizeScheduledAt(value, nowMs = Date.now()) {
  const at = typeof value === 'number' ? value : Date.parse(value || '');
  if (!Number.isFinite(at) || at < nowMs + MIN_SCHEDULE_LEAD_MS || at > nowMs + MAX_SCHEDULE_HORIZON_MS) return null;
  return Math.trunc(at);
}

module.exports = { MIN_SCHEDULE_LEAD_MS, MAX_SCHEDULE_HORIZON_MS, normalizeScheduledAt };
