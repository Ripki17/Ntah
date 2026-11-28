'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { RkaChatBot, DEFAULT_API_URL } = require('../lib/rka-chat-client.cjs');
const { normalizePairingCode, promptPairingCode } = require('../lib/pairing-prompt.cjs');
const { TokenVault } = require('../lib/token-vault.cjs');
const { RkaNativeTransport } = require('../lib/rka-transport.cjs');
const { makeNativeMessage, normalizeNativeCommand } = require('../lib/rka-message-adapter.cjs');
const { isRestrictedMessage, getUnsupportedReason } = require('../lib/command-policy.cjs');
const { AIRich, Carousel, Extension } = require('../lib/rka-rich-builder.cjs');

test('pairing exchanges one-time RKA code for native bot token', async () => {
  const previous = global.fetch;
  let called;
  const calls = [];
  global.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    if (String(url).endsWith('/api/health')) {
      return new Response(JSON.stringify({ ok: true, brand: 'R,K,A CHAT' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true, result: { id: 'hawiya_bot', name: 'HAWIYA', ownerId: 'owner_1', token: 'T'.repeat(64) } }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const result = await RkaChatBot.exchangePairingCode('0123abcdef', 'https://rka.example');
    assert.equal(result.id, 'hawiya_bot');
    assert.equal(calls[0].url, 'https://rka.example/api/health');
    assert.equal(calls[1].url, 'https://rka.example/api/bot/v1/pair');
    assert.equal(JSON.parse(calls[1].options.body).code, '0123ABCDEF');
    assert.equal(calls[1].options.method, 'POST');
  } finally { global.fetch = previous; }
});

test('token vault encrypts token at rest and can restore it', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rka-vault-'));
  const file = path.join(dir, 'token.enc');
  try {
    const vault = new TokenVault(file, 'private-rka-vault-secret-32-chars-min');
    await vault.save('secret-bot-token-value');
    const raw = await fs.readFile(file, 'utf8');
    assert.equal(raw.includes('secret-bot-token-value'), false);
    assert.equal(await vault.load(), 'secret-bot-token-value');
    const mode = (await fs.stat(file)).mode & 0o777;
    assert.equal(mode, 0o600);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('native event adapter maps text and media to HAWIYA command shapes', async () => {
  const transport = { sendMessage: async (...a) => a, downloadMediaMessage: async () => Buffer.from('media') };
  const text = makeNativeMessage({ message: { message_id: 'm1', text: '.ping', from: { id: 'user_1' }, chat: { id: 'user_1' } }, text: '.ping', chat: { id: 'user_1' }, from: { id: 'user_1' } }, transport, 'owner_1');
  assert.equal(text.type, 'conversation'); assert.equal(text.body, '.ping');
  const media = makeNativeMessage({ message: { message_id: 'm2', text: 'lihat ini', message_type: 'image', media_id: 'media_1', payload: { mime: 'image/png' }, from: { id: 'user_2' }, chat: { id: 'user_2' } }, type: 'image', text: 'lihat ini', mediaId: 'media_1', payload: { mime: 'image/png' }, chat: { id: 'user_2' }, from: { id: 'user_2' } }, transport, 'owner_1');
  assert.equal(media.type, 'imageMessage'); assert.equal(media.isMedia, true); assert.equal(media.msg.mimetype, 'image/png');
  assert.deepEqual(await media.download(), Buffer.from('media'));
});

test('native start command maps to HAWIYA menu', () => {
  const m = normalizeNativeCommand({ body: '/start', text: '/start', type: 'conversation', message: { conversation: '/start' } });
  assert.equal(m.body, '.menu'); assert.equal(m.message.conversation, '.menu');
});

test('transport emits native rich messages and media methods, not WhatsApp socket frames', async () => {
  const calls = [];
  const bot = {
    sendMessage: async (...args) => { calls.push(['text', ...args]); return { ok: true }; },
    sendStructuredMessage: async (...args) => { calls.push(['rich', ...args]); return { ok: true }; },
    sendPhoto: async (...args) => { calls.push(['photo', ...args]); return { ok: true }; },
    sendAudio: async (...args) => { calls.push(['audio', ...args]); return { ok: true }; },
    sendVideo: async (...args) => { calls.push(['video', ...args]); return { ok: true }; },
    sendDocument: async (...args) => { calls.push(['document', ...args]); return { ok: true }; },
    sendSticker: async (...args) => { calls.push(['sticker', ...args]); return { ok: true }; }
  };
  const transport = new RkaNativeTransport(bot, { id: 'hawiya_bot', name: 'HAWIYA' });
  await transport.sendMessage('user_1', { text: 'Hello' });
  await transport.sendMessage('user_1', { text: 'Choose', buttons: [{ buttonId: 'yes', buttonText: { displayText: 'Yes' } }] });
  await transport.sendMessage('user_1', { image: Buffer.from('x'), caption: 'pic' });
  assert.equal(calls[0][0], 'text');
  assert.equal(calls[1][0], 'rich');
  assert.equal(calls[2][0], 'photo');
});

test('restricted code execution, bulk spam and slot commands remain blocked', () => {
  assert.equal(isRestrictedMessage('exec', '.exec process.exit()'), true);
  assert.equal(isRestrictedMessage('', '> process.exit()'), true);
  assert.equal(isRestrictedMessage('broadcast', '.broadcast all'), true);
  assert.equal(isRestrictedMessage('slot', '.slot'), true);
  assert.equal(isRestrictedMessage('ping', '.ping'), false);
});

test('HAWIYA Rich Builder emits RKA rich_card and carousel payloads', async () => {
  const sent = [];
  const bot = { sendStructuredMessage: async value => { sent.push(value); return value; } };
  const transport = new RkaNativeTransport(bot, { id: 'hawiya_bot' });
  await new AIRich(transport).addText('Halo RKA').addSuggest(['Menu', 'Ping']).send('user_1');
  await new Carousel(transport).setTitle('Pilihan').card(card => card.title('Cuaca').text('Jakarta').addReply('Buka', 'weather')).send('user_1');
  assert.equal(sent[0].type, 'rich_card');
  assert.equal(sent[0].chat_id, 'user_1');
  assert.equal(sent[0].payload.blocks[0].text, 'Halo RKA');
  assert.equal(sent[1].type, 'rich_card');
  assert.equal(sent[1].payload.cards[0].title, 'Cuaca');
});

test('native event adapter exposes quoted RKA media and sender', async () => {
  const transport = { downloadMediaMessage: async ({ mediaId }) => Buffer.from(mediaId) };
  const message = makeNativeMessage({
    message: {
      message_id: 'm2', text: 'gunakan foto ini', from: { id: 'user_1' }, chat: { id: 'user_1' },
      reply_to_message: { message_id: 'm1', from: { id: 'user_2', first_name: 'Teman' }, text: 'foto', message_type: 'image', media_id: 'media_1', payload: { mime: 'image/jpeg' } }
    }, text: 'gunakan foto ini', chat: { id: 'user_1' }, from: { id: 'user_1' }
  }, transport, 'owner_1');
  assert.equal(message.quoted.sender, 'user_2');
  assert.equal(message.quoted.type, 'imageMessage');
  assert.equal(message.quoted.msg.mimetype, 'image/jpeg');
  assert.deepEqual(await message.quoted.download(), Buffer.from('media_1'));
});


test('native compatibility policy blocks WA/group-only actions without fabricating support', () => {
  assert.match(getUnsupportedReason('warn'), /Bot API grup R,K,A CHAT/);
  assert.match(getUnsupportedReason('playch'), /endpoint native R,K,A CHAT/);
  assert.equal(getUnsupportedReason('ping'), '');
  assert.equal(isRestrictedMessage('addplugins', '.addplugins https://example.invalid/plugin.js'), true);
  assert.equal(isRestrictedMessage('startjpm', '.startjpm'), true);
  assert.equal(isRestrictedMessage('backup', '.backup on'), true);
  assert.match(getUnsupportedReason('listgrup'), /Bot API grup R,K,A CHAT/);
});


test('polling runtime receives a private RKA update and automatically sends a bot reply', async () => {
  const previous = global.fetch;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rka-poll-'));
  const calls = [];
  let delivered = false;
  global.fetch = async (url, options = {}) => {
    const route = new URL(url).pathname;
    calls.push({ route, options });
    const json = value => new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } });
    if (route === '/api/bot/v1/me') return json({ result: { id: 'hawiya_bot', name: 'HAWIYA', ownerId: 'owner_1' } });
    if (route === '/api/bot/v1/updates') {
      if (!delivered) {
        delivered = true;
        return json({ result: [{ update_id: 7, message: { message_id: 'm7', text: '/start', message_type: 'text', from: { id: 'user_1' }, chat: { id: 'user_1', type: 'private' } } }] });
      }
      return json({ result: [] });
    }
    if (route === '/api/bot/v1/sendMessage') return json({ result: { message_id: 'reply_1' } });
    throw new Error(`Unexpected API route ${route}`);
  };
  const bot = new RkaChatBot({ token: 'native-token', baseURL: 'https://rka.example', pollIntervalMs: 500, offsetFile: path.join(dir, 'offset.json') });
  bot.start(async ctx => { assert.equal(ctx.chat.type, 'private'); assert.equal(ctx.text, '/start'); await ctx.reply('HAWIYA siap membantu.'); });
  try {
    const running = bot.launch();
    const deadline = Date.now() + 1500;
    while (!calls.some(call => call.route === '/api/bot/v1/sendMessage') && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
    await bot.stop();
    await running;
    const send = calls.find(call => call.route === '/api/bot/v1/sendMessage');
    assert.ok(send, 'expected the bot to send a reply');
    assert.equal(JSON.parse(send.options.body).chat_id, 'user_1');
    assert.equal(JSON.parse(send.options.body).text, 'HAWIYA siap membantu.');
    assert.equal(JSON.parse(await fs.readFile(path.join(dir, 'offset.json'), 'utf8')).offset, 7);
  } finally {
    await bot.stop();
    global.fetch = previous;
    await fs.rm(dir, { recursive: true, force: true });
  }
});


test('pairing health-check failure leaves the one-time code unconsumed', async () => {
  const previous = global.fetch;
  const calls = [];
  global.fetch = async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ ok: false }), { status: 503, headers: { 'content-type': 'application/json' } });
  };
  try {
    await assert.rejects(
      RkaChatBot.exchangePairingCode('0123abcdef', 'https://rka.example'),
      /Health check gagal \(HTTP 503\)/
    );
    assert.deepEqual(calls, ['https://rka.example/api/health']);
  } finally { global.fetch = previous; }
});

