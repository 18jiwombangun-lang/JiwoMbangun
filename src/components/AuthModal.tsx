import { useEffect, useState, type FormEvent } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  CloudDownload,
  CloudUpload,
  Eye,
  EyeOff,
  LogOut,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  ADMIN_RW_GOOGLE_EMAIL,
  auth,
  fetchPortalFromFirestore,
  pushSnapshotToFirestore,
  signInAdminGoogle,
  signOutGoogle,
} from '../lib/firebase';
import { RT_LABELS, type AuthUser, type PortalSnapshot, type RtAccountSummary } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: AuthUser | null;
  token: string | null;
  needsSetup: boolean;
  snapshot: PortalSnapshot;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onLogout: () => void;
  onSnapshotReplaced?: (snapshot: PortalSnapshot) => void;
}

export function AuthModal({
  isOpen,
  onClose,
  user,
  token,
  needsSetup,
  snapshot,
  onAuthSuccess,
  onLogout,
  onSnapshotReplaced,
}: AuthModalProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('Admin RW 18');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showRtPasswords, setShowRtPasswords] = useState(false);

  // Admin RW: 9 RT accounts management (RT 01 - RT 09)
  const [rtAccounts, setRtAccounts] = useState<RtAccountSummary[]>([]);
  const [rtDrafts, setRtDrafts] = useState<Record<string, { username: string; password: string }>>(() =>
    Object.fromEntries(RT_LABELS.map((label) => [label, { username: '', password: '' }])),
  );
  const [syncLoading, setSyncLoading] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(auth.currentUser?.email || null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setGoogleEmail(fbUser?.email || null);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setError('');
      setNotice('');
      return;
    }
    if (user?.role === 'admin_rw' && token) {
      api
        .getRtAccounts(token)
        .then((res) => {
          setRtAccounts(res.accounts);
          setRtDrafts(
            Object.fromEntries(
              RT_LABELS.map((label) => {
                const existing = res.accounts.find((a) => a.rtLabel === label);
                return [label, { username: existing?.username || '', password: '' }];
              }),
            ),
          );
        })
        .catch(() => setRtAccounts([]));
    }
  }, [isOpen, user, token]);

  if (!isOpen) return null;

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api.setupAdminRw({
        username: username.trim(),
        password,
        displayName: displayName.trim() || 'Admin RW 18',
      });
      setPassword('');
      onAuthSuccess(res.token, res.user);
      setNotice('Akun Admin RW berhasil dibuat dan langsung aktif.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun Admin RW.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api.login({ username: username.trim(), password });
      setPassword('');
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  };

  const handleDraftChange = (rtLabel: string, field: 'username' | 'password', value: string) => {
    setRtDrafts((prev) => ({
      ...prev,
      [rtLabel]: {
        ...(prev[rtLabel] || { username: '', password: '' }),
        [field]: value,
      },
    }));
  };

  const handleSaveAllRt = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError('');
    setNotice('');

    const payload: Array<{ username: string; password: string; rtLabel: string }> = [];
    for (const label of RT_LABELS) {
      const draft = rtDrafts[label];
      if (!draft) continue;
      const u = draft.username.trim();
      const p = draft.password;
      if (!p) continue; // Only save rows where admin explicitly set/updated a password
      if (u.length < 3) {
        setError(`Nama akun untuk ${label} minimal 3 karakter.`);
        return;
      }
      if (p.length < 6) {
        setError(`Password untuk ${label} minimal 6 karakter.`);
        return;
      }
      payload.push({ rtLabel: label, username: u, password: p });
    }

    if (payload.length === 0) {
      setError('Isi username dan password (minimal 6 karakter) pada minimal satu baris RT yang ingin disimpan atau diubah.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.saveRtAccountsBatch(payload, token);
      setRtAccounts(res.accounts);
      setRtDrafts(
        Object.fromEntries(
          RT_LABELS.map((label) => {
            const existing = res.accounts.find((a) => a.rtLabel === label);
            return [label, { username: existing?.username || '', password: '' }];
          }),
        ),
      );
      setNotice(`Berhasil menyimpan ${res.savedCount} akun Admin RT (${res.accounts.length}/9 aktif).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan akun Admin RT.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRt = async (id: string, label: string) => {
    if (!token) return;
    setError('');
    setNotice('');
    try {
      await api.deleteRtAccount(id, token);
      setRtAccounts((prev) => prev.filter((a) => a.id !== id));
      setRtDrafts((prev) => ({
        ...prev,
        [label]: { username: '', password: '' },
      }));
      setNotice(`Akun ${label} telah dihapus.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus akun RT.');
    }
  };

  const handleFirestoreSync = async () => {
    setError('');
    setNotice('');
    setSyncLoading(true);
    try {
      if (!auth.currentUser) {
        const cred = await signInAdminGoogle();
        setGoogleEmail(cred.user.email || null);
      }
      const result = await pushSnapshotToFirestore(snapshot);
      const extra =
        result.skippedLargePhotos > 0
          ? ` (${result.skippedLargePhotos} foto berukuran terlalu besar dilewati — gunakan link foto atau perkecil ukuran.)`
          : '';
      setNotice(
        `Sinkronisasi berhasil: ${result.writtenCount} data dipublikasikan ke semua perangkat${result.deletedCount > 0 ? `, ${result.deletedCount} data lama dihapus` : ''}.${extra}`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `Gagal publikasi ke Cloud: ${err.message}`
          : 'Gagal sinkronisasi ke Firestore. Pastikan login dengan akun Google Admin RW.',
      );
    } finally {
      setSyncLoading(false);
    }
  };

  const handleFirestorePull = async () => {
    setError('');
    setNotice('');
    setSyncLoading(true);
    try {
      const cloudData = await fetchPortalFromFirestore();
      if (!cloudData) {
        setNotice('Belum ada data tersimpan di Cloud Firestore. Tekan "Publikasikan ke Cloud" terlebih dahulu.');
        return;
      }
      onSnapshotReplaced?.(cloudData);
      setNotice(
        `Data terbaru berhasil ditarik dari Cloud (${cloudData.publications.length} publikasi, ${cloudData.financeEntries.length} catatan keuangan, ${cloudData.assetLoans.length} jadwal aset).`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `Gagal menarik data dari Cloud: ${err.message}`
          : 'Gagal membaca data terbaru dari Cloud Firestore.',
      );
    } finally {
      setSyncLoading(false);
    }
  };

  const handleLogoutClick = async () => {
    await onLogout();
    if (auth.currentUser) {
      await signOutGoogle().catch(() => {});
      setGoogleEmail(null);
    }
    setUsername('');
    setPassword('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className={`bg-white w-full ${
          user?.role === 'admin_rw' ? 'max-w-2xl' : 'max-w-lg'
        } max-h-[90vh] overflow-y-auto rounded-lg border border-slate-200 shadow-xl`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-[#0F2A56] text-white">
          <div>
            <h2 id="auth-modal-title" className="text-base font-semibold">
              {user
                ? user.role === 'admin_rw'
                  ? 'Panel Pengaturan Admin RW 18'
                  : 'Informasi Akun Admin RT'
                : needsSetup
                  ? 'Pengaturan Awal Akun Admin RW'
                  : 'Masuk Portal Admin RW / RT'}
            </h2>
            <p className="text-xs text-slate-200 mt-0.5">
              Login menggunakan Nama Akun dan Password (tanpa email)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Tutup jendela"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
              {notice}
            </div>
          )}

          {/* Signed-in view */}
          {user && (
            <div className="space-y-6">
              <div className="p-4 rounded bg-slate-50 border border-slate-200 flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">Sedang masuk sebagai</div>
                  <div className="text-base font-semibold text-[#0F2A56] mt-0.5">
                    {user.displayName}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Nama akun: <span className="font-mono font-medium">{user.username}</span>
                    <span className="mx-2 text-slate-300">·</span>
                    Peran: {user.role === 'admin_rw' ? 'Admin RW (Akses Penuh)' : 'Admin RT (Input Peminjaman Aset)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogoutClick}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded border border-slate-300 text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>

              {user.role === 'admin_rw' && (
                <>
                  {/* Manage 9 Admin RT Accounts (RT 01 - RT 09) */}
                  <div className="border-t border-slate-200 pt-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Kelola 9 Akun Admin RT (RT 01 – RT 09)
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Isi nama akun dan password (tanpa email) lalu tekan simpan. Kosongkan kolom password untuk akun yang tidak ingin diubah.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#0F2A56] tabular-nums whitespace-nowrap shrink-0">
                        {rtAccounts.length} / 9 aktif
                      </span>
                    </div>

                    <form onSubmit={handleSaveAllRt} className="space-y-3">
                      <div className="border border-slate-200 rounded overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <tr>
                              <th className="px-3 py-2.5 whitespace-nowrap">Unit</th>
                              <th className="px-3 py-2.5">Username</th>
                              <th className="px-3 py-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span>Password (min. 6)</span>
                                  <button
                                    type="button"
                                    onClick={() => setShowRtPasswords((prev) => !prev)}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F2A56] hover:underline cursor-pointer"
                                  >
                                    {showRtPasswords ? (
                                      <>
                                        <EyeOff className="w-3.5 h-3.5" />
                                        Sembunyikan
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="w-3.5 h-3.5" />
                                        Lihat
                                      </>
                                    )}
                                  </button>
                                </div>
                              </th>
                              <th className="px-3 py-2.5 text-right whitespace-nowrap">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {RT_LABELS.map((label) => {
                              const existing = rtAccounts.find((a) => a.rtLabel === label);
                              const draft = rtDrafts[label] || { username: '', password: '' };
                              return (
                                <tr key={label} className="hover:bg-slate-50/60">
                                  <td className="px-3 py-2 font-semibold text-[#0F2A56] whitespace-nowrap">
                                    {label}
                                  </td>
                                  <td className="px-3 py-2 min-w-[140px]">
                                    <input
                                      type="text"
                                      placeholder={`mis. admin_${label.toLowerCase().replace(' ', '')}`}
                                      value={draft.username}
                                      onChange={(e) => handleDraftChange(label, 'username', e.target.value)}
                                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                                    />
                                  </td>
                                  <td className="px-3 py-2 min-w-[140px]">
                                    <input
                                      type={showRtPasswords ? 'text' : 'password'}
                                      placeholder={existing ? 'Isi untuk ganti password' : 'Minimal 6 karakter'}
                                      value={draft.password}
                                      onChange={(e) => handleDraftChange(label, 'password', e.target.value)}
                                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                                    />
                                  </td>
                                  <td className="px-3 py-2 text-right whitespace-nowrap">
                                    {existing ? (
                                      <div className="inline-flex items-center gap-2">
                                        <span className="text-emerald-700 font-semibold">Aktif</span>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteRt(existing.id, label)}
                                          className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                          aria-label={`Hapus akun ${label}`}
                                          title={`Hapus akun ${label}`}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">Belum diatur</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex items-center justify-end">
                        <button
                          type="submit"
                          disabled={loading}
                          className="inline-flex items-center justify-center gap-2 py-2 px-4 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] disabled:opacity-60 cursor-pointer"
                        >
                          <Save className="w-4 h-4" />
                          {loading ? 'Menyimpan...' : 'Simpan Akun RT yang Diisi'}
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Cross-Device Cloud Firestore Sync */}
                  <div className="border-t border-slate-200 pt-5 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#0F2A56] mt-0.5 shrink-0" />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Sinkronisasi Lintas Perangkat (Cloud Firestore)
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                          Tautkan akun Google Admin RW (<strong>{ADMIN_RW_GOOGLE_EMAIL}</strong>) agar
                          setiap publikasi, laporan keuangan, jadwal aset, dan program pangan tampil
                          sama di semua HP &amp; laptop warga. Setelah terhubung, setiap perubahan
                          akan otomatis disinkronkan ke Cloud.
                          {googleEmail ? ` Terhubung: ${googleEmail}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleFirestoreSync}
                        disabled={syncLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] disabled:opacity-60 cursor-pointer"
                      >
                        <CloudUpload className="w-4 h-4" />
                        {syncLoading ? 'Menyinkronkan...' : 'Publikasikan ke Cloud'}
                      </button>
                      <button
                        type="button"
                        onClick={handleFirestorePull}
                        disabled={syncLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded border border-[#0F2A56] text-[#0F2A56] hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                      >
                        <CloudDownload className="w-4 h-4" />
                        Tarik Data Terbaru
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* First-Run Setup Form */}
          {!user && needsSetup && (
            <form onSubmit={handleSetup} className="space-y-4">
              <div className="p-3.5 rounded bg-[#FAF3DC] border border-[#E6D49A] text-xs text-slate-800 leading-relaxed">
                Ini adalah penggunaan pertama portal. Silakan buat <strong>Nama Akun</strong> dan{' '}
                <strong>Password</strong> Admin RW 18 (tanpa email). Setelah dibuat, halaman ini
                akan otomatis beralih menjadi formulir login.
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nama Tampilan
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nama Akun Admin RW
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  autoComplete="username"
                  placeholder="Contoh: adminrw18"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Password (minimal 6 karakter)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Masukkan password yang aman"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Menyimpan...' : 'Buat Akun Admin RW & Masuk'}
              </button>
            </form>
          )}

          {/* Standard Login Form */}
          {!user && !needsSetup && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nama Akun
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="Masukkan nama akun RW atau RT"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Masukkan password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Memverifikasi...' : 'Masuk'}
              </button>
              <p className="text-xs text-slate-500 leading-relaxed">
                <strong>Admin RW</strong> dapat mengedit publikasi, keuangan pembangunan, dan
                menyetujui peminjaman aset serta mengatur 9 akun RT (<strong>RT 01 – RT 09</strong>).
                Demi keamanan, password yang telah disimpan terenkripsi dan tidak dapat ditampilkan kembali.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
