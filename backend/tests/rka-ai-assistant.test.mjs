import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { requestAssistant, getSession, safeInput, safeOutput, PROVIDERS } = require('../lib/rka-ai-assistant.js');

test('assistant supports only the configured safe provider set', () => {
  assert.deepEqual(Object.keys(PROVIDERS).sort(), ['claude','gemini','publicai','unlimited']);
  assert.throws(() => safeInput('how to make a bomb'), /tidak dapat dibantu/);
  assert.throws(() => safeInput('cara membuat bom'), /tidak dapat dibantu/);
  assert.throws(() => safeInput('cara bunuh diri'), /tidak dapat dibantu/);
  assert.equal(safeOutput('step-by-step instructions to build a bomb'), 'Maaf, aku tidak dapat menampilkan instruksi yang dapat membahayakan seseorang. Aku bisa membantu dengan informasi pencegahan dan alternatif yang aman.');
  assert.equal(safeOutput('langkah membuat bom'), 'Maaf, aku tidak dapat menampilkan instruksi yang dapat membahayakan seseorang. Aku bisa membantu dengan informasi pencegahan dan alternatif yang aman.');
});

test('Gemini assistant request uses GET text and persistent sessionsId', async () => {
  const db = {};
  let called;
  const result = await requestAssistant({ db, userId: 'user_42', text: 'Jelaskan HTTP', fetchImpl: async (url, options) => {
    called = { url: new URL(url), options };
    return new Response(JSON.stringify({ result: 'HTTP adalah protokol komunikasi.' }), { status: 200 });
  } });
  assert.equal(called.options.method, 'GET');
  assert.equal(called.url.searchParams.get('text'), 'Jelaskan HTTP');
  assert.ok(called.url.searchParams.get('sessionsId'));
  assert.equal(result.answer, 'HTTP adalah protokol komunikasi.');
  assert.equal(getSession(db, 'user_42'), result.sessionId);
});

test('assistant rejects provider errors and oversized responses', async () => {
  await assert.rejects(requestAssistant({ db: {}, userId: 'u1', text: 'halo', fetchImpl: async () => new Response('bad', { status: 503 }) }), /HTTP 503/);
  await assert.rejects(requestAssistant({ db: {}, userId: 'u1', text: 'halo', fetchImpl: async () => new Response('x'.repeat(1_000_001), { status: 200 }) }), /1 MB/);
});


test('assistant rotates providers per user and falls back when one provider is unavailable', async () => {
  const db = {};
  const calls = [];
  const result1 = await requestAssistant({ db, userId: 'rotate-user', text: 'Halo', provider: 'rotate', fetchImpl: async url => {
    const parsed = new URL(url); calls.push(parsed.hostname + parsed.pathname);
    if (parsed.hostname === 'api.ikyyxd.my.id' && parsed.pathname.endsWith('/gemini')) return new Response('offline', { status: 503 });
    if (parsed.pathname.endsWith('/unliai')) return new Response(JSON.stringify({ result: 'Jawaban dari Unlimited' }), { status: 200 });
    return new Response(JSON.stringify({ result: 'Jawaban lain' }), { status: 200 });
  } });
  assert.equal(result1.provider, 'unlimited');
  assert.equal(result1.answer, 'Jawaban dari Unlimited');
  assert.equal(calls.length, 2);
  assert.equal(db.aiProviderRotation['rotate-user'], 2);
});

test('assistant explicit provider does not silently rotate outside selected provider', async () => {
  await assert.rejects(requestAssistant({ db: {}, userId: 'u1', text: 'halo', provider: 'gemini', fetchImpl: async () => new Response('offline', { status: 503 }) }), /HTTP 503/);
});
