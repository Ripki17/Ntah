'use strict';

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

function isBase64(value, minBytes = 16, maxBytes = 256 * 1024) {
  if (typeof value !== 'string' || !B64.test(value) || value.length % 4 !== 0) return false;
  const bytes = Buffer.from(value, 'base64');
  return bytes.length >= minBytes && bytes.length <= maxBytes && bytes.toString('base64') === value;
}

function normalizeCipherEnvelope(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const version = Number(input.version);
  const protocol = String(input.protocol || '').slice(0, 32);
  const ciphertext = String(input.ciphertext || '');
  const senderDeviceId = String(input.senderDeviceId || '').slice(0, 120);
  const recipientDeviceId = String(input.recipientDeviceId || '').slice(0, 120);
  if (version !== 1 || protocol !== 'opaque-client-ciphertext-v1') return null;
  if (!/^[A-Za-z0-9_.:-]{3,120}$/.test(senderDeviceId)) return null;
  if (recipientDeviceId && !/^[A-Za-z0-9_.:-]{3,120}$/.test(recipientDeviceId)) return null;
  if (!isBase64(ciphertext, 16, 256 * 1024)) return null;
  const nonce = input.nonce == null ? '' : String(input.nonce);
  if (nonce && !isBase64(nonce, 8, 64)) return null;
  return {
    version,
    protocol,
    ciphertext,
    nonce: nonce || null,
    senderDeviceId,
    recipientDeviceId: recipientDeviceId || null,
    contentType: String(input.contentType || 'text').slice(0, 24),
    createdAt: new Date().toISOString()
  };
}

function normalizePublicDeviceBundle(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const deviceId = String(input.deviceId || '').slice(0, 120);
  const identityKey = String(input.identityKey || '');
  const signedPreKey = input.signedPreKey && typeof input.signedPreKey === 'object' ? input.signedPreKey : null;
  const oneTimePreKeys = Array.isArray(input.oneTimePreKeys) ? input.oneTimePreKeys.slice(0, 50) : [];
  if (!/^[A-Za-z0-9_.:-]{3,120}$/.test(deviceId) || !isBase64(identityKey, 32, 256) || !signedPreKey) return null;
  const signedPreKeyId = Number(signedPreKey.id);
  if (!Number.isSafeInteger(signedPreKeyId) || signedPreKeyId < 0 || signedPreKeyId > 0x7fffffff || !isBase64(String(signedPreKey.publicKey || ''), 32, 256) || !isBase64(String(signedPreKey.signature || ''), 32, 256)) return null;
  const keys = [];
  const seenIds = new Set();
  for (const key of oneTimePreKeys) {
    const keyId = Number(key?.id);
    if (!key || !Number.isSafeInteger(keyId) || keyId < 0 || keyId > 0x7fffffff || seenIds.has(keyId) || !isBase64(String(key.publicKey || ''), 32, 256)) return null;
    seenIds.add(keyId);
    keys.push({ id: keyId, publicKey: String(key.publicKey) });
  }
  return {
    deviceId,
    protocol: 'signal-compatible-bundle-v1',
    identityKey,
    signedPreKey: { id: signedPreKeyId, publicKey: String(signedPreKey.publicKey), signature: String(signedPreKey.signature) },
    oneTimePreKeys: keys,
    publishedAt: new Date().toISOString()
  };
}

module.exports = { normalizeCipherEnvelope, normalizePublicDeviceBundle };
