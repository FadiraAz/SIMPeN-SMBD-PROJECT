import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import FormField from '../components/FormField';
import { fieldA11y } from '../lib/fieldA11y';
import Icon, { Spinner } from '../components/Icon';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/StatePanel';
import { useToast } from '../context/toastContext';
import { useApiQuery } from '../hooks/useApiQuery';
import {
  createSale,
  createSupply,
  getSale,
  getSupply,
  listAllProducts,
  listPackages,
  NOTA_ACCEPT,
  NOTA_MAX_BYTES,
  openNota,
  updateSale,
  updateSupply,
  uploadNota,
  type ApiResponse,
} from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { formatRupiah, formatTanggal, minTanggalTransaksiIso, todayIso } from '../lib/format';
import { NotaStatusBadge } from '../components/Badge';
import { navigate } from '../lib/router';
import {
  BATAS_PENGADAAN_LANGSUNG,
  jenisLabel,
  kondisiLabel,
  kontrakLabel,
  metodeKeterangan,
  metodeLabel,
  metodeLangsung,
  salurLabel,
  semuaJenis,
  semuaKontrak,
  semuaSaluran,
} from '../lib/pengadaan';
import { DaruratField, InstansiField } from '../components/PengadaanPickers';
import Link from '../components/Link';
import { buttonPrimary, buttonSecondary, cardBase, inputClass, thBase } from '../lib/styles';
import { checkPositive, checkText, required, toNumber, type FormErrors } from '../lib/validation';
import type {
  JenisKontrak,
  JenisPengadaan,
  Kondisi,
  MetodeLangsung,
  Paket,
  Product,
  Saluran,
  Sale,
  SaleInput,
  SaleUpdateInput,
  Supply,
  SupplyInput,
} from '../types';

/*
 * SCR-06 Form Transaksi Penjualan (FSD-2.7, 2.8, 2.9) dan
 * SCR-09 Form Supply (FSD-2.10, 2.8, 2.11). Keduanya berupa header + baris item.
 *
 * Penjualan : selalu terhubung ke satu paket pengadaan: pilih paket berkontrak yang ada, atau (metode
 *             langsung saja) buat "paket otomatis" sekaligus. Tender dibuat dulu di menu Paket.
 *             Harga satuan TIDAK diisi pengguna. Untuk baris baru dipakai harga
 *             jual berlaku (harga masuk + operasional + untung + PPN); untuk baris
 *             lama saat koreksi dipakai harga snapshot (BR-23). Total final tetap
 *             dihitung backend. Produk dipilih dari dropdown yang bisa dicari.
 * Supply    : nama produk diketik dengan saran produk terdaftar; harga beli TIDAK
 *             diisi pengguna, diambil dari harga masuk produk di Daftar Produk
 *             (ikut berubah bila harga masuk diubah di Kelola Data Produk).
 * Nomor transaksi/supply dibuat otomatis oleh backend dan tidak ditampilkan di form. Nota (JPG/PNG/PDF,
 * maks. 2 MB) boleh dilampirkan dan diunggah setelah data tersimpan.
 * Nota diperiksa Superadmin; nota yang DITOLAK dapat diunggah ulang dari form koreksi.
 */

type Kind = 'penjualan' | 'supply';

interface Row {
  key: number;
  detail_id?: string;
  /** Produk asli baris lama (koreksi). Bila produk diganti, harga snapshot tidak berlaku lagi. */
  original_produk_id?: string;
  /** Harga snapshot baris lama (penjualan: harga satuan, supply: harga beli). */
  original_harga?: number;
  produk_id: string;
  /** Teks di kotak produk (nama + satuan). Dicocokkan ke daftar produk terdaftar. */
  produk_text: string;
  jumlah: string;
}

interface Option {
  produk_id: string;
  /** Nama + satuan, tanpa harga (harga tampil di kolom sendiri). */
  label: string;
  satuan: string;
  jenis?: JenisPengadaan;
  harga_jual: number;
  harga_modal: number | null;
  aktif: boolean;
}

/** Sama dengan backend (domain/Pencatatan.ts): batas jumlah per baris dan kapasitas kolom total. */
const MAX_JUMLAH = 100_000;
const MAX_TOTAL = 99_999_999_999_999;

const labelProduk = (nama: string, satuan: string) => `${nama} (${satuan})`;

const fetchActiveProducts = () =>
  listAllProducts({ status: 'AKTIF' }).then((data) => ({ data, meta: null, message: 'OK' }));

const fetchPaketSiap = () => listPackages({ siap_dijual: true, per_page: 100 });

const fetchRecord = ({ kind, id }: { kind: Kind; id: string }): Promise<ApiResponse<Sale | Supply>> =>
  kind === 'penjualan' ? getSale(id) : getSupply(id);

let rowSeq = 0;
const newRow = (): Row => ({ key: ++rowSeq, produk_id: '', produk_text: '', jumlah: '' });

