# Laporan Update — R,K,A CHAT 3.9.2

## Ringkasan

Source 3.9.1 diperbarui menjadi 3.9.2 dengan tujuh tipe pesan publik baru, kartu ekstensi deklaratif, renderer Android/Web, helper Node.js Bot SDK dan HAWIYA, sinkronisasi registry, dokumentasi developer, serta fallback kompatibilitas versi.

## Fitur baru

1. `call_log_message` — kartu informasi riwayat panggilan, tanpa call signaling.
2. `status_add_yours_message` — prompt kontribusi status.
3. `status_notification_message` — aktivitas/notifikasi status.
4. `status_sticker_interaction_message` — interaksi sticker status.
5. `request_location_update_message` — status pembaruan/batal permintaan lokasi; implementasi hanya mendukung pembatalan, tidak mengirim koordinat atau melacak lokasi.
6. `media_annotation_card` — overlay teks/emoji/sticker pada media.
7. `video_end_card` — kartu kreator/caption pada akhir video.
8. `generic_extension` — kartu custom deklaratif lintas platform dengan komponen `heading`, `text`, `badge`, `key_value`, `list`, `code`, `quote`, dan `divider`.

## Developer experience

- Bot SDK helper baru untuk tujuh tipe pesan dan `replyWithExtension`.
- HAWIYA allowlist menyamai backend pada 158 tipe; helper baru dan `Extension` builder tersedia.
- Schema JSON machine-readable berisi 212 definisi.
- Portal `/developers/extensions.html` memberi contoh Node SDK dan HAWIYA.
- Extension tidak menjalankan arbitrary HTML/JavaScript, iframe, remote code, shell command, atau native bridge.

## Kompatibilitas

- Android/Web client build `392`, version name `3.9.2`.
- Tujuh tipe baru dan `generic_extension` yang diperluas membutuhkan build 392.
- Client lebih lama mendapat fallback teks pada delivery/rendering; pesan asli tetap tersimpan dan tidak diganti.
- Tipe 3.9.1 tetap mendukung client build 391 sesuai registry compatibility.

## Validasi dan batasan

Backend 185/185 unit tests dan HAWIYA 25/25 tests lulus. Kedua syntax checks lulus, registry parity 158/158, 163 XML valid, schema count 212, dan public proto mirror identik.

APK tidak dibangun karena Gradle 8.13 tidak tersedia dan host distribusinya gagal di-resolve. `protoc` tidak tersedia. Pengujian live dua akun dan deployment belum dilakukan. Lihat `BUILD-VALIDATION-v3.9.2.md`.

## Paket dan keamanan

Full source dikemas sebagai `RKA-CHAT-FULL-v3.9.2-WAPROTO-DEV-EXPANSION.zip`. File `.env` aktif, signing key, dan token vault tidak disertakan. Folder data/media project yang ada pada source dasar dipertahankan; perlakukan arsip ini sebagai privat. Sebelum deployment, backup database, media, `.env`, signing key, dan vault dari server aktif, lalu uji di staging.
