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
