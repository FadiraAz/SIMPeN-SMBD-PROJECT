import { buttonDanger, buttonPrimary, buttonSecondary } from '../lib/styles';
import { Spinner } from './Icon';
import Modal from './Modal';

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal title={title} onClose={onCancel} busy={busy}>
      <p className="text-sm leading-relaxed text-text">{message}</p>
      <div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
        <button type="button" className={buttonSecondary} onClick={onCancel} disabled={busy}>
          Batal
        </button>
        <button
          type="button"
          className={tone === 'danger' ? buttonDanger : buttonPrimary}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? <Spinner size={16} /> : null}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
