import { withTransaction } from '../config/db';
import * as repo from '../repositories/paket';
import { nextNumber } from '../repositories/nomor';
import { todayJakarta } from '../schemas/common';
import {
  AutoPackageInput,
  BidResultInput,
  CreateBidInput,
  CreateBuyerInput,
  CreateContractInput,
  CreateEmergencyInput,
  CreatePackageInput,
  ListBuyersQuery,
  ListPackagesQuery,
  ReviewDocumentInput,
  TenderReportQuery,
  UpdateBuyerInput,
  UpdatePackageInput,
  UploadDocumentInput,
} from '../schemas/procurement';
import { AuthUser } from '../types';
import {
  DomainError,
  Paket,
  peringatanNilaiLangsung,
  peringatanPenawaran,
  validasiHasil,
  validasiKontrak,
} from '../domain';
import { Errors } from '../utils/appError';
import { pageMeta, sameId, toDateOnly, toJakartaIso, toMoney } from '../utils/format';
import { lokasiDokumen, simpanDokumen } from './dokumen';
import { deteksiJenis, type NotaFile } from './nota';

/*
 * Alur pengadaan (sudut pandang perusahaan mitra / penyedia):
 *   Paket -> Penawaran (+ dokumen) -> Hasil -> Kontrak -> Transaksi penjualan.
 * Aturan keras ada di class domain (domain/Pengadaan, domain/Penawaran); di sini
 * urutan alur, kepemilikan data, dan penyimpanan.
 */

// =========================================================== bentuk keluaran
const toBuyer = (r: repo.InstansiRow) => ({
  instansi_id: r.instansi_id,
  nama: r.nama,
  jenis: r.jenis,
  alamat: r.alamat,
  kontak: r.kontak,
  status: r.status,
});

const toEmergency = (r: repo.DaruratRow) => ({
  darurat_id: r.darurat_id,
  jenis_bencana: r.jenis_bencana,
  nama_kejadian: r.nama_kejadian,
  no_sk: r.no_sk,
  tanggal_sk: toDateOnly(r.tanggal_sk),
  penetap: r.penetap,
  wilayah: r.wilayah,
  berlaku_dari: toDateOnly(r.berlaku_dari),
  berlaku_sampai: toDateOnly(r.berlaku_sampai),
});

const toPaket = (r: repo.PaketRow) => {
  const kontrak = r.nilai_kontrak === null ? null : (toMoney(r.nilai_kontrak) as number);
  const terjual = toMoney(r.terjual) as number;
  return {
    paket_id: r.paket_id,
    no_paket: r.no_paket,
    nama_paket: r.nama_paket,
    instansi_id: r.instansi_id,
    nama_instansi: r.nama_instansi,
    jenis_instansi: r.jenis_instansi,
    jenis_pengadaan: r.jenis_pengadaan,
    kondisi: r.kondisi,
    darurat_id: r.darurat_id,
    nama_darurat: r.nama_darurat,
    no_sk_darurat: r.no_sk_darurat,
    metode: r.metode,
    jalur: r.jalur,
    saluran: r.saluran,
    no_dokumen: r.no_dokumen,
    hps: toMoney(r.hps),
    tanggal_paket: toDateOnly(r.tanggal_paket),
    batas_penawaran: toDateOnly(r.batas_penawaran),
    catatan: r.catatan,
    paket_otomatis: Boolean(r.dibuat_otomatis),
    status_paket: r.status_paket,
    nilai_penawaran: toMoney(r.nilai_penawaran),
    nilai_kontrak: kontrak,
    tanggal_kontrak: toDateOnly(r.tanggal_kontrak),
    terjual,
    sisa_kontrak: kontrak === null ? null : Math.round((kontrak - terjual) * 100) / 100,
    jumlah_transaksi: r.jumlah_transaksi,
    created_at: toJakartaIso(r.created_at),
  };
};

const toBid = (r: repo.PenawaranRow) => ({
  penawaran_id: r.penawaran_id,
  no_penawaran: r.no_penawaran,
  tanggal_penawaran: toDateOnly(r.tanggal_penawaran),
  nilai_penawaran: toMoney(r.nilai_penawaran) as number,
  status: r.status,
  alasan: r.alasan,
  tanggal_hasil: toDateOnly(r.tanggal_hasil),
  no_sppbj: r.no_sppbj,
  tanggal_sppbj: toDateOnly(r.tanggal_sppbj),
  pencatat: r.pencatat,
});

