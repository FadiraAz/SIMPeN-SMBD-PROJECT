import { useState, type FormEvent } from 'react';
import FormField from '../components/FormField';
import { fieldA11y } from '../lib/fieldA11y';
import Icon from '../components/Icon';
import Link from '../components/Link';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanel';
import { useApiQuery } from '../hooks/useApiQuery';
import { listAuditLogs } from '../lib/api';
import { formatWaktu } from '../lib/format';
import {
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  chip,
  filterCard,
  inputClass,
  tableBase,
  tableWrap,
  tdBase,
  thBase,
} from '../lib/styles';
import { checkPeriod } from '../lib/validation';
import type { AuditAction, AuditLog, AuditLogQuery } from '../types';

/** Nama aksi yang mudah dibaca. */
const auditLabels: Record<AuditAction, string> = {
  LOGIN_SUCCESS: 'Login berhasil',
  LOGIN_FAILED: 'Gagal login',
  LOGOUT: 'Logout',
  ACCESS_DENIED: 'Akses ditolak',
  ACCOUNT_UPDATED: 'Ubah akun',
  PASSWORD_CHANGED: 'Ubah kata sandi',
  USER_CREATED: 'Tambah pengguna',
  USER_UPDATED: 'Ubah pengguna',
  USER_STATUS_CHANGED: 'Ubah status pengguna',
  SALE_CREATED: 'Catat transaksi',
  SALE_UPDATED: 'Koreksi transaksi',
  SALE_NOTA_UPLOADED: 'Upload nota transaksi',
  SALE_NOTA_VERIFIED: 'Periksa nota transaksi',
  SUPPLY_CREATED: 'Catat supply',
  SUPPLY_UPDATED: 'Koreksi supply',
  SUPPLY_NOTA_UPLOADED: 'Upload nota supply',
  SUPPLY_NOTA_VERIFIED: 'Periksa nota supply',
  PRODUCT_CREATED: 'Tambah produk',
  PRODUCT_UPDATED: 'Ubah produk / harga',
  PRODUCT_STATUS_CHANGED: 'Ubah status produk',
  BUYER_CREATED: 'Tambah instansi pembeli',
  BUYER_UPDATED: 'Ubah instansi pembeli',
  EMERGENCY_CREATED: 'Catat status darurat',
  PACKAGE_CREATED: 'Buat paket pengadaan',
  PACKAGE_UPDATED: 'Ubah paket pengadaan',
  BID_CREATED: 'Catat penawaran',
  BID_RESULT: 'Catat / koreksi hasil penawaran',
  CONTRACT_CREATED: 'Catat kontrak',
  DOCUMENT_UPLOADED: 'Upload dokumen pengadaan',
  DOCUMENT_REVIEWED: 'Periksa dokumen pengadaan',
  COMPANY_UPDATED: 'Ubah data perusahaan',
  EMPLOYEE_CREATED: 'Tambah pegawai',
  EMPLOYEE_UPDATED: 'Ubah pegawai',
  PAYROLL_GENERATED: 'Hitung gaji bulanan',
};

const tautanUrl: Record<NonNullable<AuditLog['tautan']>['jenis'], (id: string) => string> = {
  penjualan: (id) => `/transaksi/${id}`,
  supply: (id) => `/supply/${id}`,
  produk: (id) => `/produk/${id}/ubah`,
  paket: (id) => `/paket/${id}`,
};

const tone: Partial<Record<AuditAction, string>> = {
  LOGIN_FAILED: 'border-danger/30 bg-danger-bg text-danger',
  ACCESS_DENIED: 'border-danger/30 bg-danger-bg text-danger',
  SALE_UPDATED: 'border-primary/30 bg-primary-soft text-primary-dark',
  SUPPLY_UPDATED: 'border-primary/30 bg-primary-soft text-primary-dark',
  SALE_NOTA_UPLOADED: 'border-primary/30 bg-primary-soft text-primary-dark',
  SUPPLY_NOTA_UPLOADED: 'border-primary/30 bg-primary-soft text-primary-dark',
  SALE_NOTA_VERIFIED: 'border-success/20 bg-success-bg text-success',
  SUPPLY_NOTA_VERIFIED: 'border-success/20 bg-success-bg text-success',
  PRODUCT_UPDATED: 'border-primary/30 bg-primary-soft text-primary-dark',
  PRODUCT_STATUS_CHANGED: 'border-primary/30 bg-primary-soft text-primary-dark',
  BID_RESULT: 'border-primary/30 bg-primary-soft text-primary-dark',
  DOCUMENT_REVIEWED: 'border-success/20 bg-success-bg text-success',
  PACKAGE_UPDATED: 'border-primary/30 bg-primary-soft text-primary-dark',
};

/** Ringkasan dari server; catatan lama tanpa ringkasan memakai endpoint ("PATCH /sales/<id>"). */
const keterangan = (log: AuditLog): string => log.keterangan ?? (log.endpoint ?? '-').replace('/api/v1', '');

const kosong: AuditLogQuery = { page: 1, per_page: 15 };

