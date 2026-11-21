# 02: Verifikasi Proyek dan Keputusan

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Cache, pembaruan proyek/keputusan, pembuatan proyek, quotation, checklist, agenda, dan pemeriksaan kualitas telah memiliki snapshot atau penanganan konflik/idempotensi. Lengkapi skenario browser terisolasi yang masih tersisa.

## Pekerjaan

- [x] Gunakan dua sesi pada data terisolasi untuk mengubah status/detail proyek dan keputusan yang sama; pastikan sesi kedua mempertahankan input dan menampilkan versi terbaru.
- [ ] Verifikasi draft pembuatan proyek dan agenda saat navigasi berlangsung, termasuk hasil berhasil dan retry dengan request ID yang sama.
- [x] Verifikasi checklist task dan kualitas setelah simpan, navigasi, serta konflik status.
- [x] Periksa layout dan interaksi yang sudah teruji pada 1440 × 900 dan 390 × 844.
- [ ] Ukur request pertama, kunjungan ulang dalam 30 detik, setelah kedaluwarsa, dan setelah perubahan berhasil.

## Selesai jika

Dua perubahan bersamaan tidak saling menimpa, retry tidak menggandakan baris, snapshot yang ditampilkan hanya memuat data bisnis aktif, dan semua alur di atas memiliki hasil browser desktop/mobile yang tercatat.

## Catatan progres

- Dua tab mengedit proyek yang sama di branch Neon uji: penyunting pertama berhasil, sedangkan penyunting kedua mempertahankan draft dan melihat versi terbaru. Aksi “Muat versi terbaru” mempertahankan draft; setelah ditinjau, draft tersebut berhasil disimpan. Sudah diperiksa pada 1440 × 900 dan 390 × 844.
- Uji konflik ini menemukan dan memperbaiki peringatan quotation yang keliru pada proyek tanpa konflik quotation serta overflow mobile dari pesan status satu baris. Pada 390 × 844, lebar dokumen kembali sama dengan lebar konten 375 px.
- Pembuatan agenda fiktif pada branch uji langsung muncul di daftar setelah server mengonfirmasi; indikator simpan kembali siap tanpa menunggu route refresh. Perubahan status agenda ke Selesai juga terkonfirmasi. Data bertahan setelah reload. Sudah diperiksa pada desktop 1440 × 900 dan mobile 390 × 844 tanpa overflow.
- Dua tab mengubah keputusan yang sama: perubahan pertama ke Disetujui berhasil; penyunting lama tetap menyimpan pilihan Dibatalkan, melihat status terbaru, dan hanya dapat menyimpan setelah memuat versi baru. Pilihan tetap terjaga pada langkah pemulihan.
- Checklist kualitas kini menerima snapshot baris dari respons tersimpan, memperbarui hitungan langsung, dan mempertahankan pilihan status saat konflik dua tab. Screenshot mobile memastikan kontrol status terbaca dan tersusun vertikal.
- Checklist task kini mempertahankan seluruh field dan versi di memori sesi saat pengguna berpindah route. Draft kembali pada 1440 × 900 dan 390 × 844; submit sukses pada kedua ukuran dan indikator simpan kembali siap ketika server mengonfirmasi. Skenario submit lalu langsung berpindah halaman juga kembali dengan nilai task terbaru.
- Setelah review menemukan form versi lama bisa bertahan setelah “Muat task terbaru”, key komponen sekarang mencakup ID dan `updated_at` task. Uji dua tab di desktop dan mobile memastikan konflik menampilkan pemenang, tombol muat terbaru mempertahankan draft, dan penyimpanan ulang yang ditinjau berhasil. Konflik task yang sudah tidak tersedia tetap dikunci dan menyediakan tindakan memuat ulang checklist; baris sengaja tidak dihapus dari branch uji hanya untuk memicu kondisi ini.
- Pengujian desktop menemukan tombol simpan task bertumpuk dengan field tanggal di kartu dua kolom. `.task-row` kini menyusun tombol di bawah isi form; layout dicek ulang pada 1440 × 900 dan 390 × 844.
- Review lanjutan memperbaiki pemulihan task yang telah selesai agar reset kembali ke nilai dan versi server terbaru, serta mempertahankan peran PIC draft sebagai opsi sementara jika sudah tidak ada dalam pilihan terkini. Baris agenda dan kualitas memakai key stabil agar pilihan konflik tidak hilang saat route refresh; dropdown keputusan dikunci selama penyimpanan.
- Penggabungan status checklist kualitas kini memilih update lokal terkonfirmasi hanya bila timestamp-nya benar-benar lebih baru. Pembanding mempertahankan presisi pecahan detik dan diuji untuk timestamp sub-milidetik, offset zona waktu, serta nol pecahan.
- Review action menemukan pembuatan pemeriksaan kualitas selalu mengembalikan gagal karena readback tidak memilih kolom bisnis/proyek yang ikut dibandingkan. Aksi kini hanya memverifikasi kolom yang benar-benar dipilih; fixture tes memproyeksikan kolom sesuai query sehingga retry dan save berhasil diuji dengan respons nyata yang bentuknya akurat.
- Proyek pada akun lokal diperiksa secara read-only di browser pada 1440 × 900 dan 390 × 844. Bagian kualitas, agenda, dan task terbaca; lebar dokumen 1425 px di viewport desktop dan 375 px di viewport mobile, tanpa overflow horizontal. Tidak ada tombol simpan yang ditekan.
- Pada 2026-11-22, server production-backed lokal diperiksa read-only melalui rute Proyek → Keputusan → Proyek. Daftar 18 proyek tampil kembali tanpa pesan memuat; Keputusan menunjukkan empty state. Browser surface tidak menyediakan network/performance entries, sehingga tidak ada klaim angka request baru dari pass ini; pengukuran 30 detik tetap mengacu pada tes store deterministik dan pass terisolasi Pengeluaran/Laporan.
- Pada branch disposable `codex-stock-retry-20261121`, draft agenda pertama kini dipulihkan setelah Projects → detail proyek → kembali ke detail. Submit diikuti navigasi langsung menghasilkan satu baris agenda terkonfirmasi dan status “tersimpan saat berpindah halaman”. Diuji pada viewport browser 1265 × 714; mobile dan retry browser dengan request ID identik masih terbuka.
- `.env` lokal saat ini menunjuk ke branch `production`; URL proyek disposable dari sesi sebelumnya tidak tersedia (`Expected exactly one row`). Karena itu uji konflik atau pembuatan browser tidak dijalankan pada database ini; hasil dua-tab dari branch disposable tetap menjadi bukti konflik.
- Semua data browser di atas fiktif dan berada pada branch Neon disposable `codex-stock-retry-20261121` (berakhir 2026-11-22 16:00 UTC). Tidak ada penulisan ke production.
- Masih perlu uji pembuatan proyek dengan hasil sukses saat berpindah route, retry agenda memakai request ID yang sama, recovery saat refresh gagal, serta pengukuran request cache untuk route proyek/keputusan sesuai bagian Pekerjaan.
