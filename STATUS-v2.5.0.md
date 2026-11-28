# Status Build & QA — R,K,A CHAT v2.5.0

## Pemeriksaan yang dijalankan

| Pemeriksaan | Hasil |
|---|---|
| `npm run check` backend | LULUS — seluruh file JavaScript yang terdaftar dapat diparse. |
| `npm run test:unit` | LULUS — 21/21 test. |
| Web Client JavaScript syntax | LULUS — ikut diperiksa oleh `npm run check`. |
| Android XML parsing | LULUS — 146 file XML (dihitung ulang dari source bundle). |
| HTML duplicate IDs untuk dialog workspace/story | Diperiksa — masing-masing satu ID. |
| Gradle/Kotlin compile | BELUM — wrapper perlu mengunduh Gradle 8.13, tetapi `services.gradle.org` tidak dapat di-resolve (UnknownHostException). |
| Android APK build / signing | BELUM DIJALANKAN. |
| Android runtime/FC QA | BELUM DIJALANKAN. |
| SMTP, PostgreSQL staging, LiveKit SFU integration | BELUM DIJALANKAN. |
| Android↔Web real-device audio/video call | BELUM DISERTIFIKASI. |
| Production E2EE | BELUM DIIMPLEMENTASIKAN. |

## Detail perubahan penting

- Workspace voice calls memakai target terenkode dan diperiksa membership, channel type, `connectVoice`, dan `speak` sebelum token SFU diterbitkan.
- Native Android REST requests memperoleh JWT melalui native exchange; GroupCallActivity tidak lagi mengirim raw device token ke endpoint JWT.
- Web workspace memungkinkan join audio/video pada voice channel.
- Android workspace kini memiliki thread conversation, poll voting, reaction, edit/delete, dan join voice/video UI.
- Direct chat Web memiliki message actions, typing/read receipts, dan opsi read receipt.
- Web Stories dapat membuat status teks/foto dengan tautan musik dan meninjau like/view/delete.

## Batasan rilis

Ini adalah source development bundle, bukan APK release yang sudah diuji di perangkat. `npm run check` dan unit tests tidak membuktikan seluruh REST route, database, socket, SMTP, SFU, maupun UI Android berjalan saat runtime. Sebelum produksi, pasang dependency, jalankan backend staging, jalankan test integrasi, sediakan LiveKit, build/sign APK dengan signing key yang sama, dan jalankan QA lintas Android/browser.

Tidak ada akses tersembunyi untuk developer/admin membaca semua chat privat. Moderasi menggunakan bukti pesan spesifik yang diserahkan pengguna, akses berbasis tugas, audit log, dan banding. Pesan server-side standar masih dapat dibaca oleh service dan operator infrastruktur berizin; jangan mengiklankan E2EE sampai protokol klien lengkap diterapkan dan diaudit.
