# 03: Verifikasi Klien dan Bahan

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Klien dan Bahan menggunakan snapshot sesi, refresh latar, dan penyimpanan draft. Penyimpanan stok tetap memakai alur lama pada database yang belum memiliki migrasi pembelian idempoten.

## Pekerjaan

- Pada data terisolasi, simpan klien, SKU, dan kebutuhan bahan; pastikan hasil terkonfirmasi muncul di daftar dan cache diperbarui.
- Uji retry identik dan input berubah untuk setiap pembuatan, termasuk saat formulir ditinggalkan ketika simpan berjalan.
- Uji status kebutuhan bahan bersamaan, akses lintas bisnis, error refresh, dan tombol retry.
- Verifikasi dialog stok legacy dan mode pembelian dengan request ID pada aplikasi/database terisolasi yang memiliki migrasi.
- Periksa tampilan dan interaksi pada 1440 × 900 dan 390 × 844; catat jumlah request awal, revisit, kedaluwarsa, dan invalidasi.

## Selesai jika

Tidak ada duplikasi atau kebocoran bisnis, perubahan saldo/stok hanya muncul dari respons server yang dikonfirmasi, dan error serta retry bisa dipulihkan di desktop dan mobile.

## Catatan verifikasi (2026-11-21)

Formulir pembelian stok inline tampil pada branch Neon terisolasi yang memiliki fungsi migrasi idempoten. Desktop 1440 × 900 dan mobile 390 × 844 diperiksa; tidak ada overlay global atau overflow horizontal. Tidak ada pembelian stok uji dikirim. Pada branch yang sama dibuat satu klien fiktif tanpa data kontak; tombol menampilkan status simpan, navigasi saat simpan tetap selesai, dan klien terkonfirmasi muncul di daftar serta detail. Dua tab kemudian mengedit versi klien yang sama: simpan pertama berhasil, edit stale ditolak, draft tetap ada, dan nilai server ditampilkan. Aksi tinjau mempertahankan draft dan memberi status sebelum simpan ulang. Konflik diperiksa pada 1440 × 900 dan 390 × 844. Branch berakhir 2026-11-22 16:00 UTC; tidak ada penulisan ke produksi. Retry pembelian stok, invalidasi setelah simpan, dan pemulihan kegagalan browser masih perlu diverifikasi.

## Follow-up pembuatan bahan dan pembelian (2026-11-22)

Pada disposable branch yang sama, mode pembelian stok dengan request ID aktif berhasil digunakan. SKU fiktif `Muslin Mobile QA 20261122`, pembelian 2 meter dari `Supplier QA 20261122`, dan satu kebutuhan bahan proyek berhasil disimpan; daftar dan snapshot stok menampilkan nilai hasil server. Draft tanggal pada kebutuhan bahan dan pembelian stok dipulihkan setelah navigasi di mobile. Halaman Materials, termasuk kebutuhan, SKU, stok, dan pembelian, diperiksa pada 1440 × 900 dan 390 × 844; lebar dokumen terukur 1425 px dan 375 px, tanpa overlay global. Pembelian uji ini hanya ada di branch disposable; tidak ada pembelian stok production.

Follow-up 2026-11-22: tautan internal dari notifikasi penyimpanan profil ukuran sekarang memakai `AppLink`. Typecheck, lint, suite 144 tes, dan build lulus. Browser post-save untuk profil ukuran tetap menunggu sesi QA nonproduction; rute publik sudah dicek pada viewport desktop dan mobile tanpa overflow.
