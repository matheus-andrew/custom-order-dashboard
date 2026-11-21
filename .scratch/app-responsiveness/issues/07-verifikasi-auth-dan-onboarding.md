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

## Follow-up audit rute read-only (2026-11-22)

Rute `/`, `/signin`, `/signup`, `/reset-password`, `/check-email` dengan alamat dummy, dan `/onboarding` dirender pada 1440 × 900 serta 390 × 844. Semua heading tampil, lebar halaman sama dengan lebar konten, dan tidak terlihat overlay penuh. Tidak ada form yang dikirim atau email/kredensial yang diubah. Verifikasi layout dasar selesai; state tombol saat submit dan retry bisnis tetap memerlukan auth/database sandbox terisolasi.

## Pemeriksaan terisolasi lanjutan (2026-11-22)

Server lokal port 3003 memakai `LEDGER_DATABASE_URL` process-only ke branch disposable melalui role runtime terbatas. `/` dan `/signin` kembali ter-render pada 1440 × 900 dan 390 × 844; lebar dokumen sama dengan viewport dan tidak ada overlay pending. Tab browser dalam keadaan signed out, jadi submit auth dan retry onboarding tidak diuji. Tidak ada kredensial yang dimasukkan atau penulisan database.

Follow-up 2026-11-22: tautan pada pesan penyelesaian onboarding bisnis kini memakai `AppLink` untuk navigasi client-side ke kalender. Browser saat ini tetap signed out, sehingga state selesai setelah submit bisnis tidak dapat dibuka untuk verifikasi visual.
