import { assetUrl } from '../lib/format';
import type { ActiveSection, AuthUser } from '../types';

export type ViewMode = 'landscape' | 'portrait';

interface NavbarProps {
  activeSection: ActiveSection;
  onNavigate: (section: ActiveSection) => void;
  user: AuthUser | null;
  onOpenAuth: () => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
}

const NAV_ITEMS: { id: ActiveSection; label: string }[] = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'publikasi', label: 'Publikasi' },
  { id: 'keuangan', label: 'Keuangan' },
  { id: 'aset', label: 'Peminjaman Aset' },
  { id: 'pangan', label: 'Ketahanan Pangan' },
  { id: 'struktur', label: 'Struktur Seksi Pembangunan' },
  { id: 'program', label: 'Program Pembangunan Periode 2027-2023' },
];

export function Navbar({
  activeSection,
  onNavigate,
  user,
  onOpenAuth,
  viewMode,
}: NavbarProps) {
  const isPortrait = viewMode === 'portrait';

  const handleSelect = (id: ActiveSection) => {
    onNavigate(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="h-1 bg-[#0F2A56]" aria-hidden="true" />
      {/* Top Tier: Institutional Brand Logos + Admin Login */}
      <div
        className={`max-w-7xl mx-auto ${
          isPortrait ? 'px-3 h-14 gap-2' : 'px-4 sm:px-6 lg:px-8 h-16 gap-4 sm:gap-8'
        } flex items-center justify-between`}
      >
        <button
          type="button"
          onClick={() => handleSelect('beranda')}
          className="flex items-center gap-1.5 sm:gap-2 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2A56] rounded min-w-0"
        >
          <img
            src={assetUrl('/assets/aistudio/Logo_Kota_Malang_color_ef751ab1.png')}
            alt="Logo Kota Malang"
            className={`${isPortrait ? 'h-6' : 'h-8 sm:h-9'} w-auto object-contain shrink-0`}
          />
          <img
            src={assetUrl('/assets/aistudio/logo-mbois-berkelas_1_1dfe03f6.png')}
            alt="Logo Mbois Berkelas"
            className={`${isPortrait ? 'h-9' : 'h-12 sm:h-14'} w-auto object-contain shrink-0`}
          />
          {!isPortrait && (
            <span className="h-6 w-px bg-slate-200 shrink-0 hidden sm:inline-block" aria-hidden="true" />
          )}
          <img
            src={assetUrl('/assets/aistudio/RT_-_RW_18__2021-2026__20240703_145405_bfea3401.jpg')}
            alt="Logo RW 18"
            className={`${isPortrait ? 'h-6 w-6' : 'h-8 sm:h-9 w-8 sm:w-9'} object-contain rounded-sm shrink-0 bg-white`}
          />
          <span
            className={`${
              isPortrait ? 'text-xs' : 'text-sm sm:text-base lg:text-lg'
            } font-bold tracking-tight text-[#0F2A56] whitespace-nowrap shrink-0`}
          >
            RW 18 SEJIWO
          </span>
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenAuth}
            className={`inline-flex items-center justify-center ${
              isPortrait ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 sm:px-4 py-2 text-xs sm:text-sm'
            } font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F2A56]`}
          >
            {user
              ? user.role === 'admin_rw'
                ? isPortrait
                  ? 'Admin RW'
                  : 'Panel Admin RW'
                : `Akun ${user.rtLabel || 'RT'}`
              : isPortrait
                ? 'Masuk'
                : 'Masuk Admin'}
          </button>
        </div>
      </div>

      {/* Second Tier: All 7 primary menus aligned together across desktop, mobile, and Portrait */}
      <nav
        className="border-t border-slate-200 bg-slate-50/95"
        aria-label="Navigasi utama"
      >
        <div
          className={`max-w-7xl mx-auto ${
            isPortrait ? 'px-2.5 py-2 gap-1.5' : 'px-4 sm:px-6 lg:px-8 py-2 gap-2 lg:gap-1'
          } flex flex-wrap items-center`}
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`${
                  isPortrait
                    ? 'px-2.5 py-1.5 text-[11px]'
                    : 'px-3 py-1.5 text-xs lg:text-[13px]'
                } font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2A56] ${
                  isActive
                    ? 'bg-[#0F2A56] text-white'
                    : 'text-slate-700 hover:bg-slate-200/70 hover:text-[#0F2A56]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
