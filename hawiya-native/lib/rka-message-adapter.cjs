'use strict';

const LEGACY_TYPE_MAP = Object.freeze({
  text: 'conversation', image: 'imageMessage', video: 'videoMessage', audio: 'audioMessage',
  document: 'documentMessage', document_with_caption: 'documentMessage', file: 'documentMessage', sticker: 'stickerMessage',
  gif_media: 'videoMessage', video_clip: 'videoMessage', ptv: 'videoMessage',
  location: 'locationMessage', contact: 'contactMessage', contacts: 'contactMessage',
  poll: 'pollCreationMessage', event: 'eventMessage', template: 'interactiveMessage', interactive: 'interactiveMessage',
  rich_card: 'interactiveMessage', carousel: 'interactiveMessage', button_reply: 'buttonsResponseMessage',
  list_reply: 'listResponseMessage', reaction_summary: 'reactionMessage',
  link_preview: 'extendedTextMessage'
});
const MEDIA_LEGACY_TYPES = new Set(['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage']);
const MEDIA_API_TYPES = new Set(['image', 'video', 'audio', 'document', 'document_with_caption', 'file', 'sticker', 'gif_media', 'video_clip', 'ptv', 'album', 'file_bundle']);

function safePayload(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function messageBody(apiType, text, payload) {
  const candidates = [text, payload.text, payload.caption, payload.body, payload.question, payload.title,
    payload.prompt, payload.transcript, payload.action, payload.selectedId, payload.selected_id];
  const found = candidates.find(value => typeof value === 'string' && value.trim());
  if (found) return found;
  if (apiType === 'button_reply' || apiType === 'list_reply') return String(payload.id || payload.value || payload.title || '');
  return '';
}

function makeNativeMessage(ctx, transport, ownerId) {
  const msg = ctx.message || {};
  const from = ctx.from || msg.from || {};
  const payload = safePayload(msg.payload || ctx.payload);
  const apiType = String(ctx.type || msg.message_type || 'text').trim().toLowerCase();
  const body = messageBody(apiType, ctx.text || msg.text, payload);
  const chatId = String(ctx.chat?.id || msg.chat?.id || from.id || '');
  const senderId = String(from.id || msg.from?.id || chatId);
  const legacyType = LEGACY_TYPE_MAP[apiType] || '';
  const isMedia = MEDIA_API_TYPES.has(apiType) || !!(msg.media_id || ctx.mediaId);
  const mediaContent = {
    ...payload,
    caption: body,
    mimetype: String(payload.mime || payload.mimetype || ''),
    mediaId: msg.media_id || ctx.mediaId || payload.media_id || payload.mediaId || null,
    fileName: String(payload.filename || payload.fileName || payload.name || '')
  };

  // Keep the native RKA type and full payload even when it has no direct
  // Baileys-compatible equivalent. A text projection is only a fallback for
  // the legacy command parser; rkaType/rkaPayload remain authoritative.
  let type = legacyType || (body ? 'conversation' : 'rkaNativeMessage');
  let messageContent;
  let compatMsg;
  if (legacyType === 'conversation') {
    messageContent = { conversation: body };
    compatMsg = messageContent;
  } else if (legacyType && MEDIA_LEGACY_TYPES.has(legacyType)) {
    messageContent = { [legacyType]: mediaContent };
    compatMsg = mediaContent;
  } else if (legacyType === 'locationMessage') {
    messageContent = { locationMessage: { ...payload, text: body } };
    compatMsg = messageContent.locationMessage;
  } else if (legacyType === 'contactMessage') {
    messageContent = { contactMessage: { ...payload, text: body } };
    compatMsg = messageContent.contactMessage;
  } else if (legacyType === 'pollCreationMessage') {
    messageContent = { pollCreationMessage: { ...payload, name: payload.question || body, options: payload.options || [] } };
    compatMsg = messageContent.pollCreationMessage;
  } else if (legacyType === 'eventMessage') {
    messageContent = { eventMessage: { ...payload, name: payload.title || body } };
    compatMsg = messageContent.eventMessage;
  } else if (legacyType === 'interactiveMessage') {
    messageContent = { interactiveMessage: { ...payload, body: { text: body || String(payload.body || '') } } };
    compatMsg = messageContent.interactiveMessage;
  } else if (legacyType === 'buttonsResponseMessage') {
    messageContent = { buttonsResponseMessage: { selectedButtonId: String(payload.id || payload.selectedId || body) } };
    compatMsg = messageContent.buttonsResponseMessage;
  } else if (legacyType === 'listResponseMessage') {
    messageContent = { listResponseMessage: { singleSelectReply: { selectedRowId: String(payload.id || payload.selectedId || body) } } };
    compatMsg = messageContent.listResponseMessage;
  } else if (legacyType === 'reactionMessage') {
    messageContent = { reactionMessage: { text: body, key: payload.key || {} } };
    compatMsg = messageContent.reactionMessage;
  } else if (legacyType === 'extendedTextMessage') {
    messageContent = { extendedTextMessage: { text: body, matchedText: payload.url || '' } };
    compatMsg = messageContent.extendedTextMessage;
  } else {
    messageContent = { rkaNativeMessage: { type: apiType, payload, text: body, mediaId: msg.media_id || ctx.mediaId || null } };
    compatMsg = messageContent.rkaNativeMessage;
  }

  const id = String(msg.message_id || ctx.update?.update_id || `rka_${Date.now()}`);
  const rawQuote = msg.reply_to_message && typeof msg.reply_to_message === 'object' ? msg.reply_to_message : null;
  let quoted = null;
  if (rawQuote) {
    const qFrom = rawQuote.from || {};
    const qPayload = safePayload(rawQuote.payload);
    const qApiType = String(rawQuote.message_type || 'text').trim().toLowerCase();
    const qBody = messageBody(qApiType, rawQuote.text, qPayload);
    const qLegacy = LEGACY_TYPE_MAP[qApiType] || (qBody ? 'conversation' : 'rkaNativeMessage');
    const qMediaId = rawQuote.media_id || qPayload.media_id || qPayload.mediaId || null;
    const qMedia = { ...qPayload, caption: qBody, mimetype: String(qPayload.mime || qPayload.mimetype || ''), mediaId: qMediaId };
    let qMessage;
    let qCompat;
    if (qLegacy === 'conversation') { qMessage = { conversation: qBody }; qCompat = qMessage; }
    else if (MEDIA_LEGACY_TYPES.has(qLegacy)) { qMessage = { [qLegacy]: qMedia }; qCompat = qMedia; }
    else { qMessage = { rkaNativeMessage: { type: qApiType, payload: qPayload, text: qBody, mediaId: qMediaId } }; qCompat = qMessage.rkaNativeMessage; }
    quoted = {
      id: String(rawQuote.message_id || ''), chat: chatId,
      sender: String(qFrom.id || ''), pushName: String(qFrom.first_name || qFrom.username || qFrom.id || 'Pengguna'),
      type: qLegacy, rkaType: qApiType, rkaPayload: qPayload, body: qBody, text: qBody,
      message: qMessage, msg: qCompat, mimetype: String(qPayload.mime || qPayload.mimetype || ''),
      mediaId: qMediaId, isMedia: !!qMediaId || MEDIA_API_TYPES.has(qApiType),
      download: async () => { if (!qMediaId) throw new Error('Pesan kutipan ini tidak memiliki media RKA.'); return transport.downloadMediaMessage({ mediaId: qMediaId }); }
    };
  }

  const mediaId = msg.media_id || ctx.mediaId || payload.media_id || payload.mediaId || null;
  return {
    id, chat: chatId, sender: senderId, quoted,
    pushName: String(from.first_name || from.name || from.username || senderId),
    fromMe: false, isDeveloper: !!ownerId && senderId === String(ownerId),
    isGroup: ctx.chat?.type === 'group', isAdmin: false, isBotAdmin: true,
    mentionedJid: Array.isArray(payload.mentions) ? payload.mentions.map(String) : [],
    key: { id, remoteJid: chatId, participant: senderId, fromMe: false },
    messageTimestamp: Number(msg.date || Math.floor(Date.now() / 1000)),
    type, message: messageContent, body, text: body, msg: compatMsg,
    mime: String(payload.mime || payload.mimetype || ''), mediaId,
    payload, rkaType: apiType, rkaPayload: payload, nativeUpdateId: ctx.update?.update_id || null,
    isMedia, isBaileys: false,
    reply: (text, options = {}) => transport.sendMessage(chatId, { text: String(text || '') }, options),
    replyWithStructuredMessage: (messageType, data, options = {}) => transport.sendStructuredMessage({ chat_id: chatId, type: messageType, payload: data, ...options }),
    react: async emoji => ({ skipped: true, reason: 'API reaksi pesan bot belum tersedia.', emoji }),
    download: async () => {
      if (!mediaId) throw new Error('Pesan ini tidak mempunyai media RKA.');
      return transport.downloadMediaMessage({ mediaId });
    }
  };
}

function normalizeNativeCommand(message) {
  const copy = { ...message };
  if (/^\/(?:start|help|menu)(?:@[^ ]+)?(?:\s|$)/i.test(String(copy.body || '').trim())) {
    copy.body = '.menu'; copy.text = '.menu'; copy.type = 'conversation';
    copy.message = { conversation: '.menu' }; copy.msg = { conversation: '.menu' };
  }
  return copy;
}

module.exports = { makeNativeMessage, normalizeNativeCommand, LEGACY_TYPE_MAP, MEDIA_API_TYPES };
