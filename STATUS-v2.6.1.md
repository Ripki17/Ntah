# Build & QA Status — v2.6.1

Tanggal paket: 1 November 2026.

## Perbaikan compiler yang diterapkan

Seluruh diagnostic Kotlin pada log CI yang diberikan sudah dipetakan ke source patch:

| File | Diagnostic pada v2.6.0 | Perbaikan v2.6.1 |
|---|---|---|
| `AccountAuth.kt` | unresolved `fillViewport` | gunakan `isFillViewport` |
| `GroupCallActivity.kt` | unresolved `collect`, infer event type | import `kotlinx.coroutines.flow.collect` |
| `Status.kt` | unresolved `musicChip` | deklarasikan property `TextView?` |
| `WorkspaceActivity.kt` | unresolved `R.color.white` | gunakan `android.R.color.white` |
| `WorkspaceActivity.kt` | recursive type-checking pada fungsi/closure workspace | explicit `Unit` return types dan block-body coroutine methods |

## Pemeriksaan yang dapat dilakukan di lingkungan ini

| Pemeriksaan | Hasil |
|---|---|
| Source patch terhadap semua diagnostic pada log | DITERAPKAN |
| Backend JavaScript syntax (`npm run check`) | lihat hasil CI paket; perlu dijalankan ulang oleh pipeline yang memiliki dependency |
| Backend unit tests | perlu dijalankan ulang pada pipeline |
| XML parse | belum menjadi pengganti Kotlin compile |
| ZIP CRC/integrity | diverifikasi saat paket dibuat |

## Belum terverifikasi

| Pemeriksaan | Status |
|---|---|
| `:app:compileReleaseKotlin` setelah patch | BELUM — Gradle 8.13 gagal diunduh lokal karena DNS `services.gradle.org` |
| `assembleRelease` | BELUM |
| Android Admin Gradle build | BELUM |
| APK install/cold start/navigation/notifications | BELUM |
| Device-to-device and Android-Web call test | BELUM |
| PostgreSQL staging integration | BELUM |

## Langkah verifikasi di GitHub Actions

Jalankan workflow yang sama pada source v2.6.1. Urutan minimal:

```bash
cd client-android
./gradlew :app:compileReleaseKotlin --no-daemon
./gradlew assembleRelease --no-daemon
```

Jika compiler menemukan diagnostic baru, gunakan log baru tersebut sebagai dasar patch berikutnya. Jangan menandai rilis sebagai bebas crash sampai APK berhasil dipasang dan diuji pada perangkat nyata.

## Batasan produk yang tetap ada

Production E2EE, PostgreSQL relasional penuh, Android native group screen share, sertifikasi interoperabilitas panggilan lintas platform, dan 100% parity WhatsApp/Telegram/Discord **belum selesai** pada bundle ini. Tidak ada akses tersembunyi developer ke semua chat privat.