test('pairing reports actionable DNS diagnostics without attempting one-time POST', async () => {
  const previous = global.fetch;
  const calls = [];
  global.fetch = async url => {
    calls.push(String(url));
    const cause = Object.assign(new Error('getaddrinfo ENOTFOUND api.example'), { code: 'ENOTFOUND' });
    throw new TypeError('fetch failed', { cause });
  };
  try {
    await assert.rejects(
      RkaChatBot.exchangePairingCode('0123abcdef', 'https://api.example'),
      /DNS host tidak ditemukan.*ENOTFOUND: getaddrinfo ENOTFOUND api\.example/s
    );
    assert.deepEqual(calls, ['https://api.example/api/health']);
  } finally { global.fetch = previous; }
});

test('API base URL rejects malformed or unsafe values', () => {
  assert.throws(() => new RkaChatBot({ baseURL: 'not-a-url' }), /bukan URL yang valid/);
  assert.throws(() => new RkaChatBot({ baseURL: 'ftp://api.example' }), /HTTP\(S\)/);
});


test('RKA API default points to the provided production domain', () => {
  assert.equal(DEFAULT_API_URL, 'https://rkachat.rkadesignpanel.my.id');
  assert.equal(new RkaChatBot({ token: 'x' }).baseURL, DEFAULT_API_URL);
});

