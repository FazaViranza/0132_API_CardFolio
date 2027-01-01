# CardFolio API

Backend aplikasi [CardFolio Android](https://github.com/FazaViranza/0132_CardFolio) untuk mencatat koleksi kartu Pokémon TCG fisik. Proyek akhir Pengembangan Aplikasi Mobile, Nofila Faza Viranza (0132). Acuan fitur adalah CARDFOLIO-SRS-v0.1, 29 November 2026.

## 1. Menjalankan API lokal

Gunakan Node.js 20+ dan Docker Compose. Jalankan dari root repository API.

```sh
node setup.mjs
docker compose up --build -d
docker compose logs -f api
```

Buka [health check](http://localhost:4000/health). Skrip setup membuat `.env` lokal dan mempertahankan konfigurasi yang sudah ada. Jangan mengunggah file ini. Untuk menghentikan layanan tanpa menghapus volume data, gunakan `docker compose down`.

Jika sebelumnya menjalankan Compose dari folder lama, gunakan nama proyek Compose dan file `.env` yang sama untuk mengakses volume lama. Lihat [panduan deployment](DEPLOYMENT.md) untuk konfigurasi PostgreSQL dan HTTPS.

## 2. Status fitur dan endpoint

Path berikut memakai awalan `/api`. Endpoint pribadi memakai header `Authorization: Bearer <accessToken>`.

| Modul SRS | Implementasi | Status |
| --- | --- | --- |
| AUTH | POST `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` dan GET `/auth/me` | JWT, rotasi dan pencabutan refresh token tersedia |
| CAT dan DET | GET `/cards`, GET `/cards/:id` | Pencarian dan filter melalui `search`, `expansion`, `rarity`, `category` |
| COL dan WIS | GET `/collection` atau `/wishlist`, POST, PATCH (catatan) dan DELETE dengan tambahan `/:cardId` | Data dipisahkan per akun. Penambahan ke Collection menghapus entri Wishlist dalam transaksi yang sama |
| DASH | GET `/dashboard` | Jumlah koleksi, wishlist, ekspansi dan kartu terbaru |
| PRO | GET dan PATCH `/profile` | Pengguna dapat mengubah nama |
| Expansions | GET dan POST `/admin/expansions`, PUT dan DELETE `/admin/expansions/:code` | Admin, pencarian melalui parameter search |
| Admin | POST `/admin/cards`, PUT dan DELETE `/admin/cards/:id` | Hak akses admin diperiksa di server |

Skema [PostgreSQL](sql/schema.sql) memuat pengguna, kartu, relasi koleksi, relasi wishlist dan refresh token. Tabel expansions menyimpan 34 kode untuk 27 nama ekspansi termasuk subset. Foreign key komposit memastikan kode dan nama pada kartu sesuai dengan tabel tersebut. Seeder menggabungkan [Delta Reign](data/delta-reign.json) dan [ekspansi lainnya](data/sets/expansions.tsv). Katalog berisi 5.447 kartu dari 27 ekspansi.

### Batas akses dan sesi

Katalog dapat dibaca publik. Registrasi membuat akun kolektor. Server menentukan pemilik Collection dan Wishlist dari identitas pengguna pada JWT yang tervalidasi. Perubahan katalog hanya tersedia bagi admin. Klien yang memegang token sah dapat memakai izin akun itu dari luar aplikasi. CORS mengatur browser dan tidak membuktikan identitas APK.

Saat menerima permintaan pribadi, server memeriksa tanda tangan HS256, penerbit, audiens, jenis token, masa berlaku, sesi aktif dan kesesuaian role dengan PostgreSQL. Refresh mengganti pasangan token. Setelah logout berhasil di server, pasangan token sesi itu ditolak. Logout biasa tidak mencabut sesi lain. Pemakaian ulang refresh token yang sudah dicabut memicu pencabutan seluruh sesi pengguna. Access token lama tanpa ID sesi perlu diperbarui saat pertama kali digunakan.

DELETE pada daftar pribadi hanya menghapus baris yang cocok dengan user_id dan card_id. Menghapus ulang entri yang sudah tidak ada tetap mengembalikan sukses. Saat kartu masuk koleksi, transaksi menghapus entri wishlist pemilik yang sama dan memindahkan catatannya.

## 3. Pengujian

Untuk menjalankan [tes API](test/api.mjs), gunakan database PostgreSQL khusus pengujian. Siapkan variabel lingkungan `DATABASE_URL`, `JWT_ACCESS_SECRET` dan `JWT_REFRESH_SECRET` pada shell. Jalankan perintah berikut di Bash.

```sh
npm ci
psql "$DATABASE_URL" -f sql/schema.sql
npm run seed
CARDFOLIO_TEST_DB=yes node test/api.mjs
```

Tes menjalankan server di port 14611 dan membuat dua akun sementara. Pengujian lokal tanggal 25 Desember 2026 lulus, termasuk isolasi akun, pemindahan wishlist, rotasi token dan logout. API produksi di [Vercel](https://cardfolio-api-0132.vercel.app/health) memakai PostgreSQL Supabase. Saat deployment, isi 5.447 kartu cocok dengan database lokal. Dua emulator berhasil bertukar data melalui HTTPS setelah login atau penyegaran.

### Uji bersama Android

Jalankan [run-p3.ps1](https://github.com/FazaViranza/0132_CardFolio/blob/master/run-p3.ps1) dari repo Android dengan dua emulator. [Runner backend](test/android.mjs) memerlukan Node.js 20+, dependensi dari npm ci, DATABASE_URL lokal dengan izin membuat database, dua secret JWT khusus pengujian dan port 14611 serta 14613 yang bebas. Gunakan .env lokal dan pastikan VERCEL tidak disetel.

Runner membuat database sementara, mengisi katalog, menjalankan tes API, lalu menguji admin, sinkronisasi A–B–A–B dan registrasi sampai login ulang. Server uji memakai access token lima detik agar pembaruan sesi dapat diuji. Setelah memeriksa jumlah kartu, runner membersihkan database uji. Saved Filters tersimpan di Android dan tidak memiliki endpoint server.

## 4. Progres mingguan

Hingga 25 Desember 2026, kode API dikembangkan di [folder backend lama](https://github.com/FazaViranza/0132_CardFolio/tree/a66f90a062dae84134bda2ff8ff4aae2780af0e2/backend). Tautan sebelum pemisahan mengarah ke commit asli di repository mobile. Commit migrasi mencatat pemindahan file, bukan pengembangan ulang fitur.

Rentang pertemuan berikut merupakan pengelompokan kalender Senin–Minggu dalam WIB, dengan batas pengumpulan 30 Desember. Tanggal commit menjadi bukti aktivitas Git yang tersedia.

| Pertemuan | Periode 2026 | Bukti pekerjaan API |
| --- | --- | --- |
| 9 | 9–15 Nov | Belum ditemukan commit API di riwayat master. Pengembangan katalog lokal dimulai 12 Nov di Android. |
| 10 | 16–22 Nov | Tidak ditemukan commit API pada periode ini. |
| 11 | 23–29 Nov | 29 Nov · Skema PostgreSQL, autentikasi dan endpoint awal masuk ke master melalui [f7928c5](https://github.com/FazaViranza/0132_CardFolio/commit/f7928c51dd45699a2e478fa85df589e3f5ed23c7). |
| 12 | 30 Nov–6 Des | Tidak ditemukan commit API pada periode ini. |
| 13 | 7–13 Des | Tidak ditemukan commit API pada periode ini. |
| 14 | 14–20 Des | Tidak ditemukan commit API pada periode ini. |
| 15 | 21–27 Des | 22 Des · Konfigurasi dan tes integrasi [cba818d](https://github.com/FazaViranza/0132_CardFolio/commit/cba818d33cd4f20603687b7c69b70b16f82c1c4a). 24 Des · Seeder 5.447 kartu [afaf3cb](https://github.com/FazaViranza/0132_CardFolio/commit/afaf3cb9ba21674bd7159e8a866a6c8c877d2cb9). 25 Des · Transaksi wishlist [0d17ee1](https://github.com/FazaViranza/0132_CardFolio/commit/0d17ee1b30c5584cc108d9e2de050b2a3c4c2925) dan tes isolasi [dec238c](https://github.com/FazaViranza/0132_CardFolio/commit/dec238c171453d0f9de9fd5f5d5c26142996594c). Pemisahan API dimulai di [e716ecb](https://github.com/FazaViranza/0132_API_CardFolio/commit/e716ecb2759797c6dc8826e4e31ec30d658bd9b8) dengan skema [94278b6](https://github.com/FazaViranza/0132_API_CardFolio/commit/94278b697224db7a442c46b6b1f62d5a5c558612), server [788db28](https://github.com/FazaViranza/0132_API_CardFolio/commit/788db28855d9b2991c752beaf371a9b7e435f318) dan tes [e7ab696](https://github.com/FazaViranza/0132_API_CardFolio/commit/e7ab696ccde8eb7190983713d0bf5a5b59378504). Pada 25 Des, API HTTPS dan sinkronisasi dua emulator lulus. Runner [984cab9](https://github.com/FazaViranza/0132_API_CardFolio/commit/984cab9) menguji admin dengan PostgreSQL sementara. |
| 16 | 28–30 Des | 28 Des · [Uji sesi kedaluwarsa dan registrasi](https://github.com/FazaViranza/0132_API_CardFolio/commit/d611b4c). 29 Des · Validasi sesi aktif dan role di server. [Tes API](test/api.mjs) mengonfirmasi penolakan tulis tanpa sesi, pemisahan dua akun serta penghapusan baris di PostgreSQL tanpa menghapus kartu katalog. |

### Pembaruan 1 Januari 2027 · WIB

- Registrasi [2730f6f](https://github.com/FazaViranza/0132_API_CardFolio/commit/2730f6f158a1ff88d825e3a7d0e7625c393f6678) memvalidasi format email serta kata sandi minimal 8 karakter di luar spasi awal dan akhir, maksimal 72 byte. Email dinormalisasi sebelum disimpan. Duplikat mengembalikan HTTP 409.
- Validasi kartu [43fdbb8](https://github.com/FazaViranza/0132_API_CardFolio/commit/43fdbb8f0d9c3e8049369285e45705b8712c6d46) dan [tes integrasi](test/api.mjs) [17cf82c](https://github.com/FazaViranza/0132_API_CardFolio/commit/17cf82c3526f490e364acf887a4771e30ef8aa80) mencakup konsistensi ID, atribut katalog dan URL gambar wajib.
- Dalam pengujian lokal dengan simulasi database, 59 pemeriksaan HTTP dan validasi 5.447 entri katalog lulus. Pengujian ini tidak memuat gambar atau memverifikasi isi database produksi. Tes integrasi PostgreSQL belum dijalankan ulang untuk revisi ini.

### Verifikasi API lokal di Windows

Gunakan database PostgreSQL khusus tes yang sudah memiliki skema dan dataset 5.447 kartu. Jika konfigurasi tes disimpan di luar repositori, Node.js 22 dapat memuatnya langsung dari PowerShell.

```powershell
$env:CARDFOLIO_TEST_DB = "yes"
node --env-file="$HOME\cardfolio-test.env" test/api.mjs
```

Pastikan DATABASE_URL menunjuk ke database tes. Variabel lingkungan shell yang sudah ada mengalahkan nilai file. Tes membuat dua akun sementara dan menghapusnya setelah selesai. Port 14611 harus kosong.

Tes memeriksa respons 400 untuk JSON rusak, 413 untuk payload lebih dari 1 MiB, 401 untuk akses tanpa sesi, dan 403 saat kolektor mencoba mengubah katalog admin. Tes juga memastikan penghapusan dari akun kedua tidak mengubah daftar akun pertama.

### Migrasi katalog

Buat cadangan terlebih dahulu. Untuk volume lama, jalankan `psql -X -1 -v ON_ERROR_STOP=1 -f sql/schema.sql` pada database yang dituju sebelum memulai API atau seed. Docker hanya menjalankan skrip init secara otomatis pada volume kosong. Jangan menghapus volume untuk migrasi.

Admin membuat ekspansi dengan code dan name. Kode menjadi identitas tetap. Saat mengedit nama, seluruh kartu pada kode tersebut ikut berubah. Pencarian `/api/cards?search=` menerima nama dan ID.

### Validasi penambahan dan perubahan kartu

| Field | Ketentuan |
| --- | --- |
| `id`, `expansionCode`, `cardNumber` | ID mengikuti kode ekspansi dan nomor cetak. Contoh `DLR-001`, `DLR`, `1`. Nomor 0 khusus subset R, G dan B. |
| `name` | 2–150 karakter, dengan pengecualian kartu Trainer bernama N. |
| `category`, `types`, `rarity` | Kategori Pokemon, Trainer atau Energy. Tipe berupa array tanpa duplikat, minimal satu untuk Pokemon. Rarity mengikuti [daftar yang diterima](src/routes/admin.js). |
| `imageUrl` | URL HTTPS wajib, maksimal 2.048 karakter dan tanpa kredensial. API memeriksa format URL. Aplikasi Android memeriksa keberhasilan pemuatan gambar. |

Nama ekspansi berasal dari database.

Server menolak akses admin dari kolektor (403) serta penghapusan ekspansi atau kartu yang digunakan (409). Registrasi membuat akun kolektor. Akun admin tes hanya hidup selama pengujian dan tidak memberikan hak pada akun aplikasi.
