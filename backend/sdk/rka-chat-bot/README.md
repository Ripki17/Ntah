# R,K,A CHAT Bot SDK

Node.js 20+ SDK for building bots on the **R,K,A CHAT Bot API**. It uses R,K,A CHAT's own bot token and API; it is not a WhatsApp Baileys fork and does not connect to WhatsApp's protocol.

## Create a bot

1. Open R,K,A CHAT Android and open **Bot saya**.
2. Create a bot, copy its token, and keep the token private.
3. Copy `templates/` to a new folder.
4. Install Node.js 20+, copy `.env.example` to `.env`, and fill in `BOT_TOKEN` and `RKA_CHAT_API`.
5. Run `npm install` and `npm start`.

The API permits a bot to reply only to a user who has started a conversation with the bot. Never ask users for passwords or OTP codes. Do not commit bot tokens.

## Minimal example

```js
const { RkaChatBot } = require('./sdk/rka-chat-bot');
const bot = new RkaChatBot({ token: process.env.BOT_TOKEN });

bot.start(async (ctx) => {
  if (ctx.text === '/start') await ctx.reply('Halo dari R,K,A CHAT!');
});

bot.launch().catch(console.error);
```

## SDK surface

- `await bot.getMessageSchema()` — read the versioned message types and API capability flags.
- `bot.sendStructuredMessage(message)` — send a validated text, media, or structured RKA envelope.
- `ctx.replyWithStructuredMessage(type, payload, options)` — reply with a structured message from an update handler.
- `ctx.replyWithButtons(payload)` / `ctx.replyWithList(payload)` — quick reply and row selection.
- `ctx.replyWithInteractive(payload)` — combined interactive message.
- `ctx.replyWithCarousel(payload)` — 2–10 action cards.
- `ctx.replyWithFlow(payload)` — validated form flow; answers are private per member.
- `ctx.replyWithContactBundle(payload)` — multi-contact cards.
- `ctx.replyWithGameCard(payload)` — offline HTML puzzle/quiz/memory/learning/arcade in a sandbox.
- `ctx.replyWithPollSnapshot(payload)` — read-only poll results.
- `ctx.replyWithStickerPack(payload)` — a pack of owned media items.
- `ctx.replyWithEventInvitation(payload)` — event with RSVP.
- `ctx.replyWithRouteCard(payload)` — a multi-stop route card.
- `ctx.sendStructuredMessage(message)` — send any currently enabled structured message to the current chat.
- `bot.start(handler)` — register the update handler.
- `await bot.launch()` — verify bot token and start long polling.
- `await bot.stop()` — stop polling cleanly.
- `ctx.update`, `ctx.message`, `ctx.chat`, `ctx.from`, `ctx.text` — update data.
- `ctx.reply(text)` / `ctx.sendMessage(text)` — send a text response.
- `ctx.replyWithPhoto(file, options)` — send an image.
- `ctx.replyWithAudio(file, options)` — send audio.
- `ctx.replyWithVideo(file, options)` — send video.
- `ctx.replyWithDocument(file, options)` — send a document.
- `ctx.replyWithSticker(file, options)` — send a sticker.

Media input may be a local file path, `Buffer`, or `Uint8Array`. `options` can include `filename`, `mime`, `caption`, and `duration`.

## REST API

- `GET /api/bot/v1/me`
- `GET /api/bot/v1/updates?offset=0&limit=100`
- `POST /api/bot/v1/sendMessage`
- `POST /api/bot/v1/media` (raw bytes)
- `POST /api/bot/v1/sendStructuredMessage` — validated structured JSON envelope.
- `POST /api/bot/v1/sendMedia`
- `GET /api/bot/v1/media/:id`

See `../../docs/API-REFERENCE.md` and `../../docs/MESSAGE-PROTOCOL.md` for request and schema details. The backend supports long polling in this SDK. Webhook delivery and the bot marketplace are supported. Inline mode in this release is a curated/static result catalog (not an arbitrary code execution environment): configure it with `setInlineResults`, publish with `setPublic`, and let users install the bot before they can insert a result. QR user-account pairing is for human multi-device sessions, not bot execution.

## Security

