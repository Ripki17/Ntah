'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const DEFAULT_API_URL = 'https://rkachat.rkadesignpanel.my.id';

function normalizeBaseURL(value) {
  const raw = String(value || '').trim();
  if (!raw) throw new Error('RKA_CHAT_API belum diisi. Masukkan URL publik backend R,K,A CHAT di Startup Variables Pterodactyl.');
  let parsed;
  try { parsed = new URL(raw); } catch { throw new Error('RKA_CHAT_API bukan URL yang valid. Contoh format: https://chat.domain-kamu.id'); }
  if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('RKA_CHAT_API harus berupa URL HTTP(S) tanpa username, password, query, atau fragment.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

function explainNetworkError(error, endpoint) {
  const cause = error?.cause || error;
  const code = String(cause?.code || error?.code || 'FETCH_FAILED');
  const detail = String(cause?.message || error?.message || 'Koneksi gagal').slice(0, 240);
  const hints = {
    ENOTFOUND: 'DNS host tidak ditemukan. Periksa ejaan RKA_CHAT_API dan record DNS domain backend.',
    EAI_AGAIN: 'DNS sedang gagal sementara. Periksa DNS resolver jaringan Pterodactyl.',
    ECONNREFUSED: 'Koneksi ditolak. Pastikan backend aktif dan port HTTPS terbuka.',
    ETIMEDOUT: 'Koneksi timeout. Periksa firewall, Cloudflare Tunnel/reverse proxy, dan akses outbound HTTPS.',
    UND_ERR_CONNECT_TIMEOUT: 'Koneksi ke host melewati batas waktu. Periksa jaringan atau firewall Pterodactyl.',
    CERT_HAS_EXPIRED: 'Sertifikat TLS domain kedaluwarsa. Perbarui sertifikat HTTPS backend.',
    ERR_TLS_CERT_ALTNAME_INVALID: 'Nama domain tidak cocok dengan sertifikat TLS. Periksa domain dan sertifikat HTTPS.',
    ECONNRESET: 'Koneksi diputus oleh server atau proxy. Periksa log backend/reverse proxy.'
  };
  const hint = hints[code] || 'Periksa URL API, DNS, TLS, firewall, dan apakah backend dapat diakses dari container Pterodactyl.';
  return new Error(`[RKA API] Gagal terhubung ke ${endpoint}. ${hint} Detail: ${code}: ${detail}`, { cause: error });
}

async function fetchRka(url, options = {}) {
  try { return await fetch(url, options); }
  catch (error) { throw explainNetworkError(error, url); }
}

class RkaChatBot {
  constructor(options = {}) {
    this.id = String(options.id || '').trim();
    this.token = String(options.token || '').trim();
    this.baseURL = normalizeBaseURL(options.baseURL || process.env.RKA_CHAT_API || DEFAULT_API_URL);
    this.pollIntervalMs = Math.max(500, Math.min(15000, Number(options.pollIntervalMs || 1000)));
    this.handler = null;
    this.offset = Math.max(0, Number(options.offset || 0));
    this.offsetFile = options.offsetFile ? path.resolve(options.offsetFile) : '';
    this.running = false;
    this.loopPromise = null;
    this.onError = typeof options.onError === 'function' ? options.onError : (error => console.error('[RKA BOT]', error?.message || error));
    this.me = null;
    this.seen = new Set();
  }

  static async checkApiAvailability(baseURL = process.env.RKA_CHAT_API || DEFAULT_API_URL) {
    const root = normalizeBaseURL(baseURL);
    const endpoint = `${root}/api/health`;
    const response = await fetchRka(endpoint, {
      method: 'GET', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000)
    });
    const contentType = response.headers?.get?.('content-type') || '';
    const health = contentType.includes('application/json') ? await response.json().catch(() => null) : null;
    if (!response.ok) throw new Error(`[RKA API] Health check gagal (HTTP ${response.status}) di ${endpoint}. Pastikan RKA_CHAT_API mengarah ke backend R,K,A CHAT yang benar.`);
    if (!health?.ok || health?.brand !== 'R,K,A CHAT') throw new Error(`[RKA API] ${endpoint} merespons, tetapi bukan endpoint health R,K,A CHAT yang valid. Periksa RKA_CHAT_API.`);
    return health;
  }

  static async exchangePairingCode(code, baseURL = process.env.RKA_CHAT_API || DEFAULT_API_URL, options = {}) {
    const normalized = String(code || '').toUpperCase().replace(/[^A-F0-9]/g, '');
    if (!/^[A-F0-9]{10}$/.test(normalized)) throw new Error('Kode pairing harus 10 karakter heksadesimal.');
    const root = normalizeBaseURL(baseURL);
    // Validate DNS/TLS/backend before consuming the one-time pairing code. Do not retry the POST:
    // the server may have consumed the code even if the response was lost.
    if (!options.skipHealthCheck) await this.checkApiAvailability(root);
    const pairURL = `${root}/api/bot/v1/pair`;
    const response = await fetchRka(pairURL, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ code: normalized }), signal: AbortSignal.timeout(20000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error || `Pairing RKA gagal (HTTP ${response.status}).`);
    const result = data?.result || data;
    if (!result?.token || !result?.id) throw new Error('Server tidak memberikan kredensial bot yang valid.');
    return result;
  }

  start(handler) {
    if (typeof handler !== 'function') throw new TypeError('RkaChatBot.start(handler) membutuhkan fungsi.');
    this.handler = handler;
    return this;
  }

  async loadOffset() {
    if (!this.offsetFile) return;
    try {
      const state = JSON.parse(await fs.readFile(this.offsetFile, 'utf8'));
      this.offset = Math.max(this.offset, Number(state.offset || 0));
    } catch (error) { if (error.code !== 'ENOENT') this.onError(error); }
  }

  async saveOffset() {
    if (!this.offsetFile) return;
    await fs.mkdir(path.dirname(this.offsetFile), { recursive: true, mode: 0o700 });
    const temp = `${this.offsetFile}.${process.pid}.tmp`;
    await fs.writeFile(temp, JSON.stringify({ offset: this.offset, updatedAt: Date.now() }), { mode: 0o600 });
    await fs.rename(temp, this.offsetFile);
    await fs.chmod(this.offsetFile, 0o600).catch(() => {});
  }

  async getMe() { return this.request('/api/bot/v1/me'); }

  async launch() {
    if (!this.token) throw new Error('Token bot belum tersedia. Pair dari R,K,A CHAT terlebih dahulu.');
    if (!this.handler) throw new Error('Handler belum diatur. Panggil bot.start(handler) sebelum launch().');
    if (this.running) return this.loopPromise;
    await this.loadOffset();
    this.me = await this.getMe();
    if (this.id && this.me.id !== this.id) throw new Error(`ID bot tidak cocok. Server mengembalikan ${this.me.id}.`);
    this.id = this.me.id;
    this.running = true;
    this.loopPromise = this.pollLoop();
    return this.loopPromise;
  }

  async stop() {
    this.running = false;
    await this.loopPromise?.catch(() => {});
  }

  async getMessageSchema() { return this.request('/api/bot/v1/schema'); }

  async sendMessage(chatId, text) {
    return this.request('/api/bot/v1/sendMessage', { method: 'POST', body: JSON.stringify({ chat_id: String(chatId), text: String(text ?? '') }) });
  }

  async sendStructuredMessage(message) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) throw new TypeError('message harus berupa object.');
    const type = String(message.type || '').toLowerCase();
    if (!type) throw new TypeError('message.type wajib diisi.');
    if (type === 'text') return this.sendMessage(message.chat_id, message.text);
    return this.request('/api/bot/v1/sendStructuredMessage', { method: 'POST', body: JSON.stringify({ ...message, chat_id: String(message.chat_id) }) });
  }

  async reactToMessage(chatId, messageId, emoji) {
    return this.request('/api/bot/v1/reactToMessage', { method: 'POST', body: JSON.stringify({ chat_id: String(chatId), message_id: String(messageId), emoji: String(emoji) }) });
  }

  async votePoll(chatId, messageId, optionIndexes) {
    if (!Array.isArray(optionIndexes)) throw new TypeError('optionIndexes harus berupa array.');
    return this.request('/api/bot/v1/votePoll', { method: 'POST', body: JSON.stringify({ chat_id: String(chatId), message_id: String(messageId), option_indexes: optionIndexes }) });
  }

  async uploadMedia(input, options = {}) {
    const media = await this.readMedia(input, options);
    const response = await this.request('/api/bot/v1/media', {
      method: 'POST', body: media.buffer,
      headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Type': media.mime, 'X-File-Name': encodeURIComponent(media.filename) }
    });
    return { ...response, filename: media.filename, mime: media.mime };
  }

  async sendMedia(chatId, input, type, options = {}) {
    const uploaded = await this.uploadMedia(input, options);
    return this.sendStructuredMessage({
      chat_id: String(chatId), type: String(type), media_id: uploaded.media_id,
      caption: String(options.caption || ''), duration: Number(options.duration || 0),
      payload: options.payload || undefined
    });
  }

  async sendPhoto(chatId, input, options = {}) { return this.sendMedia(chatId, input, 'image', options); }
  async sendAudio(chatId, input, options = {}) { return this.sendMedia(chatId, input, 'audio', options); }
  async sendVideo(chatId, input, options = {}) { return this.sendMedia(chatId, input, 'video', options); }
  async sendDocument(chatId, input, options = {}) { return this.sendMedia(chatId, input, 'document', options); }
  async sendSticker(chatId, input, options = {}) { return this.sendMedia(chatId, input, 'sticker', options); }

  async getMedia(mediaId) {
    const response = await fetchRka(`${this.baseURL}/api/bot/v1/media/${encodeURIComponent(String(mediaId))}`, {
      headers: { Authorization: `Bearer ${this.token}` }, signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw new Error(`Gagal mengunduh media RKA (HTTP ${response.status}).`);
    return Buffer.from(await response.arrayBuffer());
  }

  async readMedia(input, options = {}) {
    if (Buffer.isBuffer(input)) return { buffer: input, filename: String(options.filename || 'upload.bin'), mime: String(options.mime || this.mimeFor(options.filename || 'upload.bin')) };
    if (input instanceof Uint8Array) return { buffer: Buffer.from(input), filename: String(options.filename || 'upload.bin'), mime: String(options.mime || this.mimeFor(options.filename || 'upload.bin')) };
    const filename = String(input || '');
    if (!filename) throw new TypeError('Berkas media harus berupa path atau Buffer.');
    if (/^https:\/\//i.test(filename)) {
      const response = await fetch(filename, { signal: AbortSignal.timeout(20000), redirect: 'follow' });
      if (!response.ok) throw new Error(`Gagal mengambil media URL (HTTP ${response.status}).`);
      const declared = Number(response.headers.get('content-length') || 0);
      if (declared > 20 * 1024 * 1024) throw new Error('Media URL melebihi batas 20 MB.');
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length > 20 * 1024 * 1024) throw new Error('Media URL melebihi batas 20 MB.');
      const name = path.basename(new URL(filename).pathname) || 'remote.bin';
      return { buffer, filename: String(options.filename || name), mime: String(options.mime || response.headers.get('content-type') || this.mimeFor(name)) };
    }
    const absolute = path.resolve(filename);
    const stat = await fs.stat(absolute);
    if (!stat.isFile() || stat.size > 20 * 1024 * 1024) throw new Error('File tidak valid atau melebihi batas 20 MB.');
    const buffer = await fs.readFile(absolute);
    return { buffer, filename: path.basename(absolute), mime: String(options.mime || this.mimeFor(absolute)) };
  }

  mimeFor(filename) {
    const ext = path.extname(String(filename)).toLowerCase();
    return ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.txt': 'text/plain', '.zip': 'application/zip' })[ext] || 'application/octet-stream';
  }

  async request(route, options = {}) {
    const headers = { Authorization: `Bearer ${this.token}`, ...(options.headers || {}) };
    if (options.body !== undefined && !headers['Content-Type'] && !Buffer.isBuffer(options.body)) headers['Content-Type'] = 'application/json';
    const response = await fetchRka(`${this.baseURL}${route}`, { ...options, headers, signal: AbortSignal.timeout(30000) });
    const type = response.headers.get('content-type') || '';
    const data = type.includes('application/json') ? await response.json().catch(() => ({})) : Buffer.from(await response.arrayBuffer());
    if (!response.ok) throw new Error(data && typeof data === 'object' && data.error ? data.error : `R,K,A CHAT API HTTP ${response.status}`);
    return data?.result ?? data;
  }

  async pollLoop() {
    let delay = this.pollIntervalMs;
    while (this.running) {
      try {
        const data = await this.request(`/api/bot/v1/updates?offset=${this.offset}&limit=100`);
        const updates = Array.isArray(data) ? data : [];
        if (!updates.length) { await this.sleep(delay); delay = this.pollIntervalMs; continue; }
        for (const update of updates) {
          if (!this.running) break;
          const updateId = Number(update.update_id || 0);
          if (!updateId || updateId <= this.offset) continue;
          try {
            await this.handler(this.makeContext(update.message || {}, update));
            this.offset = updateId;
            await this.saveOffset();
          } catch (error) {
            this.onError(error);
            // Do not block the queue forever on a poisonous command. The caller may opt to retry
            // at its command layer; after this handler failure, advance once to keep polling.
            this.offset = updateId;
            await this.saveOffset().catch(this.onError);
          }
        }
        delay = this.pollIntervalMs;
      } catch (error) {
        this.onError(error);
        await this.sleep(delay);
        delay = Math.min(15000, Math.max(this.pollIntervalMs, delay * 2));
      }
    }
  }

  makeContext(message, update) {
    const chatId = String(message.chat?.id || message.from?.id || '');
    const ctx = {
      update, message,
      chat: { id: chatId, type: message.chat?.type || 'private', title: message.chat?.title || '' },
      from: message.from || {},
      text: typeof message.text === 'string' ? message.text : '',
      type: message.message_type || 'text', payload: message.payload || null,
      mediaId: message.media_id || null,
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
      replyWithCarousel: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'carousel_message', payload }),
      replyWithProductCollection: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'product_collection', payload }),
      replyWithShopStorefront: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'shop_storefront', payload }),
      replyWithScheduledCall: (payload, options = {}) => this.sendStructuredMessage({ ...options, chat_id: chatId, type: 'scheduled_call_creation', payload }),
      sendStructuredMessage: message => this.sendStructuredMessage({ ...message, chat_id: String(message.chat_id || chatId) })
    };
    return ctx;
  }

  sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
}

module.exports = { RkaChatBot, normalizeBaseURL, explainNetworkError, DEFAULT_API_URL };
