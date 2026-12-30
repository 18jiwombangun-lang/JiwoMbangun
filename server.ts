import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type UserRole = 'admin_rw' | 'admin_rt';

interface AuthAccount {
  id: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  displayName: string;
  rtLabel?: string;
  createdAt: string;
}

interface Publication {
  id: string;
  title: string;
  category: 'Infrastruktur' | 'Lingkungan' | 'Balai Warga' | 'Gotong Royong' | 'Pengumuman';
  date: string;
  location?: string;
  summary: string;
  content: string;
  author: string;
  photos: string[];
  youtubeUrl?: string;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string;
}

interface FinanceEntry {
  id: string;
  date: string;
  year: number;
  month: number;
  quarter: number;
  type: 'pemasukan' | 'pengeluaran';
  category: string;
  description: string;
  amount: number;
  sourceRef?: string;
  referenceNo?: string;
  createdBy: string;
  createdAt: string;
}

interface AssetLoan {
  id: string;
  receiptNumber: string;
  sequenceNo: number;
  applicantName: string;
  block: string;
  rt: string;
  purpose: string;
  itemType: string;
  itemCustom?: string;
  quantity: number;
  borrowDate: string;
  returnDate: string;
  donationAmount: number;
  status: 'pending' | 'approved' | 'rejected';
  submittedByAccount: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
}

interface FoodProgram {
  statusLabel: string;
  title: string;
  subtitle: string;
  targetPopulation: number;
  estimatedCapital: number;
  estimatedMonthlyCost: number;
  estimatedMonthlyRevenue: number;
  updatedAt: string;
}

interface StoreData {
  adminRwAccount: AuthAccount | null;
  rtAccounts: AuthAccount[];
  lastLoanSequence: number;
  publications: Publication[];
  financeEntries: FinanceEntry[];
  assetLoans: AssetLoan[];
  foodProgram: FoodProgram;
}

interface SessionPayload {
  sub: string;
  username: string;
  role: UserRole;
  displayName: string;
  rtLabel?: string;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'rw18-store.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const ENV_RW_USER = (process.env.ADMIN_RW_USERNAME || '').trim();
const ENV_RW_PASS = (process.env.ADMIN_RW_PASSWORD || '').trim();
const ENV_RT_USER = (process.env.ADMIN_RT_USERNAME || '').trim();
const ENV_RT_PASS = (process.env.ADMIN_RT_PASSWORD || '').trim();

const LOGIN_ATTEMPTS = new Map<string, { count: number; resetAt: number }>();

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    if (parsed.role !== 'admin_rw' && parsed.role !== 'admin_rt') return null;
    return parsed;
  } catch {
    return null;
  }
}

function toRomanMonth(month: number): string {
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  return numerals[month - 1] || 'I';
}

function formatReceiptNumber(sequenceNo: number, dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(dateStr);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const month = match ? Number(match[2]) : new Date().getMonth() + 1;
  return `${String(sequenceNo).padStart(3, '0')}/RW18-ASET/${toRomanMonth(month)}/${year}`;
}

function computeDateParts(dateStr: string) {
  const [year, month] = dateStr.split('-').map(Number);
  const quarter = Math.ceil(month / 3);
  return { year, month, quarter };
}

