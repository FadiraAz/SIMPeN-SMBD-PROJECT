import { useState, type FormEvent } from 'react';
import { RoleBadge, StatusBadge } from '../components/Badge';
import ConfirmDialog from '../components/ConfirmDialog';
import FormField from '../components/FormField';
import { fieldA11y } from '../lib/fieldA11y';
import Icon, { Spinner } from '../components/Icon';
import Modal from '../components/Modal';
import NoteBox from '../components/NoteBox';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanel';
import { useAuth } from '../context/authContext';
import { useToast } from '../context/toastContext';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDebouncedCallback } from '../hooks/useDebouncedCallback';
import { ApiError, createUser, listUsers, setUserStatus, updateUser } from '../lib/api';
import { getErrorMessage, getFieldErrors } from '../lib/errors';
import { formatWaktu } from '../lib/format';
import { manageableRoles, roleLabels } from '../lib/permissions';
import {
  buttonGhost,
  buttonGhostDanger,
  buttonPrimary,
  buttonSecondary,
  filterCard,
  inputClass,
  tableBase,
  tableWrap,
  tdBase,
  thBase,
} from '../lib/styles';
import { checkText, checkEmail, compact, isStrongPassword, MSG_PASSWORD, type FormErrors } from '../lib/validation';
import type { Peran, StatusAktif, User, UserQuery } from '../types';

/**
 * Kelola Pengguna (tambahan di luar FSD karena ada 3 peran).
 * SUPERADMIN mengelola semua akun; ADMIN hanya akun KASIR. Tidak ada hapus akun:
 * akun dinonaktifkan. Akun sendiri tidak bisa diubah peran/statusnya (ERR-BIZ-02).
 */
