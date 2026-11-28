'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

class TokenVault {
  constructor(file, secret) {
    this.file = path.resolve(file || './data/rka-bot-token.enc');
    if (String(secret || '').length < 32) throw new Error('RKA_TOKEN_VAULT_SECRET wajib minimal 32 karakter.');
    this.key = crypto.createHash('sha256').update(String(secret)).digest();
  }
  async load() {
    try {
      const record = JSON.parse(await fs.readFile(this.file, 'utf8'));
      if (record.version !== 1) throw new Error('Versi token vault tidak dikenal.');
      const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, Buffer.from(record.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(record.data, 'base64')), decipher.final()]).toString('utf8');
    } catch (error) { if (error.code === 'ENOENT') return ''; throw new Error(`Token vault tidak dapat dibuka: ${error.message}`); }
  }
  async save(token) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(String(token), 'utf8'), cipher.final()]);
    const record = JSON.stringify({ version: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: encrypted.toString('base64') });
    await fs.mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 });
    const temp = `${this.file}.${process.pid}.tmp`;
    await fs.writeFile(temp, record, { mode: 0o600 });
    await fs.rename(temp, this.file);
    await fs.chmod(this.file, 0o600).catch(() => {});
  }
}
module.exports = { TokenVault };