const toContract = (r: repo.KontrakRow) => ({
  kontrak_id: r.kontrak_id,
  penawaran_id: r.penawaran_id,
  jenis_dokumen: r.jenis_dokumen,
  no_kontrak: r.no_kontrak,
  tanggal_kontrak: toDateOnly(r.tanggal_kontrak),
  nilai_kontrak: toMoney(r.nilai_kontrak) as number,
  tanggal_mulai: toDateOnly(r.tanggal_mulai),
  tanggal_selesai: toDateOnly(r.tanggal_selesai),
});

const toDocument = (r: repo.DokumenRow) => ({
  dokumen_id: r.dokumen_id,
  penawaran_id: r.penawaran_id,
  jenis: r.jenis,
  keterangan: r.keterangan,
  tipe: /\.pdf$/i.test(r.file_path) ? 'application/pdf' : /\.png$/i.test(r.file_path) ? 'image/png' : 'image/jpeg',
  status: r.status,
  catatan: r.catatan,
  pemeriksa: r.pemeriksa,
  diperiksa_pada: toJakartaIso(r.diperiksa_pada),
  pengunggah: r.pengunggah,
  diunggah_pada: toJakartaIso(r.diunggah_pada),
});

// =========================================================== instansi
export const listBuyers = async (q: ListBuyersQuery) =>
  (await repo.listInstansi({ q: q.q, jenis: q.jenis, semua: q.semua })).map(toBuyer);

export const createBuyer = async (actor: AuthUser, input: CreateBuyerInput) => {
  if (await repo.findInstansiByNama(input.nama)) {
    throw Errors.duplicate('nama', 'Instansi dengan nama ini sudah terdaftar. Pilih dari daftar.');
  }
  const id = await repo.insertInstansi(
    { nama: input.nama, jenis: input.jenis, alamat: input.alamat ?? null, kontak: input.kontak ?? null },
    actor.user_id,
  );
  const row = await repo.findInstansi(id);
  if (!row) throw Errors.notFound();
  return toBuyer(row);
};

export const updateBuyer = async (id: string, input: UpdateBuyerInput) => {
  const lama = await repo.findInstansi(id);
  if (!lama) throw Errors.notFound();
  if (input.nama && input.nama.trim().toUpperCase() !== lama.nama.trim().toUpperCase()) {
    const sama = await repo.findInstansiByNama(input.nama);
    if (sama && !sameId(sama.instansi_id, id)) {
      throw Errors.duplicate('nama', 'Instansi dengan nama ini sudah terdaftar.');
    }
  }
  await repo.updateInstansi(id, {
    nama: input.nama ?? lama.nama,
    jenis: input.jenis ?? lama.jenis,
    alamat: input.alamat === undefined ? lama.alamat : input.alamat,
    kontak: input.kontak === undefined ? lama.kontak : input.kontak,
    status: input.status ?? lama.status,
  });
  const baru = await repo.findInstansi(id);
  if (!baru) throw Errors.notFound();
  return toBuyer(baru);
};

// ============================================================ darurat
export const listEmergencies = async () => (await repo.listDarurat()).map(toEmergency);

export const createEmergency = async (actor: AuthUser, input: CreateEmergencyInput) => {
  const id = await repo.insertDarurat(
    {
      jenis_bencana: input.jenis_bencana,
      nama_kejadian: input.nama_kejadian,
      no_sk: input.no_sk,
      tanggal_sk: input.tanggal_sk,
      penetap: input.penetap,
      wilayah: input.wilayah,
      berlaku_dari: input.berlaku_dari,
      berlaku_sampai: input.berlaku_sampai ?? null,
    },
    actor.user_id,
  );
  const row = await repo.findDarurat(id);
  if (!row) throw Errors.notFound();
  return toEmergency(row);
};

// ============================================================== paket
/** Status darurat harus berlaku pada tanggal paket / penjualan. */
const cekMasaDarurat = (d: repo.DaruratRow, tanggal: string, field: string): void => {
  const dari = toDateOnly(d.berlaku_dari) as string;
  const sampai = toDateOnly(d.berlaku_sampai);
  if (tanggal < dari || (sampai && tanggal > sampai)) {
    throw new DomainError(
      field,
      `Tanggal di luar masa berlaku status darurat (${dari}${sampai ? ` s.d. ${sampai}` : ' dan seterusnya'}).`,
      'ERR-VAL-05',
    );
  }
};

