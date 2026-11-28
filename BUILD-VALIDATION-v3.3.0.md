# Build validation — v3.3.0

## Lulus
- Backend `npm run check`: lulus.
- Backend `npm run test:unit`: 152/152 lulus.
- HAWIYA `npm run check`: lulus.
- HAWIYA `npm test`: 22/22 lulus.
- Android XML resources/manifest: 163/163 file berhasil diparse.
- Backend/HAWIYA public message type parity: 80/80 sama; tidak ada type hilang/ekstra.
- Runtime schema: 136 tipe total — 80 sendable, 38 schema-only, 17 internal, 1 server-only.
- Archive dapat dibuat dari source; `.env`, token vault terenkripsi, dan secret signing tidak dimasukkan.

## Belum terverifikasi
- `:app:compileDebugKotlin` client dan build Admin belum berhasil dijalankan. Gradle wrapper mencoba mengunduh Gradle 8.13, tetapi request gagal dengan `UnknownHostException: services.gradle.org` di environment ini.
- Tidak ada APK baru yang dibuat atau diklaim.
- Tidak ada pengujian live di perangkat fisik atau deployment VPS/Pterodactyl.
- Ketersediaan, batas kuota, schema response, dan kebijakan privasi layanan AI pihak ketiga harus dicek di deployment sebenarnya.

## Catatan media pending
- HTTP media tidak lagi menggunakan OkHttp WebSocket client dengan `readTimeout(0)`.
- Connect/read/write/call timeout dibatasi; upload chunk dapat retry secara idempotent.
- UI menampilkan progres dan kegagalan; pengguna dapat mengetuk status untuk mencoba ulang.
- Download memakai temporary file sebelum dipindahkan ke cache final.
- Hasil perlu diuji lagi dengan jaringan seluler/Wi-Fi yang tidak stabil dan file besar di perangkat nyata.
