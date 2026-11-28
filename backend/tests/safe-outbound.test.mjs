import test from 'node:test';
import assert from 'node:assert/strict';
import safe from '../lib/safe-outbound.js';

test('rejects private, loopback, link-local, multicast and reserved IPv4 ranges', () => {
  for (const ip of ['0.0.0.0','10.1.2.3','100.64.0.1','127.0.0.1','169.254.1.1','172.16.0.1','192.168.1.1','198.18.0.1','224.0.0.1','255.255.255.255']) assert.equal(safe.isPublicIp(ip), false, ip);
  assert.equal(safe.isPublicIp('8.8.8.8'), true);
});

test('only allows global unicast IPv6 addresses', () => {
  for (const ip of ['::1','::','fc00::1','fd00::1','fe80::1','ff02::1','2001:db8::1','2001:0::1','2001:2::1','2001:10::1','2001:20::1','2002::1','3fff::1']) assert.equal(safe.isPublicIp(ip), false, ip);
  assert.equal(safe.isPublicIp('2606:4700:4700::1111'), true);
});

test('rejects insecure and local URLs before making network requests', async () => {
  await assert.rejects(safe.validatePublicHttpsUrl('http://example.com'), /HTTPS/);
  await assert.rejects(safe.validatePublicHttpsUrl('https://localhost'), /lokal/);
  await assert.rejects(safe.validatePublicHttpsUrl('https://127.0.0.1'), /privat/i);
  await assert.rejects(safe.validatePublicHttpsUrl('https://10.0.0.1'), /privat/i);
});

test('parses and entity-decodes Open Graph metadata without executing page markup', () => {
  const result = safe.parseOpenGraph('<html><head><meta property="og:title" content="RKA &amp; Chat"><meta property="og:description" content="Private &lt;chat&gt;"><meta property="og:site_name" content="RKA"></head></html>', 'https://example.com/path');
  assert.equal(result.title, 'RKA & Chat');
  assert.equal(result.description, 'Private <chat>');
  assert.equal(result.siteName, 'RKA');
});
