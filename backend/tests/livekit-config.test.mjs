import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { parseLiveKitUrl } = require('../lib/livekit-config');

test('accepts secure LiveKit websocket endpoints', () => {
  assert.equal(parseLiveKitUrl('wss://livekit.rkadesignpanel.my.id'), 'wss://livekit.rkadesignpanel.my.id');
  assert.equal(parseLiveKitUrl('wss://media.example.net/livekit'), 'wss://media.example.net/livekit');
});

test('rejects non-WSS endpoints and insecure URLs', () => {
  assert.equal(parseLiveKitUrl('https://livekit.example.net'), null);
  assert.equal(parseLiveKitUrl('ws://livekit.example.net'), null);
  assert.equal(parseLiveKitUrl('http://127.0.0.1:7880'), null);
});

test('rejects placeholder domains before they are sent to clients', () => {
  assert.equal(parseLiveKitUrl('wss://livekit.domainmu.com'), null);
  assert.equal(parseLiveKitUrl('wss://domainmu.com'), null);
  assert.equal(parseLiveKitUrl('wss://livekit.example.com'), null);
  assert.equal(parseLiveKitUrl('wss://localhost:7880'), null);
});

test('rejects credentials, query strings, fragments, and malformed URLs', () => {
  assert.equal(parseLiveKitUrl('wss://user:pass@livekit.example.net'), null);
  assert.equal(parseLiveKitUrl('wss://livekit.example.net?token=x'), null);
  assert.equal(parseLiveKitUrl('wss://livekit.example.net/#room'), null);
  assert.equal(parseLiveKitUrl('not a url'), null);
});
