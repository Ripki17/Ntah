# Deploy Quickstart — R,K,A CHAT v3.4.0

## 1. Backup sebelum deploy

Simpan salinan `.env`, `backend/data`, media, database PostgreSQL bila digunakan, signing key Android, dan secret vault bot. Jangan menimpa secret produksi dengan nilai dari contoh.

## 2. Update backend

```bash
cd backend
npm install --omit=dev
npm run check
npm run test:unit
npm start
```

Pastikan domain health endpoint sudah merespons sebelum memperbarui client atau bot. Jika menggunakan PostgreSQL, pertahankan `DATABASE_URL` dan jalankan migrasi yang disertakan sesuai rencana deploy.

## 3. Update HAWIYA

Gunakan paket standalone HAWIYA v1.4.0 yang disertakan dalam rilis ini; whitelist transport sekarang sama persis dengan 109 tipe publik backend. Pertahankan `RKA_CHAT_API`, `RKA_TOKEN_VAULT_SECRET`, file token terenkripsi, dan offset update lama. SDK helper baru berada di backend SDK dan memerlukan backend v3.4.0.

## 4. Build Android

Android Client source: versionCode 340 / versionName 3.4.0. Admin source: versionCode 265 / versionName 2.6.5. Build dan tandatangani menggunakan environment CI dan signing key privat milik project. APK tidak disertakan.

## 5. Contoh Bot SDK

```js
bot.start(async (ctx) => {
  if (ctx.text === '/cards') {
    await ctx.replyWithCarousel({
      title: 'Pilihan',
      cards: [
        { id: 'one', title: 'Opsi satu', body: 'Deskripsi satu', actions: [{ id: 'choose_one', type: 'callback', label: 'Pilih' }] },
        { id: 'two', title: 'Opsi dua', body: 'Deskripsi dua', actions: [{ id: 'choose_two', type: 'callback', label: 'Pilih' }] }
      ]
    });
  }
});
```

Periksa `/api/bot/v1/schema` sebelum membangun bot dan validasi payload di server. Untuk `flow_message`, respons pengguna diproses sebagai jawaban privat; jangan menyalin jawaban ke pesan publik.

## 6. Mini game HTML

`game_card` hanya untuk pengalaman offline yang aman: puzzle, quiz, memory, learning, dan arcade tanpa taruhan. HTML dibatasi 28 KiB dan dijalankan di sandbox tanpa jaringan, iframe, form, plugin, storage, atau navigasi eksternal.

## 7. Rollback

Hentikan service, pulihkan source + data dari backup yang konsisten, pertahankan `.env`/secret produksi, lalu restart backend. Jangan mengembalikan hanya file database dari waktu berbeda dari direktori media.
