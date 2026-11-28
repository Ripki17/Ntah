'use strict';

const crypto = require('node:crypto');
const dns = require('node:dns').promises;
const net = require('node:net');
const TIMEOUT_MS = 25000;
const MAX_RESPONSE_BYTES = 1_000_000;
const API = Object.freeze({
  gemini: 'https://api.ikyyxd.my.id/ai/gemini',
  ytplayv4: 'https://api.ikyyxd.my.id/search/ytplayv4',
  unlimited: 'https://api.ikyyxd.my.id/ai/unliai',
  claude: 'https://api-faa.my.id/faa/claude-ai',
  flux: 'https://api-faa.my.id/faa/fluxai',
  publicai: 'https://api-faa.my.id/faa/publicai',
  ocr: 'https://api-faa.my.id/faa/ocr'
});
const BLOCKED_PROMPT = /(?:\b(?:porn(?:ography)?|nsfw|nude|naked|explicit sexual|suicid(?:e|al)|self[- ]?harm|graphic gore|dismember(?:ment)?|how to make (?:a )?(?:bomb|weapon)|build (?:a )?(?:bomb|weapon))\b|pornografi|konten porno|telanjang|seks eksplisit|bunuh diri|menyakiti diri|melukai diri|melakukan self[- ]?harm|cara membuat (?:bom|senjata)|merakit (?:bom|senjata)|bahan peledak)/i;

function assertSafePrompt(value) {
  const prompt = String(value || '').trim();
  if (!prompt) throw new Error('Masukkan pertanyaan atau prompt terlebih dahulu.');
  if (prompt.length > 2500) throw new Error('Prompt maksimal 2.500 karakter.');
  if (BLOCKED_PROMPT.test(prompt)) throw new Error('Permintaan ini tidak dapat diproses oleh AI R,K,A CHAT. Coba topik yang aman dan sesuai usia.');
  return prompt;
}

function isPublicAddress(address) {
  const version = net.isIP(address);
  if (version === 4) {
    const parts = address.split('.').map(Number);
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) || (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) return false;
    return true;
  }
  if (version === 6) {
    const value = address.toLowerCase();
    if (value === '::' || value === '::1' || value.startsWith('fc') || value.startsWith('fd') ||
      /^fe[89ab]/.test(value) || value.startsWith('ff') || value.startsWith('2001:db8:')) return false;
    const mapped = value.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicAddress(mapped[1]);
    return true;
  }
  return false;
}

async function publicHttpsUrl(value, lookup = dns.lookup) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw new Error('URL gambar tidak valid.'); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('OCR hanya menerima URL HTTPS publik. Jangan gunakan tautan privat atau internal.');
  }
  const literal = net.isIP(host);
  const addresses = literal ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(item => !isPublicAddress(item.address))) {
    throw new Error('OCR menolak host yang mengarah ke jaringan privat atau alamat non-publik.');
  }
  return url.toString();
}

function extractText(value, depth = 0) {
  if (depth > 5 || value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(item => extractText(item, depth + 1)).filter(Boolean).join('\n');
  if (typeof value !== 'object') return '';
  for (const key of ['result','answer','response','text','message','content','output','data','transcript','ocr']) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    if (candidate && typeof candidate === 'object') {
      const nested = extractText(candidate, depth + 1);
      if (nested) return nested;
    }
  }
  return '';
}

