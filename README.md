# SIMPeN — Sistem Informasi Manajemen Penjualan

CV. Barokah Media Globalindo · Kelompok 7 · Rekayasa Sistem Informasi 2026 Ganjil

Aplikasi web lengkap sesuai FSD & TSD, dengan **3 peran**: Superadmin (pemilik), Admin, dan Kasir.
Frontend React berkomunikasi dengan backend Express memakai **Fetch API**,
lewat satu modul `frontend/src/lib/api.ts`.

| Bagian | Teknologi |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4 |
| Komunikasi HTTP | Fetch API, `frontend/src/lib/api.ts` |
| Backend | Express 5, TypeScript, `mssql`, zod, JWT, bcryptjs, Swagger |
| Database | SQL Server 2017+ (setelah migrasi 08: 23 tabel, 3 function, 6 view, 3 stored procedure) |

## Struktur folder

```
simpen/
├── database/                     skrip SQL, jalankan berurutan
│   ├── 01-create-database-and-user.sql
│   ├── 02-schema.sql
│   ├── 03-seed.sql               data dummy Jan–Nov 2026 + 4 akun
│   ├── 04-migrasi-perbaikan.sql  harga masuk, nomor otomatis, nota
│   ├── 04-rollback-perbaikan.sql pembatal migrasi 04
│   ├── 05-rapikan-akun.sql       hanya 3 akun
│   ├── 06-verifikasi-nota.sql    status & catatan pemeriksaan nota
│   ├── 06-rollback-verifikasi-nota.sql
│   ├── 07-jalur-pengadaan.sql    jenis pengadaan produk, cara pengadaan (diganti oleh 08)
│   ├── 07-rollback-jalur-pengadaan.sql
│   ├── 08-pengadaan.sql          paket, penawaran, kontrak, dokumen, perusahaan, pegawai, gaji
│   ├── 08-rollback-pengadaan.sql pembatal migrasi 08
│   └── 09-contoh-pengadaan.sql   (opsional) 5 paket contoh
├── backend/                      API Express  → http://localhost:3000
│   ├── src/                      routes → controllers → services → repositories
│   └── .env.example
└── frontend/                     aplikasi React → http://localhost:5173
    ├── src/lib/api.ts            SELURUH request HTTP (fetch) ke backend
    ├── src/pages/                layar SCR-01 s.d. SCR-14 + Kelola Pengguna + Audit Log
    │                             + Paket Pengadaan, Data Perusahaan, Pegawai & Gaji, Laporan Tender
    └── .env.example              VITE_API_BASE_URL
```

## Menjalankan

Prasyarat: Node.js 22, SQL Server dengan **Mixed Mode** (SQL Authentication) aktif.

### 1. Database

Buka SSMS dengan login admin/sa, lalu jalankan berurutan:

1. `database/01-create-database-and-user.sql` — membuat database `DBsimpen` dan login `simpen_user`.
   Password tidak ditulis di skrip: aktifkan **Query > SQLCMD Mode** di SSMS dan isi baris `:setvar DB_PASSWORD`,
   atau `sqlcmd ... -v DB_PASSWORD="..."`. Nilainya harus sama dengan `DB_PASSWORD` di `backend/.env`.
2. `database/02-schema.sql` — 8 tabel, 2 function, 5 view, 2 SP, dan hak akses.
3. `database/03-seed.sql` — data contoh. Skrip ini **mengosongkan semua tabel** dulu.
4. `database/04-migrasi-perbaikan.sql` — menambah tabel `nomor_urut` dan `migrasi04_harga_lama` (cadangan
   untuk rollback), function `fn_hitung_harga_jual`, SP `sp_nomor_berikutnya`, kolom harga masuk & nota,
   peran KASIR, pengaman produk kembar, dan aksi audit koreksi.
5. `database/05-rapikan-akun.sql` — menghapus akun lama `superadmin@simpen.test` dan mengganti nama akun
   pemilik menjadi Mujazin, sehingga hanya ada 3 pengguna. Jalankan sekali setelah langkah 4.
   Jalankan lagi setiap kali habis menjalankan ulang `03-seed.sql`. Pembatalnya: `04-rollback-perbaikan.sql`.
6. `database/06-verifikasi-nota.sql` — kolom status, catatan, dan pemeriksa nota pada `transaksi` & `supply`,
   serta aksi audit `SALE_NOTA_VERIFIED` / `SUPPLY_NOTA_VERIFIED`. Nota yang sudah ada menjadi "Menunggu
   pemeriksaan". Pembatalnya: `06-rollback-verifikasi-nota.sql` (jalankan sebelum `04-rollback-perbaikan.sql`).
