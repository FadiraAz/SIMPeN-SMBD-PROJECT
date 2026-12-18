import { DomainError, ItemPencatatan, MAX_JUMLAH, Pencatatan, Penjualan, Supply } from '../../src/domain';

const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';

describe('Pencatatan (class induk) dan turunannya', () => {
  it('positif: hitungTotal = Σ jumlah × harga (tanpa selisih pecahan)', () => {
    const jual = new Penjualan({ tanggal: '2026-12-05' });
    jual.tambahItem(new ItemPencatatan(P1, 3, 0.1));
    jual.tambahItem(new ItemPencatatan(P2, 2, 140415));
    expect(jual.hitungTotal()).toBe(280830.3);
  });

  it('negatif: total tanpa item ditolak', () => {
    const s = new Supply({ tanggal: '2026-12-05', nama_supplier: 'CV A' });
    expect(() => s.hitungTotal()).toThrow(DomainError);
  });

  it.each([0, -1, 1.5])('negatif: jumlah %p ditolak', (jumlah) => {
    expect(() => new ItemPencatatan(P1, jumlah, 1000)).toThrow('Jumlah harus berupa angka lebih dari 0.');
  });

  it('negatif: harga negatif ditolak', () => {
    expect(() => new ItemPencatatan(P1, 1, -100)).toThrow(DomainError);
  });

  it('polymorphism: awalan nomor berbeda per jenis', () => {
    const items: Pencatatan[] = [
      new Penjualan({ tanggal: '2026-12-05' }),
      new Supply({ tanggal: '2026-12-05', nama_supplier: 'B' }),
    ];
    expect(items.map((p) => [p.jenis, p.awalanNomor])).toEqual([
      ['TRANSAKSI', 'TRX'],
      ['SUPPLY', 'SUP'],
    ]);
  });

  it('positif: format nomor otomatis TRX-YYYYMMDD-0001', () => {
    expect(Pencatatan.formatNomor('TRX', '2026-12-05', 1)).toBe('TRX-20261205-0001');
    expect(Pencatatan.formatNomor('SUP', '2026-01-31', 27)).toBe('SUP-20260131-0027');
  });

  it('negatif: nomor dengan awalan salah / ditetapkan dua kali ditolak', () => {
    const s = new Supply({ tanggal: '2026-12-05', nama_supplier: 'B' });
    expect(() => s.tetapkanNomor('TRX-20261205-0001')).toThrow();
    s.tetapkanNomor('SUP-20261205-0001');
    expect(() => s.tetapkanNomor('SUP-20261205-0002')).toThrow('Nomor sudah ditetapkan.');
  });

  it('negatif: penjualan di bawah harga masuk ditolak (koreksi dosen no. 5)', () => {
    const modal = new Map([[P1.toLowerCase(), 110000]]);
    const jual = new Penjualan({ tanggal: '2026-12-05' }, modal);
    expect(() => jual.tambahItem(new ItemPencatatan(P1, 1, 100000))).toThrow(/di bawah harga masuk/);
    expect(() => jual.tambahItem(new ItemPencatatan(P1, 1, 140415))).not.toThrow();
  });

  it('negatif: supply dengan produk dobel ditolak', () => {
    const s = new Supply({ tanggal: '2026-12-05', nama_supplier: 'B' });
    s.tambahItem(new ItemPencatatan(P1, 1, 1000));
    expect(() => s.tambahItem(new ItemPencatatan(P1, 2, 1000))).toThrow(DomainError);
  });

  it('negatif: tanggal tidak valid ditolak constructor', () => {
    expect(() => new Supply({ tanggal: '05-12-2026', nama_supplier: 'B' })).toThrow(DomainError);
    expect(() => new Penjualan({ tanggal: '05-12-2026' })).toThrow(DomainError);
  });

  it('negatif: jumlah lebih dari 100.000 ditolak "Jumlah terlalu besar."', () => {
    expect(() => new ItemPencatatan(P1, MAX_JUMLAH + 1, 1000)).toThrow('Jumlah terlalu besar.');
    expect(() => new ItemPencatatan(P1, MAX_JUMLAH, 1000)).not.toThrow();
  });

  it('negatif: total melebihi kapasitas kolom (jumlah besar × harga besar) ditolak sebelum disimpan', () => {
    const s = new Supply({ tanggal: '2026-12-05', nama_supplier: 'B' });
    s.tambahItem(new ItemPencatatan(P1, MAX_JUMLAH, 999_999_999_999.99));
    expect(() => s.hitungTotal()).toThrow('Total terlalu besar. Kurangi jumlah atau jumlah barang.');
  });

  it('positif: total besar yang masih muat tetap diterima', () => {
    const s = new Supply({ tanggal: '2026-12-05', nama_supplier: 'B' });
    s.tambahItem(new ItemPencatatan(P1, 99_999, 1_000_000_000));
    expect(s.hitungTotal()).toBe(99_999_000_000_000);
  });
});
