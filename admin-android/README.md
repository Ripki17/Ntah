# R,K,A CHAT Admin — Kotlin Android

Aplikasi Android terpisah untuk administrator layanan R,K,A CHAT. Project ini menggunakan backend pada `../self-hosted/`; ia tidak menggantikan aplikasi Client pengguna.

## Build

- JDK 17, Android SDK Platform 36, Gradle wrapper 8.13.
- Buka folder `admin-android/` tersendiri pada Android Studio, jalankan Gradle Sync.
- Build debug dengan `./gradlew assembleDebug` atau Windows `gradlew.bat assembleDebug`.
- Login memakai `ADMIN_USERNAME` dan `ADMIN_PASSWORD` dari `.env` backend.

## Modul panel

- Ringkasan server dan audit log.
- Pencarian, suspend/restore, dan penghapusan akun.
- Daftar dan tindakan penghapusan grup.
- Review laporan pengguna/saluran.
- Kontrol pendaftaran serta konfigurasi batas pesan, jendela edit, masa berlaku status, dan fitur layanan.

Fitur backend harus sudah berjalan dengan HTTPS valid. Project ini belum diklaim lolos kompilasi atau uji runtime sampai build dan integrasi dengan server aktif benar-benar dijalankan. Jangan distribusikan aplikasi admin kepada pengguna umum.
