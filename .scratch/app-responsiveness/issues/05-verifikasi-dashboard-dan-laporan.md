# 05: Verifikasi Dashboard dan Laporan

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Dashboard dan laporan memakai snapshot server khusus owner serta cache sesi. Lengkapi verifikasi akses staff, refresh nilai finansial, dan penanganan kegagalan.

## Pekerjaan

- [x] (2026-11-22) Pastikan akun staff tidak menerima snapshot finansial owner dan diarahkan ke Proyek.
- [x] Pada data terisolasi, ubah pembayaran/pengeluaran lalu pastikan dashboard dan laporan menyegarkan nilai server.
- Simulasikan kegagalan refresh setelah snapshot tersedia; pertahankan data terakhir dan tampilkan status/retry.
- Periksa tab dashboard, navigasi proyek lalu kembali, laporan, dan overflow pada 1440 × 900 serta 390 × 844.
- Catat jumlah request saat buka awal, revisit cepat, snapshot kedaluwarsa, dan invalidasi.

## Selesai jika

Data finansial tidak pernah tampil kepada staff, total tetap server-authoritative, dan refresh gagal tidak menghapus snapshot berguna.

## Catatan verifikasi awal (2026-11-21)

Pada server lokal yang memakai branch production, dashboard dan laporan diperiksa secara read-only. Tab Kas & Bank, Kas Kecil, Cashflow, dan Pajak dapat dipilih pada 1440 × 900 dan 390 × 844. Laporan sempat menampilkan indikator pemuatan lalu merender snapshot owner; sidebar mobile membuka Menu Utama dan navigasi kembali ke Dasbor berhasil. Lebar dokumen desktop 1440/1440 px dan konten mobile 375/375 px; overlay global tidak muncul. Tidak ada mutasi akun yang dikirim. Navigasi proyek lalu kembali kemudian diverifikasi pada follow-up di bawah.

## Follow-up browser dan tampilan (2026-11-21)

Jalur laporan → proyek → kembali ke laporan diperiksa dalam mode baca-saja pada 1440 × 900 dan 390 × 844. Snapshot laporan tetap tampil setelah kembali, overlay global tidak muncul, dan lebar konten terukur 1425/1440 px pada desktop serta 375/390 px pada mobile. Pemeriksaan menemukan nilai `Rp 15.000.000` terpecah sehingga digit terakhir berdiri sendiri di kartu KPI desktop. Nilai biasa kini tetap satu baris; nilai yang lebih panjang dapat membungkus di pemisah ribuan. Kartu serta halaman laporan diperiksa ulang pada kedua viewport. Titik bungkus untuk nilai panjang diperiksa dari markup, tetapi tidak divisualisasikan dengan data laporan yang lebih besar. Tidak ada transaksi atau mutasi akun yang dikirim. Tes 36 file / 133 kasus, lint, typecheck, build, dan review standar/spec lulus.

Masih terbuka: verifikasi staff di browser dan kegagalan refresh setelah data pernah tampil. Pengujian jumlah request dan refresh sesudah mutasi finansial dicatat pada follow-up berikut.

## Follow-up data dan cache (2026-11-22)

Pada branch Neon disposable `codex-stock-retry-20261121`, pembayaran dan pengeluaran sintetis dikonfirmasi pada Dashboard dan Laporan: kartu kas masuk menjadi Rp 59.877 dan biaya menjadi Rp 74.643. Navigasi dalam 30 detik dari Pengeluaran ke Laporan lalu kembali menghasilkan satu request API per resource yang pertama kali dikunjungi dan nol request kedua untuk snapshot Pengeluaran yang masih segar. Ini sesuai dengan tes request-count deterministik pada store sesi. Staff snapshot/redirect dan kegagalan refresh setelah data pernah tampil masih perlu verifikasi terisolasi.

## Verifikasi staff browser (2026-11-22)

Pada branch disposable yang sama, membership owner tunggal untuk bisnis aktif sementara diubah menjadi staff dengan koneksi langsung yang dibatasi ke hostname branch. Akses browser ke `/dashboard` dan `/reports` dialihkan ke `/projects`; menu staff tidak menampilkan Dasbor atau Laporan, dan log aplikasi tidak menunjukkan pembacaan `/api/dashboard` atau `/api/reports` selama sesi staff. Halaman Pengaturan hanya menampilkan pengaturan nama akun; data anggota dan langganan owner tidak muncul. Tes endpoint Dashboard/Reports sudah mencakup penolakan staff. Role dikembalikan ke owner dalam transaksi terpisah dan diverifikasi; navigasi owner kembali tersedia dan endpoint snapshot Dashboard merespons 200. Tidak ada perubahan production. Kegagalan refresh setelah snapshot dan ukuran viewport khusus untuk alur staff masih belum diverifikasi.

Pengecekan API dan snapshot setelah pemulihan role: `npx vitest run src/app/api/dashboard/route.test.ts src/app/api/reports/route.test.ts src/app/api/settings/route.test.ts src/lib/settings/snapshot.test.ts` lulus (4 file / 7 tes), mencakup penolakan staff pada Dashboard/Reports dan penghilangan data anggota/langganan owner dari snapshot Settings staff.