/** Baris item dari data tersimpan (mode koreksi). */
function rowsFrom(kind: Kind, record: Sale | Supply): Row[] {
  if (kind === 'penjualan') {
    return (record as Sale).items.map((item) => ({
      key: ++rowSeq,
      detail_id: item.detail_id,
      original_produk_id: item.produk_id,
      original_harga: item.harga_satuan,
      produk_id: item.produk_id,
      produk_text: labelProduk(item.nama_produk, item.satuan),
      jumlah: String(item.jumlah),
    }));
  }
  return (record as Supply).items.map((item) => ({
    key: ++rowSeq,
    detail_id: item.detail_id,
    original_produk_id: item.produk_id,
    produk_id: item.produk_id,
    produk_text: labelProduk(item.nama_produk, item.satuan),
    jumlah: String(item.jumlah),
    original_harga: item.harga_beli_satuan,
  }));
}

const copy = {
  penjualan: {
    title: 'Catat Transaksi Penjualan',
    titleKoreksi: 'Koreksi Transaksi Penjualan',
    subtitle: 'Harga mengikuti harga jual produk saat ini (sudah termasuk operasional, untung, dan PPN 11%)',
    pihakLabel: 'Nama konsumen',
    pihakField: 'nama_konsumen',
    simpan: 'Simpan transaksi',
    koreksi: 'Koreksi transaksi',
    validasi: 'Pastikan semua kolom sudah diisi dan jumlah barang lebih dari 0. Nomor transaksi dibuat otomatis saat disimpan.',
    riwayat: '/transaksi',
    notaApi: 'sales',
    produkLabel: 'Cari dan pilih produk',
    produkHint: 'Ketik untuk mencari, lalu pilih dari daftar',
  },
  supply: {
    title: 'Catat Data Supply',
    titleKoreksi: 'Koreksi Data Supply',
    subtitle: 'Catat barang masuk dari supplier. Harga beli otomatis mengikuti harga masuk di Daftar Produk.',
    pihakLabel: 'Nama supplier',
    pihakField: 'nama_supplier',
    simpan: 'Simpan supply',
    koreksi: 'Koreksi supply',
    validasi: 'Pastikan semua kolom sudah diisi dan jumlah lebih dari 0. Harga beli diambil dari harga masuk produk (ubah di Kelola Data Produk). Nomor supply dibuat otomatis saat disimpan.',
    riwayat: '/supply',
    notaApi: 'supplies',
    produkLabel: 'Ketik nama produk',
    produkHint: 'Saran muncul dari produk yang sudah terdaftar',
  },
} as const;

interface PageProps {
  kind: Kind;
  editId?: string;
}

/** Mode koreksi: muat data dulu, baru tampilkan form yang terisi. */
export default function TransactionFormPage({ kind, editId }: PageProps) {
  const text = copy[kind];
  const record = useApiQuery(fetchRecord, { kind, id: editId ?? '' }, Boolean(editId));

  if (editId && (record.error || !record.data)) {
    return (
      <>
        <PageHeader title={text.titleKoreksi} />
        {record.error ? <ErrorState error={record.error} onRetry={record.reload} /> : <LoadingState />}
      </>
    );
  }

  return <TransactionForm kind={kind} editId={editId} initial={editId ? (record.data as Sale | Supply) : null} />;
}

