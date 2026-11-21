# 09: Rollout Migrasi Pembelian Stok Idempoten

**Status:** ready-for-human

**Blocked by:** Persetujuan maintainer untuk menjalankan migrasi pada database produksi setelah branch staging dan prosedur rollback ditinjau.

`supabase/migrations/20261121010000_idempotent_stock_purchases.sql` menambahkan request ID transaksional, serialisasi retry, pemeriksaan konten, serta memperbaiki pemeriksaan owner untuk nonanggota. Pengujian staging dan branch sementara telah lulus, tetapi migrasi belum diterapkan pada produksi. UI memakai formulir aman hanya setelah endpoint mendeteksi fungsi migrasi; sebelum itu formulir lama tetap aktif.

## Pekerjaan

- Tinjau SQL, dampak lock/index, cabang target, prosedur pencadangan/pemulihan, dan jalur deploy aplikasi.
- Terapkan hanya pada branch database yang disetujui; jalankan verifikasi akses owner/nonowner, retry identik/berubah, saldo stok, dan dua permintaan bersamaan.
- Jalankan migration di produksi setelah persetujuan eksplisit dan prosedur pemulihan siap.
- Uji UI mode baru pada aplikasi nonproduksi di 1440 × 900 dan 390 × 844; pastikan pending lokal, retry aman, dan stok hanya berubah setelah konfirmasi server.

## Selesai jika

Migrasi terdaftar pada target yang disetujui, fungsi lama tetap kompatibel, verifikasi konkurensi lulus, dan formulir aman aktif serta lolos uji desktop/mobile.
