import { useState, type FormEvent } from 'react';
import FormField from '../components/FormField';
import { Spinner } from '../components/Icon';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import { DaruratField, InstansiField } from '../components/PengadaanPickers';
import { useToast } from '../context/toastContext';
import { createPackage } from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { fieldA11y } from '../lib/fieldA11y';
import { formatRupiah, minTanggalTransaksiIso, todayIso } from '../lib/format';
import {
  BATAS_PENGADAAN_LANGSUNG,
  jenisLabel,
  kondisiLabel,
  metodeKeterangan,
  metodeLabel,
  salurLabel,
  semuaJenis,
  semuaMetode,
  semuaSaluran,
} from '../lib/pengadaan';
import { navigate } from '../lib/router';
import { buttonPrimary, buttonSecondary, cardBase, inputClass } from '../lib/styles';
import { checkText, required, toNumber, type FormErrors } from '../lib/validation';
import type { JenisPengadaan, Kondisi, Metode, PaketInput, Saluran } from '../types';

/** Saluran yang masuk akal untuk tiap metode (hanya saran awal; pengguna tetap bebas memilih). */
const salurSaran: Record<Metode, Saluran> = {
  E_PURCHASING: 'E_KATALOG',
  PENGADAAN_LANGSUNG: 'TATAP_MUKA',
  PENUNJUKAN_LANGSUNG: 'TATAP_MUKA',
  TENDER: 'SPSE',
};

