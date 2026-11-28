# Status implementasi v3.0.0

## Sudah tersedia pada source

| Area | Hasil source |
|---|---|
| Scheduled/recurring messages | Daily/weekly/monthly; bounded interval, count, dan horizon; menggunakan scheduler persisten |
| Edit history | REST + native; maksimal 20 revisi; tidak menyimpan pesan encrypted/view-once |
| Multi-pin | API multi-pin dan UI daftar pin; izin grup owner/admin |
| Chat folders/unread | Preferensi server, filter dan folder Android/Web |
| Forward privacy | attributed/copy, caption consent; view-once ditolak |
| Synced drafts | Server-backed drafts dari fondasi v2.8.3 |
| Voice transcription | Manual + provider otomatis opsional; endpoint hanya untuk audio normal yang dapat diakses |
| Public profile | Unique normalized `@handle` dan visibilitas profil |
| Mutual graph | Mutual groups/contacts dengan kontrol visibilitas |
| Channel discovery | Hanya kanal publik, join tetap melewati membership flow |
| Events | Public/workspace/conversation event dan RSVP dengan cek keanggotaan/izin |
| Live audio room | Memakai LiveKit workspace Stage/group voice yang sudah ada |
| Sticker creator/packs | WebP 512×512, create/discover/install, akses media pack, pemilih stiker chat Android/Web |
| GIF search | Tenor adapter; perlu API key |
| GIF maker | FFmpeg server endpoint, maksimal 12 detik |
| Video/audio trim | FFmpeg server endpoints; video <=60 detik, audio <=600 detik |
| Album management | API 1–10 item dan UI sender-side |
| Document preview/versioning | Metadata/preview format yang didukung, version records, Android external viewer |

## Perlu konfigurasi eksternal

- `TENOR_API_KEY` untuk GIF search.
- `TRANSCRIPTION_API_URL`, `TRANSCRIPTION_API_KEY`, dan opsional `TRANSCRIPTION_MODEL` untuk transkripsi otomatis.
- Binary FFmpeg dengan encoder `libwebp` untuk sticker creator, GIF maker, serta trim.
- LiveKit SFU dan TURN untuk live audio/call. Source tidak menyediakan media server.
- HTTPS origin, SMTP, Firebase service account, dan penyimpanan media sesuai konfigurasi deployment.

## Belum boleh disebut production complete

- APK 3.0.0 tidak berhasil dibangun di lingkungan ini karena Gradle 8.13 tidak dapat diunduh dari `services.gradle.org` (DNS failure). Tidak ada APK di paket.
- Uji dua akun terhadap staging, FCM pada perangkat nyata, kualitas LiveKit, dan transkripsi provider belum dilakukan.
- E2EE penuh belum selesai: prekey directory/opaque envelope bukan Signal Protocol lengkap; belum ada integrasi client Double Ratchet, verifikasi identitas, key rotation dan encrypted backup yang diaudit.
- Database masih memakai state JSON/JSONB single-writer; belum migrasi relasional penuh dan multi-writer.
- Media masih memakai local DATA_DIR; object storage/CDN production belum selesai.
- Payment gateway, settlement/refund/chargeback, HAWIYA isolated plugin sandbox, dan Mini Apps sandbox belum selesai.
- Document preview tidak merender semua format Office/arsip; beberapa tipe dibuka melalui aplikasi eksternal.

Status ini menggambarkan source dan pemeriksaan yang benar-benar dijalankan, bukan klaim kelulusan produksi.
