/* =====================================================================
   SIMPeN — Migrasi 06: pemeriksaan (verifikasi) nota oleh Superadmin
   Jalankan SETELAH 04-migrasi-perbaikan.sql dan 05-rapikan-akun.sql.
   Aman dijalankan ulang (idempoten). Pembatal: 06-rollback-verifikasi-nota.sql

   Alur nota transaksi & supply:
     belum ada nota  --(Kasir/Superadmin unggah)-->  MENUNGGU
     MENUNGGU        --(Superadmin terima)-------->  DITERIMA   (catatan opsional)
     MENUNGGU        --(Superadmin tolak)--------->  DITOLAK    (catatan wajib)
     DITOLAK         --(Kasir/Superadmin unggah ulang)-->  MENUNGGU
   Nota yang diunggah Superadmin langsung DITERIMA.
   Nota DITERIMA tidak dapat diganti lagi. File nota lama tidak dihapus.

   Isi:
   1. Kolom nota_status, nota_catatan, nota_diperiksa_oleh, nota_diperiksa_pada
      pada dbo.transaksi dan dbo.supply.
   2. Nota yang sudah ada sebelum migrasi diberi status MENUNGGU agar diperiksa.
   3. Aksi audit baru: SALE_NOTA_VERIFIED, SUPPLY_NOTA_VERIFIED.

   Jalankan dengan akun admin SQL Server (sa / Windows Authentication).
   ===================================================================== */
USE DBsimpen;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO

/* ------------------------------------------------------- 1. kolom transaksi */
IF COL_LENGTH('dbo.transaksi', 'nota_status') IS NULL
    ALTER TABLE dbo.transaksi ADD
        nota_status         VARCHAR(10)      NULL
            CONSTRAINT CK_transaksi_nota_status CHECK (nota_status IN ('MENUNGGU', 'DITERIMA', 'DITOLAK')),
        nota_catatan        NVARCHAR(500)    NULL,
        nota_diperiksa_oleh UNIQUEIDENTIFIER NULL
            CONSTRAINT FK_transaksi_nota_pemeriksa FOREIGN KEY REFERENCES dbo.users (user_id),
        nota_diperiksa_pada DATETIME2(3)     NULL;
GO
IF COL_LENGTH('dbo.supply', 'nota_status') IS NULL
    ALTER TABLE dbo.supply ADD
        nota_status         VARCHAR(10)      NULL
            CONSTRAINT CK_supply_nota_status CHECK (nota_status IN ('MENUNGGU', 'DITERIMA', 'DITOLAK')),
        nota_catatan        NVARCHAR(500)    NULL,
        nota_diperiksa_oleh UNIQUEIDENTIFIER NULL
            CONSTRAINT FK_supply_nota_pemeriksa FOREIGN KEY REFERENCES dbo.users (user_id),
        nota_diperiksa_pada DATETIME2(3)     NULL;
GO

/* ------------------------------------------- 2. nota lama -> MENUNGGU */
UPDATE dbo.transaksi SET nota_status = 'MENUNGGU' WHERE nota_path IS NOT NULL AND nota_status IS NULL;
UPDATE dbo.supply    SET nota_status = 'MENUNGGU' WHERE nota_path IS NOT NULL AND nota_status IS NULL;
GO

/* Filter "nota menunggu pemeriksaan" di Riwayat */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_transaksi_nota_status')
    CREATE INDEX IX_transaksi_nota_status ON dbo.transaksi (nota_status);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_supply_nota_status')
    CREATE INDEX IX_supply_nota_status ON dbo.supply (nota_status);
GO

/* ---------------------------------------------- 3. aksi audit baru */
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'CK_audit_log_action' AND definition NOT LIKE '%SALE_NOTA_VERIFIED%')
    ALTER TABLE dbo.audit_log DROP CONSTRAINT CK_audit_log_action;
GO
IF OBJECT_ID('dbo.CK_audit_log_action', 'C') IS NULL
    ALTER TABLE dbo.audit_log ADD CONSTRAINT CK_audit_log_action CHECK (action_type IN (
        'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT', 'ACCESS_DENIED',
        'ACCOUNT_UPDATED', 'PASSWORD_CHANGED',
        'USER_CREATED', 'USER_UPDATED', 'USER_STATUS_CHANGED',
        'SALE_CREATED', 'SALE_UPDATED', 'SALE_NOTA_UPLOADED', 'SALE_NOTA_VERIFIED',
        'SUPPLY_CREATED', 'SUPPLY_UPDATED', 'SUPPLY_NOTA_UPLOADED', 'SUPPLY_NOTA_VERIFIED',
        'PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_STATUS_CHANGED'));
GO

PRINT 'Migrasi 06 (verifikasi nota) selesai.';
GO
