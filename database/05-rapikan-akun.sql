/* =====================================================================
   SIMPeN — Merapikan akun: hanya 3 pengguna
   - Hapus akun lama "Super Administrator" (superadmin@simpen.test).
   - Akun pemilik (pemilik@simpen.test) tetap SUPERADMIN, namanya menjadi Mujazin.

   Jalankan dengan akun admin SQL Server (sa / Windows Authentication),
   SETELAH 04-migrasi-perbaikan.sql. Aman dijalankan ulang.

   Data yang pernah dicatat akun superadmin@simpen.test (transaksi, supply,
   histori harga) dipindahkan ke akun pemilik, karena akun itu hanya akun
   pengembang. Baris audit log-nya tetap ada (email tetap tercatat), hanya
   tautan user_id-nya dikosongkan.
   ===================================================================== */
USE DBsimpen;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;

DECLARE @pemilik UNIQUEIDENTIFIER = (SELECT user_id FROM dbo.users WHERE email = N'pemilik@simpen.test');
DECLARE @lama    UNIQUEIDENTIFIER = (SELECT user_id FROM dbo.users WHERE email = N'superadmin@simpen.test');

IF @pemilik IS NULL
    THROW 50010, 'Akun pemilik@simpen.test tidak ditemukan. Jalankan 03-seed.sql terlebih dahulu.', 1;

UPDATE dbo.users
SET nama_lengkap = N'Mujazin', peran = 'SUPERADMIN', is_active = 1
WHERE user_id = @pemilik;

IF @lama IS NOT NULL
BEGIN
    UPDATE dbo.transaksi     SET dicatat_oleh = @pemilik WHERE dicatat_oleh = @lama;
    UPDATE dbo.supply        SET dicatat_oleh = @pemilik WHERE dicatat_oleh = @lama;
    UPDATE dbo.riwayat_harga SET diubah_oleh  = @pemilik WHERE diubah_oleh  = @lama;
    UPDATE dbo.audit_log     SET user_id      = NULL     WHERE user_id      = @lama;
    DELETE FROM dbo.users WHERE user_id = @lama;
END

COMMIT TRANSACTION;
GO

/* ---------- Cek: harus 3 baris (Mujazin, Rina Wulandari, Sari Lestari) ---------- */
SELECT nama_lengkap, email, peran, is_active FROM dbo.users ORDER BY peran DESC, nama_lengkap;
GO
