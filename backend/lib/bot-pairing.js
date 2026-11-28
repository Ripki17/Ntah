'use strict';
const crypto = require('node:crypto');

function digest(value) { return crypto.createHash('sha256').update(String(value)).digest('hex'); }
function safeEqualHex(a, b) {
  const left = Buffer.from(String(a || ''), 'hex');
  const right = Buffer.from(String(b || ''), 'hex');
  return left.length === 32 && right.length === 32 && crypto.timingSafeEqual(left, right);
}

function createBotPairCode(db, bot, options = {}) {
  if (!db || !bot || !bot.id || !bot.ownerId || bot.enabled === false) throw new Error('Bot tidak valid atau tidak aktif.');
  const at = Number(options.now ?? Date.now());
  const randomBytes = options.randomBytes || crypto.randomBytes;
  const code = randomBytes(5).toString('hex').toUpperCase();
  if (!Array.isArray(db.botPairCodes)) db.botPairCodes = [];
  db.botPairCodes = db.botPairCodes.filter(row => Number(row.expiresAt) > at && row.botId !== bot.id);
  db.botPairCodes.push({ codeHash: digest(code), botId: String(bot.id), ownerId: String(bot.ownerId), createdAt: at, expiresAt: at + 10 * 60 * 1000 });
  return { code, expiresAt: at + 10 * 60 * 1000 };
}

function consumeBotPairCode(db, rawCode, options = {}) {
  const at = Number(options.now ?? Date.now());
  const randomBytes = options.randomBytes || crypto.randomBytes;
  const code = String(rawCode || '').trim().toUpperCase();
  if (!/^[A-F0-9]{10}$/.test(code)) return { ok: false, status: 400, error: 'Kode pairing tidak valid.' };
  if (!Array.isArray(db?.botPairCodes)) return { ok: false, status: 401, error: 'Kode pairing salah, kedaluwarsa, atau sudah digunakan.' };
  const hashed = digest(code);
  const pairIndex = db.botPairCodes.findIndex(row => Number(row.expiresAt) > at && safeEqualHex(row.codeHash, hashed));
  if (pairIndex < 0) return { ok: false, status: 401, error: 'Kode pairing salah, kedaluwarsa, atau sudah digunakan.' };
  const pairing = db.botPairCodes[pairIndex];
  const bot = (db.bots || []).find(row => row.id === pairing.botId && row.ownerId === pairing.ownerId && row.enabled !== false);
  if (!bot) {
    db.botPairCodes.splice(pairIndex, 1);
    return { ok: false, status: 410, error: 'Bot sudah tidak tersedia.' };
  }
  const botUser = typeof options.findBotUser === 'function' ? options.findBotUser(bot.id) : null;
  if (typeof options.findBotUser === 'function' && (!botUser || botUser.banned)) {
    db.botPairCodes.splice(pairIndex, 1);
    return { ok: false, status: 410, error: 'Bot sudah dinonaktifkan.' };
  }
  const token = randomBytes(32).toString('hex');
  bot.tokenHash = digest(token);
  bot.tokenPreview = token.slice(0, 8);
  bot.pairedAt = at;
  db.botPairCodes = db.botPairCodes.filter(row => row.botId !== bot.id && Number(row.expiresAt) > at);
  return { ok: true, status: 200, id: bot.id, name: bot.name, ownerId: bot.ownerId, token };
}

module.exports = { createBotPairCode, consumeBotPairCode };
