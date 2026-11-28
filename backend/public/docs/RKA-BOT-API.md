# R,K,A CHAT Bot API v1

Dokumentasi ini merujuk pada implementasi backend yang disertakan dalam project.

## Base URL

`https://rkachat.rkadesignpanel.my.id`

## Authorization

Semua request Bot API membutuhkan `Authorization: Bearer BOT_TOKEN`, kecuali endpoint pairing. Token dibuat melalui pairing resmi. Jangan gunakan JWT akun pengguna.

## Pairing

`POST /api/bot/v1/pair` menerima `{"code":"10_HEX_CHARACTERS"}`. Kode berlaku sepuluh menit dan hanya bisa dipakai satu kali. Response berisi bot `id`, `ownerId`, dan token. Simpan token ke secret manager.

## Receive updates

`GET /api/bot/v1/updates?offset=0&limit=50` menerima update privat. `limit` dibatasi 1–100. Setelah update diproses, simpan `update_id` dan gunakan sebagai offset berikutnya. Update berisi `message_id`, `from`, `chat`, `date`, `text`, `message_type`, `payload`, `media_id`, dan data quote bila tersedia.

## Send text

`POST /api/bot/v1/sendMessage` body: `{"chat_id":"USER_ID","text":"Halo"}`. Bot hanya dapat membalas pengguna yang sudah memulai percakapan.

## Upload media

`POST /api/bot/v1/media` menerima raw bytes dengan `Content-Type: application/octet-stream`, `X-Content-Type`, dan `X-File-Name`. Server mengembalikan `media_id`. Hanya MIME allowlist yang diterima.

## Send structured message

`POST /api/bot/v1/sendStructuredMessage` body memuat `chat_id`, `type`, dan `payload` object untuk tipe terstruktur. Payload dibatasi 64 KB; jumlah item dan field divalidasi berdasarkan type. Media harus merujuk `media_id` milik bot.

## Webhook

`POST /api/bot/v1/setWebhook` body `{"url":"https://bot.example/webhook"}` untuk aktifkan atau `{"url":""}` untuk matikan. Secret hanya ditampilkan ketika dibuat/dirotasi. Verifikasi timestamp dan HMAC SHA-256 sesuai `BOT-WEBHOOKS.html`.

## Message type status

Gunakan `/api/bot/v1/schema` dan `developers/message-types.html`. Status `sendable` dapat dikirim ke API publik. `schema_only` tidak dapat dikirim. `internal` adalah bagian internal protokol. `form_response` server-generated.

## Privacy boundary

Bot API versi ini memproses pesan DM. Jangan mengasumsikan bot dapat membaca grup, riwayat penuh, atau data perangkat. Media dan pesan hanya tersedia sesuai otorisasi.
