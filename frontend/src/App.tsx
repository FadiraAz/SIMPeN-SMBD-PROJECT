import AppLayout from './components/AppLayout';
import Redirect, { FullScreenLoader } from './components/Redirect';
import AuthProvider from './context/AuthProvider';
import ToastProvider from './context/ToastProvider';
import { useAuth } from './context/authContext';
import {
  canManageProcurement,
  canManageProducts,
  canManageUsers,
  canRecordTransactions,
  canViewAuditLog,
  canViewProducts,
  canViewReports,
  isOwner,
} from './lib/permissions';
import { matchRoute, useLocation, type Route } from './lib/router';
import AkunPage from './pages/AkunPage';
import AuditLogPage from './pages/AuditLogPage';
import BerandaPage from './pages/BerandaPage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';
import PaketDetailPage from './pages/PaketDetailPage';
import PaketFormPage from './pages/PaketFormPage';
import PaketListPage from './pages/PaketListPage';
import PegawaiPage from './pages/PegawaiPage';
import PenggunaPage from './pages/PenggunaPage';
import PerusahaanPage from './pages/PerusahaanPage';
import PriceHistoryPage from './pages/PriceHistoryPage';
import ProductFormPage from './pages/ProductFormPage';
import ProductListPage from './pages/ProductListPage';
import RekapPage from './pages/RekapPage';
import RekapTenderPage from './pages/RekapTenderPage';
import RiwayatPage from './pages/RiwayatPage';
import TransactionFormPage from './pages/TransactionFormPage';
import type { AuthUser } from './types';

const FORBIDDEN = 'Anda tidak memiliki izin untuk mengakses ini.';

/** Rute per kelompok hak akses (sama dengan backend config/roles.ts). Tanpa izin -> kembali ke Beranda. */
const ruteKelolaProduk: Route['name'][] = ['produk-tambah', 'produk-ubah', 'riwayat-harga'];
const ruteTransaksi: Route['name'][] = [
  'transaksi',
  'transaksi-detail',
  'transaksi-tambah',
  'transaksi-koreksi',
  'supply',
  'supply-detail',
  'supply-tambah',
  'supply-koreksi',
];
const ruteRekap: Route['name'][] = ['laporan-penjualan', 'laporan-supply'];
const rutePaket: Route['name'][] = ['paket', 'paket-tambah', 'paket-detail'];
const rutePemilik: Route['name'][] = ['laporan-tender', 'perusahaan', 'pegawai'];

function renderPage(route: Route, search: string) {
  switch (route.name) {
    case 'beranda':
      return <BerandaPage />;
    case 'produk':
      return <ProductListPage />;
    case 'produk-tambah':
      return <ProductFormPage />;
    case 'produk-ubah':
      return <ProductFormPage productId={route.id} />;
    case 'riwayat-harga':
      return <PriceHistoryPage />;
    case 'transaksi':
      return <RiwayatPage kind="penjualan" search={search} />;
    case 'transaksi-detail':
      return <RiwayatPage kind="penjualan" detailId={route.id} search={search} />;
    case 'transaksi-tambah':
      return <TransactionFormPage kind="penjualan" />;
    case 'transaksi-koreksi':
      return <TransactionFormPage kind="penjualan" editId={route.id} />;
    case 'supply':
      return <RiwayatPage kind="supply" search={search} />;
    case 'supply-detail':
      return <RiwayatPage kind="supply" detailId={route.id} search={search} />;
    case 'supply-tambah':
      return <TransactionFormPage kind="supply" />;
    case 'supply-koreksi':
      return <TransactionFormPage kind="supply" editId={route.id} />;
    case 'laporan-penjualan':
      return <RekapPage kind="penjualan" search={search} />;
    case 'laporan-supply':
      return <RekapPage kind="supply" search={search} />;
    case 'paket':
      return <PaketListPage search={search} />;
    case 'paket-tambah':
      return <PaketFormPage />;
    case 'paket-detail':
      return <PaketDetailPage paketId={route.id} />;
    case 'laporan-tender':
      return <RekapTenderPage search={search} />;
    case 'perusahaan':
      return <PerusahaanPage />;
    case 'pegawai':
      return <PegawaiPage />;
    case 'akun':
      return <AkunPage />;
    case 'pengguna':
      return <PenggunaPage />;
    case 'audit-log':
      return <AuditLogPage />;
    default:
      return <NotFoundPage />;
  }
}

function isAllowed(route: Route, user: AuthUser): boolean {
  if (route.name === 'produk') return canViewProducts(user);
  if (ruteKelolaProduk.includes(route.name)) return canManageProducts(user);
  if (ruteTransaksi.includes(route.name)) return canRecordTransactions(user);
  if (ruteRekap.includes(route.name)) return canViewReports(user);
  if (rutePaket.includes(route.name)) return canManageProcurement(user);
  if (rutePemilik.includes(route.name)) return isOwner(user);
  if (route.name === 'pengguna') return canManageUsers(user);
  if (route.name === 'audit-log') return canViewAuditLog(user);
  return true;
}

function Routes() {
  const { status, user } = useAuth();
  const location = useLocation();
  const route = matchRoute(location.pathname);

  if (status === 'checking') return <FullScreenLoader label="Memuat…" />;

  if (status === 'guest' || !user) {
    if (route.name === 'login') return <LoginPage key={location.key} />;
    const next = route.name === 'root' ? '' : `?next=${encodeURIComponent(location.pathname + location.search)}`;
    return <Redirect to={`/login${next}`} />;
  }

  if (route.name === 'login' || route.name === 'root') return <Redirect to="/beranda" />;
  if (!isAllowed(route, user)) return <Redirect to="/beranda" message={FORBIDDEN} />;

  // key: setiap perpindahan halaman memulai halaman dari keadaan awal. Pengecualian:
  // riwayat + panel detail memakai key jenis + filter, supaya membuka detail tidak memuat ulang tabel.
  const pageKey =
    route.name === 'transaksi' || route.name === 'transaksi-detail'
      ? `riwayat-penjualan${location.search}`
      : route.name === 'supply' || route.name === 'supply-detail'
        ? `riwayat-supply${location.search}`
        : route.name === 'paket'
          ? `paket${location.search}`
          : String(location.key);

  return (
    <AppLayout route={route}>
      <div key={pageKey}>{renderPage(route, location.search)}</div>
    </AppLayout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes />
      </AuthProvider>
    </ToastProvider>
  );
}
