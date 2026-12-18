/* =====================================================================
   SIMPeN — Skema database (TSD Bagian 4 & 5)
   8 tabel, 2 function, 5 view, 2 stored procedure. Tanpa trigger (AC-11).
   Aman dijalankan ulang: tabel hanya dibuat jika belum ada; function,
   view, dan SP memakai CREATE OR ALTER.

   Perubahan dari TSD:
   - users.peran = SUPERADMIN (pemilik) | ADMIN | KASIR  (TSD: ADMIN | PEMILIK)
   - users.username diganti users.email (login memakai email), begitu juga audit_log
   - audit_log.action_type + USER_CREATED, USER_UPDATED, USER_STATUS_CHANGED
   ===================================================================== */
USE DBsimpen;
GO

-- ------------------------------------------------------------ 1. users
IF OBJECT_ID('dbo.users', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        user_id       UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_users_user_id DEFAULT NEWID()
            CONSTRAINT PK_users PRIMARY KEY,
        nama_lengkap  NVARCHAR(100) NOT NULL,
        email         NVARCHAR(100) NOT NULL CONSTRAINT UQ_users_email UNIQUE,
        password_hash VARCHAR(255)  NOT NULL,                 -- bcryptjs cost 12
        peran         VARCHAR(10)   NOT NULL
            CONSTRAINT CK_users_peran CHECK (peran IN ('SUPERADMIN', 'ADMIN', 'KASIR')),
        is_active     BIT           NOT NULL CONSTRAINT DF_users_is_active DEFAULT (1),
        last_login_at DATETIME2(3)  NULL,
        created_at    DATETIME2(3)  NOT NULL CONSTRAINT DF_users_created_at DEFAULT SYSDATETIME()
    );
END
GO

