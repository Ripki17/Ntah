'use strict';
// AES-256-GCM encrypted backup of DATA_DIR (database + media).
// Run with the service stopped or during a controlled maintenance window.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

(async () => {
  const root = path.resolve(__dirname, '..');
  const dataDir = path.resolve(root, process.env.DATA_DIR || './data');
  const backupDir = path.resolve(root, process.env.BACKUP_DIR || './backups');
  const passphrase = process.env.BACKUP_PASSPHRASE || '';
  if (passphrase.length < 24) throw new Error('Set BACKUP_PASSPHRASE to a unique secret of at least 24 characters.');
  if (!fs.existsSync(dataDir)) throw new Error(`DATA_DIR not found: ${dataDir}`);
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const tarPath = path.join(backupDir, `.rka-${stamp}.tar.gz.tmp`);
  const outPath = path.join(backupDir, `rka-chat-${stamp}.rkabak`);
  const tar = spawnSync('tar', ['-czf', tarPath, '-C', dataDir, '.'], { stdio: 'inherit' });
  if (tar.error || tar.status !== 0) throw tar.error || new Error(`tar failed with status ${tar.status}`);

  try {
    const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
    const key = crypto.scryptSync(passphrase, salt, 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const output = fs.createWriteStream(outPath, { flags: 'wx', mode: 0o600 });
    output.write(Buffer.concat([Buffer.from('RKABAK01', 'ascii'), salt, iv]));
    await pipeline(fs.createReadStream(tarPath), cipher, output);
    await fs.promises.appendFile(outPath, cipher.getAuthTag(), { mode: 0o600 });
    console.log(`Encrypted backup created: ${outPath}`);
    console.log(`Size: ${fs.statSync(outPath).size} bytes`);
  } finally {
    try { fs.unlinkSync(tarPath); } catch {}
  }

  const keepDays = Math.max(1, Math.min(365, Number(process.env.BACKUP_RETENTION_DAYS || 30)));
  const cutoff = Date.now() - keepDays * 86400000;
  for (const name of fs.readdirSync(backupDir)) {
    if (!/^rka-chat-.*\.rkabak$/.test(name)) continue;
    const file = path.join(backupDir, name);
    try { if (fs.statSync(file).mtimeMs < cutoff) fs.unlinkSync(file); } catch {}
  }
})().catch(err => { console.error('[backup]', err.message); process.exitCode = 1; });
