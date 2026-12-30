import { useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Edit3, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatNumberDots, formatRupiah, parseDigitsOnly } from '../lib/format';
import type { AuthUser, FoodProgram } from '../types';
import { SafeImage } from './SafeImage';

interface FoodSecuritySectionProps {
  program: FoodProgram;
  user: AuthUser | null;
  token: string | null;
  onUpdated: (next: FoodProgram) => void;
}

const BUSINESS_STEPS = [
  {
    step: '01',
    title: 'Persiapan Kandang & Sanitasi',
    detail:
      'Pembangunan kandang semi-intensif berventilasi baik, saluran drainase limbah bersih, serta fasilitas pakan dan minum higienis.',
  },
  {
    step: '02',
    title: 'Pengadaan Bibit (DOC) & Karantina',
    detail:
      'Pemilihan bibit ayam kampung unggul bersertifikat dengan pencatatan jadwal vaksinasi serta masa adaptasi suhu yang terkontrol.',
  },
  {
    step: '03',
    title: 'Manajemen Pakan & Biosekuriti',
    detail:
      'Pengaturan pakan berimbang pagi/sore, pemanfaatan probiotik ramah lingkungan, dan pencatatan harian konsumsi pakan.',
  },
  {
    step: '04',
    title: 'Panen & Distribusi Warga RW 18',
    detail:
      'Penjualan daging/telur ayam sehat dengan harga terjangkau bagi warga Perum BTU Blok GA serta kerja sama usaha sekitar.',
  },
  {
    step: '05',
    title: 'Pembukuan & Bagi Hasil Transparan',
    detail:
      'Seluruh arus kas modal, biaya pakan, pendapatan panen, dan surplus usaha dilaporkan berkala pada portal RW 18.',
  },
];

