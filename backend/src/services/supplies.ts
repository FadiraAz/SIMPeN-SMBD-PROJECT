import { msgTanggalLama, tanggalPalingAwal } from '../schemas/common';
import { withTransaction } from '../config/db';
import * as suppliesRepo from '../repositories/supplies';
import { Errors } from '../utils/appError';
import { pageMeta, toDateOnly, toJakartaIso, toMoney } from '../utils/format';
import { AuthUser } from '../types';
import { CreateSupplyInput, ListSuppliesQuery, UpdateSupplyInput, VerifikasiNotaInput } from '../schemas/transactions';
import { isiItem, resolveItems } from './items';
import { lokasiNota, notaTipe, periksaNota, statusNota, unggahNota, type NotaFile } from './nota';
import { Supply } from '../domain';
import { nextNumber } from '../repositories/nomor';
import { todayJakarta } from '../schemas/common';

const toSupply = (h: suppliesRepo.SupplyRow, items: suppliesRepo.DetailSupplyRow[]) => ({
  supply_id: h.supply_id,
  no_supply: h.no_supply,
  tanggal: toDateOnly(h.tanggal),
  nama_supplier: h.nama_supplier,
  items: items.map((d) => ({
    detail_id: d.detail_id,
    produk_id: d.produk_id,
    nama_produk: d.nama_produk,
    satuan: d.satuan,
    jumlah: d.jumlah,
    harga_beli_satuan: toMoney(d.harga_beli_satuan) as number,
    subtotal: toMoney(d.subtotal) as number,
  })),
  total_harga: toMoney(h.total_harga) as number,
  waktu_pencatatan: toJakartaIso(h.waktu_pencatatan),
  dicatat_oleh: h.dicatat_oleh,
  pencatat: h.pencatat,
  nota_tipe: notaTipe(h.nota_path),
  nota_status: statusNota(h.nota_path, h.nota_status),
  nota_catatan: h.nota_path ? h.nota_catatan : null,
  nota_pemeriksa: h.nota_path ? h.nota_pemeriksa : null,
  nota_diperiksa_pada: h.nota_path ? toJakartaIso(h.nota_diperiksa_pada) : null,
});

export const toSupplyListItem = (r: suppliesRepo.RiwayatSupplyRow) => ({
  supply_id: r.supply_id,
  no_supply: r.no_supply,
  tanggal: toDateOnly(r.tanggal),
  nama_supplier: r.nama_supplier,
  total_harga: toMoney(r.total_harga) as number,
  daftar_produk: r.daftar_produk ?? '',
  waktu_pencatatan: toJakartaIso(r.waktu_pencatatan),
  pencatat: r.pencatat,
  nota_status: statusNota(r.nota_path, r.nota_status),
});

export const getSupply = async (id: string) => {
  const found = await suppliesRepo.findById(id);
  if (!found) throw Errors.notFound();
  return toSupply(found.header, found.items);
};

export const listSupplies = async (q: ListSuppliesQuery) => {
  const { rows, total } = await suppliesRepo.list({
    q: q.q,
    noSupply: q.no_supply,
    namaSupplier: q.nama_supplier,
    produk: q.produk,
    tanggalAwal: q.tanggal_awal,
    tanggalAkhir: q.tanggal_akhir,
    notaStatus: q.nota_status,
    offset: (q.page - 1) * q.per_page,
    limit: q.per_page,
  });
  return { data: rows.map(toSupplyListItem), meta: pageMeta(q.page, q.per_page, total) };
};

/**
 * FSD-2.10: catat supply. Harga beli = harga masuk produk di Daftar Produk
 * (tidak diisi pengguna). Bila harga masuk diubah di Kelola Data Produk,
 * supply berikutnya otomatis memakai harga baru. Nomor & total dibuat server.
 */
