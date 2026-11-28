import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { RkaChatBot } = require('../sdk/rka-chat-bot');

test('Bot SDK exposes proto-inspired rich message helpers with fixed chat/type binding', async () => {
  const bot = new RkaChatBot({ id: 'bot_1', token: 'test-token' });
  const calls = [];
  bot.sendStructuredMessage = async (message) => { calls.push(message); return message; };
  const ctx = bot.makeContext({ chat: { id: 'chat_1' }, from: { id: 'user_1' } }, { update_id: 1 });
  const helpers = [
    ['replyWithCarousel', 'carousel_message', { title: 'Catalog', cards: [{ id: 'a' }, { id: 'b' }] }],
    ['replyWithFlow', 'flow_message', { title: 'Request', fields: [{ id: 'name', type: 'text' }] }],
    ['replyWithContactBundle', 'contact_bundle', { contacts: [{ name: 'RKA', phone: '+628123456789' }] }],
    ['replyWithGameCard', 'game_card', { title: 'Quiz', category: 'quiz', html: '<p>Hi</p>' }],
    ['replyWithPollSnapshot', 'poll_snapshot', { question: 'Choice?', options: [{ id: 'a', label: 'A', votes: 1 }, { id: 'b', label: 'B', votes: 0 }], totalVotes: 1 }],
    ['replyWithStickerPack', 'sticker_pack_message', { title: 'Pack', items: [{ mediaId: 'm1' }] }],
    ['replyWithEventInvitation', 'event_invitation', { title: 'Meetup', startsAt: '2027-01-01T12:00:00.000Z' }],
    ['replyWithRouteCard', 'route_card', { title: 'Route', stops: [{ label: 'A', address: 'A' }, { label: 'B', address: 'B' }] }],
    ['replyWithMusic', 'music_message', { title: 'Track', artist: 'Artist', audioMediaId: 'audio_1' }],
    ['replyWithAudioSticker', 'audio_sticker_message', { stickerMediaId: 'sticker_1', audioMediaId: 'audio_1' }],
    ['replyWithReveal', 'conditional_reveal_message', { text: 'Spoiler', revealLabel: 'Buka' }],
    ['replyWithQuestion', 'question_message', { question: 'Pilih?', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }],
    ['replyWithComment', 'comment_message', { targetMessageId: 'msg_1', text: 'Komentar' }],
    ['replyWithStatusPrompt', 'status_prompt_message', { prompt: 'Bagikan momen' }],
    ['replyWithMotionPhoto', 'motion_photo', { stillMediaId: 'still_1', motionMediaId: 'motion_1' }],
    ['replyWithStickerAnnotation', 'sticker_annotation', { targetMediaId: 'img_1', annotations: [{ kind: 'text', x: 10, y: 10, text: 'Halo' }] }],
    ['replyWithQuestionResponse', 'question_response_message', { questionMessageId: 'q_1', text: 'Jawaban' }],
    ['replyWithStatusAnswer', 'status_question_answer_message', { statusMessageId: 's_1', text: 'Jawaban status' }],
    ['replyWithStatusQuote', 'status_quoted_message', { originalStatusId: 's_1', text: 'Status dibagikan' }],
    ['replyWithPollOptionSuggestion', 'poll_add_option_message', { pollMessageId: 'p_1', optionText: 'Opsi baru' }],
    ['replyWithAiPromptSuggestions', 'ai_prompt_suggestions', { suggestions: [{ promptId: 'p1', prompt: 'Lanjutkan' }] }],
    ['replyWithAiSources', 'ai_sources_card', { sources: [{ title: 'Dokumentasi', url: 'https://example.com' }] }],
    ['replyWithAiMediaCollection', 'ai_media_collection', { items: [{ mediaId: 'm1', type: 'image' }] }],
    ['replyWithAiReels', 'ai_reel_collection', { reels: [{ title: 'Video', mediaId: 'm2' }] }],
    ['replyWithAiArtifact', 'ai_artifact_card', { title: 'Kode', artifactType: 'code', content: 'print(1)' }],
    ['replyWithAiProgress', 'ai_progress_plan', { description: 'Proses', steps: [{ title: 'Mulai', status: 'planned' }] }],
    ['replyWithAiFeedback', 'ai_feedback_message', { targetMessageId: 'msg_1', rating: 'positive' }],
    ['replyWithEventResponse', 'event_response', { eventMessageId: 'event_1', response: 'going' }],
    ['replyWithAiMap', 'ai_rich_map', { centerLatitude: -6.2, centerLongitude: 106.8, annotations: [] }],
    ['replyWithAiTable', 'ai_rich_table', { rows: [{ items: ['A', 'B'] }] }],
    ['replyWithAiCode', 'ai_rich_code', { codeLanguage: 'js', codeBlocks: [{ codeContent: 'const x=1' }] }],
    ['replyWithAiLatex', 'ai_rich_latex', { expressions: [{ latexExpression: 'x^2' }] }],
    ['replyWithAiImageGrid', 'ai_image_grid', { items: [{ mediaId: 'm1' }] }],
    ['replyWithAiInlineImage', 'ai_inline_image', { mediaId: 'm2', alignment: 'center' }],
    ['replyWithAiChart', 'ai_dynamic_chart', { chartType: 'bar', labels: ['A'], series: [{ name: 'S', values: [1] }] }],
    ['replyWithStudyQuiz', 'study_quiz', { question: 'Pilih?', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }],
    ['replyWithSpoiler', 'spoiler_message', { title: 'Spoiler', content: 'Isi tersembunyi' }],
    ['replyWithPhoneNumberRequest', 'request_phone_number_message', { title: 'Konfirmasi nomor', purpose: 'Verifikasi', optional: true }],
    ['replyWithLocationRequest', 'request_location_message', { title: 'Bagikan lokasi', purpose: 'Titik temu', expiresInSeconds: 300 }],
    ['replyWithNewsletterInvite', 'newsletter_follower_invite_message', { channelId: 'chan_news', channelName: 'Update RKA' }],
    ['replyWithPaymentRequest', 'payment_request', { provider: 'pay.example', reference: 'inv_1', amount_minor: '10000', currency: 'IDR', description: 'Invoice' }],
    ['replyWithPaymentReminder', 'payment_reminder_message', { title: 'Tagihan', description: 'Informasi pembayaran', amount: 10000, currency: 'IDR' }],
    ['replyWithSplitPaymentSummary', 'split_payment_summary_message', { title: 'Patungan', totalAmount: 20000, currency: 'IDR', participants: [{ name: 'A', amount: 10000 }, { name: 'B', amount: 10000 }] }],
    ['replyWithCallLog', 'call_log_message', { outcome: 'connected', durationSeconds: 45 }],
    ['replyWithAddYours', 'status_add_yours_message', { prompt: 'Bagikan karya' }],
    ['replyWithStatusNotification', 'status_notification_message', { notificationType: 'status_reshare', originalStatusId: 's1' }],
    ['replyWithStatusStickerInteraction', 'status_sticker_interaction_message', { statusMessageId: 's1', stickerKey: 'st1', interactionType: 'reaction' }],
    ['replyWithLocationRequestUpdate', 'request_location_update_message', { updateType: 'cancel', requestMessageId: 'r1' }],
    ['replyWithMediaAnnotation', 'media_annotation_card', { targetMediaId: 'm1', annotations: [{ kind: 'text', text: 'A', x: 10, y: 10 }] }],
    ['replyWithInstantImage', 'instant_image_message', { altText: 'Preview' }],
    ['replyWithInstantVideo', 'instant_video_message', { caption: 'Clip' }],
    ['replyWithGroupMentionCard', 'group_mention_card', { groupName: 'Project', mentions: [{ userId: 'u1', displayName: 'Rifqi' }] }],
    ['replyWithBotForwardedCard', 'bot_forwarded_card', { botName: 'BuildBot', summary: 'Build selesai', sourceLabel: 'CI' }],
    ['replyWithNewsletterAdminProfile', 'newsletter_admin_profile_card', { channelId: 'c1', channelName: 'RKA News', adminDisplayName: 'Admin' }],
    ['replyWithNewsletterAdminInvite', 'newsletter_admin_invite_card', { channelId: 'c1', channelName: 'RKA News', inviterName: 'Owner', expiresAt: '2027-01-01T00:00:00Z' }],
    ['replyWithNewsletterAdminInviteMessage', 'newsletter_admin_invite', { channelId: 'c1', channelName: 'RKA News', inviterName: 'Owner', expiresAt: '2027-01-01T00:00:00Z' }],
    ['replyWithScheduledCallUpdate', 'scheduled_call_update_card', { scheduledCallMessageId: 's1', updateType: 'cancel' }],
    ['replyWithEventCover', 'event_cover_card', { eventMessageId: 'e1', coverMediaId: 'm1', title: 'Meetup' }],
    ['replyWithVideoEndCard', 'video_end_card', { username: 'creator', caption: 'Selesai' }],
    ['replyWithExtension', 'generic_extension', { namespace: 'id.rkadesign.bot', title: 'Build', components: [{ kind: 'badge', text: 'OK' }] }]
  ];
  for (const [method, type, payload] of helpers) {
    const tampered = { chat_id: 'wrong_chat', type: 'text', payload: { tampered: true } };
    if (method === 'replyWithAudioSticker') await ctx[method](payload.stickerMediaId, payload, tampered);
    else if (method === 'replyWithInstantImage' || method === 'replyWithInstantVideo') await ctx[method](method === 'replyWithInstantImage' ? 'image_1' : 'video_1', payload, tampered);
    else await ctx[method](payload, tampered);
  }
  assert.equal(calls.length, helpers.length);
  for (let i = 0; i < helpers.length; i++) {
    assert.equal(calls[i].chat_id, 'chat_1');
    assert.equal(calls[i].type, helpers[i][1]);
    assert.deepEqual(calls[i].payload, helpers[i][2]);
    if (helpers[i][0] === 'replyWithInstantImage') assert.equal(calls[i].media_id, 'image_1');
    if (helpers[i][0] === 'replyWithInstantVideo') assert.equal(calls[i].media_id, 'video_1');
  }
});


