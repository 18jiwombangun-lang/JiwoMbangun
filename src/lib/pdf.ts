import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AssetLoan, FinanceEntry } from '../types';
import {
  calculateDonationSplit,
  formatDateIndo,
  formatRupiah,
  getLoanItemLabel,
  getMonthName,
  getQuarterLabel,
} from './format';

function drawOfficialHeader(doc: jsPDF, subtitle: string) {
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 42, 86);
  doc.rect(0, 0, pageWidth, 8, 'F');
  doc.setFillColor(197, 155, 39);
  doc.rect(0, 8, pageWidth, 1.5, 'F');

  doc.setTextColor(15, 42, 86);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('PENGURUS RUKUN WARGA 18', pageWidth / 2, 18, { align: 'center' });

  doc.setFontSize(11);
  doc.text('SEJIWO - "SEDULUR SEJIWO GUYUB RUKUN"', pageWidth / 2, 23.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Perum BTU Blok GA, Kelurahan Madyopuro, Kecamatan Kedungkandang',
    pageWidth / 2,
    28.5,
    { align: 'center' },
  );

  doc.setDrawColor(15, 42, 86);
  doc.setLineWidth(0.7);
  doc.line(14, 32, pageWidth - 14, 32);
  doc.setLineWidth(0.2);
  doc.line(14, 33.2, pageWidth - 14, 33.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(subtitle, pageWidth / 2, 41, { align: 'center' });
}

export function exportFinanceReportPdf(params: {
  entries: FinanceEntry[];
  year: number;
  quarterFilter: number | 'all';
}) {
  const { entries, year, quarterFilter } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const periodText =
    quarterFilter === 'all'
      ? `Tahun Anggaran ${year} (Triwulan I - IV)`
      : `Tahun ${year} - ${getQuarterLabel(quarterFilter)}`;

  drawOfficialHeader(doc, 'LAPORAN KEUANGAN PEMBANGUNAN RW 18');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Periode: ${periodText}`, pageWidth / 2, 46.5, { align: 'center' });

  const totalIncome = entries
    .filter((e) => e.type === 'pemasukan')
    .reduce((acc, e) => acc + e.amount, 0);
  const totalExpense = entries
    .filter((e) => e.type === 'pengeluaran')
    .reduce((acc, e) => acc + e.amount, 0);
  const netBalance = totalIncome - totalExpense;
  const totalDonation = entries
    .filter((e) => e.type === 'pemasukan' && e.category === 'Donasi Perawatan Aset')
    .reduce((acc, e) => acc + e.amount, 0);
  const split = calculateDonationSplit(totalDonation);

  autoTable(doc, {
    startY: 52,
    head: [['Ringkasan Kas Pembangunan', 'Nominal']],
    body: [
      ['Total Pemasukan', formatRupiah(totalIncome)],
      ['Total Pengeluaran', formatRupiah(totalExpense)],
      ['Saldo Bersih Periode', formatRupiah(netBalance)],
      ['Total Donasi Perawatan Aset (Masuk)', formatRupiah(totalDonation)],
      ['  - Hak RT Pemohon (20%)', formatRupiah(split.rtShare)],
      ['  - Alokasi Kas Pembangunan RW (20%)', formatRupiah(split.rwDevelopmentShare)],
      ['  - Alokasi Kas Perawatan Berkala Aset (60%)', formatRupiah(split.assetMaintenanceShare)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 42, 86], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const detailStartY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100) + 8;

  autoTable(doc, {
    startY: detailStartY,
    head: [['Tanggal', 'Bulan / TW', 'Kategori', 'Uraian', 'Pemasukan', 'Pengeluaran']],
    body: sorted.map((e) => [
      formatDateIndo(e.date),
      `${getMonthName(e.month).slice(0, 3)} / TW ${e.quarter}`,
      e.category,
      e.description,
      e.type === 'pemasukan' ? formatRupiah(e.amount) : '-',
      e.type === 'pengeluaran' ? formatRupiah(e.amount) : '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [27, 54, 93], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 20 },
      2: { cellWidth: 28 },
      4: { halign: 'right', cellWidth: 26 },
      5: { halign: 'right', cellWidth: 26 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180) + 14;
  const sigY = finalY > 250 ? 250 : finalY;
  if (finalY > 255) {
    doc.addPage();
  }

  const targetY = finalY > 255 ? 30 : sigY;
  const todayText = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Madyopuro, ${todayText}`, pageWidth - 14, targetY, { align: 'right' });

  doc.text('Mengetahui,', 42, targetY + 6, { align: 'center' });
  doc.text('Ketua RW 18', 42, targetY + 11, { align: 'center' });
  doc.text('( ______________________ )', 42, targetY + 30, { align: 'center' });

  doc.text('Disusun oleh,', pageWidth - 46, targetY + 6, { align: 'center' });
  doc.text('Bendahara RW 18', pageWidth - 46, targetY + 11, { align: 'center' });
  doc.text('( ______________________ )', pageWidth - 46, targetY + 30, { align: 'center' });

  const suffix = quarterFilter === 'all' ? `Full` : `TW${quarterFilter}`;
  doc.save(`Laporan-Keuangan-RW18-${year}-${suffix}.pdf`);
}

