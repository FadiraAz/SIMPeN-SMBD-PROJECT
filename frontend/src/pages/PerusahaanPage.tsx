import { useState, type FormEvent } from 'react';
import FormField from '../components/FormField';
import { Spinner } from '../components/Icon';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/StatePanel';
import { useToast } from '../context/toastContext';
import { useApiQuery } from '../hooks/useApiQuery';
import { getCompany, updateCompany } from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { fieldA11y } from '../lib/fieldA11y';
import { formatWaktu } from '../lib/format';
import { buttonPrimary, cardBase, inputClass } from '../lib/styles';
import { checkText, type FormErrors } from '../lib/validation';
import type { BentukUsaha, Company } from '../types';

const bentukLabel: Record<BentukUsaha, string> = {
  CV: 'CV (Commanditaire Vennootschap)',
  PT: 'PT (Perseroan Terbatas)',
  FIRMA: 'Firma',
  UD: 'UD (Usaha Dagang)',
  LAINNYA: 'Lainnya',
};

/** Data Perusahaan mitra (hanya Superadmin): identitas dan bidang usaha (KBLI). */
export default function PerusahaanPage() {
  const company = useApiQuery(getCompany, null);
  if (company.error) {
    return (
      <>
        <PageHeader title="Data Perusahaan" />
        <ErrorState error={company.error} onRetry={company.reload} />
      </>
    );
  }
  if (!company.data) {
    return (
      <>
        <PageHeader title="Data Perusahaan" />
        <LoadingState />
      </>
    );
  }
  return <PerusahaanForm data={company.data} onSaved={company.reload} />;
}

function PerusahaanForm({ data, onSaved }: { data: Company; onSaved: () => void }) {
  const { show } = useToast();
  const [nama, setNama] = useState(data.nama);
  const [bentuk, setBentuk] = useState<BentukUsaha>(data.bentuk_usaha);
  const [nib, setNib] = useState(data.nib ?? '');
  const [npwp, setNpwp] = useState(data.npwp ?? '');
  const [alamat, setAlamat] = useState(data.alamat ?? '');
  const [telepon, setTelepon] = useState(data.telepon ?? '');
  const [email, setEmail] = useState(data.email ?? '');
  const [direktur, setDirektur] = useState(data.nama_direktur ?? '');
  const [kbli, setKbli] = useState<string[]>(data.kbli);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const toggle = (kode: string) => setKbli((c) => (c.includes(kode) ? c.filter((k) => k !== kode) : [...c, kode]));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next: FormErrors = {};
    const namaErr = checkText(nama, 'Nama Perusahaan', 150);
    if (namaErr) next.nama = namaErr;
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) next.email = 'Format email tidak valid. Contoh: nama@perusahaan.com';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      const res = await updateCompany({
        nama: nama.trim(),
        bentuk_usaha: bentuk,
        nib: nib.trim() || undefined,
        npwp: npwp.trim() || undefined,
        alamat: alamat.trim() || undefined,
        telepon: telepon.trim() || undefined,
        email: email.trim() || undefined,
        nama_direktur: direktur.trim() || undefined,
        kbli,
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

  const field = (id: string, label: string, value: string, set: (v: string) => void, max: number, required = false, hint?: string) => (
    <FormField id={id} label={label} error={errors[id]} required={required} hint={hint}>
      <input {...fieldA11y(id, errors[id], hint)} className={inputClass(Boolean(errors[id]))} maxLength={max} value={value} onChange={(e) => set(e.target.value)} />
    </FormField>
  );

  return (
    <>
      <PageHeader
        title="Data Perusahaan"
        subtitle={data.diubah_pada ? `Terakhir diubah ${formatWaktu(data.diubah_pada)}` : 'Identitas perusahaan mitra dan bidang usaha (KBLI).'}
      />
      <form onSubmit={submit} noValidate className={`${cardBase} px-5 py-6 sm:px-8 sm:py-7`}>
        <div className="grid gap-x-7 gap-y-5 md:grid-cols-2">
          {field('nama', 'Nama perusahaan', nama, setNama, 150, true)}
          <FormField id="bentuk_usaha" label="Bentuk usaha" required>
            <select id="bentuk_usaha" className={inputClass(false)} value={bentuk} onChange={(e) => setBentuk(e.target.value as BentukUsaha)}>
              {(Object.keys(bentukLabel) as BentukUsaha[]).map((b) => (
                <option key={b} value={b}>
                  {bentukLabel[b]}
                </option>
              ))}
            </select>
          </FormField>
          {field('nib', 'NIB', nib, setNib, 20, false, 'Nomor Induk Berusaha dari OSS.')}
          {field('npwp', 'NPWP perusahaan', npwp, setNpwp, 25)}
          {field('alamat', 'Alamat', alamat, setAlamat, 300)}
          {field('nama_direktur', 'Nama direktur', direktur, setDirektur, 100)}
          {field('telepon', 'Telepon', telepon, setTelepon, 30)}
          {field('email', 'Email', email, setEmail, 100)}
        </div>

        <fieldset className="mt-6 rounded-xl border border-border px-4 pt-2 pb-4">
          <legend className="px-1 text-sm font-bold text-text">Bidang usaha (KBLI 2 digit)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.opsi_kbli.map((o) => {
              const aktif = kbli.includes(o.kode);
              return (
                <label
                  key={o.kode}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                    aktif ? 'border-primary bg-primary-soft text-primary-dark' : 'border-border text-text'
                  }`}
                >
                  <input type="checkbox" className="mt-0.5 accent-primary" checked={aktif} onChange={() => toggle(o.kode)} />
                  <span>
                    <span className="font-black">{o.kode}</span> · {o.nama}
                  </span>
                </label>
              );
            })}
          </div>
          {errors.kbli ? <p className="mt-2 text-xs font-bold text-danger">{errors.kbli}</p> : null}
        </fieldset>

        <NoteBox className="mt-6">
          KBLI dipakai untuk mencocokkan bidang usaha perusahaan dengan jenis pengadaan. Daftar pilihan bisa ditambah di
          tabel kbli.
        </NoteBox>

        <div className="mt-6">
          <button type="submit" className={`${buttonPrimary} sm:min-w-60`} disabled={saving}>
            {saving ? <Spinner size={16} /> : null}
            Simpan data perusahaan
          </button>
        </div>
      </form>
    </>
  );
}
