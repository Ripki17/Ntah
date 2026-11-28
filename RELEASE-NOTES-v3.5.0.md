# Release Notes — R,K,A CHAT v3.5.0

## Ringkasan

R,K,A CHAT menambahkan 12 keluarga pesan publik yang terinspirasi struktur WAProto dan memperluas renderer Android/Web, validator backend, RKA protobuf, SDK Node.js, transport HAWIYA, dan dokumentasi developer.

## 12 tipe publik baru

| Tipe | Fungsi |
|---|---|
| `music_message` | Kartu musik dengan track, artis, artwork, audio, dan lirik bertanda waktu |
| `audio_sticker_message` | Stiker visual yang dipasangkan dengan audio pendek |
| `conditional_reveal_message` | Pesan spoiler yang dibuka manual; ini efek presentasi, bukan enkripsi |
| `question_message` | Pertanyaan dengan pilihan respons cepat |
| `comment_message` | Komentar yang tertaut ke pesan target dalam percakapan yang sama |
| `status_prompt_message` | Prompt kontribusi status/Add Yours |
| `motion_photo` | Foto diam dan klip gerak sebagai satu kartu |
| `sticker_annotation` | Layer teks, emoji, dan stiker pada media |
| `question_response_message` | Respons yang menaut ke pertanyaan asal |
| `status_question_answer_message` | Jawaban ke pertanyaan status |
| `status_quoted_message` | Kutipan/reshare status dengan teks dan thumbnail opsional |
| `poll_add_option_message` | Usulan opsi polling; tidak mengubah poll secara otomatis |

## Registry

- Sebelum rilis: 109 sendable / 163 schema definitions.
- Setelah rilis: 121 sendable / 175 schema definitions.
- HAWIYA registry tersinkron persis dengan backend (121/121).
- 36 schema-only, 17 internal, 1 server-only tetap ditandai terpisah.

## Implementasi

- Backend envelope validation dan structured-message transport.
- Pemeriksaan kepemilikan media tambahan untuk motion photo, sticker annotation, artwork/audio, dan thumbnail.
- Pemeriksaan tautan target untuk komentar, jawaban pertanyaan, jawaban status, dan usulan opsi polling.
- Renderer Web dan Android untuk tipe baru.
- Node.js Bot SDK dan HAWIYA helper functions.
- `rka-message.proto` enum, payload messages, dan `Message.oneof` fields 193–204.
- Developer portal dan machine-readable `message-schema.json` diperbarui.

## SDK helper

```js
ctx.replyWithMusic({ title: 'Track', artist: 'Artist', audioMediaId: 'media_audio' });
ctx.replyWithReveal({ title: 'Spoiler', preview: 'Ada kejutan', revealText: 'Isi tersembunyi' });
ctx.replyWithQuestion({ question: 'Pilih?', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] });
ctx.replyWithMotionPhoto({ stillMediaId: 'media_still', motionMediaId: 'media_clip', durationSeconds: 3 });
```

Untuk audio sticker, helper memakai signature `ctx.replyWithAudioSticker(stickerMediaId, payload)`. Semua file media harus diunggah terlebih dahulu dan merupakan milik akun/pengirim.

## Catatan perilaku

- `conditional_reveal_message` menyembunyikan konten di tampilan sampai pengguna membuka kartu; jangan gunakan untuk menyimpan rahasia.
- `poll_add_option_message` hanya mengirim proposal; pengelola polling masih perlu meninjau dan menambah opsi lewat alur polling.
- `status_question_answer_message` dan `status_quoted_message` mempertahankan referensi ke status asal.
- Internal E2EE, receipts, sinkronisasi perangkat, dan sinyal panggilan tidak dibuka sebagai payload publik.

## Versi

- Backend 3.5.0
- Android Client source 3.5.0 (versionCode 350)
- HAWIYA Native 1.5.0
- Bot SDK 1.1.0

## Batas validasi

Backend 162/162 unit tests lulus; HAWIYA 23/23 tests lulus; syntax checks lulus. APK Android belum diklaim selesai dibangun karena toolchain Gradle/Android SDK di lingkungan build tidak dapat dipastikan tersedia. `protoc` tidak tersedia, sehingga kompilasi protobuf belum dilakukan.
