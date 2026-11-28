# R,K,A HAWIYA Native Bot v1.1.1 — Startup Fetch Hotfix

Tanggal: 26 November 2026

## Ringkasan

Memperbaiki diagnostik kegagalan `TypeError: fetch failed` saat runtime menukar kode pairing di `RkaChatBot.exchangePairingCode()`.

## Perubahan

- Memvalidasi `RKA_CHAT_API` sebagai URL HTTP(S) yang benar.
- Memeriksa `GET /api/health` dan memvalidasi `{ ok: true, brand: "R,K,A CHAT" }` sebelum mengirim kode pairing sekali pakai.
- Tidak mengulang POST pairing secara otomatis. Kode pairing bisa saja sudah dikonsumsi backend meskipun respons jaringan terputus.
- Mengubah error jaringan menjadi diagnostik yang menyertakan endpoint, kode penyebab seperti `ENOTFOUND`, `ECONNREFUSED`, `ETIMEDOUT`, atau error TLS, beserta langkah pemeriksaan.
- Memakai wrapper fetch diagnostik pada pairing dan request Bot API setelah login.
- Menambahkan `npm run check:api` untuk mengetes keterjangkauan backend dari container Pterodactyl.
- Menaikkan versi paket ke 1.1.1.

## Validasi

- `npm run check`: lulus.
- `npm test`: 13/13 lulus.
- Tes mencakup pairing sehat, health-check gagal tanpa memakai kode pairing, error DNS terdiagnosis, dan validasi URL.
- Pemeriksaan koneksi live tidak dapat membuktikan jaringan container Pterodactyl milik pengguna; jalankan `npm run check:api` di console container yang sama.

## Deploy

1. Stop server bot.
2. Backup folder `data/` dan file `.env`/Startup Variables.
3. Replace source bot dengan isi ZIP v1.1.1.
4. Pertahankan `RKA_CHAT_API`, secret vault, token vault, dan offset file yang aktif.
5. Jalankan `npm install --omit=dev` bila dependency berubah, lalu `npm run check:api`.
6. Hanya jika health check lulus, jalankan `npm start`.

Jangan bagikan kode pairing, token, `.env`, atau token vault.