test('console pairing accepts a pasted 10-character code without showing it in output', async () => {
  const { PassThrough } = require('node:stream');
  const input = new PassThrough();
  const output = new PassThrough();
  let captured = '';
  output.on('data', chunk => { captured += chunk.toString(); });
  const pending = promptPairingCode({ input, output, terminal: false });
  setImmediate(() => input.end('ab-cd-012345\n'));
  const code = await pending;
  assert.equal(code, 'ABCD012345');
  assert.equal(captured.includes(code), false);
  assert.match(captured, /Format kode valid/);
});

test('console pairing rejects other characters instead of extracting accidental hex letters', async () => {
  const { PassThrough } = require('node:stream');
  const input = new PassThrough();
  const output = new PassThrough();
  const pending = promptPairingCode({ input, output, terminal: false, maxAttempts: 1 });
  setImmediate(() => input.end('KODE: ABCDE12345\n'));
  await assert.rejects(pending, /1 percobaan format kode pairing gagal/);
});

test('pairing prompt normalizes only a real 10-hex code', () => {
  assert.equal(normalizePairingCode('AB-CD-012345'), 'ABCD012345');
  assert.equal(normalizePairingCode('1234567890'), '1234567890');
  assert.equal(normalizePairingCode('KODE: ABCDE12345'), '');
  assert.equal(normalizePairingCode('ABCDE1234Z'), '');
});