Store the token in an environment variable or secret manager. Rotate it immediately if exposed. Keep dependencies updated and validate user-supplied input. The SDK intentionally does not expose admin access or private chat history.


## Webhook mode

```js
const result = await bot.setWebhook('https://your-public-host.example/rka/webhook');
console.log('Save this signing secret in your secret manager:', result.secret);
// To fall back to long polling:
await bot.deleteWebhook();
```

For Express, preserve the raw body before JSON parsing and verify `X-RKA-Timestamp` and `X-RKA-Signature` with `RkaChatBot.verifyWebhook(rawBody, timestamp, signature, secret)`. See `../../docs/BOT-WEBHOOKS.md`.


## Typed handlers and command router

```js
bot
  .onMessageType('ai_prompt_suggestions', async ctx => {
    console.log(ctx.payload);
  })
  .onCommand('start', async (ctx, args) => {
    await ctx.reply(`Halo! ${args}`);
  })
  .start(async ctx => {
    // Global fallback handler remains active.
  });
```

## AI-rich message helpers

```js
await ctx.replyWithAiPromptSuggestions({ title: 'Lanjutkan', suggestions: [{ promptId: 'p1', prompt: 'Jelaskan lebih detail' }] });
await ctx.replyWithAiSources({ sources: [{ title: 'Dokumentasi', url: 'https://example.com' }] });
await ctx.replyWithAiProgress({ description: 'Menyiapkan jawaban', steps: [{ title: 'Riset', status: 'finished' }] });
```

Other helpers: `replyWithAiMediaCollection`, `replyWithAiReels`, `replyWithAiArtifact`, `replyWithAiFeedback`, and `replyWithEventResponse`. See `/developers/ai-message-families.html` for field limits.


## AI rich blocks dan study quiz

```js
bot.use(async (ctx, next) => {
  console.log('update type:', ctx.type);
  await next();
});

bot.onMessageType('image', async ctx => {
  await ctx.reply('Gambar diterima.');
});

bot.onCommand('mulai', async ctx => {
  await ctx.replyWithStudyQuiz({
    question: 'Apa ibu kota Jepang?',
    options: [{ id: 'tokyo', label: 'Tokyo' }, { id: 'osaka', label: 'Osaka' }],
    explanation: 'Tokyo adalah ibu kota Jepang.'
  });
});

bot.onError((error, ctx) => console.error('Bot error:', error.message, ctx?.chat?.id));
```

Rich helpers tambahan: `replyWithAiMap`, `replyWithAiTable`, `replyWithAiCode`, `replyWithAiLatex`, `replyWithAiImageGrid`, `replyWithAiInlineImage`, dan `replyWithAiChart`. Media helper membutuhkan media ID yang diunggah dan dimiliki bot. `study_quiz` merekam pilihan secara privat, bukan sistem ujian dengan jawaban tersembunyi.


## AI rich blocks v1.4.0

```js
await ctx.replyWithAiMap({ title: 'Titik meetup', centerLatitude: -6.2, centerLongitude: 106.8, annotations: [{ latitude: -6.21, longitude: 106.81, title: 'Gerbang' }] });
await ctx.replyWithAiTable({ title: 'Status', rows: [{ items: ['Layanan', 'Status'], isHeading: true }, { items: ['Chat', 'Aktif'] }] });
await ctx.replyWithAiCode({ codeLanguage: 'javascript', codeBlocks: [{ highlightType: 'keyword', codeContent: 'const answer = 42;' }] });
await ctx.replyWithAiLatex({ expressions: [{ latexExpression: 'a^2 + b^2 = c^2' }] });
await ctx.replyWithAiImageGrid({ items: [{ mediaId: 'MEDIA_ID_1', alt: 'Diagram' }] });
await ctx.replyWithAiInlineImage({ mediaId: 'MEDIA_ID_1', alignment: 'center', caption: 'Diagram' });
await ctx.replyWithAiChart({ chartType: 'bar', labels: ['Jan', 'Feb'], series: [{ name: 'Aktif', values: [12, 18] }] });
await ctx.replyWithStudyQuiz({ question: 'Ibu kota Jepang?', options: [{ id: 'tokyo', label: 'Tokyo' }, { id: 'osaka', label: 'Osaka' }] });
```

