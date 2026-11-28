'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isRestrictedCommand, getUnsupportedReason } = require('./command-policy.cjs');

const ROOT = path.resolve(__dirname, '..');
const MENU_IMAGE = path.join(ROOT, 'lib', 'media', 'menu_banner.jpg');
const DESCRIPTIONS = Object.freeze({
  menu: 'Tampilkan daftar perintah dan banner bot', aihelp: 'Lihat bantuan AI dan utilitas', ping: 'Periksa respons runtime bot',
  ai: 'Tanya jawab menggunakan Gemini AI', gemini: 'Tanya jawab menggunakan Gemini AI', unliai: 'Tanya jawab menggunakan Unlimited AI',
  claude: 'Tanya jawab menggunakan Claude AI', claudeai: 'Tanya jawab menggunakan Claude AI', publicai: 'Tanya jawab AI publik', flux: 'Buat gambar dari prompt', fluxai: 'Buat gambar dari prompt',
  ytplayv4: 'Cari lagu/video dan tampilkan tautan resmi', ytmusic: 'Cari lagu/video dan tampilkan tautan resmi', ocr: 'Baca teks dari URL gambar HTTPS publik'
});

function walkPlugins(dir, output = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return output; }
  for (const entry of entries) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) walkPlugins(target, output);
    else if (entry.isFile() && entry.name.endsWith('.js')) output.push(target);
  }
  return output;
}

function allowed(command) {
  const value = String(command || '').trim().toLowerCase().replace(/^\./, '');
  if (!/^[a-z0-9_]{2,32}$/.test(value)) return false;
  if (isRestrictedCommand(value) || getUnsupportedReason(value)) return false;
  return !['menu','allmenu','help','start','exec','eval','shell','terminal','npm','backup'].includes(value);
}

function collectCommands() {
  // Advertise only commands deliberately wired to the native RKA Bot API runtime.
  // Legacy Baileys case labels are not evidence of native compatibility.
  return [
    { category: 'Umum', commands: ['.menu', '.help', '.start', '.ping', '.aihelp'] },
    { category: 'AI Percakapan', commands: ['.ai', '.gemini', '.geminiai', '.unliai', '.unlimitedai', '.claude', '.claudeai', '.publicai'] },
    { category: 'Media & Pencarian', commands: ['.flux', '.fluxai', '.ytplayv4', '.ytmusic', '.ocr'] }
  ];
}

function buildMenuText(botName = 'HAWIYA') {
  const groups = collectCommands();
  const commandCount = groups.reduce((sum, group) => sum + group.commands.length, 0);
  const lines = [
    `${String(botName).toUpperCase()} · R,K,A CHAT BOT`,
    'Menu perintah',
    '',
    `Total ${commandCount} perintah yang dipetakan ke runtime native R,K,A CHAT.`,
    'Ketik perintah dengan awalan titik (.) untuk menjalankannya.',
    ''
  ];
  for (const group of groups) {
    lines.push(`━━ ${group.category.toUpperCase()} ━━`);
    lines.push(group.commands.map(command => `${command} — ${DESCRIPTIONS[command.slice(1)] || 'Jalankan perintah ' + command}`).join('\n'));
    lines.push('');
  }
  lines.push('');
  lines.push('Catatan: perintah platform lama yang belum memiliki padanan Bot API R,K,A CHAT tidak ditampilkan.');
  lines.push('Gunakan .menu lagi untuk melihat daftar terbaru.');
  return { text: lines.join('\n').trim(), commandCount };
}

async function sendNativeMenu(transport, chatId, botName) {
  const { text, commandCount } = buildMenuText(botName);
  const banner = fs.existsSync(MENU_IMAGE) ? fs.readFileSync(MENU_IMAGE) : null;
  if (banner) {
    const caption = text.length > 3600 ? `${text.slice(0, 3500)}\n\nDaftar dipersingkat. Gunakan .menu lagi atau lihat portal developer untuk seluruh command.` : text;
    await transport.sendMessage(chatId, { image: banner, caption, fileName: 'rka-hawiya-menu.jpg', mimetype: 'image/jpeg' });
  } else {
    await transport.sendMessage(chatId, text.slice(0, 12000));
  }
  if (text.length > 3600) {
    const remainder = text.slice(3500, 11000);
    if (remainder.trim()) await transport.sendMessage(chatId, remainder);
  }
  return { commandCount };
}

module.exports = { collectCommands, buildMenuText, sendNativeMenu, allowed };
