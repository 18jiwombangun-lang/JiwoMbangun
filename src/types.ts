export type UserRole = 'admin_rw' | 'admin_rt';

export interface AuthUser {
  id: string;
  username: string;
  role: UserRole;
  displayName: string;
  rtLabel?: string;
}

export interface RtAccountSummary {
  id: string;
  username: string;
  rtLabel: string;
  createdAt: string;
}

export const RT_LABELS = [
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

export type PublicationCategory =
  | 'Infrastruktur'
  | 'Lingkungan'
  | 'Balai Warga'
  | 'Gotong Royong'
  | 'Pengumuman';

export interface Publication {
  id: string;
  title: string;
  category: PublicationCategory;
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

export type FinanceType = 'pemasukan' | 'pengeluaran';

export interface FinanceEntry {
  id: string;
  date: string;
  year: number;
  month: number;
  quarter: number;
  type: FinanceType;
  category: string;
  description: string;
  amount: number;
  sourceRef?: string;
  referenceNo?: string;
  createdBy: string;
  createdAt: string;
}

export const ASSET_ITEM_OPTIONS = [
  'Tenda 4x6M',
  'Tenda Kerucut 3x3m',
  'Kursi Pesta',
  'Speaker Aktif',
  'Motor Roda 3',
  'Lain-lain',
] as const;

export type AssetItemOption = (typeof ASSET_ITEM_OPTIONS)[number];
export type LoanStatus = 'pending' | 'approved' | 'rejected';

export interface AssetLoan {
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
  status: LoanStatus;
  submittedByAccount: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
}

export interface FoodProgram {
  statusLabel: string;
  title: string;
  subtitle: string;
  targetPopulation: number;
  estimatedCapital: number;
  estimatedMonthlyCost: number;
  estimatedMonthlyRevenue: number;
  updatedAt: string;
}

export interface PortalSnapshot {
  publications: Publication[];
  financeEntries: FinanceEntry[];
  assetLoans: AssetLoan[];
  foodProgram: FoodProgram;
  nextSequenceNo: number;
}

export type ActiveSection =
  | 'beranda'
  | 'publikasi'
  | 'keuangan'
  | 'aset'
  | 'pangan'
  | 'struktur'
  | 'program';

export interface StrukturMember {
  id: string;
  name: string;
  role: string;
  unit: string;
  responsibility: string;
  order: number;
}

export type ProgramStatus = 'Rencana' | 'Berjalan' | 'Selesai';

export interface DevelopmentProgramItem {
  id: string;
  code: string;
  title: string;
  category: string;
  targetYear: string;
  location: string;
  estimatedBudget: number;
  status: ProgramStatus;
  description: string;
}
