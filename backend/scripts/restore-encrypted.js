'use strict';
// Restores a locally generated .rkabak archive. Stop the Node service first.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

(async () => {
  if (process.env.CONFIRM_RESTORE !== 'YES') throw new Error('Set CONFIRM_RESTORE=YES after stopping the server and backing up current data.');
  const input = path.resolve(process.env.RESTORE_FILE || '');
  const root = path.resolve(__dirname, '..');
  const dataDir = path.resolve(root, process.env.DATA_DIR || './data');
  const passphrase = process.env.BACKUP_PASSPHRASE || '';
  if (!process.env.RESTORE_FILE || !fs.existsSync(input)) throw new Error('Set RESTORE_FILE to an existing .rkabak file.');
  if (passphrase.length < 24) throw new Error('BACKUP_PASSPHRASE must be at least 24 characters.');
  const stat = fs.statSync(input);
  if (stat.size < 52) throw new Error('Backup file is too small.');
  const fd = fs.openSync(input, 'r');
  const header = Buffer.alloc(36), tag = Buffer.alloc(16);
  fs.readSync(fd, header, 0, 36, 0);
  fs.readSync(fd, tag, 0, 16, stat.size - 16);
  fs.closeSync(fd);
  if (header.subarray(0, 8).toString('ascii') !== 'RKABAK01') throw new Error('Backup format is invalid.');
  const key = crypto.scryptSync(passphrase, header.subarray(8, 24), 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, header.subarray(24, 36));
  decipher.setAuthTag(tag);
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const tempTar = path.join(path.dirname(dataDir), `.rka-restore-${process.pid}.tar.gz`);
  try {
    const encryptedStream = fs.createReadStream(input, { start: 36, end: stat.size - 17 });
    await pipeline(encryptedStream, decipher, fs.createWriteStream(tempTar, { flags: 'wx', mode: 0o600 }));
    const result = spawnSync('tar', ['-xzf', tempTar, '-C', dataDir], { stdio: 'inherit' });
    if (result.error || result.status !== 0) throw result.error || new Error(`tar restore failed with status ${result.status}`);
    console.log(`Restore completed into ${dataDir}. Review ownership/permissions before starting the service.`);
  } finally {
    try { fs.unlinkSync(tempTar); } catch {}
  }
})().catch(err => { console.error('[restore]', err.message); process.exitCode = 1; });
