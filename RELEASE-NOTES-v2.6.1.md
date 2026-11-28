# R,K,A CHAT v2.6.1 — Android compiler hotfix

Patch release untuk memperbaiki compile error Kotlin yang terlihat pada CI v2.6.0.

### Perubahan
- Fix `ScrollView.isFillViewport` pada AccountAuth.
- Import Flow `collect` pada GroupCallActivity.
- Tambahkan deklarasi `musicChip` di StatusViewerActivity.
- Gunakan warna putih platform pada WorkspaceActivity.
- Hilangkan siklus inferensi return type melalui return type `Unit` eksplisit pada fungsi coroutine workspace.
- Bump Android Client dan Admin ke versionCode 261 / versionName 2.6.1.

### Status
Source patch ditujukan untuk semua diagnostic Kotlin yang diberikan. Gradle compile setelah patch belum terverifikasi karena Gradle distribution tidak dapat diunduh di lingkungan authoring ini. Jangan menganggap APK sudah berhasil dibangun sampai CI dijalankan ulang.