function shiftDateFromToday(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildInitialStore(): StoreData {
  const nowIso = new Date().toISOString();
  const yearNow = new Date().getFullYear();
  const approvedDate1Start = shiftDateFromToday(3);
  const approvedDate1End = shiftDateFromToday(5);
  const approvedDate2Start = shiftDateFromToday(11);
  const approvedDate2End = shiftDateFromToday(12);
  const pendingDate1Start = shiftDateFromToday(8);
  const pendingDate1End = shiftDateFromToday(9);
  const pendingDate2Start = shiftDateFromToday(15);
  const pendingDate2End = shiftDateFromToday(16);

  return {
    adminRwAccount: null,
    rtAccounts: [],
    lastLoanSequence: 4,
    publications: [
      {
        id: 'pub-revitalisasi-balai-warga',
        title: 'Revitalisasi Balai Warga dan Penataan Jalan Utama Blok GA RW 18',
        category: 'Balai Warga',
        date: `${yearNow}-12-12`,
        location: 'Perum BTU Blok GA, RW 18 Madyopuro',
        summary:
          'Penyelesaian pengecatan serambi Balai Warga, pemasangan papan informasi transparansi RW, dan perapian akses jalan lingkungan melalui gotong royong warga.',
        content:
          'Pengurus RW 18 SEJIWO "Sedulur Sejiwo Guyub Rukun" bersama perwakilan RT 01 hingga RT 09 telah merampungkan tahap akhir revitalisasi Balai Warga di Perum BTU Blok GA, Kelurahan Madyopuro, Kecamatan Kedungkandang.\n\nRuang lingkup kegiatan meliputi pengecatan dinding luar dan dalam, perbaikan talang air, pemasangan lampu penerangan hemat energi di area serambi, serta penyediaan papan informasi keuangan dan jadwal kegiatan bulanan agar mudah diakses seluruh warga.\n\nSelain pembenahan bangunan, warga juga bergotong royong merapikan pot tanaman hias serta memperbaiki tepian paving di sepanjang jalur depan balai. Diharapkan fasilitas ini semakin nyaman digunakan untuk musyawarah warga, posyandu, maupun kegiatan sosial kemasyarakatan.',
        author: 'Sekretariat RW 18',
        photos: [
          '/src/assets/images/hero_rw18_community_1798611131577.jpg',
          '/src/assets/images/pub_community_hall_1798611134380.jpg',
        ],
        youtubeUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        isFeatured: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'pub-pavingisasi-gang-utama',
        title: 'Pembangunan dan Perataan Paving Block Jalur Lingkungan RT 02 dan RT 03',
        category: 'Infrastruktur',
        date: `${yearNow}-11-18`,
        location: 'Jalur Penghubung Blok GA RT 02 - RT 03',
        summary:
          'Peningkatan kualitas permukaan jalan sepanjang 180 meter menggunakan paving block mutu tinggi untuk mencegah genangan air dan meningkatkan keselamatan berkendara.',
        content:
          'Program pembangunan infrastruktur Triwulan IV memprioritaskan perbaikan permukaan jalan di jalur penghubung RT 02 dan RT 03 yang sebelumnya mengalami penurunan kontur.\n\nPengerjaan dilakukan bertahap bersama tim tukang dan pengawasan panitia pembangunan RW 18, termasuk pemadatan lapisan pasir abu batu, penggantian paving retak, serta pengecatan ulang kanstin jalan agar lebih rapi pada malam hari.\n\nSeluruh pembiayaan bersumber dari kas pembangunan RW 18 dan swadaya warga setempat, dengan laporan pembukuan lengkap yang dapat ditinjau melalui menu Keuangan Pembangunan.',
        author: 'Seksi Pembangunan RW 18',
        photos: ['/src/assets/images/pub_paving_road_1798611131541.jpg'],
        youtubeUrl: '',
        isFeatured: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'pub-normalisasi-drainase',
        title: 'Normalisasi Saluran Drainase dan Pemasangan Tutup Beton Precast',
        category: 'Lingkungan',
        date: `${yearNow}-10-05`,
        location: 'Sisi Timur Perum BTU Blok GA',
        summary:
          'Pembersihan sedimen saluran air dan penambahan tutup beton sistem buka-tutup guna mengantisipasi curah hujan tinggi di wilayah Kedungkandang.',
        content:
          'Menjelang puncak musim hujan, RW 18 melaksanakan kegiatan normalisasi saluran drainase di sisi timur Perum BTU Blok GA. Sedimen lumpur dan sampah daun yang menghambat aliran air telah diangkut secara menyeluruh.\n\nPada titik rawan, panitia memasang plat tutup beton precast yang mudah dibuka saat pembersihan rutin. Kegiatan ini diikuti perwakilan pemuda dan bapak-bapak lintas RT sebagai wujud nyata semangat SEJIWO "Sedulur Sejiwo Guyub Rukun".',
        author: 'Seksi Lingkungan Hidup',
        photos: ['/src/assets/images/pub_drainage_work_1798611132699.jpg'],
        youtubeUrl: '',
        isFeatured: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'pub-penataan-taman-balai',
        title: 'Penataan Halaman dan Fasilitas Kursi Musyawarah Balai RW 18',
        category: 'Gotong Royong',
        date: `${yearNow}-08-24`,
        location: 'Halaman Balai Warga RW 18',
        summary:
          'Penanaman pohon peneduh dan penataan inventaris kursi pesta untuk mendukung kegiatan musyawarah serta pelayanan warga.',
        content:
          'Warga RW 18 bersama ibu-ibu PKK mengadakan kerja bakti penataan taman di halaman Balai Warga. Beberapa pot tanaman hias diperbarui dan area parkir sepeda motor dirapikan agar tidak menghalangi jalur pejalan kaki.\n\nPada kesempatan yang sama, dilakukan inventarisasi dan pembersihan rutin kursi pesta serta tenda RW agar selalu siap dipinjam oleh warga melalui prosedur resmi Admin RT.',
        author: 'Pengurus Aset RW 18',
        photos: ['/src/assets/images/pub_community_hall_1798611134380.jpg'],
        youtubeUrl: '',
        isFeatured: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    financeEntries: [
      {
        id: 'fin-q1-saldo-awal',
        date: `${yearNow}-01-10`,
        year: yearNow,
        month: 1,
        quarter: 1,
        type: 'pemasukan',
        category: 'Saldo Awal & Kas',
        description: 'Saldo awal kas pembangunan RW 18 per Januari',
        amount: 14500000,
        referenceNo: 'BKM-001',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q1-iuran-rt',
        date: `${yearNow}-02-15`,
        year: yearNow,
        month: 2,
        quarter: 1,
        type: 'pemasukan',
        category: 'Iuran Pembangunan RT',
        description: 'Setoran iuran pembangunan kolektif RT 01 - RT 09',
        amount: 6400000,
        referenceNo: 'BKM-002',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q1-lampu-jalan',
        date: `${yearNow}-03-11`,
        year: yearNow,
        month: 3,
        quarter: 1,
        type: 'pengeluaran',
        category: 'Penerangan Jalan',
        description: 'Penggantian 8 titik lampu LED penerangan jalan Blok GA',
        amount: 2150000,
        referenceNo: 'BKK-001',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q2-swadaya',
        date: `${yearNow}-04-20`,
        year: yearNow,
        month: 4,
        quarter: 2,
        type: 'pemasukan',
        category: 'Swadaya Warga',
        description: 'Kontribusi swadaya warga untuk penataan taman Balai RW',
        amount: 5200000,
        referenceNo: 'BKM-003',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q2-donasi-001',
        date: `${yearNow}-05-14`,
        year: yearNow,
        month: 5,
        quarter: 2,
        type: 'pemasukan',
        category: 'Donasi Perawatan Aset',
        description: 'Donasi perawatan aset - Hendra Wijaya (RT 02) - No. 001/RW18-ASET/V',
        amount: 150000,
        referenceNo: 'BKM-004',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q2-cat-balai',
        date: `${yearNow}-06-08`,
        year: yearNow,
        month: 6,
        quarter: 2,
        type: 'pengeluaran',
        category: 'Pemeliharaan Balai Warga',
        description: 'Pembelian cat eksterior dan perlengkapan kerja bakti balai',
        amount: 3450000,
        referenceNo: 'BKK-002',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q3-iuran',
        date: `${yearNow}-07-18`,
        year: yearNow,
        month: 7,
        quarter: 3,
        type: 'pemasukan',
        category: 'Iuran Pembangunan RT',
        description: 'Setoran iuran pembangunan semester II tahap pertama',
        amount: 6800000,
        referenceNo: 'BKM-005',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q3-kursi',
        date: `${yearNow}-08-22`,
        year: yearNow,
        month: 8,
        quarter: 3,
        type: 'pengeluaran',
        category: 'Inventaris Aset RW',
        description: 'Perawatan rangka tenda 4x6M dan perbaikan 12 kursi pesta',
        amount: 1850000,
        referenceNo: 'BKK-003',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q4-drainase',
        date: `${yearNow}-10-06`,
        year: yearNow,
        month: 10,
        quarter: 4,
        type: 'pengeluaran',
        category: 'Infrastruktur Drainase',
        description: 'Pengadaan tutup beton precast dan ongkos normalisasi saluran timur',
        amount: 4900000,
        referenceNo: 'BKK-004',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q4-paving',
        date: `${yearNow}-11-19`,
        year: yearNow,
        month: 11,
        quarter: 4,
        type: 'pengeluaran',
        category: 'Infrastruktur Jalan',
        description: 'Pembelian material paving block & pasir abu batu jalur RT 02-03',
        amount: 8250000,
        referenceNo: 'BKK-005',
        createdBy: 'Bendahara RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q4-donasi-002',
        date: approvedDate1Start,
        year: computeDateParts(approvedDate1Start).year,
        month: computeDateParts(approvedDate1Start).month,
        quarter: computeDateParts(approvedDate1Start).quarter,
        type: 'pemasukan',
        category: 'Donasi Perawatan Aset',
        description: `Donasi perawatan aset - Bambang Santoso (RT 01) - ${formatReceiptNumber(1, approvedDate1Start)} [RT 20%: Rp30.000 | Pembangunan 20%: Rp30.000 | Perawatan 60%: Rp90.000]`,
        amount: 150000,
        sourceRef: 'loan-seed-001',
        referenceNo: formatReceiptNumber(1, approvedDate1Start),
        createdBy: 'Sistem Otomatis RW 18',
        createdAt: nowIso,
      },
      {
        id: 'fin-q4-donasi-003',
        date: approvedDate2Start,
        year: computeDateParts(approvedDate2Start).year,
        month: computeDateParts(approvedDate2Start).month,
        quarter: computeDateParts(approvedDate2Start).quarter,
        type: 'pemasukan',
        category: 'Donasi Perawatan Aset',
        description: `Donasi perawatan aset - Siti Aminah (RT 04) - ${formatReceiptNumber(2, approvedDate2Start)} [RT 20%: Rp20.000 | Pembangunan 20%: Rp20.000 | Perawatan 60%: Rp60.000]`,
        amount: 100000,
        sourceRef: 'loan-seed-002',
        referenceNo: formatReceiptNumber(2, approvedDate2Start),
        createdBy: 'Sistem Otomatis RW 18',
        createdAt: nowIso,
      },
    ],
    assetLoans: [
      {
        id: 'loan-seed-001',
        receiptNumber: formatReceiptNumber(1, approvedDate1Start),
        sequenceNo: 1,
        applicantName: 'Bambang Santoso',
        block: 'GA 12',
        rt: 'RT 01',
        purpose: 'Acara tasyakuran dan pengajian rutin keluarga',
        itemType: 'Tenda 4x6M',
        itemCustom: '',
        quantity: 2,
        borrowDate: approvedDate1Start,
        returnDate: approvedDate1End,
        donationAmount: 150000,
        status: 'approved',
        submittedByAccount: 'admin_rt01',
        approvedBy: 'Admin RW 18',
        approvedAt: nowIso,
        createdAt: nowIso,
      },
      {
        id: 'loan-seed-002',
        receiptNumber: formatReceiptNumber(2, approvedDate2Start),
        sequenceNo: 2,
        applicantName: 'Siti Aminah',
        block: 'GA 28',
        rt: 'RT 04',
        purpose: 'Pertemuan PKK dan pemeriksaan posyandu lansia',
        itemType: 'Kursi Pesta',
        itemCustom: '',
        quantity: 40,
        borrowDate: approvedDate2Start,
        returnDate: approvedDate2End,
        donationAmount: 100000,
        status: 'approved',
        submittedByAccount: 'admin_rt04',
        approvedBy: 'Admin RW 18',
        approvedAt: nowIso,
        createdAt: nowIso,
      },
      {
        id: 'loan-seed-003',
        receiptNumber: formatReceiptNumber(3, pendingDate1Start),
        sequenceNo: 3,
        applicantName: 'Agus Prasetyo',
        block: 'GA 07',
        rt: 'RT 02',
        purpose: 'Kerja bakti pemangkasan pohon dan angkut material',
        itemType: 'Motor Roda 3',
        itemCustom: '',
        quantity: 1,
        borrowDate: pendingDate1Start,
        returnDate: pendingDate1End,
        donationAmount: 75000,
        status: 'pending',
        submittedByAccount: 'admin_rt02',
        createdAt: nowIso,
      },
      {
        id: 'loan-seed-004',
        receiptNumber: formatReceiptNumber(4, pendingDate2Start),
        sequenceNo: 4,
        applicantName: 'Dwi Rahmawati',
        block: 'GA 19',
        rt: 'RT 03',
        purpose: 'Bazar warga dan senam pagi bersama RT 03',
        itemType: 'Tenda Kerucut 3x3m',
        itemCustom: '',
        quantity: 1,
        borrowDate: pendingDate2Start,
        returnDate: pendingDate2End,
        donationAmount: 50000,
        status: 'pending',
        submittedByAccount: 'admin_rt03',
        createdAt: nowIso,
      },
    ],
    foodProgram: {
      statusLabel: 'COMING SOON',
      title: 'Program Ketahanan Pangan: Peternakan Ayam RW 18',
      subtitle:
        'Inisiatif kemandirian pangan berbasis lingkungan Perum BTU Blok GA untuk memperkuat ketersediaan protein warga serta menghasilkan kas produktif berkelanjutan.',
      targetPopulation: 250,
      estimatedCapital: 35000000,
      estimatedMonthlyCost: 6250000,
      estimatedMonthlyRevenue: 9400000,
      updatedAt: nowIso,
    },
  };
}

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial = buildInitialStore();
      saveStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoreData;
    return parsed;
  } catch (err) {
    console.error('Failed loading store, initializing fresh store:', err);
    return buildInitialStore();
  }
}

function saveStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

let store: StoreData = loadStore();

function isValidMediaEntry(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url)) return url.length <= 1_800_000;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidYouTubeUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    return (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com'
    );
  } catch {
    return false;
  }
}

