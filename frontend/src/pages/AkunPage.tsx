import { useState, type FormEvent } from 'react';
import { RoleBadge } from '../components/Badge';
import FormField from '../components/FormField';
import { fieldA11y } from '../lib/fieldA11y';
import { Spinner } from '../components/Icon';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import { useAuth } from '../context/authContext';
import { useToast } from '../context/toastContext';
import { ApiError, updateAccount } from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { accessSummary } from '../lib/permissions';
import { buttonPrimary, cardBase, inputClass } from '../lib/styles';
import {
  checkText,
  checkEmail,
  compact,
  isStrongPassword,
  MSG_PASSWORD_CONFIRM,
  required,
  type FormErrors,
} from '../lib/validation';

type ProfileField = 'nama_lengkap' | 'email';
type PasswordField = 'password_lama' | 'password_baru' | 'konfirmasi_password';

/** Error dari backend, ditambah ERR-VAL-07 (email dipakai) yang dipetakan ke kolom email. */
function backendErrors(error: unknown): Record<string, string> {
  const fields = getFieldErrors(error);
  if (error instanceof ApiError && error.code === 'ERR-VAL-07' && !fields.email) fields.email = error.message;
  return fields;
}

/** SCR-14 Kelola Akun: ubah profil & kata sandi akun sendiri (FSD-2.3). */
export default function AkunPage() {
  const { user, updateUser } = useAuth();
  const { show } = useToast();

  const [nama, setNama] = useState(user?.nama_lengkap ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [profileErrors, setProfileErrors] = useState<FormErrors<ProfileField>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<FormErrors<PasswordField>>({});
  const [savingPassword, setSavingPassword] = useState(false);

  if (!user) return null;

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    const next = compact({
      nama_lengkap: checkText(nama, 'Nama', 100),
      email: checkEmail(email),
    });
    setProfileErrors(next);
    if (Object.keys(next).length > 0) return;

    const changes: { nama_lengkap?: string; email?: string } = {};
    if (nama.trim() !== user.nama_lengkap) changes.nama_lengkap = nama.trim();
    if (email.trim().toLowerCase() !== user.email) changes.email = email.trim().toLowerCase();
    if (Object.keys(changes).length === 0) {
      show({ type: 'error', message: 'Tidak ada data yang diubah.' });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateAccount(changes);
      updateUser({
        user_id: res.data.user_id,
        nama_lengkap: res.data.nama_lengkap,
        email: res.data.email,
        peran: res.data.peran,
      });
      show({ type: 'success', message: res.message || 'Perubahan akun berhasil disimpan.' });
    } catch (error) {
      setProfileErrors(backendErrors(error));
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    const next = compact({
      password_lama: lama ? undefined : required('Kata sandi lama'),
      password_baru: !baru ? required('Kata sandi baru') : isStrongPassword(baru) ? undefined : MSG_PASSWORD_CONFIRM,
      konfirmasi_password: baru && konfirmasi !== baru ? MSG_PASSWORD_CONFIRM : undefined,
    });
    setPasswordErrors(next);
    if (Object.keys(next).length > 0) return;

    setSavingPassword(true);
    try {
      const res = await updateAccount({ password_lama: lama, password_baru: baru, konfirmasi_password: konfirmasi });
      setLama('');
      setBaru('');
      setKonfirmasi('');
      show({ type: 'success', message: res.message || 'Kata sandi berhasil diubah.' });
    } catch (error) {
      setPasswordErrors(backendErrors(error));
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <>
      <PageHeader title="Kelola Akun" subtitle="Ubah nama atau kata sandi akun Anda" />

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <form onSubmit={saveProfile} noValidate className={`${cardBase} px-6 py-6 sm:px-8 sm:py-7`}>
          <div className="mb-6 flex items-center justify-between gap-3 border-b border-border pb-5">
            <h2 className="text-xl font-black text-text">Profil</h2>
            <RoleBadge peran={user.peran} />
          </div>
          <div className="space-y-5">
            <FormField id="nama_lengkap" label="Nama" error={profileErrors.nama_lengkap} required>
              <input
                {...fieldA11y('nama_lengkap', profileErrors.nama_lengkap)}
                className={inputClass(Boolean(profileErrors.nama_lengkap))}
                maxLength={100}
                autoComplete="name"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
              />
            </FormField>
            <FormField id="email" label="Email" error={profileErrors.email} required>
              <input
                {...fieldA11y('email', profileErrors.email)}
                className={inputClass(Boolean(profileErrors.email))}
                type="email"
                maxLength={100}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormField>
          </div>
          <button type="submit" className={`${buttonPrimary} mt-7 sm:min-w-48`} disabled={savingProfile}>
            {savingProfile ? <Spinner size={16} /> : null}
            Simpan profil
          </button>
        </form>

        <form onSubmit={savePassword} noValidate className={`${cardBase} px-6 py-6 sm:px-8 sm:py-7`}>
          <h2 className="mb-6 border-b border-border pb-5 text-xl font-black text-text">Ubah kata sandi</h2>
          <div className="space-y-5">
            <FormField id="password_lama" label="Kata sandi lama" error={passwordErrors.password_lama} required>
              <input
                {...fieldA11y('password_lama', passwordErrors.password_lama)}
                type="password"
                className={inputClass(Boolean(passwordErrors.password_lama))}
                autoComplete="current-password"
                value={lama}
                onChange={(e) => setLama(e.target.value)}
              />
            </FormField>
            <FormField
              id="password_baru"
              label="Kata sandi baru"
              error={passwordErrors.password_baru}
              hint="Minimal 8 karakter, berisi huruf dan angka"
              required
            >
              <input
                {...fieldA11y('password_baru', passwordErrors.password_baru, 'Minimal 8 karakter, berisi huruf dan angka')}
                type="password"
                className={inputClass(Boolean(passwordErrors.password_baru))}
                autoComplete="new-password"
                value={baru}
                onChange={(e) => setBaru(e.target.value)}
              />
            </FormField>
            <FormField id="konfirmasi_password" label="Konfirmasi kata sandi" error={passwordErrors.konfirmasi_password} required>
              <input
                {...fieldA11y('konfirmasi_password', passwordErrors.konfirmasi_password)}
                type="password"
                className={inputClass(Boolean(passwordErrors.konfirmasi_password))}
                autoComplete="new-password"
                value={konfirmasi}
                onChange={(e) => setKonfirmasi(e.target.value)}
              />
            </FormField>
          </div>
          <button type="submit" className={`${buttonPrimary} mt-7 sm:min-w-48`} disabled={savingPassword}>
            {savingPassword ? <Spinner size={16} /> : null}
            Simpan kata sandi
          </button>
        </form>
      </div>

      <NoteBox icon="shield" className="mt-6">
        {accessSummary(user.peran)}
      </NoteBox>
    </>
  );
}
