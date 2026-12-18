/* =====================================================================
   SIMPeN — Contoh data pengadaan (OPSIONAL, untuk demo & uji layar Paket/Rekap tender)
   Jalankan SETELAH 08-pengadaan.sql (dan 03-seed.sql). Aman dijalankan ulang:
   data contoh dikenali dari nomor paket berawalan 'PKT-CONTOH-'.
   Berisi: tender MENANG (+kontrak), tender KALAH, tender GUGUR, penunjukan langsung
   kondisi KHUSUS (darurat), dan satu paket yang masih tahap penawaran.
   Jangan jalankan di data nyata. Jalankan dengan akun admin SQL Server.
   ===================================================================== */
USE DBsimpen;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO

IF OBJECT_ID('dbo.paket_pengadaan', 'U') IS NULL
    THROW 50030, 'Jalankan 08-pengadaan.sql terlebih dahulu.', 1;
GO

DECLARE @pr UNIQUEIDENTIFIER = (SELECT TOP 1 perusahaan_id FROM dbo.perusahaan_mitra ORDER BY created_at);
DECLARE @owner UNIQUEIDENTIFIER = 'A1000000-0000-4000-8000-000000000002';   -- Superadmin (pemilik)
DECLARE @kasir UNIQUEIDENTIFIER = 'A1000000-0000-4000-8000-000000000003';

IF NOT EXISTS (SELECT 1 FROM dbo.paket_pengadaan WHERE no_paket LIKE N'PKT-CONTOH-%')
   AND EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @owner)
   AND EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @kasir)
