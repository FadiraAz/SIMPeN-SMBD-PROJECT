import { useState, type FormEvent } from 'react';
import FormField from '../components/FormField';
import { fieldA11y } from '../lib/fieldA11y';
import Icon from '../components/Icon';
import Link from '../components/Link';
import PageHeader from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanel';
import { useApiQuery } from '../hooks/useApiQuery';
import { getSalesReport, getSuppliesReport, toQueryString } from '../lib/api';
import { firstDayOfMonthIso, formatRupiah, formatTanggal, kedudukanLabel, todayIso } from '../lib/format';
import { navigate } from '../lib/router';
import { metodeLabel, pengadaanLabel } from '../lib/pengadaan';
import {
  buttonGhost,
  buttonPrimary,
  cardBase,
  filterCard,
  inputClass,
  tableBase,
  tableWrap,
  tdBase,
  tfootCell,
  thBase,
} from '../lib/styles';
import { checkPeriod, required } from '../lib/validation';
import type { ReportQuery, SalesReport } from '../types';

type Kind = 'penjualan' | 'supply';

interface Summary {
  total: number;
  jumlah: number;
  perMetode?: SalesReport['per_metode'];
  rows: { id: string; tanggal: string; nomor: string; pihak: string; total: number }[];
}

const path: Record<Kind, string> = { penjualan: '/laporan/penjualan', supply: '/laporan/supply' };

const fetchReport = ({ kind, query }: { kind: Kind; query: ReportQuery }) =>
  kind === 'penjualan'
    ? getSalesReport(query).then((r) => ({
        ...r,
        data: {
          total: r.data.total_nilai,
          jumlah: r.data.total_transaksi,
          perMetode: r.data.per_metode,
          rows: r.data.rincian.map((x) => ({
            id: x.transaksi_id,
            tanggal: x.tanggal,
            nomor: x.no_transaksi,
            pihak: `${x.nama_konsumen} (${kedudukanLabel[x.kedudukan_konsumen]}) · ${x.no_paket} · ${pengadaanLabel(x.metode, x.kondisi)}`,
            total: x.total_harga,
          })),
        } as Summary,
      }))
    : getSuppliesReport(query).then((r) => ({
        ...r,
        data: {
          total: r.data.total_nilai,
          jumlah: r.data.total_supply,
          rows: r.data.rincian.map((x) => ({
            id: x.supply_id,
            tanggal: x.tanggal,
            nomor: x.no_supply,
            pihak: x.nama_supplier,
            total: x.total_harga,
          })),
        } as Summary,
      }));

