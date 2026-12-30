import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Info,
  Lock,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  calculateDonationSplit,
  formatDateIndo,
  formatNumberDots,
  formatRupiah,
  getDatesInRange,
  getLoanItemLabel,
  getMonthName,
  parseDigitsOnly,
} from '../lib/format';
import { exportLoanReceiptPdf } from '../lib/pdf';
import {
  ASSET_ITEM_OPTIONS,
  RT_LABELS,
  type AssetLoan,
  type AuthUser,
  type FinanceEntry,
} from '../types';

interface AssetLoanSectionProps {
  loans: AssetLoan[];
  nextSequenceNo: number;
  user: AuthUser | null;
  token: string | null;
  onOpenAuth: () => void;
  onLoanDataChanged: (params: {
    loans: AssetLoan[];
    nextSequenceNo?: number;
    financeEntryAdded?: FinanceEntry | null;
    removedLoanFinanceRef?: string;
  }) => void;
}

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toYmd(year: number, monthZeroBased: number, day: number): string {
  return `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function AssetLoanSection({
  loans,
  nextSequenceNo,
  user,
  token,
  onOpenAuth,
  onLoanDataChanged,
}: AssetLoanSectionProps) {
  const isAdminRt = user?.role === 'admin_rt' && Boolean(token);
  const isAdminRw = user?.role === 'admin_rw' && Boolean(token);

  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState<string>(() => toYmd(today.getFullYear(), today.getMonth(), today.getDate()));

  // Admin RT Form state (donation left EMPTY intentionally — no default 0!)
  const [applicantName, setApplicantName] = useState('');
  const [block, setBlock] = useState('');
  const [rt, setRt] = useState(user?.rtLabel || 'RT 01');
  useEffect(() => {
    if (user?.role === 'admin_rt' && user.rtLabel) {
      setRt(user.rtLabel);
    }
  }, [user]);
  const [purpose, setPurpose] = useState('');
  const [itemType, setItemType] = useState<string>(ASSET_ITEM_OPTIONS[0]);
  const [itemCustom, setItemCustom] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [borrowDate, setBorrowDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [donationText, setDonationText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [lastCreatedLoan, setLastCreatedLoan] = useState<AssetLoan | null>(null);

  // Map date -> loans active on that date (excluding rejected)
  const loansByDate = useMemo(() => {
    const map = new Map<string, AssetLoan[]>();
    for (const loan of loans) {
      if (loan.status === 'rejected') continue;
      const dates = getDatesInRange(loan.borrowDate, loan.returnDate);
      for (const d of dates) {
        const list = map.get(d) || [];
        list.push(loan);
        map.set(d, list);
      }
    }
    return map;
  }, [loans]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(calYear, calMonth, 1).getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; ymd: string | null }> = [];
    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push({ day: null, ymd: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ day: d, ymd: toYmd(calYear, calMonth, d) });
    }
    return cells;
  }, [calYear, calMonth]);

  const selectedDateLoans = loansByDate.get(selectedDate) || [];
  const pendingLoansCount = loans.filter((l) => l.status === 'pending').length;

  const donationDigits = parseDigitsOnly(donationText);
  const donationNumeric = donationDigits ? Number(donationDigits) : 0;
  const donationPreview = calculateDonationSplit(donationNumeric);

  const goPrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const handleSubmitLoan = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !isAdminRt) return;

    setErrorMsg('');
    setNotice('');
    setLastCreatedLoan(null);

    if (!borrowDate || !returnDate) {
      setErrorMsg('Tanggal pinjam dan tanggal pengembalian wajib diisi.');
      return;
    }
    if (returnDate < borrowDate) {
      setErrorMsg('Tanggal pengembalian tidak boleh lebih awal dari tanggal pinjam.');
      return;
    }
    if (itemType === 'Lain-lain' && !itemCustom.trim()) {
      setErrorMsg('Tuliskan nama barang pada kolom manual karena memilih Lain-lain.');
      return;
    }

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      setErrorMsg('Jumlah barang yang dipinjam minimal 1.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createLoan(
        {
          applicantName: applicantName.trim(),
          block: block.trim(),
          rt: rt.trim(),
          purpose: purpose.trim(),
          itemType,
          itemCustom: itemType === 'Lain-lain' ? itemCustom.trim() : '',
          quantity: qty,
          borrowDate,
          returnDate,
          donationAmount: donationNumeric,
        },
        token,
      );

      onLoanDataChanged({
        loans: [res.loan, ...loans],
        nextSequenceNo: res.loan.sequenceNo + 1,
        financeEntryAdded: res.financeEntry,
      });

      setLastCreatedLoan(res.loan);
      setSelectedDate(res.loan.borrowDate);
      const [y, m] = res.loan.borrowDate.split('-').map(Number);
      setCalYear(y);
      setCalMonth(m - 1);

      setApplicantName('');
      setBlock('');
      setPurpose('');
      setItemType(ASSET_ITEM_OPTIONS[0]);
      setItemCustom('');
      setQuantity('1');
      setBorrowDate('');
      setReturnDate('');
      setDonationText('');

      setNotice(
        `Pengajuan peminjaman berhasil disimpan (No. ${res.loan.receiptNumber}). Tanggal pada kalender ditandai kuning menunggu persetujuan Admin RW.${
          res.loan.donationAmount > 0
            ? ' Nominal donasi perawatan otomatis masuk ke Informasi Keuangan Pembangunan.'
            : ''
        }`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pengajuan peminjaman.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (loan: AssetLoan) => {
    if (!token || !isAdminRw) return;
    setErrorMsg('');
    setNotice('');
    try {
      const res = await api.approveLoan(loan.id, token);
      onLoanDataChanged({
        loans: loans.map((l) => (l.id === res.loan.id ? res.loan : l)),
        financeEntryAdded: res.financeEntry,
      });
      setNotice(
        `Peminjaman ${res.loan.receiptNumber} (${res.loan.applicantName}) telah disetujui. Tanggal pada kalender kini berwarna hijau.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyetujui peminjaman.');
    }
  };

  const handleReject = async (loan: AssetLoan) => {
    if (!token || !isAdminRw) return;
    setErrorMsg('');
    setNotice('');
    try {
      const res = await api.rejectLoan(loan.id, token);
      onLoanDataChanged({
        loans: loans.map((l) => (l.id === res.loan.id ? res.loan : l)),
        removedLoanFinanceRef: loan.id,
      });
      setNotice(`Pengajuan ${res.loan.receiptNumber} telah ditolak.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menolak peminjaman.');
    }
  };

  const handleDelete = async (loan: AssetLoan) => {
    if (!token || !isAdminRw) return;
    setErrorMsg('');
    setNotice('');
    try {
      await api.deleteLoan(loan.id, token);
      onLoanDataChanged({
        loans: loans.filter((l) => l.id !== loan.id),
        removedLoanFinanceRef: loan.id,
      });
      setNotice(`Data peminjaman ${loan.receiptNumber} berhasil dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data peminjaman.');
    }
  };

  return (
    <section className="py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Page Heading */}
        <div className="pb-5 border-b border-slate-200 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#9E7812] uppercase mb-1">
              Layanan Inventaris & Aset
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2A56]">
              Jadwal & Form Peminjaman Aset RW 18
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Pengunjung dapat memantau ketersediaan tanggal. Pengisian form khusus Admin RT, persetujuan jadwal oleh Admin RW.
            </p>
          </div>
          {isAdminRw && pendingLoansCount > 0 && (
            <div className="px-4 py-2 rounded bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0">
              {pendingLoansCount} pengajuan menunggu persetujuan
            </div>
          )}
        </div>

        {notice && (
          <div className="p-4 rounded bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{notice}</span>
            <div className="flex items-center gap-2 shrink-0">
              {lastCreatedLoan && (
                <button
                  type="button"
                  onClick={() => exportLoanReceiptPdf(lastCreatedLoan)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Export PDF Tanda Terima
                </button>
              )}
              <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        {errorMsg && (
          <div className="p-3.5 rounded bg-red-50 border border-red-200 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        {/* Top Row: Calendar + Selected Date Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 border border-slate-200 rounded-lg bg-white p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-bold text-[#0F2A56]">
                Kalender Jadwal: {getMonthName(calMonth + 1)} {calYear}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  className="w-9 h-9 flex items-center justify-center rounded border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextMonth}
                  className="w-9 h-9 flex items-center justify-center rounded border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Weekday header */}
            <div className="grid grid-cols-7 gap-1.5 mb-2">
              {WEEKDAYS.map((dayName) => (
                <div
                  key={dayName}
                  className="text-center text-xs font-semibold text-slate-500 py-1"
                >
                  {dayName}
                </div>
              ))}
            </div>

            {/* Calendar cells */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((cell, idx) => {
                if (!cell.day || !cell.ymd) {
                  return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
                }
                const dayLoans = loansByDate.get(cell.ymd) || [];
                const hasApproved = dayLoans.some((l) => l.status === 'approved');
                const hasPending = dayLoans.some((l) => l.status === 'pending');
                const isSelected = selectedDate === cell.ymd;

                let cellStyle = 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50';
                let markerLabel = '';
                if (hasApproved && hasPending) {
                  cellStyle = 'bg-emerald-100 border-emerald-500 text-emerald-950';
                  markerLabel = 'Disetujui & Menunggu';
                } else if (hasApproved) {
                  cellStyle = 'bg-emerald-100 border-emerald-500 text-emerald-950';
                  markerLabel = 'Disetujui';
                } else if (hasPending) {
                  cellStyle = 'bg-amber-100 border-amber-400 text-amber-950';
                  markerLabel = 'Menunggu';
                }

                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    onClick={() => setSelectedDate(cell.ymd!)}
                    className={`h-12 sm:h-14 rounded border flex flex-col items-center justify-center p-1 transition-colors cursor-pointer ${cellStyle} ${
                      isSelected ? 'ring-2 ring-offset-1 ring-[#0F2A56]' : ''
                    }`}
                    title={markerLabel ? `${formatDateIndo(cell.ymd)}: ${markerLabel}` : formatDateIndo(cell.ymd)}
                  >
                    <span className="text-sm font-semibold tabular-nums leading-none">
                      {cell.day}
                    </span>
                    {dayLoans.length > 0 && (
                      <span className="text-[10px] font-semibold mt-1 leading-none truncate max-w-full">
                        {hasApproved ? 'Terjadwal' : 'Menunggu'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-700">
              <span className="inline-flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-sm bg-emerald-100 border border-emerald-500 inline-block" />
                <span>Hijau: Sudah Disetujui Admin RW</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-sm bg-amber-100 border border-amber-400 inline-block" />
                <span>Kuning: Belum Disetujui (Menunggu Admin RW)</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-sm bg-white border border-slate-200 inline-block" />
                <span>Putih: Tersedia</span>
              </span>
            </div>
          </div>

          {/* Right Panel: Who booked on selected date */}
          <div className="lg:col-span-5 border border-slate-200 rounded-lg bg-slate-50 p-6 flex flex-col">
            <div className="pb-3 border-b border-slate-200 mb-4">
              <div className="text-xs font-medium text-slate-500">Keterangan Tanggal Dipilih</div>
              <h2 className="text-base font-bold text-[#0F2A56] mt-0.5">
                {formatDateIndo(selectedDate)}
              </h2>
            </div>

            {selectedDateLoans.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-slate-500">
                <Info className="w-7 h-7 mb-2 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">
                  Belum ada peminjaman pada tanggal ini.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Pilih tanggal berwarna hijau atau kuning pada kalender untuk melihat nama peminjam.
                </p>
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto max-h-[360px]">
                {selectedDateLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className={`p-4 rounded border ${
                      loan.status === 'approved'
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : 'bg-amber-50/70 border-amber-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {loan.applicantName}
                        </div>
                        <div className="text-xs text-slate-600">
                          Blok {loan.block} · {loan.rt} · No. {loan.receiptNumber}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold whitespace-nowrap ${
                          loan.status === 'approved' ? 'text-emerald-800' : 'text-amber-800'
                        }`}
                      >
                        {loan.status === 'approved' ? 'Disetujui (Hijau)' : 'Menunggu (Kuning)'}
                      </span>
                    </div>
                    <div className="mt-2.5 text-xs text-slate-700 space-y-1">
                      <div>
                        <span className="text-slate-500">Barang:</span>{' '}
                        <span className="font-semibold">
                          {getLoanItemLabel(loan.itemType, loan.itemCustom)} ({loan.quantity} unit)
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Keperluan:</span> {loan.purpose}
                      </div>
                      <div>
                        <span className="text-slate-500">Periode:</span>{' '}
                        {formatDateIndo(loan.borrowDate)} s.d. {formatDateIndo(loan.returnDate)}
                      </div>
                    </div>
                    {isAdminRw && loan.status === 'pending' && (
                      <div className="mt-3 pt-2.5 border-t border-amber-200 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleApprove(loan)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReject(loan)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded border border-red-300 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Second Row: Form Peminjaman (Admin RT only) + Ketentuan Peminjaman */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 border border-slate-200 rounded-lg bg-white p-6">
            <div className="pb-4 border-b border-slate-200 mb-5 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#0F2A56]">
                  Form Pengisian Peminjaman Aset RW 18
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nomor urut tanda terima berikutnya:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    #{String(nextSequenceNo).padStart(3, '0')}
                  </span>
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600">
                Khusus Akun Admin RT
              </span>
            </div>

            {!isAdminRt ? (
              <div className="p-6 rounded-md bg-slate-50 border border-slate-200 text-center space-y-3">
                <Lock className="w-7 h-7 mx-auto text-[#0F2A56]" />
                <h3 className="text-sm font-bold text-slate-900">
                  {isAdminRw
                    ? 'Anda Sedang Masuk sebagai Admin RW'
                    : 'Pengisian Form Khusus untuk Admin RT'}
                </h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  {isAdminRw
                    ? 'Sesuai prosedur RW 18, formulir pengajuan diisi oleh Admin RT, sedangkan Admin RW bertugas menyetujui atau menolak pengajuan pada daftar di bawah. Anda dapat membuat akun Admin RT melalui tombol Panel Admin RW.'
                    : 'Pengunjung website hanya dapat melihat kalender jadwal berwarna hijau/kuning beserta keterangan peminjam. Silakan masuk menggunakan akun Admin RT untuk mengisi pengajuan peminjaman.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] cursor-pointer"
                >
                  {isAdminRw ? 'Kelola Akun Admin RT' : 'Masuk Akun Admin RT'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitLoan} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Nama Pemohon
                  </label>
                  <input
                    type="text"
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder="Nama lengkap warga pemohon"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Blok</label>
                    <input
                      type="text"
                      required
                      value={block}
                      onChange={(e) => setBlock(e.target.value)}
                      placeholder="Contoh: GA 14"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">RT</label>
                    <select
                      value={rt}
                      onChange={(e) => setRt(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                    >
                      {RT_LABELS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Keperluan</label>
                  <textarea
                    required
                    rows={2}
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="Contoh: Acara syukuran, pengajian, atau rapat warga"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Jenis Barang yang Dipinjam
                    </label>
                    <select
                      value={itemType}
                      onChange={(e) => setItemType(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                    >
                      {ASSET_ITEM_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Jumlah Dipinjam
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={1000}
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                    />
                  </div>
                </div>

                {itemType === 'Lain-lain' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Sebutkan Jenis Barang (Manual)
                    </label>
                    <input
                      type="text"
                      required
                      value={itemCustom}
                      onChange={(e) => setItemCustom(e.target.value)}
                      placeholder="Contoh: Meja Lipat, Kabel Roll 25m"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Tanggal Pinjam
                    </label>
                    <input
                      type="date"
                      required
                      value={borrowDate}
                      onChange={(e) => setBorrowDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Tanggal Pengembalian
                    </label>
                    <input
                      type="date"
                      required
                      min={borrowDate || undefined}
                      value={returnDate}
                      onChange={(e) => setReturnDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Donasi Perawatan (Tidak Wajib — isi manual jika bersedia)
                  </label>
                  <div className="flex items-center border border-slate-300 rounded overflow-hidden focus-within:ring-2 focus-within:ring-[#0F2A56]">
                    <span className="px-3 py-2 bg-slate-50 border-r border-slate-300 text-sm font-semibold text-slate-600">
                      Rp.
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={donationText}
                      onChange={(e) =>
                        setDonationText(formatNumberDots(parseDigitsOnly(e.target.value)))
                      }
                      placeholder="Kosongkan jika tidak mengisi"
                      className="w-full px-3 py-2 text-sm tabular-nums focus:outline-none"
                    />
                  </div>
                  {donationNumeric > 0 && (
                    <div className="mt-2 p-3 rounded bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                      <div className="font-semibold text-[#0F2A56]">
                        Simulasi Pembagian Otomatis ({formatRupiah(donationPreview.total)}):
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                        <span>RT Pemohon (20%): <strong>{formatRupiah(donationPreview.rtShare)}</strong></span>
                        <span>Kas Pembangunan RW (20%): <strong>{formatRupiah(donationPreview.rwDevelopmentShare)}</strong></span>
                        <span>Perawatan Aset (60%): <strong>{formatRupiah(donationPreview.assetMaintenanceShare)}</strong></span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto px-6 py-2.5 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Menyimpan Pengajuan...' : 'Kirim Pengajuan Peminjaman'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Right Column: Ketentuan Peminjaman */}
          <div className="lg:col-span-5 border border-slate-200 rounded-lg bg-slate-50 p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F2A56] pb-3 border-b border-slate-200">
              Ketentuan Peminjaman Aset RW 18
            </h2>
            <ol className="space-y-3 text-sm text-slate-700 leading-relaxed list-decimal list-inside">
              <li>Peminjaman dianjurkan maksimal <strong>H-3</strong> sebelum barang digunakan.</li>
              <li>Pengembalian barang harus sesuai dengan tanggal pengembalian yang sudah diisi.</li>
              <li>Pemohon harus mengetahui kondisi barang yang akan dipinjam sebelum dibawa.</li>
              <li>
                Pemohon bertanggung jawab penuh atas barang yang sudah dipinjam. Ketika barang yang
                dikembalikan tidak sesuai dengan kondisi semula (rusak), pengurus aset tidak
                diperbolehkan menerima pengembalian barang sebelum ada perbaikan dari pemohon.
              </li>
              <li>
                Donasi perawatan bersifat tidak wajib. Ketika pemohon bersedia mengisi donasi
                perawatan, donasi tersebut akan dibagi menjadi 3 bagian:
                <ul className="mt-2 ml-5 space-y-1 text-xs text-slate-700 list-disc">
                  <li><strong>20%</strong> untuk RT pemohon</li>
                  <li><strong>20%</strong> untuk Kas Pembangunan RW</li>
                  <li><strong>60%</strong> untuk Kas Perawatan Berkala Aset</li>
                </ul>
              </li>
            </ol>
          </div>
        </div>

        {/* Full Loan Ledger & Approval Queue */}
        <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F2A56]">
                Daftar Pengajuan & Riwayat Peminjaman Aset
              </h2>
              <p className="text-xs text-slate-500">
                Pengunjung dapat melihat keterangan jadwal. Tombol persetujuan tampil khusus Admin RW.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              Total: {loans.length} data
            </span>
          </div>

          <div className="overflow-x-auto">
            {loans.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada pengajuan peminjaman aset.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <tr>
                    <th className="px-6 py-3 whitespace-nowrap">No. Urut</th>
                    <th className="px-4 py-3 whitespace-nowrap">Pemohon / Blok</th>
                    <th className="px-4 py-3 whitespace-nowrap">Barang & Jumlah</th>
                    <th className="px-4 py-3 whitespace-nowrap">Periode Pinjam</th>
                    <th className="px-4 py-3 whitespace-nowrap">Status</th>
                    {(isAdminRw || isAdminRt) && (
                      <th className="px-6 py-3 text-right whitespace-nowrap">Aksi & PDF</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loans.map((loan) => (
                    <tr key={loan.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 text-xs font-mono text-slate-700 whitespace-nowrap">
                        {loan.receiptNumber}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-xs font-semibold text-slate-900">
                          {loan.applicantName}
                        </div>
                        <div className="text-xs text-slate-500">
                          Blok {loan.block} · {loan.rt}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-xs font-medium text-slate-800">
                          {getLoanItemLabel(loan.itemType, loan.itemCustom)} ({loan.quantity} unit)
                        </div>
                        <div className="text-xs text-slate-500 line-clamp-1 max-w-[240px]">
                          {loan.purpose}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        {formatDateIndo(loan.borrowDate)} – {formatDateIndo(loan.returnDate)}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold whitespace-nowrap">
                        {loan.status === 'approved' && (
                          <span className="text-emerald-700">Disetujui (Hijau)</span>
                        )}
                        {loan.status === 'pending' && (
                          <span className="text-amber-700">Menunggu (Kuning)</span>
                        )}
                        {loan.status === 'rejected' && (
                          <span className="text-red-700">Ditolak</span>
                        )}
                      </td>
                      {(isAdminRw || isAdminRt) && (
                        <td className="px-6 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => exportLoanReceiptPdf(loan)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                              title="Export PDF tanda terima"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              PDF
                            </button>
                            {isAdminRw && loan.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleApprove(loan)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Setujui
                              </button>
                            )}
                            {isAdminRw && loan.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => handleReject(loan)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-red-300 text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                Tolak
                              </button>
                            )}
                            {isAdminRw && (
                              <button
                                type="button"
                                onClick={() => handleDelete(loan)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                aria-label="Hapus pengajuan"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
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
      </div>
    </section>
  );
}
