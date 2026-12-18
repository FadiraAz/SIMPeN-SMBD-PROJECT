import { hitungGaji, hitungPphTahunan, hitungPkp, PTKP_TK0 } from '../../src/domain';

describe('PPh 21 pegawai tetap (metode tahunan, TK/0)', () => {
  it('PTKP TK/0 = Rp54.000.000', () => {
    expect(PTKP_TK0).toBe(54_000_000);
  });

  it('positif: gaji Rp4.000.000 (setahun 48 juta) di bawah PTKP -> PPh 0', () => {
    expect(hitungGaji(4_000_000)).toMatchObject({ pkp: 0, pph21: 0, gaji_bersih: 4_000_000 });
  });

  it('positif: Rp5.000.000 -> PKP 6 juta x 5% = 300.000/tahun = 25.000/bulan', () => {
    expect(hitungGaji(5_000_000)).toMatchObject({
      pkp: 6_000_000,
      pph21_tahunan: 300_000,
      pph21: 25_000,
      gaji_bersih: 4_975_000,
    });
  });

  it('positif: Rp8.000.000 -> PKP 42 juta x 5% = 2,1 juta/tahun = 175.000/bulan', () => {
    expect(hitungGaji(8_000_000)).toMatchObject({ pkp: 42_000_000, pph21: 175_000, gaji_bersih: 7_825_000 });
  });

  it('positif: gaji pokok + tunjangan dijumlahkan sebagai bruto', () => {
    expect(hitungGaji(4_000_000, 1_000_000)).toMatchObject({ bruto: 5_000_000, pph21: 25_000, gaji_bersih: 4_975_000 });
  });

  it('batas: tepat PTKP (4,5 juta/bulan) -> PPh 0; sedikit di atasnya mulai dipajaki', () => {
    expect(hitungGaji(4_500_000).pph21).toBe(0);
    expect(hitungGaji(4_500_001).pph21).toBe(0); // 12 rupiah PKP x 5% < 1 rupiah/bulan, dibulatkan ke bawah
    expect(hitungGaji(4_600_000).pph21).toBe(5_000);
  });

  it('progresif lintas lapisan: PKP 100 juta = 3 juta (5% x 60 jt) + 6 juta (15% x 40 jt)', () => {
    expect(hitungPphTahunan(100_000_000)).toBe(9_000_000);
    expect(hitungPphTahunan(300_000_000)).toBe(3_000_000 + 28_500_000 + 12_500_000);
  });

  it('hitungPkp tidak pernah negatif', () => {
    expect(hitungPkp(1_000_000)).toBe(0);
    expect(hitungPkp(5_000_000)).toBe(6_000_000);
  });

  it('negatif: gaji pokok nol / tunjangan negatif ditolak', () => {
    expect(() => hitungGaji(0)).toThrow('Gaji pokok harus lebih dari 0.');
    expect(() => hitungGaji(1_000_000, -1)).toThrow('Tunjangan tidak boleh negatif.');
  });
});
