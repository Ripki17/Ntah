# R,K,A CHAT v3.0.0 — Consolidated Messenger & Social Platform

## Ringkasan

v3.0.0 menggabungkan pekerjaan dari roadmap v2.9.1 sampai v3.0.0 ke satu source update. Fokusnya adalah menyambungkan alur yang sebelumnya terpisah antara backend, Web, dan Android sambil mempertahankan fitur v2.9.0.

## Messaging

- Jadwal pesan mendukung pengulangan harian, mingguan, dan bulanan dengan interval terbatas, maksimal 100 kemunculan, serta batas horizon satu tahun. Pengiriman tetap memakai scheduler persisten yang sudah ada.
- Edit history menyimpan hingga 20 revisi pesan teks biasa. Pesan terenkripsi dan view-once tidak masuk riwayat.
- Beberapa pesan dapat dipin dalam satu percakapan; izin grup mengikuti owner/admin, sedangkan anggota percakapan langsung dapat mengelola pin.
- Folder percakapan dan filter unread tersambung dengan preferensi percakapan yang sudah ada.
- Forward menyediakan mode attributed atau copy dan opsi menyertakan caption; pesan view-once tidak diteruskan.
- Draft tersimpan di server dan dapat dipulihkan antarperangkat.
- Transkrip audio mendukung input manual dan provider otomatis yang kompatibel dengan endpoint transkripsi berbasis HTTPS. Provider memerlukan konfigurasi server.

## Social & Community

- Profil publik mempunyai handle `@id` unik yang dinormalisasi dan dapat disembunyikan melalui pengaturan visibilitas.
- Endpoint mutual groups dan mutual contacts menghormati izin serta preferensi privasi.
- Channel discovery hanya menampilkan channel yang memang publik dan dapat diikuti melalui alur join yang ada.
- Kalender komunitas mendukung event publik, event workspace, dan event anggota percakapan; RSVP dan penghapusan dibatasi sesuai keanggotaan/izin.
- Live audio room memanfaatkan workspace Stage/group voice berbasis LiveKit yang sudah tersedia. Ini bukan server audio bawaan: LiveKit dan konfigurasi TURN tetap dibutuhkan.

## Media

- Sticker creator mengonversi gambar menjadi WebP statis 512×512 menggunakan FFmpeg/libwebp, dengan batas hasil 1 MB. Sticker pack dapat dibuat, ditemukan, dipasang, dan dipilih dari chat pada Android/Web.
- GIF search memakai Tenor API dengan `contentfilter=high`; membutuhkan `TENOR_API_KEY`.
- GIF maker memakai FFmpeg untuk klip hingga 12 detik.
- Video trim dibatasi 60 detik; audio trim dibatasi 600 detik.
- Album 1–10 item dapat dikelola oleh pengirimnya.
- Document preview menyediakan metadata dan pratinjau untuk format teks/PDF yang didukung; dokumen bisa memiliki entri versi baru. Android membuka file cache melalui viewer eksternal.

## Kompatibilitas dan versi

- Android `versionCode=300`, `versionName=3.0.0`.
- Backend package `3.0.0`.
- HAWIYA native runtime dipertahankan tanpa mengganti protokol Bot API.
- API yang ada dipertahankan; collection baru dinormalisasi saat startup. Periksa `MIGRATION-v3.0.0.md` sebelum deployment.

## Validasi

- Backend `npm run check`: lulus.
- Backend unit tests: 129/129 lulus.
- HAWIYA checks dan tests: 10/10 lulus.
- Android XML resources: 145/145 parse valid.
- ZIP release dan SHA-256: verifikasi lulus.
- APK belum dibuat: Gradle 8.13 wrapper tidak dapat diunduh karena DNS `services.gradle.org` tidak tersedia di lingkungan build.
- Staging dua akun, push fisik, LiveKit, dan provider transkripsi belum diuji pada layanan nyata.

Lihat `STATUS-v3.0.0.md`, `PARITY-MATRIX-v3.0.0.md`, `TEST-RESULTS-v3.0.0.md`, dan `BUILD-VALIDATION-v3.0.0.md` untuk status detail dan batas verifikasi.