/** SCR-12 Rekap Penjualan / SCR-13 Rekap Supply (FSD-2.15, 2.16). Periode disimpan di query string. */
export default function RekapPage({ kind, search }: { kind: Kind; search: string }) {
  const params = new URLSearchParams(search);
  const period: ReportQuery = {
    tanggal_awal: params.get('awal') || firstDayOfMonthIso(),
    tanggal_akhir: params.get('akhir') || todayIso(),
  };
  const periodValid = !checkPeriod(period.tanggal_awal, period.tanggal_akhir);

  const [awal, setAwal] = useState(period.tanggal_awal);
  const [akhir, setAkhir] = useState(period.tanggal_akhir);
  const [errors, setErrors] = useState<{ awal?: string; akhir?: string }>({});

  const report = useApiQuery(fetchReport, { kind, query: period }, periodValid);

  const go = (nextKind: Kind, a: string, b: string) =>
    navigate(`${path[nextKind]}${toQueryString({ awal: a, akhir: b })}`, { keepScroll: true });

  /** Validasi periode di form; bila valid, tampilkan rekap untuk jenis yang dipilih. */
  const show = (nextKind: Kind) => {
    const next = {
      awal: awal ? checkPeriod(awal, akhir) : required('Tanggal Awal'),
      akhir: akhir ? undefined : required('Tanggal Akhir'),
    };
    setErrors(next);
    if (next.awal || next.akhir) return;
    go(nextKind, awal, akhir);
  };

  const apply = (event: FormEvent) => {
    event.preventDefault();
    show(kind);
  };

  const label = kind === 'penjualan' ? 'transaksi' : 'supply';

  // Penjualan memakai harga jual (sudah termasuk PPN); supply memakai harga beli (belum PPN).
  const keteranganPpn = kind === 'penjualan' ? 'Sudah termasuk PPN 11%' : 'Harga beli, belum termasuk PPN';

  return (
    <>
      <PageHeader title="Rekap Penjualan / Supply" subtitle="Pilih jenis dan periode untuk melihat ringkasan" />

      <form
        onSubmit={apply}
        noValidate
        className={`${filterCard} md:grid-cols-3 xl:grid-cols-[1fr_1fr_1fr_auto] xl:items-start`}
      >
        <FormField id="jenis" label="Jenis" required>
          <select id="jenis" className={`${inputClass(false)} font-bold`} value={kind} onChange={(e) => {
              if (e.target.value === 'tender') navigate(`/laporan/tender${toQueryString({ awal, akhir })}`);
              else show(e.target.value as Kind);
            }}>
            <option value="penjualan">Penjualan</option>
            <option value="supply">Supply</option>
            <option value="tender">Tender</option>
          </select>
        </FormField>
        <FormField id="tanggal_awal" label="Tanggal awal" error={errors.awal} required>
          <input
            {...fieldA11y('tanggal_awal', errors.awal)}
            type="date"
            className={inputClass(Boolean(errors.awal))}
            value={awal}
            onChange={(e) => setAwal(e.target.value)}
          />
        </FormField>
        <FormField id="tanggal_akhir" label="Tanggal akhir" error={errors.akhir} required>
          <input
            {...fieldA11y('tanggal_akhir', errors.akhir)}
            type="date"
            className={inputClass(Boolean(errors.akhir))}
            value={akhir}
            onChange={(e) => setAkhir(e.target.value)}
          />
        </FormField>
        <button type="submit" className={`${buttonPrimary} md:col-span-3 xl:col-span-1 xl:mt-[1.625rem] xl:w-56`}>
          Tampilkan rekap
        </button>
      </form>

      {!periodValid ? (
        <ErrorState error={new Error('Tanggal awal tidak boleh lebih dari tanggal akhir.')} />
      ) : report.error ? (
        <ErrorState error={report.error} onRetry={report.reload} />
      ) : !report.data ? (
        <LoadingState label="Menyusun rekap…" />
      ) : (
        <div className={report.isLoading ? 'opacity-60' : undefined} aria-busy={report.isLoading}>
          <div className="mb-5 grid gap-4 md:grid-cols-2">
            <div className="relative overflow-hidden rounded-card bg-primary bg-brand-gradient px-7 py-6 text-white shadow-button">
              <span
                className="pointer-events-none absolute -right-16 -bottom-24 h-56 w-56 rounded-full border border-white/10"
                aria-hidden="true"
              />
              <p className="relative text-sm font-bold text-white/85">Total keseluruhan</p>
              <p className="relative mt-3 text-3xl font-black tabular sm:text-4xl">{formatRupiah(report.data.total)}</p>
              <p className="relative mt-1 text-xs text-white/80 italic">{keteranganPpn}</p>
              <p className="relative mt-2 text-sm text-white/85">
                {formatTanggal(period.tanggal_awal)} – {formatTanggal(period.tanggal_akhir)}
              </p>
            </div>
            <div className={`${cardBase} border-l-4 border-l-primary-dark px-7 py-6`}>
              <p className="text-sm font-bold text-text-muted">Jumlah catatan</p>
              <p className="mt-3 text-3xl font-black text-primary-dark tabular sm:text-4xl">{report.data.jumlah}</p>
              <p className="mt-2 text-sm text-text-muted">{label} pada periode ini</p>
            </div>
          </div>

          {report.data.perMetode ? (
            <dl className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {report.data.perMetode.map((c) => (
                <div key={c.metode} className={`${cardBase} px-5 py-4`}>
                  <dt className="text-xs font-bold text-text-muted">{metodeLabel[c.metode]}</dt>
                  <dd className="mt-1 text-xl font-black text-primary-dark tabular">{formatRupiah(c.total_nilai)}</dd>
                  <dd className="text-xs text-text-muted">{c.jumlah_transaksi} transaksi</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {report.data.rows.length === 0 ? (
            <EmptyState message={report.message || 'Tidak ada data pada periode yang dipilih.'} />
          ) : (
            <div className={tableWrap}>
              <table className={tableBase}>
                <thead>
                  <tr>
                    <th className={thBase}>Tanggal</th>
                    <th className={thBase}>No.</th>
                    <th className={thBase}>{kind === 'penjualan' ? 'Konsumen' : 'Supplier'}</th>
                    <th className={`${thBase} text-right`}>
                      Total
                      <span className="block text-[0.7rem] font-semibold tracking-normal normal-case text-text-muted">
                        {keteranganPpn}
                      </span>
                    </th>
                    <th className={`${thBase} w-28`}>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {report.data.rows.map((row) => (
                    <tr key={row.id} className="transition hover:bg-primary-softer/50">
                      <td className={`${tdBase} whitespace-nowrap`}>{formatTanggal(row.tanggal)}</td>
                      <td className={`${tdBase} font-black`}>{row.nomor}</td>
                      <td className={tdBase}>{row.pihak}</td>
                      <td className={`${tdBase} tabular text-right font-bold text-text`}>{formatRupiah(row.total)}</td>
                      <td className={tdBase}>
                        <Link to={`${kind === 'penjualan' ? '/transaksi' : '/supply'}/${row.id}`} className={buttonGhost}>
                          <Icon name="eye" size={14} />
                          Lihat
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className={`${tfootCell} text-right font-black`}>
                      Total periode
                      <span className="block text-xs font-normal text-text-muted">{keteranganPpn}</span>
                    </td>
                    <td className={`${tfootCell} text-right font-black text-primary-dark tabular`}>
                      {formatRupiah(report.data.total)}
                    </td>
                    <td className={tfootCell} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