test('Bot SDK dispatches type-specific handlers and slash commands without replacing global handler', async () => {
  const bot = new RkaChatBot({ id: 'bot_1', token: 'test-token' });
  const seen = [];
  bot.onMessageType('image', async ctx => seen.push(`type:${ctx.type}`));
  bot.onCommand('start', async (ctx, args) => seen.push(`cmd:${args}`));
  bot.start(async ctx => seen.push(`global:${ctx.type}`));
  await bot.dispatchUpdate(bot.makeContext({ message_type: 'image', chat: { id: 'chat_1' } }, { update_id: 1 }));
  await bot.dispatchUpdate(bot.makeContext({ message_type: 'text', text: '/start halo dunia', chat: { id: 'chat_1' } }, { update_id: 2 }));
  assert.deepEqual(seen, ['type:image', 'global:image', 'cmd:halo dunia', 'global:text']);
});


test('Bot SDK middleware wraps typed and command handlers in registration order', async () => {
  const bot = new RkaChatBot({ id: 'bot_1', token: 'test-token' });
  const seen = [];
  bot.use(async (ctx, next) => { seen.push('before'); await next(); seen.push('after'); });
  bot.use(async (ctx, next) => { seen.push('middleware-2'); await next(); });
  bot.onCommand('start', async () => seen.push('command'));
  await bot.dispatchUpdate(bot.makeContext({ message_type: 'text', text: '/start', chat: { id: 'chat_1' } }, { update_id: 3 }));
  assert.deepEqual(seen, ['before', 'middleware-2', 'command', 'after']);
});

