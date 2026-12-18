/*
 * Service penjualan & supply dengan repository di-mock:
 * nomor otomatis, harga dari produk (termasuk PPN), total dihitung server,
 * dan supply memperbarui harga masuk produk.
 */
jest.mock('../../src/config/db', () =>
  jest.requireActual('../fakeDb').fakeDb(jest.fn(async (work: (r: () => unknown) => unknown) => work(() => ({})))),
);
jest.mock('../../src/repositories/products');
jest.mock('../../src/repositories/sales');
jest.mock('../../src/repositories/paket');
jest.mock('../../src/repositories/supplies');
jest.mock('../../src/repositories/nomor');

import * as productsRepo from '../../src/repositories/products';
import * as salesRepo from '../../src/repositories/sales';
import * as paketRepo from '../../src/repositories/paket';
import * as suppliesRepo from '../../src/repositories/supplies';
import * as nomorRepo from '../../src/repositories/nomor';
import { createSale, updateSale } from '../../src/services/sales';
import { createSupply, updateSupply } from '../../src/services/supplies';
import { createProduct, updateProduct } from '../../src/services/products';
import { Produk } from '../../src/domain';
import { todayJakarta } from '../../src/schemas/common';
import { AuthUser } from '../../src/types';

const mProducts = productsRepo as jest.Mocked<typeof productsRepo>;
const mSales = salesRepo as jest.Mocked<typeof salesRepo>;
const mPaket = paketRepo as jest.Mocked<typeof paketRepo>;
const mSupplies = suppliesRepo as jest.Mocked<typeof suppliesRepo>;
const mNomor = nomorRepo as jest.Mocked<typeof nomorRepo>;

const KASIR: AuthUser = {
  user_id: 'A1000000-0000-4000-8000-000000000003',
  nama_lengkap: 'Kasir',
  email: 'k@x',
  peran: 'KASIR',
};
const P1 = '5113BBE5-C869-5987-B41C-C4C91F5FD89E';
const PAKET = 'C0000000-0000-4000-8000-000000000001';

/** Paket berkontrak Rp10.000.000 yang belum terjual. */
const paketJual = (o: Partial<paketRepo.PaketUntukJual> = {}): paketRepo.PaketUntukJual => ({
  paket_id: PAKET,
  no_paket: 'PKT-20261201-0001',
  dibuat_otomatis: false,
  kontrak_id: 'K1',
  tanggal_kontrak: new Date('2026-12-01T00:00:00'),
  nilai_kontrak: 10_000_000,
  terjual_lain: 0,
  ...o,
});

const produkRow = (modal: number, status: 'AKTIF' | 'NONAKTIF' = 'AKTIF'): productsRepo.ProdukRow => ({
  produk_id: P1,
  nama_produk: 'Papan Tulis',
  kategori: 'ALPER',
  satuan: 'unit',
  jenis_pengadaan: 'BARANG' as const,
  harga_modal: modal,
  harga_jual: Produk.hitungHarga(modal).harga_jual,
  status,
  created_at: new Date(),
  updated_at: new Date(),
});

beforeEach(() => {
  mPaket.kunciPaketUntukJual.mockResolvedValue(paketJual());
  mProducts.findManyByIds.mockResolvedValue(new Map([[P1.toLowerCase(), produkRow(110000)]]));
  mProducts.findByIdForUpdate.mockResolvedValue(produkRow(110000));
  mProducts.findById.mockResolvedValue(produkRow(110000));
  mProducts.findByNamaSatuan.mockResolvedValue(null);
});

