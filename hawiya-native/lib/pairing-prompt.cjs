'use strict';

const readline = require('node:readline/promises');
const process = require('node:process');

function normalizePairingCode(value) {
  const raw = String(value ?? '').trim();
  // Accept only the actual code, optionally separated by spaces or hyphens.
  // This avoids accidentally extracting A-F characters from surrounding prose.
  if (!raw || !/^[A-Fa-f0-9\s-]+$/.test(raw)) return '';
  const code = raw.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-F0-9]{10}$/.test(code) ? code : '';
}

async function promptPairingCode(options = {}) {
  const input = options.input || process.stdin;
  const output = options.output || process.stdout;
  if (!input || input.destroyed || input.readable === false || typeof input.on !== 'function') {
    throw new Error('Console tidak menerima input. Tempel kode melalui console Pterodactyl atau pastikan RKA console stdin aktif.');
  }

  const terminal = options.terminal ?? Boolean(input.isTTY && output.isTTY);
  const maxAttempts = Math.min(3, Math.max(1, Number(options.maxAttempts || 3)));
  const rl = readline.createInterface({ input, output, terminal });
  try {
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      let answer;
      try {
        answer = await rl.question(`[RKA] Masukkan kode pairing 10 karakter dari aplikasi R,K,A CHAT (${attempt}/3): `);
      } catch {
        throw new Error('Input console terputus sebelum kode pairing dimasukkan. Jalankan ulang bot dan buka console Pterodactyl.');
      }
      const code = normalizePairingCode(answer);
      if (code) {
        output.write('[RKA] Format kode valid. Kode tidak akan ditampilkan ulang.\n');
        return code;
      }
      output.write('[RKA] Format salah. Masukkan tepat 10 karakter A-F dan 0-9; boleh dipisah tanda hubung.\n');
    }
    throw new Error(`${maxAttempts} percobaan format kode pairing gagal. Buat kode baru di R,K,A CHAT lalu mulai ulang bot.`);
  } finally {
    rl.close();
  }
}

module.exports = { normalizePairingCode, promptPairingCode };
