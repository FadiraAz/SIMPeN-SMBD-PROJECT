import { useState, type FormEvent } from 'react';
import { KondisiBadge, PaketStatusBadge } from '../components/Badge';
import FormField from '../components/FormField';
import Icon from '../components/Icon';
import Link from '../components/Link';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanel';
import { useApiQuery } from '../hooks/useApiQuery';
import { listPackages, toQueryString } from '../lib/api';
import { formatRupiah, formatTanggal } from '../lib/format';
import { kondisiLabel, metodeLabel, semuaMetode, semuaStatusPaket, statusPaketLabel } from '../lib/pengadaan';
import { navigate } from '../lib/router';
import {
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  filterCard,
  inputClass,
  tableBase,
  tableWrap,
  tdBase,
  thBase,
} from '../lib/styles';
import type { Kondisi, Metode, PaketQuery, StatusPaket } from '../types';

function readQuery(search: string) {
  const p = new URLSearchParams(search);
  const metode = p.get('metode') ?? '';
  const kondisi = p.get('kondisi') ?? '';
  const status = p.get('status') ?? '';
  return {
    q: p.get('q') ?? '',
    metode: (semuaMetode as string[]).includes(metode) ? (metode as Metode) : '',
    kondisi: kondisi === 'NORMAL' || kondisi === 'KHUSUS' ? (kondisi as Kondisi) : '',
    status: (semuaStatusPaket as string[]).includes(status) ? (status as StatusPaket) : '',
    page: Math.max(1, Math.floor(Number(p.get('page')) || 1)),
  } as const;
}