test('HAWIYA transport public message types match the backend schema exactly', () => {
  const { SENDABLE_TYPES } = require('../lib/rka-transport.cjs');
  const backend = require('../../backend/lib/message-types.js');
  assert.deepEqual([...SENDABLE_TYPES].sort(), [...backend.SENDABLE_TYPES].sort());
  assert.equal(SENDABLE_TYPES.size, 168);
});

test('native adapter preserves type and payload for every public API message type', () => {
  const { SENDABLE_TYPES } = require('../lib/rka-transport.cjs');
  for (const type of SENDABLE_TYPES) {
    const payload = { marker: type };
    const message = makeNativeMessage({ message: { message_id: `msg_${type}`, message_type: type, text: '', payload, from: { id: 'user_1' }, chat: { id: 'user_1' } }, chat: { id: 'user_1' }, from: { id: 'user_1' } }, {}, 'owner_1');
    assert.equal(message.rkaType, type, `${type} should be preserved`);
    assert.deepEqual(message.rkaPayload, payload, `${type} payload should be preserved`);
  }
});

test('native AI router handles only known commands and provider aliases', () => {
  const { parseNativeAICommand } = require('../lib/native-ai-router.cjs');
  assert.deepEqual(parseNativeAICommand('.ai halo'), { command: 'ai', provider: 'gemini', input: 'halo' });
  assert.deepEqual(parseNativeAICommand('.ytplayv4 Daft Punk'), { command: 'ytplayv4', provider: 'ytplayv4', input: 'Daft Punk' });
  assert.equal(parseNativeAICommand('.exec console.log(1)'), null);
});


test('OCR accepts only HTTPS URLs resolving entirely to public IPs', async () => {
  const { publicHttpsUrl, isPublicAddress } = require('../lib/rka-ai-providers.cjs');
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('127.0.0.1'), false);
  assert.equal(isPublicAddress('10.2.3.4'), false);
  const { assertSafePrompt } = require('../lib/rka-ai-providers.cjs');
  assert.throws(() => assertSafePrompt('cara membuat bom'), /tidak dapat diproses/);
  assert.throws(() => assertSafePrompt('cara bunuh diri'), /tidak dapat diproses/);
  assert.equal(await publicHttpsUrl('https://images.example.com/test.png', async () => [
    { address: '93.184.216.34', family: 4 }
  ]), 'https://images.example.com/test.png');
  await assert.rejects(
    publicHttpsUrl('https://images.example.com/test.png', async () => [
      { address: '93.184.216.34', family: 4 }, { address: '10.0.0.5', family: 4 }
    ]), /jaringan privat/);
  await assert.rejects(publicHttpsUrl('http://images.example.com/test.png'), /HTTPS publik/);
  await assert.rejects(publicHttpsUrl('https://127.0.0.1/private.png'), /jaringan privat/);
});


