import { sql, withTransaction } from '../config/db';
import { PERSEN_OPERASIONAL, PERSEN_PPN, PERSEN_UNTUNG, Produk } from '../domain';
import * as productsRepo from '../repositories/products';
import { Errors } from '../utils/appError';
import { pageMeta, toJakartaIso, toMoney } from '../utils/format';
import { AuthUser } from '../types';
import {
  CreateProductInput,
  ListPriceHistoriesQuery,
  ListProductsQuery,
  UpdateProductInput,
} from '../schemas/products';

/** Rincian harga untuk ditampilkan. Data lama tanpa harga masuk -> null. */
const rincian = (p: productsRepo.ProdukRow) =>
  p.harga_modal === null ? null : Produk.hitungHarga(toMoney(p.harga_modal) as number);

export const toProduct = (p: productsRepo.ProdukRow) => ({
  produk_id: p.produk_id,
  nama_produk: p.nama_produk,
  kategori: p.kategori,
  satuan: p.satuan,
  jenis_pengadaan: p.jenis_pengadaan,
  harga_modal: toMoney(p.harga_modal),
  harga_jual: toMoney(p.harga_jual) as number,
  rincian_harga: rincian(p),
  status: p.status,
  created_at: toJakartaIso(p.created_at),
  updated_at: toJakartaIso(p.updated_at),
});

/** Persentase yang dipakai, untuk pratinjau harga di frontend. */
export const aturanHarga = () => ({
  persen_operasional: PERSEN_OPERASIONAL,
  persen_untung: PERSEN_UNTUNG,
  persen_ppn: PERSEN_PPN,
});

export const listProducts = async (q: ListProductsQuery) => {
  const { rows, total } = await productsRepo.list({
    q: q.q,
    kategori: q.kategori,
    status: q.status,
    jenis: q.jenis_pengadaan,
    offset: (q.page - 1) * q.per_page,
    limit: q.per_page,
  });
  return { data: rows.map(toProduct), meta: pageMeta(q.page, q.per_page, total) };
};

export const listCategories = () => productsRepo.categories();

export const getProduct = async (id: string) => {
  const p = await productsRepo.findById(id);
  if (!p) throw Errors.notFound();
  return toProduct(p);
};

/** Tolak produk kembar: nama + satuan sama (huruf besar-kecil dan spasi tepi diabaikan). */
const cekKembar = async (nama: string, satuan: string, excludeId?: string): Promise<void> => {
  const ada = await productsRepo.findByNamaSatuan(nama, satuan, excludeId);
  if (ada) throw Errors.productDuplicate(ada.nama_produk, ada.satuan);
};

/** Tambah produk + histori harga awal dalam satu transaksi DB (FSD-2.4, 2.18). Harga jual dihitung dari harga masuk. */
export const createProduct = async (actor: AuthUser, input: CreateProductInput) => {
  const produk = new Produk(input);
  await cekKembar(produk.nama, produk.satuan);
  const id = await withTransaction((newRequest) =>
    productsRepo.insertWithHistory(
      newRequest,
      {
        nama_produk: produk.nama,
        kategori: produk.kategori,
        satuan: produk.satuan,
        jenis_pengadaan: input.jenis_pengadaan ?? 'BARANG',
        harga_modal: produk.hargaModal,
        harga_jual: produk.hargaJual,
        status: produk.status,
      },
      actor.user_id,
    ),
  );
  return getProduct(id);
};

/**
 * Ganti harga masuk satu produk di dalam transaksi DB yang sedang berjalan.
 * Harga jual ikut dihitung ulang dan histori dicatat. Penjualan & supply BARU
 * otomatis memakai harga ini (harga jual / harga masuk); data lama tetap
 * memakai harga saat dicatat (snapshot).
 */