BEGIN
    -- Instansi contoh (dipakai ulang bila namanya sudah ada)
    INSERT INTO dbo.instansi_pembeli (nama, jenis)
    SELECT v.nama, v.jenis
    FROM (VALUES
        (N'SMP Negeri 1 Boyolali',  'SEKOLAH'),
        (N'SMA Negeri 2 Klaten',    'SEKOLAH'),
        (N'Dinas Pendidikan Kabupaten Sukoharjo', 'PEMERINTAH_DAERAH')
    ) AS v(nama, jenis)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.instansi_pembeli i WHERE i.nama_kunci = UPPER(v.nama));

    DECLARE @i1 UNIQUEIDENTIFIER = (SELECT instansi_id FROM dbo.instansi_pembeli WHERE nama_kunci = UPPER(N'SMP Negeri 1 Boyolali'));
    DECLARE @i2 UNIQUEIDENTIFIER = (SELECT instansi_id FROM dbo.instansi_pembeli WHERE nama_kunci = UPPER(N'SMA Negeri 2 Klaten'));
    DECLARE @i3 UNIQUEIDENTIFIER = (SELECT instansi_id FROM dbo.instansi_pembeli WHERE nama_kunci = UPPER(N'Dinas Pendidikan Kabupaten Sukoharjo'));

    DECLARE @d UNIQUEIDENTIFIER = NEWID();
    INSERT INTO dbo.status_darurat (darurat_id, jenis_bencana, nama_kejadian, no_sk, tanggal_sk, penetap, wilayah, berlaku_dari, berlaku_sampai, created_by)
    VALUES (@d, 'BENCANA_ALAM', N'Banjir bandang (contoh)', N'CONTOH/SK-DARURAT/2026/01', '2026-11-01', 'DAERAH',
            N'Kabupaten Klaten', '2026-11-01', '2026-12-31', @owner);

    DECLARE @p1 UNIQUEIDENTIFIER = NEWID(), @p2 UNIQUEIDENTIFIER = NEWID(), @p3 UNIQUEIDENTIFIER = NEWID(),
            @p4 UNIQUEIDENTIFIER = NEWID(), @p5 UNIQUEIDENTIFIER = NEWID();

    INSERT INTO dbo.paket_pengadaan (paket_id, no_paket, nama_paket, perusahaan_id, instansi_id, jenis_pengadaan, kondisi, darurat_id,
                                     metode, saluran, no_dokumen, hps, tanggal_paket, batas_penawaran, created_by)
    VALUES
      (@p1, N'PKT-CONTOH-0001', N'Pengadaan buku perpustakaan (contoh)', @pr, @i1, 'BARANG', 'NORMAL', NULL,
       'TENDER', 'SPSE', N'TND-2026-0101', 52000000, '2026-10-01', '2026-10-10', @kasir),
      (@p2, N'PKT-CONTOH-0002', N'Pengadaan alat peraga IPA (contoh)', @pr, @i2, 'BARANG', 'NORMAL', NULL,
       'TENDER', 'SPSE', N'TND-2026-0102', 80000000, '2026-10-05', '2026-10-15', @kasir),
      (@p3, N'PKT-CONTOH-0003', N'Pengadaan meja kursi siswa (contoh)', @pr, @i3, 'BARANG', 'NORMAL', NULL,
       'TENDER', 'SPSE', N'TND-2026-0103', 120000000, '2026-10-08', '2026-10-20', @kasir),
      (@p4, N'PKT-CONTOH-0004', N'Perlengkapan belajar pascabanjir (contoh)', @pr, @i2, 'BARANG', 'KHUSUS', @d,
       'PENUNJUKAN_LANGSUNG', 'TATAP_MUKA', N'BA-DARURAT/2026/11', 35000000, '2026-11-10', NULL, @kasir),
      (@p5, N'PKT-CONTOH-0005', N'Pengadaan komputer laboratorium (contoh)', @pr, @i1, 'BARANG', 'NORMAL', NULL,
       'TENDER', 'SPSE', N'TND-2026-0104', 150000000, '2026-12-01', '2026-12-20', @kasir);

    DECLARE @w1 UNIQUEIDENTIFIER = NEWID(), @w4 UNIQUEIDENTIFIER = NEWID();

    INSERT INTO dbo.penawaran (penawaran_id, paket_id, no_penawaran, tanggal_penawaran, nilai_penawaran, status, alasan, tanggal_hasil,
                               no_sppbj, tanggal_sppbj, hasil_dicatat_oleh, hasil_dicatat_pada, dicatat_oleh)
    VALUES
      (@w1, @p1, N'BMG/PNW/2026/101', '2026-10-09', 49500000, 'MENANG', NULL, '2026-10-18',
       N'SPPBJ/2026/101', '2026-10-19', @owner, '2026-10-18T10:00:00', @kasir),
      (NEWID(), @p2, N'BMG/PNW/2026/102', '2026-10-14', 78000000, 'KALAH', N'Harga penawaran lebih tinggi dari pemenang', '2026-10-24',
       NULL, NULL, @owner, '2026-10-24T10:00:00', @kasir),
      (NEWID(), @p3, N'BMG/PNW/2026/103', '2026-10-19', 118000000, 'GUGUR', N'Dokumen teknis tidak lengkap', '2026-10-28',
       NULL, NULL, @owner, '2026-10-28T10:00:00', @kasir),
      (@w4, @p4, N'BMG/PNW/2026/104', '2026-11-10', 34500000, 'DITUNJUK', NULL, '2026-11-11',
       N'SPPBJ/2026/104', '2026-11-11', @owner, '2026-11-11T10:00:00', @kasir),
      (NEWID(), @p5, N'BMG/PNW/2026/105', '2026-12-10', 146000000, 'DIAJUKAN', NULL, NULL,
       NULL, NULL, NULL, NULL, @kasir);

    INSERT INTO dbo.kontrak (paket_id, penawaran_id, jenis_dokumen, no_kontrak, tanggal_kontrak, nilai_kontrak, tanggal_mulai, tanggal_selesai, dicatat_oleh)
    VALUES
      (@p1, @w1, 'SURAT_PERJANJIAN', N'KONTRAK/2026/101', '2026-10-22', 49500000, '2026-10-23', '2026-12-22', @kasir),
      (@p4, @w4, 'SPK', N'SPK/2026/104', '2026-11-12', 34500000, '2026-11-12', '2026-11-30', @kasir);
END
GO

SELECT no_paket, nama_paket, metode, kondisi, status_paket FROM dbo.v_paket WHERE no_paket LIKE N'PKT-CONTOH-%' ORDER BY no_paket;
GO
PRINT 'Contoh data pengadaan selesai.';
GO
