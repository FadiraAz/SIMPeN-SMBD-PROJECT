import type { AuthUser, Peran } from '../types';

/*
 * Aturan di sini MENCERMINKAN backend (src/config/roles.ts). Frontend hanya
 * menyembunyikan menu dan tombol. Keputusan akhir tetap di backend, yang
 * menjawab 403 ERR-AUTH-03 bila aturan dilanggar.
 *
 * Hanya 3 peran:
 *   SUPERADMIN (pemilik) : semua fitur
 *   ADMIN                : Kelola Pengguna + Daftar Produk (lihat)
 *   KASIR                : semua fitur kecuali Rekap dan Kelola Pengguna
 */

export const roleLabels: Record<Peran, string> = {
  SUPERADMIN: 'Superadmin',
  ADMIN: 'Admin',
  KASIR: 'Kasir',
};

const punya = (user: AuthUser | null, peran: Peran[]): boolean => Boolean(user && peran.includes(user.peran));

/** Pemeriksaan nota (terima / tolak + catatan): hanya Superadmin. */
export function canVerifyNota(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN']);
}

/** Halaman Daftar Produk (lihat). */
export function canViewProducts(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN', 'ADMIN', 'KASIR']);
}

/** Kelola Data Produk (tambah, ubah harga masuk, nonaktifkan) dan Histori Harga. */
export function canManageProducts(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN', 'KASIR']);
}

/** Catat & koreksi penjualan dan supply, riwayat, upload/lihat nota. */
export function canRecordTransactions(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN', 'KASIR']);
}

/** Rekap penjualan & supply: hanya pemilik. */
export function canViewReports(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN']);
}

/** Paket pengadaan, penawaran, hasil, kontrak, dokumen: Superadmin dan Kasir. */
export function canManageProcurement(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN', 'KASIR']);
}

/** Pemeriksaan dokumen, koreksi hasil, Data Perusahaan, Pegawai & Gaji, Laporan Tender: hanya pemilik. */
export function isOwner(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN']);
}

/** Halaman Audit Log: hanya pemilik. */
export function canViewAuditLog(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN']);
}

/** Halaman Kelola Pengguna. */
export function canManageUsers(user: AuthUser | null): boolean {
  return punya(user, ['SUPERADMIN', 'ADMIN']);
}

/** Peran yang boleh dibuat/diatur oleh aktor (sama dengan canManage di backend). */
export function manageableRoles(actor: Peran): Peran[] {
  if (actor === 'SUPERADMIN') return ['SUPERADMIN', 'ADMIN', 'KASIR'];
  if (actor === 'ADMIN') return ['KASIR'];
  return [];
}

/** Ringkasan hak akses per peran, ditampilkan di Beranda dan Kelola Akun. */
export function accessSummary(peran: Peran): string {
  switch (peran) {
    case 'SUPERADMIN':
      return 'Superadmin (pemilik) dapat membuka semua menu, termasuk Rekap, Data Perusahaan, Pegawai & Gaji, dan Kelola Pengguna.';
    case 'ADMIN':
      return 'Admin dapat mengelola pengguna (akun kasir) dan melihat Daftar Produk.';
    case 'KASIR':
      return 'Kasir dapat membuka semua menu (termasuk Paket Pengadaan) kecuali Rekap, Data Perusahaan, Pegawai & Gaji, dan Kelola Pengguna.';
  }
}
