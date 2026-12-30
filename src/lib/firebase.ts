import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as fbSignOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getFirestore,
  limit,
  query,
  writeBatch,
  getDocs,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { PortalSnapshot } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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
  return signInWithPopup(auth, provider);
}

export async function signOutGoogle() {
  return fbSignOut(auth);
}

export async function pushSnapshotToFirestore(snapshot: PortalSnapshot): Promise<number> {
  let count = 0;
  const batch = writeBatch(db);

  try {
    for (const pub of snapshot.publications.slice(0, 50)) {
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
        // Avoid pushing large inline base64 blobs exceeding 1MB doc cap
        photos: pub.photos.filter((p) => !p.startsWith('data:') || p.length < 50000).slice(0, 10),
        youtubeUrl: (pub.youtubeUrl || '').slice(0, 300),
        isFeatured: pub.isFeatured,
        createdAt: pub.createdAt,
        updatedAt: pub.updatedAt,
      });
      count += 1;
    }

    for (const entry of snapshot.financeEntries.slice(0, 150)) {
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
      count += 1;
    }

    for (const loan of snapshot.assetLoans.slice(0, 150)) {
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
      count += 1;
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
    count += 1;

    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batchSync');
  }
}

export async function checkCloudPublicationCount(): Promise<number> {
  try {
    const q = query(collection(db, 'publications'), limit(50));
    const snap = await getDocs(q);
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publications');
  }
}
