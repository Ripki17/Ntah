'use strict';

const crypto = require('node:crypto');

function splitUrls(value) {
  return String(value || '').split(',').map(value => value.trim()).filter(value => /^(stun|stuns|turn|turns):/i.test(value));
}

function buildIceServers(env = process.env, userId = '', nowSeconds = Math.floor(Date.now() / 1000)) {
  const stunUrls = splitUrls(env.STUN_URLS || env.STUN_URL || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302');
  const result = stunUrls.length ? [{ urls: stunUrls }] : [];
  const turnUrls = splitUrls(env.TURN_URLS || '');
  const secret = String(env.TURN_SHARED_SECRET || '');
  if (!turnUrls.length || secret.length < 32 || !String(userId || '').trim()) return result;
  const requestedTtl = Number(env.TURN_TTL_SECONDS || 3600);
  const ttl = Math.max(300, Math.min(86400, Number.isFinite(requestedTtl) ? requestedTtl : 3600));
  const username = `${Math.floor(nowSeconds) + ttl}:${String(userId).slice(0, 80)}`;
  const credential = crypto.createHmac('sha1', secret).update(username).digest('base64');
  result.push({ urls: turnUrls, username, credential });
  return result;
}

module.exports = { splitUrls, buildIceServers };
