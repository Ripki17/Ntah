# Build & Validation — R,K,A CHAT v3.4.0

Tanggal validasi: 27 November 2026

| Pemeriksaan | Hasil |
|---|---|
| Backend `npm run check` | PASS |
| Backend `npm run test:unit` | 160/160 PASS |
| Android client XML parse | 160/160 PASS |
| Android admin XML parse | 1/1 PASS |
| Message schema JSON parse | PASS |
| Runtime registry | 109 sendable / 163 total |
| Backend/public `.proto` copies | Identik |
| Bot SDK helper coverage | 8 helper diuji |
| HAWIYA standalone tests | 23/23 PASS |
| HAWIYA syntax check | PASS |
| ZIP integrity & SHA-256 | PASS setelah paket final dibuat |

## Belum terverifikasi

1. Android Gradle compile/APK: wrapper perlu mengunduh Gradle 8.13, tetapi lingkungan ini tidak dapat resolve `services.gradle.org`.
2. Protobuf compiler: `protoc` tidak terpasang, sehingga `.proto` tidak diklaim sudah dikompilasi.
3. Native integration: sengaja tidak dijalankan terhadap server produksi karena membuat akun dan data uji. Jalankan di staging dengan `TEST_BASE_URL` dan `ALLOW_NATIVE_INTEGRATION_TESTS=yes`.
4. Browser/perangkat fisik: rendering interaktif sudah dicek melalui source dan unit tests, namun belum diuji pada seluruh kombinasi perangkat nyata.

## Perintah pengujian

```bash
cd backend
npm install
npm run check
npm run test:unit
```

Native integration hanya di staging:

```bash
TEST_BASE_URL=https://staging.example.test \
ALLOW_NATIVE_INTEGRATION_TESTS=yes \
npm run test:integration
```
