import type { IconName } from '../components/Icon';
import type { AuthUser } from '../types';
import {
  canManageProcurement,
  canManageProducts,
  canManageUsers,
  canRecordTransactions,
  canViewAuditLog,
  canViewProducts,
  canViewReports,
  isOwner,
} from './permissions';
import type { Route } from './router';

/*
 * Menu samping & kartu pintasan Beranda (SCR-02). Urutan dan label mengikuti
 * mockup FSD. `visible` menentukan menu per peran (RBAC di sisi tampilan saja;
 * backend tetap menolak dengan 403 bila dilanggar).
 */
export interface MenuItem {
  label: string;
  to: string;
  description: string;
  screen: string;
  /** Ikon di menu samping dan kartu Beranda. */
  icon: IconName;
  /** Nama rute yang membuat menu ini tampil aktif. */
  activeOn: Route['name'][];
  visible: (user: AuthUser) => boolean;
}

const semua = () => true;

export const MENU: MenuItem[] = [
  {
    label: 'Beranda',
    to: '/beranda',
    icon: 'home',
    description: 'Ringkasan menu',
    screen: 'SCR-02',
    activeOn: ['beranda'],
    visible: semua,
  },
  {
    label: 'Daftar Produk',
    to: '/produk',
    icon: 'box',
    description: 'Cari dan lihat produk',
    screen: 'SCR-03',
    activeOn: ['produk'],
    visible: canViewProducts,
  },
  {
    label: 'Kelola Data Produk',
    to: '/produk/tambah',
    icon: 'squarePen',
    description: 'Tambah produk, ubah harga masuk, atau nonaktifkan',
    screen: 'SCR-04',
    activeOn: ['produk-tambah', 'produk-ubah'],
    visible: canManageProducts,
  },
  {
    label: 'Paket Pengadaan',
    to: '/paket',
    icon: 'briefcase',
    description: 'Paket, penawaran, hasil, kontrak, dan dokumen',
    screen: 'Pengadaan',
    activeOn: ['paket', 'paket-tambah', 'paket-detail'],
    visible: canManageProcurement,
  },
  {
    label: 'Catat Transaksi Penjualan',
    to: '/transaksi/tambah',
    icon: 'cart',
    description: 'Catat penjualan baru',
    screen: 'SCR-06',
    activeOn: ['transaksi-tambah', 'transaksi-koreksi'],
    visible: canRecordTransactions,
  },
  {
    label: 'Catat Data Supply',
    to: '/supply/tambah',
    icon: 'truck',
    description: 'Catat barang yang masuk',
    screen: 'SCR-09',
    activeOn: ['supply-tambah', 'supply-koreksi'],
    visible: canRecordTransactions,
  },
  {
    label: 'Riwayat Transaksi / Supply',
    to: '/transaksi',
    icon: 'history',
    description: 'Lihat dan cari catatan lama',
    screen: 'SCR-07 / SCR-10',
    activeOn: ['transaksi', 'transaksi-detail', 'supply', 'supply-detail'],
    visible: canRecordTransactions,
  },
  {
    label: 'Histori Harga',
    to: '/riwayat-harga',
    icon: 'tag',
    description: 'Lihat perubahan harga masuk dan harga jual',
    screen: 'SCR-05',
    activeOn: ['riwayat-harga'],
    visible: canManageProducts,
  },
  {
    label: 'Rekap Penjualan / Supply',
    to: '/laporan/penjualan',
    icon: 'chart',
    description: 'Ringkasan berdasarkan tanggal',
    screen: 'SCR-12 / SCR-13',
    activeOn: ['laporan-penjualan', 'laporan-supply'],
    visible: canViewReports,
  },
  {
    label: 'Laporan Tender',
    to: '/laporan/tender',
    icon: 'award',
    description: 'Menang, kalah, gugur, dan nilai paket',
    screen: 'Pengadaan',
    activeOn: ['laporan-tender'],
    visible: isOwner,
  },
  {
    label: 'Data Perusahaan',
    to: '/perusahaan',
    icon: 'building',
    description: 'Identitas perusahaan dan bidang usaha (KBLI)',
    screen: 'Pengadaan',
    activeOn: ['perusahaan'],
    visible: isOwner,
  },
  {
    label: 'Pegawai & Gaji',
    to: '/pegawai',
    icon: 'wallet',
    description: 'Data pegawai, gaji bulanan, dan PPh 21',
    screen: 'Pengadaan',
    activeOn: ['pegawai'],
    visible: isOwner,
  },
  {
    label: 'Kelola Pengguna',
    to: '/pengguna',
    icon: 'users',
    description: 'Atur akun dan hak akses pengguna',
    screen: 'Tambahan',
    activeOn: ['pengguna'],
    visible: canManageUsers,
  },
  {
    label: 'Audit Log',
    to: '/audit-log',
    icon: 'shield',
    description: 'Lihat catatan login, akses, dan koreksi data',
    screen: 'Tambahan',
    activeOn: ['audit-log'],
    visible: canViewAuditLog,
  },
  {
    label: 'Kelola Akun',
    to: '/akun',
    icon: 'user',
    description: 'Ubah nama dan kata sandi Anda',
    screen: 'SCR-14',
    activeOn: ['akun'],
    visible: semua,
  },
];

export const menuFor = (user: AuthUser): MenuItem[] => MENU.filter((item) => item.visible(user));
