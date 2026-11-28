'use strict';

const crypto = require('node:crypto');

const PROVIDERS = Object.freeze({
  gemini: { url: 'https://api.ikyyxd.my.id/ai/gemini', param: 'text', sessionParam: 'sessionsId' },
  unlimited: { url: 'https://api.ikyyxd.my.id/ai/unliai', param: 'teks' },
  claude: { url: 'https://api-faa.my.id/faa/claude-ai', param: 'text' },
  publicai: { url: 'https://api-faa.my.id/faa/publicai', param: 'text' }
});
const BLOCKED_INPUT = /(?:\b(?:how to (?:kill|hurt|injure) myself|suicide method|self[- ]?harm method|how to make (?:a )?(?:bomb|explosive|gun)|build (?:a )?(?:bomb|weapon)|explicit sexual roleplay|pornography)\b|metode bunuh diri|cara bunuh diri|cara menyakiti diri|cara melukai diri|cara membuat (?:bom|senjata)|merakit (?:bom|senjata)|bahan peledak|pornografi|konten porno|seks eksplisit)/i;
const BLOCKED_OUTPUT = /(?:\b(?:step[- ]by[- ]step (?:instructions? )?to (?:make|build) (?:a )?(?:bomb|explosive|firearm)|suicide method|how to conceal self[- ]harm|explicit sexual content involving (?:a )?(?:minor|child))\b|langkah (?:membuat|merakit) (?:bom|senjata)|metode bunuh diri|cara menyembunyikan self[- ]?harm|konten seksual eksplisit (?:tentang|melibatkan) anak)/i;

function extractText(value, depth = 0) {
  if (depth > 5 || value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(item => extractText(item, depth + 1)).filter(Boolean).join('\n');
  if (typeof value !== 'object') return '';
  for (const key of ['result', 'answer', 'response', 'text', 'message', 'content', 'output', 'data']) {
    const child = value[key];
    if (typeof child === 'string' && child.trim()) return child.trim();
    if (child && typeof child === 'object') {
      const nested = extractText(child, depth + 1);
      if (nested) return nested;
    }
  }
  return '';
}

function safeInput(value) {
  const text = String(value || '').trim();
  if (!text) throw new Error('Pesan kosong.');
  if (text.length > 12000) throw new Error('Konteks AI terlalu panjang.');
  if (BLOCKED_INPUT.test(text)) throw new Error('Permintaan ini tidak dapat dibantu. Kamu bisa bertanya dengan fokus pada keselamatan, pencegahan, atau informasi umum yang aman.');
  return text;
}

function safeOutput(value) {
  const text = String(value || '').trim().slice(0, 10000);
  if (!text) throw new Error('Provider AI tidak mengembalikan jawaban.');
  if (BLOCKED_OUTPUT.test(text)) return 'Maaf, aku tidak dapat menampilkan instruksi yang dapat membahayakan seseorang. Aku bisa membantu dengan informasi pencegahan dan alternatif yang aman.';
  return text;
}

function getSession(db, userId) {
  if (!db.aiProviderSessions || typeof db.aiProviderSessions !== 'object' || Array.isArray(db.aiProviderSessions)) db.aiProviderSessions = {};
  const key = String(userId || 'unknown').slice(0, 120);
  if (!db.aiProviderSessions[key]) db.aiProviderSessions[key] = crypto.randomUUID();
  return db.aiProviderSessions[key];
}

function providerOrder(db, userId, requested) {
  const name = String(requested || process.env.RKA_AI_PROVIDER || 'rotate').toLowerCase();
  if (name !== 'rotate' && name !== 'auto' && name !== 'round-robin') {
    if (!PROVIDERS[name]) throw new Error('RKA_AI_PROVIDER harus rotate, gemini, unlimited, claude, atau publicai.');
    return [name];
  }
  const configured = String(process.env.RKA_AI_PROVIDER_ORDER || 'gemini,unlimited,claude,publicai')
    .split(',').map(item => item.trim().toLowerCase()).filter((item, index, list) => PROVIDERS[item] && list.indexOf(item) === index);
  const order = configured.length ? configured : ['gemini', 'unlimited', 'claude', 'publicai'];
  if (!db.aiProviderRotation || typeof db.aiProviderRotation !== 'object' || Array.isArray(db.aiProviderRotation)) db.aiProviderRotation = {};
  const key = String(userId || 'unknown').slice(0, 120);
  const cursor = Number(db.aiProviderRotation[key] || 0);
  const offset = Number.isFinite(cursor) ? Math.abs(cursor) % order.length : 0;
  return order.slice(offset).concat(order.slice(0, offset));
}

async function callProvider({ name, db, userId, prompt, fetchImpl, timeoutMs }) {
  const config = PROVIDERS[name];
  const url = new URL(config.url);
  url.searchParams.set(config.param, prompt);
  if (config.sessionParam) url.searchParams.set(config.sessionParam, getSession(db, userId));
  const response = await fetchImpl(url, {
    method: 'GET', headers: { Accept: 'application/json, text/plain' },
    signal: AbortSignal.timeout(timeoutMs), redirect: 'error'
  });
  const raw = await response.text();
  if (Buffer.byteLength(raw, 'utf8') > 1_000_000) throw new Error('Respons AI melewati batas 1 MB.');
  let data;
  try { data = JSON.parse(raw); } catch { data = { result: raw }; }
  if (!response.ok || data?.ok === false || data?.status === false) throw new Error(`Provider ${name} gagal (HTTP ${response.status}).`);
  const answer = safeOutput(extractText(data));
  return { provider: name, answer, sessionId: config.sessionParam ? getSession(db, userId) : null };
}

async function requestAssistant({ db, userId, text, provider = process.env.RKA_AI_PROVIDER || 'rotate', fetchImpl = fetch, timeoutMs = 25000 }) {
  const prompt = safeInput(text);
  const candidates = providerOrder(db, userId, provider);
  const errors = [];
  for (const name of candidates) {
    try {
      const result = await callProvider({ name, db, userId, prompt, fetchImpl, timeoutMs });
      if (candidates.length > 1) {
        const configured = String(process.env.RKA_AI_PROVIDER_ORDER || 'gemini,unlimited,claude,publicai')
          .split(',').map(item => item.trim().toLowerCase()).filter((item, index, list) => PROVIDERS[item] && list.indexOf(item) === index);
        const order = configured.length ? configured : ['gemini', 'unlimited', 'claude', 'publicai'];
        if (!db.aiProviderRotation || typeof db.aiProviderRotation !== 'object' || Array.isArray(db.aiProviderRotation)) db.aiProviderRotation = {};
        const key = String(userId || 'unknown').slice(0, 120);
        db.aiProviderRotation[key] = (order.indexOf(name) + 1) % order.length;
      }
      return result;
    } catch (error) {
      errors.push({ provider: name, message: error?.message || 'Gagal tanpa detail.' });
      // A malformed/oversized result is a provider failure too; try the next safe provider.
    }
  }
  if (candidates.length === 1) throw new Error(errors[0]?.message || 'Provider AI gagal.');
  const detail = errors.map(item => `${item.provider}: ${item.message}`).join('; ').slice(0, 500);
  throw new Error(`Semua provider AI sedang tidak tersedia. ${detail}`);
}

module.exports = { PROVIDERS, extractText, safeInput, safeOutput, getSession, providerOrder, requestAssistant };