function extractBearerSession(req: AuthedRequest): SessionPayload | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;
  return verifyToken(token);
}

function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const session = extractBearerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    if (!allowedRoles.includes(session.role)) {
      res.status(403).json({ error: 'Akun Anda tidak memiliki akses untuk tindakan ini.' });
      return;
    }
    req.session = session;
    next();
  };
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = LOGIN_ATTEMPTS.get(ip);
  if (!entry || now > entry.resetAt) {
    LOGIN_ATTEMPTS.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}

const setupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Nama akun minimal 3 karakter.')
    .max(40, 'Nama akun maksimal 40 karakter.')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Nama akun hanya boleh huruf, angka, titik, garis bawah, atau tanda hubung.'),
  password: z.string().min(6, 'Password minimal 6 karakter.').max(128),
  displayName: z.string().trim().min(2).max(80).optional(),
});

const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});

const RT_LABELS = [
  'RT 01',
  'RT 02',
  'RT 03',
  'RT 04',
  'RT 05',
  'RT 06',
  'RT 07',
  'RT 08',
  'RT 09',
] as const;

const rtAccountSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Nama akun RT minimal 3 karakter.')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Nama akun hanya boleh huruf, angka, titik, garis bawah, atau tanda hubung.'),
  password: z.string().min(6, 'Password minimal 6 karakter.').max(128),
  rtLabel: z.enum(RT_LABELS, { error: 'Pilih salah satu dari RT 01 sampai RT 09.' }),
});

