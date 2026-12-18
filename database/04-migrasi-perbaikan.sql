/* =====================================================================
   SIMPeN — Migrasi 04: perbaikan setelah demo (Desember 2026)
   Jalankan SETELAH 01, 02, dan 03. Aman dijalankan ulang (idempoten).
   Pasangan rollback: 04-rollback-perbaikan.sql

   Isi:
   1. produk.harga_modal        harga masuk (harga beli dari supplier)
      riwayat_harga.harga_modal_lama / harga_modal_baru
   2. Harga jual dihitung dari harga masuk:
         operasional = 5%  x harga masuk
         untung      = 10% x harga masuk
         harga dasar = harga masuk + operasional + untung
         PPN         = 11% x harga dasar
         harga jual  = harga dasar + PPN
      Setiap komponen dibulatkan ke rupiah. Rumus yang sama ada di
      backend/src/domain/Produk.ts. Jika persentase diubah, ubah keduanya.
   3. Nomor transaksi & supply otomatis: TRX-YYYYMMDD-0001 / SUP-YYYYMMDD-0001
      YYYYMMDD = tanggal PENCATATAN (hari data diinput, WIB), bukan tanggal
      transaksi, sehingga nomor tetap walau tanggal transaksi dikoreksi.
      (tabel nomor_urut + dbo.sp_nomor_berikutnya)
   4. Kolom nota_path pada transaksi dan supply (upload nota)
   5. Peran hanya 3: SUPERADMIN (pemilik), ADMIN, KASIR. Akun USER lama -> KASIR.
   6. Produk kembar (nama + satuan sama, tanpa beda huruf besar-kecil) ditolak:
      kolom bantu + unique index UX_produk_nama_satuan. Produk kembar lama
      diberi akhiran "(duplikat N)" dan dinonaktifkan sebelum index dipasang.
   7. Semua aksi tulis tercatat di audit_log: catat/koreksi/upload nota transaksi
      & supply, tambah/ubah/status produk (selain login, akun, dan pengguna).
      Kolom baru audit_log.data_id (id data) dan audit_log.keterangan (ringkasan).

   Jalankan dengan akun admin SQL Server (sa / Windows Authentication).
   Setelah menjalankan ulang 03-seed.sql, jalankan lagi skrip ini agar
   harga masuk produk contoh terisi.
   ===================================================================== */
USE DBsimpen;
GO
-- Wajib ON untuk tabel yang punya index di kolom hitung (produk.nama_kunci).
-- sqlcmd defaultnya QUOTED_IDENTIFIER OFF, jadi diset di sini.
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO

-- ---------------------------------------------------------- 0. peran
-- Peran: hanya 3 -> SUPERADMIN (pemilik), ADMIN, KASIR (dulu bernama USER).
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'CK_users_peran' AND definition LIKE '%''USER''%')
BEGIN
    ALTER TABLE dbo.users DROP CONSTRAINT CK_users_peran;
END
GO
UPDATE dbo.users SET peran = 'KASIR' WHERE peran = 'USER';
IF OBJECT_ID('dbo.CK_users_peran', 'C') IS NULL
BEGIN
    ALTER TABLE dbo.users ADD CONSTRAINT CK_users_peran
        CHECK (peran IN ('SUPERADMIN', 'ADMIN', 'KASIR'));
END
GO

-- ------------------------------------------------ 1. kolom harga masuk
IF COL_LENGTH('dbo.produk', 'harga_modal') IS NULL
BEGIN
    ALTER TABLE dbo.produk ADD harga_modal DECIMAL(14,2) NULL;
END
GO
IF OBJECT_ID('dbo.CK_produk_harga_modal', 'C') IS NULL
BEGIN
    ALTER TABLE dbo.produk ADD CONSTRAINT CK_produk_harga_modal
        CHECK (harga_modal IS NULL OR harga_modal > 0);
END
GO

IF COL_LENGTH('dbo.riwayat_harga', 'harga_modal_lama') IS NULL
BEGIN
    ALTER TABLE dbo.riwayat_harga ADD
        harga_modal_lama DECIMAL(14,2) NULL,
        harga_modal_baru DECIMAL(14,2) NULL;
