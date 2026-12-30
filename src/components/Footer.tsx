import { assetUrl } from '../lib/format';
import type { ActiveSection } from '../types';

interface FooterProps {
  onNavigate: (section: ActiveSection) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const year = new Date().getFullYear();

  const handleClick = (section: ActiveSection) => {
    onNavigate(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-[#0A1D3B] text-slate-200 border-t-4 border-[#C59B27] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <img
              src={assetUrl('/assets/aistudio/Logo_Kota_Malang_color_ef751ab1.png')}
              alt="Logo Kota Malang"
              className="h-8 w-auto object-contain shrink-0"
            />
            <img
              src={assetUrl('/assets/aistudio/logo-mbois-berkelas_1_1dfe03f6.png')}
              alt="Logo Mbois Berkelas"
              className="h-7 w-auto object-contain shrink-0 bg-white/95 rounded-sm px-1 py-0.5"
            />
            <img
              src={assetUrl('/assets/aistudio/RT_-_RW_18__2021-2026__20240703_145405_bfea3401.jpg')}
              alt="Logo RW 18"
              className="h-8 w-8 object-contain rounded-sm bg-white p-0.5 shrink-0"
            />
            <span className="text-base font-bold text-white tracking-tight ml-1">
              RW 18 SEJIWO
            </span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed max-w-sm">
            Portal resmi publikasi kegiatan pembangunan, transparansi keuangan triwulan, layanan
            peminjaman aset, serta program ketahanan pangan lingkungan RW 18.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Navigasi Layanan</h3>
          <ul className="space-y-2 text-sm text-slate-300">
            {[
              { id: 'beranda' as const, label: 'Beranda Utama' },
              { id: 'publikasi' as const, label: 'Publikasi Kegiatan Pembangunan' },
              { id: 'keuangan' as const, label: 'Keuangan Pembangunan (Triwulan)' },
              { id: 'aset' as const, label: 'Peminjaman Aset & Kalender' },
              { id: 'pangan' as const, label: 'Ketahanan Pangan (Peternakan Ayam)' },
              { id: 'struktur' as const, label: 'Struktur Seksi Pembangunan' },
              { id: 'program' as const, label: 'Program Pembangunan Periode 2027-2023' },
            ].map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleClick(item.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Alamat Sekretariat</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Balai Warga RW 18 SEJIWO &ldquo;Sedulur Sejiwo Guyub Rukun&rdquo;
            <br />
            Perum BTU Blok GA, Kelurahan Madyopuro
            <br />
            Kecamatan Kedungkandang, Kota Malang
          </p>
          <p className="text-xs text-slate-400 mt-4">
            Layanan administrasi & verifikasi aset melalui pengurus RT dan Sekretariat RW 18.
          </p>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>© {year} Pengurus RW 18 SEJIWO &ldquo;Sedulur Sejiwo Guyub Rukun&rdquo;</span>
          <span>design by zigo-entertaiment</span>
        </div>
      </div>
    </footer>
  );
}
