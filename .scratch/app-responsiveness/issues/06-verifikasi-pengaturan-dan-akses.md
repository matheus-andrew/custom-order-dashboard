# 06: Verifikasi Pengaturan dan Akses

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Pengaturan memakai snapshot dengan pemisahan owner/staff. Nama bisnis dan foto memakai versi baris; aksi staff memiliki feedback lokal.

## Pekerjaan

- Uji tambah dan hapus staff pada identitas nonproduksi, termasuk identitas belum terdaftar, retry, dan hasil ambigu.
- Uji simpan nama bisnis serta konflik unggah foto/nama dengan dua sesi; pastikan file atau teks yang dicoba tetap tersedia sampai ditinjau.
- Uji refresh gagal dan pembatasan kontrol hapus akun ketika data belum segar, tanpa menghapus akun produksi.
- Verifikasi tampilan 1440 × 900 dan 390 × 844 serta akses staff tidak mengambil data anggota/langganan owner.

## Selesai jika

Semua perubahan akses/profil memiliki konfirmasi server, konflik mempertahankan input, dan pengguna staff hanya melihat pengaturan yang berhak diakses.
