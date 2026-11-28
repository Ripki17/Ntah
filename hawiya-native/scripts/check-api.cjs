'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Read simple KEY=VALUE lines when running outside the main entrypoint (no extra
// dependency is required for this diagnostic command). Pterodactyl variables win.
const envFile = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.prototype.hasOwnProperty.call(process.env, match[1])) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

const { RkaChatBot } = require('../lib/rka-chat-client.cjs');

(async () => {
  const baseURL = String(process.env.RKA_CHAT_API || 'https://rkachat.rkadesignpanel.my.id').trim();
  console.log(`[RKA API CHECK] Target: ${baseURL}`);
  const health = await RkaChatBot.checkApiAvailability(baseURL);
  console.log('[RKA API CHECK] OK — backend R,K,A CHAT dapat dijangkau.');
  console.log(`[RKA API CHECK] Database driver: ${health.database || 'not reported'}`);
})().catch(error => {
  console.error('[RKA API CHECK] GAGAL');
  console.error(error?.message || error);
  process.exitCode = 1;
});
