import { createContext, useContext } from 'react';
import type { AuthUser, LoginInput } from '../types';

/**
 * checking      = sedang memverifikasi token ke GET /auth/me
 * guest         = belum login (atau token sudah tidak valid)
 * authenticated = login, dan data user berasal dari backend
 */
export type AuthStatus = 'checking' | 'guest' | 'authenticated';

export interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  /** Perbarui nama/email di sesi setelah akun diubah (SCR-14). */
  updateUser: (user: AuthUser) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider.');
  return context;
}
