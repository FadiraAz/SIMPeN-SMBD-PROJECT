# SIMPeN API (backend)

Express 5 + TypeScript + SQL Server (`mssql`) + JWT + bcryptjs + zod. Dokumentasi & pengujian lewat Swagger.
Cara menyiapkan database dan akun contoh ada di README utama (`../README.md`).

```bash
npm install
cp .env.example .env     # isi DB_PASSWORD (sama dengan 01-create-database-and-user.sql) dan JWT_SECRET
npm run dev              # http://localhost:3000, Swagger: http://localhost:3000/docs (hanya development)
```

| Skrip | Fungsi |
|---|---|
| `npm run build` lalu `npm start` | jalankan hasil build |
| `npm run seed` | buat akun pemilik/admin/kasir; kata sandi dari `SEED_*_PASSWORD` di `.env` (di production hanya akun pemilik) |
| `npm test` | unit + API test (Jest + Supertest), tanpa database |
| `npm run lint` / `npm run format` | ESLint / Prettier |

## Endpoint (prefix `/api/v1`)

Peran hanya 3: `SUPERADMIN` (pemilik), `ADMIN`, `KASIR`.

| Modul | Endpoint | Peran |
|---|---|---|
| Auth | `POST /auth/login` (public), `POST /auth/logout`, `GET /auth/me` | semua |
| Akun sendiri | `GET /account`, `PATCH /account` | semua |
| Pengguna | `GET/POST /users`, `GET/PATCH /users/{id}`, `PATCH /users/{id}/status` | Superadmin (semua akun), Admin (akun kasir) |
| Produk | `GET /products`, `GET /products/categories`, `GET /products/pricing`, `GET /products/{id}` | semua |
| | `POST /products`, `PATCH /products/{id}`, `PATCH /products/{id}/status` | Superadmin, Kasir |
| Histori harga | `GET /price-histories` | Superadmin, Kasir |
| Penjualan | `GET /sales`, `GET /sales/{id}`, `POST /sales`, `PATCH /sales/{id}` | Superadmin, Kasir |
| | `PUT /sales/{id}/nota` (upload), `GET /sales/{id}/nota` (lihat) | Superadmin, Kasir |
| Supply | `GET /supplies`, `GET /supplies/{id}`, `POST /supplies`, `PATCH /supplies/{id}` | Superadmin, Kasir |
| | `PUT /supplies/{id}/nota`, `GET /supplies/{id}/nota` | Superadmin, Kasir |
| Rekap | `GET /reports/sales`, `GET /reports/supplies` | hanya Superadmin |
| Audit log | `GET /audit-logs` (baca saja) | hanya Superadmin |
| Hapus | `DELETE /{users,products,sales,supplies}/{id}` | selalu 405 `ERR-BIZ-01` |

Semua respons memakai envelope `{ status, data, message, errors }` (+ `meta` untuk daftar, + `error_code` untuk error).

## Aturan bisnis yang ditegakkan

- **Harga jual dihitung dari harga masuk**: harga masuk + operasional 5% + untung 10% = harga dasar, lalu + PPN 11%.
  Setiap komponen dibulatkan ke rupiah (`domain/Produk.ts`, sama dengan `dbo.fn_hitung_harga_jual`).
  Contoh: harga masuk Rp 110.000 → 5.500 + 11.000 → Rp 126.500 → PPN 13.915 → **Rp 140.415**.
- Mengubah harga masuk di Kelola Data Produk langsung menghitung ulang harga jual di Daftar Produk;
  transaksi penjualan baru otomatis memakai harga jual itu.
- Harga beli di supply diambil dari harga masuk produk (tidak diisi pengguna). Ubah harga masuk di Kelola Data Produk,
  maka supply berikutnya otomatis memakai harga baru. Supply lama tetap memakai harga saat dicatat.
- Harga satuan penjualan diambil server dari harga jual berlaku (snapshot). Saat koreksi, item lama tetap memakai harga lamanya (BR-23).
  Harga jual di bawah harga masuk ditolak (`ERR-BIZ-03`).
- Total transaksi/supply selalu dihitung server: Σ jumlah × harga.
- No. transaksi/supply dibuat server: `TRX-YYYYMMDD-0001` / `SUP-YYYYMMDD-0001`. `YYYYMMDD` = tanggal **pencatatan**
  (hari data diinput, WIB), bukan tanggal transaksi, jadi nomor tetap walau tanggal dikoreksi. Data contoh Jan–Nov
  di `03-seed.sql` memakai format lama; aturan ini berlaku untuk data baru (`dbo.sp_nomor_berikutnya`, dikunci di transaksi DB yang sama).
- Nota: JPG/PNG/PDF maks. 2 MB, jenis file dicek dari isinya (magic bytes), disimpan di `UPLOAD_DIR`.
  Pemeriksaan nota (migrasi 06): `nota_status` MENUNGGU → DITERIMA / DITOLAK lewat
  `PATCH /{sales|supplies}/{id}/nota/verifikasi` (hanya SUPERADMIN; body `{ status, catatan }`, catatan wajib bila DITOLAK).
  `PUT .../nota` dari KASIR → MENUNGGU, dari SUPERADMIN → langsung DITERIMA. Unggah ulang hanya untuk DITOLAK
  (MENUNGGU/DITERIMA → 409 `ERR-BIZ-04`), file harus beda dari nota yang ditolak (422 `ERR-VAL-08`), nota lama tetap
  disimpan, UPDATE memakai optimistic lock. Audit: `*_NOTA_UPLOADED` dan `*_NOTA_VERIFIED`.
  `GET /sales` & `GET /supplies` menerima filter `nota_status=BELUM|MENUNGGU|DITERIMA|DITOLAK`.
