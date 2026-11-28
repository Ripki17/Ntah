# R,K,A CHAT — Android Client

Ini adalah proyek Android utama berbasis source aplikasi yang diberikan, dengan branding R,K,A CHAT, palet hijau, package `id.my.rkadesign.rkachat`, konfigurasi server mandiri, dan dukungan memilih wallpaper gambar lokal.

## Persiapan build

- JDK 17
- Android SDK Platform 36
- Gradle wrapper 8.13 (diunduh otomatis saat Gradle pertama kali dijalankan)
- Akses internet untuk mengunduh plugin dan Maven dependencies

Buka folder ini sebagai project Android Studio. Periksa `server.properties`, lalu jalankan `./gradlew assembleDebug` atau `gradlew.bat assembleDebug` pada Windows.

Alamat bawaan: `https://rkachat.rkadesignpanel.my.id`. Aplikasi menggunakan WebSocket JSON `/native` dan media HTTP `/media/:id` pada backend yang sama. URL server harus merupakan origin HTTPS, tanpa path `/native` atau `/media`.

## Firebase dan release

Tambahkan `app/google-services.json` milik Firebase project pengelola bila push notification diperlukan. Untuk APK release, pakai keystore sendiri dan isi salinan `release.properties.example` melalui `release.properties`; jangan unggah file berisi password atau keystore ke repository publik.

## Catatan kesiapan

Source dipertahankan secara keseluruhan dari arsip yang diberikan, tetapi seluruh modul belum dianggap teruji hanya karena source ada. Build Android dan uji integrasi fitur wajib dilakukan pada Android Studio serta dua perangkat sebelum rilis.
