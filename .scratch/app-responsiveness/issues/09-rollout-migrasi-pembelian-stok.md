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

0. Sebelum DDL, cocokkan nama branch dan host direct connection, pastikan branch target mendukung instant restore dan history window-nya mencakup waktu sebelum migrasi. Catat waktu UTC tepat sebelum eksekusi dan gunakan Time Travel Assist untuk memeriksa titik pemulihan. Prosedur Neon ini hanya tersedia untuk root branch; lihat [Neon Instant restore](https://neon.com/docs/postgres/backup-restore/branch-restore).
1. Pertahankan migrasi account deletion di luar rollout ini kecuali maintainer secara terpisah menyetujuinya. `scripts/apply-stock-idempotency-migration.mjs` menyediakan jalur terarah untuk migrasi stok; jalankan tanpa argumen untuk preflight read-only.
2. Setelah database target dan koneksi langsung disetujui, jalankan skrip terarah dengan `--apply`. Skrip mengunci migrasi, memeriksa prasyarat Neon, menjalankan satu file SQL, memeriksa registry/RPC/kolom/indeks sebelum commit, lalu mencatat migrasi. Kegagalan sebelum commit me-rollback seluruh perubahan. Jangan membuat pembelian uji di production.
3. Jika versi aplikasi bermasalah setelah commit, rollback deployment aplikasi. Biarkan kolom, indeks, dan RPC aditif tetap terpasang agar request ID pembelian yang sudah tercatat tidak hilang. Jangan menghapus objek tersebut sebagai rollback rutin; penghapusan perlu migrasi terpisah setelah dipastikan tidak ada request yang bergantung padanya.
4. Jika database perlu dipulihkan, gunakan Time Travel Assist untuk memilih titik sebelum migrasi. Sebelum restore, hentikan write dan buat daftar write yang sudah dikonfirmasi setelah waktu tersebut. Neon instant restore mengganti seluruh data dan schema pada branch, mencakup semua database, dan mengecualikan perubahan sesudah titik tersebut; Neon membuat branch backup otomatis sebelum restore. Setelah restore, bandingkan branch backup dengan branch hasil restore, lalu buat ledger rekonsiliasi memakai ID/request ID asli untuk setiap record yang hilang. Uji pemutaran ulang di branch terisolasi dan verifikasi pembelian stok, saldo, pembayaran, pengeluaran, serta ringkasan finansial sebelum mengaktifkan write kembali. Jika write tidak bisa dikenali atau replay aman belum terbukti, jangan restore; gunakan rollback aplikasi untuk migrasi aditif.
5. Jalankan skrip retry dan konkurensi hanya pada staging atau branch sementara. Kedua skrip membuat transaksi uji; skrip konkurensi menyimpan baris uji di branch-nya.

**Status tetap `ready-for-human`:** jalur terarah untuk migrasi stok sudah tersedia. Perlu persetujuan maintainer atas database target dan pelaksanaan DDL production, kemudian verifikasi formulir aman pada app/database terisolasi. Tidak ada migrasi production yang dijalankan.

## Comments

### 2026-11-22 — Jalur migrasi terarah

`scripts/apply-stock-idempotency-migration.mjs` menyediakan jalur sempit setelah review SQL menemukan migrasi account deletion terpisah masih pending. Tanpa argumen, skrip hanya menjalankan preflight dalam transaksi read-only. Setelah target disetujui, `--apply` menjalankan satu migrasi stok dengan advisory lock, memeriksa prasyarat Neon, dan memverifikasi fungsi, indeks, kolom, serta catatan registry sebelum commit. Node syntax check, targeted/repository ESLint, typecheck, `npm test` (39 file / 144 tes), dan `npm run build` lulus. Skrip belum dijalankan terhadap database; target production dan uji form hasil migrasi tetap menunggu persetujuan dan app/database terisolasi.

### 2026-11-22 — PITR reconciliation

Recovery notes now require pausing writes, comparing the preserved branch with the restored state, building a replay ledger from stable IDs, testing replay in isolation, and reconciling stock and financial totals before writes resume. If safe replay cannot be shown, keep the additive migration and roll back the app instead.

### 2026-11-22 — Final review

Standards and Spec review found no remaining issues in the targeted migration implementation or its runbook. The final helper refactor passed Node syntax check and targeted ESLint; the complete validation suite had passed immediately before that small refactor. No database was contacted. Production DDL and migrated-form browser verification remain human-gated.

### 2026-11-22 — Preflight branch disposable

Runner mode read-only dijalankan tanpa `--apply` terhadap `codex-stock-retry-20261121` dengan koneksi langsung ke endpoint branch terverifikasi. Runner berhenti karena objek retry stok ada tanpa baris migrasi yang sesuai di registry. Query katalog dalam transaksi `READ ONLY` memastikan kolom request ID, unique index parsial, fungsi retry, dan fungsi owner-check tersedia; fungsi lama dan baru hanya dapat dipanggil oleh `ledger_runtime`, bukan `PUBLIC`. Definisi objek cocok dengan migrasi yang ditinjau, tetapi provenance dan registry branch tetap perlu direkonsiliasi. Tidak ada perubahan schema, registry, data, atau production.

### 2026-11-22 — Preflight branch staging

Mode default read-only juga dijalankan terhadap branch `ledger-migration-staging`. Preflight lulus: prasyarat runner tersedia dan fitur retry stok belum terpasang, sehingga target memenuhi kondisi awal untuk migrasi terarah. Transaksi hanya membaca katalog lalu rollback/commit tanpa DDL atau perubahan data. Lolos preflight bukan persetujuan untuk `--apply`; target dan aksi DDL tetap membutuhkan persetujuan maintainer.

### 2026-11-22 — Explicit SSL verification

Preflight runner kini mengatur `sslmode=verify-full` sebelum membuat koneksi PostgreSQL. Perubahan ini menutup warning deprecation dari mode default Neon CLI tanpa melemahkan validasi host atau guard read-only. Syntax check, targeted ESLint, suite 39 file / 144 tes, lint, typecheck, build, Standards/Spec review, dan preflight read-only staging lulus. Tidak ada DDL atau perubahan database.

### Klarifikasi verifikasi formulir (2026-11-22)

Catatan Final review di atas dibuat sebelum follow-up ticket 03. Alur pembelian dengan request ID sudah berhasil diverifikasi pada branch disposable di 1440 × 900 dan 390 × 844. Bukti UI tersebut tidak menggantikan bukti migrasi runner karena registry branch masih tidak konsisten; preflight bersih staging lulus, tetapi `--apply` tetap menunggu persetujuan target.

### 2026-11-22 — Registry staging branch

Query `READ ONLY` pada `ledger-migration-staging` menemukan 11 migrasi tercatat. Migrasi account deletion sudah ada; migrasi idempotensi pembelian stok belum ada. Bersama preflight yang lulus, ini menunjukkan runner terarah dapat menjaga scope stok pada branch tersebut tanpa menjalankan runner umum. Tidak ada DDL atau perubahan registry; branch dan aksi `--apply` tetap perlu persetujuan eksplisit.

### 2026-11-22 — Guard form legacy

Audit sumber menemukan submit pembelian stok adalah satu-satunya `ActionForm` yang masih memakai overlay penuh; kondisi ini hanya aktif ketika endpoint retry idempoten belum tersedia. Mode dengan request ID sudah memakai feedback lokal. Guard legacy tetap diperlukan karena fungsi lama tidak mengenali ID retry, sehingga navigasi saat transaksi ambigu dapat membuat pengguna mengulang dan menambah pembelian kedua. Hilangkan guard hanya setelah migrasi disetujui, diterapkan pada target terverifikasi, dan mode baru diperiksa di app/database nonproduction.