7. `database/07-jalur-pengadaan.sql` (setelah langkah 6) — jenis pengadaan pada produk, jalur/cara pengadaan pada
   transaksi, dan produk contoh non-pendidikan. Pembatalnya: `07-rollback-jalur-pengadaan.sql`.
8. `database/08-pengadaan.sql` (setelah langkah 7) — **perluasan pengadaan**: tabel instansi pembeli, status darurat,
   paket, penawaran, kontrak, dokumen, perusahaan mitra + KBLI, pegawai, penggajian, dan parameter pajak. Setiap
   transaksi lama otomatis dibuatkan paket (cadangan di `migrasi08_transaksi_lama`); kolom lama `nama_konsumen`,
   `kedudukan_konsumen`, `cara_pengadaan`, dan `no_dokumen_pengadaan` dipindah ke paket/instansi. Skrip aman
   dijalankan ulang. **Coba dulu di salinan database.** Pembatalnya: `08-rollback-pengadaan.sql`.
9. `database/09-contoh-pengadaan.sql` (opsional) — 5 paket contoh `PKT-CONTOH-0001..0005`: tender menang +
   kontrak, kalah, gugur, penunjukan langsung darurat + kontrak, dan penawaran masih diajukan.

> `03-seed.sql` sudah menyesuaikan diri dengan skema baru (mengosongkan tabel pengadaan, lalu mengisi transaksi
> contoh lewat paket). Seperti sebelumnya, **jangan dijalankan di server yang sudah berisi data asli.**

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env      # isi DB_PASSWORD dan JWT_SECRET
npm run dev
npm test                  # 198 tes (tanpa database)
```

Swagger untuk mengetes API: http://localhost:3000/docs (mati otomatis bila `NODE_ENV=production`)

Unggah dokumen pengadaan dibatasi **5 MB** per berkas (nota: 2 MB). Bila memakai Nginx sebagai reverse proxy,
set `client_max_body_size 6m;` agar unggahan tidak ditolak Nginx sebelum sampai ke backend.

### 3. Frontend (terminal baru)

```bash
cd frontend
npm install
cp .env.example .env      # default sudah mengarah ke http://localhost:3000/api/v1
npm run dev
```

Buka http://localhost:5173

## Akun contoh (dari `03-seed.sql`)

Login memakai **email** dan kata sandi.

Hanya untuk data contoh lokal. Jangan dipakai di VPS.

| Email | Password | Peran |
|---|---|---|
| `pemilik@simpen.test` | `Pemilik123` | Superadmin (Mujazin, pemilik) |
| `admin@simpen.test` | `Admin123` | Admin |
| `kasir@simpen.test` | `Kasir123` | Kasir |

## Hak akses

| Fitur | Superadmin (pemilik) | Admin | Kasir |
|---|:-:|:-:|:-:|
| Beranda, Kelola Akun | ✅ | ✅ | ✅ |
| Daftar Produk (lihat) | ✅ | ✅ | ✅ |
| Kelola Data Produk, Histori Harga | ✅ | ❌ | ✅ |
| Catat & koreksi penjualan, catat & koreksi supply, Riwayat, upload nota | ✅ | ❌ | ✅ |
| Paket Pengadaan: buat paket, catat penawaran, hasil, kontrak, unggah dokumen | ✅ | ❌ | ✅ |
| Periksa dokumen pengadaan, koreksi hasil penawaran | ✅ | ❌ | ❌ |
| Rekap penjualan & supply, Laporan Tender | ✅ | ❌ | ❌ |
| Data Perusahaan (+ KBLI), Pegawai & Gaji | ✅ | ❌ | ❌ |
| Audit Log (baca saja) | ✅ | ❌ | ❌ |
| Kelola Pengguna | semua akun | hanya akun kasir | ❌ |
| Mengubah peran akun lain | ✅ | ❌ | ❌ |

## Aturan harga

Di Kelola Data Produk yang diisi adalah **harga masuk** (harga beli dari supplier). Harga jual dihitung otomatis:

```
harga dasar = harga masuk + operasional 5% + untung 10%
harga jual  = harga dasar + PPN 11%
contoh: 110.000 + 5.500 + 11.000 = 126.500 → + PPN 13.915 = 140.415
```

- Daftar Produk menampilkan kolom **Harga masuk** dan **Harga jual** (sudah termasuk operasional, untung, PPN).
- Mengubah harga masuk di Kelola Data Produk memunculkan dialog konfirmasi (harga lama → baru); harga baru disimpan
  hanya setelah pengguna menekan "Ya, ganti harga". Setelah disimpan, harga langsung mengubah harga jual di Daftar Produk, form Catat Transaksi Penjualan, dan harga beli di form Catat Data Supply.
- Harga beli di Catat Data Supply otomatis diambil dari harga masuk produk dan ikut berubah bila harga masuk diubah di Kelola Data Produk.
- Transaksi penjualan dan supply lama tidak berubah (harga saat dicatat tetap tersimpan).
- Rekap penjualan: total sudah termasuk PPN 11%. Rekap supply: harga beli, belum termasuk PPN.

## Aturan pengadaan

Sistem ini adalah catatan **perusahaan mitra (penyedia)**: pembelinya instansi (mis. sekolah), bukan perusahaan.
Rujukan: Perpres 16/2018 jo. 12/2021 jo. 46/2025 dan Peraturan LKPP 6/2024 (keadaan darurat).
Pengelompokan jalur mengikuti arahan dosen, bukan istilah resmi Perpres.

**Alur:** Paket → Penawaran (+ dokumen) → Hasil → SPPBJ → Kontrak → Transaksi penjualan. Kontrak adalah titik
akhirnya (tanpa BAST). Setiap penjualan terhubung ke satu paket berkontrak.

Paket punya dua sumbu yang terpisah:

| Sumbu | Pilihan |
|---|---|
| Kondisi | **Normal**, atau **Khusus** (keadaan darurat; wajib memilih status darurat berdasarkan SK) |
| Metode | **E-Purchasing**, **Pengadaan Langsung**, **Penunjukan Langsung** (jalur *langsung*); **Tender** (jalur *tidak langsung*) |

Tender cepat dan seleksi tidak dipakai: jalur tidak langsung hanya Tender. Saluran: SIPLah, E-Katalog, SPSE, tatap muka.
Jenis pengadaan: Barang, Pekerjaan konstruksi, Jasa konsultansi, Jasa lainnya.

- **Hasil penawaran.** Tender: Menang / Kalah / Gugur. Metode langsung: Ditunjuk / Gugur. Alasan wajib (min. 5 karakter)
  untuk Kalah dan Gugur. Superadmin dapat mengoreksi hasil selama paket belum punya kontrak.
- **Kontrak:** Kuitansi, SPK, atau Surat perjanjian. Total penjualan satu paket tidak boleh melebihi nilai kontrak.
- **Paket otomatis.** Untuk metode langsung, paket bisa dibuat sekaligus dari form Catat Transaksi Penjualan
  ("Buat paket langsung baru"): instansi, paket, penawaran *Ditunjuk*, dan kontrak dibuat dalam satu transaksi database.
  Paket otomatis hanya untuk satu penjualan dan ikut tersinkron saat penjualannya dikoreksi. Tender harus dibuat
  lebih dulu di menu Paket Pengadaan.
- **Hanya peringatan (data tetap tersimpan):** darurat + tender, SPSE tanpa tender, nilai/HPS di atas batas
  Pengadaan Langsung (barang/jasa lainnya Rp200 juta, konstruksi Rp400 juta, konsultansi Rp100 juta), penawaran di atas
  HPS, kontrak di atas penawaran.
- **Dokumen** penawaran (administrasi, teknis, harga), bukti hasil, dan kontrak: JPG/PNG/PDF maks. 5 MB; dokumen dari
  Kasir diperiksa Superadmin (terima / tolak + catatan), sama seperti nota.
- **Laporan Tender** (Superadmin): jumlah menang/kalah/gugur/diajukan, tingkat menang = menang ÷ (menang + kalah +
  gugur), nilai yang menang, dan ringkasan per metode.
- Nomor paket otomatis: `PKT-YYYYMMDD-0001`.
- Riwayat bisa difilter menurut metode, dan Rekap penjualan menampilkan total per metode.

## Perusahaan, pegawai, dan gaji (Superadmin)

- **Data Perusahaan:** identitas, NIB, NPWP, dan bidang usaha (KBLI 2 digit; daftar pilihan ada di tabel `kbli` dan bisa ditambah).
- **Pegawai & Gaji:** gaji pokok + tunjangan = bruto. Tombol *Hitung gaji* membuat catatan gaji satu bulan untuk
  semua pegawai aktif. Catatan itu tetap (tidak dihitung ulang, tidak bisa diubah atau dihapus); bulan yang sudah
  dihitung dilewati.
- **PPh 21** (disetahunkan): `PKP = max(0, bruto × 12 − 54.000.000)`; PPh setahun progresif atas PKP
  (sampai Rp60 juta 5%; sampai Rp250 juta 15%; sampai Rp500 juta 25%; sampai Rp5 miliar 30%; di atasnya 35%);
  PPh sebulan = PPh setahun ÷ 12, dibulatkan ke bawah. PTKP Rp54 juta = TK/0 (Pasal 7 UU PPh, PMK 101/2016);
  tarif: Pasal 17 UU PPh (UU HPP 7/2021). Nilai PTKP dan tarif dibaca dari tabel `parameter_pajak` / `tarif_pph21`.
  Contoh: bruto Rp4 juta → Rp0; Rp5 juta → Rp25.000; Rp8 juta → Rp175.000.
- **Batasan (disederhanakan):** semua pegawai dianggap TK/0; tanpa biaya jabatan dan iuran BPJS/pensiun; tidak
  memakai tarif efektif rata-rata (TER, PMK 168/2023); tanpa penyesuaian Desember. Hasilnya perkiraan untuk
  pembukuan internal, bukan pengganti perhitungan SPT resmi.
- PPN 11% pada harga jual ditetapkan di kode (`fn_hitung_harga_jual`), bukan di tabel parameter.

## Aturan data lain

- Produk kembar ditolak: nama + satuan yang sama (huruf besar-kecil dan spasi di tepi diabaikan).
- Tanggal transaksi/supply hanya boleh hari ini sampai 14 hari ke belakang (waktu Jakarta); tanggal depan atau
  tanggal lama seperti tahun 1900 ditolak. Saat koreksi, tanggal asli boleh dipertahankan; bila diubah, berlaku batas yang sama.
- Jumlah per baris maksimal 100.000, dan total transaksi/supply dicek terhadap kapasitas kolom sebelum disimpan
  (pesan "Jumlah terlalu besar." / "Total terlalu besar. Kurangi jumlah atau jumlah barang.").
- Nomor transaksi/supply dibuat otomatis: `TRX-YYYYMMDD-0001` / `SUP-YYYYMMDD-0001`. `YYYYMMDD` adalah tanggal
  **pencatatan** (hari data diinput, WIB), bukan tanggal transaksi. Contoh: transaksi tanggal 1 Des yang diinput
  9 Des bernomor `TRX-20261209-0003`; bila tanggalnya dikoreksi jadi 2 Des, nomornya tetap. Rekap tetap memakai
  tanggal transaksi. Data contoh Jan–Nov memakai format lama; aturan ini berlaku untuk data baru.
- Data tidak dihapus. Salah input (termasuk tanggal) dibetulkan lewat koreksi.
- Nota (JPG/PNG/PDF, maks. 2 MB) diperiksa Superadmin:
  - Nota yang diunggah Kasir berstatus **Menunggu pemeriksaan**. Nota yang diunggah Superadmin langsung **Diterima**.
  - Superadmin membuka detail transaksi/supply, lalu **Terima** (catatan opsional) atau **Tolak** (catatan wajib).
  - Nota **Ditolak** dapat diunggah ulang oleh Kasir/Superadmin dari Riwayat maupun Koreksi; statusnya kembali
    Menunggu pemeriksaan. File yang sama persis dengan nota yang ditolak tidak diterima.
  - Nota **Diterima** tidak dapat diganti. File nota lama tidak dihapus dari server.
  - Riwayat punya filter **Status nota** (Menunggu, Ditolak, Diterima, Belum ada nota). Setiap unggah dan pemeriksaan
    tercatat di Audit Log beserta catatannya.
- Semua aksi tulis dicatat di Audit Log (hanya superadmin yang bisa melihat): login/logout, gagal login, akses
  ditolak, ubah akun & kata sandi, kelola pengguna, tambah/ubah/status produk (termasuk harga lama → baru),
  catat & koreksi transaksi/supply, upload nota, paket pengadaan (penawaran, hasil, kontrak, dokumen), data
  perusahaan, serta pegawai dan penggajian. Setiap baris berisi siapa, kapan, IP, data mana,
  dan keterangan singkat.
