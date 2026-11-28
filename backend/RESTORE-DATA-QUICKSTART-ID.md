# R,K,A CHAT v3.1.1 — Quickstart restore data

Paket ini sudah memuat data backup hasil konversi pada `backend/data/`.

## Isi database

- File state aktif: `backend/data/rka-chat-db.json`
- Media: `backend/data/media/`
- Index media yang belum dapat dipasangkan: `backend/data/restore-media-index.json`
- Rincian hasil import: `backend/DATA-RESTORE-REPORT-2026-11-26.md`

## Pasang ke server

1. Hentikan proses/service backend.
2. Buat salinan folder `backend/data/` yang sekarang ada di server.
3. Ekstrak folder `backend/` dari paket ini ke lokasi project. Paket ini **tidak menyertakan `.env`**; pertahankan `.env` aktif server, jangan menggantinya dengan kredensial lama dari backup.
4. Pastikan konfigurasi `.env` memakai `DB_DRIVER=json` dan `DATA_DIR=./data` jika ingin membaca state JSON yang disertakan. Bila `DB_DRIVER` tidak ditulis dan `DATABASE_URL` terisi, backend otomatis memilih PostgreSQL.
5. Jalankan `npm install --omit=dev` bila dependency belum terpasang, lalu start ulang service.
6. Periksa `GET /api/health`, lalu uji login dan riwayat chat/media dengan akun yang dipulihkan.

**Penting untuk instalasi PostgreSQL:** file JSON di paket ini tidak otomatis menggantikan database PostgreSQL yang sudah berisi data. Untuk import, gunakan database staging/kosong dan prosedur `PG_IMPORT_JSON_ON_EMPTY` yang disengaja. Jangan arahkan paket ini ke database produksi yang sudah ada sebelum membuat backup dan memastikan target import.

## Catatan kelengkapan

- Data profil/percakapan/pesan yang tersedia di backup sudah dikonversi ke schema backend v3.1.1.
- Snapshot pesan edit digabung menjadi satu record terbaru per ID.
- Sebagian pesan backup memang tidak mempunyai record percakapan atau profil pengirim pada semua sumber backup. Pesan tersebut tetap disimpan, tetapi tidak semuanya bisa tampil di daftar chat sampai record asli yang hilang tersedia. Tidak ada profil atau percakapan buatan yang ditambahkan.
- Beberapa file media tidak memiliki pasangan pesan yang dapat diverifikasi. Semua file tetap disimpan di `media/` dan dicatat dalam `restore-media-index.json`.
- Folder `backend/data/` berisi informasi privat pengguna. Jangan commit ke repository publik atau membagikan arsip ini kepada pihak lain.
