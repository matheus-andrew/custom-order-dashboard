# 08: Verifikasi Isolasi Sesi dan Pemulihan

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Cache sesi sudah terikat ke profil dan bisnis, disimpan hanya di memori halaman, kedaluwarsa setelah 30 detik, dan mendengar notifikasi perubahan sesi lintas tab.

## Pekerjaan

- Uji pergantian bisnis/profil pada tab yang sama dan tab lain; pastikan snapshot lama segera dibuang.
- Uji logout/login, error jaringan saat refresh latar, retry, snapshot kedaluwarsa, dan invalidasi setelah mutasi.
- Pastikan data lama dapat dikenali sebagai stale tetapi tidak tertukar dengan snapshot bisnis baru.
- Bandingkan jumlah request browser dengan hasil deterministik `session-resources.test.ts` dan catat titik overlay lama serta status lokal baru.

## Selesai jika

Tidak ada data yang bocor lintas sesi, snapshot terakhir bertahan saat refresh gagal dengan pesan jelas, dan request ulang mengikuti batas 30 detik/invalidation.

## Catatan verifikasi navigasi (2026-11-22)

Pada branch disposable, navigasi cepat Pengeluaran → Laporan → Pengeluaran menghasilkan satu pembacaan API untuk setiap resource saat pertama kali dibuka, lalu tidak meminta ulang Pengeluaran ketika snapshot masih berumur kurang dari 30 detik. Provider sesi tetap mounted selama perpindahan route. Ini cocok dengan hasil tes request-count deterministik. Pergantian identitas/bisnis, logout/login, dan kegagalan refresh browser masih belum diuji.

## Coverage regresi cache (2026-11-22)

`src/lib/session-resources.test.ts` kini juga memastikan retry yang berhasil mengganti snapshot stale dan menghapus pesan error setelah refresh 503, respons dari request lama tidak dapat mengisi kembali cache setelah sesi dicabut, dan URL resource yang sama tetap terpisah antar business scope. Validasi lulus: `npm test` (38 file / 142 tes), `npm run lint`, dan `npm run typecheck`; `npm run build` juga lulus pada validasi penuh sebelumnya. Salinan aplikasi sementara yang diperiksa memakai branch `production`, sehingga tidak digunakan untuk uji tulis. Uji browser untuk pergantian sesi, logout/login, refresh gagal, dan retry tetap terbuka.
