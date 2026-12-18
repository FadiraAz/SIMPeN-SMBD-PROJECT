import { getRequest, sql } from '../config/db';
import { Peran, UserRow } from '../types';

const COLS = 'user_id, nama_lengkap, email, password_hash, peran, is_active, last_login_at, created_at';

export interface UserListFilter {
  q?: string;
  peran?: Peran;
  isActive?: boolean;
  offset: number;
  limit: number;
}

export interface UserChanges {
  nama_lengkap?: string;
  email?: string;
  password_hash?: string;
  peran?: Peran;
  is_active?: boolean;
}

/** Escape karakter wildcard LIKE agar input pencarian diperlakukan literal. */
const escapeLike = (s: string): string => s.replace(/[%_[]/g, '[$&]');

export const findById = async (id: string): Promise<UserRow | null> => {
  const req = await getRequest();
  const r = await req
    .input('id', sql.UniqueIdentifier, id)
    .query<UserRow>(`SELECT ${COLS} FROM dbo.users WHERE user_id = @id`);
  return r.recordset[0] ?? null;
};

export const findByEmail = async (email: string): Promise<UserRow | null> => {
  const req = await getRequest();
  const r = await req
    .input('email', sql.NVarChar(100), email)
    .query<UserRow>(`SELECT ${COLS} FROM dbo.users WHERE email = @email`);
  return r.recordset[0] ?? null;
};

/**
 * Cari satu akun. Tersedia dua bentuk pemanggilan (overloading):
 *   findUser(id)                    -> cari berdasarkan user_id
 *   findUser(email, 'email')  -> cari berdasarkan email
 */
export function findUser(id: string): Promise<UserRow | null>;
export function findUser(email: string, by: 'email'): Promise<UserRow | null>;
export function findUser(key: string, by?: 'email'): Promise<UserRow | null> {
  return by === 'email' ? findByEmail(key) : findById(key);
}

/** Cek email sudah dipakai akun lain (excludeId = akun yang sedang diubah). */
export const emailExists = async (email: string, excludeId?: string): Promise<boolean> => {
  const req = await getRequest();
  const r = await req
    .input('email', sql.NVarChar(100), email)
    .input('exclude_id', sql.UniqueIdentifier, excludeId ?? null).query(`
      SELECT 1 AS found FROM dbo.users
      WHERE email = @email AND (@exclude_id IS NULL OR user_id <> @exclude_id)
    `);
  return r.recordset.length > 0;
};

export const list = async (f: UserListFilter): Promise<{ rows: UserRow[]; total: number }> => {
  const req = await getRequest();
  const r = await req
    .input('q', sql.NVarChar(110), f.q ? `%${escapeLike(f.q)}%` : null)
    .input('peran', sql.VarChar(10), f.peran ?? null)
    .input('is_active', sql.Bit, f.isActive ?? null)
    .input('offset', sql.Int, f.offset)
    .input('limit', sql.Int, f.limit).query(`
      SELECT ${COLS} FROM dbo.users
      WHERE (@q IS NULL OR nama_lengkap LIKE @q OR email LIKE @q)
        AND (@peran IS NULL OR peran = @peran)
        AND (@is_active IS NULL OR is_active = @is_active)
      ORDER BY created_at DESC, user_id
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

      SELECT COUNT(*) AS total FROM dbo.users
      WHERE (@q IS NULL OR nama_lengkap LIKE @q OR email LIKE @q)
        AND (@peran IS NULL OR peran = @peran)
        AND (@is_active IS NULL OR is_active = @is_active);
    `);
  const sets = r.recordsets as unknown as [UserRow[], { total: number }[]];
  return { rows: sets[0], total: sets[1][0]?.total ?? 0 };
};

export const insert = async (u: {
  nama_lengkap: string;
  email: string;
  password_hash: string;
  peran: Peran;
}): Promise<UserRow> => {
  const req = await getRequest();
  const r = await req
    .input('nama_lengkap', sql.NVarChar(100), u.nama_lengkap)
    .input('email', sql.NVarChar(100), u.email)
    .input('password_hash', sql.VarChar(255), u.password_hash)
    .input('peran', sql.VarChar(10), u.peran).query<{ user_id: string }>(`
      INSERT INTO dbo.users (nama_lengkap, email, password_hash, peran)
      OUTPUT INSERTED.user_id
      VALUES (@nama_lengkap, @email, @password_hash, @peran)
    `);
  return (await findById(r.recordset[0].user_id)) as UserRow;
};

/** Update parsial: hanya kolom yang ada di `changes` yang disentuh. */
export const update = async (id: string, changes: UserChanges): Promise<UserRow | null> => {
  const req = await getRequest();
  req.input('id', sql.UniqueIdentifier, id);

  const sets: string[] = [];
  if (changes.nama_lengkap !== undefined) {
    sets.push('nama_lengkap = @nama_lengkap');
    req.input('nama_lengkap', sql.NVarChar(100), changes.nama_lengkap);
  }
  if (changes.email !== undefined) {
    sets.push('email = @email');
    req.input('email', sql.NVarChar(100), changes.email);
  }
  if (changes.password_hash !== undefined) {
    sets.push('password_hash = @password_hash');
    req.input('password_hash', sql.VarChar(255), changes.password_hash);
  }
  if (changes.peran !== undefined) {
    sets.push('peran = @peran');
    req.input('peran', sql.VarChar(10), changes.peran);
  }
  if (changes.is_active !== undefined) {
    sets.push('is_active = @is_active');
    req.input('is_active', sql.Bit, changes.is_active);
  }
  if (sets.length === 0) return findById(id);

  await req.query(`UPDATE dbo.users SET ${sets.join(', ')} WHERE user_id = @id`);
  return findById(id);
};

export const touchLastLogin = async (id: string): Promise<void> => {
  const req = await getRequest();
  await req
    .input('id', sql.UniqueIdentifier, id)
    .query('UPDATE dbo.users SET last_login_at = SYSDATETIME() WHERE user_id = @id');
};
