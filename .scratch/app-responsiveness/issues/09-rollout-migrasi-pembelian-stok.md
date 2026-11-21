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

## Review dan preflight (2026-11-21)

- SQL yang ditinjau menambahkan kolom `request_id` nullable dan partial unique index; baris pembelian lama tidak diubah. RPC baru menyerialisasi request ID dengan advisory transaction lock, memeriksa payload retry, lalu memanggil fungsi pembelian lama dalam transaksi yang sama. Pemeriksaan owner untuk nonanggota berubah dari `NULL` menjadi `false`.
- Target production diverifikasi melalui koneksi langsung dalam transaksi `READ ONLY`: registry migrasi tersedia, migrasi stok belum tercatat, kolom `request_id`, fungsi, dan indeks baru belum ada, dan tabel pembelian berukuran sekitar 64 KiB (perkiraan jumlah baris belum dianalisis). Tidak ada DDL atau transaksi aplikasi yang dikirim.
- Registry production baru mencatat 10 dari 12 file migrasi repository. `20261120010000_add_account_deletion.sql` dan migrasi stok sama-sama belum tercatat; tabel, fungsi, dan trigger account deletion juga belum ada. Runner `scripts/migrate-neon-schema.mjs` menerapkan semua file yang belum tercatat secara berurutan, sehingga menjalankannya akan turut memasang perubahan account deletion yang berada di luar scope rollout stok.
- Environment lokal tidak menyediakan `LEDGER_MIGRATION_URL` dan `LEDGER_MIGRATION_HOST` yang diwajibkan runner. Jangan mengganti guard tersebut dengan URL pooled aplikasi. Gunakan koneksi migrasi langsung yang diberikan secara eksplisit untuk target yang disetujui.
- Staging telah menguji retry identik/berubah, saldo stok, dan penolakan nonowner. Branch sementara telah menguji dua transaksi bersamaan yang menghasilkan satu pembelian. Formulir aman baru diperiksa tampilannya pada 1440 × 900 dan 390 × 844; submit sukses dan retry browser belum diuji.

## Prosedur rollout dan pemulihan

1. Pertahankan migrasi account deletion di luar rollout ini kecuali maintainer secara terpisah menyetujui perubahan tersebut. Sebelum production, pilih cara migrasi yang hanya menjalankan migrasi stok atau tinjau dan setujui kedua migrasi tertunda secara eksplisit.
2. Setelah target dan koneksi langsung disetujui, migrator menjalankan DDL dan mencatat migrasi di dalam transaksi. Kegagalan sebelum commit me-rollback seluruh perubahan. Periksa registry, RPC, kolom, dan indeks sesudah commit tanpa membuat pembelian uji di production.
3. Jika versi aplikasi bermasalah setelah commit, rollback deployment aplikasi. Biarkan kolom, indeks, dan RPC aditif tetap terpasang agar request ID pembelian yang sudah tercatat tidak hilang. Jangan menghapus objek tersebut sebagai rollback rutin; penghapusan perlu migrasi terpisah setelah dipastikan tidak ada request yang bergantung padanya.
4. Jalankan skrip retry dan konkurensi hanya pada staging atau branch sementara. Kedua skrip membuat transaksi uji; skrip konkurensi menyimpan baris uji di branch-nya.

**Status tetap `ready-for-human`:** perlu keputusan maintainer apakah hanya migrasi stok yang akan di-rollout melalui jalur terarah atau kedua migrasi tertunda akan disetujui. Tidak ada migrasi production yang dijalankan.