- Produk kembar (nama + satuan sama, tanpa beda huruf besar-kecil) ditolak 409 `ERR-VAL-11`; DB punya unique index `UX_produk_nama_satuan`.
- Tanggal transaksi/supply hanya hari ini s.d. 14 hari ke belakang (WIB); di luar itu ditolak `ERR-VAL-05`.
  Koreksi boleh mempertahankan tanggal asli; batas 14 hari dicek bila tanggal diubah.
- Jumlah per baris maks. 100.000; total dicek terhadap kapasitas `DECIMAL(16,2)` sebelum disimpan (422, bukan 500).
- Semua aksi tulis dicatat di `audit_log` dengan `data_id` dan `keterangan`: `SALE_CREATED/UPDATED/NOTA_UPLOADED`,
  `SUPPLY_CREATED/UPDATED/NOTA_UPLOADED`, `PRODUCT_CREATED/UPDATED/STATUS_CHANGED`, plus aksi login, akun, dan pengguna.
- Login gagal 5 kali dalam 15 menit (per IP + email) → 429 `ERR-AUTH-06`.
- Produk nonaktif tidak bisa dipakai di transaksi/supply baru (`ERR-VAL-04`), tetapi tetap tampil di riwayat. Supply untuk produk tanpa harga masuk ditolak (`ERR-VAL-10`).
- Perubahan harga produk otomatis dicatat di `riwayat_harga`, dalam transaksi DB yang sama.
- Header + item disimpan dalam satu transaksi DB (all-or-nothing).
- Login, logout, perubahan akun, dan penolakan akses (403) dicatat di `audit_log`.

## Konsep OOP yang dipakai

| Konsep | Di mana |
|---|---|
| Inheritance (IS-A) | `NotFoundError` dan `ValidationError` turunan `AppError` (`utils/appError.ts`) |
| Method overriding | `ValidationError.toResponse()` menimpa `AppError.toResponse()` agar `errors` selalu array |
| Polymorphism | `errorHandler` cukup memanggil `err.toResponse()` tanpa tahu subclass-nya |
| Encapsulation | properti error `readonly`; body JSON dibentuk oleh object error sendiri |
| Overloading | `findUser(id)` dan `findUser(email, 'email')` (`repositories/users.ts`) |
| Class bisnis + constructor validasi | `Produk` menolak harga ≤ 0 / nama kosong; `ItemPencatatan` menolak jumlah 0 (`domain/`) |
| Enkapsulasi (atribut private) | field `#hargaModal`, `#items`, dll. hanya bisa diubah lewat method (`ubahHargaModal`, `tambahItem`) |
| Inheritance + polymorphism | `Penjualan` dan `Supply` turunan `Pencatatan` (nomor, tanggal, items, `hitungTotal()`); masing-masing override `awalanNomor` dan `validasiItem()` |

`parse()` (zod) melempar `ValidationError`, `Errors.notFound()` mengembalikan `NotFoundError`,
dan `Errors.productUnavailable()` (ERR-VAL-04) juga memakai `ValidationError`.

## Struktur

```
src/
├── app.ts, server.ts
├── config/        env, db (pool + withTransaction), swagger, roles (peran & menu)
├── routes/        route + authorize + anotasi @swagger
├── controllers/   parse input → panggil service → kirim envelope
├── domain/        class bisnis OOP: Produk, Pencatatan, Penjualan, Supply
├── services/      business logic (auth, account, users, products, sales, supplies, items, nota, reports, audit)
├── repositories/  query SQL berparameter
├── schemas/       validasi zod
├── middleware/    authenticate (JWT), authorize (RBAC), uploadNota (multer), loginLimiter, errorHandler
└── utils/         AppError, response, format, validate, logger
tests/             unit (domain, nota) + api (login, 403, upload, nomor, harga)
```

## Deploy ke VPS (ringkas)

1. `git pull`, lalu jalankan `database/04-migrasi-perbaikan.sql` lewat `sqlcmd` (akun sa).
2. Isi `.env` server: `NODE_ENV=production`, `CORS_ORIGIN=https://alamat-web`, `UPLOAD_DIR=/var/www/simpen/uploads`,
   `TRUST_PROXY=true`, password DB & `JWT_SECRET` baru.
3. Nginx (blok `server` API): `client_max_body_size 3m;` agar upload nota 2 MB tidak ditolak (413).
4. `npm ci && npm run build && pm2 restart simpen-api`.
5. Rollback bila perlu: `database/04-rollback-perbaikan.sql`, lalu checkout versi backend sebelumnya.

Log error berformat JSON satu baris (waktu, user_id, endpoint, IP, pesan, stack): lihat dengan `pm2 logs`.