async function getJson(endpoint, parameter, value) {
  const url = new URL(endpoint);
  url.searchParams.set(parameter, String(value));
  const response = await fetch(url, { method: 'GET', headers: { Accept: 'application/json, text/plain' }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' });
  const raw = await response.text();
  if (Buffer.byteLength(raw, 'utf8') > MAX_RESPONSE_BYTES) throw new Error('Respons provider melewati batas ukuran 1 MB.');
  let data;
  try { data = JSON.parse(raw); } catch { data = { result: raw }; }
  if (!response.ok) throw new Error(`Provider AI gagal (HTTP ${response.status}).`);
  if (data && typeof data === 'object' && (data.ok === false || data.status === false)) throw new Error(String(data.error || data.message || 'Provider menolak permintaan.').slice(0, 240));
  return data;
}

function sessionFor(sender) {
  if (!global.db || typeof global.db !== 'object') global.db = {};
  if (!global.db.aiSessions || typeof global.db.aiSessions !== 'object') global.db.aiSessions = {};
  const key = String(sender || 'unknown').slice(0, 120);
  if (!global.db.aiSessions[key]) global.db.aiSessions[key] = crypto.randomUUID();
  return global.db.aiSessions[key];
}

function formatSearchResults(data) {
  const rows = Array.isArray(data) ? data : (data?.result || data?.results || data?.data || data?.videos || []);
  if (!Array.isArray(rows) || !rows.length) {
    const text = extractText(data);
    return text || 'Belum ada hasil pencarian yang bisa ditampilkan.';
  }
  return rows.slice(0, 5).map((item, index) => {
    const title = String(item.title || item.name || item.videoTitle || `Hasil ${index + 1}`).slice(0, 180);
    const channel = String(item.channel || item.author || item.uploader || '').slice(0, 100);
    const duration = String(item.duration || item.timestamp || '').slice(0, 30);
    const link = String(item.url || item.link || item.videoUrl || '').slice(0, 500);
    return `${index + 1}. ${title}${channel ? `\n   Channel: ${channel}` : ''}${duration ? ` · ${duration}` : ''}${/^https:\/\//i.test(link) ? `\n   ${link}` : ''}`;
  }).join('\n\n');
}

async function runProvider(command, text, m, ctx) {
  const query = assertSafePrompt(text || m.quoted?.text || '');
  if (command === 'gemini') {
    const sessionId = sessionFor(m.sender);
    const url = new URL(API.gemini); url.searchParams.set('text', query); url.searchParams.set('sessionsId', sessionId);
    const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' });
    const raw = await response.text(); if (Buffer.byteLength(raw) > MAX_RESPONSE_BYTES) throw new Error('Respons Gemini terlalu besar.');
    let data; try { data = JSON.parse(raw); } catch { data = { result: raw }; }
    if (!response.ok || data?.ok === false) throw new Error(`Gemini provider gagal (HTTP ${response.status}).`);
    return extractText(data) || 'Gemini tidak mengembalikan teks jawaban.';
  }
  if (command === 'unlimited') {
    const data = await getJson(API.unlimited, 'teks', query);
    return extractText(data) || 'Unlimited AI tidak mengembalikan teks jawaban.';
  }
  if (command === 'claude') {
    const data = await getJson(API.claude, 'text', query);
    return extractText(data) || 'Claude provider tidak mengembalikan teks jawaban.';
  }
  if (command === 'publicai') {
    const data = await getJson(API.publicai, 'text', query);
    return extractText(data) || 'PublicAI tidak mengembalikan teks jawaban.';
  }
  if (command === 'flux') {
    const data = await getJson(API.flux, 'text', query);
    const imageUrl = String(data?.url || data?.image || data?.result?.url || data?.result?.image || data?.data?.url || '').trim();
    if (imageUrl && /^https:\/\//i.test(imageUrl)) {
      await ctx.shorekeeper.sendMessage(m.chat, { image: { url: imageUrl }, caption: 'Hasil FluxAI. Periksa hak penggunaan gambar sebelum membagikannya.' });
      return false;
    }
    return extractText(data) || 'FluxAI selesai, tetapi provider tidak mengembalikan URL gambar yang dikenali.';
  }
  if (command === 'ytplayv4') {
    const data = await getJson(API.ytplayv4, 'q', query);
    return `Hasil pencarian YouTube Music (maksimal 5):\n\n${formatSearchResults(data)}\n\nGunakan tautan resmi untuk membuka konten dan patuhi hak cipta.`;
  }
  if (command === 'ocr') {
    const imageUrl = await publicHttpsUrl(query);
    const data = await getJson(API.ocr, 'url', imageUrl);
    return `Hasil OCR:\n${extractText(data) || 'Provider tidak menemukan teks yang dapat dibaca.'}`;
  }
  throw new Error('Provider belum dikenali.');
}

const handler = async (m, { text, command, reply, prefix, shorekeeper }) => {
  const aliases = {
    gemini: 'gemini', geminiai: 'gemini', unliai: 'unlimited', unlimitedai: 'unlimited',
    claudeai: 'claude', claude: 'claude', publicai: 'publicai', fluxai: 'flux', flux: 'flux',
    ytplayv4: 'ytplayv4', ytmusic: 'ytplayv4', ocr: 'ocr'
  };
  const provider = aliases[String(command || '').toLowerCase()];
  if (!provider) return false;
  const input = String(text || '').trim();
  if (!input) {
    const examples = { gemini: 'halo, jelaskan fitur R,K,A CHAT', unlimited: 'buat ringkasan materi energi', claude: 'jelaskan konsep REST API', publicai: 'apa itu JSON?', flux: 'ilustrasi kota futuristik saat senja', ytplayv4: 'judul lagu atau nama artis', ocr: 'https://example.com/public-image.png' };
    await reply(`Contoh penggunaan:\n${prefix || '.'}${command} ${examples[provider]}`);
    return false;
  }
  try {
    const result = await runProvider(provider, input, m, { shorekeeper });
    if (result !== false && result) await reply(String(result).slice(0, 12000));
    return false;
  } catch (error) {
    await reply(`Provider ${provider} gagal: ${String(error?.message || error).slice(0, 260)}`);
    return false;
  }
};
handler.command = ['gemini','geminiai','unliai','unlimitedai','claudeai','claude','publicai','fluxai','flux','ytplayv4','ytmusic','ocr'];
handler.help = ['gemini <pertanyaan>','unliai <pertanyaan>','claudeai <pertanyaan>','publicai <pertanyaan>','fluxai <prompt gambar>','ytplayv4 <judul/artis>','ocr <url gambar publik HTTPS>'];
handler.tags = ['ai','search','tools'];

module.exports = require('./hitoshi-compat.cjs').adapt(handler);
module.exports.runProvider = runProvider;
module.exports.assertSafePrompt = assertSafePrompt;
module.exports.publicHttpsUrl = publicHttpsUrl;
module.exports.isPublicAddress = isPublicAddress;
module.exports.extractText = extractText;
