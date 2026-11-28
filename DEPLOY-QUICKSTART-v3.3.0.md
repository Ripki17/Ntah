# Deploy R,K,A CHAT v3.3.0

## 1. Backup
- Salin `.env` aktif, `backend/data`, direktori media, dan konfigurasi reverse proxy.
- Untuk bot, simpan `data/runtime-state.json`, token vault terenkripsi, serta `RKA_TOKEN_VAULT_SECRET` yang sedang dipakai.
- Jangan mengganti secret vault yang sudah ada; token tersimpan tidak dapat dibuka tanpa secret yang sama.

## 2. Backend
- Deploy isi folder `backend` ke root service backend.
- Pertahankan `.env` aktif dan `DATA_DIR` yang sudah dipakai.
- Install production dependencies dengan `npm install --omit=dev`.
- Jalankan `npm run check` lalu `npm run test:unit`.
- Restart service dan periksa `/api/health` sebelum menguji aplikasi.

## 3. HAWIYA Pterodactyl
- Upload ZIP standalone HAWIYA v1.3.0 ke server bot dan ekstrak sehingga `package.json` serta `rka-native-index.js` berada di `/home/container`.
- Pertahankan `RKA_CHAT_API`, `RKA_TOKEN_VAULT_SECRET`, dan data runtime lama.
- Install dependencies, lalu `npm run check`, `npm test`, dan `npm run check:api`.
- Jalankan `npm start`. Pair ulang hanya jika token lama memang tidak dapat dipakai lagi.

## 4. Android client/admin
- Build Client versionName `3.3.0` versionCode `330`.
- Build Admin versionName `2.6.4` versionCode `264`.
- Gunakan signing key lama. Source ZIP ini tidak menyertakan signing key atau APK baru.

## 5. Uji pascadeploy
- Kirim foto, video, dokumen, stiker, dan album pada Wi-Fi serta data seluler; matikan jaringan saat chunk upload dan periksa retry.
- Coba membuka media yang belum diunduh dan gunakan retry manual setelah upload gagal.
- Uji emoji dari keyboard, mini-app offline, shortcut kontak/grup, audio/video call personal dan grup.
- Uji provider AI dengan konfigurasi rotate, termasuk saat satu provider timeout.
- Periksa developer portal `/developers/` dan schema `/developers/message-schema.json`.
