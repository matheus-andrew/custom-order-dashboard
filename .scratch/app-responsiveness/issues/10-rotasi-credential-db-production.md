# 10: Rotasi Credential Database Production

**Status:** ready-for-human

**Blocked by:** Persetujuan maintainer untuk target production dan rotasi credential

Rotasi diperlukan karena nilai credential database pernah muncul pada output command lokal. Jangan menyalin atau mencatat nilai credential baru ke tiket, chat, atau commit.

## Inventaris terverifikasi

- `.env` lokal diabaikan Git dan berisi `DATABASE_URL` pooled serta `DATABASE_URL_UNPOOLED` direct untuk role owner, ditambah `LEDGER_DATABASE_URL` pooled untuk runtime aplikasi.
- Aplikasi membaca `LEDGER_DATABASE_URL`; beberapa skrip administrasi memakai `DATABASE_URL_UNPOOLED`, sedangkan migrasi menggunakan `LEDGER_MIGRATION_URL` dan `LEDGER_MIGRATION_HOST`.
- Project Vercel `custom-order-dashboard` memiliki variable bertipe sensitive bernama `LEDGER_DATABASE_URL` pada environment Production. Daftar dibaca tanpa meminta nilai terdekripsi.
- Audit ini tidak membaca, menyalin, memperbarui, atau mencabut nilai credential.

## Pekerjaan setelah persetujuan

- Pastikan credential mana yang pernah terpapar dan target branch production yang tepat tanpa mencetak nilainya kembali.
- Siapkan pengganti dengan privilege minimum. Perbarui consumer lokal dan Vercel Production dalam urutan yang mempertahankan akses aplikasi sampai koneksi baru terverifikasi.
- Deploy ulang bila konfigurasi Vercel berubah; verifikasi koneksi runtime dan pembacaan utama sebelum mencabut credential aplikasi lama.
- Jika password role owner ikut terpapar, perbarui URL owner pooled/direct yang dipakai lokal dan verifikasi akses admin baru sebelum menutup akses lama.
- Pastikan credential migration langsung tetap terpisah dari role runtime dan hanya tersedia saat operasi schema yang disetujui.

## Selesai jika

Credential lama yang terpapar sudah tidak berlaku, consumer lokal dan Production memakai nilai baru yang cocok dengan role-nya, dan verifikasi runtime berhasil tanpa nilai secret masuk ke log atau repository.
