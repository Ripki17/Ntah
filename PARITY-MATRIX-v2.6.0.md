# Parity Matrix — R,K,A CHAT v2.6.0

**Makna status:** “Ada” berarti ada implementasi source/UI untuk alur yang disebut; bukan berarti semua perilaku, skala, UX, atau protokol platform acuan identik. “Parsial” berarti alur terbatas atau masih membutuhkan integrasi/pengujian. “Belum” berarti belum diimplementasikan atau tidak dapat diverifikasi.

## WhatsApp-inspired

| Kapabilitas | Status | Catatan |
|---|---|---|
| Chat pribadi dan grup | Ada | Fondasi chat native/Web dari versi sebelumnya. |
| Reply, edit, delete, forward, reaction | Ada/parsial | Ada di sejumlah permukaan; belum seluruh UX lintas platform identik. |
| Typing dan read receipts | Ada/parsial | Dukungan API/Web; pengaturan dan behavior tidak seluruhnya identik. |
| Foto, file, dokumen, preview | Parsial | Format, ukuran, upload resumable, transcoding, dan CDN belum setara. |
| Status/story teks/foto dan music metadata | Ada/parsial | Lagu menggunakan metadata/link layanan eksternal, bukan streaming katalog berlisensi. |
| Live location | Parsial | Ada alur start/update/stop; lifecycle native/background dan peta perlu uji perangkat. |
| Device linking / Web | Parsial | QR pairing dan Web Client ada; belum semua device/session behavior. |
| Multi-device E2EE | Belum | Envelope scaffold tidak sama dengan protokol E2EE produksi. |
| Voice/video calls | Parsial | Integrasi signaling/SFU ada, real-world interop belum tersertifikasi. |
| Channel/broadcast | Parsial | Fitur channel dan posting tersedia, belum semua broadcast analytics/limits. |

## Telegram-inspired

| Kapabilitas | Status | Catatan |
|---|---|---|
| Public/private channels | Ada/parsial | Implementasi channel dan membership; scale/discovery belum setara. |
| Stories | Ada/parsial | Teks/foto, views/likes dan tautan musik pada versi sebelumnya. |
| Chat folders | Ada | Folder dasar tersedia; smart filters/sync edge cases perlu QA. |
| Bot API dan SDK R,K,A | Parsial | Webhook, long polling, SDK, inline-result catalog tersedia; belum seluruh Bot API Telegram. |
| Inline bot results | Parsial | Listing hasil yang dipublikasikan bot; bukan runtime bot arbitrer di aplikasi. |
| File and media delivery | Parsial | Preview/unduhan dasar; belum CDN/global large-file infrastructure. |
| Secret chats / E2EE | Belum | Tidak ada klaim E2EE produksi. |
| Payments, Mini Apps, translation and full ecosystem | Belum/parsial | Tidak seluruhnya tersedia. |

## Discord-inspired

| Kapabilitas | Status | Catatan |
|---|---|---|
| Servers / workspaces | Ada | Create, join, invites. |
| Roles and hierarchy | Ada | Backend permission checks dan hierarchy. |
| Per-channel permission overrides | Ada | Termasuk stage speak override. |
| Text, announcement, forum channels | Ada/parsial | Thread/poll/message actions tersedia; forum UX masih terbatas. |
| Voice channels | Ada/parsial | LiveKit SFU, perlu deployment dan QA perangkat. |
| Stage channels | Ada/parsial | Listener, speaker request, approval/deny, publish permission. |
| Screen share in group call | Parsial | Web group room only; native Android group share belum ada. |
| Events and RSVP | Ada | Create/update/cancel/RSVP dengan UI Web/Android. |
| Auto moderation | Parsial | Keyword, links, mention spam, caps, repeated messages; bukan classifier AI atau threat intel. |
| Bot ratings / reviews | Ada | Rating/komentar sederhana; bukan store/sandbox developer penuh. |
| Presence, scheduled events automation, integrations and rich stage tools | Belum/parsial | Perlu iterasi lanjut. |

## Platform-level blockers

| Area | Status | Dampak |
|---|---|---|
| Android/ Web UI parity | Parsial | Beberapa fitur baru sudah tersedia pada keduanya; tidak semua layar/aksi sinkron. |
| Admin Android | Terbatas pada administrasi | Bukan client sosial parity. |
| Production E2EE | Belum | Jangan promosikan private chat sebagai E2EE. |
| Normalized PostgreSQL | Belum | Runtime masih snapshot JSONB single-writer. |
| Android build and runtime | Belum diverifikasi | Belum ada APK build/install/cold-start test dalam lingkungan ini. |
| SFU capacity/interop | Belum diverifikasi | Perlu LiveKit/TURN staging, device matrix, dan load test. |

**Kesimpulan:** v2.6.0 memperluas fitur Discord-style komunitas dan stage moderation, tetapi belum 100% parity dengan WhatsApp, Telegram, atau Discord. Platform acuan berubah terus dan memiliki fitur proprietary serta sistem backend berskala besar; parity hanya dapat diklaim terhadap daftar requirement yang terdefinisi dan lulus pengujian satu per satu.