test('native menu advertises only curated native commands and keeps the banner image', () => {
  const fs = require('node:fs');
  const { buildMenuText, collectCommands } = require('../lib/native-menu.cjs');
  const menu = buildMenuText('HAWIYA');
  const commands = collectCommands().flatMap(group => group.commands);
  assert.ok(menu.commandCount <= 20);
  assert.ok(commands.includes('.menu') && commands.includes('.ping') && commands.includes('.ocr'));
  assert.ok(!commands.includes('.jpm') && !commands.includes('.slot') && !commands.includes('.tagall'));
  assert.ok(fs.readFileSync(require('node:path').join(__dirname, '../lib/media/menu_banner.jpg')).subarray(0, 2).equals(Buffer.from([0xff, 0xd8])));
});

test('HAWIYA transport accepts all public rich message families', async () => {
  const { RkaNativeTransport, SENDABLE_TYPES } = require('../lib/rka-transport.cjs');
  const calls = [];
  const transport = new RkaNativeTransport({
    id: 'hawiya',
    async sendStructuredMessage(message) { calls.push(message); return message; }
  }, { id: 'hawiya', name: 'HAWIYA' });
  const examples = [
    ['carousel_message', { title: 'Options', cards: [{ id: 'a' }, { id: 'b' }] }],
    ['flow_message', { title: 'Form', fields: [{ id: 'name', label: 'Name', type: 'text' }] }],
    ['contact_bundle', { contacts: [{ name: 'RKA', phone: '+628123456789' }] }],
    ['game_card', { title: 'Quiz', category: 'quiz', html: '<p>Offline</p>' }],
    ['poll_snapshot', { question: 'Choose', options: [{ text: 'A', votes: 1 }, { text: 'B', votes: 0 }], totalVotes: 1 }],
    ['sticker_pack_message', { title: 'Pack', items: [{ mediaId: 'media_1' }] }],
    ['event_invitation', { title: 'Event', startsAt: '2027-01-01T10:00:00.000Z' }],
    ['route_card', { title: 'Route', stops: [{ label: 'A' }, { label: 'B' }] }],
    ['ai_prompt_suggestions', { suggestions: [{ promptId: 'p1', prompt: 'Continue' }] }],
    ['ai_sources_card', { sources: [{ title: 'Docs', url: 'https://example.com' }] }],
    ['ai_media_collection', { items: [{ mediaId: 'm1', type: 'image' }] }],
    ['ai_reel_collection', { reels: [{ title: 'Demo', mediaId: 'm2' }] }],
    ['ai_artifact_card', { title: 'Code', artifactType: 'code', content: 'print(1)' }],
    ['ai_progress_plan', { description: 'Plan', steps: [{ title: 'Research', status: 'planned' }] }],
    ['ai_feedback_message', { targetMessageId: 'msg_1', rating: 'positive' }],
    ['event_response', { eventMessageId: 'event_1', response: 'going' }],
    ['ai_rich_map', { centerLatitude: -6.2, centerLongitude: 106.8, annotations: [] }],
    ['ai_rich_table', { rows: [{ items: ['A', 'B'] }] }],
    ['ai_rich_code', { codeLanguage: 'js', codeBlocks: [{ codeContent: 'const x=1' }] }],
    ['ai_rich_latex', { expressions: [{ latexExpression: 'x^2' }] }],
    ['ai_image_grid', { items: [{ mediaId: 'm3' }] }],
    ['ai_inline_image', { mediaId: 'm4', alignment: 'center' }],
    ['ai_dynamic_chart', { chartType: 'bar', labels: ['A'], series: [{ name: 'Series', values: [1] }] }],
    ['study_quiz', { question: 'Pilih?', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }]
  ];
  for (const [type, payload] of examples) {
    assert.equal(SENDABLE_TYPES.has(type), true, `${type} should be sendable`);
    await transport.sendStructuredMessage({ chat_id: 'chat_1', type, payload });
  }
  assert.equal(calls.length, examples.length);
  assert.deepEqual(calls.map(x => x.type), examples.map(x => x[0]));
});