AI rich blocks dipetakan ke renderer khusus pada Web dan Android. LaTeX memakai fallback teks di client tanpa renderer matematika. Media harus sudah diunggah dan dimiliki bot. `study_quiz` hanya menyimpan respons privat per peserta dan tidak mengekspos jawaban peserta lain.

## Middleware dan error handling

`bot.use(async (ctx, next) => { ...; await next(); })` menjalankan middleware berurutan sebelum typed/command/global handlers. Handler dapat menghentikan pipeline dengan tidak memanggil `next()`. `bot.onError((error, ctx) => ...)` menerima error dari polling atau dispatch; handler sebaiknya tidak melempar error baru.

## v3.9.0 Workflow Rich Helpers

- `ctx.replyWithBotWorkflowCard(payload)`
- `ctx.replyWithApprovalRequest(payload)`
- `ctx.replyWithApprovalResponse(payload)`
- `ctx.replyWithWorkflowStepUpdate(payload)`
- `ctx.replyWithCodeDiffCard(payload)`
- `ctx.replyWithVoiceTranscriptionCard(payload)`
- `ctx.replyWithCollaborativeCanvasSnapshot(payload)`
- `ctx.replyWithAutomationRecipeCard(payload)`

These are structured, validated display/interactivity payloads. They do not execute code, shell commands, or automation on receipt.


## v3.9.5 message helpers

```js
await ctx.replyWithCallLog({ /* validated call summary fields */ });
await ctx.replyWithAddYours({ /* status prompt fields */ });
await ctx.replyWithStatusNotification({ /* status activity fields */ });
await ctx.replyWithStatusStickerInteraction({ /* sticker/status references */ });
await ctx.replyWithLocationRequestUpdate({ /* cancellation/update state only */ });
await ctx.replyWithMediaAnnotation({ /* owned media ID and bounded annotations */ });
await ctx.replyWithVideoEndCard({ /* video, creator and end-card metadata */ });

await ctx.replyWithExtension({
  namespace: 'id.example.mybot',
  schemaVersion: '1.0.0',
  title: 'Build status',
  components: [
    { kind: 'badge', text: 'PASS' },
    { kind: 'key_value', label: 'Build', value: '3.9.5' },
    { kind: 'list', items: ['Syntax', 'Unit tests'] },
    { kind: 'code', language: 'text', code: 'BUILD OK' }
  ]
});
```

`generic_extension` uses a strict component whitelist (`heading`, `text`, `badge`, `key_value`, `list`, `code`, `quote`, `divider`) and bounded payload sizes. It is a declarative cross-platform card, not arbitrary HTML/JavaScript execution. See `/developers/extensions.html` and `../../docs/DEVELOPER-EXTENSIONS-v1.md`.

Client build 395 supports these additions. Older clients receive the configured readable fallback while the original payload remains stored. The call-log card is informational; location-request updates in this release only support cancellation state and do not provide location tracking.


## v3.9.5 WAProto-inspired sendable helpers

```js
// Upload these files first, then pass the returned RKA media IDs.
await ctx.replyWithInstantImage('MEDIA_IMAGE_ID', { caption: 'Preview', altText: 'Diagram build' });
await ctx.replyWithInstantVideo('MEDIA_VIDEO_ID', { caption: 'Demo singkat', durationMs: 12000 });

await ctx.replyWithGroupMentionCard({
  groupName: 'RKA Developers',
  message: 'Contributor yang disebut dalam update ini',
  mentions: [{ userId: 'USER_ID_1', displayName: 'Contributor' }]
});

await ctx.replyWithBotForwardedCard({
  botName: 'BuildBot', summary: 'Build 395 selesai', sourceLabel: 'CI pipeline'
});

await ctx.replyWithNewsletterAdminProfile({
  channelId: 'CHANNEL_ID', channelName: 'RKA Updates',
  adminDisplayName: 'Admin RKA', about: 'Kabar pengembangan'
});

await ctx.replyWithNewsletterAdminInvite({
  channelId: 'CHANNEL_ID', channelName: 'RKA Updates', inviterName: 'Owner',
  expiresAt: '2026-12-01T10:00:00Z', message: 'Silakan tinjau undangan ini.'
});

await ctx.replyWithScheduledCallUpdate({
  scheduledCallMessageId: 'CALL_MESSAGE_ID', updateType: 'reschedule',
  scheduledAt: '2026-12-02T12:00:00Z', note: 'Waktu diperbarui.'
});

await ctx.replyWithEventCover({
  eventMessageId: 'EVENT_MESSAGE_ID', coverMediaId: 'MEDIA_IMAGE_ID',
  title: 'RKA Dev Meetup', caption: 'Sampai bertemu!'
});
```

