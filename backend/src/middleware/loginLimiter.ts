import { NextFunction, Request, Response } from 'express';
import { Errors } from '../utils/appError';

/*
 * Batas percobaan login gagal (security testing P12): maksimal 5 kali gagal
 * per 15 menit untuk kombinasi IP + email. Setelah itu login ditolak 429
 * sampai jendela waktunya habis. Login berhasil menghapus hitungan.
 * Disimpan di memori proses (cukup untuk satu instance PM2).
 */
export const MAX_GAGAL = 5;
export const JENDELA_MS = 15 * 60 * 1000;

interface Catatan {
  gagal: number;
  mulai: number;
}

const catatan = new Map<string, Catatan>();

const kunci = (req: Request): string => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return `${req.ip ?? ''}|${email}`;
};

const aktif = (key: string, now = Date.now()): Catatan | null => {
  const c = catatan.get(key);
  if (!c) return null;
  if (now - c.mulai >= JENDELA_MS) {
    catatan.delete(key);
    return null;
  }
  return c;
};

/** Middleware: tolak bila sudah melewati batas. */
export const cekBatasLogin = (req: Request, _res: Response, next: NextFunction): void => {
  const c = aktif(kunci(req));
  if (c && c.gagal >= MAX_GAGAL) {
    const sisaMenit = Math.max(1, Math.ceil((JENDELA_MS - (Date.now() - c.mulai)) / 60000));
    next(Errors.tooManyLogins(sisaMenit));
    return;
  }
  next();
};

export const catatLoginGagal = (req: Request): void => {
  const key = kunci(req);
  const c = aktif(key);
  if (c) c.gagal += 1;
  else catatan.set(key, { gagal: 1, mulai: Date.now() });
};

export const resetLogin = (req: Request): void => {
  catatan.delete(kunci(req));
};

/** Untuk unit test. */
export const resetSemuaBatasLogin = (): void => catatan.clear();

// Bersihkan catatan kedaluwarsa tiap 15 menit agar memori tidak tumbuh terus.
setInterval(() => {
  const now = Date.now();
  for (const [key, c] of catatan) if (now - c.mulai >= JENDELA_MS) catatan.delete(key);
}, JENDELA_MS).unref();