export default function PenggunaPage() {
  const { user } = useAuth();
  const { show } = useToast();
  const [q, setQ] = useState('');
  const [peran, setPeran] = useState<Peran | ''>('');
  const [status, setStatus] = useState<StatusAktif | ''>('');
  const [query, setQuery] = useState<UserQuery>({ page: 1, per_page: 15 });
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [toggling, setToggling] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);

  const users = useApiQuery(listUsers, query);
  const search = useDebouncedCallback((text: string) =>
    setQuery((c) => ({ ...c, q: text.trim() || undefined, page: 1 })),
  );
  if (!user) return null;
  const roles = manageableRoles(user.peran);

  const changeQ = (text: string) => {
    setQ(text);
    search.run(text);
  };

  // Enter: tampilkan hasil sekarang juga, tanpa menunggu jeda.
  const submitNow = (event: FormEvent) => {
    event.preventDefault();
    search.cancel();
    setQuery((c) => ({ ...c, q: q.trim() || undefined, page: 1 }));
  };

  const reset = () => {
    search.cancel();
    setQ('');
    setPeran('');
    setStatus('');
    setQuery({ page: 1, per_page: 15 });
  };

  const confirmToggle = async () => {
    if (!toggling) return;
    const target: StatusAktif = toggling.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF';
    setBusy(true);
    try {
      const res = await setUserStatus(toggling.user_id, target);
      show({ type: 'success', message: res.message || 'Status akun diperbarui.' });
      setToggling(null);
      users.reload();
    } catch (error) {
      show({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Kelola Pengguna"
        subtitle={
          user.peran === 'SUPERADMIN'
            ? 'Tambah dan atur akun pengguna'
            : 'Tambah dan atur akun dengan peran User'
        }
        actions={
          <button type="button" className={buttonPrimary} onClick={() => setEditing('new')}>
            <Icon name="plus" size={17} />
            Tambah pengguna
          </button>
        }
      />

      <form onSubmit={submitNow} className={`${filterCard} md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_auto] xl:items-end`}>
        <FormField id="q" label="Kata kunci">
          <div className="relative">
            <Icon
              name="search"
              size={17}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-muted"
            />
            <input
              id="q"
              className={`${inputClass(false)} pl-10`}
              placeholder="Nama lengkap atau email"
              maxLength={100}
              autoComplete="off"
              value={q}
              onChange={(e) => changeQ(e.target.value)}
            />
          </div>
        </FormField>
        <FormField id="peran" label="Peran">
          <select id="peran" className={inputClass(false)} value={peran}
            onChange={(e) => {
              const value = e.target.value as Peran | '';
              setPeran(value);
              setQuery((c) => ({ ...c, peran: value, page: 1 }));
            }}>
            <option value="">Semua peran</option>
            {roles.map((r) => (
              <option key={r} value={r}>
                {roleLabels[r]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="status" label="Status">
          <select id="status" className={inputClass(false)} value={status}
            onChange={(e) => {
              const value = e.target.value as StatusAktif | '';
              setStatus(value);
              setQuery((c) => ({ ...c, status: value, page: 1 }));
            }}>
            <option value="">Semua status</option>
            <option value="AKTIF">Aktif</option>
            <option value="NONAKTIF">Nonaktif</option>
          </select>
        </FormField>
        <button type="button" className={`${buttonSecondary} xl:w-40`} onClick={reset} disabled={!q && !peran && !status}>
          Hapus filter
        </button>
      </form>

      {users.error ? (
        <ErrorState error={users.error} onRetry={users.reload} />
      ) : users.isLoading && !users.data ? (
        <LoadingState />
      ) : users.data && users.data.length === 0 ? (
        <EmptyState message="Pengguna tidak ditemukan." />
      ) : users.data ? (
        <>
          <div className={`${tableWrap} ${users.isLoading ? 'opacity-60' : ''}`} aria-busy={users.isLoading}>
            <table className={tableBase}>
              <thead>
                <tr>
                  <th className={thBase}>Nama</th>
                  <th className={thBase}>Email</th>
                  <th className={thBase}>Peran</th>
                  <th className={thBase}>Status</th>
                  <th className={thBase}>Terakhir masuk</th>
                  <th className={`${thBase} w-60`}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {users.data.map((u) => {
                  const self = u.user_id.toLowerCase() === user.user_id.toLowerCase();
                  const off = u.status === 'NONAKTIF';
                  return (
                    <tr key={u.user_id} className={off ? 'bg-primary-softer/70 text-text-muted' : 'transition hover:bg-primary-softer/50'}>
                      <td className={`${tdBase} font-bold ${off ? 'text-text-muted' : 'text-text'}`}>
                        {u.nama_lengkap}
                        {self ? <span className="ml-1.5 text-xs font-bold text-primary">(Anda)</span> : null}
                      </td>
                      <td className={tdBase}>{u.email}</td>
                      <td className={tdBase}>
                        <RoleBadge peran={u.peran} />
                      </td>
                      <td className={tdBase}>
                        <StatusBadge status={u.status} />
                      </td>
                      <td className={`${tdBase} whitespace-nowrap text-text-muted`}>
                        {u.last_login_at ? formatWaktu(u.last_login_at) : 'Belum pernah'}
                      </td>
                      <td className={tdBase}>
                        <div className="flex flex-nowrap gap-1.5">
                          <button type="button" className={buttonGhost} onClick={() => setEditing(u)}>
                            <Icon name="pencil" size={14} />
                            Ubah
                          </button>
                          {!self ? (
                            <button
                              type="button"
                              className={u.status === 'AKTIF' ? buttonGhostDanger : buttonGhost}
                              onClick={() => setToggling(u)}
                            >
                              <Icon name="power" size={14} />
                              {u.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {users.meta ? <Pagination meta={users.meta} onChange={(page) => setQuery((c) => ({ ...c, page }))} /> : null}
        </>
      ) : null}

      <NoteBox icon="shield" className="mt-6">
        Akun tidak dapat dihapus, hanya dapat dinonaktifkan. Akun yang dinonaktifkan tidak dapat digunakan untuk masuk.
        Anda juga tidak dapat mengubah peran atau status akun Anda sendiri.
      </NoteBox>

      {editing ? (
        <UserFormModal
          actorPeran={user.peran}
          actorId={user.user_id}
          target={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            show({ type: 'success', message });
            setEditing(null);
            users.reload();
          }}
        />
      ) : null}

      {toggling ? (
        <ConfirmDialog
          title={toggling.status === 'AKTIF' ? 'Nonaktifkan akun?' : 'Aktifkan akun?'}
          message={
            toggling.status === 'AKTIF'
              ? `${toggling.nama_lengkap} (${toggling.email}) tidak akan dapat masuk ke sistem sampai akunnya diaktifkan kembali.`
              : `${toggling.nama_lengkap} (${toggling.email}) akan dapat masuk kembali ke sistem.`
          }
          confirmLabel={toggling.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}
          tone={toggling.status === 'AKTIF' ? 'danger' : 'primary'}
          busy={busy}
          onConfirm={confirmToggle}
          onCancel={() => setToggling(null)}
        />
      ) : null}
    </>
  );
}

type Field = 'nama_lengkap' | 'email' | 'password' | 'password_baru' | 'peran';

interface UserFormModalProps {
  actorPeran: Peran;
  actorId: string;
  target: User | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function UserFormModal({ actorPeran, actorId, target, onClose, onSaved }: UserFormModalProps) {
  const isNew = target === null;
  const self = target?.user_id.toLowerCase() === actorId.toLowerCase();
  const roles = manageableRoles(actorPeran);
  const canChangeRole = isNew ? roles.length > 1 : actorPeran === 'SUPERADMIN' && !self;

  const [nama, setNama] = useState(target?.nama_lengkap ?? '');
  const [email, setEmail] = useState(target?.email ?? '');
  const [password, setPassword] = useState('');
  const [peran, setPeran] = useState<Peran>(target?.peran ?? 'KASIR');
  const [errors, setErrors] = useState<FormErrors<Field>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const passwordField: Field = isNew ? 'password' : 'password_baru';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    const next = compact({
      nama_lengkap: checkText(nama, 'Nama Lengkap', 100),
      email: checkEmail(email),
      [passwordField]:
        isNew && !password
          ? 'Kolom Kata Sandi wajib diisi.'
          : password && !isStrongPassword(password)
            ? MSG_PASSWORD
            : undefined,
    });
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      if (isNew) {
        const res = await createUser({ nama_lengkap: nama.trim(), email: email.trim().toLowerCase(), password, peran });
        onSaved(res.message || 'Pengguna berhasil ditambahkan.');
      } else {
        const changes: { nama_lengkap?: string; email?: string; peran?: Peran; password_baru?: string } = {};
        if (nama.trim() !== target.nama_lengkap) changes.nama_lengkap = nama.trim();
        if (email.trim().toLowerCase() !== target.email) changes.email = email.trim().toLowerCase();
        if (canChangeRole && peran !== target.peran) changes.peran = peran;
        if (password) changes.password_baru = password;
        if (Object.keys(changes).length === 0) {
          setFormError('Tidak ada perubahan yang perlu disimpan.');
          return;
        }
        const res = await updateUser(target.user_id, changes);
        onSaved(res.message || 'Perubahan pengguna berhasil disimpan.');
      }
    } catch (error) {
      const fields = getFieldErrors(error);
      if (error instanceof ApiError && error.code === 'ERR-VAL-07' && !fields.email) fields.email = error.message;
      setErrors(fields);
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isNew ? 'Tambah pengguna' : 'Ubah pengguna'}
      description={isNew ? undefined : `${target.nama_lengkap} · ${roleLabels[target.peran]}`}
      onClose={onClose}
      busy={saving}
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError ? (
          <p role="alert" className="rounded-control border border-danger/30 bg-danger-bg px-4 py-3 text-sm font-bold text-danger">
            {formError}
          </p>
        ) : null}
        <FormField id="u_nama" label="Nama lengkap" error={errors.nama_lengkap} required>
          <input
            {...fieldA11y('u_nama', errors.nama_lengkap)}
            className={inputClass(Boolean(errors.nama_lengkap))}
            maxLength={100}
            value={nama}
            onChange={(e) => setNama(e.target.value)}
          />
        </FormField>
        <FormField id="u_email" label="Email" error={errors.email} required>
          <input
            {...fieldA11y('u_email', errors.email)}
            className={inputClass(Boolean(errors.email))}
            type="email"
            placeholder="nama@contoh.com"
            maxLength={100}
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>
        <FormField
          id="u_password"
          label={isNew ? 'Kata sandi' : 'Kata sandi baru (opsional)'}
          error={errors[passwordField]}
          hint={isNew ? 'Minimal 8 karakter, berisi huruf dan angka' : 'Kosongkan bila tidak ingin mengganti'}
          required={isNew}
        >
          <input
            {...fieldA11y('u_password', errors[passwordField], 'hint')}
            type="password"
            className={inputClass(Boolean(errors[passwordField]))}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormField>
        <FormField
          id="u_peran"
          label="Peran"
          error={errors.peran}
          hint={!canChangeRole && !isNew ? (self ? 'Peran akun sendiri tidak bisa diubah.' : 'Hanya Superadmin yang bisa mengubah peran.') : undefined}
        >
          <select
            {...fieldA11y('u_peran', errors.peran)}
            className={inputClass(Boolean(errors.peran))}
            value={peran}
            onChange={(e) => setPeran(e.target.value as Peran)}
            disabled={!canChangeRole}
          >
            {(canChangeRole ? roles : [peran]).map((r) => (
              <option key={r} value={r}>
                {roleLabels[r]}
              </option>
            ))}
          </select>
        </FormField>

        <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button type="button" className={buttonSecondary} onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button type="submit" className={buttonPrimary} disabled={saving}>
            {saving ? <Spinner size={16} /> : null}
            {isNew ? 'Tambah pengguna' : 'Simpan perubahan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