const ambilInstansiAktif = async (id: string, nr?: repo.NewRequest): Promise<repo.InstansiRow> => {
  const i = await repo.findInstansi(id, nr);
  if (!i)
    throw new DomainError(
      'instansi_id',
      'Instansi tidak ditemukan. Pilih dari daftar atau tambah instansi baru.',
      'ERR-VAL-04',
    );
  if (i.status !== 'AKTIF') throw new DomainError('instansi_id', 'Instansi ini nonaktif.');
  return i;
};

const ambilDarurat = async (id: string | null | undefined, nr?: repo.NewRequest): Promise<repo.DaruratRow | null> => {
  if (!id) return null;
  const d = await repo.findDarurat(id, nr);
  if (!d)
    throw new DomainError(
      'darurat_id',
      'Status darurat tidak ditemukan. Pilih dari daftar atau catat status darurat baru.',
      'ERR-VAL-04',
    );
  return d;
};

export const listPackages = async (q: ListPackagesQuery) => {
  const { rows, total } = await repo.listPaket({
    q: q.q,
    metode: q.metode,
    kondisi: q.kondisi,
    status: q.status,
    instansiId: q.instansi_id,
    tanggalAwal: q.tanggal_awal,
    tanggalAkhir: q.tanggal_akhir,
    siapDijual: q.siap_dijual,
    offset: (q.page - 1) * q.per_page,
    limit: q.per_page,
  });
  return { data: rows.map(toPaket), meta: pageMeta(q.page, q.per_page, total) };
};

/** Paket lengkap: penawaran, kontrak, dokumen, dan penjualan yang terhubung. */
export const getPackage = async (id: string, peringatan: string[] = []) => {
  const row = await repo.findPaket(id);
  if (!row) throw Errors.notFound();
  const [penawaran, kontrak, dokumen, transaksi] = await Promise.all([
    repo.listPenawaran(id),
    repo.findKontrak(id),
    repo.listDokumen(id),
    repo.listTransaksiPaket(id),
  ]);
  return {
    ...toPaket(row),
    penawaran: penawaran.map(toBid),
    kontrak: kontrak ? toContract(kontrak) : null,
    dokumen: dokumen.map(toDocument),
    transaksi: transaksi.map((t) => ({
      transaksi_id: t.transaksi_id,
      no_transaksi: t.no_transaksi,
      tanggal: toDateOnly(t.tanggal),
      total_harga: toMoney(t.total_harga) as number,
    })),
    peringatan,
  };
};

export const createPackage = async (actor: AuthUser, input: CreatePackageInput) => {
  const paket = new Paket({
    kondisi: input.kondisi,
    darurat_id: input.darurat_id ?? null,
    metode: input.metode,
    saluran: input.saluran,
    jenis_pengadaan: input.jenis_pengadaan,
    no_dokumen: input.no_dokumen ?? null,
    hps: input.hps ?? null,
    tanggal_paket: input.tanggal_paket,
    batas_penawaran: input.batas_penawaran ?? null,
  });
  await ambilInstansiAktif(input.instansi_id);
  const darurat = await ambilDarurat(input.darurat_id);
  if (darurat) cekMasaDarurat(darurat, input.tanggal_paket, 'tanggal_paket');

  const id = await withTransaction(async (newRequest) => {
    const perusahaan = await repo.perusahaanUtamaId(newRequest);
    if (!perusahaan) throw Errors.flow('Data perusahaan belum ada. Isi dulu di menu Data Perusahaan.');
    const noPaket = await nextNumber(newRequest, 'PAKET', todayJakarta());
    return repo.insertPaket(newRequest, {
      no_paket: noPaket,
      nama_paket: input.nama_paket,
      perusahaan_id: perusahaan,
      instansi_id: input.instansi_id,
      jenis_pengadaan: input.jenis_pengadaan,
      kondisi: input.kondisi,
      darurat_id: input.darurat_id ?? null,
      metode: input.metode,
      saluran: input.saluran,
      no_dokumen: paket.noDokumen,
      hps: input.hps ?? null,
      tanggal_paket: input.tanggal_paket,
      batas_penawaran: input.batas_penawaran ?? null,
      catatan: input.catatan ?? null,
      dibuat_otomatis: false,
      created_by: actor.user_id,
    });
  });
  return getPackage(id, paket.peringatan);
};

