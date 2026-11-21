# 07: Verifikasi Auth dan Onboarding

**Status:** ready-for-agent

**Blocked by:** Tidak ada.

Halaman sign-in, sign-up, reset password, verifikasi email, dan onboarding telah memakai status pada tombol tanpa overlay global. Pembuatan bisnis memakai transaksi atomik dengan request ID.

## Pekerjaan

- Pastikan state tombol saat submit dan error pada alur auth menggunakan penyedia/auth sandbox, tanpa mengirim email atau mengubah kredensial akun produksi.
- Uji create bisnis dengan request ID sama, payload berubah, serta rollback parsial di database terisolasi.
- Verifikasi halaman publik dan onboarding pada 1440 × 900 dan 390 × 844 dengan konten terukur dan tanpa overflow.
- Catat loader root selama navigasi lambat serta pastikan tidak mengunci halaman.

## Selesai jika

Submit memberi feedback lokal, retry onboarding tidak membuat bisnis ganda, dan navigasi publik tetap dapat digunakan saat rute memuat.
