/* =====================================================================
   SIMPeN — Migrasi 07: jenis & jalur pengadaan (revisi dosen)
   Jalankan SETELAH 06-verifikasi-nota.sql. Aman dijalankan ulang.
   Pembatal: 07-rollback-jalur-pengadaan.sql

   Rujukan: Perpres 16/2018 jo. 12/2021 jo. 46/2025 (PBJ Pemerintah) dan
   Peraturan LKPP 6/2024 (PBJ dalam penanganan keadaan darurat).

   1. produk.jenis_pengadaan : BARANG | KONSTRUKSI | KONSULTANSI | JASA_LAINNYA
   2. transaksi.cara_pengadaan :
        NORMAL, DARURAT    -> jalur LANGSUNG
        TENDER, PERJANJIAN -> jalur TIDAK_LANGSUNG
      transaksi.jalur_pengadaan dihitung dari cara_pengadaan.
      transaksi.no_dokumen_pengadaan wajib selain NORMAL.
      Transaksi lama dianggap pengadaan langsung kondisi normal.
   3. Data contoh produk di luar pendidikan untuk semua jenis pengadaan.

   Jalankan dengan akun admin SQL Server (sa / Windows Authentication).
   ===================================================================== */
USE DBsimpen;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO

/* ------------------------------------------------ 1. jenis pengadaan */
IF COL_LENGTH('dbo.produk', 'jenis_pengadaan') IS NULL
    ALTER TABLE dbo.produk ADD jenis_pengadaan VARCHAR(12) NOT NULL
        CONSTRAINT DF_produk_jenis_pengadaan DEFAULT ('BARANG')
        CONSTRAINT CK_produk_jenis_pengadaan
            CHECK (jenis_pengadaan IN ('BARANG', 'KONSTRUKSI', 'KONSULTANSI', 'JASA_LAINNYA'));
GO

/* ------------------------------------------------- 2. cara pengadaan */
IF COL_LENGTH('dbo.transaksi', 'cara_pengadaan') IS NULL
    ALTER TABLE dbo.transaksi ADD
        cara_pengadaan VARCHAR(10) NOT NULL
            CONSTRAINT DF_transaksi_cara DEFAULT ('NORMAL')
            CONSTRAINT CK_transaksi_cara CHECK (cara_pengadaan IN ('NORMAL', 'DARURAT', 'TENDER', 'PERJANJIAN')),
        no_dokumen_pengadaan NVARCHAR(100) NULL;
GO
IF COL_LENGTH('dbo.transaksi', 'jalur_pengadaan') IS NULL
    ALTER TABLE dbo.transaksi ADD jalur_pengadaan AS
        CAST(CASE WHEN cara_pengadaan IN ('TENDER', 'PERJANJIAN') THEN 'TIDAK_LANGSUNG' ELSE 'LANGSUNG' END
             AS VARCHAR(14));
GO
IF OBJECT_ID('dbo.CK_transaksi_dokumen', 'C') IS NULL
    ALTER TABLE dbo.transaksi ADD CONSTRAINT CK_transaksi_dokumen
        CHECK (cara_pengadaan = 'NORMAL' OR LEN(LTRIM(RTRIM(ISNULL(no_dokumen_pengadaan, N'')))) > 0);
GO

CREATE OR ALTER VIEW dbo.v_riwayat_transaksi AS
SELECT t.transaksi_id, t.no_transaksi, t.tanggal, t.nama_konsumen, t.kedudukan_konsumen,
       t.total_harga, t.waktu_pencatatan, u.nama_lengkap AS pencatat,
       (SELECT STRING_AGG(p.nama_produk, ', ')
          FROM dbo.detail_transaksi d JOIN dbo.produk p ON p.produk_id = d.produk_id
         WHERE d.transaksi_id = t.transaksi_id) AS daftar_produk,
       t.jalur_pengadaan, t.cara_pengadaan, t.no_dokumen_pengadaan
FROM dbo.transaksi t
JOIN dbo.users u ON u.user_id = t.dicatat_oleh;
GO

/* --------------------------------------- 3. produk contoh non-pendidikan */
BEGIN TRANSACTION;

DECLARE @pengubah UNIQUEIDENTIFIER =
    (SELECT TOP 1 user_id FROM dbo.users WHERE peran = 'SUPERADMIN' ORDER BY created_at);

DECLARE @contoh TABLE (nama NVARCHAR(150), kategori NVARCHAR(50), satuan NVARCHAR(30),
                       jenis VARCHAR(12), modal DECIMAL(14,2));
INSERT INTO @contoh VALUES
    (N'Semen Portland 50 kg',               N'Material Konstruksi', N'sak',      'BARANG',       62000),
    (N'Besi Beton Polos 10 mm x 12 m',      N'Material Konstruksi', N'batang',   'BARANG',       68000),
    (N'Tenda Pengungsi 4 x 6 m',            N'Kebencanaan',         N'unit',     'BARANG',     3500000),
    (N'Selimut Darurat',                    N'Kebencanaan',         N'lembar',   'BARANG',       45000),
    (N'Genset 5000 Watt',                   N'Elektronik',          N'unit',     'BARANG',     7800000),
    (N'Pengecatan Dinding Gedung',          N'Pekerjaan Sipil',     N'm2',       'KONSTRUKSI',   28000),
    (N'Rehabilitasi Ruang Kantor',          N'Pekerjaan Sipil',     N'paket',    'KONSTRUKSI', 85000000),
    (N'Jasa Perencanaan Bangunan',          N'Konsultan',           N'paket',    'KONSULTANSI', 25000000),
    (N'Jasa Pengawasan Pekerjaan',          N'Konsultan',           N'orang-bulan', 'KONSULTANSI', 9000000),
    (N'Sewa Kendaraan Operasional',         N'Sewa',                N'hari',     'JASA_LAINNYA', 450000),
    (N'Jasa Kebersihan Gedung',             N'Kebersihan',          N'orang-bulan', 'JASA_LAINNYA', 2800000),
    (N'Katering Posko Darurat',             N'Kebencanaan',         N'porsi',    'JASA_LAINNYA',  18000);

DECLARE @baru TABLE (produk_id UNIQUEIDENTIFIER, harga_jual DECIMAL(14,2), harga_modal DECIMAL(14,2));

INSERT INTO dbo.produk (nama_produk, kategori, satuan, jenis_pengadaan, harga_modal, harga_jual, status)
OUTPUT INSERTED.produk_id, INSERTED.harga_jual, INSERTED.harga_modal INTO @baru
SELECT c.nama, c.kategori, c.satuan, c.jenis, c.modal, dbo.fn_hitung_harga_jual(c.modal), 'AKTIF'
FROM @contoh c
WHERE NOT EXISTS (SELECT 1 FROM dbo.produk p
                  WHERE p.nama_kunci = UPPER(c.nama) AND p.satuan_kunci = UPPER(c.satuan));

IF @pengubah IS NOT NULL
    INSERT INTO dbo.riwayat_harga (produk_id, harga_lama, harga_baru, harga_modal_lama, harga_modal_baru, diubah_oleh)
    SELECT produk_id, NULL, harga_jual, NULL, harga_modal, @pengubah FROM @baru;

COMMIT TRANSACTION;
GO

PRINT 'Migrasi 07 (jenis & jalur pengadaan) selesai.';
GO
