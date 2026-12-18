import {
  DomainError,
  Paket,
  hasilDiizinkan,
  peringatanNilaiLangsung,
  peringatanPenawaran,
  validasiHasil,
  validasiKontrak,
} from '../../src/domain';
import { createSaleSchema } from '../../src/schemas/transactions';
import { createPackageSchema, autoPackageSchema } from '../../src/schemas/procurement';

const DARURAT = 'D0000000-0000-4000-8000-000000000001';
const dasar = {
  kondisi: 'NORMAL' as const,
  metode: 'PENGADAAN_LANGSUNG' as const,
  saluran: 'TATAP_MUKA' as const,
  jenis_pengadaan: 'BARANG' as const,
  tanggal_paket: '2026-12-01',
};

describe('Paket: dua sumbu kondisi dan metode', () => {
  it('positif: normal + pengadaan langsung tanpa dokumen = jalur langsung', () => {
    const p = new Paket(dasar);
    expect([p.jalur, p.kondisi, p.metode, p.noDokumen]).toEqual(['LANGSUNG', 'NORMAL', 'PENGADAAN_LANGSUNG', null]);
  });

  it.each([
    ['E_PURCHASING', 'LANGSUNG'],
    ['PENGADAAN_LANGSUNG', 'LANGSUNG'],
    ['PENUNJUKAN_LANGSUNG', 'LANGSUNG'],
    ['TENDER', 'TIDAK_LANGSUNG'],
  ] as const)('positif: metode %s masuk jalur %s', (metode, jalur) => {
    expect(new Paket({ ...dasar, metode, no_dokumen: 'TND-1' }).jalur).toBe(jalur);
  });

  it('negatif: tender tanpa kode tender ditolak', () => {
    expect(() => new Paket({ ...dasar, metode: 'TENDER', no_dokumen: '  ' })).toThrow(/Kode tender/);
  });

  it('negatif: kondisi khusus wajib status darurat dan nomor dokumen', () => {
    expect(() => new Paket({ ...dasar, kondisi: 'KHUSUS', no_dokumen: 'BA/1' })).toThrow(
      'Kondisi khusus wajib memilih status darurat.',
    );
    expect(() => new Paket({ ...dasar, kondisi: 'KHUSUS', darurat_id: DARURAT })).toThrow(
      /dokumen dasar pengadaan darurat/,
    );
    expect(new Paket({ ...dasar, kondisi: 'KHUSUS', darurat_id: DARURAT, no_dokumen: 'BA/1' }).kondisi).toBe('KHUSUS');
  });

  it('negatif: kondisi normal tidak boleh membawa status darurat', () => {
    expect(() => new Paket({ ...dasar, darurat_id: DARURAT })).toThrow('Status darurat hanya untuk kondisi khusus.');
  });

  it('negatif: HPS nol / batas penawaran sebelum tanggal paket ditolak', () => {
    expect(() => new Paket({ ...dasar, hps: 0 })).toThrow(DomainError);
    expect(() => new Paket({ ...dasar, batas_penawaran: '2026-11-30' })).toThrow(/Batas penawaran/);
  });

  it('metode di luar daftar (tender cepat / seleksi) ditolak skema', () => {
    for (const metode of ['TENDER_CEPAT', 'SELEKSI']) {
      const r = createPackageSchema.safeParse({
        nama_paket: 'A',
        instansi_id: '5113BBE5-C869-5987-B41C-C4C91F5FD89E',
        jenis_pengadaan: 'BARANG',
        metode,
        saluran: 'SPSE',
        tanggal_paket: '2026-12-01',
        no_dokumen: 'X',
      });
      expect(r.success).toBe(false);
    }
  });

  it('peringatan (bukan penolakan): darurat + tender, SPSE tanpa tender, HPS di atas batas', () => {
    const a = new Paket({ ...dasar, kondisi: 'KHUSUS', darurat_id: DARURAT, metode: 'TENDER', no_dokumen: 'X' });
    expect(a.peringatan.join(' ')).toMatch(/darurat biasanya memakai penunjukan langsung/i);
    const b = new Paket({ ...dasar, saluran: 'SPSE' });
    expect(b.peringatan.join(' ')).toMatch(/SPSE/);
    const c = new Paket({ ...dasar, hps: 250_000_000 });
    expect(c.peringatan.join(' ')).toMatch(/batas pengadaan langsung/);
    expect(new Paket({ ...dasar, hps: 100_000_000 }).peringatan).toEqual([]);
    expect(peringatanNilaiLangsung('KONSULTANSI', 'PENGADAAN_LANGSUNG', 150_000_000)).toHaveLength(1);
    expect(peringatanNilaiLangsung('KONSULTANSI', 'TENDER', 150_000_000)).toEqual([]);
  });
});

