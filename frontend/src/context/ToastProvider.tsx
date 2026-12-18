import { useCallback, useMemo, useState, type PropsWithChildren } from 'react';
import Toast from '../components/Toast';
import type { ToastData } from '../types';
import { ToastContext, type ToastContextValue } from './toastContext';

export default function ToastProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<ToastData | null>(null);

  // Objek baru setiap kali dipanggil, supaya pesan yang sama tetap memulai ulang timer.
  const show = useCallback((next: ToastData) => setToast({ ...next }), []);
  const close = useCallback(() => setToast(null), []);
  const value = useMemo<ToastContextValue>(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? <Toast toast={toast} onClose={close} /> : null}
    </ToastContext.Provider>
  );
}