const rtAccountsBatchSchema = z.object({
  accounts: z.array(rtAccountSchema).min(1, 'Isi minimal 1 akun RT.').max(9, 'Maksimal 9 akun Admin RT.'),
});

const publicationSchema = z.object({
  title: z.string().trim().min(3).max(200),
  category: z.enum(['Infrastruktur', 'Lingkungan', 'Balai Warga', 'Gotong Royong', 'Pengumuman']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  location: z.string().trim().max(150).optional().default('Perum BTU Blok GA, RW 18'),
  summary: z.string().trim().min(5).max(500),
  content: z.string().trim().min(5).max(10000),
  author: z.string().trim().min(2).max(100).optional(),
  photos: z.array(z.string()).max(10, 'Maksimal 10 foto per berita.').default([]),
  youtubeUrl: z.string().trim().max(300).optional().default(''),
  isFeatured: z.boolean().optional().default(false),
});

const financeSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(['pemasukan', 'pengeluaran']),
  category: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(400),
  amount: z.number().finite().positive().max(10_000_000_000),
  referenceNo: z.string().trim().max(80).optional().default(''),
});

const loanSchema = z.object({
  applicantName: z.string().trim().min(2).max(120),
  block: z.string().trim().min(1).max(40),
  rt: z.string().trim().min(1).max(20),
  purpose: z.string().trim().min(3).max(300),
  itemType: z.string().trim().min(2).max(100),
  itemCustom: z.string().trim().max(150).optional().default(''),
  quantity: z.number().int().min(1).max(1000),
  borrowDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  donationAmount: z.number().finite().min(0).max(1_000_000_000).optional().default(0),
});