test('HAWIYA bot context exposes helpers for v3.9.0–v3.9.3 workflows and Proto-inspired messages', async () => {
  const bot = new RkaChatBot({ id: 'hawiya', token: 'test-token' });
  const calls = [];
  bot.sendStructuredMessage = async message => { calls.push(message); return message; };
  const ctx = bot.makeContext({ chat: { id: 'chat_1' }, from: { id: 'owner_1' } }, { update_id: 991 });
  const fixtures = [
    ['replyWithBotWorkflowCard', 'bot_workflow_card', { title: 'Build', steps: [{ id: 'one', label: 'Compile', status: 'planned' }] }],
    ['replyWithApprovalRequest', 'approval_request', { title: 'Review', details: 'Check changes', choices: ['approve', 'reject'] }],
    ['replyWithApprovalResponse', 'approval_response', { requestMessageId: 'req_1', choiceId: 'approve' }],
    ['replyWithWorkflowStepUpdate', 'workflow_step_update', { workflowId: 'wf_1', stepId: 'compile', status: 'finished' }],
    ['replyWithCodeDiffCard', 'code_diff_card', { title: 'Patch', language: 'diff', diff: '+ok' }],
    ['replyWithVoiceTranscriptionCard', 'voice_transcription_card', { transcript: 'Halo' }],
    ['replyWithCollaborativeCanvasSnapshot', 'collaborative_canvas_snapshot', { elements: [] }],
    ['replyWithAutomationRecipeCard', 'automation_recipe_card', { title: 'Recipe', steps: [{ description: 'Run check' }] }],
    ['replyWithSpoiler', 'spoiler_message', { content: 'Hidden' }],
    ['replyWithPhoneNumberRequest', 'request_phone_number_message', { purpose: 'Contact' }],
    ['replyWithLocationRequest', 'request_location_message', { purpose: 'Meetup' }],
    ['replyWithNewsletterInvite', 'newsletter_follower_invite_message', { channelId: 'news_1' }],
    ['replyWithPaymentRequest', 'payment_request', { provider: 'pay.example', reference: 'inv_1', amount_minor: '10000', currency: 'IDR', description: 'Invoice' }],
    ['replyWithPaymentReminder', 'payment_reminder_message', { description: 'Reminder', amount: 100, currency: 'IDR' }],
    ['replyWithSplitPaymentSummary', 'split_payment_summary_message', { title: 'Split', totalAmount: 100, currency: 'IDR', participants: [{ name: 'A', amount: 100 }] }],
    ['replyWithCallLog', 'call_log_message', { outcome: 'connected', durationSeconds: 22 }],
    ['replyWithAddYours', 'status_add_yours_message', { prompt: 'Bagikan karyamu' }],
    ['replyWithStatusNotification', 'status_notification_message', { notificationType: 'status_reshare', originalStatusId: 's1' }],
    ['replyWithStatusStickerInteraction', 'status_sticker_interaction_message', { statusMessageId: 's1', stickerKey: 'st1', interactionType: 'reaction' }],
    ['replyWithLocationRequestUpdate', 'request_location_update_message', { updateType: 'cancel', requestMessageId: 'r1' }],
    ['replyWithMediaAnnotation', 'media_annotation_card', { targetMediaId: 'm1', annotations: [{ kind: 'text', text: 'Catatan', x: 10, y: 15 }] }],
    ['replyWithVideoEndCard', 'video_end_card', { username: 'creator', caption: 'Selesai' }],
    ['replyWithInstantImage', 'instant_image_message', { altText: 'Preview' }],
    ['replyWithInstantVideo', 'instant_video_message', { caption: 'Clip' }],
    ['replyWithGroupMentionCard', 'group_mention_card', { groupName: 'RKA Dev', mentions: [{ userId: 'u1', displayName: 'Contributor' }] }],
    ['replyWithBotForwardedCard', 'bot_forwarded_card', { botName: 'BuildBot', summary: 'Build lulus' }],
    ['replyWithNewsletterAdminProfile', 'newsletter_admin_profile_card', { channelId: 'c1', channelName: 'Updates', adminDisplayName: 'Admin' }],
    ['replyWithNewsletterAdminInvite', 'newsletter_admin_invite_card', { channelId: 'c1', channelName: 'Updates', inviterName: 'Owner', expiresAt: '2026-12-01T10:00:00Z' }],
    ['replyWithNewsletterAdminInviteMessage', 'newsletter_admin_invite', { channelId: 'c1', channelName: 'Updates', inviterName: 'Owner', expiresAt: '2026-12-01T10:00:00Z' }],
    ['replyWithScheduledCallUpdate', 'scheduled_call_update_card', { scheduledCallMessageId: 'call1', updateType: 'cancel' }],
    ['replyWithEventCover', 'event_cover_card', { eventMessageId: 'event1', coverMediaId: 'media1', title: 'Meetup' }],
    ['replyWithExtension', 'generic_extension', { namespace: 'id.rkadesign.bot', title: 'Build', components: [{ kind: 'badge', text: 'OK' }] }]
  ];
  for (const [method, type, payload] of fixtures) {
    assert.equal(typeof ctx[method], 'function', `${method} is available`);
    if (method === 'replyWithInstantImage' || method === 'replyWithInstantVideo') await ctx[method]('media1', payload);
    else await ctx[method](payload);
  }
  assert.equal(calls.length, fixtures.length);
  assert.deepEqual(calls.map(message => message.type), fixtures.map(row => row[1]));
  assert.ok(calls.every(message => message.chat_id === 'chat_1'));
});