describe('Hasil penawaran', () => {
  const dasarHasil = { tanggal_hasil: '2026-12-10', tanggal_penawaran: '2026-12-05' };

  it('hasil yang diizinkan mengikuti metode', () => {
    expect(hasilDiizinkan('TENDER')).toEqual(['MENANG', 'KALAH', 'GUGUR']);
    expect(hasilDiizinkan('PENUNJUKAN_LANGSUNG')).toEqual(['DITUNJUK', 'GUGUR']);
  });

  it('negatif: KALAH tidak berlaku pada jalur langsung, MENANG tidak pada penunjukan', () => {
    expect(() =>
      validasiHasil({ metode: 'PENGADAAN_LANGSUNG', status: 'KALAH', alasan: 'harga tinggi sekali', ...dasarHasil }),
    ).toThrow(/DITUNJUK atau GUGUR/);
    expect(() => validasiHasil({ metode: 'TENDER', status: 'DITUNJUK', ...dasarHasil })).toThrow(
      /MENANG, KALAH, atau GUGUR/,
    );
  });

  it.each(['KALAH', 'GUGUR'])('negatif: %s wajib alasan minimal 5 karakter', (status) => {
    expect(() => validasiHasil({ metode: 'TENDER', status, alasan: ' ab ', ...dasarHasil })).toThrow(/Alasan wajib/);
    expect(validasiHasil({ metode: 'TENDER', status, alasan: '  harga   lebih tinggi ', ...dasarHasil }).alasan).toBe(
      'harga lebih tinggi',
    );
  });

  it('positif: MENANG menyimpan SPPBJ dan membuang alasan', () => {
    expect(
      validasiHasil({ metode: 'TENDER', status: 'MENANG', alasan: 'abaikan', no_sppbj: ' SPPBJ/1 ', ...dasarHasil }),
    ).toEqual({ alasan: null, no_sppbj: 'SPPBJ/1' });
  });

  it('negatif: tanggal hasil sebelum tanggal penawaran ditolak', () => {
    expect(() =>
      validasiHasil({
        metode: 'TENDER',
        status: 'MENANG',
        tanggal_hasil: '2026-12-01',
        tanggal_penawaran: '2026-12-05',
      }),
    ).toThrow(/Tanggal hasil/);
  });

  it('penawaran di atas HPS hanya peringatan', () => {
    expect(peringatanPenawaran(60_000_000, 50_000_000)).toHaveLength(1);
    expect(peringatanPenawaran(40_000_000, 50_000_000)).toEqual([]);
    expect(peringatanPenawaran(40_000_000, null)).toEqual([]);
  });
});

describe('Kontrak', () => {
  const menang = { status: 'MENANG', tanggal_hasil: '2026-12-10', nilai_penawaran: 1_000_000 };
  const dasarKontrak = {
    jenis_dokumen: 'SPK' as const,
    no_kontrak: 'SPK/1',
    tanggal_kontrak: '2026-12-11',
    nilai_kontrak: 1_000_000,
  };

  it('positif: kontrak dari penawaran menang', () => {
    expect(validasiKontrak(dasarKontrak, menang)).toEqual({ no_kontrak: 'SPK/1', peringatan: [] });
  });

  it('negatif: penawaran KALAH / GUGUR / DIAJUKAN tidak bisa dikontrakkan', () => {
    for (const status of ['KALAH', 'GUGUR', 'DIAJUKAN']) {
      expect(() => validasiKontrak(dasarKontrak, { ...menang, status })).toThrow(/MENANG atau DITUNJUK/);
    }
  });

  it('negatif: SPK / surat perjanjian wajib nomor, kuitansi tidak', () => {
    expect(() => validasiKontrak({ ...dasarKontrak, no_kontrak: ' ' }, menang)).toThrow(/Nomor kontrak/);
    expect(
      validasiKontrak({ ...dasarKontrak, jenis_dokumen: 'KUITANSI', no_kontrak: undefined }, menang).no_kontrak,
    ).toBeNull();
  });

  it('negatif: tanggal kontrak sebelum hasil / selesai sebelum mulai ditolak', () => {
    expect(() => validasiKontrak({ ...dasarKontrak, tanggal_kontrak: '2026-12-09' }, menang)).toThrow(
      /sebelum tanggal hasil/,
    );
    expect(() =>
      validasiKontrak({ ...dasarKontrak, tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-19' }, menang),
    ).toThrow(/selesai/);
  });

  it('nilai kontrak di atas penawaran hanya peringatan', () => {
    expect(validasiKontrak({ ...dasarKontrak, nilai_kontrak: 1_200_000 }, menang).peringatan).toHaveLength(1);
  });
});

describe('Skema penjualan: wajib terhubung ke paket', () => {
  const items = [{ produk_id: '5113BBE5-C869-5987-B41C-C4C91F5FD89E', jumlah: 1 }];
  const hariIni = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

  it('negatif: tanpa paket_id maupun paket_baru ditolak', () => {
    const r = createSaleSchema.safeParse({ tanggal: hariIni, items });
    expect(r.success).toBe(false);
  });

  it('negatif: paket_id dan paket_baru sekaligus ditolak', () => {
    const r = createSaleSchema.safeParse({
      tanggal: hariIni,
      items,
      paket_id: 'C0000000-0000-4000-8000-000000000001',
      paket_baru: {
        instansi_id: 'C0000000-0000-4000-8000-000000000002',
        metode: 'PENGADAAN_LANGSUNG',
        saluran: 'TATAP_MUKA',
      },
    });
    expect(r.success).toBe(false);
  });

  it('negatif: paket otomatis tidak boleh bermetode TENDER', () => {
    const r = autoPackageSchema.safeParse({
      instansi_id: 'C0000000-0000-4000-8000-000000000002',
      metode: 'TENDER',
      saluran: 'SPSE',
    });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r)).toMatch(/Paket Pengadaan/);
  });

  it('positif: paket otomatis jalur langsung, default NORMAL + KUITANSI + BARANG', () => {
    const r = autoPackageSchema.parse({
      instansi_id: 'C0000000-0000-4000-8000-000000000002',
      metode: 'E_PURCHASING',
      saluran: 'SIPLAH',
    });
    expect(r).toMatchObject({ kondisi: 'NORMAL', jenis_dokumen: 'KUITANSI', jenis_pengadaan: 'BARANG' });
  });
});