export const updatePackage = async (id: string, input: UpdatePackageInput) => {
  const lama = await repo.findPaket(id);
  if (!lama) throw Errors.notFound();
  if (lama.dibuat_otomatis) {
    throw Errors.flow('Paket otomatis dikelola dari penjualannya. Koreksi penjualan, bukan paketnya.');
  }
  const sudahAdaPenawaran = lama.status_paket !== 'PERSIAPAN';
  const kunci = (['metode', 'kondisi', 'instansi_id', 'darurat_id', 'jenis_pengadaan'] as const).filter((k) => {
    const v = input[k];
    const sekarang = lama[k] as string | null;
    return v !== undefined && (v ?? null) !== sekarang;
  });
  if (sudahAdaPenawaran && kunci.length > 0) {
    throw Errors.flow(
      'Metode, kondisi, instansi, dan jenis pengadaan tidak dapat diubah setelah ada penawaran.',
      kunci[0],
    );
  }

  const kondisi = input.kondisi ?? lama.kondisi;
  const paket = new Paket({
    kondisi,
    darurat_id: kondisi === 'NORMAL' ? null : input.darurat_id === undefined ? lama.darurat_id : input.darurat_id,
    metode: input.metode ?? lama.metode,
    saluran: input.saluran ?? lama.saluran,
    jenis_pengadaan: input.jenis_pengadaan ?? lama.jenis_pengadaan,
    no_dokumen: input.no_dokumen === undefined ? lama.no_dokumen : input.no_dokumen,
    hps: input.hps === undefined ? (toMoney(lama.hps) as number | null) : input.hps,
    tanggal_paket: toDateOnly(lama.tanggal_paket) as string,
    batas_penawaran: input.batas_penawaran === undefined ? toDateOnly(lama.batas_penawaran) : input.batas_penawaran,
  });
  const instansiId = input.instansi_id ?? lama.instansi_id;
  if (input.instansi_id) await ambilInstansiAktif(instansiId);
  const daruratId = kondisi === 'NORMAL' ? null : input.darurat_id === undefined ? lama.darurat_id : input.darurat_id;
  const darurat = await ambilDarurat(daruratId);
  if (darurat) cekMasaDarurat(darurat, toDateOnly(lama.tanggal_paket) as string, 'darurat_id');

  await withTransaction((newRequest) =>
    repo.updatePaket(newRequest, id, {
      nama_paket: input.nama_paket ?? lama.nama_paket,
      instansi_id: instansiId,
      jenis_pengadaan: input.jenis_pengadaan ?? lama.jenis_pengadaan,
      kondisi,
      darurat_id: daruratId ?? null,
      metode: input.metode ?? lama.metode,
      saluran: input.saluran ?? lama.saluran,
      no_dokumen: paket.noDokumen,
      hps: input.hps === undefined ? (toMoney(lama.hps) as number | null) : input.hps,
      batas_penawaran: input.batas_penawaran === undefined ? toDateOnly(lama.batas_penawaran) : input.batas_penawaran,
      catatan: input.catatan === undefined ? lama.catatan : input.catatan,
    }),
  );
  return getPackage(id, paket.peringatan);
};

// ========================================================== penawaran
const paketManual = async (id: string): Promise<repo.PaketRow> => {
  const row = await repo.findPaket(id);
  if (!row) throw Errors.notFound();
  if (row.dibuat_otomatis) {
    throw Errors.flow('Paket otomatis sudah lengkap (penawaran dan kontrak dibuat bersama penjualannya).');
  }
  return row;
};

