# Portal Resmi RW 18 SEJIWO — "Sedulur Sejiwo Guyub Rukun"

Website informasi publikasi kegiatan pembangunan, transparansi keuangan triwulan, peminjaman aset warga, dan program ketahanan pangan **RW 18 Perum BTU Blok GA, Kelurahan Madyopuro, Kecamatan Kedungkandang, Kota Malang**.

## Fitur Utama

- **Mode Tampilan Landscape & Portrait** — dapat diganti langsung dari bilah atas atau menu garis tiga.
- **Publikasi Kegiatan Pembangunan** — berita kegiatan dengan hingga 10 foto dokumentasi dan video YouTube (edit khusus Admin RW).
- **Informasi Keuangan Pembangunan RW** — pembukuan bulanan per Triwulan I–IV, grafik, rekap donasi 20%/20%/60%, dan ekspor PDF.
- **Peminjaman Aset RW** — kalender interaktif (Hijau = Disetujui, Kuning = Menunggu), pengajuan oleh 9 akun Admin RT (`RT 01`–`RT 09`), persetujuan Admin RW, dan tanda terima PDF bernomor otomatis.
- **Ketahanan Pangan** — rencana program peternakan ayam (`COMING SOON`).

## Cara Deploy Gratis ke GitHub Pages

1. Push proyek ini ke repository GitHub Anda (branch `main`) melalui menu **GitHub** di AI Studio.
2. Buka repository di GitHub, masuk ke **Settings → Pages**.
3. Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
4. Tunggu beberapa saat hingga workflow `Deploy Portal RW 18 SEJIWO ke GitHub Pages` selesai hijau.
5. Buka tautan website Anda (`https://<username>.github.io/<nama-repo>/`).

> **Catatan Penyimpanan Data (GitHub Pages):**
> Karena GitHub Pages bersifat statis (tanpa server backend), pada mode GitHub Pages perubahan data dan akun Admin RW/RT disimpan di browser lokal (`localStorage`) masing-masing perangkat. Untuk sinkronisasi lintas perangkat, gunakan fitur **Cadangan Cloud Firestore** di panel Admin RW atau jalankan server Node.js (`npm start`) pada layanan hosting backend.
