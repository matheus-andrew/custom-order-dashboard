# 02: Verifikasi Proyek dan Keputusan

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Cache, pembaruan proyek/keputusan, pembuatan proyek, quotation, checklist, agenda, dan pemeriksaan kualitas telah memiliki snapshot atau penanganan konflik/idempotensi. Lengkapi skenario browser terisolasi yang masih tersisa.

## Pekerjaan

- Gunakan dua sesi pada data terisolasi untuk mengubah status/detail proyek dan keputusan yang sama. Pastikan sesi kedua mempertahankan input dan menampilkan versi terbaru.
- Verifikasi draft pembuatan proyek dan agenda saat navigasi berlangsung, termasuk hasil berhasil dan retry dengan request ID yang sama.
- Verifikasi checklist dan pemeriksaan kualitas setelah simpan, navigasi, dan konflik status.
- Periksa alur yang relevan pada 1440 × 900 dan 390 × 844; ukur request pertama, kunjungan ulang dalam 30 detik, setelah kedaluwarsa, dan setelah perubahan berhasil.

## Selesai jika

Dua perubahan bersamaan tidak saling menimpa, retry tidak menggandakan baris, snapshot yang ditampilkan hanya memuat data bisnis aktif, dan semua alur di atas memiliki hasil browser desktop/mobile yang tercatat.