const foodProgramSchema = z.object({
  statusLabel: z.string().trim().min(2).max(60),
  title: z.string().trim().min(3).max(200),
  subtitle: z.string().trim().min(3).max(400),
  targetPopulation: z.number().int().min(0).max(100000),
  estimatedCapital: z.number().finite().min(0).max(100_000_000_000),
  estimatedMonthlyCost: z.number().finite().min(0).max(100_000_000_000),
  estimatedMonthlyRevenue: z.number().finite().min(0).max(100_000_000_000),
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Public portal snapshot
app.get('/api/portal', (_req, res) => {
  const publications = [...store.publications].sort((a, b) => b.date.localeCompare(a.date));
  const financeEntries = [...store.financeEntries].sort((a, b) => b.date.localeCompare(a.date));
  const assetLoans = [...store.assetLoans].sort((a, b) => b.sequenceNo - a.sequenceNo);
  res.json({
    publications,
    financeEntries,
    assetLoans,
    foodProgram: store.foodProgram,
    nextSequenceNo: store.lastLoanSequence + 1,
  });
});

// Auth status
app.get('/api/auth/status', (req: AuthedRequest, res) => {
  const envConfigured = Boolean(ENV_RW_USER && ENV_RW_PASS);
  const needsSetup = !envConfigured && !store.adminRwAccount;
  const session = extractBearerSession(req);
  res.json({
    needsSetup,
    envConfigured,
    hasRtAccounts: Boolean((ENV_RT_USER && ENV_RT_PASS) || store.rtAccounts.length > 0),
    user: session
      ? {
          id: session.sub,
          username: session.username,
          role: session.role,
          displayName: session.displayName,
          rtLabel: session.rtLabel,
        }
      : null,
  });
});

// One-time Admin RW setup (when env vars are unset)
app.post('/api/auth/setup', (req, res) => {
  if (ENV_RW_USER && ENV_RW_PASS) {
    res.status(409).json({ error: 'Akun Admin RW telah dikonfigurasi melalui pengaturan server.' });
    return;
  }
  if (store.adminRwAccount) {
    res.status(409).json({ error: 'Akun Admin RW sudah dibuat. Silakan login menggunakan nama akun dan password.' });
    return;
  }
  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data akun tidak valid.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const account: AuthAccount = {
    id: `rw-${crypto.randomUUID().slice(0, 8)}`,
    username: parsed.data.username,
    passwordHash: hashPassword(parsed.data.password),
    role: 'admin_rw',
    displayName: parsed.data.displayName || 'Admin RW 18',
    createdAt: nowIso,
  };

  store.adminRwAccount = account;
  saveStore(store);

  const session: SessionPayload = {
    sub: account.id,
    username: account.username,
    role: 'admin_rw',
    displayName: account.displayName,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  res.status(201).json({
    token: signToken(session),
    user: {
      id: account.id,
      username: account.username,
      role: account.role,
      displayName: account.displayName,
    },
  });
});

// Login with Nama Akun + Password (no email)
app.post('/api/auth/login', (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit.' });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Nama akun dan password wajib diisi.' });
    return;
  }

  const { username, password } = parsed.data;
  const normalizedUser = username.toLowerCase();

  // 1. Check env-configured Admin RW (always overrides fallback)
  if (ENV_RW_USER && ENV_RW_PASS) {
    if (safeEqualText(normalizedUser, ENV_RW_USER.toLowerCase()) && safeEqualText(password, ENV_RW_PASS)) {
      const session: SessionPayload = {
        sub: 'env-admin-rw',
        username: ENV_RW_USER,
        role: 'admin_rw',
        displayName: 'Admin RW 18',
        exp: Date.now() + 24 * 60 * 60 * 1000,
      };
      res.json({
        token: signToken(session),
        user: { id: session.sub, username: session.username, role: session.role, displayName: session.displayName },
      });
      return;
    }
  } else if (store.adminRwAccount) {
    if (
      safeEqualText(normalizedUser, store.adminRwAccount.username.toLowerCase()) &&
      verifyPassword(password, store.adminRwAccount.passwordHash)
    ) {
      const acc = store.adminRwAccount;
      const session: SessionPayload = {
        sub: acc.id,
        username: acc.username,
        role: 'admin_rw',
        displayName: acc.displayName,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      };
      res.json({
        token: signToken(session),
        user: { id: acc.id, username: acc.username, role: acc.role, displayName: acc.displayName },
      });
      return;
    }
  }

  // 2. Check env-configured Admin RT
  if (ENV_RT_USER && ENV_RT_PASS) {
    if (safeEqualText(normalizedUser, ENV_RT_USER.toLowerCase()) && safeEqualText(password, ENV_RT_PASS)) {
      const session: SessionPayload = {
        sub: 'env-admin-rt',
        username: ENV_RT_USER,
        role: 'admin_rt',
        displayName: `Admin RT (${ENV_RT_USER})`,
        rtLabel: 'RT',
        exp: Date.now() + 24 * 60 * 60 * 1000,
      };
      res.json({
        token: signToken(session),
        user: {
          id: session.sub,
          username: session.username,
          role: session.role,
          displayName: session.displayName,
          rtLabel: session.rtLabel,
        },
      });
      return;
    }
  }

  // 3. Check stored Admin RT accounts
  const matchedRt = store.rtAccounts.find((acc) => acc.username.toLowerCase() === normalizedUser);
  if (matchedRt && verifyPassword(password, matchedRt.passwordHash)) {
    const session: SessionPayload = {
      sub: matchedRt.id,
      username: matchedRt.username,
      role: 'admin_rt',
      displayName: matchedRt.displayName,
      rtLabel: matchedRt.rtLabel,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    };
    res.json({
      token: signToken(session),
      user: {
        id: matchedRt.id,
        username: matchedRt.username,
        role: matchedRt.role,
        displayName: matchedRt.displayName,
        rtLabel: matchedRt.rtLabel,
      },
    });
    return;
  }

  res.status(401).json({ error: 'Nama akun atau password tidak sesuai.' });
});

app.post('/api/auth/logout', (_req, res) => {
  res.json({ ok: true });
});

// Admin RW: manage 9 Admin RT accounts (RT 01 - RT 09)
app.get('/api/admin/rt-accounts', requireRole(['admin_rw']), (_req, res) => {
  const safeList = store.rtAccounts
    .slice()
    .sort((a, b) => (a.rtLabel || '').localeCompare(b.rtLabel || ''))
    .map((acc) => ({
      id: acc.id,
      username: acc.username,
      rtLabel: acc.rtLabel || 'RT',
      createdAt: acc.createdAt,
    }));
  res.json({ accounts: safeList, maxAccounts: 9 });
});