describe('Catat penjualan', () => {
  it('positif: nomor dari server, harga satuan = harga jual (termasuk PPN), total dihitung server', async () => {
    mNomor.nextNumber.mockResolvedValue('TRX-20261205-0001');
    mSales.insert.mockResolvedValue('NEW-ID');
    mSales.findById.mockResolvedValue(null);

    await expect(
      createSale(KASIR, {
        tanggal: '2026-12-05',
        paket_id: PAKET,
        items: [{ produk_id: P1, jumlah: 2 }],
      }),
    ).rejects.toMatchObject({ statusCode: 404 }); // findById di-mock null setelah insert

    // Nomor memakai tanggal pencatatan (hari ini WIB), bukan tanggal transaksi 2026-12-05.
    expect(mNomor.nextNumber).toHaveBeenCalledWith(expect.any(Function), 'TRANSAKSI', todayJakarta());
    const [, header, items] = mSales.insert.mock.calls[0];
    expect(header.no_transaksi).toBe('TRX-20261205-0001');
    expect(header.paket_id).toBe(PAKET);
    expect(items).toEqual([{ produk_id: P1, jumlah: 2, harga_satuan: 140415 }]);
    expect(header.total_harga).toBe(280830);
  });

  it('negatif: produk nonaktif ditolak ERR-VAL-04', async () => {
    mProducts.findManyByIds.mockResolvedValue(new Map([[P1.toLowerCase(), produkRow(110000, 'NONAKTIF')]]));
    await expect(
      createSale(KASIR, {
        tanggal: '2026-12-05',
        paket_id: PAKET,
        items: [{ produk_id: P1, jumlah: 1 }],
      }),
    ).rejects.toMatchObject({ errorCode: 'ERR-VAL-04' });
    expect(mSales.insert).not.toHaveBeenCalled();
  });
});

