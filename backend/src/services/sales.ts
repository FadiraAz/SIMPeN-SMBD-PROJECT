import { msgTanggalLama, tanggalPalingAwal } from '../schemas/common';
import { withTransaction } from '../config/db';
import * as salesRepo from '../repositories/sales';
import { Errors } from '../utils/appError';
import { pageMeta, toDateOnly, toJakartaIso, toMoney } from '../utils/format';
import { AuthUser } from '../types';
import { CreateSaleInput, ListSalesQuery, UpdateSaleInput, VerifikasiNotaInput } from '../schemas/transactions';
import { isiItem, resolveItems } from './items';
import { lokasiNota, notaTipe, periksaNota, statusNota, unggahNota, type NotaFile } from './nota';
import { Penjualan } from '../domain';
import * as paketRepo from '../repositories/paket';
import { buatPaketOtomatis } from './paket';
import { rupiahTeks as rupiah } from '../domain/Pengadaan';
import { nextNumber } from '../repositories/nomor';
import { todayJakarta } from '../schemas/common';

const toSale = (h: salesRepo.TransaksiRow, items: salesRepo.DetailTransaksiRow[]) => ({
  transaksi_id: h.transaksi_id,
  no_transaksi: h.no_transaksi,
  tanggal: toDateOnly(h.tanggal),
  nama_konsumen: h.nama_konsumen,
  kedudukan_konsumen: h.kedudukan_konsumen,
  paket_id: h.paket_id,
  no_paket: h.no_paket,
  nama_paket: h.nama_paket,
  metode: h.metode,
  kondisi: h.kondisi,
  jalur_pengadaan: h.jalur_pengadaan,
  paket_otomatis: Boolean(h.paket_otomatis),
  items: items.map((d) => ({
    detail_id: d.detail_id,
    produk_id: d.produk_id,
    nama_produk: d.nama_produk,
    satuan: d.satuan,
    jumlah: d.jumlah,
    harga_satuan: toMoney(d.harga_satuan) as number,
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

export const toSaleListItem = (r: salesRepo.RiwayatTransaksiRow) => ({
  transaksi_id: r.transaksi_id,
  no_transaksi: r.no_transaksi,
  tanggal: toDateOnly(r.tanggal),
  nama_konsumen: r.nama_konsumen,
  kedudukan_konsumen: r.kedudukan_konsumen,
  paket_id: r.paket_id,
  no_paket: r.no_paket,
  nama_paket: r.nama_paket,
  metode: r.metode,
  kondisi: r.kondisi,
  jalur_pengadaan: r.jalur_pengadaan,
  total_harga: toMoney(r.total_harga) as number,
  daftar_produk: r.daftar_produk ?? '',
  waktu_pencatatan: toJakartaIso(r.waktu_pencatatan),
  pencatat: r.pencatat,
  nota_status: statusNota(r.nota_path, r.nota_status),
});

export const getSale = async (id: string) => {
  const found = await salesRepo.findById(id);
  if (!found) throw Errors.notFound();
  return toSale(found.header, found.items);
};

export const listSales = async (q: ListSalesQuery) => {
  const { rows, total } = await salesRepo.list({
    q: q.q,
    noTransaksi: q.no_transaksi,
    namaKonsumen: q.nama_konsumen,
    produk: q.produk,
    tanggalAwal: q.tanggal_awal,
    tanggalAkhir: q.tanggal_akhir,
    notaStatus: q.nota_status,
    metode: q.metode,
    kondisi: q.kondisi,
    paketId: q.paket_id,
    offset: (q.page - 1) * q.per_page,
    limit: q.per_page,
  });
  return { data: rows.map(toSaleListItem), meta: pageMeta(q.page, q.per_page, total) };
};

const msgSisa = (sisa: number): string =>
  `Total penjualan melebihi sisa nilai kontrak paket (${rupiah(Math.max(0, sisa))}). Kurangi item atau perbesar kontrak.`;

/**
 * Periksa paket yang dipilih untuk penjualan (dipanggil di dalam transaksi DB, setelah
 * kontrak paket dikunci). Paket harus berkontrak; total penjualan paket tidak boleh melebihi nilai kontrak.
 */
const cekPaketUntukJual = (p: paketRepo.PaketUntukJual, tanggal: string, total: number): void => {
  if (!p.kontrak_id || p.nilai_kontrak === null || !p.tanggal_kontrak) {
    throw Errors.flow(
      'Paket ini belum berkontrak. Selesaikan penawaran, hasil, dan kontrak dulu di menu Paket Pengadaan.',
      'paket_id',
    );
  }
  if (tanggal < (toDateOnly(p.tanggal_kontrak) as string)) {
    throw Errors.tanggalLama('Tanggal penjualan tidak boleh sebelum tanggal kontrak paket.');
  }
  const sisa = Number(p.nilai_kontrak) - Number(p.terjual_lain);
  if (total > sisa + 0.001) throw Errors.flow(msgSisa(sisa), 'items');
};

/**
 * FSD-2.7: catat transaksi. Harga satuan = harga jual berlaku (sudah termasuk
 * operasional, untung, dan PPN). Nomor & total dibuat server. Setiap penjualan
 * terhubung ke satu paket berkontrak: paket yang ada, atau "paket otomatis" yang
 * dibuat dalam transaksi DB yang sama (instansi + penawaran DITUNJUK + kontrak).
 */
export const createSale = async (actor: AuthUser, input: CreateSaleInput) => {
  const { items, hargaModal } = await resolveItems(input.items, 'harga_jual');
  const penjualan = new Penjualan(input, hargaModal);
  isiItem(penjualan, items);
  const total = penjualan.hitungTotal();
  const peringatan: string[] = [];

  const id = await withTransaction(async (newRequest) => {
    let paketId: string;
    if (input.paket_id) {
      const p = await paketRepo.kunciPaketUntukJual(newRequest, input.paket_id);
      if (!p) throw Errors.notFound();
      if (p.dibuat_otomatis) {
        throw Errors.flow('Paket otomatis hanya untuk satu penjualan dan tidak dapat dipilih lagi.', 'paket_id');
      }
      cekPaketUntukJual(p, penjualan.tanggal, total);
      paketId = p.paket_id;
    } else {
      const hasil = await buatPaketOtomatis(
        newRequest,
        actor,
        input.paket_baru as NonNullable<typeof input.paket_baru>,
        penjualan.tanggal,
        total,
      );
      paketId = hasil.paketId;
      peringatan.push(...hasil.peringatan);
    }
    // Nomor mengikuti tanggal PENCATATAN (hari ini, WIB), bukan tanggal transaksi yang
    // bisa dikoreksi. Jadi nomor tetap selamanya walau tanggal transaksi diubah.
    penjualan.tetapkanNomor(await nextNumber(newRequest, penjualan.jenis, todayJakarta()));
    return salesRepo.insert(
      newRequest,
      {
        no_transaksi: penjualan.nomor as string,
        tanggal: penjualan.tanggal,
        paket_id: paketId,
        total_harga: total,
        dicatat_oleh: actor.user_id,
      },
      penjualan.items.map((i) => ({ produk_id: i.produkId, jumlah: i.jumlah, harga_satuan: i.hargaSatuan })),
    );
  });
  return { ...(await getSale(id)), peringatan };
};

/**
 * FSD-2.9: koreksi transaksi. Nomor & paket tidak berubah; total dihitung ulang; pencatat &
 * waktu pencatatan asli tetap. Paket otomatis ikut disesuaikan (tanggal & nilai kontrak);
 * paket biasa: total penjualan tidak boleh melebihi sisa nilai kontrak.
 */
export const updateSale = async (id: string, input: UpdateSaleInput) => {
  const found = await salesRepo.findById(id);
  if (!found) throw Errors.notFound();
  const { header } = found;
  // Tanggal boleh tetap (data lama bisa dikoreksi), tapi bila DIUBAH harus dalam 14 hari terakhir.
  if (input.tanggal && input.tanggal !== toDateOnly(header.tanggal) && input.tanggal < tanggalPalingAwal()) {
    throw Errors.tanggalLama(msgTanggalLama());
  }

  const tanggal = input.tanggal ?? (toDateOnly(header.tanggal) as string);
  let items: salesRepo.NewDetail[] | null = null;
  let total = toMoney(header.total_harga) as number;

  if (input.items) {
    const resolved = await resolveItems(
      input.items,
      'harga_jual',
      found.items.map((d) => ({ detail_id: d.detail_id, produk_id: d.produk_id, harga: Number(d.harga_satuan) })),
    );
    const koreksi = new Penjualan({ tanggal }, resolved.hargaModal);
    isiItem(koreksi, resolved.items);
    items = koreksi.items.map((i) => ({
      detail_id: i.detailId,
      produk_id: i.produkId,
      jumlah: i.jumlah,
      harga_satuan: i.hargaSatuan,
    }));
    total = koreksi.hitungTotal();
  }

  await withTransaction(async (newRequest) => {
    const p = await paketRepo.kunciPaketUntukJual(newRequest, header.paket_id, id);
    if (!p) throw Errors.notFound();
    if (p.dibuat_otomatis) {
      await paketRepo.sinkronPaketOtomatis(newRequest, header.paket_id, { tanggal, total });
    } else {
      cekPaketUntukJual(p, tanggal, total);
    }
    await salesRepo.update(newRequest, id, { no_transaksi: header.no_transaksi, tanggal, total_harga: total }, items);
  });
  return getSale(id);
};

/** Unggah nota, atau unggah ulang nota yang ditolak Superadmin (lihat services/nota.ts). */
export const uploadNota = async (user: AuthUser, id: string, file: NotaFile) => {
  const found = await salesRepo.findById(id);
  if (!found) throw Errors.notFound();
  const hasil = await unggahNota({
    jenis: 'transaksi',
    id,
    lama: found.header.nota_path,
    statusLama: found.header.nota_status,
    file,
    user,
    setPath: (d) => salesRepo.setNotaPath(id, d),
  });
  return { data: await getSale(id), hasil };
};

/** Superadmin menerima / menolak nota (catatan wajib bila ditolak). */
export const verifikasiNota = async (user: AuthUser, id: string, input: VerifikasiNotaInput) => {
  const found = await salesRepo.findById(id);
  if (!found) throw Errors.notFound();
  const catatan = input.catatan ?? null;
  await periksaNota({
    rel: found.header.nota_path,
    statusLama: found.header.nota_status,
    keputusan: input.status,
    catatan,
    simpan: (rel) => salesRepo.setNotaVerifikasi(id, { rel, status: input.status, catatan, pemeriksa: user.user_id }),
  });
  return getSale(id);
};

/** Path absolut file nota untuk diunduh. */
export const notaFile = async (id: string) => {
  const found = await salesRepo.findById(id);
  if (!found) throw Errors.notFound();
  return lokasiNota(found.header.nota_path, found.header.no_transaksi);
};
