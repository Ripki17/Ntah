# Migration Guide — R,K,A CHAT 3.9.5

## Sebelum update

1. Backup `.env` aktif, database, `backend/data`, media storage, Android signing key, dan HAWIYA token vault secara terpisah.
2. Hentikan backend dan proses bot sebelum mengganti source.
3. Jangan menimpa `.env` produksi dengan `.env.example` dari paket.

## Upgrade source

1. Deploy source backend v3.9.5, lalu pertahankan direktori `backend/data` dan media aktif.
2. Pastikan konfigurasi `DATA_DIR`, `DB_DRIVER`, `DATABASE_URL`, dan secret tetap sama.
3. Jalankan `npm install --omit=dev` hanya jika dependency berubah.
4. Jalankan `npm run check` dan `npm run test:unit` dari `backend`.
5. Upgrade HAWIYA dengan folder `hawiya-native` versi 1.12.0; pertahankan volume `data/`, token vault terenkripsi, dan `RKA_TOKEN_VAULT_SECRET`.
6. Upgrade Android client ke version code 395 menggunakan signing key yang sama seperti rilis yang terpasang. Build/sign dilakukan di lingkungan Android SDK/Gradle yang memiliki Gradle 8.13.

## Perubahan API dan peran

- `GET /api/conversations/:id/pins`, `POST /api/messages/:id/pin`, dan `DELETE /api/messages/:id/pin` adalah user-session endpoints.
- Pin grup hanya boleh dilakukan pemilik/admin. Maksimal tiga pesan aktif per percakapan.
- Pesan terhapus, view-once, view-once text, dan terenkripsi tidak dapat dipin.
- Jika data lama sudah memiliki lebih dari tiga pin, hapus pin lama terlebih dahulu sebelum menambah yang baru. Data lama tidak dihapus otomatis oleh migrasi.
- `POST /api/statuses/:id/like` adalah like/unlike status bagi sesi pengguna; bukan Bot API helper.
- `PATCH /api/conversations/:id/settings` mengatur timer pesan yang menghilang. Untuk grup, hanya admin/pemilik yang dapat mengubah timer.
- `PATCH /api/conversations/:id/group` mengubah nama/deskripsi/foto grup dan memerlukan admin/pemilik.
- `POST /api/workspaces/:workspaceId/join` menerapkan `joinPolicy`; mode approval membuat permintaan pending yang hanya dapat diputuskan pengelola workspace.
- Bot API tetap mempunyai dua action endpoints: message reaction dan poll vote. Token bot tidak dapat melakukan story like atau mengubah pengaturan grup.

## Kompatibilitas

Client build 395 mendukung alias `newsletter_admin_invite`. Client lebih lama menerima teks fallback per penerima dan pesan asli tetap disimpan. Versi client dilaporkan melalui `X-RKA-Client-Version` atau metadata koneksi realtime.

## Rollback

Rollback source hanya setelah backend dihentikan dan database/media dicadangkan. Jangan rollback schema/data secara otomatis. Fitur baru menyimpan field tambahan secara aditif; pertahankan backup sebelum mengembalikan binary/source lama.
