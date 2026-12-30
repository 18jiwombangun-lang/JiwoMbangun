import type { DevelopmentProgramItem, StrukturMember } from '../types';

const STRUKTUR_KEY = 'rw18_struktur_pembangunan_v1';
const PROGRAM_KEY = 'rw18_program_pembangunan_v1';

export const DEFAULT_STRUKTUR_MEMBERS: StrukturMember[] = [
  {
    id: 'str-1',
    name: 'Ketua RW 18',
    role: 'Pelindung & Penanggung Jawab',
    unit: 'Pengurus Inti RW 18',
    responsibility:
      'Mengarahkan kebijakan umum pembangunan lingkungan, pengesahan rencana kerja, dan koordinasi lintas RT.',
    order: 1,
  },
  {
    id: 'str-2',
    name: 'Koordinator Seksi Pembangunan',
    role: 'Ketua Seksi Pembangunan',
    unit: 'Seksi Pembangunan RW 18',
    responsibility:
      'Memimpin perencanaan teknis, pelaksanaan pekerjaan fisik, serta pelaporan berkala kegiatan pembangunan warga.',
    order: 2,
  },
  {
    id: 'str-3',
    name: 'Sekretaris Seksi Pembangunan',
    role: 'Administrasi & Dokumentasi',
    unit: 'Seksi Pembangunan RW 18',
    responsibility:
      'Menyusun notulen rapat, arsip RAB, dokumentasi foto/video kegiatan, dan publikasi informasi portal warga.',
    order: 3,
  },
  {
    id: 'str-4',
    name: 'Bendahara Pembangunan',
    role: 'Pengelola Anggaran & Laporan',
    unit: 'Seksi Pembangunan RW 18',
    responsibility:
      'Mencatat arus pemasukan dan pengeluaran kas pembangunan per bulan/triwulan serta laporan pertanggungjawaban.',
    order: 4,
  },
  {
    id: 'str-5',
    name: 'Tim Teknis & Pengawas Lapangan',
    role: 'Pengawas Mutu Pekerjaan',
    unit: 'Perwakilan Warga',
    responsibility:
      'Memantau kesesuaian volume material, kualitas pekerjaan paving/drainase, dan keselamatan kerja gotong royong.',
    order: 5,
  },
  {
    id: 'str-6',
    name: 'Perwakilan RT 01 – RT 09',
    role: 'Koordinator Wilayah RT',
    unit: 'RT 01 sampai RT 09',
    responsibility:
      'Menyampaikan usulan kebutuhan pembangunan tiap RT dan menggerakkan partisipasi kerja bakti warga.',
    order: 6,
  },
];

export const DEFAULT_PROGRAMS: DevelopmentProgramItem[] = [
  {
    id: 'prg-1',
    code: 'PRG-01',
    title: 'Perataan & Peningkatan Paving Block Jalur Lingkungan',
    category: 'Infrastruktur Jalan',
    targetYear: '2027',
    location: 'Jalur Utama Blok GA RT 01 – RT 09',
    estimatedBudget: 35000000,
    status: 'Rencana',
    description:
      'Penggantian paving rusak, pemadatan ulang dasar jalan, dan pengecatan kanstin untuk keamanan berkendara warga.',
  },
  {
    id: 'prg-2',
    code: 'PRG-02',
    title: 'Normalisasi Drainase & Tutup Beton Precast Berkala',
    category: 'Drainase & Sanitasi',
    targetYear: '2027',
    location: 'Sisi Timur & Barat Perum BTU Blok GA',
    estimatedBudget: 18500000,
    status: 'Rencana',
    description:
      'Pembersihan sedimen rutin dan pemasangan tutup beton sistem buka-tutup untuk mencegah genangan musim hujan.',
  },
  {
    id: 'prg-3',
    code: 'PRG-03',
    title: 'Penguatan Penerangan Jalan Umum (PJU) LED Hemat Energi',
    category: 'Keamanan & PJU',
    targetYear: '2027',
    location: 'Titik Rawan Gelap & Pertigaan Blok GA',
    estimatedBudget: 12000000,
    status: 'Rencana',
    description:
      'Penambahan dan peremajaan titik lampu LED di sepanjang akses lingkungan agar nyaman dan aman pada malam hari.',
  },
  {
    id: 'prg-4',
    code: 'PRG-04',
    title: 'Optimalisasi Balai Warga & Ruang Arsip Inventaris Aset RW',
    category: 'Fasilitas Umum',
    targetYear: '2027',
    location: 'Balai Warga RW 18',
    estimatedBudget: 22000000,
    status: 'Rencana',
    description:
      'Penataan ruang penyimpanan tenda/kursi/sound system serta peningkatan fasilitas rapat dan posyandu warga.',
  },
  {
    id: 'prg-5',
    code: 'PRG-05',
    title: 'Rintisan Ketahanan Pangan (Peternakan Ayam RW 18)',
    category: 'Ketahanan Pangan',
    targetYear: '2027',
    location: 'Lahan Produktif RW 18',
    estimatedBudget: 35000000,
    status: 'Rencana',
    description:
      'Pengembangan usaha peternakan ayam skala lingkungan untuk ketersediaan pangan dan penguatan kas produktif RW.',
  },
];

export function loadStrukturMembers(): StrukturMember[] {
  try {
    const raw = window.localStorage.getItem(STRUKTUR_KEY);
    if (!raw) return DEFAULT_STRUKTUR_MEMBERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_STRUKTUR_MEMBERS;
  } catch {
    return DEFAULT_STRUKTUR_MEMBERS;
  }
}

export function saveStrukturMembers(members: StrukturMember[]): void {
  try {
    window.localStorage.setItem(STRUKTUR_KEY, JSON.stringify(members));
  } catch {
    // Ignore storage errors
  }
}

export function loadDevelopmentPrograms(): DevelopmentProgramItem[] {
  try {
    const raw = window.localStorage.getItem(PROGRAM_KEY);
    if (!raw) return DEFAULT_PROGRAMS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PROGRAMS;
  } catch {
    return DEFAULT_PROGRAMS;
  }
}

export function saveDevelopmentPrograms(programs: DevelopmentProgramItem[]): void {
  try {
    window.localStorage.setItem(PROGRAM_KEY, JSON.stringify(programs));
  } catch {
    // Ignore storage errors
  }
}
