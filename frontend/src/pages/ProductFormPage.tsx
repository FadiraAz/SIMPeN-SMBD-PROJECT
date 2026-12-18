import { useMemo, useState, type FormEvent } from 'react';
import { StatusBadge } from '../components/Badge';
import ConfirmDialog from '../components/ConfirmDialog';
import FormField from '../components/FormField';
import { fieldA11y } from '../lib/fieldA11y';
import { Spinner } from '../components/Icon';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/StatePanel';
import { useToast } from '../context/toastContext';
import { useApiQuery } from '../hooks/useApiQuery';
import { createProduct, getPricingRules, listAllProducts, listCategories, setProductStatus, updateProduct } from '../lib/api';
import { ATURAN_DEFAULT, hitungHarga } from '../lib/harga';
import RincianHargaBox from '../components/RincianHargaBox';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { formatRupiah } from '../lib/format';
import { navigate } from '../lib/router';
import { jenisLabel, semuaJenis } from '../lib/pengadaan';
import { buttonPrimary, buttonSecondary, cardBase, inputClass } from '../lib/styles';
import { checkPositive, checkText, compact, toNumber, type FormErrors } from '../lib/validation';
import type { JenisPengadaan, Product, ProductInput, StatusAktif } from '../types';

type Aksi = 'tambah' | 'ubah' | 'status';
type Field = 'nama_produk' | 'kategori' | 'satuan' | 'harga_modal' | 'status';

interface FormState {
  nama_produk: string;
  kategori: string;
  satuan: string;
  jenis_pengadaan: JenisPengadaan;
  harga_modal: string;
  status: StatusAktif;
}

const emptyForm: FormState = { nama_produk: '', kategori: '', satuan: '', jenis_pengadaan: 'BARANG', harga_modal: '', status: 'AKTIF' };

const fromProduct = (p: Product): FormState => ({
  nama_produk: p.nama_produk,
  kategori: p.kategori,
  satuan: p.satuan,
  jenis_pengadaan: p.jenis_pengadaan,
  harga_modal: p.harga_modal === null ? '' : String(p.harga_modal),
  status: p.status,
});

const fetchAllProducts = () => listAllProducts().then((data) => ({ data, meta: null, message: 'OK' }));

const aksiOptions: { value: Aksi; label: string }[] = [
  { value: 'tambah', label: 'Tambah' },
  { value: 'ubah', label: 'Ubah' },
  { value: 'status', label: 'Nonaktifkan' },
];

