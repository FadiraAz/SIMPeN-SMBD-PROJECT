import { Peran } from '../types';

/**
 * Hanya 3 peran (koreksi dosen no. 1 & 2):
 *   SUPERADMIN (pemilik) : semua fitur
 *   ADMIN                : hanya Kelola Pengguna dan Daftar Produk (lihat)
 *   KASIR                : semua fitur KECUALI Rekap dan Kelola Pengguna
 *
 * Menyembunyikan menu di frontend BUKAN kontrol keamanan; setiap endpoint
 * tetap memakai authorize(...) dengan daftar di bawah ini.
 */

/** Semua peran yang sudah login. */
export const SEMUA_PERAN: Peran[] = ['SUPERADMIN', 'ADMIN', 'KASIR'];

/** Lihat Daftar Produk (termasuk kategori & aturan harga). */
export const LIHAT_PRODUK: Peran[] = ['SUPERADMIN', 'ADMIN', 'KASIR'];

/** Kelola Data Produk (tambah, ubah harga masuk, nonaktifkan) + Histori Harga. */
export const KELOLA_PRODUK: Peran[] = ['SUPERADMIN', 'KASIR'];

/** Catat, koreksi, lihat riwayat penjualan & supply, serta upload/lihat nota. */
export const AKSES_TRANSAKSI: Peran[] = ['SUPERADMIN', 'KASIR'];

/** Pemeriksaan nota (terima / tolak + catatan): hanya pemilik. */
export const VERIFIKASI_NOTA: Peran[] = ['SUPERADMIN'];

/**
 * Pengadaan: paket, penawaran, hasil, kontrak, dokumen, instansi pembeli, status darurat.
 * Superadmin & Kasir boleh mencatat. Admin tidak punya akses (sama seperti transaksi).
 */
export const AKSES_PENGADAAN: Peran[] = ['SUPERADMIN', 'KASIR'];

/** Pemeriksaan dokumen pengadaan, koreksi hasil, data perusahaan, pegawai & gaji: hanya pemilik. */
export const VERIFIKASI_DOKUMEN: Peran[] = ['SUPERADMIN'];
export const AKSES_PEMILIK: Peran[] = ['SUPERADMIN'];

/** Rekap penjualan & supply: hanya pemilik. */
export const AKSES_REKAP: Peran[] = ['SUPERADMIN'];

/** Halaman Audit Log (read-only): hanya pemilik. */
export const AKSES_AUDIT: Peran[] = ['SUPERADMIN'];

/** Kelola Pengguna. */
export const AKSES_PENGGUNA: Peran[] = ['SUPERADMIN', 'ADMIN'];

/**
 * Daftar menu per peran, dikirim di POST /auth/login dan GET /auth/me
 * supaya frontend tahu menu apa yang ditampilkan.
 */
export const MENU_BY_ROLE: Record<Peran, string[]> = {
  SUPERADMIN: [
    'dashboard',
    'produk',
    'kelola-produk',
    'histori-harga',
    'catat-transaksi',
    'catat-supply',
    'riwayat-transaksi',
    'riwayat-supply',
    'paket-pengadaan',
    'laporan-penjualan',
    'laporan-supply',
    'laporan-tender',
    'data-perusahaan',
    'pegawai-gaji',
    'manajemen-pengguna',
    'audit-log',
    'akun',
  ],
  ADMIN: ['dashboard', 'produk', 'manajemen-pengguna', 'akun'],
  KASIR: [
    'dashboard',
    'produk',
    'kelola-produk',
    'histori-harga',
    'catat-transaksi',
    'catat-supply',
    'riwayat-transaksi',
    'riwayat-supply',
    'paket-pengadaan',
    'akun',
  ],
};

/**
 * Siapa boleh mengelola akun dengan peran target tertentu:
 * - SUPERADMIN : semua peran
 * - ADMIN      : hanya akun KASIR
 * - KASIR       : tidak bisa mengelola akun lain
 */
export const canManage = (actor: Peran, target: Peran): boolean => {
  if (actor === 'SUPERADMIN') return true;
  if (actor === 'ADMIN') return target === 'KASIR';
  return false;
};
