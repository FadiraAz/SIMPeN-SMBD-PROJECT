import jwt from 'jsonwebtoken';
import { Peran, UserRow } from '../../src/types';

export const USERS: Record<Peran, UserRow> = {
  SUPERADMIN: user('A1000000-0000-4000-8000-000000000002', 'pemilik@simpen.test', 'SUPERADMIN'),
  ADMIN: user('A1000000-0000-4000-8000-000000000001', 'admin@simpen.test', 'ADMIN'),
  KASIR: user('A1000000-0000-4000-8000-000000000003', 'kasir@simpen.test', 'KASIR'),
};

function user(user_id: string, email: string, peran: Peran): UserRow {
  return {
    user_id,
    nama_lengkap: email,
    email,
    password_hash: '',
    peran,
    is_active: true,
    last_login_at: null,
    created_at: new Date('2026-01-05T08:00:00'),
  };
}

export const tokenFor = (peran: Peran): string =>
  `Bearer ${jwt.sign({ email: USERS[peran].email, peran }, process.env.JWT_SECRET as string, {
    algorithm: 'HS256',
    subject: USERS[peran].user_id,
    expiresIn: 600,
  })}`;

export const findUserById = async (id: string): Promise<UserRow | null> =>
  Object.values(USERS).find((u) => u.user_id.toLowerCase() === id.toLowerCase()) ?? null;
