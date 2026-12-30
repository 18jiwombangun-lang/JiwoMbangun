import { useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Edit3, FileDown, Plus, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  calculateDonationSplit,
  formatDateIndo,
  formatNumberDots,
  formatRupiah,
  getMonthName,
  getQuarterLabel,
  getQuarterMonths,
  parseDigitsOnly,
} from '../lib/format';
import { exportFinanceReportPdf } from '../lib/pdf';
import type { AuthUser, FinanceEntry, FinanceType } from '../types';

interface FinanceSectionProps {
  entries: FinanceEntry[];
  user: AuthUser | null;
  token: string | null;
  onUpdated: (next: FinanceEntry[]) => void;
}

const DEFAULT_CATEGORIES = [
  'Iuran Pembangunan RT',
  'Swadaya Warga',
  'Donasi Perawatan Aset',
  'Infrastruktur Jalan',
  'Infrastruktur Drainase',
  'Penerangan Jalan',
  'Pemeliharaan Balai Warga',
  'Inventaris Aset RW',
  'Operasional & Kebersihan',
  'Saldo Awal & Kas',
];

export function FinanceSection({ entries, user, token, onUpdated }: FinanceSectionProps) {
  const isAdminRw = user?.role === 'admin_rw' && Boolean(token);
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(entries.map((e) => e.year)));
    const currentYear = new Date().getFullYear();
    if (!years.includes(currentYear)) years.push(currentYear);
    return years.sort((a, b) => b - a);
  }, [entries]);

  const [selectedYear, setSelectedYear] = useState<number>(availableYears[0] || new Date().getFullYear());
  const [quarterFilter, setQuarterFilter] = useState<'all' | number>('all');

  // Editor state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [type, setType] = useState<FinanceType>('pemasukan');
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const yearEntries = useMemo(
    () => entries.filter((e) => e.year === selectedYear),
    [entries, selectedYear],
  );

  const filteredEntries = useMemo(() => {
    const list =
      quarterFilter === 'all'
        ? yearEntries
        : yearEntries.filter((e) => e.quarter === quarterFilter);
    return [...list].sort((a, b) => a.date.localeCompare(b.date));
  }, [yearEntries, quarterFilter]);

  const summary = useMemo(() => {
    const income = filteredEntries
      .filter((e) => e.type === 'pemasukan')
      .reduce((acc, e) => acc + e.amount, 0);
    const expense = filteredEntries
      .filter((e) => e.type === 'pengeluaran')
      .reduce((acc, e) => acc + e.amount, 0);
    const donations = filteredEntries
      .filter((e) => e.type === 'pemasukan' && e.category === 'Donasi Perawatan Aset')
      .reduce((acc, e) => acc + e.amount, 0);
    return {
      income,
      expense,
      balance: income - expense,
      donationSplit: calculateDonationSplit(donations),
    };
  }, [filteredEntries]);

  const quarterlyChartData = useMemo(() => {
    return [1, 2, 3, 4].map((q) => {
      const qRows = yearEntries.filter((e) => e.quarter === q);
      const pemasukan = qRows
        .filter((e) => e.type === 'pemasukan')
        .reduce((acc, e) => acc + e.amount, 0);
      const pengeluaran = qRows
        .filter((e) => e.type === 'pengeluaran')
        .reduce((acc, e) => acc + e.amount, 0);
      return {
        name: `Triwulan ${q}`,
        Pemasukan: pemasukan,
        Pengeluaran: pengeluaran,
      };
    });
  }, [yearEntries]);

  const visibleQuarters = quarterFilter === 'all' ? [1, 2, 3, 4] : [quarterFilter];

  const openCreateModal = () => {
    setEditingId(null);
    setDate(new Date().toISOString().slice(0, 10));
    setType('pemasukan');
    setCategory(DEFAULT_CATEGORIES[0]);
    setDescription('');
    setAmountInput('');
    setReferenceNo('');
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEditModal = (entry: FinanceEntry) => {
    setEditingId(entry.id);
    setDate(entry.date);
    setType(entry.type);
    setCategory(entry.category);
    setDescription(entry.description);
    setAmountInput(formatNumberDots(String(entry.amount)));
    setReferenceNo(entry.referenceNo || '');
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const numericAmount = Number(parseDigitsOnly(amountInput));
    if (!numericAmount || numericAmount <= 0) {
      setErrorMsg('Nominal harus lebih besar dari 0.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    setNotice('');
    try {
      const payload = {
        date,
        type,
        category: category.trim(),
        description: description.trim(),
        amount: numericAmount,
        referenceNo: referenceNo.trim(),
      };
      if (editingId) {
        const res = await api.updateFinanceEntry(editingId, payload, token);
        onUpdated(entries.map((item) => (item.id === res.entry.id ? res.entry : item)));
        setNotice('Catatan keuangan berhasil diperbarui.');
      } else {
        const res = await api.createFinanceEntry(payload, token);
        onUpdated([...entries, res.entry]);
        setSelectedYear(res.entry.year);
        setNotice('Transaksi pembukuan baru berhasil ditambahkan.');
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: FinanceEntry) => {
    if (!token) return;
    setNotice('');
    setErrorMsg('');
    try {
      await api.deleteFinanceEntry(entry.id, token);
      onUpdated(entries.filter((item) => item.id !== entry.id));
      setNotice('Catatan transaksi telah dihapus.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus transaksi.');
    }
  };

  return (
    <section className="py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#9E7812] uppercase mb-1">
              Transparansi Keuangan
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2A56]">
              Informasi Keuangan Pembangunan RW 18
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Rekapitulasi pembukuan bulanan terkelompok per Triwulan. Donasi perawatan aset terekap otomatis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-3 py-2 text-sm font-medium border border-slate-300 rounded bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
              aria-label="Pilih tahun anggaran"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  Tahun {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                exportFinanceReportPdf({
                  entries: filteredEntries,
                  year: selectedYear,
                  quarterFilter,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded border border-[#0F2A56] text-[#0F2A56] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              Export PDF Laporan
            </button>
            {isAdminRw && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Input Transaksi
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div className="p-3.5 rounded bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {errorMsg && !modalOpen && (
          <div className="p-3.5 rounded bg-red-50 border border-red-200 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        {/* Filter Triwulan */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
          {[
            { id: 'all' as const, label: 'Semua Triwulan' },
            { id: 1, label: 'Triwulan I' },
            { id: 2, label: 'Triwulan II' },
            { id: 3, label: 'Triwulan III' },
            { id: 4, label: 'Triwulan IV' },
          ].map((tab) => (
            <button
              key={String(tab.id)}
              type="button"
              onClick={() => setQuarterFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                quarterFilter === tab.id
                  ? 'bg-white text-[#0F2A56] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F2A56]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-5 rounded-lg border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Total Pemasukan</div>
            <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1.5">
              {formatRupiah(summary.income)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {quarterFilter === 'all' ? `Tahun ${selectedYear}` : getQuarterLabel(quarterFilter)}
            </div>
          </div>
          <div className="p-5 rounded-lg border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Total Pengeluaran</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
              {formatRupiah(summary.expense)}
            </div>
            <div className="text-xs text-slate-500 mt-1">Belanja pembangunan & aset</div>
          </div>
          <div className="p-5 rounded-lg border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Saldo Bersih Periode</div>
            <div
              className={`text-2xl font-bold tabular-nums mt-1.5 ${
                summary.balance >= 0 ? 'text-[#0F2A56]' : 'text-red-700'
              }`}
            >
              {formatRupiah(summary.balance)}
            </div>
            <div className="text-xs text-slate-500 mt-1">Selisih pemasukan & pengeluaran</div>
          </div>
          <div className="p-5 rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-xs font-medium text-slate-600">Donasi Perawatan Aset</div>
            <div className="text-2xl font-bold text-[#9E7812] tabular-nums mt-1.5">
              {formatRupiah(summary.donationSplit.total)}
            </div>
            <div className="text-xs text-slate-600 mt-1">Otomatis dari form peminjaman</div>
          </div>
        </div>

        {/* Chart + Automatic Donation Split Allocation */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 border border-slate-200 rounded-lg p-6 bg-white">
            <h2 className="text-sm font-bold text-[#0F2A56] mb-1">
              Grafik Pemasukan & Pengeluaran per Triwulan ({selectedYear})
            </h2>
            <p className="text-xs text-slate-500 mb-5">
              Perbandingan arus kas pembangunan RW 18 pada Triwulan I hingga Triwulan IV.
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={quarterlyChartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000000)}jt`}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    width={46}
                  />
                  <Tooltip
                    formatter={(val) => formatRupiah(Number(val))}
                    contentStyle={{ borderRadius: 6, borderColor: '#CBD5E1', fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Pemasukan" fill="#0F2A56" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Pengeluaran" fill="#C59B27" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 border border-slate-200 rounded-lg p-6 bg-slate-50 flex flex-col">
            <h2 className="text-sm font-bold text-[#0F2A56] mb-1">
              Pembagian Otomatis Donasi Perawatan Aset
            </h2>
            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              Setiap donasi sukarela yang diisi pada form peminjaman aset dibagi sesuai ketentuan RW 18:
            </p>
            <div className="space-y-4 flex-1">
              <div className="pb-3 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Hak RT Pemohon (20%)</div>
                  <div className="text-xs text-slate-500">Pengembalian ke kas RT asal pemohon</div>
                </div>
                <div className="text-base font-bold text-[#0F2A56] tabular-nums">
                  {formatRupiah(summary.donationSplit.rtShare)}
                </div>
              </div>
              <div className="pb-3 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Kas Pembangunan RW (20%)</div>
                  <div className="text-xs text-slate-500">Dukungan infrastruktur lingkungan RW 18</div>
                </div>
                <div className="text-base font-bold text-[#0F2A56] tabular-nums">
                  {formatRupiah(summary.donationSplit.rwDevelopmentShare)}
                </div>
              </div>
              <div className="pb-3 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Kas Perawatan Berkala Aset (60%)
                  </div>
                  <div className="text-xs text-slate-500">Perbaikan tenda, kursi, audio, & armada</div>
                </div>
                <div className="text-base font-bold text-[#0F2A56] tabular-nums">
                  {formatRupiah(summary.donationSplit.assetMaintenanceShare)}
                </div>
              </div>
            </div>
            <div className="pt-4 flex items-center justify-between text-xs text-slate-600">
              <span>Total Donasi Masuk (100%)</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatRupiah(summary.donationSplit.total)}
              </span>
            </div>
          </div>
        </div>

        {/* Quarterly Monthly Recap Tables */}
        <div className="space-y-6">
          {visibleQuarters.map((q) => {
            const months = getQuarterMonths(q);
            const qEntries = yearEntries.filter((e) => e.quarter === q);
            const qIn = qEntries
              .filter((e) => e.type === 'pemasukan')
              .reduce((a, b) => a + b.amount, 0);
            const qOut = qEntries
              .filter((e) => e.type === 'pengeluaran')
              .reduce((a, b) => a + b.amount, 0);

            return (
              <div key={q} className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F2A56]">{getQuarterLabel(q)}</h3>
                  <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                    <span className="text-emerald-700 font-semibold">
                      Masuk: {formatRupiah(qIn)}
                    </span>
                    <span className="text-slate-700 font-semibold">
                      Keluar: {formatRupiah(qOut)}
                    </span>
                    <span className="text-[#0F2A56] font-bold">
                      Selisih: {formatRupiah(qIn - qOut)}
                    </span>
                  </div>
                </div>

                {/* Monthly rollup row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
                  {months.map((m) => {
                    const mRows = qEntries.filter((e) => e.month === m);
                    const mIn = mRows
                      .filter((e) => e.type === 'pemasukan')
                      .reduce((a, b) => a + b.amount, 0);
                    const mOut = mRows
                      .filter((e) => e.type === 'pengeluaran')
                      .reduce((a, b) => a + b.amount, 0);
                    return (
                      <div key={m} className="p-4">
                        <div className="text-xs font-semibold text-slate-800 mb-1.5">
                          {getMonthName(m)} {selectedYear}
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                          <span>Pemasukan</span>
                          <span className="text-emerald-700 font-medium">{formatRupiah(mIn)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums mt-0.5">
                          <span>Pengeluaran</span>
                          <span className="text-slate-800 font-medium">{formatRupiah(mOut)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bookkeeping Detail Table */}
                <div className="overflow-x-auto">
                  {qEntries.length === 0 ? (
                    <div className="px-6 py-6 text-xs text-slate-500">
                      Belum ada transaksi tercatat pada {getQuarterLabel(q)}.
                    </div>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <tr>
                          <th className="px-6 py-3 whitespace-nowrap">Tanggal</th>
                          <th className="px-4 py-3 whitespace-nowrap">Kategori</th>
                          <th className="px-4 py-3">Uraian Pembukuan</th>
                          <th className="px-4 py-3 text-right whitespace-nowrap">Pemasukan</th>
                          <th className="px-4 py-3 text-right whitespace-nowrap">Pengeluaran</th>
                          {isAdminRw && (
                            <th className="px-6 py-3 text-right whitespace-nowrap">Aksi</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {qEntries
                          .slice()
                          .sort((a, b) => a.date.localeCompare(b.date))
                          .map((row) => (
                            <tr key={row.id} className="hover:bg-slate-50/70">
                              <td className="px-6 py-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                                {formatDateIndo(row.date)}
                              </td>
                              <td className="px-4 py-3 text-xs font-medium text-slate-800 whitespace-nowrap">
                                {row.category}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-700 leading-relaxed min-w-[220px]">
                                {row.description}
                                {row.referenceNo && (
                                  <span className="ml-2 text-slate-400 font-mono">
                                    ({row.referenceNo})
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs text-right font-semibold text-emerald-700 whitespace-nowrap tabular-nums">
                                {row.type === 'pemasukan' ? formatRupiah(row.amount) : '-'}
                              </td>
                              <td className="px-4 py-3 text-xs text-right font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                                {row.type === 'pengeluaran' ? formatRupiah(row.amount) : '-'}
                              </td>
                              {isAdminRw && (
                                <td className="px-6 py-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(row)}
                                      className="p-1.5 text-slate-600 hover:text-[#0F2A56] hover:bg-slate-100 rounded cursor-pointer"
                                      aria-label="Edit transaksi"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(row)}
                                      className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded cursor-pointer"
                                      aria-label="Hapus transaksi"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Admin RW Finance Modal */}
      {modalOpen && isAdminRw && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-lg rounded-lg border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0F2A56] text-white">
              <h2 className="text-base font-semibold">
                {editingId ? 'Edit Transaksi Keuangan' : 'Input Transaksi Pembukuan Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Jenis Arus Kas</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as FinanceType)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  >
                    <option value="pemasukan">Pemasukan</option>
                    <option value="pengeluaran">Pengeluaran</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Kategori</label>
                <input
                  list="finance-categories"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
                <datalist id="finance-categories">
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Uraian Transaksi
                </label>
                <textarea
                  required
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Pembelian material paving block tahap II"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nominal (Rp)</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    value={amountInput}
                    onChange={(e) => setAmountInput(formatNumberDots(parseDigitsOnly(e.target.value)))}
                    placeholder="Contoh: 1.500.000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    No. Bukti / Kwitansi (opsional)
                  </label>
                  <input
                    type="text"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="BKM-006 / BKK-006"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