/** SCR-04 Kelola Data Produk: tambah, ubah, nonaktifkan / aktifkan kembali (FSD-2.4, 2.18). */
export default function ProductFormPage({ productId }: { productId?: string }) {
  const [aksi, setAksi] = useState<Aksi>(productId ? 'ubah' : 'tambah');
  const [selectedId, setSelectedId] = useState(productId ?? '');

  const categories = useApiQuery(listCategories, null);
  const products = useApiQuery(fetchAllProducts, null, aksi !== 'tambah');
  const selected = useMemo(
    () => products.data?.find((p) => p.produk_id.toLowerCase() === selectedId.toLowerCase()) ?? null,
    [products.data, selectedId],
  );
  const needsProduct = aksi !== 'tambah';

  const changeAksi = (next: Aksi) => {
    setAksi(next);
    if (next === 'tambah') {
      setSelectedId('');
      navigate('/produk/tambah', { replace: true, keepScroll: true, silent: true });
    }
  };

  const pickProduct = (id: string) => {
    setSelectedId(id);
    navigate(id ? `/produk/${id}/ubah` : '/produk/tambah', { replace: true, keepScroll: true, silent: true });
  };

  return (
    <>
      <PageHeader title="Kelola Data Produk" subtitle="Isi harga masuk; harga jual dihitung otomatis (operasional, untung, dan PPN)" />

      <div className={`${cardBase} px-6 py-7 sm:px-8`}>
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-text">Aksi</legend>
          <div
            className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-primary-soft/70 p-1.5"
            role="radiogroup"
            aria-label="Aksi"
          >
            {aksiOptions.map((option) => {
              const active = aksi === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => changeAksi(option.value)}
                  className={`h-10 min-w-28 rounded-lg px-6 text-sm font-bold transition sm:min-w-36 ${
                    active
                      ? 'bg-primary bg-button-gradient text-white shadow-button'
                      : 'text-text-muted hover:bg-white/80 hover:text-text'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        {needsProduct ? (
          <div className="mt-6 max-w-xl">
            {products.error ? (
              <ErrorState error={products.error} onRetry={products.reload} />
            ) : products.isLoading ? (
              <LoadingState label="Memuat daftar produk…" />
            ) : (
              <FormField id="produk" label="Pilih produk" required>
                <select
                  id="produk"
                  className={`${inputClass(false)} font-bold ${selected ? 'border-primary/60' : ''}`}
                  value={selected?.produk_id ?? ''}
                  onChange={(e) => pickProduct(e.target.value)}
                >
                  <option value="">Pilih produk</option>
                  {(products.data ?? []).map((p) => (
                    <option key={p.produk_id} value={p.produk_id}>
                      {p.nama_produk}
                      {p.status === 'NONAKTIF' ? ' (nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            {productId && products.data && !selected ? (
              <p className="mt-2 text-sm font-bold text-danger">Produk tidak ditemukan.</p>
            ) : null}
          </div>
        ) : null}
        {needsProduct ? <hr className="mt-6 border-border" /> : null}

        <ProductEditor
          key={`${aksi}:${selected?.produk_id ?? ''}`}
          aksi={aksi}
          selected={selected}
          categories={categories.data ?? []}
        />
      </div>
    </>
  );
}

interface EditorProps {
  aksi: Aksi;
  selected: Product | null;
  categories: string[];
}

/** Isian form. Diberi `key` per aksi + produk, sehingga terisi ulang saat pilihan berubah. */
function ProductEditor({ aksi, selected, categories }: EditorProps) {
  const { show } = useToast();
  const pricing = useApiQuery(getPricingRules, null);
  const [form, setForm] = useState<FormState>(() => (aksi !== 'tambah' && selected ? fromProduct(selected) : emptyForm));
  const [errors, setErrors] = useState<FormErrors<Field>>({});
  const [saving, setSaving] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(false);
  /** Payload yang menunggu konfirmasi perubahan harga (harga baru baru disimpan setelah "Ya, ganti harga"). */
  const [pendingHarga, setPendingHarga] = useState<ProductInput | null>(null);
  const needsProduct = aksi !== 'tambah';
  const aturan = pricing.data ?? ATURAN_DEFAULT;
  const rincian = hitungHarga(toNumber(form.harga_modal), aturan);

  const set = (key: keyof FormState) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const validate = (): FormErrors<Field> =>
    compact({
      nama_produk: checkText(form.nama_produk, 'Nama Produk', 150),
      kategori: checkText(form.kategori, 'Kategori', 50),
      satuan: checkText(form.satuan, 'Satuan', 30),
      harga_modal: checkPositive(form.harga_modal, 'Harga Masuk'),
    });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (aksi === 'status') {
      if (selected) setConfirmStatus(true);
      return;
    }

    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const payload: ProductInput = {
      nama_produk: form.nama_produk.trim(),
      kategori: form.kategori.trim(),
      satuan: form.satuan.trim(),
      jenis_pengadaan: form.jenis_pengadaan,
      harga_modal: toNumber(form.harga_modal),
      status: form.status,
    };

    // Ganti harga wajib dikonfirmasi dulu; harga belum berubah sebelum pengguna menekan "Ya, ganti harga".
    if (aksi !== 'tambah' && selected && payload.harga_modal !== selected.harga_modal) {
      setPendingHarga(payload);
      return;
    }
    await simpan(payload);
  };

  const simpan = async (payload: ProductInput) => {
    setSaving(true);
    try {
      if (aksi === 'tambah') {
        const res = await createProduct(payload);
        show({ type: 'success', message: res.message || 'Produk berhasil ditambahkan.' });
      } else if (selected) {
        const changes: Partial<Omit<ProductInput, 'status'>> = {};
        if (payload.nama_produk !== selected.nama_produk) changes.nama_produk = payload.nama_produk;
        if (payload.kategori !== selected.kategori) changes.kategori = payload.kategori;
        if (payload.satuan !== selected.satuan) changes.satuan = payload.satuan;
        if (payload.jenis_pengadaan !== selected.jenis_pengadaan) changes.jenis_pengadaan = payload.jenis_pengadaan;
        if (payload.harga_modal !== selected.harga_modal) changes.harga_modal = payload.harga_modal;
        const statusChanged = payload.status !== selected.status;

        if (Object.keys(changes).length === 0 && !statusChanged) {
          show({ type: 'error', message: 'Tidak ada data yang diubah.' });
          return;
        }
        if (Object.keys(changes).length > 0) await updateProduct(selected.produk_id, changes);
        if (statusChanged) await setProductStatus(selected.produk_id, payload.status);
        show({
          type: 'success',
          message:
            changes.harga_modal !== undefined
              ? 'Harga masuk disimpan. Harga jual, harga di form penjualan, dan harga beli di form supply sudah diperbarui otomatis.'
              : 'Perubahan produk berhasil disimpan.',
        });
      }
      setPendingHarga(null);
      navigate('/produk');
    } catch (error) {
      setPendingHarga(null);
      setErrors(getFieldErrors(error));
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const hargaJualBaru = pendingHarga ? hitungHarga(pendingHarga.harga_modal, aturan)?.harga_jual : undefined;

  const toggleStatus = async () => {
    if (!selected) return;
    const target: StatusAktif = selected.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF';
    setSaving(true);
    try {
      await setProductStatus(selected.produk_id, target);
      show({
        type: 'success',
        message: target === 'NONAKTIF' ? 'Produk dinonaktifkan.' : 'Produk diaktifkan kembali.',
      });
      setConfirmStatus(false);
      navigate('/produk');
    } catch (error) {
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const readOnly = aksi === 'status';

  return (
    <>
      <form onSubmit={handleSubmit} noValidate>
        <div className="mt-7 grid gap-x-8 gap-y-6 md:grid-cols-2">
          <FormField id="nama_produk" label="Nama produk" error={errors.nama_produk} required={!readOnly}>
            <input
              {...fieldA11y('nama_produk', errors.nama_produk)}
              className={inputClass(Boolean(errors.nama_produk))}
              maxLength={150}
              value={form.nama_produk}
              onChange={(e) => set('nama_produk')(e.target.value)}
              disabled={readOnly || (needsProduct && !selected)}
            />
          </FormField>
          <FormField id="jenis_pengadaan" label="Jenis pengadaan" required={!readOnly}>
            <select
              id="jenis_pengadaan"
              className={inputClass(false)}
              value={form.jenis_pengadaan}
              onChange={(e) => set('jenis_pengadaan')(e.target.value)}
              disabled={readOnly || (needsProduct && !selected)}
            >
              {semuaJenis.map((j) => (
                <option key={j} value={j}>
                  {jenisLabel[j]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="kategori" label="Kategori" error={errors.kategori} required={!readOnly}>
            <input
              {...fieldA11y('kategori', errors.kategori)}
              className={inputClass(Boolean(errors.kategori))}
              list="daftar-kategori"
              placeholder="Pilih atau ketik kategori"
              maxLength={50}
              value={form.kategori}
              onChange={(e) => set('kategori')(e.target.value)}
              disabled={readOnly || (needsProduct && !selected)}
            />
            <datalist id="daftar-kategori">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </FormField>
          <FormField id="satuan" label="Satuan" error={errors.satuan} required={!readOnly}>
            <input
              {...fieldA11y('satuan', errors.satuan)}
              className={inputClass(Boolean(errors.satuan))}
              placeholder="Contoh: pcs, box"
              maxLength={30}
              value={form.satuan}
              onChange={(e) => set('satuan')(e.target.value)}
              disabled={readOnly || (needsProduct && !selected)}
            />
          </FormField>
          <FormField
            id="harga_modal"
            label="Harga masuk"
            error={errors.harga_modal}
            required={!readOnly}
            hint="Harga beli dari supplier per satuan, belum termasuk PPN"
          >
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-bold text-text-muted">Rp</span>
              <input
                {...fieldA11y('harga_modal', errors.harga_modal, 'Harga beli dari supplier per satuan, belum termasuk PPN')}
                className={`${inputClass(Boolean(errors.harga_modal))} pl-10 font-bold tabular`}
                inputMode="decimal"
                value={form.harga_modal}
                onChange={(e) => set('harga_modal')(e.target.value)}
                disabled={readOnly || (needsProduct && !selected)}
              />
            </div>
          </FormField>
          <RincianHargaBox rincian={rincian} aturan={aturan} className="md:row-span-2" />
          <FormField id="status" label="Status" error={errors.status}>
            {readOnly ? (
              <div className="flex h-11 items-center">{selected ? <StatusBadge status={selected.status} /> : '-'}</div>
            ) : (
              <select
                {...fieldA11y('status', errors.status)}
                className={inputClass(Boolean(errors.status))}
                value={form.status}
                onChange={(e) => set('status')(e.target.value)}
                disabled={needsProduct && !selected}
              >
                <option value="AKTIF">Aktif</option>
                <option value="NONAKTIF">Nonaktif</option>
              </select>
            )}
          </FormField>
          <NoteBox className="self-end">
            Harga jual dihitung otomatis dari harga masuk. Perubahan harga langsung dipakai di Catat Transaksi
            Penjualan (harga jual) dan Catat Data Supply (harga beli). Setiap perubahan harga dapat dilihat di
            menu Histori Harga. Produk yang dinonaktifkan tetap tersimpan, tetapi tidak dapat dipilih saat mencatat penjualan atau supply.
          </NoteBox>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button type="submit" className={`${buttonPrimary} sm:min-w-48`} disabled={saving || (needsProduct && !selected)}>
            {saving ? <Spinner size={16} /> : null}
            {aksi === 'status'
              ? selected?.status === 'NONAKTIF'
                ? 'Aktifkan kembali'
                : 'Nonaktifkan'
              : 'Simpan'}
          </button>
          <button type="button" className={`${buttonSecondary} sm:min-w-36`} onClick={() => navigate('/produk')} disabled={saving}>
            Batal
          </button>
        </div>
      </form>

      {pendingHarga && selected ? (
        <ConfirmDialog
          title="Ganti harga produk?"
          message={`Harga masuk "${selected.nama_produk}" akan diubah dari ${formatRupiah(selected.harga_modal)} menjadi ${formatRupiah(pendingHarga.harga_modal)}. Harga jual berubah dari ${formatRupiah(selected.harga_jual)} menjadi ${hargaJualBaru !== undefined ? formatRupiah(hargaJualBaru) : '-'} (termasuk PPN). Harga baru langsung dipakai pada transaksi dan supply berikutnya; transaksi lama tidak berubah. Perubahan dicatat di Histori Harga.`}
          confirmLabel="Ya, ganti harga"
          busy={saving}
          onConfirm={() => simpan(pendingHarga)}
          onCancel={() => setPendingHarga(null)}
        />
      ) : null}

      {confirmStatus && selected ? (
        <ConfirmDialog
          title={selected.status === 'AKTIF' ? 'Nonaktifkan produk?' : 'Aktifkan kembali produk?'}
          message={
            selected.status === 'AKTIF'
              ? `"${selected.nama_produk}" (${formatRupiah(selected.harga_jual)}) tidak dapat dipilih lagi saat mencatat penjualan atau supply, tetapi tetap muncul di riwayat. Data produk tidak dihapus.`
              : `"${selected.nama_produk}" dapat dipilih kembali saat mencatat penjualan atau supply.`
          }
          confirmLabel={selected.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan kembali'}
          tone={selected.status === 'AKTIF' ? 'danger' : 'primary'}
          busy={saving}
          onConfirm={toggleStatus}
          onCancel={() => setConfirmStatus(false)}
        />
      ) : null}
    </>
  );
}
