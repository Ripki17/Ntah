import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { dayKey, recordDirectMessageStreak, directMessageStreakState } = require('../lib/streaks.js');

function direct() { return { id: 'dm_1', type: 'direct', members: ['alice', 'bob'] }; }

test('streak day key uses Asia/Jakarta calendar day', () => {
  assert.equal(dayKey(Date.parse('2026-10-31T17:30:00Z'), 'Asia/Jakarta'), '2026-11-01');
});

test('one participant is not enough; both participants complete the day', () => {
  const db = { nativeStreaks: [] };
  let state = recordDirectMessageStreak(db, direct(), 'alice', Date.parse('2026-10-31T03:00:00Z'));
  assert.equal(state.count, 0);
  assert.equal(state.todaySenders.length, 1);
  state = recordDirectMessageStreak(db, direct(), 'bob', Date.parse('2026-10-31T04:00:00Z'));
  assert.equal(state.count, 1);
  assert.deepEqual(state.todaySenders.sort(), ['alice', 'bob']);
});

test('streak increments only for consecutive mutually active days', () => {
  const db = { nativeStreaks: [] };
  const at = day => Date.parse(`${day}T03:00:00Z`);
  recordDirectMessageStreak(db, direct(), 'alice', at('2026-10-29'));
  recordDirectMessageStreak(db, direct(), 'bob', at('2026-10-29'));
  recordDirectMessageStreak(db, direct(), 'alice', at('2026-10-30'));
  const state = recordDirectMessageStreak(db, direct(), 'bob', at('2026-10-30'));
  assert.equal(state.count, 2);
});

test('group and bot-like conversations are excluded', () => {
  const db = { nativeStreaks: [] };
  assert.equal(recordDirectMessageStreak(db, { id: 'g1', type: 'group', members: ['a', 'b', 'c'] }, 'a'), null);
  assert.equal(recordDirectMessageStreak(db, { id: 'dm', type: 'direct', members: ['a'] }, 'a'), null);
  assert.equal(recordDirectMessageStreak({ nativeStreaks: [], bots: [{ id: 'helperbot' }] }, { id: 'dm_bot', type: 'direct', members: ['a', 'helperbot'] }, 'a'), null);
  assert.equal(recordDirectMessageStreak({ nativeStreaks: [] }, { id: 'dm_assistant', type: 'direct', members: ['a', 'bot_asisten'] }, 'a'), null);
  assert.equal(db.nativeStreaks.length, 0);
});


test('streak sync returns state only for a conversation member', () => {
  const db = { nativeStreaks: [] };
  const at = Date.parse('2026-10-31T03:00:00Z');
  recordDirectMessageStreak(db, direct(), 'alice', at);
  recordDirectMessageStreak(db, direct(), 'bob', at);
  const state = directMessageStreakState(db, direct(), 'alice', at);
  assert.equal(state.count, 1);
  assert.deepEqual(state.todaySenders.sort(), ['alice', 'bob']);
  assert.equal(directMessageStreakState(db, direct(), 'mallory', at), null);
});
