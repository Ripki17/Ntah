# R,K,A CHAT v3.8.0 — AI Rich Blocks & Bot Developer Platform

Rilis source terintegrasi untuk R,K,A CHAT v3.8.0, HAWIYA Native Bot v1.8.0, dan Node.js Bot SDK v1.4.0. Rilis ini menambahkan delapan keluarga pesan AI-rich yang dapat digunakan melalui Bot API, dirender di Web/Android, dan diakses dari SDK serta HAWIYA.

## Versi komponen

- Backend: `3.8.0`
- Android Client source: `versionCode 380` / `versionName 3.8.0`
- Admin Android: `2.6.5` (tidak berubah dalam rilis ini)
- HAWIYA Native Bot: `1.8.0`
- Node.js Bot SDK: `1.4.0`

## Message schema

- `137` tipe pesan publik yang dapat dikirim melalui Bot API.
- `36` definisi schema-only (tercatat namun belum tersedia untuk pengiriman publik).
- `17` tipe internal/control-plane.
- `1` tipe server-only.
- `191` definisi schema secara keseluruhan.

Delapan tipe AI Rich Blocks baru:

1. `ai_rich_map` — peta dengan pusat koordinat dan anotasi.
2. `ai_rich_table` — tabel terstruktur.
3. `ai_rich_code` — beberapa blok kode dengan bahasa dan metadata highlight.
4. `ai_rich_latex` — ekspresi matematika dengan fallback teks yang aman.
5. `ai_image_grid` — grid 1–16 gambar dari media ID yang dimiliki pengirim.
6. `ai_inline_image` — gambar inline dengan alignment, alt text, caption, dan tautan HTTPS opsional.
7. `ai_dynamic_chart` — grafik bar, line, atau pie dari data numerik tervalidasi.
8. `study_quiz` — kuis belajar dengan 2–8 opsi dan jawaban privat per peserta.

## Fitur developer bot

- Node.js SDK middleware melalui `bot.use(async (ctx, next) => ...)`.
- Handler khusus tipe melalui `bot.onMessageType(type, handler)`.
- Router command melalui `bot.onCommand(name, handler)`.
- Error callback melalui `bot.onError((error, ctx) => ...)`.
- Delapan helper khusus AI Rich Blocks pada context SDK dan HAWIYA.
- Portal dokumentasi `/developers/` dengan quick start, REST API, daftar tipe pesan, payload JSON, dan halaman `/developers/ai-rich-blocks.html`.
- Schema machine-readable: `/developers/message-schema.json`.
- RKA protobuf: `/protocol/rka-message.proto`.

## Validasi terakhir

- Backend syntax check: lulus.
- Backend unit tests: `169/169` lulus.
- HAWIYA syntax check dan unit tests: `23/23` lulus.
- Android XML parse: `161/161` file valid.
- Backend ↔ HAWIYA registry parity: `137/137` tipe publik cocok persis.
- ZIP integrity dan SHA-256: divalidasi pada paket rilis.
- APK belum berhasil dibangun: Gradle 8.13 gagal diunduh karena DNS `services.gradle.org` tidak dapat di-resolve dari lingkungan build.
- `protoc` tidak tersedia; `.proto` diperiksa secara tekstual dan disamakan pada salinan publik, tetapi belum dikompilasi dengan compiler protobuf.

## Referensi dan kompatibilitas

`wppconnect-team/wa-proto` menyediakan definisi protobuf hasil ekstraksi komunitas dari WhatsApp Web dan bukan library resmi untuk koneksi/otorisasi WhatsApp. RKA menggunakan struktur tersebut sebagai referensi desain fitur. JSON REST/WebSocket dan `rka-message.proto` adalah kontrak independen milik RKA, bukan byte/wire-compatible dengan WhatsApp.

## Keamanan distribusi

Paket rilis tidak menyertakan `.env` aktif, token vault bot aktif, atau Android signing key. Paket FULL/BACKEND menyertakan database dan media backup proyek; simpan ZIP sebagai arsip privat. Buat backup baru sebelum deployment dan jangan menimpa konfigurasi produksi secara langsung.
