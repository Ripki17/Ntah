# HAWIYA — Native R,K,A CHAT Bot

HAWIYA runs as a native R,K,A CHAT bot process on Pterodactyl. It pairs with a separate `*_bot` identity created by the owner's normal RKA account in **Bot Saya**. The owner's personal account remains a normal account.

This package uses the native R,K,A CHAT Bot API. It does not use WhatsApp/Baileys, phone-number pairing, or WhatsApp linked-device sessions.

## Pairing langsung dari console

1. Set `RKA_CHAT_API=https://rkachat.rkadesignpanel.my.id` di Startup Variables Pterodactyl.
2. Set `RKA_TOKEN_VAULT_SECRET` ke secret acak minimal 32 karakter. Buat dengan `openssl rand -hex 32`; simpan sebagai variable private.
3. Pastikan folder `data/` persisten, lalu jalankan `npm install --omit=dev` dan `npm start`.
4. Saat token belum tersimpan, bot memeriksa `GET /api/health`, kemudian menampilkan petunjuk dan prompt kode di console.
5. Di aplikasi R,K,A CHAT, buka **Bot Saya** → pilih bot → **Pair ke Pterodactyl**. Salin kode 10 karakter yang muncul.
6. Tempel kode itu langsung ke console Pterodactyl lalu tekan Enter. Tidak perlu mengisi `RKA_PAIRING_CODE`.
7. Jika sukses, token disimpan terenkripsi ke `data/rka-bot-token.enc`. Pada restart berikutnya, bot menggunakan token tersimpan tanpa meminta kode lagi.
8. Buka profil bot di R,K,A CHAT, kirim `/start` atau `.menu`.

Kode pairing berlaku 10 menit dan hanya bisa digunakan sekali. Jangan bagikan kode pairing, token, secret vault, `.env`, atau file `data/rka-bot-token.enc`. Jika kode salah/kedaluwarsa, buat kode baru dari Bot Saya dan ulangi proses.

## Konfigurasi penting

```env
NODE_ENV=production
RKA_CHAT_API=https://rkachat.rkadesignpanel.my.id
RKA_TOKEN_VAULT_SECRET=ISI_SECRET_RANDOM_MINIMAL_32_KARAKTER
RKA_TOKEN_FILE=./data/rka-bot-token.enc
RKA_POLL_INTERVAL_MS=1000
BOT_NAME=HAWIYA RKA
```

Full instructions: [PTERODACTYL-RKA-SETUP.md](./PTERODACTYL-RKA-SETUP.md).

## API diagnostics

Jalankan `npm run check:api` dari console Pterodactyl. Respons harus HTTP 200 dengan JSON `ok: true` dan `brand: \"R,K,A CHAT\"`.

## Support boundary

Bot API saat ini mendukung update private DM, text, media, quote metadata, Rich Message/Rich Card, dan carousel. Group/community bots, channel administration, bot presence/typing/reactions, Stories, dan E2EE message delivery belum tersedia melalui Bot API. Plugin tertentu membutuhkan provider key tambahan.

## Native message types and command menu

HAWIYA v1.12.0 loads the exact 168-message-type public registry from `lib/rka-message-types.json` and checks parity against the backend in the full-source test suite and preserves the original `message_type`, `payload`, media ID, and quote context on incoming updates. `.menu` sends an illustrated JPEG banner and lists only 18 commands deliberately mapped to this native runtime. Schema-only and internal protocol types are documented but are not public bot send targets. The Bot API currently handles private DM; do not assume group/community or channel bot support.

Commands: `.menu`, `.help`, `.start`, `.ping`, `.aihelp`, `.ai`, `.gemini`, `.geminiai`, `.unliai`, `.unlimitedai`, `.claude`, `.claudeai`, `.publicai`, `.flux`, `.fluxai`, `.ytplayv4`, `.ytmusic`, `.ocr`.

- `.ytplayv4` / `.ytmusic` show search metadata and official links only; they do not download audio files.
- `.ocr <url>` accepts only a caller-supplied public HTTPS image URL. Private chat attachments are not sent to the OCR provider.
- AI provider inputs are bounded and receive English/Indonesian safety checks.

## Local validation

Jalankan `npm run check` dan `npm test`. Tes lokal menggunakan API mock; tes tersebut tidak membuktikan deployment Pterodactyl live. Current source result: 26/26 HAWIYA tests pass.


### Public message registry (current: R,K,A CHAT 3.9.5)

Standalone transport v1.12.0 loads the exact public list from `lib/rka-message-types.json` (168 sendable message types). The full repository test asserts exact parity with `backend/lib/message-types.js`. Call `await ctx.replyWithStructuredMessage(type, payload)` or use the dedicated helper methods in the official SDK. Schema-only and internal protocol types are intentionally rejected by public Bot API.


## Message type compatibility (HAWIYA 1.12.0)

HAWIYA memuat registry yang dihasilkan dari backend R,K,A CHAT dan diuji agar 168 tipe publik sama persis dengan Bot API. Handler event tetap menerima tipe pesan semantik; helper `replyWithAiMap`, `replyWithAiTable`, `replyWithAiCode`, `replyWithAiLatex`, `replyWithAiImageGrid`, `replyWithAiInlineImage`, `replyWithAiChart`, dan `replyWithStudyQuiz` tersedia pada context. Payload divalidasi backend.


### 3.9.5 message helpers

Context handler HAWIYA juga menyediakan `replyWithInstantImage`, `replyWithInstantVideo`, `replyWithGroupMentionCard`, `replyWithBotForwardedCard`, `replyWithNewsletterAdminProfile`, `replyWithNewsletterAdminInvite`, `replyWithScheduledCallUpdate`, dan `replyWithEventCover`. Upload media dahulu dan gunakan `media_id` hasil upload untuk foto/video instan atau `coverMediaId`/`avatarMediaId` pada kartu. Poll option thumbnails menggunakan `mediaId` plus `altText`. Server memverifikasi bahwa setiap media memang dimiliki bot.

Kartu mention grup bersifat visual (tanpa push mention); undangan admin tidak memberi role otomatis; pembaruan panggilan tidak melakukan call signaling. Client build `395` mendukung renderer ini dan client lama menerima fallback teks.


### Domain action boundary (3.9.5)

HAWIYA may send the 168 public bubble types and call the two supported bot action endpoints (message reaction and poll vote) where the user has started the private bot chat. `story_reaction`, ephemeral settings, group-description changes, and pin management remain authenticated user-session operations, not HAWIYA token actions. Server-generated pin/star/story-view events are never bot-sendable.

HAWIYA does not submit `membership_request`: workspace joins require the user's authenticated session at `POST /api/workspaces/:workspaceId/join`. Bot tokens cannot join a workspace on behalf of a user or decide pending requests.
