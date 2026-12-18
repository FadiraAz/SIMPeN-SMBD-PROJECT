import { useState, type FormEvent } from 'react';
import { useToast } from '../context/toastContext';
import { useApiQuery } from '../hooks/useApiQuery';
import { createBuyer, createEmergency, listBuyers, listEmergencies } from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { fieldA11y } from '../lib/fieldA11y';
import { todayIso } from '../lib/format';
import { bencanaLabel, instansiLabel, semuaBencana, semuaInstansi } from '../lib/pengadaan';
import { buttonGhost, buttonPrimary, buttonSecondary, inputClass } from '../lib/styles';
import { checkText, required, type FormErrors } from '../lib/validation';
import type { Buyer, Emergency, JenisBencana, JenisInstansi } from '../types';
import FormField from './FormField';
import Icon, { Spinner } from './Icon';
import Modal from './Modal';

/*
 * Pilihan Instansi pembeli dan Status darurat. Keduanya dipakai di form Paket
 * dan form Penjualan (paket otomatis). Data baru bisa ditambahkan dari modal tanpa
 * meninggalkan form.
 */

const fetchBuyers = () => listBuyers();
const fetchEmergencies = () => listEmergencies();

interface PickerProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
}

export function InstansiField({ id, value, onChange, error, disabled }: PickerProps) {
  const buyers = useApiQuery(fetchBuyers, null);
  const [open, setOpen] = useState(false);
  const list = buyers.data ?? [];

  return (
    <FormField id={id} label="Instansi pembeli" error={error} required>
      <div className="flex gap-2">
        <select
          {...fieldA11y(id, error)}
          className={inputClass(Boolean(error))}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{buyers.isLoading && !buyers.data ? 'Memuat…' : 'Pilih instansi'}</option>
          {list.map((b) => (
            <option key={b.instansi_id} value={b.instansi_id}>
              {b.nama} ({instansiLabel[b.jenis]})
            </option>
          ))}
        </select>
        <button type="button" className={`${buttonGhost} h-11 shrink-0`} onClick={() => setOpen(true)} disabled={disabled}>
          <Icon name="plus" size={14} />
          Baru
        </button>
      </div>
      {open ? (
        <InstansiModal
          onClose={() => setOpen(false)}
          onSaved={(b) => {
            buyers.reload();
            onChange(b.instansi_id);
            setOpen(false);
          }}
        />
      ) : null}
    </FormField>
  );
}

export function DaruratField({ id, value, onChange, error, disabled }: PickerProps) {
  const list = useApiQuery(fetchEmergencies, null);
  const [open, setOpen] = useState(false);
  const data = list.data ?? [];

  return (
    <FormField id={id} label="Status darurat" error={error} required hint="Dasar kondisi khusus: SK penetapan dari pemerintah.">
      <div className="flex gap-2">
        <select
          {...fieldA11y(id, error)}
          className={inputClass(Boolean(error))}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{list.isLoading && !list.data ? 'Memuat…' : 'Pilih status darurat'}</option>
          {data.map((d) => (
            <option key={d.darurat_id} value={d.darurat_id}>
              {d.nama_kejadian} · {d.no_sk}
            </option>
          ))}
        </select>
        <button type="button" className={`${buttonGhost} h-11 shrink-0`} onClick={() => setOpen(true)} disabled={disabled}>
          <Icon name="plus" size={14} />
          Baru
        </button>
      </div>
      {open ? (
        <DaruratModal
          onClose={() => setOpen(false)}
          onSaved={(d) => {
            list.reload();
            onChange(d.darurat_id);
            setOpen(false);
          }}
        />
      ) : null}
    </FormField>
  );
}