export function exportLoanReceiptPdf(loan: AssetLoan) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  drawOfficialHeader(doc, 'TANDA TERIMA PEMINJAMAN ASET RW 18');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 42, 86);
  doc.text(`Nomor Urut / Tanda Terima: ${loan.receiptNumber}`, pageWidth / 2, 47, {
    align: 'center',
  });

  const statusText =
    loan.status === 'approved'
      ? 'DISETUJUI ADMIN RW'
      : loan.status === 'rejected'
        ? 'DITOLAK'
        : 'MENUNGGU PERSETUJUAN ADMIN RW';

  const split = calculateDonationSplit(loan.donationAmount);

  autoTable(doc, {
    startY: 53,
    head: [['Rincian Data Peminjaman Aset', 'Keterangan']],
    body: [
      ['Nomor Urut', String(loan.sequenceNo).padStart(3, '0')],
      ['Nama Pemohon', loan.applicantName],
      ['Blok & RT', `Blok ${loan.block} / ${loan.rt}`],
      ['Keperluan', loan.purpose],
      ['Jenis Barang Dipinjam', getLoanItemLabel(loan.itemType, loan.itemCustom)],
      ['Jumlah Dipinjam', `${loan.quantity} unit`],
      ['Tanggal Pinjam', formatDateIndo(loan.borrowDate)],
      ['Tanggal Pengembalian', formatDateIndo(loan.returnDate)],
      ['Status Persetujuan', statusText],
      ['Donasi Perawatan (Sukarela)', loan.donationAmount > 0 ? formatRupiah(loan.donationAmount) : 'Tidak mengisi donasi'],
      ...(loan.donationAmount > 0
        ? [
            ['  - Bagian RT Pemohon (20%)', formatRupiah(split.rtShare)],
            ['  - Kas Pembangunan RW (20%)', formatRupiah(split.rwDevelopmentShare)],
            ['  - Kas Perawatan Berkala Aset (60%)', formatRupiah(split.assetMaintenanceShare)],
          ]
        : []),
      ['Diinput Oleh Akun', loan.submittedByAccount],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 42, 86], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 68, fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const termsStartY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 42, 86);
  doc.text('KETENTUAN PEMINJAMAN ASET RW 18:', 14, termsStartY);

  const terms = [
    '1. Peminjaman dianjurkan maksimal H-3 sebelum barang digunakan.',
    '2. Pengembalian barang harus sesuai dengan tanggal pengembalian yang sudah diisi.',
    '3. Pemohon harus mengetahui kondisi barang yang akan dipinjam sebelum dibawa.',
    '4. Pemohon bertanggung jawab penuh atas barang yang dipinjam. Apabila barang dikembalikan dalam kondisi rusak / tidak sesuai kondisi semula, pengurus aset tidak diperbolehkan menerima pengembalian sebelum ada perbaikan dari pemohon.',
    '5. Donasi perawatan bersifat tidak wajib. Apabila pemohon mengisi donasi perawatan, nominal dibagi menjadi: 20% untuk RT pemohon, 20% Kas Pembangunan RW, dan 60% Kas Perawatan Berkala Aset.',
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  let y = termsStartY + 5;
  for (const line of terms) {
    const wrapped = doc.splitTextToSize(line, pageWidth - 28);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 4 + 1.5;
  }

  const sigY = y + 12;
  const col1 = 42;
  const col2 = pageWidth / 2;
  const col3 = pageWidth - 42;

  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Pemohon,', col1, sigY, { align: 'center' });
  doc.text('Admin RT,', col2, sigY, { align: 'center' });
  doc.text('Pengurus Aset / Admin RW,', col3, sigY, { align: 'center' });

  doc.text(`( ${loan.applicantName} )`, col1, sigY + 22, { align: 'center' });
  doc.text(`( ${loan.submittedByAccount} )`, col2, sigY + 22, { align: 'center' });
  doc.text(`( ${loan.approvedBy || '......................'} )`, col3, sigY + 22, { align: 'center' });

  const safeReceipt = loan.receiptNumber.replace(/[^a-zA-Z0-9-]/g, '_');
  doc.save(`Tanda-Terima-Aset-${safeReceipt}.pdf`);
}
