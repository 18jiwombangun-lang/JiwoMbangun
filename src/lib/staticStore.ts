import { SEED_PORTAL } from '../data/seedPortal';
import type {
  AssetLoan,
  AuthUser,
  FinanceEntry,
  FoodProgram,
  PortalSnapshot,
  Publication,
  RtAccountSummary,
} from '../types';

const STORAGE_KEY = 'rw18_static_portal_v1';
const SESSION_STORAGE_KEY = 'rw18_static_session_v1';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

interface StoredCredential {
  id: string;
  username: string;
  displayName: string;
  role: 'admin_rw' | 'admin_rt';
  rtLabel?: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface StaticStoreState {
  adminRwAccount: StoredCredential | null;
  rtAccounts: StoredCredential[];
  lastLoanSequence: number;
  publications: Publication[];
  financeEntries: FinanceEntry[];
  assetLoans: AssetLoan[];
  foodProgram: FoodProgram;
}

interface StoredSession {
  token: string;
  user: AuthUser;
  expiresAt: number;
}

// Active session tokens live strictly in memory + tab-scoped sessionStorage (no passwords stored)
const activeSessions = new Map<string, StoredSession>();

function readStoredSession(): StoredSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.token || !parsed?.user || typeof parsed.expiresAt !== 'number') return null;
    if (Date.now() > parsed.expiresAt) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / privacy errors
  }
}

function getValidSession(token?: string | null): AuthUser | null {
  if (!token) return null;
  let session = activeSessions.get(token) || null;
  if (!session) {
    const persisted = readStoredSession();
    if (persisted && persisted.token === token) {
      activeSessions.set(token, persisted);
      session = persisted;
    }
  }
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(token);
    writeStoredSession(null);
    return null;
  }
  // Ensure the account still exists in current store state
  const state = readState();
  const stillExists =
    (state.adminRwAccount && state.adminRwAccount.id === session.user.id) ||
    state.rtAccounts.some((a) => a.id === session.user.id);
  if (!stillExists) {
    activeSessions.delete(token);
    writeStoredSession(null);
    return null;
  }
  return session.user;
}

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function randomHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${salt}:${password}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function createDefaultState(): StaticStoreState {
  return {
    adminRwAccount: null,
    rtAccounts: [],
    lastLoanSequence: SEED_PORTAL.lastLoanSequence,
    publications: structuredClone(SEED_PORTAL.publications),
    financeEntries: structuredClone(SEED_PORTAL.financeEntries),
    assetLoans: structuredClone(SEED_PORTAL.assetLoans),
    foodProgram: structuredClone(SEED_PORTAL.foodProgram),
  };
}

function readState(): StaticStoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<StaticStoreState>;
    return {
      adminRwAccount: parsed.adminRwAccount ?? null,
      rtAccounts: Array.isArray(parsed.rtAccounts) ? parsed.rtAccounts : [],
      lastLoanSequence:
        typeof parsed.lastLoanSequence === 'number'
          ? parsed.lastLoanSequence
          : SEED_PORTAL.lastLoanSequence,
      publications: Array.isArray(parsed.publications)
        ? parsed.publications
        : structuredClone(SEED_PORTAL.publications),
      financeEntries: Array.isArray(parsed.financeEntries)
        ? parsed.financeEntries
        : structuredClone(SEED_PORTAL.financeEntries),
      assetLoans: Array.isArray(parsed.assetLoans)
        ? parsed.assetLoans
        : structuredClone(SEED_PORTAL.assetLoans),
      foodProgram: parsed.foodProgram ?? structuredClone(SEED_PORTAL.foodProgram),
    };
  } catch {
    return createDefaultState();
  }
}

function writeState(state: StaticStoreState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    throw new Error('Penyimpanan browser penuh. Kurangi ukuran/jumlah foto yang diunggah.');
  }
}

