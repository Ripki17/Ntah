'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

class RkaChatBot {
  constructor(options = {}) {
    this.id = String(options.id || '').trim();
    this.token = String(options.token || process.env.BOT_TOKEN || '').trim();
    this.baseURL = String(options.baseURL || process.env.RKA_CHAT_API || 'https://rkachat.rkadesignpanel.my.id').replace(/\/+$/, '');
    this.pollIntervalMs = Math.max(500, Math.min(15000, Number(options.pollIntervalMs || 1500)));
    this.handler = null;
    this.messageHandlers = new Map();
    this.commandHandlers = new Map();
    this.middlewares = [];
    this.errorHandler = null;
    this.offset = Math.max(0, Number(options.offset || 0));
    this.running = false;
    this.loopPromise = null;
  }

  start(handler) {
    if (typeof handler !== 'function') throw new TypeError('RkaChatBot.start(handler) membutuhkan fungsi handler.');
    this.handler = handler;
    return this;
  }

  onMessageType(type, handler) {
    const key = String(type || '').trim().toLowerCase();
    if (!key || typeof handler !== 'function') throw new TypeError('onMessageType membutuhkan type dan handler.');
    const handlers = this.messageHandlers.get(key) || [];
    handlers.push(handler); this.messageHandlers.set(key, handlers);
    return this;
  }

