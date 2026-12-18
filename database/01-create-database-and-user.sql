/* =====================================================================
   SIMPeN — Membuat database dan login aplikasi.
   Password TIDAK ditulis di skrip ini (keamanan: jangan hardcode kredensial).
   Nilainya dikirim sebagai variabel SQLCMD $(DB_PASSWORD), dan harus sama
   dengan DB_PASSWORD di backend/.env.

   - sqlcmd (VPS):
       sqlcmd -S localhost -U sa -i 01-create-database-and-user.sql -v DB_PASSWORD="isi-password-kuat"
   - SSMS (lokal): menu Query > SQLCMD Mode, lalu hapus tanda -- pada baris
     :setvar di bawah dan ganti nilainya. Jangan commit nilai aslinya.
   ===================================================================== */
-- :setvar DB_PASSWORD "ganti-dengan-password-kuat"

USE master;
GO

-- 1) Database aplikasi (TSD 2.1: DBsimpen untuk Development).
IF DB_ID('DBsimpen') IS NULL
BEGIN
    CREATE DATABASE DBsimpen;
END
GO

-- 2) Login aplikasi (SQL Authentication -> SQL Server harus Mixed Mode).
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = 'simpen_user')
BEGIN
    CREATE LOGIN simpen_user
        WITH PASSWORD = N'$(DB_PASSWORD)',
             DEFAULT_DATABASE = DBsimpen,
             CHECK_POLICY = OFF;
END
GO

-- 3) User di dalam database. Hak akses per tabel diberikan di 02-schema.sql
--    (hak terbatas sesuai TSD: tanpa DELETE).
USE DBsimpen;
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'simpen_user')
BEGIN
    CREATE USER simpen_user FOR LOGIN simpen_user;
END
GO