export const createBid = async (actor: AuthUser, paketId: string, input: CreateBidInput) => {
  const paket = await paketManual(paketId);
  if (await repo.penawaranAktif(paketId)) {
    throw Errors.flow('Paket ini sudah punya penawaran yang masih berlaku.');
  }
  const tanggalPaket = toDateOnly(paket.tanggal_paket) as string;
  if (input.tanggal_penawaran < tanggalPaket) {
    throw new DomainError('tanggal_penawaran', 'Tanggal penawaran tidak boleh sebelum tanggal paket.', 'ERR-VAL-05');
  }
  const peringatan = peringatanPenawaran(input.nilai_penawaran, paket.hps === null ? null : Number(paket.hps));
  const batas = toDateOnly(paket.batas_penawaran);
  if (batas && input.tanggal_penawaran > batas) peringatan.push(`Penawaran melewati batas penawaran paket (${batas}).`);

  await withTransaction((newRequest) =>
    repo.insertPenawaran(newRequest, {
      paket_id: paketId,
      no_penawaran: input.no_penawaran ?? null,
      tanggal_penawaran: input.tanggal_penawaran,
      nilai_penawaran: input.nilai_penawaran,
      status: 'DIAJUKAN',
      dicatat_oleh: actor.user_id,
    }),
  );
  return getPackage(paketId, peringatan);
};

const simpanHasil = async (
  actor: AuthUser,
  paketId: string,
  bidId: string,
  input: BidResultInput,
  koreksi: boolean,
) => {
  const paket = await paketManual(paketId);
  const bid = await repo.findPenawaran(bidId);
  if (!bid || !sameId(bid.paket_id, paketId)) throw Errors.notFound();
  if (koreksi) {
    if (bid.status === 'DIAJUKAN')
      throw Errors.flow('Penawaran ini belum punya hasil. Catat hasilnya dulu, bukan koreksi.');
    if (await repo.findKontrak(paketId)) {
      throw Errors.flow('Paket sudah berkontrak, hasil tidak dapat dikoreksi.');
    }
  } else if (bid.status !== 'DIAJUKAN') {
    throw Errors.flow('Hasil penawaran ini sudah dicatat. Koreksi hanya oleh Superadmin.');
  }
  const { alasan, no_sppbj } = validasiHasil({
    metode: paket.metode,
    status: input.status,
    alasan: input.alasan,
    tanggal_hasil: input.tanggal_hasil,
    tanggal_penawaran: toDateOnly(bid.tanggal_penawaran) as string,
    no_sppbj: input.no_sppbj,
  });
  const ok = await withTransaction((newRequest) =>
    repo.setHasil(newRequest, bidId, {
      status: input.status,
      alasan,
      tanggal_hasil: input.tanggal_hasil,
      no_sppbj,
      tanggal_sppbj: no_sppbj ? (input.tanggal_sppbj ?? null) : null,
      pencatat: actor.user_id,
      dari: bid.status,
    }),
  );
  if (!ok) throw Errors.flow('Penawaran sudah diubah pengguna lain. Muat ulang data lalu coba lagi.');
  return { paket, hasil: input.status };
};

export const recordBidResult = async (actor: AuthUser, paketId: string, bidId: string, input: BidResultInput) => {
  const { paket } = await simpanHasil(actor, paketId, bidId, input, false);
  return { data: await getPackage(paketId), metode: paket.metode };
};

export const correctBidResult = async (actor: AuthUser, paketId: string, bidId: string, input: BidResultInput) => {
  const { paket } = await simpanHasil(actor, paketId, bidId, input, true);
  return { data: await getPackage(paketId), metode: paket.metode };
};

// ============================================================ kontrak
export const createContract = async (actor: AuthUser, paketId: string, input: CreateContractInput) => {
  const paket = await paketManual(paketId);
  if (await repo.findKontrak(paketId)) throw Errors.flow('Paket ini sudah punya kontrak.');
  const bid = await repo.penawaranAktif(paketId);
  if (!bid) throw Errors.flow('Belum ada penawaran yang menang / ditunjuk untuk paket ini.');
  const { no_kontrak, peringatan } = validasiKontrak(input, {
    status: bid.status,
    tanggal_hasil: toDateOnly(bid.tanggal_hasil),
    nilai_penawaran: Number(bid.nilai_penawaran),
  });
  peringatan.push(...peringatanNilaiLangsung(paket.jenis_pengadaan, paket.metode, input.nilai_kontrak));

  await withTransaction((newRequest) =>
    repo.insertKontrak(newRequest, {
      paket_id: paketId,
      penawaran_id: bid.penawaran_id,
      jenis_dokumen: input.jenis_dokumen,
      no_kontrak,
      tanggal_kontrak: input.tanggal_kontrak,
      nilai_kontrak: input.nilai_kontrak,
      tanggal_mulai: input.tanggal_mulai ?? null,
      tanggal_selesai: input.tanggal_selesai ?? null,
      dicatat_oleh: actor.user_id,
    }),
  );
  return getPackage(paketId, peringatan);
};

