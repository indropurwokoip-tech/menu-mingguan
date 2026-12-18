# Menu Mingguan

🔗 **Live:** https://indropurwokoip-tech.github.io/menu-mingguan/

Aplikasi web statis untuk merencanakan menu makan seminggu dan otomatis mendapatkan daftar belanja. Tanpa akun, tanpa backend — semua data tersimpan di `localStorage` browser.

## Fitur

- **Resep** — tambah/ubah/hapus resep beserta bahan, porsi, dan tag. Sudah ada 14 resep contoh.
- **Menu Mingguan** — grid 7 hari × 3 makan (sarapan, siang, malam). Tombol **Acak Menu** memilih menu dengan aturan:
  - resep yang sama tidak dipilih lagi dalam *jeda ulang* hari (default 2 hari),
  - tag diseimbangkan (protein/sayur/cepat, dll.),
  - sarapan memprioritaskan resep bertag `sarapan`,
  - slot yang **dikunci** tidak diubah saat mengacak.
- **Daftar Belanja** — bahan dari menu minggu terpilih digabung otomatis, diskalakan ke porsi rumah tangga, dan dikelompokkan per kategori. Ada checklist, progress, dan tombol salin.
  - Konversi satuan otomatis hanya untuk `g`/`kg` dan `ml`/`l`; satuan lain digabung apa adanya.
- **Pengaturan** — makan per hari, porsi rumah tangga, jeda ulang resep, kembalikan resep contoh, hapus semua data.
- Tema gelap default, bisa diganti terang; navigasi minggu sebelumnya/berikutnya; responsif di ponsel.

## Menjalankan lokal

Proyek memakai ES module, jadi jalankan lewat server statis (bukan `file://`):

```bash
npm start
# atau
npx serve . -l 8080
```

Lalu buka `http://localhost:8080`.

## Menguji logika

```bash
npm test
```

## Struktur file

```
index.html      kerangka halaman + tab + panel pengaturan
styles.css      tema terang/gelap dan tata letak responsif
app.js          titik masuk, tab, tema, pengaturan, toast
storage.js      localStorage, default state, normalisasi resep
seed.js         14 resep contoh
recipes.js      CRUD resep + form modal
planner.js      tanggal minggu, generator acak, kunci slot, grid
shopping.js     agregasi bahan, kategori, checklist, salin teks
test/logic.test.mjs  uji unit Node untuk logika inti
```

## Deploy ke GitHub Pages

Setiap push ke branch `main` otomatis men-deploy situs lewat `.github/workflows/deploy.yml` (GitHub Actions). Deploy manual bisa lewat tab **Actions → Deploy to GitHub Pages → Run workflow**.

- URL: https://indropurwokoip-tech.github.io/menu-mingguan/
- Repo: https://github.com/indropurwokoip-tech/menu-mingguan
- Pages diatur ke **Source: GitHub Actions**.

## Catatan

- Data terikat pada browser/perangkat masing-masing (localStorage).
- Belum ada stok dapur, impor/ekspor, atau berbagi menu lewat URL — sengaja di luar MVP.
