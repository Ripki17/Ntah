'use strict';

const AUTOMOD_TYPES = new Set(['keyword', 'links', 'mention_spam', 'caps_ratio', 'repeated_message']);
const AUTOMOD_ACTIONS = new Set(['block', 'flag']);

function normalizeAutomodRule(input, id, now) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const type = String(input.type || '');
  const action = String(input.action || 'block');
  if (!AUTOMOD_TYPES.has(type) || !AUTOMOD_ACTIONS.has(action)) return null;
  const rule = { id: String(input.id || id('amr_')).slice(0, 100), name: String(input.name || type).trim().slice(0, 80), type, action, enabled: input.enabled !== false, createdAt: input.createdAt || now() };
  if (type === 'keyword') {
    const keyword = String(input.keyword || '').trim().toLocaleLowerCase().slice(0, 80);
    if (keyword.length < 2) return null;
    rule.keyword = keyword;
  } else if (type === 'mention_spam') rule.threshold = Math.max(3, Math.min(20, Number(input.threshold) || 6));
  else if (type === 'caps_ratio') {
    rule.ratio = Math.max(0.65, Math.min(1, Number(input.ratio) || 0.8));
    rule.minLength = Math.max(8, Math.min(200, Number(input.minLength) || 20));
  } else if (type === 'repeated_message') {
    rule.threshold = Math.max(2, Math.min(6, Number(input.threshold) || 3));
    rule.windowSeconds = Math.max(10, Math.min(600, Number(input.windowSeconds) || 60));
  }
  return rule;
}

function evaluateAutomod(rules, text, recentMessages = [], senderId = '') {
  const body = String(text || '').trim();
  if (!body) return null;
  for (const rule of (Array.isArray(rules) ? rules : []).filter(r => r && r.enabled !== false)) {
    let matched = false, detail = '';
    switch (rule.type) {
      case 'keyword':
        matched = body.toLocaleLowerCase().includes(String(rule.keyword || '').toLocaleLowerCase());
        detail = matched ? `Kata/frasa terlarang: ${rule.keyword}` : '';
        break;
      case 'links':
        matched = /(?:https?:\/\/|www\.)\S+/i.test(body);
        detail = matched ? 'Tautan tidak diizinkan di channel ini.' : '';
        break;
      case 'mention_spam': {
        const count = (body.match(/@[a-z0-9_]{2,32}/gi) || []).length;
        matched = count >= (Number(rule.threshold) || 6);
        detail = matched ? `Terlalu banyak mention (${count}).` : '';
        break;
      }
      case 'caps_ratio': {
        const letters = body.match(/[A-Za-zÀ-ÖØ-Þ]/g) || [];
        const upper = body.match(/[A-ZÀ-ÖØ-Þ]/g) || [];
        matched = letters.length >= (Number(rule.minLength) || 20) && upper.length / Math.max(1, letters.length) >= (Number(rule.ratio) || 0.8);
        detail = matched ? 'Rasio huruf kapital melewati batas.' : '';
        break;
      }
      case 'repeated_message': {
        const normalized = body.toLocaleLowerCase().replace(/\s+/g, ' ');
        const since = Date.now() - (Number(rule.windowSeconds) || 60) * 1000;
        const repeats = (Array.isArray(recentMessages) ? recentMessages : []).filter(m => m && m.senderId === senderId && String(m.text || '').toLocaleLowerCase().replace(/\s+/g, ' ') === normalized && Date.parse(m.createdAt || 0) >= since).length;
        matched = repeats >= Math.max(1, (Number(rule.threshold) || 3) - 1);
        detail = matched ? 'Pesan berulang terlalu sering.' : '';
        break;
      }
      default: break;
    }
    if (matched) return { ruleId: rule.id, ruleName: rule.name, type: rule.type, action: rule.action, detail };
  }
  return null;
}

module.exports = { normalizeAutomodRule, evaluateAutomod, AUTOMOD_TYPES, AUTOMOD_ACTIONS };
