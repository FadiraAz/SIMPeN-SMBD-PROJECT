import { hash } from 'bcryptjs';
import { env } from '../config/env';
import { getRequest, pool, sql } from '../config/db';

/**
 * Seeding akun awal (TSD 4.3a: akun dibuat oleh pengembang).
 * Aman dijalankan berulang: akun yang sudah ada dilewati.
 *   npm run seed
 *
 * Kata sandi TIDAK ditulis di kode. Isi di backend/.env:
 *   SEED_PEMILIK_PASSWORD, SEED_ADMIN_PASSWORD, SEED_KASIR_PASSWORD
 * Akun yang kata sandinya kosong dilewati. Ganti kata sandi setelah login pertama.
 *
 * Di production (NODE_ENV=production) hanya akun pemilik (SUPERADMIN) yang
 * dibuat; akun contoh admin & kasir tidak ikut masuk.
 */
const ACCOUNTS = [
  {
    nama_lengkap: 'Pemilik',
    email: process.env.SEED_PEMILIK_EMAIL ?? 'pemilik@simpen.test',
    passwordEnv: 'SEED_PEMILIK_PASSWORD',
    peran: 'SUPERADMIN',
    contoh: false,
  },
  {
    nama_lengkap: 'Administrator',
    email: 'admin@simpen.test',
    passwordEnv: 'SEED_ADMIN_PASSWORD',
    peran: 'ADMIN',
    contoh: true,
  },
  {
    nama_lengkap: 'Kasir',
    email: 'kasir@simpen.test',
    passwordEnv: 'SEED_KASIR_PASSWORD',
    peran: 'KASIR',
    contoh: true,
  },
] as const;

async function main(): Promise<void> {
  for (const acc of ACCOUNTS) {
    if (acc.contoh && env.IS_PRODUCTION) {
      console.log(`- ${acc.email}: akun contoh, dilewati di production`);
      continue;
    }
    const password = process.env[acc.passwordEnv];
    if (!password) {
      console.log(`- ${acc.email}: ${acc.passwordEnv} belum diisi di .env, dilewati`);
      continue;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      console.log(`- ${acc.email}: ${acc.passwordEnv} minimal 8 karakter berisi huruf dan angka, dilewati`);
      continue;
    }

    const exists = await (
      await getRequest()
    )
      .input('email', sql.NVarChar(100), acc.email)
      .query('SELECT 1 AS found FROM dbo.users WHERE email = @email');

    if (exists.recordset.length > 0) {
      console.log(`- ${acc.email}: sudah ada, dilewati`);
      continue;
    }

    await (
      await getRequest()
    )
      .input('nama_lengkap', sql.NVarChar(100), acc.nama_lengkap)
      .input('email', sql.NVarChar(100), acc.email)
      .input('password_hash', sql.VarChar(255), await hash(password, env.BCRYPT_COST))
      .input('peran', sql.VarChar(10), acc.peran).query(`
        INSERT INTO dbo.users (nama_lengkap, email, password_hash, peran)
        VALUES (@nama_lengkap, @email, @password_hash, @peran)
      `);
    console.log(`+ ${acc.email} (${acc.peran}) dibuat`);
  }
}

main()
  .catch((e) => {
    console.error('Seed gagal:', (e as Error).message);
    process.exitCode = 1;
  })
  .finally(() => pool.close());
