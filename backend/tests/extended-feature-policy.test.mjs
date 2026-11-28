import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../lib/extended-feature-policy.js';

test('recurrence validates bounded daily, weekly and monthly rules', () => {
  const first = Date.UTC(2026, 0, 31, 8);
  const daily = policy.normalizeRecurrence({ frequency: 'daily', interval: 2, occurrences: 4 }, first, first - 60000);
  assert.equal(daily.remainingOccurrences, 3);
  assert.equal(policy.nextRecurringAt(first, daily), first + 2 * 86400000);
  const monthly = policy.normalizeRecurrence({ frequency: 'monthly', occurrences: 2 }, first, first - 60000);
  const feb = policy.nextRecurringAt(first, monthly);
  assert.equal(new Date(feb).toISOString(), '2026-02-28T08:00:00.000Z');
  assert.equal(new Date(policy.nextRecurringAt(feb, monthly)).toISOString(), '2026-03-31T08:00:00.000Z');
});

test('recurrence rejects unknown frequency and caps count', () => {
  const first = Date.now() + 60000;
  assert.throws(() => policy.normalizeRecurrence({ frequency: 'everyday' }, first), TypeError);
  const row = policy.normalizeRecurrence({ frequency: 'weekly', occurrences: 999 }, first);
  assert.equal(row.remainingOccurrences, 99);
});

test('recurrence stops at its until date or remaining count', () => {
  const first = Date.UTC(2026, 0, 1);
  const row = { frequency: 'daily', interval: 1, remainingOccurrences: 2, until: new Date(first + 86400000).toISOString() };
  assert.equal(policy.nextRecurringAt(first, row), first + 86400000);
  assert.equal(policy.nextRecurringAt(first + 86400000, row), null);
  assert.equal(policy.nextRecurringAt(first, { ...row, remainingOccurrences: 0 }), null);
});

test('public handles are normalized and constrained', () => {
  assert.equal(policy.normalizePublicHandle('@RKA.Dev'), 'rka.dev');
  assert.equal(policy.normalizePublicHandle('x'), null);
  assert.equal(policy.normalizePublicHandle('bad handle'), null);
});

test('transcript and edit snapshots are bounded and privacy aware', () => {
  assert.equal(policy.normalizeTranscript(' hello '), 'hello');
  assert.throws(() => policy.normalizeTranscript(' '), TypeError);
  assert.equal(policy.normalizeEditSnapshot({ text: 'secret', encryption: { v: 1 } }), null);
  assert.equal(policy.normalizeEditSnapshot({ text: 'secret', encrypted: true }), null);
  assert.equal(policy.normalizeEditSnapshot({ text: 'secret', viewOnce: true }), null);
  assert.deepEqual(policy.normalizeEditSnapshot({ text: 'before' }, '2026-01-01'), { text: 'before', editedAt: '2026-01-01' });
});

test('forward privacy mode is explicit and media edits are bounded', () => {
  assert.deepEqual(policy.normalizeForwardPrivacy({ mode: 'copy', includeCaption: false }), { mode: 'copy', includeCaption: false });
  assert.throws(() => policy.normalizeForwardPrivacy({ mode: 'anonymous' }), TypeError);
  assert.deepEqual(policy.normalizeMediaEdit({ start: 2, duration: 5 }, 'gif'), { start: 2, duration: 5 });
  assert.throws(() => policy.normalizeMediaEdit({ start: 0, duration: 40 }, 'gif'), TypeError);
});

test('sticker media access is public or installation scoped', () => {
  const db = { stickerPacks: [
    { id: 'public', visibility: 'public', mediaIds: ['pub1'] },
    { id: 'private', visibility: 'private', mediaIds: ['priv1'] }
  ], stickerPackInstalls: [{ id: 'i1', userId: 'u1', packId: 'private' }] };
  assert.equal(policy.hasStickerPackAccess(db, 'u2', 'pub1'), true);
  assert.equal(policy.hasStickerPackAccess(db, 'u2', 'priv1'), false);
  assert.equal(policy.hasStickerPackAccess(db, 'u1', 'priv1'), true);
  assert.equal(policy.hasStickerPackAccess(db, 'u1', 'unknown'), false);
});