test('HAWIYA Extension builder creates declarative components without executable markup', async () => {
  const calls = [];
  const transport = { sendStructuredMessage: async message => { calls.push(message); return message; } };
  const builder = new Extension(transport, 'id.rkadesign.bot', 'Status build')
    .setVersion('1.2.0')
    .addBadge('LULUS')
    .addKeyValue('Versi', '3.9.2')
    .addList(['Syntax', 'Unit test'])
    .addCode('text', 'BUILD OK')
    .setFallback('Perbarui RKA CHAT untuk melihat detail.');
  await builder.send('chat_1');
  assert.equal(calls[0].type, 'generic_extension');
  assert.equal(calls[0].chat_id, 'chat_1');
  assert.equal(calls[0].payload.namespace, 'id.rkadesign.bot');
  assert.deepEqual(calls[0].payload.components.map(x => x.kind), ['badge','key_value','list','code']);
  assert.equal(Object.hasOwn(calls[0].payload, 'html'), false);
});


test('HAWIYA client exposes current-chat reaction and poll action helpers', async () => {
  const bot = new RkaChatBot({ id: 'bot_1', token: 'test-token' });
  const calls = [];
  bot.request = async (route, options) => { calls.push({ route, body: JSON.parse(options.body) }); return { ok: true }; };
  const ctx = bot.makeContext({ chat: { id: 'chat_1' }, from: { id: 'user_1' } }, { update_id: 99 });
  await ctx.reactToMessage('msg_1', '🔥');
  await ctx.votePoll('poll_1', [1]);
  assert.deepEqual(calls, [
    { route: '/api/bot/v1/reactToMessage', body: { chat_id: 'chat_1', message_id: 'msg_1', emoji: '🔥' } },
    { route: '/api/bot/v1/votePoll', body: { chat_id: 'chat_1', message_id: 'poll_1', option_indexes: [1] } }
  ]);
});
