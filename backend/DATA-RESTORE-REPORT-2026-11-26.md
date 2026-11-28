# R,K,A CHAT — laporan integrasi data backup

Tanggal integrasi: 26 November 2026
Versi source: v3.1.1
Sumber: `archive-2026-11-26T113227Z.zip` (paket data terkurasi; file rahasia `.env` dan `adc-credentials.json` tidak disalin).

## Hasil integrasi

Backup asal memakai penyimpanan JSON per file. Backend v3.1.1 menggunakan satu state aktif `data/rka-chat-db.json`, sehingga record dikonversi ke schema aktif backend dan file media dipasang ke `data/media/`. Direktori source code tidak diubah selain `.gitignore` dan laporan ini.

### Data aktif yang dimasukkan

- `users`: **55**
- `conversations`: **53**
- `messages`: **682**
- `audit`: **28**
- `media`: **26**
- `contacts`: **19**
- `reports`: **1**
- `receipts`: **503**
- `devices`: **8**
- `pushTokens`: **3**
- `calls`: **117**
- `channels`: **1**
- `channelPosts`: **5**
- `nativeRichStates`: **12**
- `groupInvites`: **3**
- `liveLocations`: **4**
- `groupCallRooms`: **5**
- `workspaces`: **1**
- `messages_raw_jsonl_rows`: **734**
- `messages_deduplicated_rows`: **682**
- `messages_duplicate_snapshots_removed`: **52**
- `media_files_copied`: **39**
- `media_records_linked`: **26**
- `media_assets_unmapped`: **13**
- `media_refs_unlinked`: **2**
- `legacy_snapshot_users_recovered`: **1**
- `legacy_snapshot_conversations_recovered`: **1**
- `messages_without_conversation_record`: **53**
- `messages_without_sender_user_record`: **34**
- `media_owners_without_user_record`: **4**
- `empty_media_files_retained`: **3**

Beberapa percakapan dan akun tamu yang masih dirujuk oleh pesan tidak ada di ekspor utama. Satu percakapan dan satu profil yang memang tersedia di snapshot migrasi lama dipulihkan secara selektif hanya karena ID-nya cocok dengan pesan backup. Record lain yang tidak punya sumber asli tetap dibiarkan sebagai arsip pesan tanpa membuat profil/percakapan sintetis.

Pesan yang sama dapat muncul beberapa kali karena backup menyimpan snapshot setiap perubahan. Integrasi mempertahankan versi dengan `updatedAt` terbaru per ID pesan, agar hasil chat tidak tampil berulang.

## Media

Semua file media yang ada disalin tanpa mengubah bytes-nya, termasuk placeholder kosong 0-byte. Metadata file hanya dihubungkan ke pesan jika waktu file pada ZIP berdekatan maksimal 10 detik dengan waktu pesan dan jenis file cocok. Aset yang tidak memenuhi bukti tersebut tetap disimpan di `data/media/` dan dicatat di `data/restore-media-index.json`; tidak dipasangkan secara spekulatif. Referensi pesan yang tidak memiliki file pasangan tetap tercatat di database, tetapi file tersebut belum dapat ditampilkan sampai metadata/file yang benar tersedia.

## Keamanan dan cara menjalankan

- Jangan commit folder `backend/data/` ke repository publik. `.gitignore` sudah diperbarui untuk mengecualikan seluruh runtime data dan media.
- File `.env` dari arsip backup sengaja tidak dipindahkan. Gunakan `.env` aktif milik deployment saat ini; jangan mengganti JWT secret, password admin, SMTP, API key, TURN/LiveKit secret, atau kredensial Google dengan salinan lama dari backup.
- Pastikan `DB_DRIVER=json` dan `DATA_DIR=./data` untuk memakai file state hasil integrasi ini. Jika deployment memakai PostgreSQL, lakukan impor ke database staging yang kosong dengan prosedur PostgreSQL yang sesuai; jangan mengira menaruh file JSON otomatis mengganti state PostgreSQL yang sudah ada.
- Hentikan backend sebelum menyalin folder `backend/` ke server. Simpan backup data server saat ini terlebih dahulu, lalu mulai service kembali dan verifikasi login, chat, kontak, panggilan, serta media.
- Paket ini tidak mengubah database VPS secara langsung dan tidak merestart service.
