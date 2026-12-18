import { promises as fs } from 'fs';
import path from 'path';
import { env } from '../config/env';
import { Errors } from '../utils/appError';
import { logger } from '../utils/logger';
import type { AuthUser } from '../types';

/*
 * Penyimpanan file nota (bukti transaksi/supply) di folder server (UPLOAD_DIR).
 * Database hanya menyimpan path relatif, mis. nota/transaksi/<id>-<waktu>.pdf.
 * Validasi: JPG / PNG / PDF, maksimal 2 MB (batas ukuran dicek multer).
 * Nota diperiksa Superadmin: MENUNGGU -> DITERIMA / DITOLAK (dengan catatan).
 * Nota yang DITOLAK dapat diunggah ulang oleh Kasir/Superadmin. File nota lama
 * TIDAK dihapus dari server (tetap tersimpan sebagai jejak, dicatat di audit log).
 */

export interface NotaFile {
  buffer: Buffer;
  size: number;
}

export const NOTA_MAX_BYTES = 2 * 1024 * 1024;

const TIPE = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
} as const;
type Ekstensi = keyof typeof TIPE;

/**
 * Jenis file dari isi (magic bytes), bukan dari nama/mimetype kiriman klien
 * yang bisa dipalsukan. null = bukan JPG/PNG/PDF.
 */
