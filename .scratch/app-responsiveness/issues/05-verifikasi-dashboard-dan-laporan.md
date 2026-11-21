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

## Catatan verifikasi awal (2026-11-21)

Pada server lokal yang memakai branch production, dashboard dan laporan diperiksa secara read-only. Tab Kas & Bank, Kas Kecil, Cashflow, dan Pajak dapat dipilih pada 1440 × 900 dan 390 × 844. Laporan sempat menampilkan indikator pemuatan lalu merender snapshot owner; sidebar mobile membuka Menu Utama dan navigasi kembali ke Dasbor berhasil. Lebar dokumen desktop 1440/1440 px dan konten mobile 375/375 px; overlay global tidak muncul. Tidak ada mutasi akun yang dikirim. Navigasi proyek lalu kembali kemudian diverifikasi pada follow-up di bawah.

## Follow-up browser dan tampilan (2026-11-21)

Jalur laporan → proyek → kembali ke laporan diperiksa dalam mode baca-saja pada 1440 × 900 dan 390 × 844. Snapshot laporan tetap tampil setelah kembali, overlay global tidak muncul, dan lebar konten terukur 1425/1440 px pada desktop serta 375/390 px pada mobile. Pemeriksaan menemukan nilai `Rp 15.000.000` terpecah sehingga digit terakhir berdiri sendiri di kartu KPI desktop. Nilai biasa kini tetap satu baris; nilai yang lebih panjang dapat membungkus di pemisah ribuan. Kartu serta halaman laporan diperiksa ulang pada kedua viewport. Titik bungkus untuk nilai panjang diperiksa dari markup, tetapi tidak divisualisasikan dengan data laporan yang lebih besar. Tidak ada transaksi atau mutasi akun yang dikirim. Tes 36 file / 133 kasus, lint, typecheck, build, dan review standar/spec lulus.

Masih terbuka: verifikasi staff di browser, refresh setelah mutasi finansial terisolasi, kegagalan refresh browser, dan jumlah request pada kunjungan awal/revisit/kedaluwarsa/invalidasi.
