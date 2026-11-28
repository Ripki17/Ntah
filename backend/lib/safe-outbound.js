"use strict";
const dns = require('node:dns').promises;
const net = require('node:net');
const https = require('node:https');

function ipv4ToNumber(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return (((parts[0] * 256 + parts[1]) * 256 + parts[2]) * 256 + parts[3]) >>> 0;
}
function inV4(ip, network, bits) {
  const value = ipv4ToNumber(ip), base = ipv4ToNumber(network);
  if (value === null || base === null) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (value & mask) === (base & mask);
}
function isPublicIp(ip) {
  const version = net.isIP(ip);
  if (version === 4) {
    const blocked = [
      ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
      ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
      ['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],
      ['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]
    ];
    return !blocked.some(([network,bits]) => inV4(ip, network, bits));
  }
  if (version === 6) {
    const v = ip.toLowerCase().split('%')[0];
    // Permit only global-unicast 2000::/3, excluding documentation and transition ranges.
    if (!(v.startsWith('2') || v.startsWith('3'))) return false;
    // Special-purpose IPv6 blocks within otherwise global-unicast space.
    if (v.startsWith('2001:') || v.startsWith('2002:') || v.startsWith('3fff:')) {
      const words = v.split(':').filter(Boolean);
      const first = Number.parseInt(words[0] || '0', 16);
      const second = Number.parseInt(words[1] || '0', 16);
      if (first === 0x2001 && (second <= 0x01ff || second === 0x0db8 || second === 0x0010 || second === 0x0020)) return false;
      if (first === 0x2002 || first === 0x3fff) return false;
    }
    return true;
  }
  return false;
}
async function resolvePublicHttpsUrl(input) {
  let url;
  try { url = new URL(String(input || '')); } catch { throw new Error('URL tidak valid.'); }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname || url.port && url.port !== '443') {
    throw new Error('URL harus HTTPS publik tanpa kredensial atau port khusus.');
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.test') || host.endsWith('.invalid')) {
    throw new Error('Host lokal/private tidak diizinkan.');
  }
  let addresses;
  if (net.isIP(host)) {
    if (!isPublicIp(host)) throw new Error('Alamat IP privat atau khusus tidak diizinkan.');
    addresses = [{ address: host, family: net.isIP(host) }];
  } else {
    try { addresses = await dns.lookup(host, { all: true, verbatim: true }); }
    catch { throw new Error('Host tidak dapat di-resolve.'); }
    if (!addresses.length || addresses.some(row => !isPublicIp(row.address))) throw new Error('Host mengarah ke alamat IP privat atau khusus.');
  }
  url.hash = '';
  return { url, addresses };
}
async function validatePublicHttpsUrl(input) {
  return (await resolvePublicHttpsUrl(input)).url;
}
function requestPublicHttps(input, options = {}) {
  return resolvePublicHttpsUrl(input).then(({ url, addresses }) => new Promise((resolve, reject) => {
    const selected = addresses[0];
    const maxBytes = Math.max(1, Number(options.maxBytes || 512 * 1024));
    const timeoutMs = Math.max(1000, Math.min(15000, Number(options.timeoutMs || 7000)));
    const request = https.request(url, {
      method: options.method || 'GET',
      headers: options.headers || {},
      servername: net.isIP(url.hostname.replace(/^\[|\]$/g, '')) ? undefined : url.hostname,
      lookup: (_hostname, lookupOptions, callback) => {
        if (lookupOptions && lookupOptions.all) callback(null, addresses.map(row => ({ address: row.address, family: row.family || net.isIP(row.address) })));
        else callback(null, selected.address, selected.family || net.isIP(selected.address));
      }
    }, response => {
      const statusCode = Number(response.statusCode || 0);
      if (statusCode >= 300 && statusCode < 400) { response.resume(); reject(new Error('Redirect tidak diikuti demi keamanan.')); return; }
      const chunks = []; let total = 0;
      response.on('data', chunk => {
        total += chunk.length;
        if (total > maxBytes) { request.destroy(new Error('Respons terlalu besar untuk diproses.')); return; }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({ statusCode, headers: response.headers, body: Buffer.concat(chunks, total), url: url.toString() }));
      response.on('error', reject);
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('Permintaan eksternal timeout.')));
    request.on('error', reject);
    if (options.body !== undefined) request.write(options.body);
    request.end();
  }));
}
async function fetchPublicHtml(input, maxBytes = 512 * 1024) {
  const response = await requestPublicHttps(input, {
    method: 'GET', timeoutMs: 7000, maxBytes,
    headers: { 'Accept': 'text/html,application/xhtml+xml;q=0.9', 'User-Agent': 'RKA-CHAT-LinkPreview/2.2' }
  });
  if (response.statusCode < 200 || response.statusCode >= 300) throw new Error(`Situs mengembalikan HTTP ${response.statusCode}.`);
  const type = String(response.headers['content-type'] || '').toLowerCase();
  if (!type.includes('text/html') && !type.includes('application/xhtml+xml')) throw new Error('Konten bukan halaman HTML.');
  return { url: response.url, html: response.body.toString('utf8') };
}
function decodeEntities(value) {
  return String(value || '').replace(/&(?:amp|lt|gt|quot|#39|nbsp);/gi, token => ({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'",'&nbsp;':' '}[token.toLowerCase()] || token))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(0x10ffff, Number(n))))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(0x10ffff, parseInt(n,16))))
    .replace(/\s+/g, ' ').trim().slice(0, 500);
}
function getMeta(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<meta\\b(?=[^>]*(?:property|name)=["']${escaped}["'])[^>]*>`, 'i');
  const tag = html.match(re)?.[0] || '';
  return tag.match(/\bcontent=["']([^"']*)["']/i)?.[1] || '';
}
function parseOpenGraph(html, url) {
  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
  const title = decodeEntities(getMeta(html, 'og:title') || getMeta(html, 'twitter:title') || titleTag);
  const description = decodeEntities(getMeta(html, 'og:description') || getMeta(html, 'description') || getMeta(html, 'twitter:description'));
  const siteName = decodeEntities(getMeta(html, 'og:site_name') || new URL(url).hostname);
  return { url, title: title || new URL(url).hostname, description, siteName };
}
module.exports = { isPublicIp, validatePublicHttpsUrl, requestPublicHttps, fetchPublicHtml, parseOpenGraph };