export const deteksiJenis = (buf: Buffer): Ekstensi | null => {
  if (buf.length >= 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  return null;
};

export const uploadRoot = (): string => path.resolve(env.UPLOAD_DIR);

/** Simpan file, kembalikan path relatif (pemisah '/'). */
export const simpanNota = async (jenis: 'transaksi' | 'supply', id: string, file: NotaFile): Promise<string> => {
  if (file.size > NOTA_MAX_BYTES) throw Errors.notaTooLarge();
  const ext = deteksiJenis(file.buffer);
  if (!ext) throw Errors.notaInvalid();

  const folder = path.join(uploadRoot(), 'nota', jenis);
  await fs.mkdir(folder, { recursive: true });
  const nama = `${id.toLowerCase()}-${Date.now()}.${ext}`;
  await fs.writeFile(path.join(folder, nama), file.buffer, { flag: 'wx' });
  return `nota/${jenis}/${nama}`;
};

/** Path relatif -> absolut, dan pastikan tetap di dalam UPLOAD_DIR (cegah path traversal). */
const absolut = (rel: string): string => {
  const root = uploadRoot();
  const full = path.resolve(root, rel);
  if (!full.startsWith(root + path.sep)) throw Errors.notFound();
  return full;
};

/** Lokasi absolut berkas di dalam UPLOAD_DIR (juga dipakai dokumen pengadaan). */
export const lokasiAbsolut = (rel: string): string => absolut(rel);

/** Hapus file nota yang tidak jadi dipakai. Kegagalan hanya dicatat, tidak menggagalkan operasi. */
export const hapusNota = async (rel: string | null): Promise<void> => {
  if (!rel) return;
  try {
    await fs.unlink(absolut(rel));
  } catch (e) {
    logger.warn('Gagal menghapus nota lama', { path: rel, error: (e as Error).message });
  }
};

export type NotaStatus = 'MENUNGGU' | 'DITERIMA' | 'DITOLAK';
export type NotaStatusFilter = NotaStatus | 'BELUM';

/** Status nota efektif. Nota lama sebelum migrasi 06 (status NULL tapi ada file) dianggap MENUNGGU. */
export const statusNota = (rel: string | null, status: string | null): NotaStatus | null =>
  rel ? ((status as NotaStatus | null) ?? 'MENUNGGU') : null;

/** Hasil unggah/ganti nota, dipakai controller untuk audit log. */
export interface HasilNota {
  /** true bila menggantikan nota yang ditolak. */
  diganti: boolean;
  notaLama: string | null;
  status: NotaStatus;
}

/** Data simpan nota untuk repository. */
export interface SimpanNotaDb {
  baru: string;
  lama: string | null;
  status: NotaStatus;
  /** Diisi bila nota langsung diterima (diunggah Superadmin). */
  pemeriksa: string | null;
}

/**
 * Unggah nota pertama, atau unggah ulang nota yang DITOLAK Superadmin.
 * - Belum ada nota  : boleh diunggah.
 * - MENUNGGU        : 409, nota sedang diperiksa Superadmin.
 * - DITERIMA        : 409, nota sudah diterima dan tidak dapat diganti.
 * - DITOLAK         : boleh diunggah ulang; isi file harus berbeda dari nota yang ditolak.
 * Unggahan Kasir berstatus MENUNGGU; unggahan Superadmin langsung DITERIMA.
 * File nota lama tidak dihapus (tetap tersimpan sebagai jejak).
 * `setPath` harus UPDATE dengan syarat nota_path masih sama dengan `lama` (optimistic lock).
 */
export const unggahNota = async (opts: {
  jenis: 'transaksi' | 'supply';
  id: string;
  lama: string | null;
  statusLama: string | null;
  file: NotaFile;
  user: AuthUser;
  setPath: (data: SimpanNotaDb) => Promise<boolean>;
}): Promise<HasilNota> => {
  const { jenis, id, lama, file, user } = opts;
  const sekarang = statusNota(lama, opts.statusLama);
  if (sekarang === 'MENUNGGU') throw Errors.notaMenunggu();
  if (sekarang === 'DITERIMA') throw Errors.notaDiterima();
  if (lama) {
    try {
      const isiLama = await fs.readFile(absolut(lama));
      if (isiLama.equals(file.buffer)) throw Errors.notaSama();
    } catch (e) {
      if ((e as { errorCode?: string }).errorCode === 'ERR-VAL-08') throw e;
      // File lama hilang dari disk: unggah ulang tetap boleh.
    }
  }
  const status: NotaStatus = user.peran === 'SUPERADMIN' ? 'DITERIMA' : 'MENUNGGU';
  const baru = await simpanNota(jenis, id, file);
  const ok = await opts.setPath({ baru, lama, status, pemeriksa: status === 'DITERIMA' ? user.user_id : null });
  if (!ok) {
    await hapusNota(baru); // kalah balapan dengan unggahan lain: buang file yang baru ditulis
    throw Errors.notaBerubah();
  }
  return { diganti: Boolean(lama), notaLama: lama ? path.posix.basename(lama) : null, status };
};

/** Keterangan audit log untuk unggah / unggah ulang nota. */
export const keteranganNota = (nomor: string, buf: Buffer, h: HasilNota): string => {
  const jenis = (deteksiJenis(buf) ?? '-').toUpperCase();
  const status = h.status === 'DITERIMA' ? 'langsung diterima' : 'menunggu pemeriksaan';
  return h.diganti
    ? `${nomor} · nota diunggah ulang (${jenis}) · ${status} · nota ditolak: ${h.notaLama}`
    : `${nomor} · nota diunggah (${jenis}) · ${status}`;
};

/**
 * Pemeriksaan nota oleh Superadmin. Hanya nota MENUNGGU yang dapat diperiksa.
 * `simpan` harus UPDATE dengan syarat nota_path masih `rel` dan status masih MENUNGGU.
 */
export const periksaNota = async (opts: {
  rel: string | null;
  statusLama: string | null;
  keputusan: 'DITERIMA' | 'DITOLAK';
  catatan: string | null;
  simpan: (rel: string) => Promise<boolean>;
}): Promise<void> => {
  const sekarang = statusNota(opts.rel, opts.statusLama);
  if (!sekarang || !opts.rel) throw Errors.notaNotFound();
  if (sekarang !== 'MENUNGGU') throw Errors.notaSudahDiperiksa();
  if (!(await opts.simpan(opts.rel))) throw Errors.notaBerubah();
};

export const keteranganPeriksa = (nomor: string, keputusan: 'DITERIMA' | 'DITOLAK', catatan: string | null): string =>
  `${nomor} · nota ${keputusan === 'DITERIMA' ? 'diterima' : 'ditolak'}${catatan ? ` · catatan: ${catatan}` : ''}`.slice(
    0,
    300,
  );

export const notaTipe = (rel: string | null): string | null => {
  if (!rel) return null;
  const ext = path.extname(rel).slice(1).toLowerCase() as Ekstensi;
  return TIPE[ext] ?? null;
};

/** Lokasi file untuk dikirim ke klien. 404 bila belum ada nota. */
export const lokasiNota = async (rel: string | null, nomor: string) => {
  if (!rel) throw Errors.notaNotFound();
  const full = absolut(rel);
  try {
    await fs.access(full);
  } catch {
    throw Errors.notaNotFound();
  }
  const ext = path.extname(full).slice(1).toLowerCase();
  return {
    path: full,
    contentType: notaTipe(rel) ?? 'application/octet-stream',
    downloadName: `nota-${nomor.replace(/[^A-Za-z0-9-]/g, '_')}.${ext}`,
  };
};
