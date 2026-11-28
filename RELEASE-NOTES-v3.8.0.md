# R,K,A CHAT v3.8.0 — AI Rich Blocks & Bot Developer SDK

## Ringkasan

Rilis ini menyelesaikan implementasi 8 tipe AI rich message di backend, Web, Android, Node.js Bot SDK, HAWIYA Native, schema JSON, dan schema protobuf milik RKA.

- Backend: `3.8.0`
- Android Client: `3.8.0` (`versionCode 380`)
- HAWIYA Native: `1.8.0`
- Node.js Bot SDK: `1.4.0`
- Public sendable message types: `137`
- Total schema definitions: `191`

## 8 tipe AI Rich Blocks

1. `ai_rich_map` — peta dengan pusat koordinat dan anotasi.
2. `ai_rich_table` — tabel terstruktur hingga 31 baris dan 12 sel per baris.
3. `ai_rich_code` — beberapa blok kode dengan bahasa dan metadata highlight.
4. `ai_rich_latex` — ekspresi matematika dengan fallback teks yang aman.
5. `ai_image_grid` — 1–16 gambar dari media ID yang dimiliki pengirim.
6. `ai_inline_image` — gambar inline dengan alignment, alt, caption, dan tautan HTTPS opsional.
7. `ai_dynamic_chart` — grafik bar, line, atau pie dari data numerik tervalidasi.
8. `study_quiz` — kuis belajar dengan 2–8 opsi dan jawaban privat per peserta.

Setiap tipe masuk ke registry API, validator, Rich presentation, Web renderer, Android renderer, SDK, HAWIYA, dokumentasi, dan RKA protobuf schema.

## Fitur baru untuk developer bot

- SDK middleware berurutan melalui `bot.use(async (ctx, next) => ...)`.
- Handler khusus melalui `bot.onMessageType(type, handler)`.
- Router command melalui `bot.onCommand(name, handler)`.
- Error callback melalui `bot.onError((error, ctx) => ...)`.
- Delapan helper khusus AI Rich Blocks pada context.
- Portal dokumentasi baru `/developers/ai-rich-blocks.html` dengan contoh payload JSON dan Node.js.
- Schema machine-readable di `/developers/message-schema.json` diperbarui menjadi 191 definisi.

## Validasi keamanan

- Koordinat peta dibatasi ke rentang latitude/longitude yang sah.
- Tabel, code, dan chart memiliki batas jumlah serta ukuran.
- Perintah LaTeX yang dapat memuat file, HTML, atau resource eksternal ditolak.
- Media grid/inline wajib merujuk media ID milik pengirim.
- Link tap gambar inline harus HTTPS tanpa user/password.
- Jawaban kuis disimpan privat per anggota. API tidak membagikan jawaban anggota lain.
- Tipe kontrol internal E2EE, receipt, device sync, dan call signaling tetap bukan tipe publik.

## Hubungan dengan WAProto

Keluarga AI rich response mengacu secara konseptual pada field WAProto seperti rich map, table, code, image grid, inline image, LaTeX, dynamic content, dan study quiz capability. Schema JSON dan protobuf RKA tetap merupakan kontrak yang dirancang sendiri; payload RKA tidak wire-compatible dengan byte protobuf WhatsApp.

## Catatan build

Build APK penuh bergantung pada Gradle 8.13 dan Android SDK. Jika lingkungan build tidak dapat mengunduh `services.gradle.org`, jalankan build lewat CI Android yang memiliki akses jaringan/cache Gradle. Kompilasi `.proto` harus diverifikasi menggunakan `protoc` di lingkungan yang menyediakannya.
