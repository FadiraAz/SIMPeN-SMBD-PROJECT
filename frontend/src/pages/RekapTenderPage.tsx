import { useState, type FormEvent } from 'react';
import { PaketStatusBadge } from '../components/Badge';
import FormField from '../components/FormField';
import Link from '../components/Link';
import PageHeader from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanel';
import { useApiQuery } from '../hooks/useApiQuery';
import { getTenderReport, toQueryString } from '../lib/api';
import { fieldA11y } from '../lib/fieldA11y';
import { firstDayOfMonthIso, formatRupiah, formatTanggal, todayIso } from '../lib/format';
import { kondisiLabel, metodeLabel } from '../lib/pengadaan';
import { navigate } from '../lib/router';
import { buttonGhost, buttonPrimary, cardBase, filterCard, inputClass, tableBase, tableWrap, tdBase, thBase } from '../lib/styles';
import { checkPeriod, required } from '../lib/validation';
import type { ReportQuery } from '../types';

/** Laporan Tender (hanya Superadmin): hasil penawaran pada periode, tingkat menang, dan nilai paket. */
export default function RekapTenderPage({ search }: { search: string }) {
  const params = new URLSearchParams(search);
  const period: ReportQuery = {
    tanggal_awal: params.get('awal') || firstDayOfMonthIso(),
    tanggal_akhir: params.get('akhir') || todayIso(),
  };
  const periodValid = !checkPeriod(period.tanggal_awal, period.tanggal_akhir);
  const [awal, setAwal] = useState(period.tanggal_awal);
  const [akhir, setAkhir] = useState(period.tanggal_akhir);
  const [errors, setErrors] = useState<{ awal?: string; akhir?: string }>({});
  const report = useApiQuery(getTenderReport, period, periodValid);

  const go = (kind: string, a: string, b: string) =>
    navigate(`${kind}${toQueryString({ awal: a, akhir: b })}`, { keepScroll: true });

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      awal: awal ? checkPeriod(awal, akhir) : required('Tanggal Awal'),
      akhir: akhir ? undefined : required('Tanggal Akhir'),
    };
    setErrors(next);
    if (next.awal || next.akhir) return;
    go('/laporan/tender', awal, akhir);
  };

  const d = report.data;
  const kartu = d
    ? [
        { label: 'Penawaran tender', nilai: String(d.total_diikuti) },
        { label: 'Menang', nilai: String(d.menang) },
        { label: 'Kalah', nilai: String(d.kalah) },
        { label: 'Gugur', nilai: String(d.gugur) },
        { label: 'Masih diajukan', nilai: String(d.diajukan) },
        { label: 'Tingkat menang', nilai: d.tingkat_menang === null ? '-' : `${d.tingkat_menang.toString().replace('.', ',')}%` },
      ]
    : [];

  return (
    <>
      <PageHeader title="Laporan Tender" subtitle="Hasil penawaran pada periode (berdasarkan tanggal penawaran)" />
      <form onSubmit={apply} noValidate className={`${filterCard} md:grid-cols-3 xl:grid-cols-[1fr_1fr_1fr_auto] xl:items-start`}>
        <FormField id="jenis" label="Jenis" required>
          <select
            id="jenis"
            className={`${inputClass(false)} font-bold`}
            value="tender"
            onChange={(e) => go(e.target.value === 'tender' ? '/laporan/tender' : `/laporan/${e.target.value}`, awal, akhir)}
          >
            <option value="penjualan">Penjualan</option>
            <option value="supply">Supply</option>
            <option value="tender">Tender</option>
          </select>
        </FormField>
        <FormField id="tanggal_awal" label="Tanggal awal" error={errors.awal} required>
          <input {...fieldA11y('tanggal_awal', errors.awal)} type="date" className={inputClass(Boolean(errors.awal))} value={awal} onChange={(e) => setAwal(e.target.value)} />
        </FormField>
        <FormField id="tanggal_akhir" label="Tanggal akhir" error={errors.akhir} required>
          <input {...fieldA11y('tanggal_akhir', errors.akhir)} type="date" className={inputClass(Boolean(errors.akhir))} value={akhir} onChange={(e) => setAkhir(e.target.value)} />
        </FormField>
        <button type="submit" className={`${buttonPrimary} md:col-span-3 xl:col-span-1 xl:mt-[1.625rem] xl:w-56`}>
          Tampilkan laporan
        </button>
      </form>

      {!periodValid ? (
        <ErrorState error={new Error('Tanggal awal tidak boleh lebih dari tanggal akhir.')} />
      ) : report.error ? (
        <ErrorState error={report.error} onRetry={report.reload} />
      ) : !d ? (
        <LoadingState label="Menyusun laporan…" />
      ) : (
        <div className={report.isLoading ? 'opacity-60' : undefined} aria-busy={report.isLoading}>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {kartu.map((k) => (
              <div key={k.label} className={`${cardBase} px-5 py-4`}>
                <p className="text-xs font-bold text-text-muted">{k.label}</p>
                <p className="mt-1 text-2xl font-black text-primary-dark tabular">{k.nilai}</p>
              </div>
            ))}
            <div className={`${cardBase} px-5 py-4 sm:col-span-2 xl:col-span-3`}>
              <p className="text-xs font-bold text-text-muted">Nilai penawaran yang menang</p>
              <p className="mt-1 text-2xl font-black text-primary-dark tabular">{formatRupiah(d.nilai_menang)}</p>
              <p className="text-xs text-text-muted">Tingkat menang = menang ÷ (menang + kalah + gugur).</p>
            </div>
          </div>

          {d.per_metode.length > 0 ? (
            <dl className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {d.per_metode.map((m) => (
                <div key={`${m.metode}-${m.kondisi}`} className={`${cardBase} px-5 py-4`}>
                  <dt className="text-xs font-bold text-text-muted">
                    {metodeLabel[m.metode]} · {kondisiLabel[m.kondisi]}
                  </dt>
                  <dd className="mt-1 text-xl font-black text-primary-dark tabular">{formatRupiah(m.nilai_kontrak)}</dd>
                  <dd className="text-xs text-text-muted">{m.jumlah_paket} paket (nilai kontrak)</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {d.rincian.length === 0 ? (
            <EmptyState message={report.message || 'Tidak ada penawaran pada periode yang dipilih.'} />
          ) : (
            <div className={tableWrap}>
              <table className={`${tableBase} min-w-[820px]`}>
                <thead>
                  <tr>
                    <th className={thBase}>Tanggal</th>
                    <th className={thBase}>Paket</th>
                    <th className={thBase}>Instansi</th>
                    <th className={`${thBase} text-right`}>Penawaran</th>
                    <th className={`${thBase} text-right`}>HPS</th>
                    <th className={thBase}>Hasil</th>
                    <th className={`${thBase} w-24`}>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {d.rincian.map((r) => (
                    <tr key={r.penawaran_id}>
                      <td className={`${tdBase} whitespace-nowrap`}>{formatTanggal(r.tanggal_penawaran)}</td>
                      <td className={tdBase}>
                        <span className="block font-black">{r.no_paket}</span>
                        <span className="block text-xs text-text-muted">{r.nama_paket}</span>
                      </td>
                      <td className={tdBase}>{r.nama_instansi}</td>
                      <td className={`${tdBase} tabular text-right font-bold`}>{formatRupiah(r.nilai_penawaran)}</td>
                      <td className={`${tdBase} tabular text-right`}>{formatRupiah(r.hps)}</td>
                      <td className={tdBase}>
                        <PaketStatusBadge status={r.status} />
                        {r.alasan ? <span className="mt-1 block text-xs text-text-muted">{r.alasan}</span> : null}
                      </td>
                      <td className={tdBase}>
                        <PaketLink no={r.no_paket} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** Rincian laporan membawa nomor paket; tautan memakai pencarian nomor di daftar paket. */
function PaketLink({ no }: { no: string }) {
  return (
    <Link to={`/paket${toQueryString({ q: no })}`} className={buttonGhost}>
      Buka
    </Link>
  );
}
