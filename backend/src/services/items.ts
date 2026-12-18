import { ItemPencatatan, Pencatatan } from '../domain';
import * as productsRepo from '../repositories/products';
import { Errors } from '../utils/appError';
import { toMoney } from '../utils/format';

/*
 * Aturan item yang sama untuk transaksi penjualan dan supply:
 * - produk harus terdaftar dan AKTIF (ERR-VAL-04), kecuali item lama yang
 *   dipertahankan saat koreksi (BR-23: harga snapshot tidak berubah);
 * - harga TIDAK dikirim klien, diambil dari Daftar Produk:
 *     penjualan -> harga_jual, supply -> harga_modal (harga masuk);
 * - total dihitung oleh class domain (Pencatatan.hitungTotal, AC-09).
 */

/** Kolom harga produk yang dipakai: penjualan = harga jual, supply = harga masuk. */
export type SumberHarga = 'harga_jual' | 'harga_modal';

export interface ExistingDetail {
  detail_id: string;
  produk_id: string;
  harga: number;
}

export interface ItemInput {
  detail_id?: string;
  produk_id: string;
  jumlah: number;
}

export interface ResolvedItem {
  detail_id?: string;
  produk_id: string;
  jumlah: number;
  harga: number;
}

export const resolveItems = async (
  items: ItemInput[],
  sumber: SumberHarga,
  existing: ExistingDetail[] = [],
): Promise<{ items: ResolvedItem[]; hargaModal: Map<string, number> }> => {
  const products = await productsRepo.findManyByIds(items.map((i) => i.produk_id));
  const oldById = new Map(existing.map((d) => [d.detail_id.toLowerCase(), d]));
  const usedDetailIds = new Set<string>();
  const badFields: string[] = [];
  const tanpaHargaMasuk: string[] = [];
  const resolved: ResolvedItem[] = [];

  items.forEach((item, index) => {
    const key = item.detail_id?.toLowerCase();
    const old = key ? oldById.get(key) : undefined;
    const keepOld =
      old !== undefined &&
      !usedDetailIds.has(key as string) &&
      old.produk_id.toLowerCase() === item.produk_id.toLowerCase();

    if (keepOld) {
      usedDetailIds.add(key as string);
      resolved.push({
        detail_id: old.detail_id,
        produk_id: old.produk_id,
        jumlah: item.jumlah,
        // Harga snapshot saat dicatat dipertahankan (penjualan & supply).
        harga: old.harga,
      });
      return;
    }

    const product = products.get(item.produk_id.toLowerCase());
    if (!product || product.status !== 'AKTIF') {
      badFields.push(`items.${index}.produk_id`);
      return;
    }
    const harga = toMoney(product[sumber]);
    if (harga === null) {
      // Data lama sebelum migrasi 04 yang harga masuknya belum diisi.
      tanpaHargaMasuk.push(`items.${index}.produk_id`);
      return;
    }
    resolved.push({ produk_id: product.produk_id, jumlah: item.jumlah, harga });
  });

  if (badFields.length > 0) throw Errors.productUnavailable(badFields);
  if (tanpaHargaMasuk.length > 0) throw Errors.hargaMasukKosong(tanpaHargaMasuk);

  // Harga masuk saat ini per produk (untuk aturan "tidak boleh jual rugi").
  const hargaModal = new Map<string, number>();
  for (const [key, p] of products) {
    if (p.harga_modal !== null) hargaModal.set(key, toMoney(p.harga_modal) as number);
  }
  return { items: resolved, hargaModal };
};

/** Isi objek Penjualan/Supply dengan item yang sudah divalidasi. */
export const isiItem = (pencatatan: Pencatatan, items: ResolvedItem[]): void => {
  for (const i of items) pencatatan.tambahItem(new ItemPencatatan(i.produk_id, i.jumlah, i.harga, i.detail_id));
};
