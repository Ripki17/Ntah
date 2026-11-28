# R,K,A CHAT 3.9.5 — Schema Actions & Compatibility Expansion

## Ringkasan

Rilis ini membedakan pesan bubble yang benar-benar dapat dikirim dari action domain, operasi khusus yang memerlukan sesi pengguna, record yang hanya boleh dibuat server, dan deklarasi schema yang belum diaktifkan.

## Status registry

- 168 bubble-sendable types.
- 3 action-sendable types: `reaction`, `poll_update`, dan `story_reaction`.
  - Hanya `reaction` dan `poll_update` yang tersedia lewat Bot API.
  - `story_reaction` menggunakan sesi pengguna yang terautentikasi melalui `POST /api/statuses/:id/like` dan melakukan like/unlike.
- 5 specialized-sendable operations: `live_location`, `story`, `ephemeral_setting`, `group_description`, dan `membership_request`.
- 19 `schema_only`, 17 `internal`, dan 8 `server_only` dari 220 definisi schema.

## Perubahan 3.9.5

- `newsletter_admin_invite` menjadi alias `sendable` bagi payload dan renderer `newsletter_admin_invite_card`.
- `ephemeral_setting` menggunakan `PATCH /api/conversations/:id/settings`.
- `group_description` menggunakan `PATCH /api/conversations/:id/group` dan pemeriksaan admin grup.
- Pin pesan mempunyai endpoint pin/unpin dan daftar pin yang terdaftar di jalur route efektif `lib/parity-routes.js`.
- Pin grup dibatasi untuk pemilik/admin; direct conversation hanya untuk anggotanya; maksimal tiga pin per percakapan.
- Pesan terhapus, view-once, view-once text, atau terenkripsi tidak bisa disematkan.
- `pin_event`, `star_event`, `story_view`, `channel_admin_event`, `group_event`, dan `membership_decision` ditetapkan sebagai `server_only` agar tidak dapat dipalsukan client atau bot.
- Web, Android, schema JSON, protobuf RKA, Bot SDK, dan registry HAWIYA diselaraskan ke client build `395`.
- Perbaikan jalur fallback lintas versi mempertahankan pesan asli dan menurunkan representasi hanya saat dikirim ke client lawas.

## Batasan

Rilis ini tidak menjadikan signaling WebRTC, receipt, sinkronisasi perangkat, key distribution, atau kontrol E2EE menjadi pesan publik. View-once belum dipromosikan ke generic send karena membutuhkan lifecycle privasi dan pengujian tersendiri. Story like dan pengaturan grup bukan operasi Bot API.
