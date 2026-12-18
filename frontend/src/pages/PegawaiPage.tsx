import { useState, type FormEvent } from 'react';
import { StatusBadge } from '../components/Badge';
import FormField from '../components/FormField';
import Icon, { Spinner } from '../components/Icon';
import Modal from '../components/Modal';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanel';
import { useToast } from '../context/toastContext';
import { useApiQuery } from '../hooks/useApiQuery';
import { createEmployee, generatePayroll, getPayrollRules, listEmployees, listPayroll, updateEmployee } from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { fieldA11y } from '../lib/fieldA11y';
import { formatRupiah, formatTanggal, todayIso } from '../lib/format';
import {
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  tableBase,
  tableWrap,
  tdBase,
  tfootCell,
  thBase,
} from '../lib/styles';
import { checkPositive, checkText, required, toNumber, type FormErrors } from '../lib/validation';
import type { Employee } from '../types';

type Tab = 'pegawai' | 'gaji';

/** Pegawai & Gaji (hanya Superadmin): data pegawai dan perhitungan gaji bulanan beserta PPh 21. */
export default function PegawaiPage() {
  const [tab, setTab] = useState<Tab>('pegawai');
  const tabClass = (t: Tab) =>
    `rounded-lg border px-4 py-2 text-sm font-bold transition ${
      tab === t ? 'border-primary-dark bg-primary-dark text-white' : 'border-border bg-surface text-text hover:bg-primary-softer'
    }`;
  return (
    <>
      <PageHeader title="Pegawai & Gaji" subtitle="Data pegawai dan gaji bulanan. PPh 21 dihitung otomatis." />
      <div className="mb-5 flex gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'pegawai'} className={tabClass('pegawai')} onClick={() => setTab('pegawai')}>
          Pegawai
        </button>
        <button type="button" role="tab" aria-selected={tab === 'gaji'} className={tabClass('gaji')} onClick={() => setTab('gaji')}>
          Penggajian
        </button>
      </div>
      {tab === 'pegawai' ? <DaftarPegawai /> : <Penggajian />}
    </>
  );
}

