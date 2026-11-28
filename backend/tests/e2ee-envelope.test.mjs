import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { normalizeCipherEnvelope, normalizePublicDeviceBundle } = require('../lib/e2ee-envelope.js');
const b64 = (n = 48) => Buffer.alloc(n, 7).toString('base64');

test('accepts bounded opaque ciphertext envelope with per-device routing metadata', () => {
  const envelope = normalizeCipherEnvelope({
    version: 1, protocol: 'opaque-client-ciphertext-v1', ciphertext: b64(),
    nonce: b64(12), senderDeviceId: 'device:alice:001', recipientDeviceId: 'device:bob:001', contentType: 'text'
  });
  assert.ok(envelope);
  assert.equal(envelope.senderDeviceId, 'device:alice:001');
  assert.equal(envelope.recipientDeviceId, 'device:bob:001');
});

test('rejects malformed, oversized, or unrecognized ciphertext envelope', () => {
  assert.equal(normalizeCipherEnvelope(null), null);
  assert.equal(normalizeCipherEnvelope({ version: 1, protocol: 'custom-aes', ciphertext: b64(), senderDeviceId: 'device:abc' }), null);
  assert.equal(normalizeCipherEnvelope({ version: 1, protocol: 'opaque-client-ciphertext-v1', ciphertext: b64(8), senderDeviceId: 'device:abc' }), null);
  assert.equal(normalizeCipherEnvelope({ version: 1, protocol: 'opaque-client-ciphertext-v1', ciphertext: 'not-base64', senderDeviceId: 'device:abc' }), null);
});

test('validates public device bundle shapes and rejects malformed prekeys', () => {
  const bundle = normalizePublicDeviceBundle({
    deviceId: 'device:alice:001', identityKey: b64(32),
    signedPreKey: { id: 1, publicKey: b64(32), signature: b64(64) },
    oneTimePreKeys: [{ id: 2, publicKey: b64(32) }]
  });
  assert.ok(bundle);
  assert.equal(bundle.protocol, 'signal-compatible-bundle-v1');
  assert.equal(normalizePublicDeviceBundle({ deviceId: 'x', identityKey: 'bad', signedPreKey: {} }), null);
});


test('public bundle rejects negative or oversized signed prekey identifiers', () => {
  const key = Buffer.alloc(32, 7).toString('base64');
  const signature = Buffer.alloc(64, 8).toString('base64');
  const base = { deviceId: 'device:one', identityKey: key, signedPreKey: { id: 1, publicKey: key, signature }, oneTimePreKeys: [] };
  assert.equal(normalizePublicDeviceBundle({ ...base, signedPreKey: { ...base.signedPreKey, id: -1 } }), null);
  assert.equal(normalizePublicDeviceBundle({ ...base, signedPreKey: { ...base.signedPreKey, id: 0x80000000 } }), null);
});
