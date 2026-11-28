# Build & QA Status — v2.6.0

Tanggal paket: 1 November 2026.

Versi Android pada source: `versionName 2.6.0`, `versionCode 260` untuk Client dan Admin.

## Pemeriksaan yang lulus

| Pemeriksaan | Hasil |
|---|---|
| Backend / Web JavaScript syntax (`npm run check`) | LULUS |
| Backend unit tests (`npm run test:unit`) | 26/26 LULUS |
| XML well-formedness Android Client + Admin | LULUS (146 file XML, 0 error) |
| HTML duplicate IDs | Tidak ditemukan pada `backend/public/web/index.html` |
| ZIP CRC/integrity | Diperiksa setelah paket dibuat |

## Belum terverifikasi

| Pemeriksaan | Status | Alasan |
|---|---|---|
| Android Gradle/Kotlin compile | BELUM | Gradle distribution 8.13 tidak tersedia di lingkungan build sebelumnya (DNS `services.gradle.org` gagal). Tidak mengklaim compile berhasil. |
| APK install / cold start / crash QA | BELUM | Tidak ada hasil install dan runtime pada perangkat nyata. |
| PostgreSQL integration | BELUM | Membutuhkan instance PostgreSQL staging dan uji restart/restore. |
| SMTP / OTP end-to-end | BELUM | Membutuhkan kredensial SMTP dan inbox uji. |
| LiveKit SFU integration | BELUM | Membutuhkan SFU aktif dan pengujian Android-Web pada jaringan nyata. |
| Bot webhook external delivery | BELUM | Membutuhkan endpoint HTTPS eksternal dan pengujian signature/retry. |

## Cakupan source v2.6.0

- Event komunitas dan RSVP pada backend/Web/Android.
- Stage channel audience/speaker dengan permission publish terpisah.
- AutoMod channel dan review queue untuk pesan komunitas.
- Bot marketplace rating/review.
- Group call Web screen sharing pada room LiveKit untuk peserta publish-enabled.

## Gap kritis yang belum boleh dianggap selesai

1. **E2EE:** `e2ee-envelope.js` memvalidasi envelope serta metadata public device; tidak mengimplementasikan Signal Protocol/Double Ratchet, verifikasi fingerprint, key rotation, multi-device session, atau recovery key. Jangan menyatakan chat sudah E2EE.
2. **PostgreSQL:** runtime store menyimpan satu snapshot JSONB di `rka_runtime_state` dengan advisory lock single-writer. Ini bukan tabel relasional ter-normalisasi atau arsitektur multi-writer.
3. **Android:** belum ada bukti Gradle/Kotlin build dan pengujian perangkat. Native group screen-share belum diimplementasikan.
4. **Calls:** kode SFU tersedia, tetapi interoperabilitas Android-Web, TURN/NAT, lifecycle foreground/background, dan load test belum disertifikasi.
5. **Parity:** fitur dasar dari tiga platform sudah punya beberapa padanan, tetapi bukan seluruh fitur. Tidak ada klaim 100% parity.

## Privasi moderasi

Tidak ada akses tersembunyi developer untuk membaca semua percakapan privat. AutoMod hanya memproses pesan baru yang dikirim ke workspace channel dengan rules aktif. Moderator yang memiliki `manageAutomod` dapat melihat queue, mengambil tindakan, dan seluruh tindakan dicatat di audit log.

## Sebelum produksi

Jalankan di staging: `npm install`, `npm run check`, `npm run test:unit`, `npm run test:integration` dengan konfigurasi staging, migrasi PostgreSQL, uji backup-restore, build debug+release Android menggunakan signing key asli, test matrix Android/Web, security review, serta uji SFU dan kapasitas.