// =========================================================== dokumen
export const uploadDocument = async (actor: AuthUser, paketId: string, file: NotaFile, input: UploadDocumentInput) => {
  const paket = await repo.findPaket(paketId);
  if (!paket) throw Errors.notFound();
  if (input.penawaran_id) {
    const bid = await repo.findPenawaran(input.penawaran_id);
    if (!bid || !sameId(bid.paket_id, paketId)) {
      throw new DomainError('penawaran_id', 'Penawaran tidak ada pada paket ini.', 'ERR-VAL-04');
    }
  }
  const path = await simpanDokumen(paketId, `${Date.now().toString(36)}`, file);
  const status = actor.peran === 'SUPERADMIN' ? 'DITERIMA' : 'MENUNGGU';
  const dokumenId = await repo.insertDokumen({
    paket_id: paketId,
    penawaran_id: input.penawaran_id ?? null,
    jenis: input.jenis,
    keterangan: input.keterangan ?? null,
    file_path: path,
    status,
    diunggah_oleh: actor.user_id,
  });
  return {
    data: await getPackage(paketId),
    dokumenId,
    paket,
    jenisFile: (deteksiJenis(file.buffer) ?? '-').toUpperCase(),
    status,
  };
};

export const reviewDocument = async (
  actor: AuthUser,
  paketId: string,
  dokumenId: string,
  input: ReviewDocumentInput,
) => {
  const dok = await repo.findDokumen(dokumenId);
  if (!dok || !sameId(dok.paket_id, paketId)) throw Errors.notFound();
  if (dok.status !== 'MENUNGGU') throw Errors.flow('Dokumen ini sudah diperiksa.');
  const ok = await repo.setDokumenReview(dokumenId, {
    status: input.status,
    catatan: input.catatan ?? null,
    pemeriksa: actor.user_id,
  });
  if (!ok) throw Errors.flow('Dokumen sudah diperiksa pengguna lain. Muat ulang data lalu coba lagi.');
  return { data: await getPackage(paketId), dokumen: dok };
};

export const documentFile = async (paketId: string, dokumenId: string) => {
  const dok = await repo.findDokumen(dokumenId);
  if (!dok || !sameId(dok.paket_id, paketId)) throw Errors.notFound();
  return lokasiDokumen(dok.file_path, `dokumen-${dok.jenis.toLowerCase()}`);
};

// ==================================================== paket otomatis
/**
 * "Paket otomatis" untuk jalur langsung. Dipanggil dari services/sales.createSale di dalam
 * transaksi DB penjualan: instansi + status darurat dipilih dari daftar, lalu paket,
 * penawaran DITUNJUK, dan kontrak dibuat sekaligus. Paket otomatis hanya untuk satu penjualan.
 */
