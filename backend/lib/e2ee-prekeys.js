'use strict';

const REQUEST_ID = /^[A-Za-z0-9_.:-]{8,120}$/;
const DEVICE_ID = /^[A-Za-z0-9_.:-]{3,120}$/;

function authorizePreKeyClaim(db, input = {}, nowMs = Date.now(), limitPerMinute = 30) {
  const requesterUserId = String(input.requesterUserId || '');
  const requesterDeviceId = String(input.requesterDeviceId || '');
  if (!requesterUserId || !DEVICE_ID.test(requesterDeviceId)) return { ok: false, status: 400, error: 'invalid_requester_device' };
  const requesterBundle = (db.e2eeDevices || []).find(row => row.userId === requesterUserId && row.deviceId === requesterDeviceId && !row.revokedAt);
  if (!requesterBundle) return { ok: false, status: 403, error: 'requester_device_not_registered' };
  const prior = (input.targetBundle?.preKeyClaims || []).find(row => row.requestId === String(input.requestId || ''));
  if (prior && prior.requesterUserId === requesterUserId && prior.requesterDeviceId === requesterDeviceId) return { ok: true, requesterBundle, replay: true };
  const cutoff = nowMs - 60_000;
  let recent = 0;
  for (const bundle of db.e2eeDevices || []) {
    for (const claim of bundle.preKeyClaims || []) {
      if (claim.requesterUserId === requesterUserId && claim.requesterDeviceId === requesterDeviceId && Date.parse(claim.claimedAt || '') >= cutoff) recent++;
    }
  }
  if (recent >= limitPerMinute) return { ok: false, status: 429, error: 'prekey_claim_rate_limited' };
  return { ok: true, requesterBundle };
}


function mergePublishedPreKeys(prior, nextBundle) {
  const consumedPreKeyIds = Array.isArray(prior?.consumedPreKeyIds) ? prior.consumedPreKeyIds : [];
  return {
    ...nextBundle,
    oneTimePreKeys: (nextBundle.oneTimePreKeys || []).filter(key => !consumedPreKeyIds.includes(key.id)),
    consumedPreKeyIds,
    preKeyClaims: Array.isArray(prior?.preKeyClaims) ? prior.preKeyClaims : []
  };
}

/**
 * Atomically removes one public one-time prekey from a device bundle. A caller
 * must supply a stable requestId so a network retry returns the same key and
 * does not burn another prekey.
 */
function claimOneTimePreKey(bundle, input = {}, now = () => new Date().toISOString()) {
  if (!bundle || typeof bundle !== 'object' || bundle.revokedAt) return { ok: false, status: 404, error: 'device_bundle_unavailable' };
  const requestId = String(input.requestId || '');
  if (!REQUEST_ID.test(requestId)) return { ok: false, status: 400, error: 'invalid_request_id' };
  const requesterDeviceId = String(input.requesterDeviceId || '').slice(0, 120);
  bundle.preKeyClaims = Array.isArray(bundle.preKeyClaims) ? bundle.preKeyClaims : [];
  const previous = bundle.preKeyClaims.find(row => row.requestId === requestId);
  if (previous) {
    if (previous.requesterDeviceId !== requesterDeviceId || (previous.requesterUserId && previous.requesterUserId !== String(input.requesterUserId || ''))) return { ok: false, status: 409, error: 'request_id_conflict' };
    return { ok: true, replayed: true, oneTimePreKey: previous.oneTimePreKey };
  }
  bundle.oneTimePreKeys = Array.isArray(bundle.oneTimePreKeys) ? bundle.oneTimePreKeys : [];
  const oneTimePreKey = bundle.oneTimePreKeys.shift() || null;
  if (!oneTimePreKey) return { ok: false, status: 409, error: 'no_one_time_prekeys_available' };
  const claim = { requestId, requesterUserId: String(input.requesterUserId || ''), requesterDeviceId, oneTimePreKey, claimedAt: now() };
  bundle.consumedPreKeyIds = Array.isArray(bundle.consumedPreKeyIds) ? bundle.consumedPreKeyIds : [];
  if (Number.isInteger(oneTimePreKey.id) && !bundle.consumedPreKeyIds.includes(oneTimePreKey.id)) bundle.consumedPreKeyIds.push(oneTimePreKey.id);
  bundle.preKeyClaims.push(claim);
  // Keep a bounded idempotency history; claimed keys are never placed back into the pool.
  if (bundle.preKeyClaims.length > 500) bundle.preKeyClaims.splice(0, bundle.preKeyClaims.length - 500);
  return { ok: true, replayed: false, oneTimePreKey };
}

module.exports = { authorizePreKeyClaim, claimOneTimePreKey, mergePublishedPreKeys };