export function FoodSecuritySection({
  program,
  user,
  token,
  onUpdated,
}: FoodSecuritySectionProps) {
  const isAdminRw = user?.role === 'admin_rw' && Boolean(token);
  const [editOpen, setEditOpen] = useState(false);
  const [statusLabel, setStatusLabel] = useState(program.statusLabel);
  const [title, setTitle] = useState(program.title);
  const [subtitle, setSubtitle] = useState(program.subtitle);
  const [targetPopulation, setTargetPopulation] = useState(String(program.targetPopulation));
  const [capitalInput, setCapitalInput] = useState(formatNumberDots(String(program.estimatedCapital)));
  const [costInput, setCostInput] = useState(formatNumberDots(String(program.estimatedMonthlyCost)));
  const [revenueInput, setRevenueInput] = useState(formatNumberDots(String(program.estimatedMonthlyRevenue)));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const monthlySurplus = Math.max(0, program.estimatedMonthlyRevenue - program.estimatedMonthlyCost);
  const paybackMonths =
    monthlySurplus > 0 ? Math.ceil(program.estimatedCapital / monthlySurplus) : 0;

  const cashflowChartData = useMemo(() => {
    return [
      {
        label: 'Estimasi Bulanan',
        'Biaya Operasional': program.estimatedMonthlyCost,
        'Proyeksi Pendapatan': program.estimatedMonthlyRevenue,
        'Surplus Bersih': monthlySurplus,
      },
    ];
  }, [program, monthlySurplus]);

  const openEditor = () => {
    setStatusLabel(program.statusLabel);
    setTitle(program.title);
    setSubtitle(program.subtitle);
    setTargetPopulation(String(program.targetPopulation));
    setCapitalInput(formatNumberDots(String(program.estimatedCapital)));
    setCostInput(formatNumberDots(String(program.estimatedMonthlyCost)));
    setRevenueInput(formatNumberDots(String(program.estimatedMonthlyRevenue)));
    setErrorMsg('');
    setEditOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await api.updateFoodProgram(
        {
          statusLabel: statusLabel.trim() || 'COMING SOON',
          title: title.trim(),
          subtitle: subtitle.trim(),
          targetPopulation: Number(parseDigitsOnly(targetPopulation)) || 0,
          estimatedCapital: Number(parseDigitsOnly(capitalInput)) || 0,
          estimatedMonthlyCost: Number(parseDigitsOnly(costInput)) || 0,
          estimatedMonthlyRevenue: Number(parseDigitsOnly(revenueInput)) || 0,
        },
        token,
      );
      onUpdated(res.foodProgram);
      setNotice('Informasi rencana program Ketahanan Pangan berhasil diperbarui.');
      setEditOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui program.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#9E7812] uppercase mb-1">
              Ketahanan Pangan · {program.statusLabel}
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2A56]">
              {program.title}
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
              {program.subtitle}
            </p>
          </div>
          {isAdminRw && (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded border border-[#0F2A56] text-[#0F2A56] hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              Perbarui Rencana
            </button>
          )}
        </div>

        {notice && (
          <div className="p-3.5 rounded bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Coming Soon Feature Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch border border-slate-200 rounded-lg overflow-hidden bg-white">
          <div className="lg:col-span-7 aspect-[16/9] lg:aspect-auto lg:min-h-[340px] bg-slate-100 relative overflow-hidden">
            <SafeImage
              src="/src/assets/images/food_poultry_farm_1798611135153.jpg"
              alt="Konsep kandang peternakan ayam program ketahanan pangan RW 18"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-5 p-8 flex flex-col justify-center bg-slate-50">
            <div className="text-xs font-bold tracking-[0.18em] text-[#9E7812] uppercase">
              {program.statusLabel}
            </div>
            <h2 className="font-serif text-3xl font-bold text-[#0F2A56] mt-2 leading-tight">
              Segera Hadir untuk Warga RW 18
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mt-3">
              Halaman ini sedang disiapkan untuk menayangkan laporan keuangan operasional dan hasil
              proses bisnis unit peternakan ayam secara terbuka begitu fasilitas mulai beroperasi.
            </p>
            <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-slate-500">Target Populasi</div>
                <div className="text-lg font-bold text-[#0F2A56] tabular-nums mt-0.5">
                  {program.targetPopulation} ekor
                </div>
              </div>
              <div>
                <div className="text-slate-500">Estimasi Balik Modal</div>
                <div className="text-lg font-bold text-[#0F2A56] tabular-nums mt-0.5">
                  {paybackMonths > 0 ? `± ${paybackMonths} bulan` : 'Tahap kajian'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Indicative Business Financial Figures */}
        <div>
          <h2 className="font-serif text-xl font-bold text-[#0F2A56] mb-1">
            Estimasi Keuangan Proses Bisnis Peternakan Ayam
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            Angka berikut merupakan gambaran perencanaan awal dan akan diganti dengan laporan realisasi kas saat program berjalan.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
            <div className="p-5 rounded-lg border border-slate-200 bg-white">
              <div className="text-xs text-slate-500">Estimasi Modal Awal</div>
              <div className="text-xl font-bold text-[#0F2A56] tabular-nums mt-1">
                {formatRupiah(program.estimatedCapital)}
              </div>
              <div className="text-xs text-slate-500 mt-1">Kandang, bibit, & perlengkapan</div>
            </div>
            <div className="p-5 rounded-lg border border-slate-200 bg-white">
              <div className="text-xs text-slate-500">Biaya Operasional / Bulan</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {formatRupiah(program.estimatedMonthlyCost)}
              </div>
              <div className="text-xs text-slate-500 mt-1">Pakan, vitamin, & perawatan</div>
            </div>
            <div className="p-5 rounded-lg border border-slate-200 bg-white">
              <div className="text-xs text-slate-500">Proyeksi Pendapatan / Bulan</div>
              <div className="text-xl font-bold text-emerald-700 tabular-nums mt-1">
                {formatRupiah(program.estimatedMonthlyRevenue)}
              </div>
              <div className="text-xs text-slate-500 mt-1">Penjualan hasil ternak warga</div>
            </div>
            <div className="p-5 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-xs text-slate-600">Estimasi Surplus Bersih / Bulan</div>
              <div className="text-xl font-bold text-[#9E7812] tabular-nums mt-1">
                {formatRupiah(monthlySurplus)}
              </div>
              <div className="text-xs text-slate-600 mt-1">Kontribusi kas RW 18</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 border border-slate-200 rounded-lg p-6 bg-white">
              <h3 className="text-sm font-bold text-[#0F2A56] mb-4">
                Visualisasi Rencana Arus Kas Bulanan
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashflowChartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis
                      tickFormatter={(v) => `${(Number(v) / 1000000).toFixed(1)}jt`}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      width={46}
                    />
                    <Tooltip
                      formatter={(val) => formatRupiah(Number(val))}
                      contentStyle={{ borderRadius: 6, borderColor: '#CBD5E1', fontSize: 12 }}
                    />
                    <Bar dataKey="Biaya Operasional" fill="#64748B" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Proyeksi Pendapatan" fill="#0F2A56" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Surplus Bersih" fill="#C59B27" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-7 border border-slate-200 rounded-lg p-6 bg-white">
              <h3 className="text-sm font-bold text-[#0F2A56] mb-4">
                Alur Proses Bisnis Unit Peternakan Ayam
              </h3>
              <div className="divide-y divide-slate-200">
                {BUSINESS_STEPS.map((item) => (
                  <div key={item.step} className="py-3.5 first:pt-0 last:pb-0 flex gap-4">
                    <span className="text-sm font-mono font-semibold text-[#9E7812] shrink-0">
                      {item.step}.
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                      <p className="text-xs text-slate-600 leading-relaxed mt-0.5">{item.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Admin RW Editor Modal */}
      {editOpen && isAdminRw && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-lg rounded-lg border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0F2A56] text-white">
              <h2 className="text-base font-semibold">Perbarui Rencana Ketahanan Pangan</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="w-9 h-9 flex items-center justify-center rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-800">
                  {errorMsg}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Label Status Program
                </label>
                <input
                  type="text"
                  required
                  value={statusLabel}
                  onChange={(e) => setStatusLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Judul</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Ringkasan</label>
                <textarea
                  rows={2}
                  required
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Target Populasi (ekor)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={targetPopulation}
                    onChange={(e) => setTargetPopulation(parseDigitsOnly(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Modal Awal (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={capitalInput}
                    onChange={(e) => setCapitalInput(formatNumberDots(parseDigitsOnly(e.target.value)))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Biaya / Bulan (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={costInput}
                    onChange={(e) => setCostInput(formatNumberDots(parseDigitsOnly(e.target.value)))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Pendapatan / Bulan (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={revenueInput}
                    onChange={(e) => setRevenueInput(formatNumberDots(parseDigitsOnly(e.target.value)))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded tabular-nums"
                  />
                </div>
              </div>
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
