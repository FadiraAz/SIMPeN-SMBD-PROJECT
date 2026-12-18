USE DBsimpen;
SELECT
 CASE WHEN OBJECT_ID('dbo.nomor_urut','U') IS NOT NULL THEN 'sudah' ELSE 'belum' END AS skrip_04,
 CASE WHEN COL_LENGTH('dbo.transaksi','nota_status') IS NOT NULL THEN 'sudah' ELSE 'belum' END AS skrip_06,
 CASE WHEN COL_LENGTH('dbo.transaksi','nota_alasan_tolak') IS NOT NULL THEN 'ya, butuh 08a' ELSE 'tidak' END AS nota_gaya_v12,
 CASE WHEN COL_LENGTH('dbo.produk','jenis_pengadaan') IS NOT NULL THEN 'sudah' ELSE 'belum' END AS skrip_07,
 CASE WHEN OBJECT_ID('dbo.paket_pengadaan','U') IS NOT NULL THEN 'sudah' ELSE 'belum' END AS skrip_08;

 /* =====================================================================
   SIMPeN — 08a: menyesuaikan database yang memakai 06 versi v12_1
   (SALE_NOTA_APPROVED / DISETUJUI / nota_alasan_tolak) ke skema nota v13/v14
   (SALE_NOTA_VERIFIED / DITERIMA / nota_catatan).

   Jalankan SEKALI, SETELAH 08-pengadaan.sql. Aman dijalankan ulang (idempoten).
   Data tidak dihapus: alasan tolak disalin ke nota_catatan; kolom lama dibiarkan.
   Backup database dulu.
   ===================================================================== */
USE DBsimpen;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO

/* 1. kolom skema v13 (tanpa aturan dulu) */
IF COL_LENGTH('dbo.transaksi', 'nota_catatan') IS NULL
    ALTER TABLE dbo.transaksi ADD nota_catatan NVARCHAR(500) NULL,
        nota_diperiksa_oleh UNIQUEIDENTIFIER NULL, nota_diperiksa_pada DATETIME2(3) NULL;
IF COL_LENGTH('dbo.supply', 'nota_catatan') IS NULL
    ALTER TABLE dbo.supply ADD nota_catatan NVARCHAR(500) NULL,
        nota_diperiksa_oleh UNIQUEIDENTIFIER NULL, nota_diperiksa_pada DATETIME2(3) NULL;
GO

/* 2. buang aturan v12 (status DISETUJUI, alasan tolak wajib di kolom lama) */
IF OBJECT_ID('dbo.CK_transaksi_nota_status', 'C') IS NOT NULL ALTER TABLE dbo.transaksi DROP CONSTRAINT CK_transaksi_nota_status;
IF OBJECT_ID('dbo.CK_supply_nota_status',    'C') IS NOT NULL ALTER TABLE dbo.supply    DROP CONSTRAINT CK_supply_nota_status;
IF OBJECT_ID('dbo.CK_transaksi_nota_alasan', 'C') IS NOT NULL ALTER TABLE dbo.transaksi DROP CONSTRAINT CK_transaksi_nota_alasan;
IF OBJECT_ID('dbo.CK_supply_nota_alasan',    'C') IS NOT NULL ALTER TABLE dbo.supply    DROP CONSTRAINT CK_supply_nota_alasan;
GO

