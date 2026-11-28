# R,K,A CHAT v2.6.0 — Release Notes

## Fokus rilis

Peningkatan fitur komunitas ala Discord yang bekerja pada backend, Web Client, dan Android Client. Admin Android dan seluruh fondasi chat dari versi sebelumnya tetap dibundel.

## Fitur/implementasi baru

1. **Community Events & RSVP**
   - REST endpoints untuk list/create/update/cancel dan RSVP.
   - Validasi rentang waktu, panjang teks, status, serta durasi maksimum tujuh hari.
   - UI Web dan Android untuk daftar, membuat, RSVP, dan membatalkan event.

2. **Stage Channels**
   - Tipe channel `stage` dengan izin `connectVoice`, `speak`, dan `manageStage`.
   - Audience dapat masuk SFU sebagai listener tanpa mikrofon.
   - Speaker meminta bicara; moderator dapat approve/deny.
   - LiveKit token menetapkan `canPublish` dari permission/channel overwrite dan status persetujuan.
   - Bug fix: `speak` tidak lagi dihitung tanpa channel overwrite saat auto-approve; pesan teks ditolak di stage channel.

3. **Community AutoMod**
   - Rule `keyword`, `links`, `mention_spam`, `caps_ratio`, `repeated_message`.
   - Aksi `block` atau `flag`, moderation queue, dismiss/remove, dan audit log.
   - Evaluasi hanya terjadi saat pesan baru dikirim pada workspace channel; bukan scanning DM atau riwayat privat.

4. **Bot Marketplace Reviews**
   - Rating 1–5, komentar dibatasi panjangnya, dan satu review per pemasang/bot.
   - Marketplace API menampilkan nilai rata-rata dan jumlah review.

5. **Group SFU parity improvements**
   - Web group room menambahkan screen-share toggle untuk peserta yang berhak publish.
   - Android stage listener tidak perlu memberikan izin mikrofon untuk sekadar mendengar.

## Perbaikan keamanan

- Stage permission menggunakan channel overwrite untuk menentukan kelayakan publish.
- `canPublish` dibuat eksplisit pada LiveKit token; pendengar stage memperoleh token subscribe-only.
- AutoMod queue hanya dapat diakses anggota dengan `manageAutomod`.
- Perubahan moderator direkam di audit log.

## Pemeriksaan yang dijalankan

- `npm run check`: lulus.
- `npm run test:unit`: 26/26 lulus.
- Pemeriksaan parse XML Android dan pemeriksaan ID HTML: lihat `STATUS-v2.6.0.md`.

## Batasan yang belum selesai

- E2EE produksi, termasuk ratchet, key verification, multi-device key management, attachment encryption, dan recovery: belum tersedia.
- Migrasi PostgreSQL relasional penuh dan multi-writer: belum tersedia; masih JSONB compatibility snapshot satu writer.
- Native Android group screen sharing: belum tersedia.
- LiveKit real-device/network interop dan kapasitas SFU: belum disertifikasi.
- Bot marketplace belum menjalankan arbitrary third-party code dalam sandbox; inline results adalah katalog hasil bot yang dipublikasikan melalui API.
- Fitur proprietary/berskala besar dari WhatsApp, Telegram, dan Discord tidak seluruhnya direplikasi.

Rilis ini adalah source development bundle, bukan APK yang sudah dikompilasi dan bukan pernyataan parity 100%.
