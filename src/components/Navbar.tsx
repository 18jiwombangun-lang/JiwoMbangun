import { useState } from 'react';
import { Menu, Monitor, Smartphone, X } from 'lucide-react';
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
];

export function Navbar({
  activeSection,
  onNavigate,
  user,
  onOpenAuth,
  viewMode,
  onChangeViewMode,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isPortrait = viewMode === 'portrait';

  const handleSelect = (id: ActiveSection) => {
    onNavigate(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="h-1 bg-[#0F2A56]" aria-hidden="true" />
      <div
        className={`max-w-7xl mx-auto ${
          isPortrait ? 'px-3 h-14 gap-2' : 'px-4 sm:px-6 lg:px-8 h-16 gap-4 sm:gap-8'
        } flex items-center justify-between`}
      >
        {/* Zone 1: Logo Kota Malang + Mbois Berkelas (kiri) + Logo RW 18 + Nama RW */}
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

        {/* Zone 2: Primary navigation links (wide desktop landscape only) */}
        {!isPortrait && (
          <nav className="hidden xl:flex items-center gap-6 portrait-hide" aria-label="Navigasi utama">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2A56] rounded-sm ${
                    isActive
                      ? 'text-[#0F2A56] after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-[17px] after:h-[2px] after:bg-[#C59B27]'
                      : 'text-slate-600 hover:text-[#0F2A56]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Zone 3: Garis 3 (menu) selalu muncul di samping kiri Masuk Admin */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`inline-flex items-center justify-center ${
              isPortrait ? 'w-9 h-9' : 'w-10 h-10'
            } rounded border border-slate-200 text-[#0F2A56] hover:bg-slate-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2A56]`}
            aria-label={menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-4 h-4 sm:w-5 sm:h-5" /> : <Menu className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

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

      {/* Dropdown / drawer menu toggled by 3-line icon on all screen sizes */}
      {menuOpen && (
        <div className="border-t border-slate-200 bg-white shadow-lg">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5 portrait-menu-grid">
              {NAV_ITEMS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full text-left px-3.5 py-2.5 text-sm font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#0F2A56] text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-[#0F2A56]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-600">Mode Tampilan</span>
              <div className="inline-flex items-center gap-1 p-1 rounded bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => onChangeViewMode('landscape')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'landscape'
                      ? 'bg-white text-[#0F2A56] shadow-sm'
                      : 'text-slate-600 hover:text-[#0F2A56]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Landscape
                </button>
                <button
                  type="button"
                  onClick={() => onChangeViewMode('portrait')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'portrait'
                      ? 'bg-white text-[#0F2A56] shadow-sm'
                      : 'text-slate-600 hover:text-[#0F2A56]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Portrait
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
