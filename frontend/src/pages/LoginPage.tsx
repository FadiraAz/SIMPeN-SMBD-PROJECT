import { useState, type FormEvent } from 'react';
import FormField from '../components/FormField';
import { fieldA11y } from '../lib/fieldA11y';
import { BrandMark } from '../components/AppLayout';
import Icon, { Spinner } from '../components/Icon';
import { useAuth } from '../context/authContext';
import { ApiError } from '../lib/api';
import { getErrorMessage } from '../lib/errors';
import { navigate, safeNextPath } from '../lib/router';
import { buttonPrimary, inputClass } from '../lib/styles';
import { compact, required, type FormErrors } from '../lib/validation';

type Field = 'email' | 'password';

/** SCR-01 Login (FSD-2.1). Pesan gagal dibuat generik supaya tidak membocorkan email terdaftar. */
export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FormErrors<Field>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');

    const next = compact({
      email: email.trim() ? undefined : required('Email'),
      password: password ? undefined : required('Kata sandi'),
    });
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
      const target = safeNextPath(new URLSearchParams(window.location.search).get('next'));
      navigate(target, { replace: true });
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.status === 401
          ? error.message
          : getErrorMessage(error, 'Gagal masuk. Silakan coba lagi.'),
      );
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-page lg:grid-cols-[52fr_48fr]">
      <section className="relative flex flex-col justify-center overflow-hidden bg-sidebar bg-login-gradient px-8 py-14 sm:px-14 lg:px-20">
        {/* Hiasan lingkaran tipis seperti di mockup */}
        <span
          className="pointer-events-none absolute -top-56 -right-40 h-[34rem] w-[34rem] rounded-full border border-white/10"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-[#9b5cf0]/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-white/10 py-1.5 pr-4 pl-1.5 text-sm font-bold text-white">
            <BrandMark className="h-7 w-7 rounded-lg text-xs" />
            CV. Barokah Media Globalindo
          </p>
          <h1 className="mt-8 font-heading text-6xl font-black tracking-tight text-white sm:text-7xl">SIMPeN</h1>
          <p className="mt-4 text-xl font-bold text-[#eadcff] sm:text-2xl">Sistem Informasi Manajemen Penjualan</p>
        </div>
      </section>

      <section className="flex items-center justify-center px-5 py-12 sm:px-12">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="w-full max-w-[29rem] rounded-dialog border border-border bg-surface px-6 py-8 shadow-[0_20px_50px_rgb(74_13_156_/_0.10)] sm:px-10 sm:py-11"
        >
          <h2 className="font-heading text-3xl font-black tracking-tight text-text">Masuk</h2>
          <p className="mt-2 text-sm text-text-muted">Silakan masuk menggunakan akun Anda</p>

          {formError ? (
            <div role="alert" className="mt-6 flex items-start gap-2.5 rounded-control border border-danger/30 bg-danger-bg px-4 py-3 text-sm font-bold text-danger">
              <Icon name="alert" size={17} className="mt-0.5 shrink-0" />
              {formError}
            </div>
          ) : null}

          <div className="mt-7 space-y-5">
            <FormField id="email" label="Email" error={errors.email}>
              <div className="relative">
                <Icon
                  name="mail"
                  size={17}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-muted"
                />
                <input
                  {...fieldA11y('email', errors.email)}
                  className={`${inputClass(Boolean(errors.email))} pl-10`}
                  type="email"
                  placeholder="nama@contoh.com"
                  autoComplete="email"
                  maxLength={100}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                />
              </div>
            </FormField>
            <FormField id="password" label="Kata sandi" error={errors.password}>
              <div className="relative">
                <Icon
                  name="key"
                  size={17}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-muted"
                />
                <input
                  {...fieldA11y('password', errors.password)}
                  type={showPassword ? 'text' : 'password'}
                  className={`${inputClass(Boolean(errors.password))} pr-11 pl-10`}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-text-muted transition hover:bg-primary-softer hover:text-primary-dark"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  aria-pressed={showPassword}
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
                </button>
              </div>
            </FormField>
          </div>

          <button type="submit" className={`${buttonPrimary} mt-8 h-12 w-full text-base`} disabled={submitting}>
            {submitting ? <Spinner size={18} /> : null}
            {submitting ? 'Memeriksa…' : 'Masuk'}
            {submitting ? null : <Icon name="arrowRight" size={17} />}
          </button>
        </form>
      </section>
    </div>
  );
}
