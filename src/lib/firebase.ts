import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as fbSignOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AssetLoan,
  FinanceEntry,
  FoodProgram,
  PortalSnapshot,
  Publication,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const ADMIN_RW_GOOGLE_EMAIL = '18jiwombangun@gmail.com';

const PUBLICATION_CATEGORIES = [
  'Infrastruktur',
  'Lingkungan',
  'Balai Warga',
  'Gotong Royong',
  'Pengumuman',
];
const FINANCE_TYPES = ['pemasukan', 'pengeluaran'];
const LOAN_STATUSES = ['pending', 'approved', 'rejected'];

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isVerifiedAdminGoogleSignedIn(): boolean {
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      auth.currentUser.email?.toLowerCase() === ADMIN_RW_GOOGLE_EMAIL,
  );
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export async function signInAdminGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provider);
}

export async function signOutGoogle() {
  return fbSignOut(auth);
}

function sanitizePhotosForFirestore(photos: string[]): {
  photos: string[];
  skippedLargeCount: number;
} {
  // Keep each publication document comfortably under Firestore's 1MB limit
  const MAX_TOTAL_BYTES = 700_000;
  let totalBytes = 0;
  let skippedLargeCount = 0;
  const kept: string[] = [];

  for (const raw of photos.slice(0, 10)) {
    if (!raw) continue;
    if (!raw.startsWith('data:')) {
      kept.push(raw.slice(0, 500));
      continue;
    }
    if (totalBytes + raw.length <= MAX_TOTAL_BYTES) {
      kept.push(raw);
      totalBytes += raw.length;
    } else {
      skippedLargeCount += 1;
    }
  }
  return { photos: kept, skippedLargeCount };
}

/**
 * Fetches the live shared portal data from Cloud Firestore.
 * Returns null if Cloud Firestore has no documents yet.
 */
export async function fetchPortalFromFirestore(): Promise<PortalSnapshot | null> {
  try {
    const [pubSnap, finSnap, loanSnap, foodSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'publications'),
          where('category', 'in', PUBLICATION_CATEGORIES),
          limit(100),
        ),
      ),
      getDocs(
        query(
          collection(db, 'financeEntries'),
          where('type', 'in', FINANCE_TYPES),
          limit(300),
        ),
      ),
      getDocs(
        query(
          collection(db, 'assetLoans'),
          where('status', 'in', LOAN_STATUSES),
          limit(250),
        ),
      ),
      getDoc(doc(db, 'foodProgram', 'peternakan-ayam')),
    ]);

    const isEmpty = pubSnap.empty && finSnap.empty && loanSnap.empty && !foodSnap.exists();
    if (isEmpty) {
      return null;
    }

    const publications: Publication[] = pubSnap.docs
      .map((d) => d.data() as Publication)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const financeEntries: FinanceEntry[] = finSnap.docs
      .map((d) => d.data() as FinanceEntry)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    const assetLoans: AssetLoan[] = loanSnap.docs
      .map((d) => d.data() as AssetLoan)
      .sort((a, b) => (b.sequenceNo || 0) - (a.sequenceNo || 0));

    const maxSeq = assetLoans.reduce((max, l) => Math.max(max, Number(l.sequenceNo) || 0), 0);

    const foodProgram: FoodProgram = foodSnap.exists()
      ? (foodSnap.data() as FoodProgram)
      : {
          statusLabel: 'COMING SOON',
          title: 'Program Ketahanan Pangan: Peternakan Ayam RW 18',
          subtitle:
            'Inisiatif kemandirian pangan berbasis lingkungan Perum BTU Blok GA untuk memperkuat ketersediaan protein warga serta menghasilkan kas produktif berkelanjutan.',
          targetPopulation: 250,
          estimatedCapital: 35000000,
          estimatedMonthlyCost: 6250000,
          estimatedMonthlyRevenue: 9400000,
          updatedAt: new Date().toISOString(),
        };

    return {
      publications,
      financeEntries,
      assetLoans,
      foodProgram,
      nextSequenceNo: maxSeq + 1,
    };
  } catch (error) {
    console.warn('Gagal membaca data dari Cloud Firestore:', error);
    return null;
  }
}

export interface SyncResult {
  writtenCount: number;
  deletedCount: number;
  skippedLargePhotos: number;
}

/**
 * Full reconciliation sync to Cloud Firestore (creates/updates current items
 * and deletes removed items so every device stays identical).
 */
