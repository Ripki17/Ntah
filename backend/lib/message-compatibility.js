'use strict';

const CURRENT_CLIENT_VERSION_CODE = 395;
const MIN_CLIENT_VERSION_CODE = 380;

// A client only receives these message families after it advertises the
// matching renderer build. The stored message is never rewritten.
const MESSAGE_MIN_CLIENT_VERSION_CODE = Object.freeze({
  bot_workflow_card: 391,
  approval_request: 391,
  approval_response: 391,
  workflow_step_update: 391,
  code_diff_card: 391,
  voice_transcription_card: 391,
  collaborative_canvas_snapshot: 391,
  automation_recipe_card: 391,
  spoiler_message: 391,
  request_phone_number_message: 391,
  request_location_message: 391,
  newsletter_follower_invite_message: 391,
  payment_reminder_message: 391,
  split_payment_summary_message: 391,
  call_log_message: 392,
  status_add_yours_message: 392,
  status_notification_message: 392,
  status_sticker_interaction_message: 392,
  request_location_update_message: 392,
  media_annotation_card: 392,
  video_end_card: 392,
  generic_extension: 392,
  instant_image_message: 393,
  instant_video_message: 393,
  group_mention_card: 393,
  bot_forwarded_card: 393,
  newsletter_admin_profile_card: 393,
  newsletter_admin_invite_card: 393,
  scheduled_call_update_card: 393,
  event_cover_card: 393,
  payment_request: 394,
  newsletter_admin_invite: 395
});

const FALLBACK_TEXT = 'Pesan ini memerlukan R,K,A CHAT 3.9.5 atau lebih baru. Perbarui aplikasi untuk melihat konten aslinya.';

function validVersionCode(value) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 && n <= 1000000 ? n : 0;
}

function parsePayload(message) {
  if (message?.payload && typeof message.payload === 'object' && !Array.isArray(message.payload)) return message.payload;
  for (const value of [message?.nativeBody, message?.body, message?.text]) {
    if (typeof value !== 'string' || !value.trim()) continue;
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return {};
}

function resolveMessageKind(message = {}) {
  const direct = String(message?.presentation?.kind || message?.rp?.kind || '').trim().toLowerCase();
  if (direct) return direct;
  const type = String(message?.messageType || message?.type || '').trim().toLowerCase();
  const payload = parsePayload(message);
  if (type === 'rich' || type === 'structured') return String(payload._rkaType || payload.k || payload.type || type).trim().toLowerCase();
  return String(payload._rkaType || payload.k || payload.type || type || '').trim().toLowerCase();
}

function minimumVersionFor(message) {
  const kind = resolveMessageKind(message);
  return MESSAGE_MIN_CLIENT_VERSION_CODE[kind] || 0;
}

function messageForClient(message, clientVersionCode, options = {}) {
  if (!message || typeof message !== 'object') return message;
  const minVersion = minimumVersionFor(message);
  const clientVersion = validVersionCode(clientVersionCode);
  if (!minVersion || clientVersion >= minVersion) return message;
  const text = String(options.text || FALLBACK_TEXT);
  return {
    ...message,
    type: 'text',
    messageType: 'text',
    text,
    nativeBody: text,
    payload: null,
    mediaId: null,
    presentation: null,
    compatibility: {
      supported: false,
      reason: 'client_version_too_old',
      requiredVersionCode: minVersion,
      receivedVersionCode: clientVersion,
      originalType: resolveMessageKind(message)
    }
  };
}

function nativeMessageForClient(message, clientVersionCode, options = {}) {
  if (!message || typeof message !== 'object') return message;
  const minVersion = minimumVersionFor(message);
  const clientVersion = validVersionCode(clientVersionCode);
  if (!minVersion || clientVersion >= minVersion) return message;
  return {
    ...message,
    k: 0,
    body: String(options.text || FALLBACK_TEXT),
    media: '',
    rp: null,
    compatibility: {
      supported: false,
      reason: 'client_version_too_old',
      requiredVersionCode: minVersion,
      receivedVersionCode: clientVersion,
      originalType: resolveMessageKind(message)
    }
  };
}

module.exports = {
  CURRENT_CLIENT_VERSION_CODE,
  MIN_CLIENT_VERSION_CODE,
  MESSAGE_MIN_CLIENT_VERSION_CODE,
  FALLBACK_TEXT,
  validVersionCode,
  resolveMessageKind,
  minimumVersionFor,
  messageForClient,
  nativeMessageForClient
};