function toAuthUser(account: StoredCredential): AuthUser {
  return {
    id: account.id,
    username: account.username,
    role: account.role,
    displayName: account.displayName,
    rtLabel: account.rtLabel,
  };
}

function issueToken(user: AuthUser): string {
  const token = `static_${randomHex(24)}`;
  const session: StoredSession = {
    token,
    user,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  activeSessions.set(token, session);
  writeStoredSession(session);
  return token;
}

function requireUser(token?: string | null): AuthUser {
  if (!token) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
  const user = getValidSession(token);
  if (!user) throw new Error('Sesi login telah berakhir. Silakan masuk kembali.');
  return user;
}

function requireAdminRw(token?: string | null): AuthUser {
  const user = requireUser(token);
  if (user.role !== 'admin_rw') {
    throw new Error('Akses ditolak. Fitur ini khusus Admin RW.');
  }
  return user;
}

function requireAdminRt(token?: string | null): AuthUser {
  const user = requireUser(token);
  if (user.role !== 'admin_rt') {
    throw new Error('Akses ditolak. Pengisian form peminjaman aset khusus Admin RT.');
  }
  return user;
}

function formatReceiptNumber(sequenceNo: number, dateStr: string): string {
  const [yStr, mStr] = dateStr.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || 1;
  const roman = ROMAN_MONTHS[month - 1] || 'I';
  return `${String(sequenceNo).padStart(3, '0')}/RW18-ASET/${roman}/${year}`;
}

function createFinanceEntryFromLoan(loan: AssetLoan): FinanceEntry {
  const [yStr, mStr] = loan.borrowDate.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || 1;
  const quarter = Math.ceil(month / 3);
  const rtShare = Math.round(loan.donationAmount * 0.2);
  const rwShare = Math.round(loan.donationAmount * 0.2);
  const maintShare = loan.donationAmount - rtShare - rwShare;
  return {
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
    createdAt: new Date().toISOString(),
  };
}

export const staticApi = {
  replaceSnapshot(snapshot: PortalSnapshot): void {
    const state = readState();
    state.publications = [...snapshot.publications];
    state.financeEntries = [...snapshot.financeEntries];
    state.assetLoans = [...snapshot.assetLoans];
    state.foodProgram = { ...snapshot.foodProgram };
    const maxSeq = snapshot.assetLoans.reduce(
      (max, l) => Math.max(max, Number(l.sequenceNo) || 0),
      0,
    );
    state.lastLoanSequence = Math.max(maxSeq, (snapshot.nextSequenceNo || 1) - 1);
    writeState(state);
  },

  async getPortal(): Promise<PortalSnapshot> {
    const state = readState();
    return {
      publications: [...state.publications].sort((a, b) => b.date.localeCompare(a.date)),
      financeEntries: [...state.financeEntries].sort((a, b) => a.date.localeCompare(b.date)),
      assetLoans: [...state.assetLoans].sort((a, b) => b.sequenceNo - a.sequenceNo),
      foodProgram: state.foodProgram,
      nextSequenceNo: state.lastLoanSequence + 1,
    };
  },

  async getAuthStatus(token?: string | null) {
    const state = readState();
    const user = getValidSession(token);
    return {
      needsSetup: !state.adminRwAccount,
      envConfigured: false,
      hasRtAccounts: state.rtAccounts.length > 0,
      user,
    };
  },

  async setupAdminRw(payload: { username: string; password: string; displayName?: string }) {
    const state = readState();
    if (state.adminRwAccount) {
      throw new Error('Akun Admin RW sudah dibuat.');
    }
    const username = payload.username.trim();
    if (username.length < 3) throw new Error('Nama akun minimal 3 karakter.');
    if (payload.password.length < 6) throw new Error('Password minimal 6 karakter.');

    const salt = randomHex(16);
    const passwordHash = await hashPassword(payload.password, salt);
    const account: StoredCredential = {
      id: `rw-${randomHex(6)}`,
      username,
      displayName: payload.displayName?.trim() || 'Admin RW 18',
      role: 'admin_rw',
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    state.adminRwAccount = account;
    writeState(state);

    const user = toAuthUser(account);
    return { token: issueToken(user), user };
  },

  async login(payload: { username: string; password: string }) {
    const state = readState();
    const targetUsername = payload.username.trim().toLowerCase();
    const candidates: StoredCredential[] = [
      ...(state.adminRwAccount ? [state.adminRwAccount] : []),
      ...state.rtAccounts,
    ];
    const match = candidates.find((a) => a.username.toLowerCase() === targetUsername);
    if (!match) {
      throw new Error('Nama akun atau password salah.');
    }
    const candidateHash = await hashPassword(payload.password, match.salt);
    if (candidateHash !== match.passwordHash) {
      throw new Error('Nama akun atau password salah.');
    }
    const user = toAuthUser(match);
    return { token: issueToken(user), user };
  },

  async logout(token?: string | null) {
    if (token) activeSessions.delete(token);
    writeStoredSession(null);
    return { ok: true };
  },

  async getRtAccounts(token: string) {
    requireAdminRw(token);
    const state = readState();
    const accounts: RtAccountSummary[] = state.rtAccounts
      .map((a) => ({
        id: a.id,
        username: a.username,
        rtLabel: a.rtLabel || '',
        createdAt: a.createdAt,
      }))
      .sort((a, b) => a.rtLabel.localeCompare(b.rtLabel));
    return { accounts };
  },

  async createRtAccount(
    payload: { username: string; password: string; rtLabel: string },
    token: string,
  ) {
    const res = await this.saveRtAccountsBatch([payload], token);
    const saved = res.accounts.find((a) => a.rtLabel === payload.rtLabel);
    if (!saved) throw new Error('Gagal menyimpan akun RT.');
    return { account: saved, updated: true };
  },

  async saveRtAccountsBatch(
    accounts: Array<{ username: string; password: string; rtLabel: string }>,
    token: string,
  ) {
    requireAdminRw(token);
    const state = readState();
    let savedCount = 0;

    for (const item of accounts) {
      const username = item.username.trim();
      const rtLabel = item.rtLabel.trim();
      if (username.length < 3) {
        throw new Error(`Nama akun untuk ${rtLabel} minimal 3 karakter.`);
      }
      if (item.password.length < 6) {
        throw new Error(`Password untuk ${rtLabel} minimal 6 karakter.`);
      }
      if (
        state.adminRwAccount &&
        state.adminRwAccount.username.toLowerCase() === username.toLowerCase()
      ) {
        throw new Error(`Username "${username}" sudah digunakan oleh Admin RW.`);
      }
      const conflict = state.rtAccounts.find(
        (a) => a.rtLabel !== rtLabel && a.username.toLowerCase() === username.toLowerCase(),
      );
      if (conflict) {
        throw new Error(`Username "${username}" sudah dipakai oleh ${conflict.rtLabel}.`);
      }

      const salt = randomHex(16);
      const passwordHash = await hashPassword(item.password, salt);
      const existingIdx = state.rtAccounts.findIndex((a) => a.rtLabel === rtLabel);
      const next: StoredCredential = {
        id: existingIdx >= 0 ? state.rtAccounts[existingIdx].id : `rt-${randomHex(6)}`,
        username,
        displayName: `Admin ${rtLabel}`,
        role: 'admin_rt',
        rtLabel,
        salt,
        passwordHash,
        createdAt:
          existingIdx >= 0 ? state.rtAccounts[existingIdx].createdAt : new Date().toISOString(),
      };
      if (existingIdx >= 0) {
        state.rtAccounts[existingIdx] = next;
      } else {
        state.rtAccounts.push(next);
      }
      savedCount += 1;
    }

    writeState(state);
    const summaries: RtAccountSummary[] = state.rtAccounts
      .map((a) => ({
        id: a.id,
        username: a.username,
        rtLabel: a.rtLabel || '',
        createdAt: a.createdAt,
      }))
      .sort((a, b) => a.rtLabel.localeCompare(b.rtLabel));
    return { accounts: summaries, savedCount };
  },

  async deleteRtAccount(id: string, token: string) {
    requireAdminRw(token);
    const state = readState();
    state.rtAccounts = state.rtAccounts.filter((a) => a.id !== id);
    writeState(state);
    return { ok: true };
  },

  async createPublication(payload: Partial<Publication>, token: string) {
    requireAdminRw(token);
    const state = readState();
    const now = new Date().toISOString();
    const publication: Publication = {
      id: `pub-${randomHex(6)}`,
      title: String(payload.title || '').trim(),
      category: (payload.category || 'Pengumuman') as Publication['category'],
      date: payload.date || now.slice(0, 10),
      location: String(payload.location || '').trim(),
      summary: String(payload.summary || '').trim(),
      content: String(payload.content || '').trim(),
      author: String(payload.author || 'Admin RW 18').trim(),
      photos: Array.isArray(payload.photos) ? payload.photos.slice(0, 10) : [],
      youtubeUrl: String(payload.youtubeUrl || '').trim(),
      isFeatured: Boolean(payload.isFeatured),
      createdAt: now,
      updatedAt: now,
    };
    if (publication.isFeatured) {
      state.publications = state.publications.map((p) => ({ ...p, isFeatured: false }));
    }
    state.publications.unshift(publication);
    writeState(state);
    return { publication };
  },

  async updatePublication(id: string, payload: Partial<Publication>, token: string) {
    requireAdminRw(token);
    const state = readState();
    const idx = state.publications.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error('Publikasi tidak ditemukan.');

    if (payload.isFeatured) {
      state.publications = state.publications.map((p) => ({ ...p, isFeatured: false }));
    }
    const current = state.publications[idx];
    const updated: Publication = {
      ...current,
      ...payload,
      id: current.id,
      photos: Array.isArray(payload.photos) ? payload.photos.slice(0, 10) : current.photos,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    state.publications[idx] = updated;
    writeState(state);
    return { publication: updated };
  },

  async deletePublication(id: string, token: string) {
    requireAdminRw(token);
    const state = readState();
    state.publications = state.publications.filter((p) => p.id !== id);
    writeState(state);
    return { ok: true };
  },

  async createFinanceEntry(payload: Partial<FinanceEntry>, token: string) {
    const user = requireAdminRw(token);
    const state = readState();
    const date = payload.date || new Date().toISOString().slice(0, 10);
    const [yStr, mStr] = date.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const month = Number(mStr) || 1;
    const entry: FinanceEntry = {
      id: `fin-${randomHex(6)}`,
      date,
      year,
      month,
      quarter: Math.ceil(month / 3),
      type: payload.type === 'pengeluaran' ? 'pengeluaran' : 'pemasukan',
      category: String(payload.category || 'Umum').trim(),
      description: String(payload.description || '').trim(),
      amount: Math.max(0, Math.round(Number(payload.amount) || 0)),
      referenceNo: String(payload.referenceNo || '').trim(),
      createdBy: user.displayName,
      createdAt: new Date().toISOString(),
    };
    state.financeEntries.push(entry);
    writeState(state);
    return { entry };
  },

  async updateFinanceEntry(id: string, payload: Partial<FinanceEntry>, token: string) {
    requireAdminRw(token);
    const state = readState();
    const idx = state.financeEntries.findIndex((f) => f.id === id);
    if (idx < 0) throw new Error('Data keuangan tidak ditemukan.');

    const current = state.financeEntries[idx];
    const date = payload.date || current.date;
    const [yStr, mStr] = date.split('-');
    const year = Number(yStr) || current.year;
    const month = Number(mStr) || current.month;
    const updated: FinanceEntry = {
      ...current,
      ...payload,
      id: current.id,
      date,
      year,
      month,
      quarter: Math.ceil(month / 3),
      amount:
        payload.amount !== undefined
          ? Math.max(0, Math.round(Number(payload.amount) || 0))
          : current.amount,
      createdAt: current.createdAt,
    };
    state.financeEntries[idx] = updated;
    writeState(state);
    return { entry: updated };
  },

  async deleteFinanceEntry(id: string, token: string) {
    requireAdminRw(token);
    const state = readState();
    state.financeEntries = state.financeEntries.filter((f) => f.id !== id);
    writeState(state);
    return { ok: true };
  },

  async createLoan(
    payload: {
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
    },
    token: string,
  ) {
    const user = requireAdminRt(token);
    const state = readState();
    const seq = state.lastLoanSequence + 1;
    state.lastLoanSequence = seq;

    const loan: AssetLoan = {
      id: `loan-${randomHex(6)}`,
      receiptNumber: formatReceiptNumber(seq, payload.borrowDate),
      sequenceNo: seq,
      applicantName: payload.applicantName.trim(),
      block: payload.block.trim(),
      rt: payload.rt.trim(),
      purpose: payload.purpose.trim(),
      itemType: payload.itemType,
      itemCustom: payload.itemCustom?.trim() || '',
      quantity: Math.max(1, Math.round(Number(payload.quantity) || 1)),
      borrowDate: payload.borrowDate,
      returnDate: payload.returnDate,
      donationAmount: Math.max(0, Math.round(Number(payload.donationAmount) || 0)),
      status: 'pending',
      submittedByAccount: user.username,
      createdAt: new Date().toISOString(),
    };
    state.assetLoans.unshift(loan);

    let financeEntry: FinanceEntry | null = null;
    if (loan.donationAmount > 0) {
      financeEntry = createFinanceEntryFromLoan(loan);
      state.financeEntries.push(financeEntry);
    }

    writeState(state);
    return { loan, financeEntry };
  },

  async approveLoan(id: string, token: string) {
    const user = requireAdminRw(token);
    const state = readState();
    const loan = state.assetLoans.find((l) => l.id === id);
    if (!loan) throw new Error('Data peminjaman tidak ditemukan.');
    loan.status = 'approved';
    loan.approvedBy = user.displayName;
    loan.approvedAt = new Date().toISOString();

    let financeEntry: FinanceEntry | null =
      state.financeEntries.find((f) => f.sourceRef === loan.id) || null;
    if (!financeEntry && loan.donationAmount > 0) {
      financeEntry = createFinanceEntryFromLoan(loan);
      state.financeEntries.push(financeEntry);
    }

    writeState(state);
    return { loan, financeEntry };
  },

  async rejectLoan(id: string, token: string) {
    const user = requireAdminRw(token);
    const state = readState();
    const loan = state.assetLoans.find((l) => l.id === id);
    if (!loan) throw new Error('Data peminjaman tidak ditemukan.');
    loan.status = 'rejected';
    loan.approvedBy = user.displayName;
    loan.approvedAt = new Date().toISOString();
    state.financeEntries = state.financeEntries.filter((f) => f.sourceRef !== loan.id);
    writeState(state);
    return { loan };
  },

  async deleteLoan(id: string, token: string) {
    requireAdminRw(token);
    const state = readState();
    state.assetLoans = state.assetLoans.filter((l) => l.id !== id);
    state.financeEntries = state.financeEntries.filter((f) => f.sourceRef !== id);
    writeState(state);
    return { ok: true };
  },

  async updateFoodProgram(payload: Omit<FoodProgram, 'updatedAt'>, token: string) {
    requireAdminRw(token);
    const state = readState();
    const foodProgram: FoodProgram = {
      ...payload,
      updatedAt: new Date().toISOString(),
    };
    state.foodProgram = foodProgram;
    writeState(state);
    return { foodProgram };
  },
};
