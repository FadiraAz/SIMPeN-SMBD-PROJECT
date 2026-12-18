import { useEffect } from 'react';
import { useToast } from '../context/toastContext';
import { navigate } from '../lib/router';
import { Spinner } from './Icon';

interface RedirectProps {
  to: string;
  /** Pesan yang ditampilkan sebagai toast (mis. ERR-AUTH-03). */
  message?: string;
}

/** Pindah ke `to` setelah render (mengganti entri riwayat). */
export default function Redirect({ to, message }: RedirectProps) {
  const { show } = useToast();

  useEffect(() => {
    if (message) show({ type: 'error', message });
    navigate(to, { replace: true });
  }, [to, message, show]);

  return <FullScreenLoader />;
}

export function FullScreenLoader({ label = 'Memuat…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center gap-3 text-text-muted" role="status">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}
