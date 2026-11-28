'use strict';

const { runProvider } = require('./rka-ai-providers.cjs');

const ALIASES = Object.freeze({
  ai: 'gemini', gemini: 'gemini', geminiai: 'gemini',
  unliai: 'unlimited', unlimitedai: 'unlimited',
  claude: 'claude', claudeai: 'claude',
  publicai: 'publicai', flux: 'flux', fluxai: 'flux',
  ytplayv4: 'ytplayv4', ytmusic: 'ytplayv4',
  ocr: 'ocr'
});
const EXAMPLES = Object.freeze({
  gemini: '.ai Jelaskan perbedaan HTTP dan HTTPS',
  unlimited: '.unliai Buat ringkasan tentang JSON',
  claude: '.claudeai Jelaskan konsep REST API',
  publicai: '.publicai Apa fungsi database?',
  flux: '.fluxai Ilustrasi kota futuristik saat senja',
  ytplayv4: '.ytplayv4 judul lagu atau nama artis',
  ocr: '.ocr https://example.com/gambar-publik.png'
});

function parseNativeAICommand(value) {
  const input = String(value || '').trim();
  const match = input.match(/^\.(ai|gemini|geminiai|unliai|unlimitedai|claude|claudeai|publicai|flux|fluxai|ytplayv4|ytmusic|ocr)(?:\s+([\s\S]*))?$/i);
  if (!match) return null;
  const command = match[1].toLowerCase();
  const provider = ALIASES[command];
  return { command, provider, input: String(match[2] || '').trim() };
}

function nativeAIHelp() {
  return [
    'R,K,A HAWIYA · AI & TOOLS',
    '',
    'AI percakapan:',
    EXAMPLES.gemini,
    EXAMPLES.unlimited,
    EXAMPLES.claude,
    EXAMPLES.publicai,
    '',
    'Media & utilitas:',
    EXAMPLES.flux,
    EXAMPLES.ytplayv4,
    EXAMPLES.ocr,
    '',
    'Catatan: YTPlayV4 hanya menampilkan hasil pencarian dan tautan resmi. OCR menerima URL gambar HTTPS publik yang kamu berikan; gambar privat di chat tidak dikirim ke provider.'
  ].join('\n');
}

async function handleNativeAICommand(message, transport) {
  const parsed = parseNativeAICommand(message.body || message.text || '');
  if (!parsed) return false;
  const chatId = String(message.chat || '');
  const reply = text => transport.sendMessage(chatId, String(text || ''));
  if (!parsed.input) {
    const example = EXAMPLES[parsed.provider] || EXAMPLES.gemini;
    await reply(`Format penggunaan:\n${example}`);
    return true;
  }
  try {
    const result = await runProvider(parsed.provider, parsed.input, message, { shorekeeper: transport });
    if (result !== false && result) await reply(String(result).slice(0, 12000));
  } catch (error) {
    await reply(`Provider ${parsed.provider} gagal: ${String(error?.message || error).slice(0, 260)}`);
  }
  return true;
}

module.exports = { parseNativeAICommand, nativeAIHelp, handleNativeAICommand, ALIASES, EXAMPLES };
