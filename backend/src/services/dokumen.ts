import { promises as fs } from 'fs';
import path from 'path';
import { Errors } from '../utils/appError';
import { deteksiJenis, lokasiAbsolut, uploadRoot, type NotaFile } from './nota';
import { DOKUMEN_MAX_BYTES } from '../middleware/uploadDokumen';

const TIPE: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' };

/** Simpan berkas dokumen pengadaan (JPG / PNG / PDF, maks. 5 MB); kembalikan path relatif. */
export const simpanDokumen = async (paketId: string, dokumenKey: string, file: NotaFile): Promise<string> => {
  if (file.size > DOKUMEN_MAX_BYTES) throw Errors.dokumenTooLarge();
  const ext = deteksiJenis(file.buffer);
  if (!ext) throw Errors.dokumenInvalid();
  const folder = path.join(uploadRoot(), 'dokumen', paketId.toLowerCase());
  await fs.mkdir(folder, { recursive: true });
  const nama = `${dokumenKey}-${Date.now()}.${ext}`;
  await fs.writeFile(path.join(folder, nama), file.buffer, { flag: 'wx' });
  return `dokumen/${paketId.toLowerCase()}/${nama}`;
};

export const lokasiDokumen = async (rel: string, nama: string) => {
  const full = lokasiAbsolut(rel);
  try {
    await fs.access(full);
  } catch {
    throw Errors.notFound();
  }
  const ext = path.extname(full).slice(1).toLowerCase();
  return {
    path: full,
    contentType: TIPE[ext] ?? 'application/octet-stream',
    downloadName: `${nama.replace(/[^A-Za-z0-9-]/g, '_')}.${ext}`,
  };
};