app.post('/api/admin/rt-accounts', requireRole(['admin_rw']), (req, res) => {
  const parsed = rtAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data akun RT tidak valid.' });
    return;
  }

  const normalized = parsed.data.username.toLowerCase();
  if (
    store.adminRwAccount?.username.toLowerCase() === normalized ||
    (ENV_RW_USER && ENV_RW_USER.toLowerCase() === normalized)
  ) {
    res.status(409).json({ error: 'Nama akun sudah digunakan oleh Admin RW.' });
    return;
  }

  const existingByLabelIdx = store.rtAccounts.findIndex((acc) => acc.rtLabel === parsed.data.rtLabel);
  const conflictUsername = store.rtAccounts.some(
    (acc, idx) => idx !== existingByLabelIdx && acc.username.toLowerCase() === normalized,
  );
  if (conflictUsername) {
    res.status(409).json({ error: 'Nama akun RT sudah digunakan oleh RT lain.' });
    return;
  }

  if (existingByLabelIdx === -1 && store.rtAccounts.length >= 9) {
    res.status(400).json({ error: 'Maksimal 9 akun Admin RT (RT 01 sampai RT 09).' });
    return;
  }

  const nowIso = new Date().toISOString();
  if (existingByLabelIdx !== -1) {
    const updated: AuthAccount = {
      ...store.rtAccounts[existingByLabelIdx],
      username: parsed.data.username,
      passwordHash: hashPassword(parsed.data.password),
      displayName: `Admin ${parsed.data.rtLabel}`,
    };
    store.rtAccounts[existingByLabelIdx] = updated;
    saveStore(store);
    res.json({
      account: {
        id: updated.id,
        username: updated.username,
        rtLabel: updated.rtLabel,
        createdAt: updated.createdAt,
      },
      updated: true,
    });
    return;
  }

  const newAcc: AuthAccount = {
    id: `rt-${crypto.randomUUID().slice(0, 8)}`,
    username: parsed.data.username,
    passwordHash: hashPassword(parsed.data.password),
    role: 'admin_rt',
    displayName: `Admin ${parsed.data.rtLabel}`,
    rtLabel: parsed.data.rtLabel,
    createdAt: nowIso,
  };
  store.rtAccounts.push(newAcc);
  saveStore(store);

  res.status(201).json({
    account: {
      id: newAcc.id,
      username: newAcc.username,
      rtLabel: newAcc.rtLabel,
      createdAt: newAcc.createdAt,
    },
    updated: false,
  });
});

app.put('/api/admin/rt-accounts/batch', requireRole(['admin_rw']), (req, res) => {
  const parsed = rtAccountsBatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data akun RT tidak valid.' });
    return;
  }

  const incomingList = parsed.data.accounts;
  const adminRwUserLower = (ENV_RW_USER || store.adminRwAccount?.username || '').toLowerCase();

  // Check duplicate usernames inside incoming payload and against Admin RW
  const seenUsernames = new Map<string, string>();
  const seenLabels = new Set<string>();
  for (const item of incomingList) {
    const uLower = item.username.toLowerCase();
    if (seenLabels.has(item.rtLabel)) {
      res.status(400).json({ error: `Duplikat slot ${item.rtLabel} dalam daftar.` });
      return;
    }
    seenLabels.add(item.rtLabel);

    if (adminRwUserLower && uLower === adminRwUserLower) {
      res.status(409).json({ error: `Nama akun "${item.username}" sudah digunakan oleh Admin RW.` });
      return;
    }
    if (seenUsernames.has(uLower)) {
      res.status(409).json({
        error: `Nama akun "${item.username}" ganda antara ${seenUsernames.get(uLower)} dan ${item.rtLabel}.`,
      });
      return;
    }
    seenUsernames.set(uLower, item.rtLabel);
  }

  // Check conflicts with existing untouched RT accounts
  for (const existing of store.rtAccounts) {
    if (existing.rtLabel && seenLabels.has(existing.rtLabel)) continue;
    if (seenUsernames.has(existing.username.toLowerCase())) {
      res.status(409).json({
        error: `Nama akun "${existing.username}" sudah digunakan oleh ${existing.rtLabel || 'RT lain'}.`,
      });
      return;
    }
  }

  const nowIso = new Date().toISOString();
  for (const item of incomingList) {
    const idx = store.rtAccounts.findIndex((a) => a.rtLabel === item.rtLabel);
    if (idx !== -1) {
      store.rtAccounts[idx] = {
        ...store.rtAccounts[idx],
        username: item.username,
        passwordHash: hashPassword(item.password),
        displayName: `Admin ${item.rtLabel}`,
      };
    } else if (store.rtAccounts.length < 9) {
      store.rtAccounts.push({
        id: `rt-${crypto.randomUUID().slice(0, 8)}`,
        username: item.username,
        passwordHash: hashPassword(item.password),
        role: 'admin_rt',
        displayName: `Admin ${item.rtLabel}`,
        rtLabel: item.rtLabel,
        createdAt: nowIso,
      });
    }
  }

  saveStore(store);

  const safeList = store.rtAccounts
    .slice()
    .sort((a, b) => (a.rtLabel || '').localeCompare(b.rtLabel || ''))
    .map((acc) => ({
      id: acc.id,
      username: acc.username,
      rtLabel: acc.rtLabel || 'RT',
      createdAt: acc.createdAt,
    }));

  res.json({ accounts: safeList, savedCount: incomingList.length });
});