  onCommand(command, handler) {
    const key = String(command || '').trim().replace(/^\//, '').toLowerCase();
    if (!/^[a-z0-9_]{1,48}$/.test(key) || typeof handler !== 'function') throw new TypeError('onCommand membutuhkan nama command dan handler yang valid.');
    const handlers = this.commandHandlers.get(key) || [];
    handlers.push(handler); this.commandHandlers.set(key, handlers);
    return this;
  }

  use(middleware) {
    if (typeof middleware !== 'function') throw new TypeError('use(middleware) membutuhkan fungsi.');
    this.middlewares.push(middleware); return this;
  }

  onError(handler) {
    if (typeof handler !== 'function') throw new TypeError('onError membutuhkan fungsi.');
    this.errorHandler = handler; return this;
  }

  async dispatchUpdate(ctx) {
    const dispatchHandlers = async () => {
      const type = String(ctx.type || 'text').toLowerCase();
      const typed = this.messageHandlers.get(type) || [];
      for (const handler of typed) await handler(ctx);
      if (type === 'text') {
        const match = String(ctx.text || '').trim().match(/^\/?([a-z0-9_]{1,48})(?:@[a-z0-9_]{1,48})?(?:\s+([\s\S]*))?$/i);
        if (match) {
          const commandHandlers = this.commandHandlers.get(match[1].toLowerCase()) || [];
          for (const handler of commandHandlers) await handler(ctx, match[2] || '');
        }
      }
      if (this.handler) await this.handler(ctx);
    };
    const run = async index => {
      if (index >= this.middlewares.length) return dispatchHandlers();
      let called = false;
      return this.middlewares[index](ctx, async () => {
        if (called) throw new Error('Middleware next() hanya boleh dipanggil sekali.');
        called = true; return run(index + 1);
      });
    };
    return run(0);
  }

  async launch() {
    if (!this.token) throw new Error('Token bot belum diatur. Set BOT_TOKEN atau opsi token.');
    if (!this.handler && !this.messageHandlers.size && !this.commandHandlers.size) throw new Error('Handler belum diatur. Daftarkan bot.start(), onMessageType(), atau onCommand() sebelum launch().');
    if (this.running) return;
    const me = await this.request('/api/bot/v1/me');
    if (this.id && me.id !== this.id) throw new Error(`ID bot tidak cocok. Server mengembalikan ${me.id}.`);
    this.id = me.id;
    this.running = true;
    this.loopPromise = this.pollLoop();
    return this.loopPromise;
  }

  async stop() {
    this.running = false;
    await this.loopPromise?.catch(() => {});
  }

  async getMessageSchema() {
    return this.request('/api/bot/v1/schema');
  }

  async sendStructuredMessage(message) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) throw new TypeError('message harus berupa object.');
    const type = String(message.type || '').toLowerCase();
    if (!type) throw new TypeError('message.type wajib diisi.');
    if (type === 'text') return this.sendMessage(message.chat_id, message.text);
    const mediaTypes = new Set(['image', 'instant_image_message', 'instant_video_message', 'audio', 'audio_stream', 'voice_note', 'video', 'document', 'sticker', 'lottie_sticker', 'ptv', 'gif_media', 'file']);
    if (mediaTypes.has(type) && !message.media_id) throw new TypeError('media_id wajib untuk pesan media; unggah dahulu melalui API media.');
    return this.request('/api/bot/v1/sendStructuredMessage', { method: 'POST', body: JSON.stringify({ ...message, chat_id: String(message.chat_id) }) });
  }

  async reactToMessage(chatId, messageId, emoji) {
    return this.request('/api/bot/v1/reactToMessage', { method: 'POST', body: JSON.stringify({ chat_id: String(chatId), message_id: String(messageId), emoji: String(emoji) }) });
  }

  async votePoll(chatId, messageId, optionIndexes) {
    if (!Array.isArray(optionIndexes)) throw new TypeError('optionIndexes harus berupa array.');
    return this.request('/api/bot/v1/votePoll', { method: 'POST', body: JSON.stringify({ chat_id: String(chatId), message_id: String(messageId), option_indexes: optionIndexes }) });
  }

  async setWebhook(url) {
    if (!url || typeof url !== 'string') throw new TypeError('URL HTTPS webhook wajib diisi.');
    return this.request('/api/bot/v1/setWebhook', { method: 'POST', body: JSON.stringify({ url }) });
  }

  async deleteWebhook() {
    return this.request('/api/bot/v1/setWebhook', { method: 'POST', body: JSON.stringify({ url: '' }) });
  }

  async setPublic(publicListing = true, description) {
    return this.request('/api/bot/v1/profile', { method: 'PATCH', body: JSON.stringify({ public: !!publicListing, ...(description === undefined ? {} : { description: String(description) }) }) });
  }

  async setInlineResults(results, enabled = true) {
    if (!Array.isArray(results)) throw new TypeError('results harus berupa array.');
    if (results.length > 30) throw new RangeError('Maksimal 30 inline results.');
    return this.request('/api/bot/v1/inlineResults', { method: 'PUT', body: JSON.stringify({ enabled: !!enabled, results }) });
  }

  static verifyWebhook(rawBody, timestamp, signature, secret, toleranceMs = 5 * 60 * 1000) {
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > toleranceMs) return false;
    const supplied = String(signature || '').replace(/^sha256=/i, '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(supplied) || !secret) return false;
    const expected = crypto.createHmac('sha256', String(secret)).update(`${timestamp}.${Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody)}`).digest('hex');
    const a = Buffer.from(supplied, 'hex'), b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  async request(route, options = {}) {
    const headers = { Authorization: `Bearer ${this.token}`, ...(options.headers || {}) };
    if (options.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${this.baseURL}${route}`, { ...options, headers, signal: AbortSignal.timeout(30000) });
    const type = response.headers.get('content-type') || '';
    const data = type.includes('application/json') ? await response.json().catch(() => ({})) : await response.arrayBuffer();
    if (!response.ok) {
      const message = data && typeof data === 'object' ? (data.error || data.message) : '';
      throw new Error(message || `R,K,A CHAT API HTTP ${response.status}`);
    }
    return data?.result ?? data;
  }

  async pollLoop() {
    let delay = this.pollIntervalMs;
    while (this.running) {
      try {
        const data = await this.request(`/api/bot/v1/updates?offset=${this.offset}&limit=100`);
        const updates = Array.isArray(data) ? data : [];
        for (const update of updates) {
          if (!this.running) break;
          const id = Number(update.update_id || 0);
          if (id > this.offset) this.offset = id;
          const message = update.message || {};
          const ctx = this.makeContext(message, update);
          try { await this.dispatchUpdate(ctx); }
          catch (error) { if (this.errorHandler) { try { await this.errorHandler(error, ctx); } catch (handlerError) { console.error('[rka-chat-bot] error handler failed:', handlerError?.message || handlerError); } } else console.error('[rka-chat-bot] handler error:', error?.message || error); }
        }
        delay = this.pollIntervalMs;
        if (!updates.length) await this.sleep(delay);
      } catch (error) {
        if (this.errorHandler) { try { await this.errorHandler(error, null); } catch (_) {} }
        else console.error('[rka-chat-bot] polling error:', error?.message || error);
        await this.sleep(delay);
        delay = Math.min(15000, Math.max(this.pollIntervalMs, delay * 2));
      }
    }
  }

  makeContext(message, update) {
    const chatId = String(message.chat?.id || message.from?.id || '');
    const ctx = {
      update,
      message,
      chat: { id: chatId, type: message.chat?.type || 'private' },
      from: message.from || {},
      text: typeof message.text === 'string' ? message.text : '',
      type: message.message_type || 'text',
      payload: message.payload || null,
      reply: (text, options) => this.sendMessage(chatId, text, options),
      reactToMessage: (messageId, emoji) => this.reactToMessage(chatId, messageId, emoji),
      votePoll: (messageId, optionIndexes) => this.votePoll(chatId, messageId, optionIndexes),
      sendMessage: (text, options) => this.sendMessage(chatId, text, options),
      replyWithPhoto: (file, options) => this.sendPhoto(chatId, file, options),
      replyWithAudio: (file, options) => this.sendAudio(chatId, file, options),
      replyWithVideo: (file, options) => this.sendVideo(chatId, file, options),
      replyWithDocument: (file, options) => this.sendDocument(chatId, file, options),
      replyWithSticker: (file, options) => this.sendSticker(chatId, file, options),
      replyWithStructuredMessage: (type, payload, options = {}) => this.sendStructuredMessage({ chat_id: chatId, type, payload, ...options }),
      replyWithButtons: (payload, options = {}) => this.sendStructuredMessage({ chat_id: chatId, type: 'buttons_message', payload, ...options }),
      replyWithList: (payload, options = {}) => this.sendStructuredMessage({ chat_id: chatId, type: 'list_message', payload, ...options }),
      replyWithInteractive: (payload, options = {}) => this.sendStructuredMessage({ chat_id: chatId, type: 'interactive_message', payload, ...options }),
      replyWithGallery: (payload, options = {}) => this.sendStructuredMessage({ chat_id: chatId, type: 'media_gallery', payload, ...options }),
      replyWithLocationCard: (payload, options = {}) => this.sendStructuredMessage({ chat_id: chatId, type: 'location_card', payload, ...options }),
      replyWithRichDocument: (payload, options = {}) => this.sendStructuredMessage({ chat_id: chatId, type: 'rich_document', payload, ...options }),
      replyWithPoll: (payload, options = {}) => this.sendStructuredMessage({ chat_id: chatId, type: 'poll_creation', payload, ...options }),
      replyWithCarousel: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'carousel_message', payload }),
      replyWithFlow: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'flow_message', payload }),
      replyWithContactBundle: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'contact_bundle', payload }),
      replyWithGameCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'game_card', payload }),
      replyWithPollSnapshot: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'poll_snapshot', payload }),
      replyWithStickerPack: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'sticker_pack_message', payload }),
      replyWithEventInvitation: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'event_invitation', payload }),
      replyWithRouteCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'route_card', payload }),
      replyWithMusic: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'music_message', payload }),
      replyWithAudioSticker: (mediaId, payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'audio_sticker_message', media_id: String(mediaId), payload }),
      replyWithReveal: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'conditional_reveal_message', payload }),
      replyWithQuestion: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'question_message', payload }),
      replyWithComment: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'comment_message', payload }),
      replyWithStatusPrompt: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'status_prompt_message', payload }),
      replyWithMotionPhoto: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'motion_photo', payload }),
      replyWithStickerAnnotation: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'sticker_annotation', payload }),
      replyWithQuestionResponse: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'question_response_message', payload }),
      replyWithStatusAnswer: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'status_question_answer_message', payload }),
      replyWithStatusQuote: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'status_quoted_message', payload }),
      replyWithPollOptionSuggestion: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'poll_add_option_message', payload }),
      replyWithAiPromptSuggestions: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_prompt_suggestions', payload }),
      replyWithAiSources: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_sources_card', payload }),
      replyWithAiMediaCollection: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_media_collection', payload }),
      replyWithAiReels: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_reel_collection', payload }),
      replyWithAiArtifact: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_artifact_card', payload }),
      replyWithAiProgress: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_progress_plan', payload }),
      replyWithAiFeedback: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_feedback_message', payload }),
      replyWithAiMap: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_rich_map', payload }),
      replyWithAiTable: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_rich_table', payload }),
      replyWithAiCode: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_rich_code', payload }),
      replyWithAiLatex: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_rich_latex', payload }),
      replyWithAiImageGrid: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_image_grid', payload }),
      replyWithAiInlineImage: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_inline_image', payload }),
      replyWithAiChart: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'ai_dynamic_chart', payload }),
      replyWithStudyQuiz: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'study_quiz', payload }),
      replyWithEventResponse: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'event_response', payload }),
      replyWithBotWorkflowCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'bot_workflow_card', payload }),
      replyWithApprovalRequest: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'approval_request', payload }),
      replyWithApprovalResponse: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'approval_response', payload }),
      replyWithWorkflowStepUpdate: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'workflow_step_update', payload }),
      replyWithCodeDiffCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'code_diff_card', payload }),
      replyWithVoiceTranscriptionCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'voice_transcription_card', payload }),
      replyWithCollaborativeCanvasSnapshot: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'collaborative_canvas_snapshot', payload }),
      replyWithAutomationRecipeCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'automation_recipe_card', payload }),
      replyWithSpoiler: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'spoiler_message', payload }),
      replyWithPhoneNumberRequest: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'request_phone_number_message', payload }),
      replyWithLocationRequest: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'request_location_message', payload }),
      replyWithNewsletterInvite: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'newsletter_follower_invite_message', payload }),
      replyWithPaymentRequest: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'payment_request', payload }),
      replyWithPaymentReminder: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'payment_reminder_message', payload }),
      replyWithSplitPaymentSummary: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'split_payment_summary_message', payload }),
      replyWithCallLog: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'call_log_message', payload }),
      replyWithAddYours: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'status_add_yours_message', payload }),
      replyWithStatusNotification: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'status_notification_message', payload }),
      replyWithStatusStickerInteraction: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'status_sticker_interaction_message', payload }),
      replyWithLocationRequestUpdate: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'request_location_update_message', payload }),
      replyWithMediaAnnotation: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'media_annotation_card', payload }),
      replyWithVideoEndCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'video_end_card', payload }),
      replyWithInstantImage: (mediaId, payload = {}, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'instant_image_message', media_id: String(mediaId), payload }),
      replyWithInstantVideo: (mediaId, payload = {}, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'instant_video_message', media_id: String(mediaId), payload }),
      replyWithGroupMentionCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'group_mention_card', payload }),
      replyWithBotForwardedCard: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'bot_forwarded_card', payload }),
      replyWithNewsletterAdminProfile: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'newsletter_admin_profile_card', payload }),
      replyWithNewsletterAdminInvite: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'newsletter_admin_invite_card', payload }),
      replyWithNewsletterAdminInviteMessage: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'newsletter_admin_invite', payload }),
      replyWithScheduledCallUpdate: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'scheduled_call_update_card', payload }),
      replyWithEventCover: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'event_cover_card', payload }),
      replyWithExtension: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'generic_extension', payload }),
      replyWithButtons: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'buttons_message', payload }),
      replyWithList: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'list_message', payload }),
      replyWithInteractive: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'interactive_message', payload }),
      replyWithProductCollection: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'product_collection', payload }),
      replyWithShopStorefront: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'shop_storefront', payload }),
      replyWithScheduledCall: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'scheduled_call_creation', payload }),
      sendStructuredMessage: (message) => this.sendStructuredMessage({ ...message, chat_id: chatId })
    };
    return ctx;
  }

  async sendMessage(chatId, text) {
    return this.request('/api/bot/v1/sendMessage', { method: 'POST', body: JSON.stringify({ chat_id: String(chatId), text: String(text ?? '') }) });
  }

  async sendPhoto(chatId, file, options = {}) { return this.sendMedia(chatId, file, 'photo', options); }
  async sendAudio(chatId, file, options = {}) { return this.sendMedia(chatId, file, 'audio', options); }
  async sendVideo(chatId, file, options = {}) { return this.sendMedia(chatId, file, 'video', options); }
  async sendDocument(chatId, file, options = {}) { return this.sendMedia(chatId, file, 'document', options); }
  async sendSticker(chatId, file, options = {}) { return this.sendMedia(chatId, file, 'sticker', options); }
  async sendVoiceNote(chatId, file, options = {}) { return this.sendMedia(chatId, file, 'voice_note', options); }
  async sendLottieSticker(chatId, file, options = {}) { return this.sendMedia(chatId, file, 'lottie_sticker', options); }

  async sendMedia(chatId, input, type, options = {}) {
    const media = await this.readMedia(input, options);
    const uploaded = await this.request('/api/bot/v1/media', {
      method: 'POST', body: media.buffer,
      headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Type': media.mime, 'X-File-Name': encodeURIComponent(media.filename) }
    });
    return this.request('/api/bot/v1/sendMedia', {
      method: 'POST', body: JSON.stringify({ chat_id: String(chatId), media_id: uploaded.media_id, type, caption: String(options.caption || ''), duration: Number(options.duration || 0), payload: options.payload || null })
    });
  }

  async readMedia(input, options) {
    if (Buffer.isBuffer(input)) return { buffer: input, filename: String(options.filename || 'upload.bin'), mime: String(options.mime || this.mimeFor(options.filename || 'upload.bin')) };
    if (input instanceof Uint8Array) return { buffer: Buffer.from(input), filename: String(options.filename || 'upload.bin'), mime: String(options.mime || this.mimeFor(options.filename || 'upload.bin')) };
    const filename = String(input || '');
    if (!filename) throw new TypeError('Berkas media wajib diberikan sebagai path atau Buffer.');
    const absolute = path.resolve(filename);
    const buffer = await fs.promises.readFile(absolute);
    return { buffer, filename: path.basename(absolute), mime: String(options.mime || this.mimeFor(absolute)) };
  }

  mimeFor(filename) {
    const ext = path.extname(String(filename)).toLowerCase();
    return ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.pdf': 'application/pdf' })[ext] || 'application/octet-stream';
  }

  sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
}

module.exports = { RkaChatBot };