function DaftarPegawai() {
  const { show } = useToast();
  const list = useApiQuery(listEmployees, null);
  const [edit, setEdit] = useState<Employee | 'baru' | null>(null);

  const ubahStatus = async (e: Employee) => {
    try {
      const res = await updateEmployee(e.pegawai_id, { status: e.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF' });
      show({ type: 'success', message: res.message });
      list.reload();
    } catch (error) {
      show({ type: 'error', message: getErrorMessage(error) });
    }
  };

  return (
    <>
      <div className="mb-4 flex justify-end">
        <button type="button" className={buttonPrimary} onClick={() => setEdit('baru')}>
          <Icon name="plus" size={16} />
          Tambah pegawai
        </button>
      </div>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState />
      ) : list.data.length === 0 ? (
        <EmptyState message="Belum ada pegawai." />
      ) : (
        <div className={tableWrap}>
          <table className={`${tableBase} min-w-[860px]`}>
            <thead>
              <tr>
                <th className={thBase}>Pegawai</th>
                <th className={`${thBase} text-right`}>Gaji pokok</th>
                <th className={`${thBase} text-right`}>Tunjangan</th>
                <th className={`${thBase} text-right`}>PPh 21 / bulan</th>
                <th className={`${thBase} text-right`}>Gaji bersih</th>
                <th className={thBase}>Status</th>
                <th className={thBase}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((e) => (
                <tr key={e.pegawai_id}>
                  <td className={tdBase}>
                    <span className="block font-bold">{e.nama}</span>
                    <span className="block text-xs text-text-muted">
                      {e.jabatan} · masuk {formatTanggal(e.tanggal_masuk)}
                    </span>
                  </td>
                  <td className={`${tdBase} tabular text-right`}>{formatRupiah(e.gaji_pokok)}</td>
                  <td className={`${tdBase} tabular text-right`}>{formatRupiah(e.tunjangan)}</td>
                  <td className={`${tdBase} tabular text-right`}>{formatRupiah(e.perkiraan_pph21)}</td>
                  <td className={`${tdBase} tabular text-right font-bold`}>{formatRupiah(e.perkiraan_gaji_bersih)}</td>
                  <td className={tdBase}>
                    <StatusBadge status={e.status} />
                  </td>
                  <td className={tdBase}>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={buttonGhost} onClick={() => setEdit(e)}>
                        <Icon name="pencil" size={13} />
                        Ubah
                      </button>
                      <button type="button" className={buttonGhost} onClick={() => void ubahStatus(e)}>
                        {e.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit ? (
        <PegawaiModal
          pegawai={edit === 'baru' ? null : edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            list.reload();
          }}
        />
      ) : null}
    </>
  );
}

function PegawaiModal({ pegawai, onClose, onSaved }: { pegawai: Employee | null; onClose: () => void; onSaved: () => void }) {
  const { show } = useToast();
  const [nama, setNama] = useState(pegawai?.nama ?? '');
  const [jabatan, setJabatan] = useState(pegawai?.jabatan ?? '');
  const [masuk, setMasuk] = useState(pegawai?.tanggal_masuk ?? todayIso());
  const [pokok, setPokok] = useState(pegawai ? String(pegawai.gaji_pokok) : '');
  const [tunjangan, setTunjangan] = useState(pegawai ? String(pegawai.tunjangan) : '0');
  const [npwp, setNpwp] = useState(pegawai?.npwp ?? '');
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next: FormErrors = {};
    const namaErr = checkText(nama, 'Nama Pegawai', 100);
    if (namaErr) next.nama = namaErr;
    const jabErr = checkText(jabatan, 'Jabatan', 100);
    if (jabErr) next.jabatan = jabErr;
    if (!pegawai && !masuk) next.tanggal_masuk = required('Tanggal Masuk');
    const pokokErr = checkPositive(pokok, 'Gaji Pokok');
    if (pokokErr) next.gaji_pokok = pokokErr;
    const tunj = toNumber(tunjangan === '' ? '0' : tunjangan);
    if (!Number.isFinite(tunj) || tunj < 0) next.tunjangan = 'Tunjangan tidak boleh negatif.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      const res = pegawai
        ? await updateEmployee(pegawai.pegawai_id, {
            nama: nama.trim(),
            jabatan: jabatan.trim(),
            gaji_pokok: toNumber(pokok),
            tunjangan: tunj,
            npwp: npwp.trim() || undefined,
          })
        : await createEmployee({
            nama: nama.trim(),
            jabatan: jabatan.trim(),
            tanggal_masuk: masuk,
            gaji_pokok: toNumber(pokok),
            tunjangan: tunj,
            npwp: npwp.trim() || undefined,
          });
      show({ type: 'success', message: res.message });
      onSaved();
    } catch (error) {
      setErrors(getFieldErrors(error));
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={pegawai ? 'Ubah pegawai' : 'Tambah pegawai'}
      description="Perubahan gaji berlaku untuk penggajian bulan berikutnya. Gaji yang sudah dihitung tidak berubah."
      onClose={onClose}
      busy={saving}
      size="lg"
    >
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <FormField id="p_nama" label="Nama" error={errors.nama} required>
          <input {...fieldA11y('p_nama', errors.nama)} className={inputClass(Boolean(errors.nama))} maxLength={100} value={nama} onChange={(e) => setNama(e.target.value)} />
        </FormField>
        <FormField id="p_jabatan" label="Jabatan" error={errors.jabatan} required>
          <input {...fieldA11y('p_jabatan', errors.jabatan)} className={inputClass(Boolean(errors.jabatan))} maxLength={100} value={jabatan} onChange={(e) => setJabatan(e.target.value)} />
        </FormField>
        {!pegawai ? (
          <FormField id="p_masuk" label="Tanggal masuk" error={errors.tanggal_masuk} required>
            <input {...fieldA11y('p_masuk', errors.tanggal_masuk)} type="date" max={todayIso()} className={inputClass(Boolean(errors.tanggal_masuk))} value={masuk} onChange={(e) => setMasuk(e.target.value)} />
          </FormField>
        ) : null}
        <FormField id="p_npwp" label="NPWP" error={errors.npwp}>
          <input id="p_npwp" className={inputClass(Boolean(errors.npwp))} maxLength={25} value={npwp} onChange={(e) => setNpwp(e.target.value)} />
        </FormField>
        <FormField id="p_pokok" label="Gaji pokok (Rp / bulan)" error={errors.gaji_pokok} required>
          <input {...fieldA11y('p_pokok', errors.gaji_pokok)} inputMode="decimal" className={inputClass(Boolean(errors.gaji_pokok))} value={pokok} onChange={(e) => setPokok(e.target.value)} />
        </FormField>
        <FormField id="p_tunj" label="Tunjangan (Rp / bulan)" error={errors.tunjangan}>
          <input {...fieldA11y('p_tunj', errors.tunjangan)} inputMode="decimal" className={inputClass(Boolean(errors.tunjangan))} value={tunjangan} onChange={(e) => setTunjangan(e.target.value)} />
        </FormField>
        <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:col-span-2 sm:flex-row sm:justify-end">
          <button type="button" className={buttonSecondary} onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button type="submit" className={buttonPrimary} disabled={saving}>
            {saving ? <Spinner size={16} /> : null}
            Simpan
          </button>
        </div>
      </form>
    </Modal>
  );
}

const periodeSekarang = () => todayIso().slice(0, 7);

function Penggajian() {
  const { show } = useToast();
  const [periode, setPeriode] = useState(periodeSekarang());
  const [busy, setBusy] = useState(false);
  const rules = useApiQuery(getPayrollRules, null);
  const payroll = useApiQuery(listPayroll, { periode }, /^\d{4}-\d{2}$/.test(periode));

  const hitung = async () => {
    setBusy(true);
    try {
      const res = await generatePayroll(periode);
      show({
        type: 'success',
        message: `Gaji ${periode} dihitung: ${res.data.baru ?? 0} baru, ${res.data.dilewati ?? 0} sudah ada sebelumnya.`,
      });
      payroll.reload();
    } catch (error) {
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <FormField id="periode" label="Periode (bulan)">
          <input id="periode" type="month" max={periodeSekarang()} className={inputClass(false)} value={periode} onChange={(e) => setPeriode(e.target.value)} />
        </FormField>
        <button type="button" className={buttonPrimary} onClick={() => void hitung()} disabled={busy || !periode}>
          {busy ? <Spinner size={16} /> : <Icon name="refresh" size={16} />}
          Hitung gaji bulan ini
        </button>
      </div>

      {payroll.error ? (
        <ErrorState error={payroll.error} onRetry={payroll.reload} />
      ) : !payroll.data ? (
        <LoadingState />
      ) : payroll.data.items.length === 0 ? (
        <EmptyState message="Gaji periode ini belum dihitung. Tekan Hitung gaji." />
      ) : (
        <div className={tableWrap}>
          <table className={`${tableBase} min-w-[820px]`}>
            <thead>
              <tr>
                <th className={thBase}>Pegawai</th>
                <th className={`${thBase} text-right`}>Gaji pokok</th>
                <th className={`${thBase} text-right`}>Tunjangan</th>
                <th className={`${thBase} text-right`}>Bruto</th>
                <th className={`${thBase} text-right`}>PPh 21</th>
                <th className={`${thBase} text-right`}>Gaji bersih</th>
              </tr>
            </thead>
            <tbody>
              {payroll.data.items.map((r) => (
                <tr key={r.penggajian_id}>
                  <td className={tdBase}>
                    <span className="block font-bold">{r.nama}</span>
                    <span className="block text-xs text-text-muted">{r.jabatan}</span>
                  </td>
                  <td className={`${tdBase} tabular text-right`}>{formatRupiah(r.gaji_pokok)}</td>
                  <td className={`${tdBase} tabular text-right`}>{formatRupiah(r.tunjangan)}</td>
                  <td className={`${tdBase} tabular text-right`}>{formatRupiah(r.bruto)}</td>
                  <td className={`${tdBase} tabular text-right`}>{formatRupiah(r.pph21)}</td>
                  <td className={`${tdBase} tabular text-right font-bold`}>{formatRupiah(r.gaji_bersih)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className={`${tfootCell} font-black`}>Total ({payroll.data.ringkasan.jumlah_pegawai} pegawai)</td>
                <td className={tfootCell} />
                <td className={tfootCell} />
                <td className={`${tfootCell} tabular text-right font-black`}>{formatRupiah(payroll.data.ringkasan.total_bruto)}</td>
                <td className={`${tfootCell} tabular text-right font-black`}>{formatRupiah(payroll.data.ringkasan.total_pph21)}</td>
                <td className={`${tfootCell} tabular text-right font-black text-primary-dark`}>{formatRupiah(payroll.data.ringkasan.total_bersih)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {rules.data ? (
        <NoteBox icon="info" className="mt-6">
          <strong>Cara hitung PPh 21.</strong> {rules.data.rumus}. PTKP {rules.data.status_ptkp} ={' '}
          {formatRupiah(rules.data.ptkp_tahunan)} per tahun. Tarif progresif:{' '}
          {rules.data.lapisan
            .map((l) => `${l.batas_atas === null ? 'di atasnya' : `s.d. ${formatRupiah(l.batas_atas)}`} ${Math.round(l.tarif * 100)}%`)
            .join('; ')}
          . Dasar hukum: {rules.data.dasar_hukum.join('; ')}. Batasan: {rules.data.batasan.join(' ')} Gaji yang sudah
          dihitung bersifat tetap (tidak dihitung ulang).
        </NoteBox>
      ) : null}
    </>
  );
}
