import { Request, Response } from 'express';
import { AuthUser, PageMeta, RequestContext, UserRow } from '../types';
import { Errors } from './appError';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** ISO 8601 dengan offset UTC+7, mis. 2026-11-13T05:02:00.000+07:00 (TSD 3.1). */
export const toJakartaIso = (d: Date | null): string | null =>
  d ? new Date(d.getTime() + WIB_OFFSET_MS).toISOString().replace('Z', '+07:00') : null;

/** Bentuk user yang aman dikirim ke klien (tanpa password_hash). */
export const toPublicUser = (u: UserRow) => ({
  user_id: u.user_id,
  nama_lengkap: u.nama_lengkap,
  email: u.email,
  peran: u.peran,
  status: u.is_active ? 'AKTIF' : 'NONAKTIF',
  last_login_at: toJakartaIso(u.last_login_at),
  created_at: toJakartaIso(u.created_at),
});

export const requestContext = (req: Request): RequestContext => ({
  ip: (req.ip ?? '0.0.0.0').slice(0, 45),
  endpoint: `${req.method} ${req.originalUrl}`.slice(0, 200),
});

/** Ambil user login dari res.locals (diisi middleware authenticate). */
export const currentUser = (res: Response): AuthUser => {
  const user = res.locals.user as AuthUser | undefined;
  if (!user) throw Errors.unauthenticated();
  return user;
};

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Path param :id harus UUID; kalau tidak, perlakukan sebagai data tidak ditemukan. */
export const assertUuid = (id: string): string => {
  if (!UUID_RE.test(id)) throw Errors.notFound();
  return id;
};

export const sameId = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** DATE dari SQL Server (dibaca sebagai tengah malam waktu lokal) -> 'YYYY-MM-DD'. */
export const toDateOnly = (d: Date | string | null): string | null => {
  if (d === null) return null;
  if (typeof d === 'string') return d.slice(0, 10);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** DECIMAL dari mssql bisa datang sebagai number; pastikan number dengan 2 desimal. */
export const toMoney = (v: number | string | null): number | null =>
  v === null ? null : Math.round(Number(v) * 100) / 100;

/** Meta paginasi standar (TSD 7.2). */
export const pageMeta = (page: number, perPage: number, total: number): PageMeta => ({
  current_page: page,
  per_page: perPage,
  total,
  last_page: Math.max(1, Math.ceil(total / perPage)),
});

/** Escape wildcard LIKE agar input pencarian diperlakukan literal, lalu bungkus %...%. */
export const likePattern = (s: string | undefined): string | null => (s ? `%${s.replace(/[%_[]/g, '[$&]')}%` : null);