/** Daftar Paket Pengadaan: paket, status, nilai kontrak, dan berapa yang sudah terjual. */
export default function PaketListPage({ search }: { search: string }) {
  const initial = readQuery(search);
  const [q, setQ] = useState(initial.q);
  const [metode, setMetode] = useState<Metode | ''>(initial.metode);
  const [kondisi, setKondisi] = useState<Kondisi | ''>(initial.kondisi);
  const [status, setStatus] = useState<StatusPaket | ''>(initial.status);

  const query: PaketQuery = {
    q: initial.q || undefined,
    metode: initial.metode,
    kondisi: initial.kondisi,
    status: initial.status,
    page: initial.page,
    per_page: 15,
  };
  const list = useApiQuery(listPackages, query);

  const go = (next: { q: string; metode: string; kondisi: string; status: string; page?: number }) =>
    navigate(
      `/paket${toQueryString({
        q: next.q.trim() || undefined,
        metode: next.metode || undefined,
        kondisi: next.kondisi || undefined,
        status: next.status || undefined,
        page: next.page && next.page > 1 ? next.page : undefined,
      })}`,
      { keepScroll: true },
    );

  const apply = (event: FormEvent) => {
    event.preventDefault();
    go({ q, metode, kondisi, status });
  };
  const reset = () => {
    setQ('');
    setMetode('');
    setKondisi('');
    setStatus('');
    go({ q: '', metode: '', kondisi: '', status: '' });
  };
  const adaFilter = Boolean(initial.q || initial.metode || initial.kondisi || initial.status);

  return (
    <>
      <PageHeader
        title="Paket Pengadaan"
        subtitle="Satu paket = satu pekerjaan dari satu instansi: penawaran, hasil, kontrak, lalu penjualan."
        actions={
          <Link to="/paket/tambah" className={buttonPrimary}>
            <Icon name="plus" size={16} />
            Tambah paket
          </Link>
        }
      />

      <form onSubmit={apply} className={`${filterCard} md:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr_auto]`}>
        <FormField id="q" label="Nomor, nama paket, atau instansi">
          <input id="q" className={inputClass(false)} value={q} onChange={(e) => setQ(e.target.value)} maxLength={150} />
        </FormField>
        <FormField id="metode" label="Metode">
          <select id="metode" className={inputClass(false)} value={metode} onChange={(e) => setMetode(e.target.value as Metode | '')}>
            <option value="">Semua</option>
            {semuaMetode.map((m) => (
              <option key={m} value={m}>
                {metodeLabel[m]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="kondisi" label="Kondisi">
          <select id="kondisi" className={inputClass(false)} value={kondisi} onChange={(e) => setKondisi(e.target.value as Kondisi | '')}>
            <option value="">Semua</option>
            <option value="NORMAL">{kondisiLabel.NORMAL}</option>
            <option value="KHUSUS">{kondisiLabel.KHUSUS}</option>
          </select>
        </FormField>
        <FormField id="status" label="Status">
          <select id="status" className={inputClass(false)} value={status} onChange={(e) => setStatus(e.target.value as StatusPaket | '')}>
            <option value="">Semua</option>
            {semuaStatusPaket.map((s) => (
              <option key={s} value={s}>
                {statusPaketLabel[s]}
              </option>
            ))}
          </select>
        </FormField>
        <div className="flex gap-2 md:col-span-2 xl:col-span-1 xl:mt-[1.625rem]">
          <button type="submit" className={buttonPrimary}>
            <Icon name="search" size={16} />
            Cari
          </button>
          <button type="button" className={buttonSecondary} onClick={reset} disabled={!adaFilter && !q && !metode && !kondisi && !status}>
            Reset
          </button>
        </div>
      </form>

      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState />
      ) : list.data.length === 0 ? (
        <EmptyState message={adaFilter ? 'Tidak ada paket yang cocok dengan filter.' : 'Belum ada paket pengadaan.'}>
          {!adaFilter ? (
            <Link to="/paket/tambah" className={`${buttonPrimary} mt-2`}>
              Buat paket pertama
            </Link>
          ) : null}
        </EmptyState>
      ) : (
        <div className={list.isLoading ? 'opacity-60' : undefined} aria-busy={list.isLoading}>
          <div className={tableWrap}>
            <table className={`${tableBase} min-w-[860px]`}>
              <thead>
                <tr>
                  <th className={thBase}>Paket</th>
                  <th className={thBase}>Instansi</th>
                  <th className={thBase}>Metode</th>
                  <th className={thBase}>Status</th>
                  <th className={`${thBase} text-right`}>Nilai kontrak</th>
                  <th className={`${thBase} text-right`}>Sudah dijual</th>
                  <th className={`${thBase} w-28`}>Detail</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((p) => (
                  <tr key={p.paket_id} className="transition hover:bg-primary-softer/50">
                    <td className={tdBase}>
                      <span className="block font-black">{p.no_paket}</span>
                      <span className="mt-0.5 block text-xs text-text-muted">{p.nama_paket}</span>
                      <span className="mt-0.5 block text-xs text-text-muted">{formatTanggal(p.tanggal_paket)}</span>
                    </td>
                    <td className={tdBase}>{p.nama_instansi}</td>
                    <td className={tdBase}>
                      <span className="block font-bold">{metodeLabel[p.metode]}</span>
                      <span className="mt-1 inline-block">
                        <KondisiBadge kondisi={p.kondisi} />
                      </span>
                      {p.paket_otomatis ? <span className="mt-1 block text-xs text-text-muted">Paket otomatis</span> : null}
                    </td>
                    <td className={tdBase}>
                      <PaketStatusBadge status={p.status_paket} />
                    </td>
                    <td className={`${tdBase} tabular text-right font-bold`}>{formatRupiah(p.nilai_kontrak)}</td>
                    <td className={`${tdBase} tabular text-right`}>
                      {formatRupiah(p.terjual)}
                      {p.sisa_kontrak !== null ? (
                        <span className="block text-xs text-text-muted">sisa {formatRupiah(p.sisa_kontrak)}</span>
                      ) : null}
                    </td>
                    <td className={tdBase}>
                      <Link to={`/paket/${p.paket_id}`} className={buttonGhost}>
                        <Icon name="eye" size={14} />
                        Buka
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.meta ? (
            <Pagination
              meta={list.meta}
              onChange={(page) => go({ q: initial.q, metode: initial.metode, kondisi: initial.kondisi, status: initial.status, page })}
            />
          ) : null}
        </div>
      )}

      <NoteBox className="mt-6">
        Tender dibuat di sini, lalu dicatat penawaran, hasil (menang / kalah / gugur), dan kontraknya. Penjualan hanya bisa
        dicatat untuk paket yang sudah berkontrak. Untuk metode langsung, paket bisa dibuat sekaligus dari form
        Catat Transaksi Penjualan.
      </NoteBox>
    </>
  );
}
