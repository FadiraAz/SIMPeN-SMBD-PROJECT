import { createContext, useContext } from 'react';
import type { ToastData } from '../types';

export interface ToastContextValue {
  show: (toast: ToastData) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast harus dipakai di dalam ToastProvider.');
  return context;
}