/** Audit Log (hanya SUPERADMIN). Read-only: tidak ada ubah/hapus. */
export default function AuditLogPage() {
  const [q, setQ] = useState('');
  const [aksi, setAksi] = useState<AuditAction | ''>('');
  const [awal, setAwal] = useState('');
  const [akhir, setAkhir] = useState('');
  const [periodError, setPeriodError] = useState('');
  const [query, setQuery] = useState<AuditLogQuery>(kosong);

  const logs = useApiQuery(listAuditLogs, query);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const error = checkPeriod(awal, akhir);
    setPeriodError(error ?? '');
    if (error) return;
    setQuery({
      q: q.trim() || undefined,
      action_type: aksi || undefined,
      tanggal_awal: awal || undefined,
      tanggal_akhir: akhir || undefined,
      page: 1,
      per_page: 15,
    });
  };

  const reset = () => {
    setQ('');
    setAksi('');
    setAwal('');
    setAkhir('');
    setPeriodError('');
    setQuery(kosong);
  };

  const filtered = Boolean(query.q || query.action_type || query.tanggal_awal || query.tanggal_akhir);

  return (
    <>
      <PageHeader title="Audit Log" subtitle="Catatan login, akses, kelola pengguna, dan koreksi data, terbaru di atas" />

      <form
        onSubmit={apply}
        noValidate
        className={`${filterCard} md:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr_1fr_auto] xl:items-start`}
      >
        <FormField id="q" label="Email pengguna">
          <input
            id="q"
            className={inputClass(false)}
            placeholder="Cari email…"
            maxLength={100}
            autoComplete="off"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </FormField>
        <FormField id="aksi" label="Jenis aksi">
          <select
            id="aksi"
            className={inputClass(false)}
            value={aksi}
            onChange={(e) => setAksi(e.target.value as AuditAction | '')}
          >
            <option value="">Semua aksi</option>
            {(Object.keys(auditLabels) as AuditAction[]).map((a) => (
              <option key={a} value={a}>
                {auditLabels[a]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="tanggal_awal" label="Tanggal awal" error={periodError}>
          <input
            {...fieldA11y('tanggal_awal', periodError)}
            type="date"
            className={inputClass(Boolean(periodError))}
            value={awal}
            onChange={(e) => setAwal(e.target.value)}
          />
        </FormField>
        <FormField id="tanggal_akhir" label="Tanggal akhir">
          <input
            id="tanggal_akhir"
            type="date"
            className={inputClass(Boolean(periodError))}
            value={akhir}
            onChange={(e) => setAkhir(e.target.value)}
          />
        </FormField>
        <div className="flex gap-2 xl:mt-[1.625rem]">
          <button type="submit" className={`${buttonPrimary} xl:w-32`}>
            Tampilkan
          </button>
          <button type="button" className={buttonSecondary} onClick={reset} disabled={!filtered && !q && !aksi && !awal && !akhir}>
            Reset
          </button>
        </div>
      </form>

      {logs.error ? (
        <ErrorState error={logs.error} onRetry={logs.reload} />
      ) : logs.isLoading && !logs.data ? (
        <LoadingState />
      ) : logs.data && logs.data.length === 0 ? (
        <EmptyState message={filtered ? 'Data tidak ditemukan.' : 'Belum ada catatan audit.'} />
      ) : logs.data ? (
        <>
          <div className={`${tableWrap} ${logs.isLoading ? 'opacity-60' : ''}`} aria-busy={logs.isLoading}>
            <table className={tableBase}>
              <thead>
                <tr>
                  <th className={thBase}>Waktu</th>
                  <th className={thBase}>Pengguna</th>
                  <th className={thBase}>Aksi</th>
                  <th className={thBase}>Alamat IP</th>
                  <th className={thBase}>Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {logs.data.map((log) => (
                  <tr key={log.log_id} className="transition hover:bg-primary-softer/50">
                    <td className={`${tdBase} whitespace-nowrap text-text-muted`}>{formatWaktu(log.waktu)}</td>
                    <td className={`${tdBase} font-bold`}>{log.email}</td>
                    <td className={tdBase}>
                      <span className={`${chip} ${tone[log.action_type] ?? ''}`}>
                        {auditLabels[log.action_type] ?? log.action_type}
                      </span>
                    </td>
                    <td className={`${tdBase} tabular text-text-muted`}>{log.ip_address}</td>
                    <td className={tdBase}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-text-muted" title={log.endpoint ?? undefined}>
                          {keterangan(log)}
                        </span>
                        {log.tautan ? (
                          <Link
                            to={tautanUrl[log.tautan.jenis](log.tautan.id)}
                            className={buttonGhost}
                          >
                            <Icon name="eye" size={14} />
                            Lihat
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {logs.meta ? <Pagination meta={logs.meta} onChange={(page) => setQuery((c) => ({ ...c, page }))} /> : null}
        </>
      ) : null}

      <NoteBox icon="shield" className="mt-6">
        Semua aksi tercatat: login/logout, akses ditolak, ubah akun dan pengguna, tambah/ubah/status produk,
        catat dan koreksi transaksi/supply, upload nota, paket pengadaan (penawaran, hasil, kontrak, dokumen), data perusahaan, serta pegawai dan penggajian. Kolom keterangan berisi ringkasan
        (nomor, kolom yang diubah, harga lama → baru). Halaman ini hanya untuk dibaca.
      </NoteBox>
    </>
  );
}