-- ----------------------------------------------------------- 2. produk
IF OBJECT_ID('dbo.produk', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.produk (
        produk_id   UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_produk_produk_id DEFAULT NEWID()
            CONSTRAINT PK_produk PRIMARY KEY,
        nama_produk NVARCHAR(150) NOT NULL,
        kategori    NVARCHAR(50)  NOT NULL,
        satuan      NVARCHAR(30)  NOT NULL,
        harga_jual  DECIMAL(14,2) NOT NULL CONSTRAINT CK_produk_harga CHECK (harga_jual > 0),
        status      VARCHAR(10)   NOT NULL CONSTRAINT DF_produk_status DEFAULT ('AKTIF')
            CONSTRAINT CK_produk_status CHECK (status IN ('AKTIF', 'NONAKTIF')),
        created_at  DATETIME2(3)  NOT NULL CONSTRAINT DF_produk_created_at DEFAULT SYSDATETIME(),
        updated_at  DATETIME2(3)  NOT NULL CONSTRAINT DF_produk_updated_at DEFAULT SYSDATETIME()
    );
    CREATE INDEX IX_produk_nama            ON dbo.produk (nama_produk);
    CREATE INDEX IX_produk_kategori_status ON dbo.produk (kategori, status);
END
GO

-- ---------------------------------------------------- 3. riwayat_harga
IF OBJECT_ID('dbo.riwayat_harga', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.riwayat_harga (
        riwayat_id      UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_riwayat_harga_id DEFAULT NEWID()
            CONSTRAINT PK_riwayat_harga PRIMARY KEY,
        produk_id       UNIQUEIDENTIFIER NOT NULL,
        harga_lama      DECIMAL(14,2) NULL,                    -- NULL untuk produk baru
        harga_baru      DECIMAL(14,2) NOT NULL CONSTRAINT CK_riwayat_harga_baru CHECK (harga_baru > 0),
        waktu_perubahan DATETIME2(3)  NOT NULL CONSTRAINT DF_riwayat_harga_waktu DEFAULT SYSDATETIME(),
        diubah_oleh     UNIQUEIDENTIFIER NOT NULL,
        CONSTRAINT FK_riwayat_harga_produk FOREIGN KEY (produk_id)   REFERENCES dbo.produk (produk_id),
        CONSTRAINT FK_riwayat_harga_users  FOREIGN KEY (diubah_oleh) REFERENCES dbo.users (user_id)
    );
    CREATE INDEX IX_riwayat_harga_produk_waktu ON dbo.riwayat_harga (produk_id, waktu_perubahan DESC);
END
GO

-- -------------------------------------------------------- 4. transaksi
IF OBJECT_ID('dbo.transaksi', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.transaksi (
        transaksi_id       UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_transaksi_id DEFAULT NEWID()
            CONSTRAINT PK_transaksi PRIMARY KEY,
        no_transaksi       NVARCHAR(50)  NOT NULL CONSTRAINT UQ_transaksi_no UNIQUE,
        tanggal            DATE          NOT NULL,
        nama_konsumen      NVARCHAR(150) NOT NULL,
        kedudukan_konsumen VARCHAR(10)   NOT NULL
            CONSTRAINT CK_transaksi_kedudukan CHECK (kedudukan_konsumen IN ('PERORANGAN', 'KELOMPOK')),
        total_harga        DECIMAL(16,2) NOT NULL CONSTRAINT CK_transaksi_total CHECK (total_harga > 0),
        waktu_pencatatan   DATETIME2(3)  NOT NULL CONSTRAINT DF_transaksi_waktu DEFAULT SYSDATETIME(),
        dicatat_oleh       UNIQUEIDENTIFIER NOT NULL,
        CONSTRAINT FK_transaksi_users FOREIGN KEY (dicatat_oleh) REFERENCES dbo.users (user_id)
    );
    CREATE INDEX IX_transaksi_tanggal  ON dbo.transaksi (tanggal);
    CREATE INDEX IX_transaksi_konsumen ON dbo.transaksi (nama_konsumen);
END
GO

-- ------------------------------------------------- 5. detail_transaksi
IF OBJECT_ID('dbo.detail_transaksi', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.detail_transaksi (
        detail_id    UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_detail_transaksi_id DEFAULT NEWID()
            CONSTRAINT PK_detail_transaksi PRIMARY KEY,
        transaksi_id UNIQUEIDENTIFIER NOT NULL,
        produk_id    UNIQUEIDENTIFIER NOT NULL,
        jumlah       INT           NOT NULL CONSTRAINT CK_detail_transaksi_jumlah CHECK (jumlah > 0),
        harga_satuan DECIMAL(14,2) NOT NULL CONSTRAINT CK_detail_transaksi_harga CHECK (harga_satuan > 0),
        subtotal     AS CAST(jumlah * harga_satuan AS DECIMAL(16,2)) PERSISTED,
        CONSTRAINT FK_detail_transaksi_transaksi FOREIGN KEY (transaksi_id) REFERENCES dbo.transaksi (transaksi_id),
        CONSTRAINT FK_detail_transaksi_produk    FOREIGN KEY (produk_id)    REFERENCES dbo.produk (produk_id)
    );
    CREATE INDEX IX_detail_transaksi_transaksi ON dbo.detail_transaksi (transaksi_id);
    CREATE INDEX IX_detail_transaksi_produk    ON dbo.detail_transaksi (produk_id);
END
GO

-- ----------------------------------------------------------- 6. supply
IF OBJECT_ID('dbo.supply', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.supply (
        supply_id        UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_supply_id DEFAULT NEWID()
            CONSTRAINT PK_supply PRIMARY KEY,
        no_supply        NVARCHAR(50)  NOT NULL CONSTRAINT UQ_supply_no UNIQUE,
        tanggal          DATE          NOT NULL,
        nama_supplier    NVARCHAR(150) NOT NULL,
        total_harga      DECIMAL(16,2) NOT NULL CONSTRAINT CK_supply_total CHECK (total_harga > 0),
        waktu_pencatatan DATETIME2(3)  NOT NULL CONSTRAINT DF_supply_waktu DEFAULT SYSDATETIME(),
        dicatat_oleh     UNIQUEIDENTIFIER NOT NULL,
        CONSTRAINT FK_supply_users FOREIGN KEY (dicatat_oleh) REFERENCES dbo.users (user_id)
    );
    CREATE INDEX IX_supply_tanggal  ON dbo.supply (tanggal);
    CREATE INDEX IX_supply_supplier ON dbo.supply (nama_supplier);
END
GO

-- ---------------------------------------------------- 7. detail_supply
IF OBJECT_ID('dbo.detail_supply', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.detail_supply (
        detail_id         UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_detail_supply_id DEFAULT NEWID()
            CONSTRAINT PK_detail_supply PRIMARY KEY,
        supply_id         UNIQUEIDENTIFIER NOT NULL,
        produk_id         UNIQUEIDENTIFIER NOT NULL,
        jumlah            INT           NOT NULL CONSTRAINT CK_detail_supply_jumlah CHECK (jumlah > 0),
        harga_beli_satuan DECIMAL(14,2) NOT NULL CONSTRAINT CK_detail_supply_harga CHECK (harga_beli_satuan > 0),
        subtotal          AS CAST(jumlah * harga_beli_satuan AS DECIMAL(16,2)) PERSISTED,
        CONSTRAINT FK_detail_supply_supply FOREIGN KEY (supply_id) REFERENCES dbo.supply (supply_id),
        CONSTRAINT FK_detail_supply_produk FOREIGN KEY (produk_id) REFERENCES dbo.produk (produk_id)
    );
    CREATE INDEX IX_detail_supply_supply ON dbo.detail_supply (supply_id);
    CREATE INDEX IX_detail_supply_produk ON dbo.detail_supply (produk_id);
END
GO

-- -------------------------------------------------------- 8. audit_log
-- Append-only. action_type ditambah 3 nilai untuk user management.
IF OBJECT_ID('dbo.audit_log', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.audit_log (
        log_id      UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT DF_audit_log_log_id DEFAULT NEWID()
            CONSTRAINT PK_audit_log PRIMARY KEY,
        user_id     UNIQUEIDENTIFIER NULL,   -- NULL untuk LOGIN_FAILED email tidak dikenal
        email       NVARCHAR(100) NOT NULL,  -- denormalisasi disengaja
        action_type VARCHAR(30)   NOT NULL
            CONSTRAINT CK_audit_log_action CHECK (action_type IN (
                'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT', 'ACCESS_DENIED',
                'ACCOUNT_UPDATED', 'PASSWORD_CHANGED',
                'USER_CREATED', 'USER_UPDATED', 'USER_STATUS_CHANGED')),
        endpoint    NVARCHAR(200) NULL,
        ip_address  VARCHAR(45)   NOT NULL,
        created_at  DATETIME2(3)  NOT NULL CONSTRAINT DF_audit_log_created_at DEFAULT SYSDATETIME(),
        CONSTRAINT FK_audit_log_users FOREIGN KEY (user_id) REFERENCES dbo.users (user_id)
    );
    CREATE INDEX IX_audit_log_user_id    ON dbo.audit_log (user_id);
    CREATE INDEX IX_audit_log_created_at ON dbo.audit_log (created_at);
END
GO

/* ===================================================== 5.2 Functions */
CREATE OR ALTER FUNCTION dbo.fn_harga_berlaku (@produk_id UNIQUEIDENTIFIER)
RETURNS DECIMAL(14,2)
AS
BEGIN
    -- NULL bila produk tidak terdaftar / NONAKTIF -> Service menolak ERR-VAL-04
    RETURN (SELECT harga_jual FROM dbo.produk
            WHERE produk_id = @produk_id AND status = 'AKTIF');
END
GO

CREATE OR ALTER FUNCTION dbo.fn_nomor_tersedia
    (@jenis VARCHAR(10), @nomor NVARCHAR(50), @exclude_id UNIQUEIDENTIFIER)
RETURNS BIT
AS
BEGIN
    DECLARE @ada BIT = 0;
    IF @jenis = 'TRANSAKSI' AND EXISTS (SELECT 1 FROM dbo.transaksi
        WHERE no_transaksi = @nomor AND (@exclude_id IS NULL OR transaksi_id <> @exclude_id))
        SET @ada = 1;
    IF @jenis = 'SUPPLY' AND EXISTS (SELECT 1 FROM dbo.supply
        WHERE no_supply = @nomor AND (@exclude_id IS NULL OR supply_id <> @exclude_id))
        SET @ada = 1;
    RETURN CASE WHEN @ada = 1 THEN 0 ELSE 1 END;   -- 1 = nomor tersedia
END
GO

/* ========================================================= 5.3 Views */
CREATE OR ALTER VIEW dbo.v_riwayat_transaksi AS
SELECT t.transaksi_id, t.no_transaksi, t.tanggal, t.nama_konsumen, t.kedudukan_konsumen,
       t.total_harga, t.waktu_pencatatan, u.nama_lengkap AS pencatat,
       (SELECT STRING_AGG(p.nama_produk, ', ')
          FROM dbo.detail_transaksi d JOIN dbo.produk p ON p.produk_id = d.produk_id
         WHERE d.transaksi_id = t.transaksi_id) AS daftar_produk
FROM dbo.transaksi t
JOIN dbo.users u ON u.user_id = t.dicatat_oleh;
GO

CREATE OR ALTER VIEW dbo.v_riwayat_supply AS
SELECT s.supply_id, s.no_supply, s.tanggal, s.nama_supplier,
       s.total_harga, s.waktu_pencatatan, u.nama_lengkap AS pencatat,
       (SELECT STRING_AGG(p.nama_produk, ', ')
          FROM dbo.detail_supply d JOIN dbo.produk p ON p.produk_id = d.produk_id
         WHERE d.supply_id = s.supply_id) AS daftar_produk
FROM dbo.supply s
JOIN dbo.users u ON u.user_id = s.dicatat_oleh;
GO

CREATE OR ALTER VIEW dbo.v_detail_transaksi AS
SELECT t.transaksi_id, t.no_transaksi, t.tanggal, t.nama_konsumen, t.kedudukan_konsumen,
       t.total_harga, t.waktu_pencatatan, t.dicatat_oleh, u.nama_lengkap AS pencatat,
       d.detail_id, d.produk_id, p.nama_produk, p.satuan, d.jumlah, d.harga_satuan, d.subtotal
FROM dbo.detail_transaksi d
JOIN dbo.transaksi t ON t.transaksi_id = d.transaksi_id
JOIN dbo.produk    p ON p.produk_id    = d.produk_id
JOIN dbo.users     u ON u.user_id      = t.dicatat_oleh;
GO

CREATE OR ALTER VIEW dbo.v_detail_supply AS
SELECT s.supply_id, s.no_supply, s.tanggal, s.nama_supplier,
       s.total_harga, s.waktu_pencatatan, s.dicatat_oleh, u.nama_lengkap AS pencatat,
       d.detail_id, d.produk_id, p.nama_produk, p.satuan, d.jumlah, d.harga_beli_satuan, d.subtotal
FROM dbo.detail_supply d
JOIN dbo.supply s ON s.supply_id = d.supply_id
JOIN dbo.produk p ON p.produk_id = d.produk_id
JOIN dbo.users  u ON u.user_id   = s.dicatat_oleh;
GO

CREATE OR ALTER VIEW dbo.v_histori_harga AS
SELECT r.riwayat_id, r.produk_id, p.nama_produk, r.harga_lama, r.harga_baru,
       r.waktu_perubahan, u.nama_lengkap AS diubah_oleh
FROM dbo.riwayat_harga r
JOIN dbo.produk p ON p.produk_id = r.produk_id
JOIN dbo.users  u ON u.user_id   = r.diubah_oleh;
GO

/* ============================================= 5.1 Stored Procedures */
CREATE OR ALTER PROCEDURE dbo.sp_rekap_penjualan
    @tanggal_awal DATE, @tanggal_akhir DATE,
    @total_transaksi INT OUTPUT, @total_nilai DECIMAL(16,2) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    IF @tanggal_awal IS NULL OR @tanggal_akhir IS NULL OR @tanggal_awal > @tanggal_akhir
        THROW 50005, 'ERR-VAL-05', 1;

    SELECT @total_transaksi = COUNT(*), @total_nilai = ISNULL(SUM(total_harga), 0)
    FROM dbo.transaksi WHERE tanggal BETWEEN @tanggal_awal AND @tanggal_akhir;

    SELECT tanggal, COUNT(*) AS jumlah_transaksi, SUM(total_harga) AS total_nilai
    FROM dbo.transaksi WHERE tanggal BETWEEN @tanggal_awal AND @tanggal_akhir
    GROUP BY tanggal ORDER BY tanggal;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_rekap_supply
    @tanggal_awal DATE, @tanggal_akhir DATE,
    @total_supply INT OUTPUT, @total_nilai DECIMAL(16,2) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    IF @tanggal_awal IS NULL OR @tanggal_akhir IS NULL OR @tanggal_awal > @tanggal_akhir
        THROW 50005, 'ERR-VAL-05', 1;

    SELECT @total_supply = COUNT(*), @total_nilai = ISNULL(SUM(total_harga), 0)
    FROM dbo.supply WHERE tanggal BETWEEN @tanggal_awal AND @tanggal_akhir;

    SELECT tanggal, COUNT(*) AS jumlah_supply, SUM(total_harga) AS total_nilai
    FROM dbo.supply WHERE tanggal BETWEEN @tanggal_awal AND @tanggal_akhir
    GROUP BY tanggal ORDER BY tanggal;
END
GO

/* ===================================================== 5.4 Hak akses
   Login aplikasi (simpen_user, dibuat di 01-...sql) berhak terbatas:
   - tidak boleh DELETE data master/transaksi (AC-07)
   - riwayat_harga & audit_log append-only (AC-12, BR-43)
   - detail_* boleh DELETE hanya untuk sinkronisasi item saat koreksi
   ===================================================================== */
GRANT SELECT, INSERT, UPDATE ON dbo.users            TO simpen_user;
GRANT SELECT, INSERT, UPDATE ON dbo.produk           TO simpen_user;
GRANT SELECT, INSERT, UPDATE ON dbo.transaksi        TO simpen_user;
GRANT SELECT, INSERT, UPDATE ON dbo.supply           TO simpen_user;
GRANT SELECT, INSERT         ON dbo.riwayat_harga    TO simpen_user;
GRANT SELECT, INSERT         ON dbo.audit_log        TO simpen_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON dbo.detail_transaksi TO simpen_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON dbo.detail_supply    TO simpen_user;

DENY DELETE         ON dbo.users         TO simpen_user;
DENY DELETE         ON dbo.produk        TO simpen_user;
DENY DELETE         ON dbo.transaksi     TO simpen_user;
DENY DELETE         ON dbo.supply        TO simpen_user;
DENY UPDATE, DELETE ON dbo.riwayat_harga TO simpen_user;
DENY UPDATE, DELETE ON dbo.audit_log     TO simpen_user;

GRANT SELECT  ON dbo.v_riwayat_transaksi TO simpen_user;
GRANT SELECT  ON dbo.v_riwayat_supply    TO simpen_user;
GRANT SELECT  ON dbo.v_detail_transaksi  TO simpen_user;
GRANT SELECT  ON dbo.v_detail_supply     TO simpen_user;
GRANT SELECT  ON dbo.v_histori_harga     TO simpen_user;
GRANT EXECUTE ON dbo.fn_harga_berlaku    TO simpen_user;
GRANT EXECUTE ON dbo.fn_nomor_tersedia   TO simpen_user;
GRANT EXECUTE ON dbo.sp_rekap_penjualan  TO simpen_user;
GRANT EXECUTE ON dbo.sp_rekap_supply     TO simpen_user;
GO