const gantiHargaMasuk = async (
  newRequest: () => sql.Request,
  row: productsRepo.ProdukRow,
  hargaModalBaru: number,
  userId: string,
): Promise<boolean> => {
  const modalLama = toMoney(row.harga_modal);
  const jualLama = toMoney(row.harga_jual) as number;
  const baru = Produk.hitungHarga(hargaModalBaru);
  if (modalLama === baru.harga_modal && jualLama === baru.harga_jual) return false;

  await productsRepo.update(newRequest, row.produk_id, {
    harga: { modal: baru.harga_modal, jual: baru.harga_jual },
  });
  await productsRepo.insertPriceHistory(
    newRequest,
    row.produk_id,
    { jual: jualLama, modal: modalLama },
    { jual: baru.harga_jual, modal: baru.harga_modal },
    userId,
  );
  return true;
};

/** Ubah produk. Bila harga masuk berubah, harga jual dihitung ulang dan histori dicatat di transaksi DB yang sama. */
export const updateProduct = async (actor: AuthUser, id: string, input: UpdateProductInput) => {
  await withTransaction(async (newRequest) => {
    const row = await productsRepo.findByIdForUpdate(newRequest, id);
    if (!row) throw Errors.notFound();

    const produk = new Produk({
      produk_id: row.produk_id,
      nama_produk: row.nama_produk,
      kategori: row.kategori,
      satuan: row.satuan,
      // Data lama tanpa harga masuk: wajib diisi saat diubah pertama kali.
      harga_modal: toMoney(row.harga_modal) ?? input.harga_modal ?? 0,
      status: row.status,
    });
    produk.ubahData(input);
    if (input.nama_produk !== undefined || input.satuan !== undefined) {
      await cekKembar(produk.nama, produk.satuan, id);
    }

    await productsRepo.update(newRequest, id, {
      nama_produk: input.nama_produk,
      kategori: input.kategori,
      satuan: input.satuan,
      jenis_pengadaan: input.jenis_pengadaan,
    });
    if (input.harga_modal !== undefined) {
      produk.ubahHargaModal(input.harga_modal);
      await gantiHargaMasuk(newRequest, row, produk.hargaModal, actor.user_id);
    }
  });
  return getProduct(id);
};

/** Nonaktifkan / aktifkan kembali. Produk tidak pernah dihapus (BR AC-07). */
export const setProductStatus = async (id: string, status: 'AKTIF' | 'NONAKTIF') => {
  const existing = await productsRepo.findById(id);
  if (!existing) throw Errors.notFound();
  await withTransaction((newRequest) => productsRepo.update(newRequest, id, { status }));
  const p = await getProduct(id);
  return { produk_id: p.produk_id, status: p.status, updated_at: p.updated_at };
};

// -------------------------------------------------------------- histori harga
export const listPriceHistories = async (q: ListPriceHistoriesQuery) => {
  const { rows, total } = await productsRepo.listPriceHistories({
    produkId: q.produk_id,
    tanggalAwal: q.tanggal_awal,
    tanggalAkhir: q.tanggal_akhir,
    offset: (q.page - 1) * q.per_page,
    limit: q.per_page,
  });

  let message = 'OK';
  if (rows.length === 0) {
    // ERR-DATA-03 bila memang belum ada histori sama sekali, selain itu ERR-DATA-02.
    message = (await productsRepo.countPriceHistories()) === 0 ? 'Belum ada perubahan harga.' : 'Data tidak ditemukan.';
  }

  return {
    data: rows.map((r) => ({
      riwayat_id: r.riwayat_id,
      produk_id: r.produk_id,
      nama_produk: r.nama_produk,
      harga_lama: toMoney(r.harga_lama),
      harga_baru: toMoney(r.harga_baru) as number,
      harga_modal_lama: toMoney(r.harga_modal_lama),
      harga_modal_baru: toMoney(r.harga_modal_baru),
      waktu_perubahan: toJakartaIso(r.waktu_perubahan),
      diubah_oleh: r.diubah_oleh,
    })),
    meta: pageMeta(q.page, q.per_page, total),
    message,
  };
};
