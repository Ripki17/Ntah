'use strict';

const proto = {
  WebMessageInfo: { fromObject: value => value, toObject: value => value }
};
function getContentType(message) { return message && typeof message === 'object' ? Object.keys(message)[0] : undefined; }
function extractMessageContent(message) { return message && typeof message === 'object' ? (message.message || message) : message; }
function areJidsSameUser(a, b) { return String(a || '') === String(b || ''); }
async function* downloadContentFromMessage() { throw new Error('Download pesan harus memakai R,K,A CHAT media API; protokol WhatsApp tidak tersedia pada runtime native.'); }
async function generateWAMessageContent(value) { return value; }
async function prepareWAMessageMedia(value) { return value; }
function generateWAMessageFromContent(jid, content, options = {}) { return { key: { remoteJid: jid, id: options.messageId || `rka_${Date.now()}`, fromMe: true }, message: content }; }
function generateWAMessage(jid, content, options = {}) { return generateWAMessageFromContent(jid, content, options); }
function getDevice() { return 'rka-native'; }
function jidNormalizedUser(value) { return String(value || ''); }
function jidDecode(value) { return { user: String(value || '') }; }
function generateMessageID() { return `rka_${Date.now()}`; }
function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
module.exports = { proto, getContentType, extractMessageContent, areJidsSameUser, downloadContentFromMessage, generateWAMessageContent, prepareWAMessageMedia, generateWAMessageFromContent, generateWAMessage, getDevice, jidNormalizedUser, jidDecode, generateMessageID, delay, sendNewsletterStatus: async () => { throw new Error('Channel WhatsApp tidak didukung pada RKA native runtime.'); } };
