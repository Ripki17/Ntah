# R,K,A CHAT v3.9.1 — Laporan update

- Basis: source archive `RKA-CHAT-FULL-v3.9.0-WORKFLOW-RICH.zip`.
- Penambahan: enam tipe pesan publik baru, renderer Android/Web untuk 14 tipe workflow/proto-rich, SDK helper baru untuk backend SDK dan HAWIYA Pterodactyl, protobuf RKA, dan fallback lintas versi per perangkat.
- Versi client Android: 3.9.1 / versionCode 391.
- Data produksi dan `.env` tidak dimaksudkan untuk ditimpa saat deploy.
- Hasil build/test final dirinci dalam `BUILD-VALIDATION-v3.9.1.md`.

- Backend: 182/182 unit test lulus; HAWIYA: 24/24 unit test lulus; syntax check kedua runtime lulus.
- 163/163 file Android/Admin XML valid; parity registry backend–HAWIYA 151/151.
- APK belum dibangun: Gradle 8.13 tidak dapat diunduh; `protoc` tidak tersedia; tes live memerlukan staging terpisah.
