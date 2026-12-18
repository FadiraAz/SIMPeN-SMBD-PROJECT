import { useState, type FormEvent, type ReactNode } from 'react';
import { KondisiBadge, PaketStatusBadge } from '../components/Badge';
import FormField from '../components/FormField';
import Icon, { Spinner } from '../components/Icon';
import Link from '../components/Link';
import Modal from '../components/Modal';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanel';
import { useToast } from '../context/toastContext';
import { useAuth } from '../context/authContext';
import { useApiQuery } from '../hooks/useApiQuery';
import {
  correctBidResult,
  createBid,
  createContract,
  DOKUMEN_MAX_BYTES,
  getPackage,
  openDokumen,
  recordBidResult,
  reviewDokumen,
  uploadDokumen,
  NOTA_ACCEPT,
} from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { fieldA11y } from '../lib/fieldA11y';
import { formatRupiah, formatTanggal, formatWaktu, todayIso } from '../lib/format';
import {
  ALASAN_MIN,
  dokumenLabel,
  hasilKeterangan,
  hasilPerMetode,
  jenisLabel,
  kontrakLabel,
  metodeLabel,
  salurLabel,
  semuaDokumen,
  semuaKontrak,
  statusPaketLabel,
} from '../lib/pengadaan';
import { isOwner } from '../lib/permissions';
import {
  buttonDanger,
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  cardBase,
  inputClass,
  tableBase,
  tableWrap,
  tdBase,
  thBase,
} from '../lib/styles';
import { NotaStatusBadge } from '../components/Badge';
import { checkPositive, checkText, required, toNumber, type FormErrors } from '../lib/validation';
import type {
  DokumenPengadaan,
  JenisDokumen,
  JenisKontrak,
  PaketDetail,
  Penawaran,
  StatusPenawaran,
} from '../types';

const fetchPaket = ({ id }: { id: string }) => getPackage(id);

/** Hari ini s.d. 14 hari ke belakang, untuk tanggal hasil dan kontrak. */
const minTanggal = () => {
  const [y, m, d] = todayIso().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 14)).toISOString().slice(0, 10);
};

type Dialog =
  | { type: 'bid' }
  | { type: 'hasil'; bid: Penawaran; koreksi: boolean }
  | { type: 'kontrak' }
  | { type: 'dokumen' }
  | { type: 'review'; dok: DokumenPengadaan };

function Section({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-black text-text">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="font-bold break-words">{children}</dd>
    </div>
  );
}

