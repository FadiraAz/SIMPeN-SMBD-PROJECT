import { DomainError, Produk } from '../../src/domain';

describe('Produk: harga jual otomatis dari harga masuk', () => {
  it('positif: 110.000 + operasional 5% + untung 10% = 126.500, + PPN 11% = 140.415', () => {
    expect(Produk.hitungHarga(110000)).toEqual({
      harga_modal: 110000,
      biaya_operasional: 5500,
      untung: 11000,
      harga_sebelum_ppn: 126500,
      ppn: 13915,
      harga_jual: 140415,
    });
  });

  it('positif: komponen dibulatkan ke rupiah', () => {
    const r = Produk.hitungHarga(18655);
    expect(r.biaya_operasional).toBe(933); // 932,75
    expect(r.untung).toBe(1866); // 1.865,5
    expect(r.harga_sebelum_ppn).toBe(21454);
    expect(r.ppn).toBe(2360); // 2.359,94
    expect(r.harga_jual).toBe(23814);
  });

  it('positif: harga jual selalu lebih besar dari harga masuk (tidak bisa jual rugi)', () => {
    for (const modal of [10, 999, 18655, 110000, 7_500_000]) {
      expect(Produk.hitungHarga(modal).harga_jual).toBeGreaterThan(modal);
    }
  });

  it('positif: mengubah harga masuk ikut mengubah harga jual', () => {
    const p = new Produk({ nama_produk: 'Kursi Siswa', kategori: 'ALPER', satuan: 'unit', harga_modal: 100000 });
    expect(p.hargaJual).toBe(127650);
    expect(p.ubahHargaModal(110000)).toBe(true);
    expect(p.hargaJual).toBe(140415);
    expect(p.ubahHargaModal(110000)).toBe(false);
  });

  it.each([0, -5000, Number.NaN])('negatif: constructor menolak harga masuk %p', (harga) => {
    expect(() => new Produk({ nama_produk: 'Pulpen', kategori: 'ATK', satuan: 'pcs', harga_modal: harga })).toThrow(
      DomainError,
    );
  });

  it('negatif: constructor menolak nama kosong', () => {
    expect(() => new Produk({ nama_produk: '  ', kategori: 'ATK', satuan: 'pcs', harga_modal: 1000 })).toThrow(
      'Kolom Nama Produk wajib diisi.',
    );
  });
});
