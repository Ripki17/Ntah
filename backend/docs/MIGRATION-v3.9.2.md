# Migration Notes — R,K,A CHAT v3.9.2

1. Buat backup source aktif, `.env`, database/`backend/data`, media, file upload, signing key, dan token vault HAWIYA.
2. Uji paket 3.9.2 di staging terlebih dahulu. Jangan ekstrak langsung menimpa direktori production.
3. Deploy backend 3.9.2 terlebih dahulu. Pertahankan `.env`, `DATA_DIR`, database credentials, JWT secret, media storage, and server-specific settings.
4. Jalankan `npm install --omit=dev`, `npm run check`, dan `npm run test:unit` di folder `backend`.
5. Restart backend dan verifikasi `/api/health`, login, percakapan, media, Bot API schema, dan halaman `/developers/extensions.html`.
6. Deploy HAWIYA 1.10.0 pada volume Pterodactyl yang persisten. Pertahankan `RKA_TOKEN_VAULT_SECRET`, token vault, dan data bot. Jalankan `npm install --omit=dev`, `npm run check`, `npm test`, lalu verifikasi melalui satu bot uji.
7. Build/sign Android client menggunakan versionCode 392 dan versionName 3.9.2 di CI/mesin yang memiliki Gradle 8.13. Gunakan signing key yang sama untuk update aplikasi terpasang. APK belum termasuk dalam source ZIP ini.
8. Uji dua akun: client 3.9.2 mengirim tujuh tipe baru ke 3.9.1/lebih lama; client lama harus menampilkan fallback, client baru harus bisa membaca pesan asli setelah upgrade. Uji juga reply, forward, delete, media, dan Bot API.
9. Rollback dilakukan dengan mengembalikan source dan database/media dari backup yang konsisten. Jangan rollback source saja bila ada migrasi data/schema yang sudah berjalan.

## Perubahan compatibility

Client 3.9.2 mengiklankan version code 392. Tujuh tipe baru dan versi expanded `generic_extension` menggunakan fallback bagi client dengan versi lebih rendah. Original message tetap disimpan; fallback hanya representasi untuk perangkat yang belum mendukungnya.

## Catatan perilaku

- `call_log_message` adalah kartu informasi, bukan panggilan aktual.
- `request_location_update_message` pada rilis ini hanya mendukung pembatalan permintaan dan tidak melakukan pelacakan atau distribusi koordinat.
- `generic_extension` hanya menerima komponen deklaratif yang diizinkan. Jangan menambahkan eval, shell, arbitrary HTML/JS, iframe, atau remote code.
- WAProto hanya menjadi referensi schema komunitas. RKA REST/protobuf tetap kontrak milik RKA dan bukan wire-compatible dengan WhatsApp.