/** Detail paket: alur penawaran -> hasil -> kontrak -> penjualan, plus dokumen pendukung. */
export default function PaketDetailPage({ paketId }: { paketId: string }) {
  const { user } = useAuth();
  const { show } = useToast();
  const owner = isOwner(user);
  const paketQuery = useApiQuery(fetchPaket, { id: paketId });
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [peringatan, setPeringatan] = useState<string[]>([]);

  const header = <PageHeader title="Detail Paket" actions={<Link to="/paket" className={buttonSecondary}>Kembali</Link>} />;
  if (paketQuery.error) {
    return (
      <>
        {header}
        <ErrorState error={paketQuery.error} onRetry={paketQuery.reload} />
      </>
    );
  }
  const p = paketQuery.data;
  if (!p) {
    return (
      <>
        {header}
        <LoadingState />
      </>
    );
  }

  const done = (data?: PaketDetail) => {
    setPeringatan(data?.peringatan ?? []);
    setDialog(null);
    paketQuery.reload();
  };

  const manual = !p.paket_otomatis;
  const bidAktif = p.penawaran.find((b) => ['DIAJUKAN', 'MENANG', 'DITUNJUK'].includes(b.status)) ?? null;
  const bisaBid = manual && !bidAktif && !p.kontrak;
  const bisaKontrak = manual && !p.kontrak && bidAktif !== null && bidAktif.status !== 'DIAJUKAN';
  const bisaJual = p.status_paket === 'BERKONTRAK' && (p.sisa_kontrak ?? 0) > 0;
  const semuaPeringatan = [...new Set([...p.peringatan, ...peringatan])];

  return (
    <>
      <PageHeader
        title={p.no_paket}
        subtitle={p.nama_paket}
        actions={
          <>
            <Link to="/paket" className={buttonSecondary}>
              Kembali
            </Link>
            {bisaJual ? (
              <Link to={`/transaksi/tambah?paket=${p.paket_id}`} className={buttonPrimary}>
                <Icon name="cart" size={16} />
                Catat penjualan
              </Link>
            ) : null}
          </>
        }
      />

      {semuaPeringatan.length > 0 ? (
        <NoteBox icon="alert" className="mb-5">
          {semuaPeringatan.join(' ')}
        </NoteBox>
      ) : null}

      <div className={`${cardBase} px-5 py-5 sm:px-7`}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <PaketStatusBadge status={p.status_paket} />
          <KondisiBadge kondisi={p.kondisi} />
          {p.paket_otomatis ? <span className="text-xs text-text-muted">Paket otomatis (dibuat bersama penjualan)</span> : null}
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Instansi pembeli">{p.nama_instansi}</Info>
          <Info label="Jenis pengadaan">{jenisLabel[p.jenis_pengadaan]}</Info>
          <Info label="Tanggal paket">{formatTanggal(p.tanggal_paket)}</Info>
          <Info label="Metode">{metodeLabel[p.metode]}</Info>
          <Info label="Saluran">{salurLabel[p.saluran]}</Info>
          <Info label="Nomor dokumen">{p.no_dokumen ?? '-'}</Info>
          <Info label="HPS">{formatRupiah(p.hps)}</Info>
          <Info label="Batas penawaran">{formatTanggal(p.batas_penawaran)}</Info>
          {p.kondisi === 'KHUSUS' ? (
            <Info label="Status darurat">
              {p.nama_darurat ?? '-'}
              {p.no_sk_darurat ? <span className="block text-xs font-normal text-text-muted">SK {p.no_sk_darurat}</span> : null}
            </Info>
          ) : null}
          {p.catatan ? <Info label="Catatan">{p.catatan}</Info> : null}
        </dl>
      </div>

      <Section
        title="Penawaran dan hasil"
        actions={
          bisaBid ? (
            <button type="button" className={buttonPrimary} onClick={() => setDialog({ type: 'bid' })}>
              <Icon name="plus" size={16} />
              Catat penawaran
            </button>
          ) : undefined
        }
      >
        {p.penawaran.length === 0 ? (
          <EmptyState message={manual ? 'Belum ada penawaran. Catat penawaran yang diajukan ke instansi.' : 'Tidak ada data penawaran.'} />
        ) : (
          <div className={tableWrap}>
            <table className={`${tableBase} min-w-[760px]`}>
              <thead>
                <tr>
                  <th className={thBase}>Penawaran</th>
                  <th className={`${thBase} text-right`}>Nilai</th>
                  <th className={thBase}>Hasil</th>
                  <th className={thBase}>SPPBJ</th>
                  <th className={thBase}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {p.penawaran.map((b) => (
                  <tr key={b.penawaran_id}>
                    <td className={tdBase}>
                      <span className="block font-bold">{b.no_penawaran ?? '-'}</span>
                      <span className="block text-xs text-text-muted">{formatTanggal(b.tanggal_penawaran)} · {b.pencatat}</span>
                    </td>
                    <td className={`${tdBase} tabular text-right font-bold`}>{formatRupiah(b.nilai_penawaran)}</td>
                    <td className={tdBase}>
                      <PaketStatusBadge status={b.status} />
                      {b.tanggal_hasil ? <span className="mt-1 block text-xs text-text-muted">{formatTanggal(b.tanggal_hasil)}</span> : null}
                      {b.alasan ? <span className="mt-1 block text-xs text-text-muted">Alasan: {b.alasan}</span> : null}
                    </td>
                    <td className={tdBase}>
                      {b.no_sppbj ? (
                        <>
                          {b.no_sppbj}
                          <span className="block text-xs text-text-muted">{formatTanggal(b.tanggal_sppbj)}</span>
                        </>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className={tdBase}>
                      {manual && b.status === 'DIAJUKAN' ? (
                        <button type="button" className={buttonGhost} onClick={() => setDialog({ type: 'hasil', bid: b, koreksi: false })}>
                          Catat hasil
                        </button>
                      ) : null}
                      {manual && owner && b.status !== 'DIAJUKAN' && !p.kontrak ? (
                        <button type="button" className={buttonGhost} onClick={() => setDialog({ type: 'hasil', bid: b, koreksi: true })}>
                          <Icon name="pencil" size={13} />
                          Koreksi hasil
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section
        title="Kontrak"
        actions={
          bisaKontrak ? (
            <button type="button" className={buttonPrimary} onClick={() => setDialog({ type: 'kontrak' })}>
              <Icon name="plus" size={16} />
              Catat kontrak
            </button>
          ) : undefined
        }
      >
        {p.kontrak ? (
          <div className={`${cardBase} px-5 py-5 sm:px-7`}>
            <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <Info label="Jenis dokumen">{kontrakLabel[p.kontrak.jenis_dokumen]}</Info>
              <Info label="Nomor kontrak">{p.kontrak.no_kontrak ?? '-'}</Info>
              <Info label="Tanggal kontrak">{formatTanggal(p.kontrak.tanggal_kontrak)}</Info>
              <Info label="Nilai kontrak">{formatRupiah(p.kontrak.nilai_kontrak)}</Info>
              <Info label="Sudah dijual">{formatRupiah(p.terjual)}</Info>
              <Info label="Sisa kontrak">{formatRupiah(p.sisa_kontrak)}</Info>
              <Info label="Mulai">{formatTanggal(p.kontrak.tanggal_mulai)}</Info>
              <Info label="Selesai">{formatTanggal(p.kontrak.tanggal_selesai)}</Info>
            </dl>
          </div>
        ) : (
          <EmptyState
            message={
              bisaKontrak
                ? 'Penawaran sudah menang / ditunjuk. Catat kontraknya agar penjualan bisa dicatat.'
                : 'Kontrak dicatat setelah penawaran menang atau ditunjuk.'
            }
          />
        )}
      </Section>

      <Section
        title="Dokumen"
        actions={
          manual ? (
            <button type="button" className={buttonSecondary} onClick={() => setDialog({ type: 'dokumen' })}>
              <Icon name="plus" size={16} />
              Unggah dokumen
            </button>
          ) : undefined
        }
      >
        {p.dokumen.length === 0 ? (
          <EmptyState message="Belum ada dokumen (administrasi, teknis, harga, bukti hasil, kontrak)." />
        ) : (
          <div className={tableWrap}>
            <table className={`${tableBase} min-w-[720px]`}>
              <thead>
                <tr>
                  <th className={thBase}>Dokumen</th>
                  <th className={thBase}>Diunggah</th>
                  <th className={thBase}>Status</th>
                  <th className={thBase}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {p.dokumen.map((d) => (
                  <tr key={d.dokumen_id}>
                    <td className={tdBase}>
                      <span className="block font-bold">{dokumenLabel[d.jenis]}</span>
                      {d.keterangan ? <span className="block text-xs text-text-muted">{d.keterangan}</span> : null}
                    </td>
                    <td className={tdBase}>
                      {d.pengunggah}
                      <span className="block text-xs text-text-muted">{formatWaktu(d.diunggah_pada)}</span>
                    </td>
                    <td className={tdBase}>
                      <NotaStatusBadge status={d.status} />
                      {d.catatan ? <span className="mt-1 block text-xs text-text-muted">{d.catatan}</span> : null}
                    </td>
                    <td className={tdBase}>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={buttonGhost}
                          onClick={() => openDokumen(p.paket_id, d.dokumen_id).catch((e) => show({ type: 'error', message: getErrorMessage(e) }))}
                        >
                          <Icon name="eye" size={13} />
                          Lihat
                        </button>
                        {owner && d.status === 'MENUNGGU' ? (
                          <button type="button" className={buttonGhost} onClick={() => setDialog({ type: 'review', dok: d })}>
                            Periksa
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Penjualan dari paket ini">
        {p.transaksi.length === 0 ? (
          <EmptyState message="Belum ada penjualan untuk paket ini." />
        ) : (
          <div className={tableWrap}>
            <table className={tableBase}>
              <thead>
                <tr>
                  <th className={thBase}>Tanggal</th>
                  <th className={thBase}>No. transaksi</th>
                  <th className={`${thBase} text-right`}>Total</th>
                </tr>
              </thead>
              <tbody>
                {p.transaksi.map((t) => (
                  <tr key={t.transaksi_id}>
                    <td className={tdBase}>{formatTanggal(t.tanggal)}</td>
                    <td className={`${tdBase} font-black`}>
                      <Link to={`/transaksi/${t.transaksi_id}`} className="text-primary-dark underline-offset-2 hover:underline">
                        {t.no_transaksi}
                      </Link>
                    </td>
                    <td className={`${tdBase} tabular text-right font-bold`}>{formatRupiah(t.total_harga)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <p className="mt-4 text-xs text-text-muted">Status paket: {statusPaketLabel[p.status_paket]}. Status diturunkan otomatis dari penawaran dan kontrak.</p>

      {dialog?.type === 'bid' ? <BidModal paket={p} onClose={() => setDialog(null)} onDone={done} /> : null}
      {dialog?.type === 'hasil' ? (
        <HasilModal paket={p} bid={dialog.bid} koreksi={dialog.koreksi} onClose={() => setDialog(null)} onDone={done} />
      ) : null}
      {dialog?.type === 'kontrak' && bidAktif ? <KontrakModal paket={p} bid={bidAktif} onClose={() => setDialog(null)} onDone={done} /> : null}
      {dialog?.type === 'dokumen' ? <DokumenModal paket={p} onClose={() => setDialog(null)} onDone={done} /> : null}
      {dialog?.type === 'review' ? <ReviewModal paket={p} dok={dialog.dok} onClose={() => setDialog(null)} onDone={done} /> : null}
    </>
  );
}

interface ModalProps {
  paket: PaketDetail;
  onClose: () => void;
  onDone: (data?: PaketDetail) => void;
}

/** Pola umum modal form: kirim, tampilkan toast, isi error per field. */
function useSubmit(onDone: (data?: PaketDetail) => void, setErrors: (e: FormErrors) => void) {
  const { show } = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<{ data: PaketDetail; message: string }>) => {
    setBusy(true);
    try {
      const res = await action();
      show({ type: 'success', message: res.message });
      onDone(res.data);
    } catch (error) {
      setErrors(getFieldErrors(error));
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

const Actions = ({ busy, onClose, label }: { busy: boolean; onClose: () => void; label: string }) => (
  <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
    <button type="button" className={buttonSecondary} onClick={onClose} disabled={busy}>
      Batal
    </button>
    <button type="submit" className={buttonPrimary} disabled={busy}>
      {busy ? <Spinner size={16} /> : null}
      {label}
    </button>
  </div>
);

function BidModal({ paket, onClose, onDone }: ModalProps) {
  const [no, setNo] = useState('');
  const [tanggal, setTanggal] = useState(todayIso());
  const [nilai, setNilai] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const { busy, run } = useSubmit(onDone, setErrors);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: FormErrors = {};
    if (!tanggal) next.tanggal_penawaran = required('Tanggal Penawaran');
    else if (tanggal > todayIso()) next.tanggal_penawaran = 'Tanggal tidak boleh lebih dari hari ini.';
    else if (tanggal < paket.tanggal_paket) next.tanggal_penawaran = 'Tanggal penawaran tidak boleh sebelum tanggal paket.';
    const nilaiErr = checkPositive(nilai, 'Nilai Penawaran');
    if (nilaiErr) next.nilai_penawaran = nilaiErr;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    void run(() => createBid(paket.paket_id, { no_penawaran: no.trim() || undefined, tanggal_penawaran: tanggal, nilai_penawaran: toNumber(nilai) }));
  };

  return (
    <Modal title="Catat penawaran" description={`Paket ${paket.no_paket}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <FormField id="no_penawaran" label="Nomor penawaran" error={errors.no_penawaran}>
          <input {...fieldA11y('no_penawaran', errors.no_penawaran)} className={inputClass(Boolean(errors.no_penawaran))} maxLength={100} value={no} onChange={(e) => setNo(e.target.value)} />
        </FormField>
        <FormField id="tanggal_penawaran" label="Tanggal penawaran" error={errors.tanggal_penawaran} required>
          <input
            {...fieldA11y('tanggal_penawaran', errors.tanggal_penawaran)}
            type="date"
            min={paket.tanggal_paket}
            max={todayIso()}
            className={inputClass(Boolean(errors.tanggal_penawaran))}
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
          />
        </FormField>
        <FormField
          id="nilai_penawaran"
          label="Nilai penawaran (Rp)"
          error={errors.nilai_penawaran}
          required
          hint={paket.hps !== null ? `HPS paket: ${formatRupiah(paket.hps)}. Nilai di atas HPS hanya diberi peringatan.` : undefined}
        >
          <input
            {...fieldA11y('nilai_penawaran', errors.nilai_penawaran)}
            inputMode="decimal"
            className={inputClass(Boolean(errors.nilai_penawaran))}
            value={nilai}
            onChange={(e) => setNilai(e.target.value)}
          />
        </FormField>
        <Actions busy={busy} onClose={onClose} label="Simpan penawaran" />
      </form>
    </Modal>
  );
}

function HasilModal({ paket, bid, koreksi, onClose, onDone }: ModalProps & { bid: Penawaran; koreksi: boolean }) {
  const pilihan = hasilPerMetode(paket.metode);
  const [status, setStatus] = useState<Exclude<StatusPenawaran, 'DIAJUKAN'>>(
    bid.status !== 'DIAJUKAN' && pilihan.includes(bid.status as never) ? (bid.status as Exclude<StatusPenawaran, 'DIAJUKAN'>) : pilihan[0],
  );
  const [alasan, setAlasan] = useState(bid.alasan ?? '');
  const [tanggal, setTanggal] = useState(bid.tanggal_hasil ?? todayIso());
  const [noSppbj, setNoSppbj] = useState(bid.no_sppbj ?? '');
  const [tglSppbj, setTglSppbj] = useState(bid.tanggal_sppbj ?? '');
  const [errors, setErrors] = useState<FormErrors>({});
  const { busy, run } = useSubmit(onDone, setErrors);
  const butuhAlasan = status === 'KALAH' || status === 'GUGUR';
  const lolos = status === 'MENANG' || status === 'DITUNJUK';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: FormErrors = {};
    if (!tanggal) next.tanggal_hasil = required('Tanggal Hasil');
    else if (tanggal > todayIso()) next.tanggal_hasil = 'Tanggal tidak boleh lebih dari hari ini.';
    else if (tanggal < bid.tanggal_penawaran) next.tanggal_hasil = 'Tanggal hasil tidak boleh sebelum tanggal penawaran.';
    if (butuhAlasan && alasan.trim().length < ALASAN_MIN) {
      next.alasan = `Alasan wajib diisi untuk hasil ${status === 'KALAH' ? 'kalah' : 'gugur'} (minimal ${ALASAN_MIN} karakter).`;
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const input = {
      status,
      alasan: butuhAlasan ? alasan.trim() : undefined,
      tanggal_hasil: tanggal,
      no_sppbj: lolos && noSppbj.trim() ? noSppbj.trim() : undefined,
      tanggal_sppbj: lolos && tglSppbj ? tglSppbj : undefined,
    };
    void run(() => (koreksi ? correctBidResult : recordBidResult)(paket.paket_id, bid.penawaran_id, input));
  };

  return (
    <Modal
      title={koreksi ? 'Koreksi hasil penawaran' : 'Catat hasil penawaran'}
      description={`Penawaran ${formatRupiah(bid.nilai_penawaran)} · ${metodeLabel[paket.metode]}`}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit} noValidate className="grid gap-4">
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-text">Hasil</legend>
          <div className="grid gap-2">
            {pilihan.map((h) => (
              <label
                key={h}
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold ${
                  status === h ? 'border-primary bg-primary-soft text-primary-dark' : 'border-border text-text-muted'
                }`}
              >
                <input type="radio" name="hasil" className="accent-primary" checked={status === h} onChange={() => setStatus(h)} />
                {hasilKeterangan[h]}
              </label>
            ))}
          </div>
        </fieldset>
        <FormField id="tanggal_hasil" label="Tanggal hasil" error={errors.tanggal_hasil} required>
          <input
            {...fieldA11y('tanggal_hasil', errors.tanggal_hasil)}
            type="date"
            min={bid.tanggal_penawaran > minTanggal() ? bid.tanggal_penawaran : minTanggal()}
            max={todayIso()}
            className={inputClass(Boolean(errors.tanggal_hasil))}
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
          />
        </FormField>
        {butuhAlasan ? (
          <FormField id="alasan" label="Alasan" error={errors.alasan} required>
            <input
              {...fieldA11y('alasan', errors.alasan)}
              className={inputClass(Boolean(errors.alasan))}
              maxLength={300}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
            />
          </FormField>
        ) : null}
        {lolos ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="no_sppbj" label="Nomor SPPBJ" error={errors.no_sppbj} hint="Surat penunjukan penyedia. Opsional.">
              <input {...fieldA11y('no_sppbj', errors.no_sppbj, 'Surat penunjukan penyedia. Opsional.')} className={inputClass(Boolean(errors.no_sppbj))} maxLength={100} value={noSppbj} onChange={(e) => setNoSppbj(e.target.value)} />
            </FormField>
            <FormField id="tanggal_sppbj" label="Tanggal SPPBJ" error={errors.tanggal_sppbj}>
              <input {...fieldA11y('tanggal_sppbj', errors.tanggal_sppbj)} type="date" className={inputClass(Boolean(errors.tanggal_sppbj))} value={tglSppbj} onChange={(e) => setTglSppbj(e.target.value)} />
            </FormField>
          </div>
        ) : null}
        {koreksi ? <NoteBox>Koreksi hanya bisa selama paket belum punya kontrak. Perubahan tercatat di Audit Log.</NoteBox> : null}
        <Actions busy={busy} onClose={onClose} label={koreksi ? 'Simpan koreksi' : 'Simpan hasil'} />
      </form>
    </Modal>
  );
}

function KontrakModal({ paket, bid, onClose, onDone }: ModalProps & { bid: Penawaran }) {
  const [jenis, setJenis] = useState<JenisKontrak>(paket.metode === 'TENDER' ? 'SPK' : 'KUITANSI');
  const [no, setNo] = useState('');
  const [tanggal, setTanggal] = useState(todayIso());
  const [nilai, setNilai] = useState(String(bid.nilai_penawaran));
  const [mulai, setMulai] = useState('');
  const [selesai, setSelesai] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const { busy, run } = useSubmit(onDone, setErrors);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: FormErrors = {};
    if (!tanggal) next.tanggal_kontrak = required('Tanggal Kontrak');
    else if (tanggal > todayIso()) next.tanggal_kontrak = 'Tanggal tidak boleh lebih dari hari ini.';
    else if (bid.tanggal_hasil && tanggal < bid.tanggal_hasil) next.tanggal_kontrak = 'Tanggal kontrak tidak boleh sebelum tanggal hasil.';
    const nilaiErr = checkPositive(nilai, 'Nilai Kontrak');
    if (nilaiErr) next.nilai_kontrak = nilaiErr;
    if (mulai && selesai && selesai < mulai) next.tanggal_selesai = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
    if (jenis !== 'KUITANSI' && !no.trim()) next.no_kontrak = required('Nomor Kontrak');
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    void run(() =>
      createContract(paket.paket_id, {
        jenis_dokumen: jenis,
        no_kontrak: no.trim() || undefined,
        tanggal_kontrak: tanggal,
        nilai_kontrak: toNumber(nilai),
        tanggal_mulai: mulai || undefined,
        tanggal_selesai: selesai || undefined,
      }),
    );
  };

  return (
    <Modal title="Catat kontrak" description={`Paket ${paket.no_paket}. Setelah ini penjualan bisa dicatat.`} onClose={onClose} busy={busy} size="lg">
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <FormField id="jenis_dokumen" label="Jenis dokumen" required>
          <select id="jenis_dokumen" className={inputClass(false)} value={jenis} onChange={(e) => setJenis(e.target.value as JenisKontrak)}>
            {semuaKontrak.map((k) => (
              <option key={k} value={k}>
                {kontrakLabel[k]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="no_kontrak" label="Nomor kontrak" error={errors.no_kontrak} required={jenis !== 'KUITANSI'} hint={jenis === 'KUITANSI' ? 'Kuitansi: boleh dikosongkan.' : undefined}>
          <input {...fieldA11y('no_kontrak', errors.no_kontrak)} className={inputClass(Boolean(errors.no_kontrak))} maxLength={100} value={no} onChange={(e) => setNo(e.target.value)} />
        </FormField>
        <FormField id="tanggal_kontrak" label="Tanggal kontrak" error={errors.tanggal_kontrak} required>
          <input
            {...fieldA11y('tanggal_kontrak', errors.tanggal_kontrak)}
            type="date"
            min={bid.tanggal_hasil && bid.tanggal_hasil > minTanggal() ? bid.tanggal_hasil : minTanggal()}
            max={todayIso()}
            className={inputClass(Boolean(errors.tanggal_kontrak))}
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
          />
        </FormField>
        <FormField id="nilai_kontrak" label="Nilai kontrak (Rp)" error={errors.nilai_kontrak} required hint={`Nilai penawaran: ${formatRupiah(bid.nilai_penawaran)}.`}>
          <input {...fieldA11y('nilai_kontrak', errors.nilai_kontrak)} inputMode="decimal" className={inputClass(Boolean(errors.nilai_kontrak))} value={nilai} onChange={(e) => setNilai(e.target.value)} />
        </FormField>
        <FormField id="tanggal_mulai" label="Tanggal mulai" error={errors.tanggal_mulai}>
          <input {...fieldA11y('tanggal_mulai', errors.tanggal_mulai)} type="date" className={inputClass(Boolean(errors.tanggal_mulai))} value={mulai} onChange={(e) => setMulai(e.target.value)} />
        </FormField>
        <FormField id="tanggal_selesai" label="Tanggal selesai" error={errors.tanggal_selesai}>
          <input {...fieldA11y('tanggal_selesai', errors.tanggal_selesai)} type="date" className={inputClass(Boolean(errors.tanggal_selesai))} value={selesai} onChange={(e) => setSelesai(e.target.value)} />
        </FormField>
        <div className="sm:col-span-2">
          <Actions busy={busy} onClose={onClose} label="Simpan kontrak" />
        </div>
      </form>
    </Modal>
  );
}

function DokumenModal({ paket, onClose, onDone }: ModalProps) {
  const [jenis, setJenis] = useState<JenisDokumen>('PENAWARAN_ADMINISTRASI');
  const [keterangan, setKeterangan] = useState('');
  const [bidId, setBidId] = useState(paket.penawaran[0]?.penawaran_id ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const { busy, run } = useSubmit(onDone, setErrors);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: FormErrors = {};
    if (!file) next.dokumen = 'Pilih file dokumen terlebih dahulu.';
    else if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.type)) next.dokumen = 'File harus berupa JPG, PNG, atau PDF.';
    else if (file.size > DOKUMEN_MAX_BYTES) next.dokumen = 'Ukuran file maksimal 5 MB.';
    setErrors(next);
    if (Object.keys(next).length > 0 || !file) return;
    void run(() =>
      uploadDokumen(paket.paket_id, file, {
        jenis,
        keterangan: keterangan.trim() || undefined,
        penawaran_id: bidId || undefined,
      }),
    );
  };

  return (
    <Modal title="Unggah dokumen" description="JPG, PNG, atau PDF, maksimal 5 MB. Dokumen dari Kasir diperiksa Superadmin." onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <FormField id="dok_jenis" label="Jenis dokumen" required>
          <select id="dok_jenis" className={inputClass(false)} value={jenis} onChange={(e) => setJenis(e.target.value as JenisDokumen)}>
            {semuaDokumen.map((j) => (
              <option key={j} value={j}>
                {dokumenLabel[j]}
              </option>
            ))}
          </select>
        </FormField>
        {paket.penawaran.length > 0 ? (
          <FormField id="dok_bid" label="Terkait penawaran">
            <select id="dok_bid" className={inputClass(false)} value={bidId} onChange={(e) => setBidId(e.target.value)}>
              <option value="">Tidak terkait penawaran</option>
              {paket.penawaran.map((b) => (
                <option key={b.penawaran_id} value={b.penawaran_id}>
                  {b.no_penawaran ?? formatTanggal(b.tanggal_penawaran)} · {formatRupiah(b.nilai_penawaran)}
                </option>
              ))}
            </select>
          </FormField>
        ) : null}
        <FormField id="dok_ket" label="Keterangan" error={errors.keterangan}>
          <input id="dok_ket" className={inputClass(Boolean(errors.keterangan))} maxLength={150} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} />
        </FormField>
        <FormField id="dokumen" label="File" error={errors.dokumen} required>
          <input
            {...fieldA11y('dokumen', errors.dokumen)}
            type="file"
            accept={NOTA_ACCEPT}
            className={`${inputClass(Boolean(errors.dokumen))} py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:font-bold file:text-primary-dark`}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </FormField>
        <Actions busy={busy} onClose={onClose} label="Unggah" />
      </form>
    </Modal>
  );
}

function ReviewModal({ paket, dok, onClose, onDone }: ModalProps & { dok: DokumenPengadaan }) {
  const { show } = useToast();
  const [status, setStatus] = useState<'DITERIMA' | 'DITOLAK'>('DITERIMA');
  const [catatan, setCatatan] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const { busy, run } = useSubmit(onDone, setErrors);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: FormErrors = {};
    if (status === 'DITOLAK') {
      const err = checkText(catatan, 'Catatan', 500);
      if (err) next.catatan = err;
      else if (catatan.trim().length < ALASAN_MIN) next.catatan = `Catatan wajib diisi saat menolak dokumen (minimal ${ALASAN_MIN} karakter).`;
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    void run(() => reviewDokumen(paket.paket_id, dok.dokumen_id, { status, catatan: catatan.trim() || undefined }));
  };

  return (
    <Modal title="Periksa dokumen" description={dokumenLabel[dok.jenis]} onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <button
          type="button"
          className={`${buttonSecondary} h-10 w-full`}
          onClick={() => openDokumen(paket.paket_id, dok.dokumen_id).catch((e) => show({ type: 'error', message: getErrorMessage(e) }))}
        >
          <Icon name="eye" size={15} />
          Buka dokumen di tab baru
        </button>
        <div className="grid grid-cols-2 gap-2">
          {(['DITERIMA', 'DITOLAK'] as const).map((k) => (
            <label
              key={k}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold ${
                status === k ? (k === 'DITERIMA' ? 'border-success bg-success-bg text-success' : 'border-danger bg-danger-bg text-danger') : 'border-border text-text-muted'
              }`}
            >
              <input type="radio" name="keputusan" className="accent-primary" checked={status === k} onChange={() => setStatus(k)} />
              {k === 'DITERIMA' ? 'Terima' : 'Tolak'}
            </label>
          ))}
        </div>
        <FormField id="catatan_review" label="Catatan" error={errors.catatan} required={status === 'DITOLAK'}>
          <input {...fieldA11y('catatan_review', errors.catatan)} className={inputClass(Boolean(errors.catatan))} maxLength={500} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
        </FormField>
        <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button type="button" className={buttonSecondary} onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button type="submit" className={status === 'DITOLAK' ? buttonDanger : buttonPrimary} disabled={busy}>
            {busy ? <Spinner size={16} /> : null}
            {status === 'DITOLAK' ? 'Tolak dokumen' : 'Terima dokumen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
