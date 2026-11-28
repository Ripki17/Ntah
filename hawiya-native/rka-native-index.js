'use strict';

require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const { RkaChatBot } = require('./lib/rka-chat-client.cjs');
const { promptPairingCode } = require('./lib/pairing-prompt.cjs');
const { TokenVault } = require('./lib/token-vault.cjs');
const { RkaNativeTransport } = require('./lib/rka-transport.cjs');
const { makeNativeMessage, normalizeNativeCommand } = require('./lib/rka-message-adapter.cjs');
const { sendNativeMenu } = require('./lib/native-menu.cjs');
const { handleNativeAICommand, nativeAIHelp } = require('./lib/native-ai-router.cjs');

const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA, 'runtime-state.json');
const OFFSET_FILE = path.join(DATA, 'rka-offset.json');

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
  await fs.rename(temp, file);
}

async function loadToken(baseURL) {
  const secret = process.env.RKA_TOKEN_VAULT_SECRET || '';
  const vault = new TokenVault(process.env.RKA_TOKEN_FILE || './data/rka-bot-token.enc', secret);
  let token = await vault.load();
  if (token) return { token, vault, pairedNow: false };

  console.log(`[RKA] Memeriksa koneksi API: ${baseURL}`);
  console.log('[RKA] Mengecek backend R,K,A CHAT sebelum meminta kode pairing…');
  const health = await RkaChatBot.checkApiAvailability(baseURL);
  console.log(`[RKA] API terhubung (${health.brand}).`);
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║ PAIRING HAWIYA KE R,K,A CHAT                               ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('1. Buka aplikasi R,K,A CHAT dengan akun pemilik bot.');
  console.log('2. Masuk ke Bot Saya, pilih bot yang ingin disambungkan.');
  console.log('3. Tekan Pair ke Pterodactyl dan salin kode yang muncul.');
  console.log('4. Tempel kode itu di prompt console di bawah ini.');
  console.log('Kode berlaku 10 menit dan hanya dapat digunakan sekali.\n');
  const pairCode = await promptPairingCode();
  console.log('[RKA] Menukar kode pairing…');
  const paired = await RkaChatBot.exchangePairingCode(pairCode, baseURL, { skipHealthCheck: true });
  token = paired.token;
  await vault.save(token);
  console.log(`[RKA] Pairing berhasil untuk ${paired.id} (${paired.name}). Token disimpan terenkripsi di ${vault.file}.`);
  return { token, vault, pairedNow: true, paired };
}


async function main() {
  const baseURL = String(process.env.RKA_CHAT_API || 'https://rkachat.rkadesignpanel.my.id').trim().replace(/\/+$/, '');
  console.log(`[RKA] API target: ${baseURL}`);
  const { token } = await loadToken(baseURL);
  const state = await readJson(DB_FILE, { users: {}, groups: {}, settings: {} });
  global.db = state && typeof state === 'object' ? state : { users: {}, groups: {}, settings: {} };
  global.db.users ||= {}; global.db.groups ||= {}; global.db.settings ||= {};
  global.db.settings.isPublic = true;
  global.db.settings.prefixMode = true;
  global.db.settings.autoread = false;
  global.db.settings.autotyping = false;

  require('./settings');
  const bot = new RkaChatBot({ token, baseURL, pollIntervalMs: Number(process.env.RKA_POLL_INTERVAL_MS || 1000), offsetFile: OFFSET_FILE });
  const me = await bot.getMe();
  global.owner = String(me.ownerId || process.env.RKA_OWNER_USER_ID || '');
  global.ownerUserId = global.owner;
  global.botname = String(process.env.BOT_NAME || me.name || 'HAWIYA RKA');
  global.botname2 = global.botname;
  global.namaOwner = String(process.env.BOT_OWNER_NAME || 'Owner R,K,A CHAT');
  global.packname = 'R,K,A HAWIYA';
  global.linkOwner = String(process.env.RKA_OWNER_PROFILE_URL || '');
  global.image = global.image || {};
  global.socket = null;

  const transport = new RkaNativeTransport(bot, me);
  global.socket = transport;
  global.__RKA_NATIVE__ = true;
  global.__RKA_BOT__ = { id: me.id, ownerId: me.ownerId, name: me.name };

  const handler = require('./kurezamd');
  const store = { messages: {}, loadMessage: async () => null };
  let saveTimer = null;
  const persist = async () => writeJson(DB_FILE, global.db);
  const persistSoon = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => persist().catch(error => console.error('[RKA DB]', error.message)), 500);
    saveTimer.unref?.();
  };

  bot.start(async ctx => {
    const msg = normalizeNativeCommand(makeNativeMessage(ctx, transport, me.ownerId));
    if (!msg.chat || !msg.sender) return;
    if (msg.isGroup && process.env.RKA_GROUP_BOT_ENABLED !== 'true') return;
    if (/^\.(?:menu|allmenu|help)$/i.test(String(msg.body || '').trim())) {
      await sendNativeMenu(transport, msg.chat, global.botname);
      persistSoon();
      return;
    }
    if (/^\.aihelp$/i.test(String(msg.body || '').trim())) {
      await transport.sendMessage(msg.chat, nativeAIHelp());
      persistSoon();
      return;
    }
    if (/^\.ping$/i.test(String(msg.body || '').trim())) {
      await transport.sendMessage(msg.chat, 'Pong! R,K,A CHAT Bot API aktif.');
      persistSoon();
      return;
    }
    if (await handleNativeAICommand(msg, transport)) {
      persistSoon();
      return;
    }
    await handler(transport, msg, { messages: [ctx.message] }, store);
    persistSoon();
  });

  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║          R,K,A × HAWIYA NATIVE BOT                ║');
  console.log('╚══════════════════════════════════════════════════╝');
  console.log(`[RKA] Bot    : ${me.name} (@${me.id})`);
  console.log(`[RKA] Owner  : ${me.ownerId}`);
  console.log(`[RKA] API    : ${baseURL}`);
  console.log('[RKA] Transport: native R,K,A CHAT Bot API (tanpa WhatsApp/Baileys)');
  console.log('[RKA] Menunggu pesan R,K,A CHAT…');

  bot.launch().catch(error => { console.error('[RKA BOT FATAL]', error); process.exitCode = 1; });
  const shutdown = async signal => {
    console.log(`[RKA] ${signal}: menyimpan state dan menghentikan bot…`);
    await bot.stop().catch(() => {});
    await persist().catch(() => {});
    process.exit(0);
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch(error => {
  console.error('[RKA HAWIYA STARTUP ERROR]', error?.stack || error);
  process.exitCode = 1;
});
