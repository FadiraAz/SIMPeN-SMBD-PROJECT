import { formatRupiah } from '../lib/format';
import type { AturanHarga, RincianHarga } from '../types';

interface Props {
  rincian: RincianHarga | null;
  aturan: AturanHarga;
  className?: string;
}

/** Rincian harga jual: harga masuk + operasional + untung, lalu + PPN. Hanya tampilan (tidak bisa diubah). */
export default function RincianHargaBox({ rincian, aturan, className = '' }: Props) {
  const rows: [string, number | null, boolean?][] = [
    ['Harga masuk', rincian?.harga_modal ?? null],
    [`Biaya operasional ${aturan.persen_operasional}%`, rincian?.biaya_operasional ?? null],
    [`Untung ${aturan.persen_untung}%`, rincian?.untung ?? null],
    ['Harga sebelum PPN', rincian?.harga_sebelum_ppn ?? null, true],
    [`PPN ${aturan.persen_ppn}%`, rincian?.ppn ?? null],
  ];
  return (
    <div className={`rounded-control border border-primary/15 bg-primary-soft/60 px-5 py-4 text-sm ${className}`} aria-live="polite">
      <p className="mb-2 font-bold text-text">Harga jual otomatis</p>
      <dl className="space-y-1">
        {rows.map(([label, value, strong]) => (
          <div key={label} className={`flex justify-between gap-4 ${strong ? 'border-t border-border pt-1 font-bold' : ''}`}>
            <dt className="text-text-muted">{label}</dt>
            <dd className="tabular">{value === null ? '-' : formatRupiah(value)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t border-primary/30 pt-1.5 text-base font-black text-primary-dark">
          <dt>Harga jual</dt>
          <dd className="tabular">{rincian ? formatRupiah(rincian.harga_jual) : '-'}</dd>
        </div>
      </dl>
    </div>
  );
}
