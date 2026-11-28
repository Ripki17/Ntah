# Update Report — R,K,A CHAT v3.8.0

## Ringkasan

Rilis ini menambahkan delapan AI Rich Blocks end-to-end, memperkuat SDK developer bot, dan menyelaraskan schema dengan transport HAWIYA.

## Message types

- 137 tipe publik siap dikirim.
- 36 schema-only.
- 17 internal/control-plane.
- 1 server-only.
- 191 definisi schema keseluruhan.

Tipe baru: `ai_rich_map`, `ai_rich_table`, `ai_rich_code`, `ai_rich_latex`, `ai_image_grid`, `ai_inline_image`, `ai_dynamic_chart`, dan `study_quiz`.

## Fitur developer

- Middleware berantai `bot.use()`.
- Handler berdasarkan tipe `bot.onMessageType()`.
- Router perintah `bot.onCommand()`.
- Error handler `bot.onError()`.
- Delapan helper untuk mengirim AI Rich Blocks.
- Halaman dokumentasi khusus AI Rich Blocks, schema JSON, dan RKA protobuf.

## Hasil validasi

- Backend: 169/169 unit tests lulus.
- HAWIYA: 23/23 unit tests lulus.
- Android XML: 161/161 valid.
- Backend dan HAWIYA: 137/137 message type cocok persis.
- Dokumentasi HTML: 22 halaman top-level docs, tidak ada tautan `.md` yang tersisa pada halaman tersebut.
- Seluruh ZIP lulus `unzip -t` dan pemeriksaan SHA-256.

## Batasan

APK tidak berhasil dibangun karena distribusi Gradle 8.13 tidak dapat diunduh akibat DNS `services.gradle.org` tidak tersedia. `protoc` tidak terpasang, sehingga file `.proto` sudah diperiksa dan disamakan tetapi belum dikompilasi. Tes end-to-end memerlukan server staging terpisah; deploy produksi tidak dilakukan.

## Keamanan paket

`.env` aktif, token vault aktif, dan signing key dikecualikan. Paket Full dan Backend menyertakan database serta file media backup; arsip ini harus disimpan privat.
