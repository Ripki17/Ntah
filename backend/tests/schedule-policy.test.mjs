import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../lib/schedule-policy.js';

test('scheduled message accepts timestamps 30 seconds to one year ahead', () => {
  const now = 1_800_000_000_000;
  assert.equal(policy.normalizeScheduledAt(now + 30_000, now), now + 30_000);
  assert.equal(policy.normalizeScheduledAt(now + policy.MAX_SCHEDULE_HORIZON_MS, now), now + policy.MAX_SCHEDULE_HORIZON_MS);
});

test('scheduled message rejects past, too-soon, invalid, and over-one-year timestamps', () => {
  const now = 1_800_000_000_000;
  assert.equal(policy.normalizeScheduledAt(now - 1, now), null);
  assert.equal(policy.normalizeScheduledAt(now + 29_999, now), null);
  assert.equal(policy.normalizeScheduledAt('not-a-date', now), null);
  assert.equal(policy.normalizeScheduledAt(now + policy.MAX_SCHEDULE_HORIZON_MS + 1, now), null);
});
