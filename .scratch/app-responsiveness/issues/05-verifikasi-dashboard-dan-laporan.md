# 05: Verifikasi Dashboard dan Laporan

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Dashboard dan laporan memakai snapshot server khusus owner serta cache sesi. Lengkapi verifikasi akses staff, refresh nilai finansial, dan penanganan kegagalan.

## Pekerjaan

- Pastikan akun staff tidak menerima snapshot finansial owner dan diarahkan ke Proyek.
- Pada data terisolasi, ubah pembayaran/pengeluaran lalu pastikan dashboard dan laporan menyegarkan nilai server.
- Simulasikan kegagalan refresh setelah snapshot tersedia; pertahankan data terakhir dan tampilkan status/retry.
- Periksa tab dashboard, navigasi proyek lalu kembali, laporan, dan overflow pada 1440 × 900 serta 390 × 844.
- Catat jumlah request saat buka awal, revisit cepat, snapshot kedaluwarsa, dan invalidasi.

## Selesai jika

Data finansial tidak pernah tampil kepada staff, total tetap server-authoritative, dan refresh gagal tidak menghapus snapshot berguna.
