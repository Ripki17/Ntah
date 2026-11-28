# R,K,A CHAT v3.9.5 — Schema Actions & Compatibility Expansion

Source terintegrasi R,K,A CHAT v3.9.5, Android Client build 395, Admin Android 2.6.5, HAWIYA Native Bot 1.12.0, dan Node.js Bot SDK 1.7.0. Rilis ini menambahkan delapan tipe pesan publik yang diadaptasi dari konsep field WAProto, memperluas opsi polling dengan thumbnail media, serta menyinkronkan transport REST/WebSocket, renderer Android/Web, SDK bot, dan registry HAWIYA.

## Versi komponen

- Backend: `3.9.5`
- Android Client source: `versionCode 395` / `versionName 3.9.5`
- Admin Android: `2.6.5` (tidak berubah)
- HAWIYA Native Bot: `1.12.0`
- Node.js Bot SDK: `1.7.0`

## Delapan tipe pesan tambahan

| Tipe RKA | Padanan field WAProto | Implementasi |
|---|---|---|
| `instant_image_message` | `instantImageMessage` (135) | Foto instan melalui media pipeline gambar umum |
| `instant_video_message` | `instantVideoMessage` (140) | Video instan melalui media pipeline video umum |
| `group_mention_card` | `groupMentionedMessage` (62) | Kartu mention visual; tidak mengirim push mention atau mengubah anggota grup |
| `bot_forwarded_card` | `botForwardedMessage` (104) | Kartu atribusi/ringkasan bot; tidak mengeksekusi konten yang diteruskan |
| `newsletter_admin_profile_card` | `newsletterAdminProfileMessage` (116) | Profil publik admin channel/newsletter |
| `newsletter_admin_invite_card` | `newsletterAdminInviteMessage` (78) | Kartu undangan informatif; tidak memberikan role otomatis |
| `scheduled_call_update_card` | `scheduledCallEditMessage` (65) | Pemberitahuan pembatalan/perubahan jadwal; bukan call signaling |
| `event_cover_card` | `eventCoverImage` (85) | Cover acara dengan media yang terdaftar |

Poll option sekarang dapat membawa thumbnail media (`mediaId` dan `altText`). Backend REST dan Bot API memeriksa bahwa cover acara, avatar admin, dan thumbnail polling dimiliki pengirim. Tipe instan menggunakan jalur media biasa.

## Registry dan kompatibilitas

- `168` tipe pesan bubble yang dapat dikirim, ditambah 3 action-sendable dan 5 specialized-sendable types.
- `220` definisi schema keseluruhan: 168 sendable, 3 action-sendable, 5 specialized-sendable, 19 schema-only, 17 internal, dan 8 server-only.
- Backend ↔ HAWIYA registry parity: `168/168` cocok persis.
- Client 3.9.5 mengiklankan version code `395`. Alias undangan admin baru memerlukan code 395; client lama menerima fallback teks per penerima, sedangkan payload asli tetap disimpan untuk dirender setelah aplikasi diperbarui.
- Schema-only, server-only, dan internal control-plane types tetap ditolak pada jalur Bot API publik. Reaction/poll actions hanya tersedia lewat action endpoints terpisah; live location, story, pengaturan ephemeral, dan perubahan deskripsi grup memakai endpoint user-scoped.

## Aktivasi schema dan domain actions 3.9.5

Rilis ini mengubah sebagian deklarasi schema menjadi operasi dengan jalur yang jelas, tanpa memaksa control-plane menjadi bubble pesan:

- `newsletter_admin_invite` kini menjadi alias bubble `sendable` dengan payload dan renderer yang sama seperti `newsletter_admin_invite_card`.
- `story_reaction` adalah action user-session melalui `POST /api/statuses/:id/like`; bukan Bot API action.
- `ephemeral_setting` memakai `PATCH /api/conversations/:id/settings` dan `group_description` memakai `PATCH /api/conversations/:id/group`.
- `membership_request` memakai `POST /api/workspaces/:workspaceId/join`; server menerapkan kebijakan instant/approval dan keputusan admin terpisah.
- Pin pesan memakai endpoint domain `/api/messages/:id/pin` dan `/api/conversations/:id/pins`. Pin grup hanya admin/pemilik; maksimal tiga pesan; pesan view-once, terenkripsi, atau terhapus ditolak.
- `pin_event`, `star_event`, `story_view`, `channel_admin_event`, `group_event`, dan `membership_decision` adalah record yang dibuat server, bukan payload yang boleh dipalsukan client/bot.
- Bot API hanya menerima dua action bot (`reaction` dan `poll_update`); action story memerlukan sesi pengguna.

Status registry saat ini: 168 bubble-sendable, 3 action-sendable, 5 specialized-sendable, 19 schema-only, 17 internal, dan 8 server-only.

## Developer platform

- Node.js Bot SDK dan HAWIYA menyediakan helper: `replyWithInstantImage`, `replyWithInstantVideo`, `replyWithGroupMentionCard`, `replyWithBotForwardedCard`, `replyWithNewsletterAdminProfile`, `replyWithNewsletterAdminInvite`, `replyWithScheduledCallUpdate`, dan `replyWithEventCover`.
- Poll options mendukung thumbnail terdaftar menggunakan `mediaId` dan `altText`.
- `generic_extension` tetap menyediakan kartu deklaratif lintas Android/Web dengan komponen `heading`, `text`, `badge`, `key_value`, `list`, `code`, `quote`, dan `divider`.
- Extension dibatasi namespace, ukuran payload, serta daftar komponen. Tidak menjalankan HTML/JavaScript arbitrer, iframe, remote code, shell, atau native bridge.
- Dokumentasi developer: `/developers/`, `/developers/extensions.html`, `/developers/message-schema.json`, dan `/docs/WA-PROTO-COVERAGE.html`.
- RKA protobuf: `/protocol/rka-message.proto`.

## Validasi

- Backend `npm run check`: lulus.
- Backend `npm run test:unit`: `195/195` lulus.
- HAWIYA `npm run check`: lulus.
- HAWIYA `npm test`: `26/26` lulus.
- Backend ↔ HAWIYA registry parity: `168/168` cocok persis.
- Machine-readable schema: `220` definisi.
- Seluruh `163` file XML Android/Admin lolos parsing XML.
- APK belum dibangun: Gradle 8.13 tidak dapat diunduh karena DNS `services.gradle.org` gagal pada lingkungan build.
- `protoc` tidak tersedia; `.proto` diperbarui dan salinan public disamakan, tetapi belum dikompilasi menggunakan compiler protobuf.
- Tidak ada pengujian integrasi staging dua akun atau deployment live pada rilis ini.

## Referensi protokol

WAProto dari `wppconnect-team/wa-proto` digunakan sebagai referensi struktur protobuf komunitas hasil ekstraksi. RKA mendefinisikan kontrak JSON dan protobuf miliknya sendiri. Rilis ini bukan WhatsApp API resmi, tidak kompatibel secara wire format, dan tidak menyalin autentikasi, kriptografi, JID, atau call signaling WhatsApp.

## Keamanan distribusi

Paket tidak menyertakan `.env` aktif, Android signing key, atau token vault. Folder data/media proyek yang ada pada source dasar dipertahankan kecuali materi rahasia yang secara eksplisit dikecualikan saat packaging. Simpan ZIP sebagai arsip privat; sebelum deployment, backup konfigurasi, database, media, key, dan vault produksi secara terpisah. Deployment live tidak dilakukan oleh proses packaging ini.