function InstansiModal({ onClose, onSaved }: { onClose: () => void; onSaved: (buyer: Buyer) => void }) {
  const { show } = useToast();
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState<JenisInstansi>('SEKOLAH');
  const [alamat, setAlamat] = useState('');
  const [kontak, setKontak] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const next: FormErrors = {};
    const namaErr = checkText(nama, 'Nama Instansi', 150);
    if (namaErr) next.nama = namaErr;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      const res = await createBuyer({
        nama: nama.trim(),
        jenis,
        alamat: alamat.trim() || undefined,
        kontak: kontak.trim() || undefined,
      });
      show({ type: 'success', message: res.message });
      onSaved(res.data);
    } catch (error) {
      setErrors(getFieldErrors(error));
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Tambah instansi pembeli" description="Sekolah, dinas, atau pihak lain yang membeli." onClose={onClose} busy={saving}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <FormField id="buyer_nama" label="Nama instansi" error={errors.nama} required>
          <input
            {...fieldA11y('buyer_nama', errors.nama)}
            className={inputClass(Boolean(errors.nama))}
            maxLength={150}
            value={nama}
            onChange={(e) => setNama(e.target.value)}
          />
        </FormField>
        <FormField id="buyer_jenis" label="Jenis" error={errors.jenis} required>
          <select id="buyer_jenis" className={inputClass(false)} value={jenis} onChange={(e) => setJenis(e.target.value as JenisInstansi)}>
            {semuaInstansi.map((j) => (
              <option key={j} value={j}>
                {instansiLabel[j]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="buyer_alamat" label="Alamat" error={errors.alamat}>
          <input id="buyer_alamat" className={inputClass(Boolean(errors.alamat))} maxLength={300} value={alamat} onChange={(e) => setAlamat(e.target.value)} />
        </FormField>
        <FormField id="buyer_kontak" label="Kontak" error={errors.kontak}>
          <input id="buyer_kontak" className={inputClass(Boolean(errors.kontak))} maxLength={100} value={kontak} onChange={(e) => setKontak(e.target.value)} />
        </FormField>
        <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button type="button" className={buttonSecondary} onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button type="submit" className={buttonPrimary} disabled={saving}>
            {saving ? <Spinner size={16} /> : null}
            Simpan instansi
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DaruratModal({ onClose, onSaved }: { onClose: () => void; onSaved: (e: Emergency) => void }) {
  const { show } = useToast();
  const [jenis, setJenis] = useState<JenisBencana>('BENCANA_ALAM');
  const [nama, setNama] = useState('');
  const [noSk, setNoSk] = useState('');
  const [tanggalSk, setTanggalSk] = useState('');
  const [penetap, setPenetap] = useState<'PUSAT' | 'DAERAH'>('DAERAH');
  const [wilayah, setWilayah] = useState('');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const next: FormErrors = {};
    const namaErr = checkText(nama, 'Nama Kejadian', 150);
    if (namaErr) next.nama_kejadian = namaErr;
    const skErr = checkText(noSk, 'Nomor SK', 100);
    if (skErr) next.no_sk = skErr;
    if (!tanggalSk) next.tanggal_sk = required('Tanggal SK');
    const wilErr = checkText(wilayah, 'Wilayah', 150);
    if (wilErr) next.wilayah = wilErr;
    if (!dari) next.berlaku_dari = required('Berlaku Dari');
    if (dari && sampai && sampai < dari) next.berlaku_sampai = 'Tanggal berlaku sampai tidak boleh sebelum tanggal berlaku dari.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      const res = await createEmergency({
        jenis_bencana: jenis,
        nama_kejadian: nama.trim(),
        no_sk: noSk.trim(),
        tanggal_sk: tanggalSk,
        penetap,
        wilayah: wilayah.trim(),
        berlaku_dari: dari,
        berlaku_sampai: sampai || undefined,
      });
      show({ type: 'success', message: res.message });
      onSaved(res.data);
    } catch (error) {
      setErrors(getFieldErrors(error));
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const hariIni = todayIso();

  return (
    <Modal
      title="Catat status darurat"
      description="Isi sesuai SK penetapan keadaan darurat. Satu SK cukup dicatat sekali."
      onClose={onClose}
      busy={saving}
      size="lg"
    >
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <FormField id="dr_jenis" label="Jenis bencana" required>
          <select id="dr_jenis" className={inputClass(false)} value={jenis} onChange={(e) => setJenis(e.target.value as JenisBencana)}>
            {semuaBencana.map((j) => (
              <option key={j} value={j}>
                {bencanaLabel[j]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="dr_nama" label="Nama kejadian" error={errors.nama_kejadian} required>
          <input
            {...fieldA11y('dr_nama', errors.nama_kejadian)}
            className={inputClass(Boolean(errors.nama_kejadian))}
            maxLength={150}
            value={nama}
            onChange={(e) => setNama(e.target.value)}
          />
        </FormField>
        <FormField id="dr_sk" label="Nomor SK" error={errors.no_sk} required>
          <input
            {...fieldA11y('dr_sk', errors.no_sk)}
            className={inputClass(Boolean(errors.no_sk))}
            maxLength={100}
            value={noSk}
            onChange={(e) => setNoSk(e.target.value)}
          />
        </FormField>
        <FormField id="dr_tgl_sk" label="Tanggal SK" error={errors.tanggal_sk} required>
          <input
            {...fieldA11y('dr_tgl_sk', errors.tanggal_sk)}
            type="date"
            max={hariIni}
            className={inputClass(Boolean(errors.tanggal_sk))}
            value={tanggalSk}
            onChange={(e) => setTanggalSk(e.target.value)}
          />
        </FormField>
        <FormField id="dr_penetap" label="Ditetapkan oleh" required>
          <select id="dr_penetap" className={inputClass(false)} value={penetap} onChange={(e) => setPenetap(e.target.value as 'PUSAT' | 'DAERAH')}>
            <option value="PUSAT">Pemerintah pusat</option>
            <option value="DAERAH">Pemerintah daerah</option>
          </select>
        </FormField>
        <FormField id="dr_wilayah" label="Wilayah" error={errors.wilayah} required>
          <input
            {...fieldA11y('dr_wilayah', errors.wilayah)}
            className={inputClass(Boolean(errors.wilayah))}
            maxLength={150}
            value={wilayah}
            onChange={(e) => setWilayah(e.target.value)}
          />
        </FormField>
        <FormField id="dr_dari" label="Berlaku dari" error={errors.berlaku_dari} required>
          <input
            {...fieldA11y('dr_dari', errors.berlaku_dari)}
            type="date"
            className={inputClass(Boolean(errors.berlaku_dari))}
            value={dari}
            onChange={(e) => setDari(e.target.value)}
          />
        </FormField>
        <FormField id="dr_sampai" label="Berlaku sampai" error={errors.berlaku_sampai} hint="Kosongkan bila belum ada batas.">
          <input
            {...fieldA11y('dr_sampai', errors.berlaku_sampai, 'Kosongkan bila belum ada batas.')}
            type="date"
            className={inputClass(Boolean(errors.berlaku_sampai))}
            value={sampai}
            onChange={(e) => setSampai(e.target.value)}
          />
        </FormField>
        <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:col-span-2 sm:flex-row sm:justify-end">
          <button type="button" className={buttonSecondary} onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button type="submit" className={buttonPrimary} disabled={saving}>
            {saving ? <Spinner size={16} /> : null}
            Simpan status darurat
          </button>
        </div>
      </form>
    </Modal>
  );
}
