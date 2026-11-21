# 04: Verifikasi Pembayaran dan Pengeluaran

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Daftar pembayaran/pengeluaran, edit versi, dan pembuatan dengan request ID telah diimplementasikan. Sisa pekerjaan adalah skenario lost response dan aksi yang selesai setelah pengguna berpindah halaman.

## Pekerjaan

- Di database terisolasi, simpan pembayaran dan pengeluaran lalu pastikan nilai terkonfirmasi muncul pada daftar, dashboard, dan laporan.
- Simulasikan respons hilang lalu retry dengan ID dan payload sama; pastikan satu transaksi. Pastikan payload berubah ditolak.
- Tinggalkan halaman ketika simpan sedang berlangsung, lalu kembali dan pastikan draft/status berhasil tetap terbaca.
- Periksa edit bersamaan agar input sesi kedua dipertahankan bersama nilai terbaru dari server.
- Verifikasi tampilan 1440 × 900 dan 390 × 844 serta request snapshot setelah mutasi.

## Selesai jika

Saldo, HPP, dan laba memakai angka server yang terkonfirmasi, retry tidak menggandakan transaksi, dan semua state konflik/error bisa ditinjau tanpa kehilangan input.