Other allowed message types can be inspected at runtime with `await bot.getMessageSchema()`. Use `ctx.replyWithStructuredMessage(type, payload, options)` after checking the `sendable` status and payload schema. For poll thumbnails, pass options as objects with `text`, `mediaId`, and optional `altText`; the media must be uploaded and owned by the bot.

All media references are checked against the sender/bot owner. Group mention cards are visual and do not send push mentions. Newsletter-admin cards do not grant roles. Scheduled-call updates are informational and do not signal or initiate calls.

Client build `395` supports the 3.9.5 newsletter admin invite alias. Older clients receive a readable fallback while the original payload remains stored.

## WAProto-inspired sendable message helpers (R,K,A CHAT 3.9.5)

The SDK includes dedicated helpers for the eight additional public message families. Upload media first when a helper requires a media ID; the backend checks that every referenced media item belongs to the bot identity.

```js
await ctx.replyWithInstantImage(imageMediaId, { altText: 'Build preview', caption: 'Screenshot hasil build' });
await ctx.replyWithInstantVideo(videoMediaId, { caption: 'Demo singkat', durationMs: 12000 });

await ctx.replyWithGroupMentionCard({
  groupName: 'Project RKA',
  message: 'Tim yang ikut review',
  mentions: [{ userId: 'user_123', displayName: 'Developer' }]
});

await ctx.replyWithBotForwardedCard({
  botName: 'Build Bot',
  summary: 'Build Android berhasil.',
  sourceLabel: 'CI run #392'
});

await ctx.replyWithNewsletterAdminProfile({
  channelId: 'channel_public', channelName: 'RKA Dev News',
  adminDisplayName: 'RKA Team', about: 'Informasi rilis publik.',
  avatarMediaId
});

await ctx.replyWithNewsletterAdminInvite({
  channelId: 'channel_public', channelName: 'RKA Dev News',
  inviterName: 'Channel Owner', expiresAt: '2027-01-15T12:00:00.000Z'
});

await ctx.replyWithScheduledCallUpdate({
  scheduledCallMessageId: 'call_123', updateType: 'reschedule',
  scheduledAt: '2027-01-15T12:00:00.000Z', note: 'Jadwal diperbarui.'
});

await ctx.replyWithEventCover({
  eventMessageId: 'event_123', coverMediaId, title: 'RKA Community Meetup',
  caption: 'Sampai bertemu di acara.'
});
```

Poll options can also include `{ text, mediaId, altText }` to show thumbnails. These are RKA-specific message contracts inspired by public WAProto field names; they do not send WhatsApp wire-protocol frames or grant channel/group administration rights. `group_mention_card` is visual only, the newsletter invitation is informational, and scheduled-call updates do not perform call signaling.


### Domain action boundary (3.9.5)

`reaction` and `poll_update` are the two Bot API actions. They target an existing message and are not new bubbles. Story likes are account actions available only through the authenticated user session (`POST /api/statuses/:id/like`); do not expose them through a shared bot token. Ephemeral timers and group descriptions are also user-session operations through `PATCH /api/conversations/:id/settings` and `PATCH /api/conversations/:id/group`.

Pinning is a user-session operation (`POST`/`DELETE /api/messages/:id/pin`; `GET /api/conversations/:id/pins`). Group pins require owner/admin permission, only three messages can be pinned, and deleted, view-once, view-once-text, or encrypted messages are not pinnable. System records such as `pin_event`, `star_event`, and `story_view` are generated by the server and must never be sent as bot-authored messages.

`membership_request` is a user-session workspace workflow (`POST /api/workspaces/:workspaceId/join`), not a bot-sent message. The workspace policy decides whether joining is immediate or creates a pending request; an authorized workspace manager makes the approval/rejection decision.