/* 3. salin data v12 -> v13 */
IF COL_LENGTH('dbo.transaksi', 'nota_alasan_tolak') IS NOT NULL
    EXEC(N'UPDATE dbo.transaksi SET nota_catatan = nota_alasan_tolak, nota_diperiksa_oleh = nota_diverifikasi_oleh,
                  nota_diperiksa_pada = nota_diverifikasi_at
           WHERE nota_catatan IS NULL AND nota_diperiksa_oleh IS NULL AND nota_diperiksa_pada IS NULL
             AND nota_status IN (''DISETUJUI'', ''DITOLAK'')');
IF COL_LENGTH('dbo.supply', 'nota_alasan_tolak') IS NOT NULL
    EXEC(N'UPDATE dbo.supply SET nota_catatan = nota_alasan_tolak, nota_diperiksa_oleh = nota_diverifikasi_oleh,
                  nota_diperiksa_pada = nota_diverifikasi_at
           WHERE nota_catatan IS NULL AND nota_diperiksa_oleh IS NULL AND nota_diperiksa_pada IS NULL
             AND nota_status IN (''DISETUJUI'', ''DITOLAK'')');
UPDATE dbo.transaksi SET nota_status = 'DITERIMA' WHERE nota_status = 'DISETUJUI';
UPDATE dbo.supply    SET nota_status = 'DITERIMA' WHERE nota_status = 'DISETUJUI';
GO

/* 4. aturan v13 */
IF OBJECT_ID('dbo.CK_transaksi_nota_status', 'C') IS NULL
    ALTER TABLE dbo.transaksi ADD CONSTRAINT CK_transaksi_nota_status
        CHECK (nota_status IN ('MENUNGGU', 'DITERIMA', 'DITOLAK'));
IF OBJECT_ID('dbo.CK_supply_nota_status', 'C') IS NULL
    ALTER TABLE dbo.supply ADD CONSTRAINT CK_supply_nota_status
        CHECK (nota_status IN ('MENUNGGU', 'DITERIMA', 'DITOLAK'));
IF OBJECT_ID('dbo.FK_transaksi_nota_pemeriksa', 'F') IS NULL
    ALTER TABLE dbo.transaksi ADD CONSTRAINT FK_transaksi_nota_pemeriksa
        FOREIGN KEY (nota_diperiksa_oleh) REFERENCES dbo.users (user_id);
IF OBJECT_ID('dbo.FK_supply_nota_pemeriksa', 'F') IS NULL
    ALTER TABLE dbo.supply ADD CONSTRAINT FK_supply_nota_pemeriksa
        FOREIGN KEY (nota_diperiksa_oleh) REFERENCES dbo.users (user_id);
GO

/* 5. daftar aksi audit: aksi baru pengadaan + aksi lama v12 (dipertahankan karena
      barisnya sudah ada di audit_log dan audit_log tidak boleh diubah) */
IF OBJECT_ID('dbo.CK_audit_log_action', 'C') IS NOT NULL
    ALTER TABLE dbo.audit_log DROP CONSTRAINT CK_audit_log_action;
GO
ALTER TABLE dbo.audit_log ADD CONSTRAINT CK_audit_log_action CHECK (action_type IN (
    'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT', 'ACCESS_DENIED',
    'ACCOUNT_UPDATED', 'PASSWORD_CHANGED',
    'USER_CREATED', 'USER_UPDATED', 'USER_STATUS_CHANGED',
    'SALE_CREATED', 'SALE_UPDATED', 'SALE_NOTA_UPLOADED', 'SALE_NOTA_VERIFIED',
    'SUPPLY_CREATED', 'SUPPLY_UPDATED', 'SUPPLY_NOTA_UPLOADED', 'SUPPLY_NOTA_VERIFIED',
    'PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_STATUS_CHANGED',
    'BUYER_CREATED', 'BUYER_UPDATED', 'EMERGENCY_CREATED',
    'PACKAGE_CREATED', 'PACKAGE_UPDATED', 'BID_CREATED', 'BID_RESULT', 'CONTRACT_CREATED',
    'DOCUMENT_UPLOADED', 'DOCUMENT_REVIEWED',
    'COMPANY_UPDATED', 'EMPLOYEE_CREATED', 'EMPLOYEE_UPDATED', 'PAYROLL_GENERATED',
    -- aksi lama dari skrip 06 versi v12_1 (hanya untuk baris lama)
    'SALE_NOTA_APPROVED', 'SALE_NOTA_REJECTED', 'SUPPLY_NOTA_APPROVED', 'SUPPLY_NOTA_REJECTED'));
GO

/* Cek: semua harus berhasil dan tanpa DISETUJUI */
SELECT 'audit_log' AS cek, COUNT(*) AS baris FROM dbo.audit_log;
SELECT 'transaksi' AS tabel, nota_status, COUNT(*) AS jumlah FROM dbo.transaksi GROUP BY nota_status
UNION ALL
SELECT 'supply', nota_status, COUNT(*) FROM dbo.supply GROUP BY nota_status;
SELECT OBJECT_NAME(parent_object_id) AS tabel, name FROM sys.check_constraints
WHERE name IN ('CK_audit_log_action', 'CK_transaksi_nota_status', 'CK_supply_nota_status');
PRINT 'Penyesuaian 08a selesai.';
GO

