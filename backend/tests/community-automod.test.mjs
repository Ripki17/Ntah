import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { normalizeAutomodRule, evaluateAutomod } = require('../lib/community-automod.js');

const id = prefix => `${prefix}test`;
const now = () => '2026-11-01T00:00:00.000Z';

test('keyword AutoMod rule is normalized and bounded', () => {
  const rule = normalizeAutomodRule({ type: 'keyword', keyword: '  SCAM phrase ', action: 'block' }, id, now);
  assert.equal(rule.keyword, 'scam phrase');
  assert.equal(rule.action, 'block');
  assert.equal(normalizeAutomodRule({ type: 'keyword', keyword: 'x' }, id, now), null);
  assert.equal(normalizeAutomodRule({ type: 'unsupported' }, id, now), null);
});

test('AutoMod detects links and mention floods only in submitted channel messages', () => {
  const rules = [
    { id: 'link', name: 'Link filter', type: 'links', action: 'block', enabled: true },
    { id: 'mentions', name: 'Mention flood', type: 'mention_spam', threshold: 3, action: 'flag', enabled: true }
  ];
  assert.equal(evaluateAutomod(rules, 'cek https://example.com')?.ruleId, 'link');
  assert.equal(evaluateAutomod(rules, '@aa @bb @cc', [], 'user')?.action, 'flag');
  assert.equal(evaluateAutomod(rules, 'pesan biasa', [], 'user'), null);
});

test('caps and repeated-message rules use bounded thresholds', () => {
  const caps = { id: 'caps', type: 'caps_ratio', ratio: 0.7, minLength: 10, action: 'block', enabled: true };
  assert.equal(evaluateAutomod([caps], 'THIS IS A VERY LOUD MESSAGE')?.type, 'caps_ratio');
  const repeated = { id: 'repeat', type: 'repeated_message', threshold: 3, windowSeconds: 90, action: 'flag', enabled: true };
  const recent = [
    { senderId: 'alice', text: 'same text', createdAt: new Date().toISOString() },
    { senderId: 'alice', text: 'same   text', createdAt: new Date().toISOString() }
  ];
  assert.equal(evaluateAutomod([repeated], 'same text', recent, 'alice')?.type, 'repeated_message');
  assert.equal(evaluateAutomod([repeated], 'same text', recent, 'bob'), null);
});