export async function pushSnapshotToFirestore(snapshot: PortalSnapshot): Promise<SyncResult> {
  const batch = writeBatch(db);
  let writtenCount = 0;
  let deletedCount = 0;
  let skippedLargePhotos = 0;

  try {
    // Load existing IDs so deletions also replicate across devices
    const [existingPubs, existingFin, existingLoans] = await Promise.all([
      getDocs(
        query(
          collection(db, 'publications'),
          where('category', 'in', PUBLICATION_CATEGORIES),
          limit(100),
        ),
      ),
      getDocs(
        query(
          collection(db, 'financeEntries'),
          where('type', 'in', FINANCE_TYPES),
          limit(300),
        ),
      ),
      getDocs(
        query(
          collection(db, 'assetLoans'),
          where('status', 'in', LOAN_STATUSES),
          limit(250),
        ),
      ),
    ]);

    const keepPubIds = new Set<string>();
    for (const pub of snapshot.publications.slice(0, 50)) {
      keepPubIds.add(pub.id);
      const { photos, skippedLargeCount } = sanitizePhotosForFirestore(pub.photos || []);
      skippedLargePhotos += skippedLargeCount;
      const ref = doc(db, 'publications', pub.id);
      batch.set(ref, {
        id: pub.id,
        title: pub.title.slice(0, 200),
        category: pub.category,
        date: pub.date,
        location: (pub.location || '').slice(0, 150),
        summary: pub.summary.slice(0, 500),
        content: pub.content.slice(0, 10000),
        author: pub.author.slice(0, 100),
        photos,
        youtubeUrl: (pub.youtubeUrl || '').slice(0, 300),
        isFeatured: pub.isFeatured,
        createdAt: pub.createdAt,
        updatedAt: pub.updatedAt,
      });
      writtenCount += 1;
    }
    for (const docSnap of existingPubs.docs) {
      if (!keepPubIds.has(docSnap.id)) {
        batch.delete(docSnap.ref);
        deletedCount += 1;
      }
    }

    const keepFinIds = new Set<string>();
    for (const entry of snapshot.financeEntries.slice(0, 150)) {
      keepFinIds.add(entry.id);
      const ref = doc(db, 'financeEntries', entry.id);
      batch.set(ref, {
        id: entry.id,
        date: entry.date,
        year: entry.year,
        month: entry.month,
        quarter: entry.quarter,
        type: entry.type,
        category: entry.category.slice(0, 120),
        description: entry.description.slice(0, 400),
        amount: entry.amount,
        sourceRef: (entry.sourceRef || '').slice(0, 128),
        referenceNo: (entry.referenceNo || '').slice(0, 80),
        createdBy: entry.createdBy.slice(0, 100),
        createdAt: entry.createdAt,
      });
      writtenCount += 1;
    }
    for (const docSnap of existingFin.docs) {
      if (!keepFinIds.has(docSnap.id)) {
        batch.delete(docSnap.ref);
        deletedCount += 1;
      }
    }

    const keepLoanIds = new Set<string>();
    for (const loan of snapshot.assetLoans.slice(0, 150)) {
      keepLoanIds.add(loan.id);
      const ref = doc(db, 'assetLoans', loan.id);
      batch.set(ref, {
        id: loan.id,
        receiptNumber: loan.receiptNumber.slice(0, 64),
        sequenceNo: loan.sequenceNo,
        applicantName: loan.applicantName.slice(0, 120),
        block: loan.block.slice(0, 40),
        rt: loan.rt.slice(0, 20),
        purpose: loan.purpose.slice(0, 300),
        itemType: loan.itemType.slice(0, 100),
        itemCustom: (loan.itemCustom || '').slice(0, 150),
        quantity: loan.quantity,
        borrowDate: loan.borrowDate,
        returnDate: loan.returnDate,
        donationAmount: loan.donationAmount,
        status: loan.status,
        submittedByAccount: loan.submittedByAccount.slice(0, 100),
        approvedBy: (loan.approvedBy || '').slice(0, 100),
        approvedAt: loan.approvedAt || '',
        createdAt: loan.createdAt,
      });
      writtenCount += 1;
    }
    for (const docSnap of existingLoans.docs) {
      if (!keepLoanIds.has(docSnap.id)) {
        batch.delete(docSnap.ref);
        deletedCount += 1;
      }
    }

    const foodRef = doc(db, 'foodProgram', 'peternakan-ayam');
    batch.set(foodRef, {
      statusLabel: snapshot.foodProgram.statusLabel.slice(0, 60),
      title: snapshot.foodProgram.title.slice(0, 200),
      subtitle: snapshot.foodProgram.subtitle.slice(0, 400),
      targetPopulation: snapshot.foodProgram.targetPopulation,
      estimatedCapital: snapshot.foodProgram.estimatedCapital,
      estimatedMonthlyCost: snapshot.foodProgram.estimatedMonthlyCost,
      estimatedMonthlyRevenue: snapshot.foodProgram.estimatedMonthlyRevenue,
      updatedAt: snapshot.foodProgram.updatedAt,
    });
    writtenCount += 1;

    await batch.commit();
    return { writtenCount, deletedCount, skippedLargePhotos };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batchSync');
  }
}

export async function checkCloudPublicationCount(): Promise<number> {
  try {
    const q = query(
      collection(db, 'publications'),
      where('category', 'in', PUBLICATION_CATEGORIES),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publications');
  }
}