export const buatPaketOtomatis = async (
  newRequest: repo.NewRequest,
  actor: AuthUser,
  d: AutoPackageInput,
  tanggal: string,
  total: number,
): Promise<{ paketId: string; peringatan: string[] }> => {
  const instansi = await ambilInstansiAktif(d.instansi_id, newRequest);
  const kondisi = d.kondisi;
  const daruratId = kondisi === 'KHUSUS' ? (d.darurat_id ?? null) : null;
  const paket = new Paket({
    kondisi,
    darurat_id: daruratId,
    metode: d.metode,
    saluran: d.saluran,
    jenis_pengadaan: d.jenis_pengadaan,
    no_dokumen: d.no_dokumen ?? null,
    hps: null,
    tanggal_paket: tanggal,
    batas_penawaran: null,
  });
  const darurat = await ambilDarurat(daruratId, newRequest);
  if (darurat) cekMasaDarurat(darurat, tanggal, 'tanggal');
  const kontrak = validasiKontrak(
    { jenis_dokumen: d.jenis_dokumen, no_kontrak: d.no_kontrak, tanggal_kontrak: tanggal, nilai_kontrak: total },
    { status: 'DITUNJUK', tanggal_hasil: tanggal, nilai_penawaran: total },
  );

  const perusahaan = await repo.perusahaanUtamaId(newRequest);
  if (!perusahaan) throw Errors.flow('Data perusahaan belum ada. Isi dulu di menu Data Perusahaan.');
  const noPaket = await nextNumber(newRequest, 'PAKET', todayJakarta());
  const paketId = await repo.insertPaket(newRequest, {
    no_paket: noPaket,
    nama_paket: (d.nama_paket ?? `Penjualan ke ${instansi.nama}`).slice(0, 200),
    perusahaan_id: perusahaan,
    instansi_id: d.instansi_id,
    jenis_pengadaan: d.jenis_pengadaan,
    kondisi,
    darurat_id: daruratId,
    metode: d.metode,
    saluran: d.saluran,
    no_dokumen: paket.noDokumen,
    hps: null,
    tanggal_paket: tanggal,
    batas_penawaran: null,
    catatan: null,
    dibuat_otomatis: true,
    created_by: actor.user_id,
  });
  const penawaranId = await repo.insertPenawaran(newRequest, {
    paket_id: paketId,
    no_penawaran: null,
    tanggal_penawaran: tanggal,
    nilai_penawaran: total,
    status: 'DITUNJUK',
    tanggal_hasil: tanggal,
    dicatat_oleh: actor.user_id,
  });
  await repo.insertKontrak(newRequest, {
    paket_id: paketId,
    penawaran_id: penawaranId,
    jenis_dokumen: d.jenis_dokumen,
    no_kontrak: kontrak.no_kontrak,
    tanggal_kontrak: tanggal,
    nilai_kontrak: total,
    tanggal_mulai: null,
    tanggal_selesai: null,
    dicatat_oleh: actor.user_id,
  });
  return {
    paketId,
    peringatan: [...paket.peringatan, ...peringatanNilaiLangsung(d.jenis_pengadaan, d.metode, total)],
  };
};

// ====================================================== laporan tender
const persen = (a: number, b: number): number | null => (b === 0 ? null : Math.round((a / b) * 1000) / 10);

/**
 * Rekap penawaran tender pada periode (tanggal penawaran): jumlah diikuti, menang, kalah,
 * gugur, masih diajukan, tingkat kemenangan (menang / (menang + kalah + gugur)) dan nilai menang.
 * Juga ringkasan seluruh paket per metode dan kondisi.
 */
export const tenderReport = async (q: TenderReportQuery) => {
  const [rincian, perMetode] = await Promise.all([
    repo.rincianTender(q.tanggal_awal, q.tanggal_akhir),
    repo.rekapPerMetode(q.tanggal_awal, q.tanggal_akhir),
  ]);
  const hitung = (s: string) => rincian.filter((r) => r.status === s).length;
  const menang = hitung('MENANG');
  const kalah = hitung('KALAH');
  const gugur = hitung('GUGUR');
  const diajukan = hitung('DIAJUKAN');
  return {
    data: {
      tanggal_awal: q.tanggal_awal,
      tanggal_akhir: q.tanggal_akhir,
      total_diikuti: rincian.length,
      menang,
      kalah,
      gugur,
      diajukan,
      tingkat_menang: persen(menang, menang + kalah + gugur),
      nilai_menang:
        rincian
          .filter((r) => r.status === 'MENANG')
          .reduce((s, r) => s + Math.round(Number(r.nilai_penawaran) * 100), 0) / 100,
      per_metode: perMetode.map((m) => ({
        metode: m.metode,
        kondisi: m.kondisi,
        jumlah_paket: m.jumlah_paket,
        nilai_kontrak: toMoney(m.nilai_kontrak) as number,
      })),
      rincian: rincian.map((r) => ({
        penawaran_id: r.penawaran_id,
        no_paket: r.no_paket,
        nama_paket: r.nama_paket,
        nama_instansi: r.nama_instansi,
        tanggal_penawaran: toDateOnly(r.tanggal_penawaran),
        nilai_penawaran: toMoney(r.nilai_penawaran) as number,
        hps: toMoney(r.hps),
        status: r.status,
        alasan: r.alasan,
        tanggal_hasil: toDateOnly(r.tanggal_hasil),
      })),
    },
    message: rincian.length === 0 ? 'Tidak ada data pada periode terpilih.' : 'OK',
  };
};