test('Bot SDK reports handler errors through onError', async () => {
  const bot = new RkaChatBot({ id: 'bot_1', token: 'test-token' });
  const errors = [];
  bot.onError((error, ctx) => errors.push([error.message, ctx.chat.id]));
  bot.start(async () => { throw new Error('test failure'); });
  const ctx = bot.makeContext({ chat: { id: 'chat_2' } }, { update_id: 4 });
  await assert.rejects(bot.dispatchUpdate(ctx), /test failure/);
  await bot.errorHandler(new Error('handled'), ctx);
  assert.deepEqual(errors, [['handled', 'chat_2']]);
});


test('Bot SDK exposes reaction and poll action methods bound to the current private chat', async () => {
  const bot = new RkaChatBot({ id: 'bot_1', token: 'test-token' });
  const calls = [];
  bot.request = async (route, options) => { calls.push({ route, options: JSON.parse(options.body) }); return { ok: true }; };
  const ctx = bot.makeContext({ chat: { id: 'chat_1' }, from: { id: 'user_1' } }, { update_id: 88 });
  await ctx.reactToMessage('msg_1', '👍');
  await ctx.votePoll('poll_1', [0, 2]);
  assert.deepEqual(calls, [
    { route: '/api/bot/v1/reactToMessage', options: { chat_id: 'chat_1', message_id: 'msg_1', emoji: '👍' } },
    { route: '/api/bot/v1/votePoll', options: { chat_id: 'chat_1', message_id: 'poll_1', option_indexes: [0, 2] } }
  ]);
  await assert.rejects(() => ctx.votePoll('poll_1', '0'), /array/);
});
