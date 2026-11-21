# 01: Perluas responsivitas Kalender ke seluruh Project Ledger

**Status:** needs-triage

**Blocked by:** Tidak ada. Implementasi awal Kalender sudah selesai.

Pekerjaan lanjutan per alur dilacak pada tiket [02–09](.). Tiket ini menjadi kriteria penerimaan gabungan.

Gunakan hasil dari [ExecPlan Kalender](../../../.agent/plans/EXECPLAN_CALENDAR_RESPONSIVENESS.md) untuk mengurangi permintaan Neon dan loading yang mengunci layar di halaman lain. Mulai dari alur Proyek dan Keputusan, lalu lanjutkan ke Klien, Bahan & Stok, Pembayaran, Pengeluaran, Dashboard, Laporan, dan Pengaturan. Tinjau juga halaman login, onboarding, dan publik untuk menentukan apakah ada interaksi yang perlu diubah.

## Kriteria penerimaan

- [x] Inventarisasi halaman dan interaksi rutin. Ukur jumlah request serta titik munculnya overlay sebelum perubahan. Buat tiket implementasi per alur agar hasilnya bisa diverifikasi bertahap.
- [x] Terapkan filter, pengurutan, dan perubahan tampilan di browser jika data yang diperlukan sudah tersedia. Pertahankan URL yang bisa dibagikan pada filter yang sudah mendukungnya.
- [x] Tampilkan data sesi yang masih bisa dipakai segera dan segarkan di belakang layar bila sesuai. Untuk data yang belum tersedia, tempatkan indikator pada area yang menunggu data.
- [x] Gunakan progres pada tombol atau item untuk simpan rutin. Tampilkan perubahan operasional sementara hanya jika kegagalan dapat dipulihkan dan retry aman dari duplikasi.
- [x] Tampilkan perubahan saldo, stok, HPP, dan laba setelah konfirmasi server. Pertahankan otorisasi dan isolasi data bisnis pada setiap permintaan.
- [ ] Verifikasi alur yang diubah pada desktop dan mobile, termasuk respons lambat, kegagalan, retry, dan jumlah request setelah perubahan.

## Progress (2026-11-21)

Implementasi lintas halaman sudah tersedia dan tervalidasi otomatis. Cache sesi, refresh latar belakang, feedback lokal pada tombol, idempotensi retry, optimistic locking, dan nilai finansial/stok yang hanya diperbarui dari respons server telah diterapkan. Pengukuran request menunjukkan kunjungan ulang terkonfirmasi tidak meminta ulang data selama TTL; detailnya tercatat di ExecPlan.

Verifikasi browser lintas alur belum lengkap: beberapa kegagalan refresh, isolasi staff, dan alur yang memerlukan data terisolasi masih terbuka pada tiket 02–08. Tiket 09 juga menunggu keputusan rollout karena runner production akan menerapkan migrasi account deletion yang belum tercatat selain migrasi stok.

## Follow-up filter dan tampilan kalender (2026-11-21)

Kontrol filter yang tersedia di halaman data saat ini berada di Kalender. Dalam mode baca-saja pada desktop 1440 × 900, filter proyek `Konten Madeleine` dan PIC `Social Media Specialist` mengurangi jadwal November dari 43 menjadi 2. Setelah filter status `Planning` diterapkan, URL mempertahankan proyek, PIC, status, bulan, dan tanggal terpilih; memuat ulang URL memulihkan filter dan kedua jadwal. Urutan agenda tanggal yang dipilih mengikuti pengurutan lokal waktu lalu judul. Browser mobile 390 × 844 menunjukkan lebar konten 375 px tanpa overflow atau overlay. Data tetap hanya dibaca; tidak ada jadwal yang dibuat atau diubah.

## Follow-up smoke test lintas rute (2026-11-22)

Sebanyak 20 rute publik, onboarding, daftar, dan formulir pembuatan dibuka read-only pada 1440 × 900 dan 390 × 844. Semua rute menampilkan heading, lebar dokumen tidak melebihi lebar konten, tidak muncul overlay penuh, dan browser melaporkan nol warning/error. Tidak ada form yang dikirim. Ini menutup pemeriksaan render dan overflow dasar; tiket 02–08 tetap terbuka untuk skenario mutasi, koneksi lambat, konflik, retry, dan isolasi data, sedangkan rollout migrasi stok tetap berada di tiket 09.

## Follow-up navigasi pemulihan (2026-11-22)

Audit sumber menemukan lima tautan internal di pesan pemulihan proyek, onboarding bisnis, dan profil ukuran yang masih memuat ulang dokumen penuh. Semuanya kini memakai `AppLink` agar navigasi tetap di dalam App Router dan menampilkan indikator lokal. Typecheck, lint terarah, seluruh lint, 39 file / 144 tes, dan production build lulus. Browser read-only pada `/` dan `/signin` di 1440 × 900 serta 390 × 844 menunjukkan lebar dokumen sesuai viewport dan tanpa overlay global. State recovery yang memerlukan autentikasi tetap menunggu sesi QA nonproduction; tidak ada form atau data yang dikirim.

## Audit optimistic locking (2026-11-22)

Pencarian ulang seluruh sumber aplikasi menemukan 16 pemanggilan `.update(...)` langsung ke tabel; setiap query membatasi update dengan versi `updated_at` atau `xmin` pada baris yang sama. Tidak ditemukan direct update tanpa optimistic lock. Audit statis ini mendukung cakupan implementasi, sedangkan verifikasi konflik browser dua sesi tetap ditentukan per tiket.
