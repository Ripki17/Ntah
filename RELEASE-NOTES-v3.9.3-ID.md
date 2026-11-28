# R,K,A CHAT 3.9.3 — WAProto Sendable Expansion

## Ringkasan

Rilis ini menambah delapan tipe pesan publik yang dapat dikirim melalui RKA REST/Bot API, menambahkan thumbnail media pada opsi polling, memperluas renderer Android dan Web, dan menyamakan registry SDK serta HAWIYA.

## Delapan tipe baru

| RKA type | Konsep field WAProto | Perilaku RKA |
|---|---|---|
| `instant_image_message` | `instantImageMessage` (135) | Foto instan melalui media pipeline umum |
| `instant_video_message` | `instantVideoMessage` (140) | Video instan melalui media pipeline umum |
| `group_mention_card` | `groupMentionedMessage` (62) | Daftar mention visual tanpa push mention atau mutasi grup |
| `bot_forwarded_card` | `botForwardedMessage` (104) | Kartu atribusi dan ringkasan bot, bukan eksekusi isi forward |
| `newsletter_admin_profile_card` | `newsletterAdminProfileMessage` (116) | Profil admin channel yang bersifat publik/informatif |
| `newsletter_admin_invite_card` | `newsletterAdminInviteMessage` (78) | Undangan tinjauan admin tanpa grant role otomatis |
| `scheduled_call_update_card` | `scheduledCallEditMessage` (65) | Informasi cancel/reschedule, bukan call signaling |
| `event_cover_card` | `eventCoverImage` (85) | Cover acara memakai media milik pengirim |

Polling: pilihan dapat menyertakan `mediaId` dan `altText` untuk thumbnail.

## Developer

Node.js SDK dan HAWIYA mempunyai helper khusus untuk delapan tipe di atas. Registry backend, SDK dan HAWIYA disamakan pada 166 tipe publik sendable. Schema machine-readable mencatat 220 definisi: 166 sendable, 36 schema-only, 17 internal, dan 1 server-only.

## Kompatibilitas

Android client 3.9.3 menggunakan version code 393. Tipe baru memerlukan kemampuan versi tersebut; penerima lama mendapatkan fallback teks per penerima. Payload pesan asli tetap tersimpan supaya bisa dirender setelah update.

## Keamanan

REST dan Bot API memverifikasi ownership media untuk avatar admin, cover acara, serta thumbnail opsi polling. Referensi media harus diunggah ke akun bot/pengirim yang sama. Extension dan kartu baru tidak menjalankan remote code, shell, atau native bridge.

## Batasan

WAProto adalah referensi schema protobuf komunitas hasil ekstraksi WhatsApp Web, bukan public API pengiriman WhatsApp. RKA menggunakan schema dan transport JSON/protobuf miliknya sendiri dan tidak wire-compatible dengan WhatsApp. Tipe internal, receipt, E2EE, device sync, dan call signaling tidak diekspos sebagai pesan bot publik.