describe('Catat supply', () => {
  it('positif: harga beli otomatis = harga masuk produk di Daftar Produk (tidak dari input)', async () => {
    mNomor.nextNumber.mockResolvedValue('SUP-20261205-0003');
    mSupplies.insert.mockResolvedValue('SUP-ID');
    mSupplies.findById.mockResolvedValue(null);

    await expect(
      createSupply(KASIR, {
        tanggal: '2026-12-05',
        nama_supplier: 'UD Mebel',
        items: [{ produk_id: P1, jumlah: 4 }],
      }),
    ).rejects.toMatchObject({ statusCode: 404 }); // findById di-mock null setelah insert

    const [, header, items] = mSupplies.insert.mock.calls[0];
    expect(header.no_supply).toBe('SUP-20261205-0003');
    expect(mNomor.nextNumber).toHaveBeenCalledWith(expect.any(Function), 'SUPPLY', todayJakarta());
    expect(header.tanggal).toBe('2026-12-05');
    expect(items).toEqual([{ produk_id: P1, jumlah: 4, harga_beli_satuan: 110000 }]);
    expect(header.total_harga).toBe(440000);
    // Supply tidak lagi mengubah harga produk.
    expect(mProducts.update).not.toHaveBeenCalled();
  });

  it('positif: harga masuk diubah di Kelola Data Produk -> supply berikutnya ikut harga baru', async () => {
    mNomor.nextNumber.mockResolvedValue('SUP-20261205-0004');
    mSupplies.insert.mockResolvedValue('SUP-ID');
    mSupplies.findById.mockResolvedValue(null);
    mProducts.findManyByIds.mockResolvedValue(new Map([[P1.toLowerCase(), produkRow(120000)]]));

    await expect(
      createSupply(KASIR, { tanggal: '2026-12-06', nama_supplier: 'UD Mebel', items: [{ produk_id: P1, jumlah: 1 }] }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(mSupplies.insert.mock.calls[0][2]).toEqual([{ produk_id: P1, jumlah: 1, harga_beli_satuan: 120000 }]);
  });

  it('negatif: produk tanpa harga masuk ditolak ERR-VAL-10', async () => {
    mProducts.findManyByIds.mockResolvedValue(
      new Map([[P1.toLowerCase(), { ...produkRow(110000), harga_modal: null }]]),
    );
    await expect(
      createSupply(KASIR, { tanggal: '2026-12-05', nama_supplier: 'UD Mebel', items: [{ produk_id: P1, jumlah: 1 }] }),
    ).rejects.toMatchObject({ errorCode: 'ERR-VAL-10' });
    expect(mSupplies.insert).not.toHaveBeenCalled();
  });
});

describe('Kelola data produk: ubah harga masuk', () => {
  it('positif: harga jual & histori ikut berubah', async () => {
    await updateProduct(KASIR, P1, { harga_modal: 120000 });
    expect(mProducts.update).toHaveBeenCalledWith(expect.any(Function), P1, {
      harga: { modal: 120000, jual: Produk.hitungHarga(120000).harga_jual },
    });
    expect(mProducts.insertPriceHistory).toHaveBeenCalledTimes(1);
  });

  it('positif: harga masuk sama -> tidak ada histori baru', async () => {
    await updateProduct(KASIR, P1, { harga_modal: 110000 });
    expect(mProducts.insertPriceHistory).not.toHaveBeenCalled();
  });
});

describe('Produk kembar', () => {
  it('negatif: nama + satuan sama (beda huruf besar-kecil) ditolak ERR-VAL-11', async () => {
    mProducts.findByNamaSatuan.mockResolvedValue({ nama_produk: 'Papan Tulis', satuan: 'unit' });
    await expect(
      createProduct(KASIR, {
        nama_produk: 'papan tulis',
        kategori: 'ALPER',
        satuan: 'UNIT',
        harga_modal: 1000,
        status: 'AKTIF',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      errorCode: 'ERR-VAL-11',
      message:
        'Produk "Papan Tulis" dengan satuan "unit" sudah terdaftar. Ubah nama/satuan, atau edit produk yang sudah ada.',
    });
    expect(mProducts.insertWithHistory).not.toHaveBeenCalled();
  });

  it('negatif: mengubah nama menjadi produk yang sudah ada ditolak', async () => {
    mProducts.findByNamaSatuan.mockResolvedValue({ nama_produk: 'Kursi Siswa', satuan: 'unit' });
    await expect(updateProduct(KASIR, P1, { nama_produk: 'Kursi Siswa' })).rejects.toMatchObject({
      errorCode: 'ERR-VAL-11',
    });
    expect(mProducts.findByNamaSatuan).toHaveBeenCalledWith('Kursi Siswa', 'unit', P1);
  });

  it('positif: ubah harga saja tidak memeriksa kembar', async () => {
    await updateProduct(KASIR, P1, { harga_modal: 120000 });
    expect(mProducts.findByNamaSatuan).not.toHaveBeenCalled();
  });
});

describe('Batas angka', () => {
  it('negatif: total melebihi kapasitas ditolak 422 sebelum disimpan (bukan 500)', async () => {
    mProducts.findManyByIds.mockResolvedValue(new Map([[P1.toLowerCase(), produkRow(900_000_000_000)]]));
    await expect(
      createSale(KASIR, {
        tanggal: '2026-12-05',
        paket_id: PAKET,
        items: [{ produk_id: P1, jumlah: 100_000 }],
      }),
    ).rejects.toMatchObject({ statusCode: 422, message: 'Total terlalu besar. Kurangi jumlah atau jumlah barang.' });
    expect(mSales.insert).not.toHaveBeenCalled();
    expect(mNomor.nextNumber).not.toHaveBeenCalled();
  });
});

describe('Koreksi supply', () => {
  const SUPPLY_ID = 'C4187BF5-3B36-5569-9443-095A423FACBC';
  const D1 = 'D1111111-1111-4111-8111-111111111111';
  const P2 = '6113BBE5-C869-5987-B41C-C4C91F5FD89E';

  it('positif: item lama memakai harga snapshot, item baru memakai harga masuk terkini', async () => {
    mSupplies.findById.mockResolvedValue({
      header: {
        supply_id: SUPPLY_ID,
        no_supply: 'SUP-20261201-0001',
        tanggal: new Date('2026-12-01T00:00:00'),
        nama_supplier: 'UD Mebel',
        total_harga: 200000,
        waktu_pencatatan: new Date(),
        dicatat_oleh: KASIR.user_id,
        pencatat: 'Kasir',
        nota_path: null,
        nota_status: null,
        nota_catatan: null,
        nota_diperiksa_oleh: null,
        nota_pemeriksa: null,
        nota_diperiksa_pada: null,
      },
      items: [
        {
          detail_id: D1,
          produk_id: P1,
          nama_produk: 'Papan Tulis',
          satuan: 'unit',
          jumlah: 2,
          harga_beli_satuan: 100000,
          subtotal: 200000,
        },
      ],
    });
    // Harga masuk P1 sekarang 110.000 (sudah naik), P2 = 50.000.
    mProducts.findManyByIds.mockResolvedValue(
      new Map([
        [P1.toLowerCase(), produkRow(110000)],
        [P2.toLowerCase(), { ...produkRow(50000), produk_id: P2, nama_produk: 'Kursi' }],
      ]),
    );

    await updateSupply(SUPPLY_ID, {
      items: [
        { detail_id: D1, produk_id: P1, jumlah: 3 },
        { produk_id: P2, jumlah: 1 },
      ],
    });

    const [, , header, items] = mSupplies.update.mock.calls[0];
    expect(header.no_supply).toBe('SUP-20261201-0001');
    expect(items).toEqual([
      { detail_id: D1, produk_id: P1, jumlah: 3, harga_beli_satuan: 100000 },
      { detail_id: undefined, produk_id: P2, jumlah: 1, harga_beli_satuan: 50000 },
    ]);
    expect(header.total_harga).toBe(350000);
  });
});

describe('Nomor tetap walau tanggal dikoreksi', () => {
  it('positif: transaksi 1 Des diinput 9 Des (TRX-20261209-0003), tanggal dikoreksi jadi 2 Des -> nomor sama', async () => {
    const ID = 'E4187BF5-3B36-5569-9443-095A423FACBC';
    mSales.findById.mockResolvedValue({
      header: {
        transaksi_id: ID,
        no_transaksi: 'TRX-20261209-0003',
        tanggal: new Date('2026-12-01T00:00:00'),
        nama_konsumen: 'SD 1',
        kedudukan_konsumen: 'KELOMPOK',
        paket_id: PAKET,
        no_paket: 'PKT-20261201-0001',
        nama_paket: 'Paket uji',
        metode: 'PENGADAAN_LANGSUNG',
        kondisi: 'NORMAL',
        jalur_pengadaan: 'LANGSUNG',
        paket_otomatis: false,
        total_harga: 140415,
        waktu_pencatatan: new Date('2026-12-09T10:00:00'),
        dicatat_oleh: KASIR.user_id,
        pencatat: 'Kasir',
        nota_path: null,
        nota_status: null,
        nota_catatan: null,
        nota_diperiksa_oleh: null,
        nota_pemeriksa: null,
        nota_diperiksa_pada: null,
      },
      items: [],
    });

    jest.useFakeTimers({ now: new Date('2026-12-09T10:00:00+07:00'), doNotFake: ['nextTick', 'setImmediate'] });
    try {
      await updateSale(ID, { tanggal: '2026-12-02' });
    } finally {
      jest.useRealTimers();
    }

    const [, , header] = mSales.update.mock.calls[0];
    expect(header.no_transaksi).toBe('TRX-20261209-0003');
    expect(header.tanggal).toBe('2026-12-02');
    expect(mNomor.nextNumber).not.toHaveBeenCalled();
  });

  it('negatif: tanggal dikoreksi menjadi lebih dari 14 hari ke belakang ditolak 422', async () => {
    const ID = 'E4187BF5-3B36-5569-9443-095A423FACBC';
    mSales.findById.mockResolvedValue({
      header: {
        transaksi_id: ID,
        no_transaksi: 'TRX-20261209-0003',
        tanggal: new Date('2026-12-01T00:00:00'),
        nama_konsumen: 'SD 1',
        kedudukan_konsumen: 'KELOMPOK',
        paket_id: PAKET,
        no_paket: 'PKT-20261201-0001',
        nama_paket: 'Paket uji',
        metode: 'PENGADAAN_LANGSUNG',
        kondisi: 'NORMAL',
        jalur_pengadaan: 'LANGSUNG',
        paket_otomatis: false,
        total_harga: 140415,
        waktu_pencatatan: new Date('2026-12-09T10:00:00'),
        dicatat_oleh: KASIR.user_id,
        pencatat: 'Kasir',
        nota_path: null,
        nota_status: null,
        nota_catatan: null,
        nota_diperiksa_oleh: null,
        nota_pemeriksa: null,
        nota_diperiksa_pada: null,
      },
      items: [],
    });
    await expect(updateSale(ID, { tanggal: '1900-01-01' })).rejects.toMatchObject({
      statusCode: 422,
      errorCode: 'ERR-VAL-05',
    });
    expect(mSales.update).not.toHaveBeenCalled();
  });
});

describe('Penjualan terhubung ke paket', () => {
  const input = { tanggal: '2026-12-05', paket_id: PAKET, items: [{ produk_id: P1, jumlah: 2 }] };

  it('negatif: paket belum berkontrak ditolak 409 ERR-BIZ-05', async () => {
    mPaket.kunciPaketUntukJual.mockResolvedValue(
      paketJual({ kontrak_id: null, nilai_kontrak: null, tanggal_kontrak: null }),
    );
    await expect(createSale(KASIR, input)).rejects.toMatchObject({ statusCode: 409, errorCode: 'ERR-BIZ-05' });
    expect(mSales.insert).not.toHaveBeenCalled();
  });

  it('negatif: paket tidak ditemukan -> 404', async () => {
    mPaket.kunciPaketUntukJual.mockResolvedValue(null);
    await expect(createSale(KASIR, input)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('negatif: paket otomatis tidak bisa dipilih lagi', async () => {
    mPaket.kunciPaketUntukJual.mockResolvedValue(paketJual({ dibuat_otomatis: true }));
    await expect(createSale(KASIR, input)).rejects.toMatchObject({ errorCode: 'ERR-BIZ-05' });
  });

  it('negatif: total melebihi sisa nilai kontrak ditolak (280.830 > sisa 100.000)', async () => {
    mPaket.kunciPaketUntukJual.mockResolvedValue(paketJual({ nilai_kontrak: 1_000_000, terjual_lain: 900_000 }));
    await expect(createSale(KASIR, input)).rejects.toMatchObject({ statusCode: 409, errorCode: 'ERR-BIZ-05' });
    expect(mSales.insert).not.toHaveBeenCalled();
  });

  it('positif: total tepat sama dengan sisa kontrak diterima', async () => {
    mPaket.kunciPaketUntukJual.mockResolvedValue(paketJual({ nilai_kontrak: 1_000_000, terjual_lain: 719_170 }));
    mNomor.nextNumber.mockResolvedValue('TRX-20261205-0001');
    mSales.insert.mockResolvedValue('NEW-ID');
    mSales.findById.mockResolvedValue(null);
    await expect(createSale(KASIR, input)).rejects.toMatchObject({ statusCode: 404 }); // findById null
    expect(mSales.insert).toHaveBeenCalled();
  });

  it('negatif: tanggal penjualan sebelum tanggal kontrak ditolak', async () => {
    mPaket.kunciPaketUntukJual.mockResolvedValue(paketJual({ tanggal_kontrak: new Date('2026-12-10T00:00:00') }));
    await expect(createSale(KASIR, input)).rejects.toMatchObject({ statusCode: 422 });
  });

  it('positif: koreksi paket biasa memeriksa sisa kontrak tanpa menghitung transaksi itu sendiri', async () => {
    const ID = 'E4187BF5-3B36-5569-9443-095A423FACBC';
    mSales.findById.mockResolvedValue({
      header: {
        transaksi_id: ID,
        no_transaksi: 'TRX-20261209-0003',
        tanggal: new Date('2026-12-05T00:00:00'),
        nama_konsumen: 'SD 1',
        kedudukan_konsumen: 'KELOMPOK',
        paket_id: PAKET,
        no_paket: 'PKT-20261201-0001',
        nama_paket: 'Paket uji',
        metode: 'TENDER',
        kondisi: 'NORMAL',
        jalur_pengadaan: 'TIDAK_LANGSUNG',
        paket_otomatis: false,
        total_harga: 140415,
        waktu_pencatatan: new Date('2026-12-09T10:00:00'),
        dicatat_oleh: KASIR.user_id,
        pencatat: 'Kasir',
        nota_path: null,
        nota_status: null,
        nota_catatan: null,
        nota_diperiksa_oleh: null,
        nota_pemeriksa: null,
        nota_diperiksa_pada: null,
      },
      items: [],
    });
    await updateSale(ID, { tanggal: new Date().toISOString().slice(0, 10) });
    expect(mPaket.kunciPaketUntukJual).toHaveBeenCalledWith(expect.any(Function), PAKET, ID);
    expect(mPaket.sinkronPaketOtomatis).not.toHaveBeenCalled();
    expect(mSales.update).toHaveBeenCalled();
  });
});
