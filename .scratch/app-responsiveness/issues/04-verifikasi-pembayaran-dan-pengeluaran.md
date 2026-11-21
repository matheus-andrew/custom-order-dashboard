# 04: Verifikasi Pembayaran dan Pengeluaran

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Daftar pembayaran/pengeluaran, edit versi, dan pembuatan dengan request ID telah diimplementasikan. Sisa pekerjaan adalah skenario lost response dan aksi yang selesai setelah pengguna berpindah halaman.

## Pekerjaan

- [x] Di database terisolasi, simpan pembayaran dan pengeluaran lalu pastikan nilai terkonfirmasi muncul pada daftar, dashboard, dan laporan.
- Simulasikan respons hilang lalu retry dengan ID dan payload sama; pastikan satu transaksi. Pastikan payload berubah ditolak.
- Tinggalkan halaman ketika simpan sedang berlangsung, lalu kembali dan pastikan draft/status berhasil tetap terbaca.
- [x] Periksa edit bersamaan agar input sesi kedua dipertahankan bersama nilai terbaru dari server.
- [x] Verifikasi tampilan 1440 × 900 dan 390 × 844 serta request snapshot setelah mutasi.

## Selesai jika

Saldo, HPP, dan laba memakai angka server yang terkonfirmasi, retry tidak menggandakan transaksi, dan semua state konflik/error bisa ditinjau tanpa kehilangan input.

## Catatan verifikasi lanjutan (2026-11-22)

Pada branch Neon disposable `codex-stock-retry-20261121`, pembayaran dan pengeluaran sintetis muncul pada daftar; Dashboard dan Laporan menampilkan total server yang berubah setelah konfirmasi. Revisit Pengeluaran melalui Laporan dalam rentang 30 detik tidak membuat permintaan `/api/expenses` kedua. Tabel Pembayaran dan Pengeluaran dapat digulir horizontal pada 390 × 844 untuk mencapai kolom terakhir dan tautan edit; pada 1440 × 900 kolom tampil tanpa scroll internal. Simulasi respons hilang dan menyelesaikan save saat form sudah dilepas masih terbuka; tidak ada data produksi yang diubah.

### Audit sumber dan validasi ulang (2026-11-22)

Form pembuatan pembayaran/pengeluaran mempertahankan ID request dan payload saat aksi berjalan. Jika respons sukses kembali setelah form dilepas, komponen menyimpan status selesai pada draft sesi; jika respons ambigu, pesan pemulihan mempertahankan isian yang sama untuk retry. Aksi server memeriksa record terkonfirmasi pada ID dan bisnis yang sama sebelum menerima retry. Ini adalah bukti source saja dan belum menutup verifikasi browser untuk respons hilang atau navigasi saat submit. Validasi penuh pada worktree saat ini lulus: 39 file / 144 tes, lint, typecheck, dan build.