END
GO

-- ---------------------------------------- 2. function hitung harga jual
CREATE OR ALTER FUNCTION dbo.fn_hitung_harga_jual (@harga_modal DECIMAL(14,2))
RETURNS DECIMAL(14,2)
AS
BEGIN
    DECLARE @operasional DECIMAL(14,2) = ROUND(@harga_modal * 0.05, 0);
    DECLARE @untung      DECIMAL(14,2) = ROUND(@harga_modal * 0.10, 0);
    DECLARE @dasar       DECIMAL(14,2) = @harga_modal + @operasional + @untung;
    DECLARE @ppn         DECIMAL(14,2) = ROUND(@dasar * 0.11, 0);
    RETURN @dasar + @ppn;
END
GO

-- ------------------------------- 3. isi harga masuk untuk produk lama
-- Cadangan harga jual lama, dipakai oleh skrip rollback.
IF OBJECT_ID('dbo.migrasi04_harga_lama', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.migrasi04_harga_lama (
        produk_id  UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_migrasi04_harga_lama PRIMARY KEY,
        harga_jual DECIMAL(14,2)    NOT NULL,
        riwayat_id UNIQUEIDENTIFIER NULL     -- baris riwayat yang dibuat migrasi ini
    );
END
GO

BEGIN TRANSACTION;

DECLARE @pengubah UNIQUEIDENTIFIER =
    (SELECT TOP 1 user_id FROM dbo.users WHERE peran = 'SUPERADMIN' ORDER BY created_at);

-- Harga masuk: harga beli supply terakhir; bila belum pernah di-supply,
-- dihitung mundur dari harga jual (harga jual / 1,2765).
DECLARE @isi TABLE (produk_id UNIQUEIDENTIFIER PRIMARY KEY, harga_jual_lama DECIMAL(14,2), harga_modal DECIMAL(14,2));

INSERT INTO @isi (produk_id, harga_jual_lama, harga_modal)
SELECT p.produk_id, p.harga_jual,
       COALESCE(
         (SELECT TOP 1 d.harga_beli_satuan
            FROM dbo.detail_supply d JOIN dbo.supply s ON s.supply_id = d.supply_id
           WHERE d.produk_id = p.produk_id
           ORDER BY s.tanggal DESC, s.waktu_pencatatan DESC),
         ROUND(p.harga_jual / (1.15 * 1.11), 0))
FROM dbo.produk p
WHERE p.harga_modal IS NULL;

-- Harga modal hasil hitung mundur minimal Rp 1.
UPDATE @isi SET harga_modal = 1 WHERE harga_modal < 1;

INSERT INTO dbo.migrasi04_harga_lama (produk_id, harga_jual)
SELECT i.produk_id, i.harga_jual_lama FROM @isi i
WHERE NOT EXISTS (SELECT 1 FROM dbo.migrasi04_harga_lama m WHERE m.produk_id = i.produk_id);

UPDATE p
SET harga_modal = i.harga_modal,
    harga_jual  = dbo.fn_hitung_harga_jual(i.harga_modal),
    updated_at  = SYSDATETIME()
FROM dbo.produk p JOIN @isi i ON i.produk_id = p.produk_id;

-- Catat histori bila harga jual berubah karena aturan baru.
IF @pengubah IS NOT NULL
BEGIN
    DECLARE @riwayat TABLE (riwayat_id UNIQUEIDENTIFIER, produk_id UNIQUEIDENTIFIER);

    INSERT INTO dbo.riwayat_harga (produk_id, harga_lama, harga_baru, harga_modal_lama, harga_modal_baru, diubah_oleh)
    OUTPUT INSERTED.riwayat_id, INSERTED.produk_id INTO @riwayat
    SELECT i.produk_id, i.harga_jual_lama, dbo.fn_hitung_harga_jual(i.harga_modal), NULL, i.harga_modal, @pengubah
    FROM @isi i
    WHERE dbo.fn_hitung_harga_jual(i.harga_modal) <> i.harga_jual_lama;

    UPDATE m SET riwayat_id = r.riwayat_id
    FROM dbo.migrasi04_harga_lama m JOIN @riwayat r ON r.produk_id = m.produk_id
    WHERE m.riwayat_id IS NULL;
END

COMMIT TRANSACTION;
GO

-- -------------------------------------------- 4. nota (upload bukti)
IF COL_LENGTH('dbo.transaksi', 'nota_path') IS NULL
    ALTER TABLE dbo.transaksi ADD nota_path NVARCHAR(260) NULL;
GO
IF COL_LENGTH('dbo.supply', 'nota_path') IS NULL
    ALTER TABLE dbo.supply ADD nota_path NVARCHAR(260) NULL;
GO

-- ------------------------------------------ 5. nomor otomatis per hari
IF OBJECT_ID('dbo.nomor_urut', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.nomor_urut (
        jenis    VARCHAR(10) NOT NULL
            CONSTRAINT CK_nomor_urut_jenis CHECK (jenis IN ('TRANSAKSI', 'SUPPLY')),
        tanggal  DATE        NOT NULL,
        terakhir INT         NOT NULL,
        CONSTRAINT PK_nomor_urut PRIMARY KEY (jenis, tanggal)
    );
END
GO

/* Nomor berikutnya untuk satu jenis dan tanggal pencatatan, mis. TRX-20261209-0003.
   @tanggal diisi backend dengan tanggal hari ini (WIB), bukan tanggal transaksi.
   Dipanggil backend di dalam transaksi yang sama dengan INSERT, sehingga
   UPDLOCK/HOLDLOCK mencegah dua kasir mendapat nomor yang sama. */
CREATE OR ALTER PROCEDURE dbo.sp_nomor_berikutnya
    @jenis VARCHAR(10), @tanggal DATE, @nomor NVARCHAR(50) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    IF @jenis NOT IN ('TRANSAKSI', 'SUPPLY') THROW 50006, 'Jenis nomor tidak dikenal.', 1;

    DECLARE @prefix NVARCHAR(20) =
        CASE @jenis WHEN 'TRANSAKSI' THEN N'TRX-' ELSE N'SUP-' END
        + CONVERT(NVARCHAR(8), @tanggal, 112) + N'-';
    DECLARE @urut INT;

    SELECT @urut = terakhir FROM dbo.nomor_urut WITH (UPDLOCK, HOLDLOCK)
    WHERE jenis = @jenis AND tanggal = @tanggal;

    IF @urut IS NULL
    BEGIN
        -- Mulai dari nomor terbesar yang sudah ada (bila ada data lama berformat sama).
        IF @jenis = 'TRANSAKSI'
            SELECT @urut = MAX(TRY_CAST(SUBSTRING(no_transaksi, LEN(@prefix) + 1, 10) AS INT))
            FROM dbo.transaksi WITH (UPDLOCK, HOLDLOCK) WHERE no_transaksi LIKE @prefix + N'%';
        ELSE
            SELECT @urut = MAX(TRY_CAST(SUBSTRING(no_supply, LEN(@prefix) + 1, 10) AS INT))
            FROM dbo.supply WITH (UPDLOCK, HOLDLOCK) WHERE no_supply LIKE @prefix + N'%';

        SET @urut = ISNULL(@urut, 0) + 1;
        INSERT INTO dbo.nomor_urut (jenis, tanggal, terakhir) VALUES (@jenis, @tanggal, @urut);
    END
    ELSE
    BEGIN
        SET @urut = @urut + 1;
        UPDATE dbo.nomor_urut SET terakhir = @urut WHERE jenis = @jenis AND tanggal = @tanggal;
    END

    -- 4 digit (0001..9999); lebih dari itu tetap ditulis lengkap.
    SET @nomor = @prefix + CASE WHEN @urut > 9999 THEN CAST(@urut AS NVARCHAR(10))
                                ELSE RIGHT(N'0000' + CAST(@urut AS NVARCHAR(10)), 4) END;
END
GO

-- ----------------------------------------- 6. view histori harga baru
CREATE OR ALTER VIEW dbo.v_histori_harga AS
SELECT r.riwayat_id, r.produk_id, p.nama_produk, r.harga_lama, r.harga_baru,
       r.harga_modal_lama, r.harga_modal_baru,
       r.waktu_perubahan, u.nama_lengkap AS diubah_oleh
FROM dbo.riwayat_harga r
JOIN dbo.produk p ON p.produk_id = r.produk_id
JOIN dbo.users  u ON u.user_id   = r.diubah_oleh;
GO

-- ------------------------------------------------------ 7. hak akses
GRANT SELECT, INSERT, UPDATE ON dbo.nomor_urut          TO simpen_user;
DENY  DELETE                 ON dbo.nomor_urut          TO simpen_user;
GRANT EXECUTE                ON dbo.sp_nomor_berikutnya TO simpen_user;
GRANT EXECUTE                ON dbo.fn_hitung_harga_jual TO simpen_user;
GO

-- ------------------------------------------- 8. produk kembar ditolak
IF COL_LENGTH('dbo.produk', 'nama_kunci') IS NULL
    ALTER TABLE dbo.produk ADD
        nama_kunci   AS UPPER(LTRIM(RTRIM(nama_produk))) PERSISTED,
        satuan_kunci AS UPPER(LTRIM(RTRIM(satuan)))      PERSISTED;
GO

-- Bersihkan kembar lama: yang paling awal dibuat dipertahankan, sisanya
-- diberi akhiran "(duplikat N)" dan dinonaktifkan (tidak dihapus karena
-- mungkin sudah dipakai di transaksi/supply).
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_produk_nama_satuan' AND object_id = OBJECT_ID('dbo.produk'))
BEGIN
    ;WITH kembar AS (
        SELECT produk_id,
               ROW_NUMBER() OVER (PARTITION BY nama_kunci, satuan_kunci ORDER BY created_at, produk_id) AS urut
        FROM dbo.produk
    )
    UPDATE p
    SET nama_produk = LEFT(LTRIM(RTRIM(p.nama_produk)), 130) + N' (duplikat ' + CAST(k.urut AS NVARCHAR(10)) + N')',
        status = 'NONAKTIF',
        updated_at = SYSDATETIME()
    FROM dbo.produk p JOIN kembar k ON k.produk_id = p.produk_id
    WHERE k.urut > 1;

    CREATE UNIQUE INDEX UX_produk_nama_satuan ON dbo.produk (nama_kunci, satuan_kunci);
END
GO

-- ------------------------------- 9. audit log untuk semua aksi tulis
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'CK_audit_log_action' AND definition NOT LIKE '%PRODUCT_STATUS_CHANGED%')
    ALTER TABLE dbo.audit_log DROP CONSTRAINT CK_audit_log_action;
GO
IF OBJECT_ID('dbo.CK_audit_log_action', 'C') IS NULL
    ALTER TABLE dbo.audit_log ADD CONSTRAINT CK_audit_log_action CHECK (action_type IN (
        'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT', 'ACCESS_DENIED',
        'ACCOUNT_UPDATED', 'PASSWORD_CHANGED',
        'USER_CREATED', 'USER_UPDATED', 'USER_STATUS_CHANGED',
        'SALE_CREATED', 'SALE_UPDATED', 'SALE_NOTA_UPLOADED',
        'SUPPLY_CREATED', 'SUPPLY_UPDATED', 'SUPPLY_NOTA_UPLOADED',
        'PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_STATUS_CHANGED'));
GO
IF COL_LENGTH('dbo.audit_log', 'data_id') IS NULL
    ALTER TABLE dbo.audit_log ADD
        data_id    UNIQUEIDENTIFIER NULL,  -- id transaksi / supply / produk / pengguna yang diubah
        keterangan NVARCHAR(300)    NULL;  -- ringkasan, mis. "TRX-20261210-0001 · diubah: tanggal"
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_audit_log_action' AND object_id = OBJECT_ID('dbo.audit_log'))
    CREATE INDEX IX_audit_log_action ON dbo.audit_log (action_type, created_at);
GO

/* ---------- Cek cepat ---------- */
SELECT COUNT(*) AS produk_tanpa_harga_masuk FROM dbo.produk WHERE harga_modal IS NULL;
SELECT TOP 5 nama_produk, harga_modal, harga_jual FROM dbo.produk ORDER BY nama_produk;
GO
