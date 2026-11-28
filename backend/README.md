# R,K,A CHAT — backend mandiri v3.9.5

Backend Node.js untuk Android Client, browser Web Client, admin tools, Node.js Bot SDK, dan HAWIYA. Service menggunakan REST API, Socket.IO, dan JSON WebSocket `/native`. Source ini belum merupakan bukti deployment produksi atau pengujian perangkat nyata.

## Release 3.9.5

Registry backend berisi **168 tipe bubble sendable dari 220 definisi schema**, ditambah 3 action-sendable dan 5 specialized-sendable. `newsletter_admin_invite` menjadi alias terjaga untuk kartu undangan admin. `reaction`/`poll_update` tetap aksi, bukan bubble; story reaction, pengaturan ephemeral, live location, story publication, group description, dan membership request memakai endpoint domain yang berotorisasi. Event pin/star/story-view/group/channel dibuat server dan tidak dapat dipalsukan melalui Bot API.

Client 3.9.5 mengirim version code `395`. Alias pesan baru mendapat fallback teks pada client lama; payload asli tetap disimpan. HAWIYA dan backend memiliki parity 168/168. Registry keseluruhan: 220 definisi (168 bubble-sendable, 3 action-sendable, 5 specialized-sendable, 19 schema-only, 17 internal, 8 server-only).

Rujukan perubahan: `../RELEASE-NOTES-v3.9.5-ID.md`, `../MIGRATION-v3.9.5-ID.md`, `docs/DEVELOPER-EXTENSIONS-v1.md`, dan `docs/WA-PROTO-COVERAGE.md`.

## Endpoint dan halaman

- `/` — landing page publik
- `/web/` — browser chat client
- `/admin` — panel admin web
- `/api/*` — REST API aplikasi/admin
- `/native` — JSON WebSocket Android
- `/media/:id` — media native Android dengan autentikasi token/perangkat
- `/developers/` — dokumentasi Bot API, registry, dan developer extensions
- `/developers/message-schema.json` — schema machine-readable
- `/developers/extensions.html` — panduan custom declarative extension

## Setup

Gunakan Node.js 20+. Pertahankan `.env`, `DATA_DIR`, media, database, dan secret yang sedang aktif. Backup sebelum mengubah source. Install dependency di folder backend (`npm install`), lalu jalankan `npm run check`, `npm run test:unit`, dan `npm start`. Untuk deployment gunakan staging terlebih dahulu; jangan menjalankan dua instance single-writer pada database JSON yang sama.

Konfigurasi deployment, SMTP/OTP, PostgreSQL, LiveKit, upload, dan sesi tetap mengikuti `.env.example` serta panduan deployment proyek. Jangan menimpa `.env` produksi dengan template.

## Developer Extension

Bot dapat mengirim `generic_extension` melalui `ctx.replyWithExtension(payload)`. Komponen yang diterima adalah `heading`, `text`, `badge`, `key_value`, `list`, `code`, `quote`, dan `divider`. Namespace harus menggunakan gaya reverse-DNS dan payload dibatasi validator backend. HTML, JavaScript, iframe, shell, remote module, dan native bridge tidak dijalankan dari pesan.

Lihat `sdk/rka-chat-bot/README.md` dan `docs/DEVELOPER-EXTENSIONS-v1.md` untuk contoh lengkap.
