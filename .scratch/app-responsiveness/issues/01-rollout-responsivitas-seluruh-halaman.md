# 01: Perluas responsivitas Kalender ke seluruh Project Ledger

**Status:** needs-triage

**Blocked by:** Tidak ada. Implementasi awal Kalender sudah selesai.

Pekerjaan lanjutan per alur dilacak pada tiket [02–09](.). Tiket ini menjadi kriteria penerimaan gabungan.

Gunakan hasil dari [ExecPlan Kalender](../../../.agent/plans/EXECPLAN_CALENDAR_RESPONSIVENESS.md) untuk mengurangi permintaan Neon dan loading yang mengunci layar di halaman lain. Mulai dari alur Proyek dan Keputusan, lalu lanjutkan ke Klien, Bahan & Stok, Pembayaran, Pengeluaran, Dashboard, Laporan, dan Pengaturan. Tinjau juga halaman login, onboarding, dan publik untuk menentukan apakah ada interaksi yang perlu diubah.

## Kriteria penerimaan

- [ ] Inventarisasi halaman dan interaksi rutin. Ukur jumlah request serta titik munculnya overlay sebelum perubahan. Buat tiket implementasi per alur agar hasilnya bisa diverifikasi bertahap.
- [ ] Terapkan filter, pengurutan, dan perubahan tampilan di browser jika data yang diperlukan sudah tersedia. Pertahankan URL yang bisa dibagikan pada filter yang sudah mendukungnya.
- [ ] Tampilkan data sesi yang masih bisa dipakai segera dan segarkan di belakang layar bila sesuai. Untuk data yang belum tersedia, tempatkan indikator pada area yang menunggu data.
- [ ] Gunakan progres pada tombol atau item untuk simpan rutin. Tampilkan perubahan operasional sementara hanya jika kegagalan dapat dipulihkan dan retry aman dari duplikasi.
- [ ] Tampilkan perubahan saldo, stok, HPP, dan laba setelah konfirmasi server. Pertahankan otorisasi dan isolasi data bisnis pada setiap permintaan.
- [ ] Verifikasi alur yang diubah pada desktop dan mobile, termasuk respons lambat, kegagalan, retry, dan jumlah request setelah perubahan.