/** Form Tambah Paket Pengadaan. Dua sumbu terpisah: Kondisi (normal / khusus) dan Metode. */
export default function PaketFormPage() {
  const { show } = useToast();
  const [nama, setNama] = useState('');
  const [instansi, setInstansi] = useState('');
  const [jenis, setJenis] = useState<JenisPengadaan>('BARANG');
  const [kondisi, setKondisi] = useState<Kondisi>('NORMAL');
  const [darurat, setDarurat] = useState('');
  const [metode, setMetode] = useState<Metode>('TENDER');
  const [saluran, setSaluran] = useState<Saluran>('SPSE');
  const [noDokumen, setNoDokumen] = useState('');
  const [hps, setHps] = useState('');
  const [tanggal, setTanggal] = useState(todayIso());
  const [batas, setBatas] = useState('');
  const [catatan, setCatatan] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const minTanggal = minTanggalTransaksiIso();
  const clear = (field: string) =>
    setErrors((c) => {
      if (!(field in c)) return c;
      const n = { ...c };
      delete n[field];
      return n;
    });

  const hpsAngka = toNumber(hps);
  const melebihi = metode !== 'TENDER' && Number.isFinite(hpsAngka) && hpsAngka > BATAS_PENGADAAN_LANGSUNG[jenis];
  const wajibDokumen = kondisi === 'KHUSUS' || metode === 'TENDER';

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    const namaErr = checkText(nama, 'Nama Paket', 200);
    if (namaErr) next.nama_paket = namaErr;
    if (!instansi) next.instansi_id = required('Instansi');
    if (kondisi === 'KHUSUS' && !darurat) next.darurat_id = required('Status darurat');
    if (wajibDokumen && !noDokumen.trim()) next.no_dokumen = required(metode === 'TENDER' ? 'Nomor dokumen tender' : 'Nomor dokumen');
    if (hps.trim()) {
      if (!Number.isFinite(hpsAngka) || hpsAngka <= 0) next.hps = 'HPS harus berupa angka lebih dari 0.';
    }
    if (!tanggal) next.tanggal_paket = required('Tanggal Paket');
    else if (tanggal > todayIso()) next.tanggal_paket = 'Tanggal tidak boleh lebih dari hari ini.';
    else if (tanggal < minTanggal) next.tanggal_paket = 'Tanggal hanya boleh diisi paling lama 14 hari ke belakang.';
    if (batas && batas < tanggal) next.batas_penawaran = 'Batas penawaran tidak boleh sebelum tanggal paket.';
    return next;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      show({ type: 'error', message: 'Periksa kembali isian yang ditandai.' });
      return;
    }
    const input: PaketInput = {
      nama_paket: nama.trim(),
      instansi_id: instansi,
      jenis_pengadaan: jenis,
      kondisi,
      darurat_id: kondisi === 'KHUSUS' ? darurat : null,
      metode,
      saluran,
      no_dokumen: noDokumen.trim() || undefined,
      hps: hps.trim() ? hpsAngka : undefined,
      tanggal_paket: tanggal,
      batas_penawaran: batas || undefined,
      catatan: catatan.trim() || undefined,
    };
    setSaving(true);
    try {
      const res = await createPackage(input);
      show({ type: 'success', message: res.message });
      navigate(`/paket/${res.data.paket_id}`);
    } catch (error) {
      setErrors(getFieldErrors(error));
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Tambah Paket Pengadaan"
        subtitle="Catat paket pekerjaan. Penawaran, hasil, dan kontraknya diisi setelah paket tersimpan."
      />
      <form onSubmit={submit} noValidate className={`${cardBase} px-5 py-6 sm:px-8 sm:py-7`}>
        <div className="grid gap-x-7 gap-y-5 md:grid-cols-2">
          <FormField id="nama_paket" label="Nama paket" error={errors.nama_paket} required className="md:col-span-2">
            <input
              {...fieldA11y('nama_paket', errors.nama_paket)}
              className={inputClass(Boolean(errors.nama_paket))}
              maxLength={200}
              value={nama}
              onChange={(e) => {
                setNama(e.target.value);
                clear('nama_paket');
              }}
            />
          </FormField>
          <InstansiField
            id="instansi_id"
            value={instansi}
            error={errors.instansi_id}
            onChange={(v) => {
              setInstansi(v);
              clear('instansi_id');
            }}
          />
          <FormField id="jenis_pengadaan" label="Jenis pengadaan" required>
            <select id="jenis_pengadaan" className={inputClass(false)} value={jenis} onChange={(e) => setJenis(e.target.value as JenisPengadaan)}>
              {semuaJenis.map((j) => (
                <option key={j} value={j}>
                  {jenisLabel[j]}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <fieldset className="mt-6 rounded-xl border border-border px-4 pt-2 pb-4">
          <legend className="px-1 text-sm font-bold text-text">Kondisi dan metode</legend>
          <div className="grid gap-x-7 gap-y-5 md:grid-cols-3">
            <FormField id="kondisi" label="Kondisi" required hint="Khusus = keadaan darurat yang ada SK-nya.">
              <select
                id="kondisi"
                className={inputClass(false)}
                value={kondisi}
                onChange={(e) => {
                  setKondisi(e.target.value as Kondisi);
                  clear('darurat_id');
                }}
              >
                <option value="NORMAL">{kondisiLabel.NORMAL}</option>
                <option value="KHUSUS">{kondisiLabel.KHUSUS}</option>
              </select>
            </FormField>
            <FormField id="metode" label="Metode" required hint={metodeKeterangan[metode]}>
              <select
                id="metode"
                className={inputClass(false)}
                value={metode}
                onChange={(e) => {
                  const m = e.target.value as Metode;
                  setMetode(m);
                  setSaluran(salurSaran[m]);
                  clear('no_dokumen');
                }}
              >
                {semuaMetode.map((m) => (
                  <option key={m} value={m}>
                    {metodeLabel[m]}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField id="saluran" label="Saluran" required>
              <select id="saluran" className={inputClass(false)} value={saluran} onChange={(e) => setSaluran(e.target.value as Saluran)}>
                {semuaSaluran.map((s) => (
                  <option key={s} value={s}>
                    {salurLabel[s]}
                  </option>
                ))}
              </select>
            </FormField>
            {kondisi === 'KHUSUS' ? (
              <div className="md:col-span-3">
                <DaruratField
                  id="darurat_id"
                  value={darurat}
                  error={errors.darurat_id}
                  onChange={(v) => {
                    setDarurat(v);
                    clear('darurat_id');
                  }}
                />
              </div>
            ) : null}
          </div>
        </fieldset>

        <div className="mt-6 grid gap-x-7 gap-y-5 md:grid-cols-3">
          <FormField
            id="no_dokumen"
            label={metode === 'TENDER' ? 'Nomor dokumen tender' : 'Nomor dokumen pengadaan'}
            error={errors.no_dokumen}
            required={wajibDokumen}
            hint={wajibDokumen ? undefined : 'Opsional untuk kondisi normal.'}
          >
            <input
              {...fieldA11y('no_dokumen', errors.no_dokumen)}
              className={inputClass(Boolean(errors.no_dokumen))}
              maxLength={100}
              value={noDokumen}
              onChange={(e) => {
                setNoDokumen(e.target.value);
                clear('no_dokumen');
              }}
            />
          </FormField>
          <FormField id="hps" label="HPS (Rp)" error={errors.hps} hint="Harga perkiraan sendiri dari pembeli. Opsional.">
            <input
              {...fieldA11y('hps', errors.hps)}
              inputMode="decimal"
              className={inputClass(Boolean(errors.hps))}
              value={hps}
              onChange={(e) => {
                setHps(e.target.value);
                clear('hps');
              }}
            />
          </FormField>
          <FormField id="tanggal_paket" label="Tanggal paket" error={errors.tanggal_paket} required>
            <input
              {...fieldA11y('tanggal_paket', errors.tanggal_paket)}
              type="date"
              min={minTanggal}
              max={todayIso()}
              className={inputClass(Boolean(errors.tanggal_paket))}
              value={tanggal}
              onChange={(e) => {
                setTanggal(e.target.value);
                clear('tanggal_paket');
              }}
            />
          </FormField>
          <FormField id="batas_penawaran" label="Batas penawaran" error={errors.batas_penawaran} hint="Opsional.">
            <input
              {...fieldA11y('batas_penawaran', errors.batas_penawaran)}
              type="date"
              className={inputClass(Boolean(errors.batas_penawaran))}
              value={batas}
              onChange={(e) => {
                setBatas(e.target.value);
                clear('batas_penawaran');
              }}
            />
          </FormField>
          <FormField id="catatan" label="Catatan" error={errors.catatan} className="md:col-span-2">
            <input
              {...fieldA11y('catatan', errors.catatan)}
              className={inputClass(Boolean(errors.catatan))}
              maxLength={300}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
            />
          </FormField>
        </div>

        {melebihi ? (
          <NoteBox className="mt-5">
            HPS {formatRupiah(hpsAngka)} melebihi batas {metodeLabel[metode]} untuk {jenisLabel[jenis].toLowerCase()} (
            {formatRupiah(BATAS_PENGADAAN_LANGSUNG[jenis])}, Perpres 46/2025). Periksa apakah seharusnya tender. Data tetap
            bisa disimpan.
          </NoteBox>
        ) : null}
        {metode === 'TENDER' && saluran !== 'SPSE' ? (
          <NoteBox className="mt-5">Tender biasanya lewat SPSE. Pastikan saluran yang dipilih sudah benar.</NoteBox>
        ) : null}
        {kondisi === 'KHUSUS' && metode === 'TENDER' ? (
          <NoteBox className="mt-5">Keadaan darurat umumnya memakai penunjukan langsung, bukan tender. Data tetap bisa disimpan.</NoteBox>
        ) : null}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button type="submit" className={`${buttonPrimary} sm:min-w-60`} disabled={saving}>
            {saving ? <Spinner size={16} /> : null}
            Simpan paket
          </button>
          <button type="button" className={`${buttonSecondary} sm:min-w-48`} onClick={() => navigate('/paket')} disabled={saving}>
            Batal
          </button>
        </div>
      </form>
    </>
  );
}
