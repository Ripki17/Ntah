'use strict';

const path = require('node:path');

const SENDABLE_TYPES = new Set(require('./rka-message-types.json'));
const MEDIA_CONTENT_KEYS = Object.freeze({ image: 'image', photo: 'image', video: 'video', audio: 'audio', document: 'document', document_with_caption: 'document', file: 'file', sticker: 'sticker', ptv: 'ptv', gif: 'gif_media', gif_media: 'gif_media', video_clip: 'video_clip' });

class RkaNativeTransport {
  constructor(bot, me = {}) {
    this.bot = bot;
    this.user = { id: String(me.id || bot.id), name: String(me.name || 'HAWIYA') };
    this.public = true;
    this.ev = { emit() {}, on() {}, off() {} };
    this.ws = { readyState: 1 };
  }
  decodeJid(value) { return String(value || ''); }
  getName(id) { return String(id || 'Pengguna'); }
  async sendStructuredMessage(message = {}) {
    const target = String(message.chat_id || message.chatId || '').trim();
    if (!target) throw new Error('Chat RKA tidak valid untuk pesan terstruktur.');
    const type = String(message.type || '').trim().toLowerCase();
    if (!SENDABLE_TYPES.has(type)) throw new Error(`Tipe pesan "${type || '(kosong)'}" tidak tersedia pada Bot API publik R,K,A CHAT.`);
    return this.bot.sendStructuredMessage({ ...message, type, chat_id: target });
  }
  async reactToMessage(chatId, messageId, emoji) {
    if (!this.bot?.reactToMessage) throw new Error('Bot API tidak menyediakan aksi reaksi.');
    return this.bot.reactToMessage(String(chatId), String(messageId), String(emoji));
  }
  async votePoll(chatId, messageId, optionIndexes) {
    if (!this.bot?.votePoll) throw new Error('Bot API tidak menyediakan aksi polling.');
    return this.bot.votePoll(String(chatId), String(messageId), optionIndexes);
  }
  async sendMessage(chatId, content = {}, options = {}) {
    const target = String(chatId || '').trim();
    if (!target) throw new Error('Chat RKA tidak valid.');
    if (typeof content === 'string') return this.bot.sendMessage(target, content);
    if (!content || typeof content !== 'object') return this.bot.sendMessage(target, String(content ?? ''));

    if (content.react && content.targetMessageId) return this.reactToMessage(target, content.targetMessageId, content.react);
    if (content.pollVote && content.targetMessageId) return this.votePoll(target, content.targetMessageId, Array.isArray(content.pollVote) ? content.pollVote : [content.pollVote]);
    if (content.delete) return { skipped: true, reason: 'Penghapusan pesan bot belum tersedia pada Bot API native.' };
    if (content.type) {
      const type = String(content.type).toLowerCase();
      if (type === 'text') return this.bot.sendMessage(target, String(content.text || content.payload?.text || ''));
      return this.sendStructuredMessage({ ...content, chat_id: target });
    }

    if (content.text !== undefined) {
      const actions = this.extractActions(content);
      if (actions.length) return this.sendStructuredMessage({ chat_id: target, type: 'interactive', payload: {
        title: String(content.title || ''), text: String(content.text || ''), body: String(content.text || ''),
        footer: String(content.footer || ''), actions
      } });
      return this.bot.sendMessage(target, String(content.text || ''));
    }

    for (const [key, type] of Object.entries(MEDIA_CONTENT_KEYS)) {
      if (content[key] === undefined) continue;
      const file = this.extractFile(content[key]);
      const opts = { caption: String(content.caption || ''), filename: String(content.fileName || content.filename || path.basename(String(file || 'upload.bin'))), mime: String(content.mimetype || '') };
      if (type === 'image') return this.bot.sendPhoto(target, file, opts);
      if (type === 'audio') return this.bot.sendAudio(target, file, opts);
      if (type === 'video' || type === 'ptv' || type === 'video_clip') return this.bot.sendVideo(target, file, { ...opts, payload: content.payload || {} });
      if (type === 'sticker') return this.bot.sendSticker(target, file, opts);
      if (type === 'gif_media') return this.bot.sendMedia(target, file, type, opts);
      return this.bot.sendDocument(target, file, opts);
    }

    if (content.contacts) return this.sendStructuredMessage({ chat_id: target, type: 'contacts', payload: Array.isArray(content.contacts) ? { contacts: content.contacts } : content.contacts });
    if (content.contact) return this.sendStructuredMessage({ chat_id: target, type: 'contact', payload: content.contact });
    if (content.location) return this.sendStructuredMessage({ chat_id: target, type: 'location', payload: content.location });
    const structuredKeys = Object.keys(content).filter(key => SENDABLE_TYPES.has(key.toLowerCase()));
    if (structuredKeys.length) {
      const type = structuredKeys[0].toLowerCase();
      const payload = content[type] && typeof content[type] === 'object' ? content[type] : { value: content[type] };
      return this.sendStructuredMessage({ chat_id: target, type, payload, caption: String(content.caption || '') });
    }
    if (content.interactiveMessage || content.buttonsMessage || content.listMessage) return this.sendStructuredMessage({ chat_id: target, type: 'interactive', payload: this.convertInteractive(content) });
    if (content.conversation) return this.bot.sendMessage(target, String(content.conversation));
    if (content.groupStatusMessage || content.newsletterMessage || content.statusJidList) throw new Error('Fitur status/channel WhatsApp tidak termasuk runtime native R,K,A CHAT. Gunakan tipe status/channel RKA yang tersedia.');
    throw new Error(`Format pesan belum didukung oleh transport RKA native: ${Object.keys(content).join(', ')}`);
  }

