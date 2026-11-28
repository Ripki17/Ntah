# Migrasi R,K,A CHAT ke v3.9.3

## Sebelum mengganti source

1. Backup folder backend `data/` atau database PostgreSQL, folder media, `.env`, secret JWT/SMTP/AI/LiveKit, file signing Android, dan token vault HAWIYA.
2. Deploy ke staging lebih dahulu. Jangan menjalankan dua instance writer pada satu database JSON aktif.
3. Simpan build APK lama dan signing key yang sama untuk memastikan update dapat dipasang di atas aplikasi sebelumnya.

## Backend

1. Hentikan backend dengan mekanisme service manager yang biasa digunakan.
2. Ekstrak paket 3.9.3 ke direktori release baru.
3. Pertahankan `.env` produksi dan data/media aktif. Jangan mengganti konfigurasi produksi dengan `.env.example`.
4. Install dependency backend sesuai lockfile (`npm ci` jika lockfile tersedia, atau prosedur dependency yang telah dipakai proyek).
5. Jalankan `npm run check` dan `npm run test:unit` pada folder `backend`.
6. Jalankan migrasi database hanya jika deployment menggunakan database driver yang memerlukan migrasi; jangan memindahkan atau menghapus data lama secara manual.
7. Nyalakan backend dan verifikasi `/api/health`, login, daftar chat, pengiriman text/media, rich message, dan media access.

## Android/Web dan bot

- Bangun Android client menggunakan Gradle 8.13 dan signing key proyek yang sama. Source archive ini belum membawa APK jadi.
- Deploy Web static dari direktori backend/public bersama backend release.
- Jika memakai HAWIYA, deploy package-nya sebagai proses terpisah dan pertahankan `data/rka-bot-token.enc` serta `RKA_TOKEN_VAULT_SECRET` yang sedang aktif.
- Bot media helper memerlukan media ID milik akun bot. Upload terlebih dahulu sebelum memakai cover, avatar, thumbnail polling, foto, atau video instan.

## Catatan kompatibilitas

- Android client 3.9.3 mengiklankan version code 393.
- Client lama mendapat fallback teks untuk tipe 3.9.3; pesan asli tidak diganti.
- Perangkat Web/Android perlu memperbarui untuk melihat renderer lengkap.

## Rollback

Jika backend bermasalah, hentikan service, pulihkan source release sebelumnya dan konfigurasi/data backup yang cocok. Jangan menimpa data aktif dengan contoh database bawaan arsip. APK update tidak bisa di-downgrade secara aman jika schema/data produksi telah berubah tanpa backup.
