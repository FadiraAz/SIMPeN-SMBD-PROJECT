import { useSyncExternalStore } from 'react';

// Router sederhana tanpa library tambahan. Rute mengikuti Screen Inventory FSD 3.1.

export type Route =
  | { name: 'root' }
  | { name: 'login' }
  | { name: 'beranda' }
  | { name: 'produk' }
  | { name: 'produk-tambah' }
  | { name: 'produk-ubah'; id: string }
  | { name: 'riwayat-harga' }
  | { name: 'transaksi' }
  | { name: 'transaksi-detail'; id: string }
  | { name: 'transaksi-tambah' }
  | { name: 'transaksi-koreksi'; id: string }
  | { name: 'supply' }
  | { name: 'supply-detail'; id: string }
  | { name: 'supply-tambah' }
  | { name: 'supply-koreksi'; id: string }
  | { name: 'laporan-penjualan' }
  | { name: 'laporan-supply' }
  | { name: 'laporan-tender' }
  | { name: 'paket' }
  | { name: 'paket-tambah' }
  | { name: 'paket-detail'; id: string }
  | { name: 'perusahaan' }
  | { name: 'pegawai' }
  | { name: 'akun' }
  | { name: 'pengguna' }
  | { name: 'audit-log' }
  | { name: 'not-found' };

const ID = '([0-9a-fA-F-]{36})';

export function matchRoute(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  const exact: Record<string, Route> = {
    '/': { name: 'root' },
    '/login': { name: 'login' },
    '/beranda': { name: 'beranda' },
    '/produk': { name: 'produk' },
    '/produk/tambah': { name: 'produk-tambah' },
    '/riwayat-harga': { name: 'riwayat-harga' },
    '/transaksi': { name: 'transaksi' },
    '/transaksi/tambah': { name: 'transaksi-tambah' },
    '/supply': { name: 'supply' },
    '/supply/tambah': { name: 'supply-tambah' },
    '/laporan/penjualan': { name: 'laporan-penjualan' },
    '/laporan/supply': { name: 'laporan-supply' },
    '/laporan/tender': { name: 'laporan-tender' },
    '/paket': { name: 'paket' },
    '/paket/tambah': { name: 'paket-tambah' },
    '/perusahaan': { name: 'perusahaan' },
    '/pegawai': { name: 'pegawai' },
    '/akun': { name: 'akun' },
    '/pengguna': { name: 'pengguna' },
    '/audit-log': { name: 'audit-log' },
  };
  if (exact[path]) return exact[path];

  let m = new RegExp(`^/produk/${ID}/ubah$`).exec(path);
  if (m) return { name: 'produk-ubah', id: m[1] };

  m = new RegExp(`^/transaksi/${ID}/koreksi$`).exec(path);
  if (m) return { name: 'transaksi-koreksi', id: m[1] };

  m = new RegExp(`^/transaksi/${ID}$`).exec(path);
  if (m) return { name: 'transaksi-detail', id: m[1] };

  m = new RegExp(`^/paket/${ID}$`).exec(path);
  if (m) return { name: 'paket-detail', id: m[1] };

  m = new RegExp(`^/supply/${ID}/koreksi$`).exec(path);
  if (m) return { name: 'supply-koreksi', id: m[1] };

  m = new RegExp(`^/supply/${ID}$`).exec(path);
  if (m) return { name: 'supply-detail', id: m[1] };

  return { name: 'not-found' };
}

/**
 * Pindah halaman tanpa reload.
 * - replace   : ganti entri riwayat (tombol Back tidak kembali ke URL lama)
 * - keepScroll: jangan gulung ke atas
 * - silent    : hanya perbarui URL di address bar, halaman yang tampil tidak dirender ulang
 *               (dipakai form yang mengganti item terpilih, mis. /produk/{id}/ubah)
 */
export function navigate(
  to: string,
  options: { replace?: boolean; keepScroll?: boolean; silent?: boolean } = {},
): void {
  if (options.replace) {
    window.history.replaceState(null, '', to);
  } else {
    window.history.pushState(null, '', to);
  }
  if (options.silent) return;
  window.dispatchEvent(new PopStateEvent('popstate'));
  if (!options.keepScroll) window.scrollTo({ top: 0 });
}

let navigationCount = 0;

interface LocationSnapshot {
  pathname: string;
  search: string;
  /** Bertambah di setiap perpindahan halaman (termasuk klik menu yang sama). */
  key: number;
}

let snapshot: LocationSnapshot = { pathname: '', search: '', key: -1 };

function getSnapshot(): LocationSnapshot {
  const { pathname, search } = window.location;
  if (snapshot.pathname !== pathname || snapshot.search !== search || snapshot.key !== navigationCount) {
    snapshot = { pathname, search, key: navigationCount };
  }
  return snapshot;
}

function subscribe(onChange: () => void): () => void {
  const handler = () => {
    navigationCount += 1;
    onChange();
  };
  window.addEventListener('popstate', handler);
  return () => window.removeEventListener('popstate', handler);
}

/**
 * Path + query saat ini, ikut berubah saat navigate() atau tombol Back/Forward.
 * Memakai useSyncExternalStore: perubahan URL yang terjadi sebelum listener
 * terpasang (mis. redirect di effect komponen anak) tetap terbaca.
 */
export function useLocation(): LocationSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot);
}


/** Tujuan setelah login. Hanya path internal (diawali "/") yang diterima. */
export function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/login')) {
    return '/beranda';
  }
  return value;
}