  extractFile(value) {
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) return value;
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') return value.url || value.path || value.buffer || value.data;
    throw new TypeError('Input media tidak dikenal.');
  }
  extractActions(content) {
    const actions = [];
    for (const b of (content.buttons || [])) {
      const row = b.buttonId || b.id || b.buttonText?.displayText;
      if (row) actions.push({ id: String(b.buttonId || b.id || row), text: String(b.buttonText?.displayText || b.text || row), action: String(b.buttonId || b.id || row) });
    }
    return actions.slice(0, 10);
  }
  convertInteractive(content) {
    const node = content.interactiveMessage || content;
    const body = node.body?.text || node.body || content.text || '';
    const header = node.header?.title || node.header?.text || '';
    const footer = node.footer?.text || '';
    const buttons = node.nativeFlowMessage?.buttons || node.buttons || [];
    const actions = buttons.map((button, index) => {
      let params = {};
      try { params = JSON.parse(button.buttonParamsJson || '{}'); } catch {}
      return { id: String(params.id || params.rowId || params.display_text || `action_${index + 1}`), text: String(params.display_text || params.title || button.name || `Option ${index + 1}`), url: params.url || undefined, action: params.id || params.rowId || undefined };
    }).slice(0, 10);
    return { title: String(header), text: String(body), body: String(body), footer: String(footer), actions };
  }
  async relayMessage(chatId, content) { return this.sendMessage(chatId, content); }
  async sendAsSticker(chatId, input, _quoted, options = {}) { return this.bot.sendSticker(chatId, input, options); }
  async sendFile(chatId, input, filename = '', caption = '', _quoted, options = {}) { return this.sendMessage(chatId, { document: input, fileName: filename, caption, mimetype: options.mimetype || '' }); }
  async sendFileUrl(chatId, url, caption = '', _quoted, options = {}) {
    const ext = path.extname(new URL(url).pathname).toLowerCase();
    const kind = ['.png','.jpg','.jpeg','.webp','.gif'].includes(ext) ? 'image' : ext === '.mp4' ? 'video' : ['.mp3','.ogg','.m4a','.wav'].includes(ext) ? 'audio' : 'document';
    return this.sendMessage(chatId, { [kind]: { url }, caption, fileName: path.basename(new URL(url).pathname), mimetype: options.mimetype || '' });
  }
  async getFile(input) { const media = await this.bot.readMedia(input, {}); return { mime: media.mime, data: media.buffer, filename: media.filename }; }
  async downloadMediaMessage(message) { if (!message?.mediaId) throw new Error('Pesan ini tidak memiliki media RKA yang dapat diunduh.'); return this.bot.getMedia(message.mediaId); }
  async readMessages() { return true; }
  async sendPresenceUpdate() { return true; }
  async profilePictureUrl() { return ''; }
  async groupMetadata() { throw new Error('Metadata grup belum tersedia melalui Bot API native.'); }
  async groupFetchAllParticipating() { return {}; }
  async groupLeave() { throw new Error('Bot belum memiliki API native untuk keluar dari grup.'); }
  async groupParticipantsUpdate() { throw new Error('Moderasi anggota harus menggunakan fitur Community R,K,A CHAT.'); }
  async newsletterMetadata() { throw new Error('Gunakan channel R,K,A CHAT, bukan newsletter WhatsApp.'); }
  async newsletter() { throw new Error('Gunakan channel R,K,A CHAT, bukan newsletter WhatsApp.'); }
  async sendNewsletterStatus() { throw new Error('Status newsletter WhatsApp tidak didukung.'); }
}
module.exports = { RkaNativeTransport, SENDABLE_TYPES };