app.delete('/api/admin/rt-accounts/:id', requireRole(['admin_rw']), (req, res) => {
  const id = req.params.id;
  const idx = store.rtAccounts.findIndex((a) => a.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Akun Admin RT tidak ditemukan.' });
    return;
  }
  store.rtAccounts.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

// Publications (Admin RW only for mutations)
app.post('/api/publications', requireRole(['admin_rw']), (req: AuthedRequest, res) => {
  const parsed = publicationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data publikasi tidak valid.' });
    return;
  }

  const { photos, youtubeUrl } = parsed.data;
  if (!photos.every(isValidMediaEntry)) {
    res.status(400).json({ error: 'Salah satu format foto tidak valid atau ukuran melebihi batas.' });
    return;
  }
  if (!isValidYouTubeUrl(youtubeUrl)) {
    res.status(400).json({ error: 'Link video harus berasal dari YouTube (youtube.com atau youtu.be).' });
    return;
  }

  const nowIso = new Date().toISOString();
  const created: Publication = {
    id: `pub-${crypto.randomUUID().slice(0, 12)}`,
    title: parsed.data.title,
    category: parsed.data.category,
    date: parsed.data.date,
    location: parsed.data.location || 'Perum BTU Blok GA, RW 18',
    summary: parsed.data.summary,
    content: parsed.data.content,
    author: parsed.data.author || req.session?.displayName || 'Admin RW 18',
    photos: photos.slice(0, 10),
    youtubeUrl: youtubeUrl.trim(),
    isFeatured: parsed.data.isFeatured,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (created.isFeatured) {
    store.publications.forEach((p) => {
      p.isFeatured = false;
    });
  }
  store.publications.unshift(created);
  saveStore(store);
  res.status(201).json({ publication: created });
});

app.put('/api/publications/:id', requireRole(['admin_rw']), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const idx = store.publications.findIndex((p) => p.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Publikasi tidak ditemukan.' });
    return;
  }

  const parsed = publicationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data publikasi tidak valid.' });
    return;
  }
  if (!parsed.data.photos.every(isValidMediaEntry)) {
    res.status(400).json({ error: 'Salah satu format foto tidak valid atau ukuran melebihi batas.' });
    return;
  }
  if (!isValidYouTubeUrl(parsed.data.youtubeUrl)) {
    res.status(400).json({ error: 'Link video harus berasal dari YouTube (youtube.com atau youtu.be).' });
    return;
  }

  if (parsed.data.isFeatured) {
    store.publications.forEach((p) => {
      p.isFeatured = false;
    });
  }

  const existing = store.publications[idx];
  const updated: Publication = {
    ...existing,
    title: parsed.data.title,
    category: parsed.data.category,
    date: parsed.data.date,
    location: parsed.data.location || existing.location || 'Perum BTU Blok GA, RW 18',
    summary: parsed.data.summary,
    content: parsed.data.content,
    author: parsed.data.author || existing.author,
    photos: parsed.data.photos.slice(0, 10),
    youtubeUrl: parsed.data.youtubeUrl.trim(),
    isFeatured: parsed.data.isFeatured,
    updatedAt: new Date().toISOString(),
  };

  store.publications[idx] = updated;
  saveStore(store);
  res.json({ publication: updated });
});

app.delete('/api/publications/:id', requireRole(['admin_rw']), (req, res) => {
  const id = req.params.id;
  const idx = store.publications.findIndex((p) => p.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Publikasi tidak ditemukan.' });
    return;
  }
  store.publications.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

// Finance entries (Admin RW only for mutations)
app.post('/api/finance', requireRole(['admin_rw']), (req: AuthedRequest, res) => {
  const parsed = financeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data transaksi tidak valid.' });
    return;
  }

  const { year, month, quarter } = computeDateParts(parsed.data.date);
  const nowIso = new Date().toISOString();
  const entry: FinanceEntry = {
    id: `fin-${crypto.randomUUID().slice(0, 12)}`,
    date: parsed.data.date,
    year,
    month,
    quarter,
    type: parsed.data.type,
    category: parsed.data.category,
    description: parsed.data.description,
    amount: Math.round(parsed.data.amount),
    referenceNo: parsed.data.referenceNo || '',
    createdBy: req.session?.displayName || 'Admin RW 18',
    createdAt: nowIso,
  };
  store.financeEntries.push(entry);
  saveStore(store);
  res.status(201).json({ entry });
});

app.put('/api/finance/:id', requireRole(['admin_rw']), (req, res) => {
  const id = req.params.id;
  const idx = store.financeEntries.findIndex((e) => e.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Data transaksi tidak ditemukan.' });
    return;
  }
  const parsed = financeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data transaksi tidak valid.' });
    return;
  }
  const { year, month, quarter } = computeDateParts(parsed.data.date);
  const updated: FinanceEntry = {
    ...store.financeEntries[idx],
    date: parsed.data.date,
    year,
    month,
    quarter,
    type: parsed.data.type,
    category: parsed.data.category,
    description: parsed.data.description,
    amount: Math.round(parsed.data.amount),
    referenceNo: parsed.data.referenceNo || '',
  };
  store.financeEntries[idx] = updated;
  saveStore(store);
  res.json({ entry: updated });
});

