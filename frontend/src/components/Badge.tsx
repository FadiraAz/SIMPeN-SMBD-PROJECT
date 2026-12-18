import { notaStatusLabel } from '../lib/notaStatus';
import { kondisiLabel, statusPaketLabel } from '../lib/pengadaan';
import { roleLabels } from '../lib/permissions';
import { chip } from '../lib/styles';
import type { Kondisi, NotaStatus, Peran, StatusAktif, StatusPaket } from '../types';

const pill = 'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap';

export function StatusBadge({ status }: { status: StatusAktif }) {
  const active = status === 'AKTIF';
  return (
    <span
      className={`${pill} ${
        active ? 'border-success/15 bg-success-bg text-success' : 'border-input/70 bg-[#efebf3] text-text-muted'
      }`}
    >
      {active ? 'Aktif' : 'Nonaktif'}
    </span>
  );
}

const roleTone: Record<Peran, string> = {
  SUPERADMIN: 'border-primary-dark bg-primary-dark text-white',
  ADMIN: 'border-primary/20 bg-primary-soft text-primary-dark',
  KASIR: 'border-input bg-surface text-text-muted',
};

export function RoleBadge({ peran }: { peran: Peran }) {
  return <span className={`${pill} ${roleTone[peran]}`}>{roleLabels[peran]}</span>;
}

/** Kategori produk sebagai chip ungu muda. */
export function CategoryBadge({ label }: { label: string }) {
  return <span className={chip}>{label}</span>;
}

const notaTone: Record<NotaStatus | 'BELUM', string> = {
  BELUM: 'border-input/70 bg-[#efebf3] text-text-muted',
  MENUNGGU: 'border-warning/20 bg-warning-bg text-warning',
  DITERIMA: 'border-success/15 bg-success-bg text-success',
  DITOLAK: 'border-danger/20 bg-danger-bg text-danger',
};

/** Status pemeriksaan nota. null = belum ada nota. */
export function NotaStatusBadge({ status }: { status: NotaStatus | null }) {
  const key = status ?? 'BELUM';
  return <span className={`${pill} ${notaTone[key]}`}>{notaStatusLabel[key]}</span>;
}

const paketTone: Record<StatusPaket, string> = {
  PERSIAPAN: 'border-input/70 bg-[#efebf3] text-text-muted',
  DIAJUKAN: 'border-warning/20 bg-warning-bg text-warning',
  MENANG: 'border-success/15 bg-success-bg text-success',
  DITUNJUK: 'border-success/15 bg-success-bg text-success',
  BERKONTRAK: 'border-primary-dark bg-primary-dark text-white',
  KALAH: 'border-danger/20 bg-danger-bg text-danger',
  GUGUR: 'border-danger/20 bg-danger-bg text-danger',
};

/** Status paket / hasil penawaran. */
export function PaketStatusBadge({ status }: { status: StatusPaket }) {
  return <span className={`${pill} ${paketTone[status]}`}>{statusPaketLabel[status]}</span>;
}

/** Kondisi paket: Khusus (darurat) ditandai hangat, Normal netral. */
export function KondisiBadge({ kondisi }: { kondisi: Kondisi }) {
  return (
    <span
      className={`${pill} ${kondisi === 'KHUSUS' ? 'border-warning/20 bg-warning-bg text-warning' : 'border-input/70 bg-[#efebf3] text-text-muted'}`}
    >
      {kondisiLabel[kondisi]}
    </span>
  );
}
