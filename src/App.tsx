import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, Megaphone, Monitor, Smartphone, Sprout, Wallet } from 'lucide-react';
import { AssetLoanSection } from './components/AssetLoanSection';
import { AuthModal } from './components/AuthModal';
import { FinanceSection } from './components/FinanceSection';
import { FoodSecuritySection } from './components/FoodSecuritySection';
import { Footer } from './components/Footer';
import { Navbar, type ViewMode } from './components/Navbar';
import {
  ProgramPembangunanSection,
  StrukturPembangunanSection,
} from './components/OrganizationSection';
import { PublicationsSection } from './components/PublicationsSection';
import { api } from './lib/api';
import {
  fetchPortalFromFirestore,
  isVerifiedAdminGoogleSignedIn,
  pushSnapshotToFirestore,
  testConnection,
} from './lib/firebase';
import { assetUrl, formatDateIndo, formatRupiah } from './lib/format';
import { staticApi } from './lib/staticStore';
import type { ActiveSection, AuthUser, PortalSnapshot } from './types';

const EMPTY_SNAPSHOT: PortalSnapshot = {
  publications: [],
  financeEntries: [],
  assetLoans: [],
  foodProgram: {
    statusLabel: 'COMING SOON',
    title: 'Program Ketahanan Pangan: Peternakan Ayam RW 18',
    subtitle:
      'Inisiatif kemandirian pangan berbasis lingkungan Perum BTU Blok GA untuk memperkuat ketersediaan protein warga serta menghasilkan kas produktif berkelanjutan.',
    targetPopulation: 250,
    estimatedCapital: 35000000,
    estimatedMonthlyCost: 6250000,
    estimatedMonthlyRevenue: 9400000,
    updatedAt: '',
  },
  nextSequenceNo: 1,
};

const SESSION_TOKEN_KEY = 'rw18_session_token_v1';

function readSavedToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveSessionToken(nextToken: string | null): void {
  try {
    if (nextToken) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, nextToken);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('beranda');
  const [snapshot, setSnapshot] = useState<PortalSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Keep opaque session token in React state + tab-scoped sessionStorage so refresh stays logged in
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = window.localStorage.getItem('rw18_view_mode');
      return saved === 'portrait' ? 'portrait' : 'landscape';
    } catch {
      return 'landscape';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-view-mode', viewMode);
    try {
      window.localStorage.setItem('rw18_view_mode', viewMode);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [viewMode]);

  const autoSyncIfCloudConnected = useCallback((nextSnapshot: PortalSnapshot) => {
    if (isVerifiedAdminGoogleSignedIn()) {
      pushSnapshotToFirestore(nextSnapshot).catch(() => {
        // Manual sync button in Admin RW panel surfaces any error details
      });
    }
  }, []);

  const updateSnapshotAndSync = useCallback(
    (updater: (prev: PortalSnapshot) => PortalSnapshot) => {
      setSnapshot((prev) => {
        const next = updater(prev);
        autoSyncIfCloudConnected(next);
        return next;
      });
    },
    [autoSyncIfCloudConnected],
  );

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const savedToken = readSavedToken();
      const [portalData, authStatus] = await Promise.all([
        api.getPortal(),
        api.getAuthStatus(savedToken),
      ]);
      setSnapshot(portalData);
      setNeedsSetup(authStatus.needsSetup);
      if (savedToken && authStatus.user) {
        setToken(savedToken);
        setUser(authStatus.user);
      } else if (savedToken && !authStatus.user) {
        saveSessionToken(null);
      }

      // In GitHub Pages / static mode, load live shared records from Cloud Firestore
      if (api.isStaticMode()) {
        const cloudData = await fetchPortalFromFirestore();
        if (cloudData) {
          staticApi.replaceSnapshot(cloudData);
          setSnapshot(cloudData);
        }
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Gagal memuat data portal RW 18.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
    testConnection().catch(() => {});
  }, [loadInitialData]);

  const handleAuthSuccess = (nextToken: string, nextUser: AuthUser) => {
    saveSessionToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setNeedsSetup(false);
  };

  const handleLogout = async () => {
    await api.logout(token).catch(() => {});
    saveSessionToken(null);
    setToken(null);
    setUser(null);
  };

  const kpis = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const entriesYear = snapshot.financeEntries.filter((e) => e.year === currentYear);
    const totalIn = entriesYear
      .filter((e) => e.type === 'pemasukan')
      .reduce((acc, e) => acc + e.amount, 0);
    const totalOut = entriesYear
      .filter((e) => e.type === 'pengeluaran')
      .reduce((acc, e) => acc + e.amount, 0);
    const approvedLoans = snapshot.assetLoans.filter((l) => l.status === 'approved').length;
    const pendingLoans = snapshot.assetLoans.filter((l) => l.status === 'pending').length;

    return {
      pubCount: snapshot.publications.length,
      netBalance: totalIn - totalOut,
      approvedLoans,
      pendingLoans,
      currentYear,
    };
  }, [snapshot]);

  const announcements = useMemo(
    () =>
      snapshot.publications
        .filter((p) => p.category === 'Pengumuman')
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [snapshot.publications],
  );

  return (
    <div id="portal-shell" className="min-h-screen flex flex-col bg-white text-slate-900">
      <Navbar
        activeSection={activeSection}
        onNavigate={setActiveSection}
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
      />

      {/* Bar Mode Tampilan (Landscape / Portrait) - tampil di semua halaman */}
      <div className="bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-3">
          <span className="text-[11px] sm:text-xs text-slate-600 truncate">
            {viewMode === 'portrait'
              ? 'Tampilan: Portrait (Vertikal)'
              : 'Tampilan: Landscape (Melebar)'}
          </span>
          <div
            className="inline-flex items-center gap-0.5 p-0.5 rounded bg-slate-200/80 shrink-0"
            role="group"
            aria-label="Pilih mode tampilan website"
          >
            <button
              type="button"
              onClick={() => setViewMode('landscape')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'landscape'
                  ? 'bg-white text-[#0F2A56] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F2A56]'
              }`}
              aria-pressed={viewMode === 'landscape'}
            >
              <Monitor className="w-3.5 h-3.5" />
              Landscape
            </button>
            <button
              type="button"
              onClick={() => setViewMode('portrait')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'portrait'
                  ? 'bg-white text-[#0F2A56] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F2A56]'
              }`}
              aria-pressed={viewMode === 'portrait'}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Portrait
            </button>
          </div>
        </div>
      </div>

      <main className="flex-1">
        {loadError && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <div className="p-4 rounded bg-red-50 border border-red-200 text-sm text-red-800 flex items-center justify-between gap-4">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={loadInitialData}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-red-700 text-white hover:bg-red-800 cursor-pointer shrink-0"
              >
                Muat Ulang
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center text-sm text-slate-500">
            Memuat data Portal Resmi RW 18 SEJIWO "Sedulur Sejiwo Guyub Rukun"...
          </div>
        ) : (
          <>
            {activeSection === 'beranda' && (
              <>
                {/* Institutional Hero Section with Uploaded Background Artwork */}
                <section className="relative bg-[#0F2A56] text-white border-b-4 border-[#C59B27] overflow-hidden">
                  <img
                    src={assetUrl('/assets/aistudio/image_cce9ffb3_c1021170.jpg')}
                    alt="Suasana gotong royong warga RW 18 SEJIWO"
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-r from-[#0A1D3B]/92 via-[#0F2A56]/78 to-[#0F2A56]/35"
                    aria-hidden="true"
                  />
                  <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 portrait-hero-pad">
                    <div className="max-w-4xl flex flex-col justify-center">
                      <p className="text-xs font-semibold tracking-[0.14em] text-[#E8C96B] uppercase mb-3">
                        Portal Resmi Rukun Warga 18
                      </p>
                      <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] font-bold leading-[1.08] text-white tracking-tight portrait-hero-title">
                        SEJIWO
                      </h1>
                      <p className="font-serif italic text-lg sm:text-2xl text-[#F5DE93] mt-2">
                        &ldquo;Sedulur Sejiwo Guyub Rukun&rdquo;
                      </p>
                      <p className="text-sm sm:text-base text-slate-100 leading-relaxed mt-5 max-w-xl">
                        Pusat informasi publikasi kegiatan pembangunan, transparansi keuangan
                        triwulan, jadwal peminjaman aset warga, dan program ketahanan pangan di
                        Perum BTU Blok GA, Kelurahan Madyopuro, Kecamatan Kedungkandang, Kota Malang.
                      </p>
                      <div className="mt-8 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveSection('publikasi')}
                          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded bg-[#C59B27] text-[#0A1D3B] hover:bg-[#D4AD39] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Lihat Publikasi Kegiatan
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSection('aset')}
                          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded border border-white/50 bg-[#0A1D3B]/45 text-white hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Cek Jadwal Peminjaman Aset
                        </button>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Publikasi Khusus Pengumuman */}
                <div className="bg-[#FAF3DC]/65 border-b border-[#E6D49A]">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs sm:text-sm">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                      <Megaphone className="w-4 h-4 text-[#9E7812] shrink-0 mt-0.5 sm:mt-0" />
                      <span className="font-bold tracking-wide text-[#0F2A56] uppercase shrink-0">
                        Pengumuman:
                      </span>
                      {announcements.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setActiveSection('publikasi')}
                          className="text-left text-slate-800 hover:text-[#0F2A56] font-medium hover:underline truncate cursor-pointer min-w-0"
                        >
                          {announcements[0].title}
                          <span className="text-slate-500 font-normal ml-2">
                            ({formatDateIndo(announcements[0].date)})
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-700">
                          Belum ada pengumuman terbaru dari Pengurus RW 18.
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection('publikasi')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2A56] hover:text-[#9E7812] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {announcements.length > 1
                        ? `Lihat ${announcements.length} Pengumuman`
                        : 'Buka Pengumuman'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 4-Column Quick Access & Key Figures Strip (Compact) */}
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 portrait-kpi-grid">
                    <button
                      type="button"
                      onClick={() => setActiveSection('publikasi')}
                      className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:border-[#0F2A56] transition-colors cursor-pointer flex items-center gap-3 min-w-0"
                    >
                      <BookOpen className="w-4 h-4 text-[#0F2A56] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-slate-500 leading-tight">
                          Publikasi Kegiatan
                        </div>
                        <div className="text-sm sm:text-base font-bold text-[#0F2A56] tabular-nums leading-snug">
                          {kpis.pubCount} Berita
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSection('keuangan')}
                      className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:border-[#0F2A56] transition-colors cursor-pointer flex items-center gap-3 min-w-0"
                    >
                      <Wallet className="w-4 h-4 text-[#0F2A56] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-slate-500 leading-tight">
                          Saldo Kas {kpis.currentYear}
                        </div>
                        <div className="text-sm sm:text-base font-bold text-[#0F2A56] tabular-nums leading-snug truncate">
                          {formatRupiah(kpis.netBalance)}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSection('aset')}
                      className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:border-[#0F2A56] transition-colors cursor-pointer flex items-center gap-3 min-w-0"
                    >
                      <CalendarDays className="w-4 h-4 text-[#0F2A56] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-slate-500 leading-tight">
                          Peminjaman Aset
                        </div>
                        <div className="text-sm sm:text-base font-bold text-[#0F2A56] tabular-nums leading-snug">
                          {kpis.approvedLoans} Disetujui
                          <span className="text-[11px] font-normal text-slate-500 ml-1">
                            ({kpis.pendingLoans} tunggu)
                          </span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSection('pangan')}
                      className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:border-[#0F2A56] transition-colors cursor-pointer flex items-center gap-3 min-w-0"
                    >
                      <Sprout className="w-4 h-4 text-[#9E7812] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-slate-500 leading-tight">
                          Ketahanan Pangan
                        </div>
                        <div className="text-sm sm:text-base font-bold text-[#9E7812] leading-snug">
                          {snapshot.foodProgram.statusLabel}
                        </div>
                      </div>
                    </button>
                  </div>
                </section>

                {/* Primary Dashboard Content: Publikasi Kegiatan Pembangunan */}
                <PublicationsSection
                  publications={snapshot.publications}
                  user={user}
                  token={token}
                  isHomePreview
                  onSeeAll={() => setActiveSection('publikasi')}
                  onUpdated={(next) =>
                    updateSnapshotAndSync((prev) => ({ ...prev, publications: next }))
                  }
                />
              </>
            )}

            {activeSection === 'publikasi' && (
              <PublicationsSection
                publications={snapshot.publications}
                user={user}
                token={token}
                onUpdated={(next) =>
                  updateSnapshotAndSync((prev) => ({ ...prev, publications: next }))
                }
              />
            )}

            {activeSection === 'keuangan' && (
              <FinanceSection
                entries={snapshot.financeEntries}
                user={user}
                token={token}
                onUpdated={(next) =>
                  updateSnapshotAndSync((prev) => ({ ...prev, financeEntries: next }))
                }
              />
            )}

            {activeSection === 'aset' && (
              <AssetLoanSection
                loans={snapshot.assetLoans}
                nextSequenceNo={snapshot.nextSequenceNo}
                user={user}
                token={token}
                onOpenAuth={() => setAuthModalOpen(true)}
                onLoanDataChanged={({
                  loans,
                  nextSequenceNo,
                  financeEntryAdded,
                  removedLoanFinanceRef,
                }) => {
                  updateSnapshotAndSync((prev) => {
                    let nextFinance = prev.financeEntries;
                    if (removedLoanFinanceRef) {
                      nextFinance = nextFinance.filter(
                        (f) => f.sourceRef !== removedLoanFinanceRef,
                      );
                    }
                    if (financeEntryAdded) {
                      const exists = nextFinance.some((f) => f.id === financeEntryAdded.id);
                      if (!exists) {
                        nextFinance = [...nextFinance, financeEntryAdded];
                      }
                    }
                    return {
                      ...prev,
                      assetLoans: loans,
                      nextSequenceNo: nextSequenceNo ?? prev.nextSequenceNo,
                      financeEntries: nextFinance,
                    };
                  });
                }}
              />
            )}

            {activeSection === 'pangan' && (
              <FoodSecuritySection
                program={snapshot.foodProgram}
                user={user}
                token={token}
                onUpdated={(next) =>
                  updateSnapshotAndSync((prev) => ({ ...prev, foodProgram: next }))
                }
              />
            )}

            {activeSection === 'struktur' && <StrukturPembangunanSection user={user} />}

            {activeSection === 'program' && <ProgramPembangunanSection user={user} />}
          </>
        )}
      </main>

      <Footer onNavigate={setActiveSection} />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        user={user}
        token={token}
        needsSetup={needsSetup}
        snapshot={snapshot}
        onAuthSuccess={handleAuthSuccess}
        onLogout={handleLogout}
        onSnapshotReplaced={(cloudData) => {
          staticApi.replaceSnapshot(cloudData);
          setSnapshot(cloudData);
        }}
      />
    </div>
  );
}
