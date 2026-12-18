import { useEffect } from 'react';
import type { ToastData } from '../types';
import Icon from './Icon';

interface ToastProps {
  toast: ToastData;
  onClose: () => void;
}

/** Notifikasi singkat di pojok kanan bawah. Hilang sendiri setelah 4,5 detik. */
export default function Toast({ toast, onClose }: ToastProps) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 4500);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  const isError = toast.type === 'error';

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex justify-center sm:inset-x-auto sm:right-6 sm:bottom-6">
      <div
        role={isError ? 'alert' : 'status'}
        aria-live={isError ? 'assertive' : 'polite'}
        className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-card border border-l-4 px-4 py-3 text-sm shadow-dialog ${
          isError ? 'border-danger/30 border-l-danger bg-danger-bg text-danger' : 'border-success/30 border-l-success bg-success-bg text-success'
        }`}
      >
        <Icon name={isError ? 'alert' : 'check'} className="mt-0.5 shrink-0" />
        <p className="flex-1 font-bold leading-snug">{toast.message}</p>
        <button
          type="button"
          onClick={onClose}
          className="-m-1 rounded p-1 opacity-70 transition hover:opacity-100"
          aria-label="Tutup notifikasi"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
    </div>
  );
}
