import { useState, type FormEvent } from 'react';
import { useToast } from '../context/toastContext';
import { openNota, verifikasiNota, type NotaJenis } from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { fieldA11y } from '../lib/fieldA11y';
import { buttonDanger, buttonPrimary, buttonSecondary, inputClass } from '../lib/styles';
import FormField from './FormField';
import Icon, { Spinner } from './Icon';
import Modal from './Modal';

const CATATAN_MIN = 5;
const CATATAN_MAX = 500;

interface VerifikasiNotaModalProps {
  jenis: NotaJenis;
  id: string;
  nomor: string;
  /** Keputusan awal sesuai tombol yang ditekan (Terima / Tolak). */
  keputusan: 'DITERIMA' | 'DITOLAK';
  onClose: () => void;
  onDone: () => void;
}

/**
 * Superadmin memeriksa nota: terima (catatan opsional) atau tolak (catatan wajib,
 * min. 5 karakter). Nota yang ditolak dapat diunggah ulang oleh Kasir.
 */
export default function VerifikasiNotaModal({ jenis, id, nomor, keputusan, onClose, onDone }: VerifikasiNotaModalProps) {
  const { show } = useToast();
  const [status, setStatus] = useState(keputusan);
  const [catatan, setCatatan] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const tolak = status === 'DITOLAK';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const teks = catatan.trim();
    if (tolak && teks.length < CATATAN_MIN) {
      setError(`Catatan wajib diisi saat menolak nota (minimal ${CATATAN_MIN} karakter).`);
      return;
    }
    setBusy(true);
    try {
      const res = await verifikasiNota(jenis, id, { status, catatan: teks || undefined });
      show({ type: 'success', message: res.message || (tolak ? 'Nota ditolak.' : 'Nota diterima.') });
      onDone();
      onClose();
    } catch (err) {
      setError(getFieldErrors(err).catatan ?? '');
      show({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Periksa nota" description={`Nota ${nomor}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <button
          type="button"
          className={`${buttonSecondary} h-10 w-full`}
          onClick={() => openNota(jenis, id).catch((e) => show({ type: 'error', message: getErrorMessage(e) }))}
        >
          <Icon name="eye" size={15} />
          Buka nota di tab baru
        </button>

        <fieldset>
          <legend className="mb-2 text-sm font-bold text-text">Keputusan</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['DITERIMA', 'DITOLAK'] as const).map((k) => (
              <label
                key={k}
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold ${
                  status === k
                    ? k === 'DITERIMA'
                      ? 'border-success bg-success-bg text-success'
                      : 'border-danger bg-danger-bg text-danger'
                    : 'border-border text-text-muted'
                }`}
              >
                <input
                  type="radio"
                  name="keputusan"
                  className="h-4 w-4"
                  checked={status === k}
                  onChange={() => {
                    setStatus(k);
                    setError('');
                  }}
                />
                {k === 'DITERIMA' ? 'Terima nota' : 'Tolak nota'}
              </label>
            ))}
          </div>
        </fieldset>

        <FormField
          id="catatan"
          label={tolak ? 'Catatan penolakan' : 'Catatan (opsional)'}
          error={error}
          required={tolak}
          hint={tolak ? 'Tuliskan yang perlu diperbaiki Kasir, mis. "Nominal tidak terbaca, foto ulang".' : undefined}
        >
          <textarea
            {...fieldA11y('catatan', error)}
            rows={3}
            maxLength={CATATAN_MAX}
            className={`${inputClass(Boolean(error))} h-auto py-2`}
            value={catatan}
            onChange={(e) => {
              setCatatan(e.target.value);
              setError('');
            }}
          />
        </FormField>

        <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button type="button" className={buttonSecondary} onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button type="submit" className={tolak ? buttonDanger : buttonPrimary} disabled={busy}>
            {busy ? <Spinner size={16} /> : null}
            {tolak ? 'Tolak nota' : 'Terima nota'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
