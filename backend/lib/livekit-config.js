'use strict';

/**
 * Validate the public LiveKit endpoint used by both Android and Web clients.
 * Production clients must use WSS so the platform TLS stack can authenticate
 * the requested hostname. Placeholder domains must never reach a client.
 */
function parseLiveKitUrl(raw) {
  const value = String(raw || '').trim();
  if (!value || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'wss:' || !parsed.hostname || parsed.username || parsed.password) return null;
    if (parsed.search || parsed.hash) return null;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    const placeholders = host === 'domainmu.com'
      || host.endsWith('.domainmu.com')
      || host === 'example.com'
      || host.endsWith('.example.com')
      || host === 'localhost';
    if (placeholders) return null;
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

module.exports = { parseLiveKitUrl };
