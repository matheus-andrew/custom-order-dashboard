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

## Catatan verifikasi (2026-11-21)

Pada server lokal yang memakai branch production, dashboard dan laporan diperiksa secara read-only. Tab Kas & Bank, Kas Kecil, Cashflow, dan Pajak dapat dipilih pada 1440 × 900 dan 390 × 844. Laporan sempat menampilkan indikator pemuatan lalu merender snapshot owner; sidebar mobile membuka Menu Utama dan navigasi kembali ke Dasbor berhasil. Lebar dokumen desktop 1440/1440 px dan konten mobile 375/375 px; overlay global tidak muncul. Tidak ada mutasi akun yang dikirim. Masih perlu uji navigasi proyek lalu kembali, refresh setelah mutasi pada data terisolasi, staff, dan kegagalan refresh browser.