app.delete('/api/finance/:id', requireRole(['admin_rw']), (req, res) => {
  const id = req.params.id;
  const idx = store.financeEntries.findIndex((e) => e.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Data transaksi tidak ditemukan.' });
    return;
  }
  store.financeEntries.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

// Asset Loans: Admin RT submits (status starts as pending/yellow)
app.post('/api/loans', requireRole(['admin_rt']), (req: AuthedRequest, res) => {
  const parsed = loanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pengajuan peminjaman tidak valid.' });
    return;
  }
  if (parsed.data.returnDate < parsed.data.borrowDate) {
    res.status(400).json({ error: 'Tanggal pengembalian tidak boleh sebelum tanggal pinjam.' });
    return;
  }
  if (parsed.data.itemType === 'Lain-lain' && !parsed.data.itemCustom.trim()) {
    res.status(400).json({ error: 'Sebutkan nama barang ketika memilih Lain-lain.' });
    return;
  }

  store.lastLoanSequence += 1;
  const seq = store.lastLoanSequence;
  const receiptNumber = formatReceiptNumber(seq, parsed.data.borrowDate);
  const nowIso = new Date().toISOString();

  const loan: AssetLoan = {
    id: `loan-${crypto.randomUUID().slice(0, 12)}`,
    receiptNumber,
    sequenceNo: seq,
    applicantName: parsed.data.applicantName,
    block: parsed.data.block,
    rt: parsed.data.rt,
    purpose: parsed.data.purpose,
    itemType: parsed.data.itemType,
    itemCustom: parsed.data.itemType === 'Lain-lain' ? parsed.data.itemCustom.trim() : '',
    quantity: parsed.data.quantity,
    borrowDate: parsed.data.borrowDate,
    returnDate: parsed.data.returnDate,
    donationAmount: Math.round(parsed.data.donationAmount || 0),
    status: 'pending',
    submittedByAccount: req.session?.username || 'admin_rt',
    createdAt: nowIso,
  };

  store.assetLoans.unshift(loan);

  // Immediately record donation into Keuangan Pembangunan if donation > 0
  let createdFinanceEntry: FinanceEntry | null = null;
  if (loan.donationAmount > 0) {
    const rtShare = Math.round(loan.donationAmount * 0.2);
    const rwShare = Math.round(loan.donationAmount * 0.2);
    const maintShare = loan.donationAmount - rtShare - rwShare;
    const { year, month, quarter } = computeDateParts(loan.borrowDate);
    createdFinanceEntry = {
      id: `fin-loan-${loan.id}`,
      date: loan.borrowDate,
      year,
      month,
      quarter,
      type: 'pemasukan',
      category: 'Donasi Perawatan Aset',
      description: `Donasi perawatan aset - ${loan.applicantName} (${loan.rt}) - ${loan.receiptNumber} [RT 20%: Rp${rtShare.toLocaleString('id-ID')} | Pembangunan 20%: Rp${rwShare.toLocaleString('id-ID')} | Perawatan 60%: Rp${maintShare.toLocaleString('id-ID')}]`,
      amount: loan.donationAmount,
      sourceRef: loan.id,
      referenceNo: loan.receiptNumber,
      createdBy: 'Sistem Otomatis RW 18',
      createdAt: nowIso,
    };
    store.financeEntries.push(createdFinanceEntry);
  }

  saveStore(store);
  res.status(201).json({ loan, financeEntry: createdFinanceEntry });
});

// Admin RW approves loan -> status turns approved (green)
app.patch('/api/loans/:id/approve', requireRole(['admin_rw']), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const loan = store.assetLoans.find((l) => l.id === id);
  if (!loan) {
    res.status(404).json({ error: 'Pengajuan peminjaman tidak ditemukan.' });
    return;
  }
  const nowIso = new Date().toISOString();
  loan.status = 'approved';
  loan.approvedBy = req.session?.displayName || 'Admin RW 18';
  loan.approvedAt = nowIso;

  // Ensure donation is synced if somehow not yet in financeEntries
  let createdFinanceEntry: FinanceEntry | null = null;
  if (loan.donationAmount > 0 && !store.financeEntries.some((f) => f.sourceRef === loan.id)) {
    const rtShare = Math.round(loan.donationAmount * 0.2);
    const rwShare = Math.round(loan.donationAmount * 0.2);
    const maintShare = loan.donationAmount - rtShare - rwShare;
    const { year, month, quarter } = computeDateParts(loan.borrowDate);
    createdFinanceEntry = {
      id: `fin-loan-${loan.id}`,
      date: loan.borrowDate,
      year,
      month,
      quarter,
      type: 'pemasukan',
      category: 'Donasi Perawatan Aset',
      description: `Donasi perawatan aset - ${loan.applicantName} (${loan.rt}) - ${loan.receiptNumber} [RT 20%: Rp${rtShare.toLocaleString('id-ID')} | Pembangunan 20%: Rp${rwShare.toLocaleString('id-ID')} | Perawatan 60%: Rp${maintShare.toLocaleString('id-ID')}]`,
      amount: loan.donationAmount,
      sourceRef: loan.id,
      referenceNo: loan.receiptNumber,
      createdBy: 'Sistem Otomatis RW 18',
      createdAt: nowIso,
    };
    store.financeEntries.push(createdFinanceEntry);
  }

  saveStore(store);
  res.json({ loan, financeEntry: createdFinanceEntry });
});

app.patch('/api/loans/:id/reject', requireRole(['admin_rw']), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const loan = store.assetLoans.find((l) => l.id === id);
  if (!loan) {
    res.status(404).json({ error: 'Pengajuan peminjaman tidak ditemukan.' });
    return;
  }
  loan.status = 'rejected';
  loan.approvedBy = req.session?.displayName || 'Admin RW 18';
  loan.approvedAt = new Date().toISOString();

  // Remove linked auto donation entry if loan is rejected
  store.financeEntries = store.financeEntries.filter((f) => f.sourceRef !== loan.id);
  saveStore(store);
  res.json({ loan });
});

app.delete('/api/loans/:id', requireRole(['admin_rw']), (req, res) => {
  const id = req.params.id;
  const idx = store.assetLoans.findIndex((l) => l.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pengajuan peminjaman tidak ditemukan.' });
    return;
  }
  store.assetLoans.splice(idx, 1);
  store.financeEntries = store.financeEntries.filter((f) => f.sourceRef !== id);
  saveStore(store);
  res.json({ ok: true });
});

// Food Program (Admin RW only for updates)
app.patch('/api/food-program', requireRole(['admin_rw']), (req, res) => {
  const parsed = foodProgramSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data ketahanan pangan tidak valid.' });
    return;
  }
  store.foodProgram = {
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  saveStore(store);
  res.json({ foodProgram: store.foodProgram });
});

// Mount Vite in dev, serve dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Portal RW 18 server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