function TransactionForm({ kind, editId, initial }: PageProps & { initial: Sale | Supply | null }) {
  const { show } = useToast();
  const text = copy[kind];
  const isEdit = Boolean(editId);
  const sale = kind === 'penjualan' ? (initial as Sale | null) : null;
  const supply = kind === 'supply' ? (initial as Supply | null) : null;

  const [tanggal, setTanggal] = useState(initial?.tanggal ?? todayIso());
  const [pihak, setPihak] = useState(supply?.nama_supplier ?? '');
  // Penjualan: terhubung ke paket. mode 'pilih' = paket yang sudah ada, 'baru' = paket otomatis.
  const paketAwal = isEdit ? '' : (new URLSearchParams(window.location.search).get('paket') ?? '');
  const [mode, setMode] = useState<'pilih' | 'baru'>('pilih');
  const [paketId, setPaketId] = useState(paketAwal);
  const [instansi, setInstansi] = useState('');
  const [jenisPaket, setJenisPaket] = useState<JenisPengadaan>('BARANG');
  const [kondisi, setKondisi] = useState<Kondisi>('NORMAL');
  const [darurat, setDarurat] = useState('');
  const [metode, setMetode] = useState<MetodeLangsung>('PENGADAAN_LANGSUNG');
  const [saluran, setSaluran] = useState<Saluran>('TATAP_MUKA');
  const [noDokumen, setNoDokumen] = useState('');
  const [jenisKontrak, setJenisKontrak] = useState<JenisKontrak>('KUITANSI');
  const [noKontrak, setNoKontrak] = useState('');
  const [rows, setRows] = useState<Row[]>(() => (initial ? rowsFrom(kind, initial) : [newRow()]));
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [nota, setNota] = useState<File | null>(null);
  // Tanggal boleh diisi hari ini s.d. 14 hari ke belakang. Pada koreksi, tanggal asli tetap boleh dipertahankan.
  const minTanggal = minTanggalTransaksiIso();
  const tanggalAsli = initial?.tanggal ?? null;
  const notaAda = Boolean(initial?.nota_tipe);
  // Nota boleh diunggah bila belum ada, atau diunggah ulang bila DITOLAK Superadmin.
  const notaTerkunci = notaAda && initial?.nota_status !== 'DITOLAK';

  /** Data yang dikirim ke server (tanpa nota; nota diunggah terpisah). */
  const buildPayload = (): SaleInput | SaleUpdateInput | SupplyInput => {
    const items = rows.map((row) => ({
      ...(isEdit && row.detail_id ? { detail_id: row.detail_id } : {}),
      produk_id: row.produk_id,
      jumlah: toNumber(row.jumlah),
    }));
    if (kind === 'supply') return { tanggal, nama_supplier: pihak.trim(), items };
    if (isEdit) return { tanggal, items };
    return mode === 'pilih'
      ? { tanggal, paket_id: paketId, items }
      : {
          tanggal,
          paket_baru: {
            instansi_id: instansi,
            kondisi,
            darurat_id: kondisi === 'KHUSUS' ? darurat : null,
            metode,
            saluran,
            no_dokumen: noDokumen.trim() || undefined,
            jenis_dokumen: jenisKontrak,
            no_kontrak: noKontrak.trim() || undefined,
            jenis_pengadaan: jenisPaket,
          },
          items,
        };
  };
  // Isi awal form koreksi, untuk tahu apakah data (selain nota) diubah.
  const payloadAwal = useRef<string | null>(null);
  if (payloadAwal.current === null) payloadAwal.current = JSON.stringify(buildPayload());

  const products = useApiQuery(fetchActiveProducts, null);
  const paketList = useApiQuery(fetchPaketSiap, null, kind === 'penjualan' && !isEdit);
  const paketPilihan = paketList.data ?? [];
  const paketTerpilih: Paket | null =
    kind === 'penjualan' && !isEdit && mode === 'pilih' ? (paketPilihan.find((p) => p.paket_id === paketId) ?? null) : null;
  // Harga diambil ulang saat kembali ke tab ini (mis. setelah harga diubah di Kelola Data Produk).
  const reloadProducts = products.reload;
  useEffect(() => {
    window.addEventListener('focus', reloadProducts);
    return () => window.removeEventListener('focus', reloadProducts);
  }, [reloadProducts]);

  // Pilihan produk = produk aktif + produk nonaktif yang sudah ada di data lama (agar tetap terbaca).
  const options = useMemo<Option[]>(() => {
    const list: Option[] = (products.data ?? []).map((p: Product) => ({
      produk_id: p.produk_id,
      label: labelProduk(p.nama_produk, p.satuan),
      satuan: p.satuan,
      jenis: p.jenis_pengadaan,
      harga_jual: p.harga_jual,
      harga_modal: p.harga_modal,
      aktif: true,
    }));
    const known = new Set(list.map((o) => o.produk_id.toLowerCase()));
    const items = initial ? initial.items : [];
    for (const item of items) {
      if (known.has(item.produk_id.toLowerCase())) continue;
      known.add(item.produk_id.toLowerCase());
      list.push({
        produk_id: item.produk_id,
        label: labelProduk(item.nama_produk, item.satuan),
        satuan: item.satuan,
        harga_jual: 'harga_satuan' in item ? item.harga_satuan : 0,
        harga_modal: null,
        aktif: false,
      });
    }
    return list;
  }, [products.data, initial]);

  const optionById = useMemo(() => new Map(options.map((o) => [o.produk_id.toLowerCase(), o])), [options]);
  /** Teks produk -> pilihan. Hanya produk aktif, kecuali produk asli baris lama (koreksi). */
  const optionByLabel = useMemo(() => {
    const map = new Map<string, Option>();
    for (const o of options) if (!map.has(o.label.toLowerCase())) map.set(o.label.toLowerCase(), o);
    return map;
  }, [options]);
  const activeOptions = useMemo(() => options.filter((o) => o.aktif), [options]);

  const pilihProduk = (row: Row, text: string) => {
    const match = optionByLabel.get(text.trim().toLowerCase());
    const boleh = match && (match.aktif || match.produk_id === row.original_produk_id);
    updateRow(row.key, { produk_text: text, produk_id: boleh ? match.produk_id : '' });
  };

  /**
   * Harga baris: snapshot bila baris lama dengan produk sama, selain itu harga dari Daftar Produk
   * (penjualan = harga jual, supply = harga masuk).
   */
  const hargaBaris = (row: Row): number | null => {
    if (!row.produk_id) return null;
    if (row.detail_id && row.original_produk_id?.toLowerCase() === row.produk_id.toLowerCase()) {
      return row.original_harga ?? null;
    }
    const option = optionById.get(row.produk_id.toLowerCase());
    if (!option?.aktif) return null;
    return kind === 'penjualan' ? option.harga_jual : option.harga_modal;
  };

  const subtotal = (row: Row): number | null => {
    const harga = hargaBaris(row);
    const jumlah = toNumber(row.jumlah);
    if (harga === null || !Number.isInteger(jumlah) || jumlah <= 0) return null;
    return Math.round(harga * 100 * jumlah) / 100;
  };

  const total = rows.reduce((sum, row) => sum + (subtotal(row) ?? 0), 0);

  // Peringatan saja (tidak memblokir): metode langsung punya batas nilai per jenis pengadaan.
  const jenisBatas = kind === 'penjualan' && !isEdit && mode === 'baru' ? jenisPaket : null;
  const melebihiBatas = jenisBatas !== null && total > BATAS_PENGADAAN_LANGSUNG[jenisBatas] ? jenisBatas : null;
  // Total di atas sisa kontrak paket akan ditolak server; beri tahu lebih awal.
  const sisaKontrak = paketTerpilih?.sisa_kontrak ?? null;
  const melebihiSisa = sisaKontrak !== null && total > sisaKontrak;

  /** Hapus pesan error sebuah kolom begitu pengguna mengubahnya. */
  const clearError = (field: string) =>
    setErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });

  const updateRow = (key: number, patch: Partial<Row>) => {
    const index = rows.findIndex((row) => row.key === key);
    if (patch.produk_id !== undefined) clearError(`items.${index}.produk_id`);
    if (patch.jumlah !== undefined) clearError(`items.${index}.jumlah`);
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeRow = (key: number) => setRows((current) => current.filter((row) => row.key !== key));

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!tanggal) next.tanggal = required('Tanggal');
    else if (tanggal > todayIso()) next.tanggal = 'Tanggal tidak boleh lebih dari hari ini.';
    else if (tanggal < minTanggal && tanggal !== tanggalAsli) {
      next.tanggal = `Tanggal hanya boleh diisi paling lama 14 hari ke belakang (mulai ${formatTanggal(minTanggal)}).`;
    }
    if (kind === 'supply') {
      const pihakError = checkText(pihak, text.pihakLabel, 150);
      if (pihakError) next[text.pihakField] = pihakError;
    }
    if (kind === 'penjualan' && !isEdit) {
      if (mode === 'pilih') {
        if (!paketId) next.paket_id = required('Paket pengadaan');
      } else {
        if (!instansi) next.instansi_id = required('Instansi');
        if (kondisi === 'KHUSUS' && !darurat) next.darurat_id = required('Status darurat');
        if (kondisi === 'KHUSUS' && !noDokumen.trim()) next.no_dokumen = required('Nomor dokumen pengadaan');
        if (jenisKontrak !== 'KUITANSI' && !noKontrak.trim()) next.no_kontrak = required('Nomor kontrak');
      }
    }
    if (rows.length === 0) next.items = 'Tambahkan minimal satu produk.';

    rows.forEach((row, i) => {
      if (!row.produk_id) {
        next[`items.${i}.produk_id`] = row.produk_text.trim()
          ? 'Produk belum terdaftar. Pilih dari saran, atau tambahkan dulu di Kelola Data Produk.'
          : 'Pilih produk terlebih dahulu.';
      } else {
        const option = optionById.get(row.produk_id.toLowerCase());
        const keepsOld = row.detail_id && row.original_produk_id?.toLowerCase() === row.produk_id.toLowerCase();
        if (!option?.aktif && !keepsOld) next[`items.${i}.produk_id`] = 'Produk ini sudah tidak tersedia. Pilih produk lain.';
      }
      const jumlahError = checkPositive(row.jumlah, 'Jumlah', true);
      if (jumlahError) next[`items.${i}.jumlah`] = jumlahError;
      else if (toNumber(row.jumlah) > MAX_JUMLAH) next[`items.${i}.jumlah`] = 'Jumlah terlalu besar.';
      if (kind === 'supply' && row.produk_id && !next[`items.${i}.produk_id`] && hargaBaris(row) === null) {
        next[`items.${i}.produk_id`] = 'Harga masuk produk belum diisi. Isi dulu di Kelola Data Produk.';
      }
    });
    if (kind === 'supply') {
      const seen = new Set<string>();
      rows.forEach((row, i) => {
        const id = row.produk_id.toLowerCase();
        if (!id) return;
        if (seen.has(id)) next[`items.${i}.produk_id`] = 'Produk ini sudah ada di baris lain. Gabungkan jumlahnya.';
        seen.add(id);
      });
    }
    if (!next.items && total > MAX_TOTAL) next.items = 'Total terlalu besar. Kurangi jumlah atau jumlah barang.';
    if (nota) {
      if (!['image/jpeg', 'image/png', 'application/pdf'].includes(nota.type)) next.nota = 'File nota harus berupa JPG, PNG, atau PDF.';
      else if (nota.size > NOTA_MAX_BYTES) next.nota = 'Ukuran file nota maksimal 2 MB.';
    }
    return next;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      show({ type: 'error', message: 'Periksa kembali isian yang ditandai.' });
      return;
    }

    // Koreksi yang hanya menambah nota (data belum punya nota): data tidak dikirim ulang.
    const dataBerubah = !editId || JSON.stringify(buildPayload()) !== payloadAwal.current;
    if (editId && !dataBerubah && !nota) {
      show({ type: 'error', message: 'Tidak ada perubahan untuk disimpan.' });
      return;
    }

    setSaving(true);
    try {
      let savedId = editId ?? '';
      if (dataBerubah) {
        const payload = buildPayload();
        if (kind === 'penjualan') {
          const res = editId
            ? await updateSale(editId, payload as SaleUpdateInput)
            : await createSale(payload as SaleInput);
          savedId = res.data.transaksi_id;
          const catatan = res.data.peringatan?.length ? ` Perhatian: ${res.data.peringatan.join(' ')}` : '';
          show({ type: 'success', message: `${res.message}${catatan}` });
        } else {
          const body = payload as SupplyInput;
          const res = editId ? await updateSupply(editId, body) : await createSupply(body);
          savedId = res.data.supply_id;
          show({ type: 'success', message: res.message });
        }
      }
      // Nota diunggah setelah data tersimpan (butuh id). Bila gagal, data tetap tersimpan.
      if (nota) {
        try {
          await uploadNota(text.notaApi, savedId, nota);
          if (!dataBerubah) show({ type: 'success', message: 'Nota berhasil diunggah.' });
        } catch (error) {
          show({
            type: 'error',
            message: dataBerubah
              ? `Data tersimpan, tetapi nota gagal diunggah: ${getErrorMessage(error)}`
              : `Nota gagal diunggah: ${getErrorMessage(error)}`,
          });
          if (!dataBerubah) return; // tetap di form agar bisa memilih file lain
        }
      }
      // Alur FSD 3.3: setelah simpan -> riwayat (dengan panel detail data yang baru disimpan).
      navigate(`${text.riwayat}/${savedId}`);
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
        title={isEdit ? text.titleKoreksi : text.title}
        subtitle={
          isEdit
            ? 'Total akan menyesuaikan secara otomatis. Harga barang yang sudah tercatat tidak ikut berubah.'
            : text.subtitle
        }
      />

      <form onSubmit={handleSubmit} noValidate className={`${cardBase} px-5 py-6 sm:px-8 sm:py-7`}>
        <div className={`grid gap-x-7 gap-y-5 md:grid-cols-3`}>
          <FormField
            id="tanggal"
            label="Tanggal"
            error={errors.tanggal}
            required
            hint={`Hari ini s.d. 14 hari ke belakang (mulai ${formatTanggal(minTanggal)}).`}
          >
            <input
              {...fieldA11y('tanggal', errors.tanggal)}
              type="date"
              min={tanggalAsli && tanggalAsli < minTanggal ? tanggalAsli : minTanggal}
              max={todayIso()}
              className={inputClass(Boolean(errors.tanggal))}
              value={tanggal}
              onChange={(e) => {
                setTanggal(e.target.value);
                clearError('tanggal');
              }}
            />
          </FormField>
          {kind === 'supply' ? (
            <FormField id={text.pihakField} label={text.pihakLabel} error={errors[text.pihakField]} required>
              <input
                {...fieldA11y(text.pihakField, errors[text.pihakField])}
                className={inputClass(Boolean(errors[text.pihakField]))}
                maxLength={150}
                value={pihak}
                onChange={(e) => {
                  setPihak(e.target.value);
                  clearError(text.pihakField);
                }}
              />
            </FormField>
          ) : null}
        </div>

        {kind === 'penjualan' && sale ? (
          <div className="mt-6 rounded-xl border border-border px-4 py-3.5 text-sm">
            <p className="text-xs text-text-muted">Paket pengadaan (tidak bisa diubah saat koreksi)</p>
            <p className="font-bold">
              <Link to={`/paket/${sale.paket_id}`} className="text-primary-dark underline-offset-2 hover:underline">
                {sale.no_paket}
              </Link>{' '}
              · {sale.nama_paket}
            </p>
            <p className="text-xs text-text-muted">
              {sale.nama_konsumen} · {metodeLabel[sale.metode]} · {kondisiLabel[sale.kondisi]}
            </p>
          </div>
        ) : null}

        {kind === 'penjualan' && !isEdit ? (
          <fieldset className="mt-6 rounded-xl border border-border px-4 pt-2 pb-4">
            <legend className="px-1 text-sm font-bold text-text">Paket pengadaan</legend>
            <div className="mb-4 grid gap-2 sm:grid-cols-2">
              {(
                [
                  ['pilih', 'Pilih paket yang sudah ada', 'Tender atau paket lain yang sudah berkontrak.'],
                  ['baru', 'Buat paket langsung baru', 'Hanya metode langsung. Instansi, paket, dan kontrak dibuat sekaligus.'],
                ] as const
              ).map(([value, label, hint]) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                    mode === value ? 'border-primary bg-primary-soft text-primary-dark' : 'border-border text-text'
                  }`}
                >
                  <input type="radio" name="mode_paket" className="mt-0.5 accent-primary" checked={mode === value} onChange={() => setMode(value)} />
                  <span>
                    <span className="block font-bold">{label}</span>
                    <span className="block text-xs text-text-muted">{hint}</span>
                  </span>
                </label>
              ))}
            </div>

            {mode === 'pilih' ? (
              <>
                <FormField id="paket_id" label="Paket (berkontrak)" error={errors.paket_id} required>
                  <select
                    {...fieldA11y('paket_id', errors.paket_id)}
                    className={inputClass(Boolean(errors.paket_id))}
                    value={paketId}
                    onChange={(e) => {
                      setPaketId(e.target.value);
                      clearError('paket_id');
                    }}
                  >
                    <option value="">{paketList.isLoading && !paketList.data ? 'Memuat…' : 'Pilih paket'}</option>
                    {paketPilihan.map((p) => (
                      <option key={p.paket_id} value={p.paket_id}>
                        {p.no_paket} · {p.nama_paket} · {p.nama_instansi}
                      </option>
                    ))}
                  </select>
                </FormField>
                {paketList.data && paketPilihan.length === 0 ? (
                  <NoteBox className="mt-3">
                    Belum ada paket berkontrak. Buat tender di menu{' '}
                    <Link to="/paket/tambah" className="font-bold underline">
                      Paket Pengadaan
                    </Link>
                    , atau pilih &quot;Buat paket langsung baru&quot;.
                  </NoteBox>
                ) : null}
                {paketTerpilih ? (
                  <dl className="mt-3 grid gap-3 rounded-xl bg-primary-softer px-4 py-3 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-text-muted">Instansi</dt>
                      <dd className="font-bold">{paketTerpilih.nama_instansi}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-text-muted">Metode</dt>
                      <dd className="font-bold">
                        {metodeLabel[paketTerpilih.metode]} · {kondisiLabel[paketTerpilih.kondisi]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-text-muted">Nilai kontrak</dt>
                      <dd className="font-bold">{formatRupiah(paketTerpilih.nilai_kontrak)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-text-muted">Sisa kontrak</dt>
                      <dd className="font-bold">{formatRupiah(paketTerpilih.sisa_kontrak)}</dd>
                    </div>
                  </dl>
                ) : null}
              </>
            ) : (
              <div className="grid gap-x-7 gap-y-5 md:grid-cols-3">
                <div className="md:col-span-2">
                  <InstansiField
                    id="instansi_id"
                    value={instansi}
                    error={errors.instansi_id}
                    onChange={(v) => {
                      setInstansi(v);
                      clearError('instansi_id');
                    }}
                  />
                </div>
                <FormField id="jenis_pengadaan" label="Jenis pengadaan" required>
                  <select id="jenis_pengadaan" className={inputClass(false)} value={jenisPaket} onChange={(e) => setJenisPaket(e.target.value as JenisPengadaan)}>
                    {semuaJenis.map((j) => (
                      <option key={j} value={j}>
                        {jenisLabel[j]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField id="kondisi" label="Kondisi" required hint="Khusus = keadaan darurat (ada SK).">
                  <select
                    id="kondisi"
                    className={inputClass(false)}
                    value={kondisi}
                    onChange={(e) => {
                      setKondisi(e.target.value as Kondisi);
                      clearError('darurat_id');
                      clearError('no_dokumen');
                    }}
                  >
                    <option value="NORMAL">{kondisiLabel.NORMAL}</option>
                    <option value="KHUSUS">{kondisiLabel.KHUSUS}</option>
                  </select>
                </FormField>
                <FormField id="metode" label="Metode" required hint={metodeKeterangan[metode]}>
                  <select id="metode" className={inputClass(false)} value={metode} onChange={(e) => setMetode(e.target.value as MetodeLangsung)}>
                    {metodeLangsung.map((m) => (
                      <option key={m} value={m}>
                        {metodeLabel[m]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField id="saluran" label="Saluran" required>
                  <select id="saluran" className={inputClass(false)} value={saluran} onChange={(e) => setSaluran(e.target.value as Saluran)}>
                    {semuaSaluran.map((x) => (
                      <option key={x} value={x}>
                        {salurLabel[x]}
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
                        clearError('darurat_id');
                      }}
                    />
                  </div>
                ) : null}
                <FormField
                  id="no_dokumen"
                  label="Nomor dokumen pengadaan"
                  error={errors.no_dokumen}
                  required={kondisi === 'KHUSUS'}
                  hint={kondisi === 'KHUSUS' ? undefined : 'Opsional untuk kondisi normal.'}
                >
                  <input
                    {...fieldA11y('no_dokumen', errors.no_dokumen)}
                    className={inputClass(Boolean(errors.no_dokumen))}
                    maxLength={100}
                    value={noDokumen}
                    onChange={(e) => {
                      setNoDokumen(e.target.value);
                      clearError('no_dokumen');
                    }}
                  />
                </FormField>
                <FormField id="jenis_dokumen" label="Bukti kontrak" required>
                  <select
                    id="jenis_dokumen"
                    className={inputClass(false)}
                    value={jenisKontrak}
                    onChange={(e) => {
                      setJenisKontrak(e.target.value as JenisKontrak);
                      clearError('no_kontrak');
                    }}
                  >
                    {semuaKontrak.map((k) => (
                      <option key={k} value={k}>
                        {kontrakLabel[k]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField id="no_kontrak" label="Nomor kontrak" error={errors.no_kontrak} required={jenisKontrak !== 'KUITANSI'}>
                  <input
                    {...fieldA11y('no_kontrak', errors.no_kontrak)}
                    className={inputClass(Boolean(errors.no_kontrak))}
                    maxLength={100}
                    value={noKontrak}
                    onChange={(e) => {
                      setNoKontrak(e.target.value);
                      clearError('no_kontrak');
                    }}
                  />
                </FormField>
              </div>
            )}
          </fieldset>
        ) : null}

        {/* Tabel item */}
        <div className="mt-7">
          {products.error ? (
            <ErrorState error={products.error} onRetry={products.reload} />
          ) : products.isLoading && !products.data ? (
            <LoadingState label="Memuat daftar produk…" />
          ) : (
            <div className="relative overflow-x-auto rounded-xl border border-border">
              <datalist id={`daftar-produk-${kind}`}>
                {activeOptions.map((o) => (
                  <option key={o.produk_id} value={o.label} />
                ))}
              </datalist>
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr>
                    <th className={`${thBase} w-[42%]`}>Produk</th>
                    <th className={`${thBase} w-32`}>Jumlah</th>
                    <th className={thBase}>{kind === 'penjualan' ? 'Harga satuan (termasuk PPN)' : 'Harga beli (harga masuk)'}</th>
                    <th className={`${thBase} text-right`}>Subtotal</th>
                    <th className={`${thBase} w-12`}>
                      <span className="sr-only">Hapus baris</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const produkErr = errors[`items.${i}.produk_id`];
                    const jumlahErr = errors[`items.${i}.jumlah`];
                    const harga = hargaBaris(row);
                    const sub = subtotal(row);
                    const snapshot =
                      row.detail_id &&
                      row.original_produk_id?.toLowerCase() === row.produk_id.toLowerCase();
                    return (
                      <tr key={row.key} className="align-top">
                        <td className="border-t border-line px-4 py-3">
                          <input
                            {...fieldA11y(`items.${i}.produk_id`, produkErr)}
                            aria-label={`Produk baris ${i + 1}`}
                            className={inputClass(Boolean(produkErr))}
                            list={`daftar-produk-${kind}`}
                            placeholder={text.produkLabel}
                            title={text.produkHint}
                            autoComplete="off"
                            value={row.produk_text}
                            onChange={(e) => pilihProduk(row, e.target.value)}
                          />
                          {produkErr ? (
                            <p id={`items.${i}.produk_id-error`} className="mt-1 text-xs font-bold text-danger">
                              {produkErr}
                            </p>
                          ) : null}
                        </td>
                        <td className="border-t border-line px-4 py-3">
                          <input
                            {...fieldA11y(`items.${i}.jumlah`, jumlahErr)}
                            aria-label={`Jumlah baris ${i + 1}`}
                            className={`${inputClass(Boolean(jumlahErr))} font-bold tabular`}
                            inputMode="numeric"
                            value={row.jumlah}
                            onChange={(e) => updateRow(row.key, { jumlah: e.target.value })}
                          />
                          {jumlahErr ? (
                            <p id={`items.${i}.jumlah-error`} className="mt-1 text-xs font-bold text-danger">
                              {jumlahErr}
                            </p>
                          ) : null}
                        </td>
                        <td className="border-t border-line px-4 py-3">
                          <div className="flex h-11 flex-col justify-center">
                            <span className="font-bold tabular">{harga === null ? 'Rp 0' : formatRupiah(harga)}</span>
                            {snapshot ? (
                              <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-primary">
                                <Icon name="lock" size={11} />
                                harga saat dicatat
                              </span>
                            ) : kind === 'supply' && harga !== null ? (
                              <span className="mt-0.5 text-xs text-text-muted">dari Daftar Produk</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="border-t border-line px-4 py-3 text-right">
                          <span className="flex h-11 items-center justify-end font-black tabular">
                            {sub === null ? 'Rp 0' : formatRupiah(sub)}
                          </span>
                        </td>
                        <td className="border-t border-line px-3 py-3">
                          <button
                            type="button"
                            onClick={() => removeRow(row.key)}
                            disabled={rows.length === 1}
                            className="mt-1 flex h-9 w-9 items-center justify-center rounded-lg border border-danger/25 bg-danger-bg/50 text-danger transition hover:border-danger/50 hover:bg-danger-bg disabled:pointer-events-none disabled:opacity-30"
                            aria-label={`Hapus baris ${i + 1}`}
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {errors.items ? <p className="mt-2 text-xs font-bold text-danger">{errors.items}</p> : null}

          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <button type="button" className={`${buttonSecondary} sm:min-w-48`} onClick={() => setRows((r) => [...r, newRow()])}>
              <Icon name="plus" size={16} />
              Tambah baris
            </button>
            <p className="flex items-center justify-between gap-5 rounded-xl border border-primary/15 bg-primary-soft/80 px-6 py-3.5 sm:min-w-[19rem]">
              <span className="text-sm font-bold text-text-muted">Total:</span>
              <span className="text-2xl font-black text-primary-dark tabular sm:text-[1.65rem]">
                {total > 0 ? formatRupiah(total) : 'Rp 0'}
              </span>
            </p>
          </div>
          {kind === 'penjualan' ? (
            <p className="mt-2 text-right text-xs text-text-muted">Total sudah termasuk PPN 11%.</p>
          ) : null}
          {melebihiBatas ? (
            <NoteBox className="mt-4">
              Nilai {jenisLabel[melebihiBatas].toLowerCase()} di atas {formatRupiah(BATAS_PENGADAAN_LANGSUNG[melebihiBatas])}{' '}
              melebihi batas metode langsung (Perpres 46/2025). Periksa apakah seharusnya tender. Data tetap bisa
              disimpan.
            </NoteBox>
          ) : null}
          {melebihiSisa ? (
            <NoteBox icon="alert" className="mt-4">
              Total melebihi sisa kontrak paket ({formatRupiah(sisaKontrak)}). Kurangi item, atau perbesar kontrak
              lebih dulu.
            </NoteBox>
          ) : null}
        </div>

        <div className="mt-6 max-w-xl">
          {notaTerkunci && editId ? (
            // Nota MENUNGGU pemeriksaan atau sudah DITERIMA: hanya bisa dilihat.
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-4 py-3 text-sm">
              <span className="flex flex-wrap items-center gap-2 text-text-muted">
                <NotaStatusBadge status={initial?.nota_status ?? null} />
                {initial?.nota_status === 'DITERIMA'
                  ? 'Nota sudah diterima dan tidak dapat diganti.'
                  : 'Nota menunggu pemeriksaan Superadmin.'}
              </span>
              <button
                type="button"
                className={`${buttonSecondary} h-9 px-3`}
                onClick={() => openNota(text.notaApi, editId).catch((e) => show({ type: 'error', message: getErrorMessage(e) }))}
              >
                <Icon name="eye" size={14} />
                Lihat nota
              </button>
            </div>
          ) : (
            <FormField
              id="nota"
              label={notaAda ? 'Unggah ulang nota' : 'Upload nota'}
              error={errors.nota}
              hint={
                notaAda
                  ? `Nota ditolak${initial?.nota_catatan ? `: "${initial.nota_catatan}"` : ''}. Unggah file nota yang sudah diperbaiki (JPG, PNG, atau PDF, maks. 2 MB).`
                  : 'Opsional. JPG, PNG, atau PDF, maksimal 2 MB. Nota dari Kasir akan diperiksa Superadmin.'
              }
            >
              <input
                {...fieldA11y('nota', errors.nota)}
                type="file"
                accept={NOTA_ACCEPT}
                className={`${inputClass(Boolean(errors.nota))} py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:font-bold file:text-primary-dark`}
                onChange={(e) => {
                  setNota(e.target.files?.[0] ?? null);
                  clearError('nota');
                }}
              />
            </FormField>
          )}
        </div>

        <NoteBox className="mt-6">{text.validasi}</NoteBox>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button type="submit" className={`${buttonPrimary} sm:min-w-60`} disabled={saving || products.isLoading}>
            {saving ? <Spinner size={16} /> : null}
            {isEdit ? 'Simpan koreksi' : text.simpan}
          </button>
          {isEdit ? (
            <button
              type="button"
              className={`${buttonSecondary} sm:min-w-48`}
              onClick={() => navigate(`${text.riwayat}/${editId}`)}
              disabled={saving}
            >
              Batal
            </button>
          ) : (
            <button
              type="button"
              className={`${buttonSecondary} sm:min-w-60`}
              onClick={() => navigate(text.riwayat)}
              disabled={saving}
              title="Pilih catatan di Riwayat, lalu tekan Koreksi"
            >
              <Icon name="pencil" size={15} />
              {text.koreksi}
            </button>
          )}
        </div>
        {!isEdit ? (
          <p className="mt-3 text-xs text-text-muted">
            Ingin memperbaiki catatan lama? Buka menu Riwayat, pilih catatannya, lalu tekan Koreksi.
          </p>
        ) : null}
      </form>
    </>
  );
}

