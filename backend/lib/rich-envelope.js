'use strict';

const INTERNAL_TYPES = new Set([
  'call_event', 'system', 'protocol', 'key_distribution', 'device_sync', 'history_sync',
  'receipt', 'sender_key_distribution', 'encrypted_payload', 'history_sync_chunk', 'sync_cursor',
  'key_envelope', 'security_event', 'read_receipt_batch', 'delivery_receipt_batch',
  'message_acknowledge', 'protocol_control', 'unknown_payload'
]);
const MEDIA_TYPES = new Set(['image', 'video', 'instant_image_message', 'instant_video_message', 'audio', 'document', 'document_with_caption', 'file', 'sticker', 'gif_media', 'ptv', 'video_clip', 'audio_stream', 'lottie_sticker', 'voice_note', 'audio_sticker_message', 'music_message']);
const INTERACTION_TYPES = new Set(['poll', 'poll_creation', 'poll_update', 'template', 'event', 'scheduled_call_creation', 'form', 'quiz', 'survey', 'task', 'task_update', 'checklist', 'reminder', 'rich_card', 'carousel', 'interactive', 'interactive_message', 'interactive_response', 'buttons_message', 'buttons_response', 'list_message', 'list_response', 'native_flow_message', 'native_flow_response', 'button_reply', 'list_reply', 'product', 'product_catalog', 'product_variant', 'product_collection', 'shop_storefront', 'catalog_message', 'order', 'template_response', 'carousel_response', 'ai_rich_response', 'carousel_message', 'flow_message', 'poll_snapshot', 'event_invitation', 'question_message', 'comment_message', 'conditional_reveal_message', 'status_prompt_message', 'study_quiz', 'bot_workflow_card', 'approval_request', 'approval_response', 'workflow_step_update']);
const LOCATION_TYPES = new Set(['location', 'live_location', 'map', 'map_data', 'location_card', 'location_request', 'location_share_end', 'route_card', 'ai_rich_map', 'request_location_message']);
const STORY_TYPES = new Set(['story', 'story_reply', 'story_view', 'story_reaction', 'status_mention']);
const COMMUNITY_TYPES = new Set(['group_invite', 'channel_invite', 'channel_post', 'channel_admin_event', 'group_event', 'group_description', 'group_announcement', 'community_invite', 'community_event', 'membership_request', 'membership_decision']);

function rendererFor(kind) {
  if (MEDIA_TYPES.has(kind)) return 'media';
  if (INTERACTION_TYPES.has(kind)) return 'interactive';
  if (LOCATION_TYPES.has(kind)) return 'location';
  if (STORY_TYPES.has(kind)) return 'story';
  if (COMMUNITY_TYPES.has(kind)) return 'community';
  if (kind === 'text' || kind === 'rich_text' || kind === 'link_preview') return 'text-card';
  if (kind === 'html_app' || kind === 'game_card') return 'sandbox';
  if (kind === 'media_gallery' || kind === 'rich_document' || kind === 'contact_bundle' || kind === 'sticker_pack_message' || kind === 'ai_rich_table' || kind === 'ai_rich_code' || kind === 'ai_rich_latex' || kind === 'ai_dynamic_chart' || kind === 'ai_image_grid' || kind === 'ai_inline_image') return 'structured';
  return 'structured';
}

/**
 * Build the shared presentation contract without changing the semantic/wire type.
 * Protocol/control-plane events intentionally return null and stay outside chat bubbles.
 */
function createRichPresentation({ type, payload = null, text = '', mediaId = null } = {}) {
  const kind = String(type || 'text').trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{0,47}$/.test(kind) || INTERNAL_TYPES.has(kind)) return null;
  const safePayload = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  const plainText = typeof text === 'string' ? text : '';
  const renderer = rendererFor(kind);
  // Every user-visible message is rendered through the same adaptive card shell.
  // Its semantic kind and wire type remain unchanged for old clients and message actions.
  return {
    schema: 'rka.rich.v1',
    version: 2,
    contract: 'rka.universal-message-card.v1',
    layout: 'message-card',
    density: 'comfortable',
    kind,
    renderer,
    accessibility: { label: `${kind.replaceAll('_', ' ')} message`, announceActions: true },
    payload: safePayload,
    content: { text: plainText, format: kind === 'text' ? 'rich-inline-v1' : 'structured' },
    text: plainText,
    mediaId: mediaId ? String(mediaId) : null
  };
}

function normalizeRichPresentation(message = {}) {
  if (!message || typeof message !== 'object') return null;
  const existing = message.presentation;
  if (existing?.schema === 'rka.rich.v1' && existing.kind) {
    // Upgrade older persisted presentation records in-memory, without rewriting stored wire types.
    return {
      ...createRichPresentation({ type: existing.kind, payload: existing.payload, text: existing.text ?? message.text ?? message.nativeBody ?? '', mediaId: existing.mediaId || message.mediaId || null }),
      ...existing,
      version: Math.max(2, Number(existing.version || 1)),
      contract: existing.contract || 'rka.universal-message-card.v1',
      layout: existing.layout || 'message-card',
      density: existing.density || 'comfortable',
      accessibility: existing.accessibility || { label: `${String(existing.kind).replaceAll('_', ' ')} message`, announceActions: true },
      content: existing.content || { text: existing.text ?? message.text ?? message.nativeBody ?? '', format: existing.kind === 'text' ? 'rich-inline-v1' : 'structured' }
    };
  }
  const payload = message.payload && typeof message.payload === 'object' ? message.payload : {};
  const rawType = String(message.messageType || message.type || 'text').toLowerCase();
  const semanticType = rawType === 'rich'
    ? (payload._rkaType || payload.k || payload.type || 'rich')
    : rawType;
  return createRichPresentation({
    type: semanticType,
    payload,
    text: message.text ?? message.nativeBody ?? '',
    mediaId: message.mediaId || message.media_id || null
  });
}


/** Return a presentation safe for one recipient; view-once text never leaks via duplicate Rich metadata. */
function presentationForRecipient(message = {}, userId = '') {
  if (!message || typeof message !== 'object' || message.encryption || message.encrypted) return null;
  const presentation = message.presentation || normalizeRichPresentation(message);
  if (!presentation) return null;
  const isOtherRecipient = Boolean(message.viewOnceText && message.senderId && message.senderId !== userId);
  if (!isOtherRecipient) return presentation;
  return {
    ...presentation,
    payload: {},
    text: '',
    content: { ...(presentation.content || {}), text: '' },
    accessibility: { ...(presentation.accessibility || {}), label: 'view once message' }
  };
}

module.exports = { INTERNAL_TYPES, rendererFor, createRichPresentation, normalizeRichPresentation, presentationForRecipient };
