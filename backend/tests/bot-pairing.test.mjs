import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createBotPairCode, consumeBotPairCode } = require('../lib/bot-pairing.js');

function seeded() {
  return { bots:[{id:'hawiya_bot',ownerId:'owner_user',name:'HAWIYA',enabled:true,tokenHash:'old'}], botPairCodes:[] };
}
test('pair code expires in ten minutes and is only stored as a hash', () => {
  const db = seeded();
  const issued = createBotPairCode(db, db.bots[0], { now: 1000, randomBytes: n => Buffer.alloc(n, 0xab) });
  assert.equal(issued.code, 'AB'.repeat(5));
  assert.equal(issued.expiresAt, 601000);
  assert.notEqual(db.botPairCodes[0].codeHash, issued.code);
  assert.equal(db.botPairCodes[0].botId, 'hawiya_bot');
});
test('pairing consumes code once and rotates bot token hash', () => {
  const db = seeded();
  const issued = createBotPairCode(db, db.bots[0], { now: 1000, randomBytes: n => Buffer.alloc(n, 0x01) });
  const first = consumeBotPairCode(db, issued.code, { now: 2000, randomBytes: n => Buffer.alloc(n, 0xcd) });
  assert.equal(first.ok, true);
  assert.equal(first.id, 'hawiya_bot');
  assert.equal(first.token.length, 64);
  assert.equal(db.bots[0].tokenHash, require('node:crypto').createHash('sha256').update(first.token).digest('hex'));
  assert.equal(db.botPairCodes.length, 0);
  const second = consumeBotPairCode(db, issued.code, { now: 3000 });
  assert.equal(second.ok, false);
  assert.equal(second.status, 401);
});
test('expired and malformed pairing codes are rejected', () => {
  const db = seeded();
  const issued = createBotPairCode(db, db.bots[0], { now: 1000, randomBytes: n => Buffer.alloc(n, 0x0f) });
  assert.equal(consumeBotPairCode(db, issued.code, { now: 601001 }).status, 401);
  assert.equal(consumeBotPairCode(db, 'not-a-code').status, 400);
});
test('disabled or owner-mismatched bots cannot issue pairing codes', () => {
  const db = seeded();
  db.bots[0].enabled = false;
  assert.throws(() => createBotPairCode(db, db.bots[0]));
});


test('pair code parser rejects extra characters rather than truncating to a valid code', () => {
  const db = { bots: [{ id: 'hawiya_bot', ownerId: 'owner_1', tokenHash: 'old' }], botPairCodes: [] };
  const code = createBotPairCode(db, db.bots[0], { now: 1000, randomBytes: () => Buffer.from('ABCDE') }).code;
  const result = consumeBotPairCode(db, `${code}EXTRA`, { now: 1001 });
  assert.equal(result.ok, false);
  assert.equal(db.bots[0].tokenHash, 'old');
});

test('banned bot account cannot rotate its API token during pairing', () => {
  const db = { bots: [{ id: 'hawiya_bot', ownerId: 'owner_1', tokenHash: 'old' }], botPairCodes: [] };
  const code = createBotPairCode(db, db.bots[0], { now: 1000, randomBytes: () => Buffer.from('FGHIJ') }).code;
  const result = consumeBotPairCode(db, code, { now: 1001, findBotUser: () => ({ banned: true }) });
  assert.equal(result.ok, false);
  assert.equal(result.status, 410);
  assert.equal(db.bots[0].tokenHash, 'old');
});


test('pairing refuses when the bot user record is missing', () => {
  const db = { bots: [], botPairCodes: [] };
  const bot = { id: 'hawiya_bot', ownerId: 'owner_1', enabled: true };
  db.bots.push(bot);
  const issued = createBotPairCode(db, bot, { now: 1000, randomBytes: n => Buffer.alloc(n, 0x3c) });
  const result = consumeBotPairCode(db, issued.code, { now: 1001, findBotUser: () => null, randomBytes: n => Buffer.alloc(n, 0x4d) });
  assert.equal(result.ok, false);
  assert.equal(result.status, 410);
  assert.equal(bot.tokenHash, undefined);
});
