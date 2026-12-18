import Link from '../components/Link';
import { buttonPrimary } from '../lib/styles';

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-start gap-4 py-10">
      <p className="text-sm font-bold text-primary">404</p>
      <h1 className="font-heading text-3xl font-black tracking-tight">Halaman tidak ditemukan</h1>
      <p className="text-text-muted">Halaman yang Anda cari tidak ditemukan.</p>
      <Link to="/beranda" className={buttonPrimary}>
        Kembali ke Beranda
      </Link>
    </div>
  );
}