export const createSupply = async (actor: AuthUser, input: CreateSupplyInput) => {
  const { items } = await resolveItems(input.items, 'harga_modal');
  const supply = new Supply(input);
  isiItem(supply, items);
  const total = supply.hitungTotal();

  const id = await withTransaction(async (newRequest) => {
    // Nomor mengikuti tanggal PENCATATAN (hari ini, WIB), bukan tanggal supply.
    supply.tetapkanNomor(await nextNumber(newRequest, supply.jenis, todayJakarta()));
    return suppliesRepo.insert(
      newRequest,
      {
        no_supply: supply.nomor as string,
        tanggal: supply.tanggal,
        nama_supplier: supply.namaSupplier,
        total_harga: total,
        dicatat_oleh: actor.user_id,
      },
      supply.items.map((i) => ({ produk_id: i.produkId, jumlah: i.jumlah, harga_beli_satuan: i.hargaSatuan })),
    );
  });
  return getSupply(id);
};

/**
 * FSD-2.11: koreksi supply. Nomor tidak berubah; total dihitung ulang.
 * Item lama tetap memakai harga beli saat dicatat; item baru memakai harga masuk terkini.
 */
export const updateSupply = async (id: string, input: UpdateSupplyInput) => {
  const found = await suppliesRepo.findById(id);
  if (!found) throw Errors.notFound();
  const { header } = found;
  // Tanggal boleh tetap (data lama bisa dikoreksi), tapi bila DIUBAH harus dalam 14 hari terakhir.
  if (input.tanggal && input.tanggal !== toDateOnly(header.tanggal) && input.tanggal < tanggalPalingAwal()) {
    throw Errors.tanggalLama(msgTanggalLama());
  }

  const supply = new Supply({
    no_supply: header.no_supply,
    tanggal: input.tanggal ?? (toDateOnly(header.tanggal) as string),
    nama_supplier: input.nama_supplier ?? header.nama_supplier,
  });

  let items: suppliesRepo.NewDetail[] | null = null;
  let total = toMoney(header.total_harga) as number;

  if (input.items) {
    const resolved = await resolveItems(
      input.items,
      'harga_modal',
      found.items.map((d) => ({
        detail_id: d.detail_id,
        produk_id: d.produk_id,
        harga: Number(d.harga_beli_satuan),
      })),
    );
    isiItem(supply, resolved.items);
    items = supply.items.map((i) => ({
      detail_id: i.detailId,
      produk_id: i.produkId,
      jumlah: i.jumlah,
      harga_beli_satuan: i.hargaSatuan,
    }));
    total = supply.hitungTotal();
  }

  await withTransaction((newRequest) =>
    suppliesRepo.update(
      newRequest,
      id,
      {
        no_supply: header.no_supply,
        tanggal: supply.tanggal,
        nama_supplier: supply.namaSupplier,
        total_harga: total,
      },
      items,
    ),
  );
  return getSupply(id);
};

/** Unggah nota, atau unggah ulang nota yang ditolak Superadmin (lihat services/nota.ts). */
export const uploadNota = async (user: AuthUser, id: string, file: NotaFile) => {
  const found = await suppliesRepo.findById(id);
  if (!found) throw Errors.notFound();
  const hasil = await unggahNota({
    jenis: 'supply',
    id,
    lama: found.header.nota_path,
    statusLama: found.header.nota_status,
    file,
    user,
    setPath: (d) => suppliesRepo.setNotaPath(id, d),
  });
  return { data: await getSupply(id), hasil };
};

/** Superadmin menerima / menolak nota (catatan wajib bila ditolak). */
export const verifikasiNota = async (user: AuthUser, id: string, input: VerifikasiNotaInput) => {
  const found = await suppliesRepo.findById(id);
  if (!found) throw Errors.notFound();
  const catatan = input.catatan ?? null;
  await periksaNota({
    rel: found.header.nota_path,
    statusLama: found.header.nota_status,
    keputusan: input.status,
    catatan,
    simpan: (rel) =>
      suppliesRepo.setNotaVerifikasi(id, { rel, status: input.status, catatan, pemeriksa: user.user_id }),
  });
  return getSupply(id);
};

export const notaFile = async (id: string) => {
  const found = await suppliesRepo.findById(id);
  if (!found) throw Errors.notFound();
  return lokasiNota(found.header.nota_path, found.header.no_supply);
};
