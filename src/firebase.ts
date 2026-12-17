import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Blueprint Validation Synchronicity Constants (match firebase-blueprint.json & firestore.rules)
const MAX_DISPLAY_NAME = 40;
const MAX_EMAIL = 160;
const SPECIES_PATTERN = /^[a-z_]{2,40}$/;
const ID_PATTERN = /^[a-zA-Z0-9_\-]{1,128}$/;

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
  path: string | null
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

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  email: string;
  preferredLang: 'en' | 'am';
  highestWin: number;
  totalBigCatches: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CloudCatchRecord {
  id: string;
  uid: string;
  speciesId: string;
  multiplier: number;
  payout: number;
  createdAtMs: number;
}

export interface CloudLeaderboardEntry {
  uid: string;
  displayName: string;
  bestPayout: number;
  bestMultiplier: number;
  totalBigCatches: number;
}

function sanitizeDisplayName(raw: string | null | undefined, fallback = 'Player'): string {
  const cleaned = (raw ?? '').trim().slice(0, MAX_DISPLAY_NAME);
  return cleaned.length >= 1 ? cleaned : fallback;
}

export function subscribeFirebaseAuth(
  cb: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await firebaseSignOut(auth);
}

export async function ensureCloudUserProfile(
  user: User,
  preferredLang: 'en' | 'am'
): Promise<CloudUserProfile | null> {
  if (!user.emailVerified || !ID_PATTERN.test(user.uid) || !user.email) {
    return null;
  }
  const email = user.email.trim().slice(0, MAX_EMAIL);
  const displayName = sanitizeDisplayName(user.displayName, email.split('@')[0]);
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        preferredLang,
        highestWin: 0,
        totalBigCatches: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return {
      uid: user.uid,
      displayName,
      email,
      preferredLang,
      highestWin: 0,
      totalBigCatches: 0,
    };
  }

  const data = snap.data() as CloudUserProfile;
  if (data.displayName !== displayName || data.preferredLang !== preferredLang) {
    try {
      await updateDoc(userRef, {
        displayName,
        preferredLang,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }
  return data;
}

export async function syncLanguageToCloud(
  user: User | null,
  preferredLang: 'en' | 'am'
): Promise<boolean> {
  if (!user || !user.emailVerified || !ID_PATTERN.test(user.uid)) return false;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return false;
    const data = snap.data() as CloudUserProfile;
    if (data.preferredLang === preferredLang) return true;
    await updateDoc(userRef, {
      preferredLang,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function recordTrophyCatchToCloud(params: {
  user: User;
  speciesId: string;
  multiplier: number;
  payout: number;
  currentProfile: CloudUserProfile | null;
}): Promise<CloudUserProfile | null> {
  const { user, speciesId, multiplier, payout, currentProfile } = params;
  if (!user.emailVerified || !ID_PATTERN.test(user.uid) || !user.email) return currentProfile;
  if (!SPECIES_PATTERN.test(speciesId)) return currentProfile;

  const cleanMultiplier = Math.max(20, Math.min(1000, Math.round(multiplier)));
  const cleanPayout = Math.max(10, Math.min(5_000_000, Math.round(payout)));
  const displayName = sanitizeDisplayName(
    user.displayName,
    user.email.split('@')[0]
  );

  const catchId = `catch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const userRef = doc(db, 'users', user.uid);
  const catchRef = doc(db, 'users', user.uid, 'catches', catchId);
  const lbRef = doc(db, 'leaderboard', user.uid);

  const prevHighest = currentProfile?.highestWin ?? 0;
  const prevCatches = currentProfile?.totalBigCatches ?? 0;
  const nextHighest = Math.max(prevHighest, cleanPayout);
  const nextCatches = prevCatches + 1;

  let lbSnap;
  try {
    lbSnap = await getDoc(lbRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `leaderboard/${user.uid}`);
  }

  const batch = writeBatch(db);

  if (!currentProfile) {
    batch.set(userRef, {
      uid: user.uid,
      displayName,
      email: user.email.trim().slice(0, MAX_EMAIL),
      preferredLang: 'en',
      highestWin: cleanPayout,
      totalBigCatches: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(userRef, {
      highestWin: nextHighest,
      totalBigCatches: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(catchRef, {
    uid: user.uid,
    speciesId,
    multiplier: cleanMultiplier,
    payout: cleanPayout,
    createdAt: serverTimestamp(),
  });

  if (!lbSnap.exists()) {
    batch.set(lbRef, {
      uid: user.uid,
      displayName,
      bestPayout: nextHighest,
      bestMultiplier: cleanMultiplier,
      totalBigCatches: nextCatches,
      updatedAt: serverTimestamp(),
    });
  } else {
    const prevLb = lbSnap.data() as CloudLeaderboardEntry;
    batch.update(lbRef, {
      displayName,
      bestPayout: Math.max(prevLb.bestPayout ?? 0, cleanPayout),
      bestMultiplier: Math.max(prevLb.bestMultiplier ?? 0, cleanMultiplier),
      totalBigCatches: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/catches/${catchId}`);
  }

  return {
    uid: user.uid,
    displayName,
    email: user.email.trim().slice(0, MAX_EMAIL),
    preferredLang: currentProfile?.preferredLang ?? 'en',
    highestWin: nextHighest,
    totalBigCatches: nextCatches,
  };
}

export async function fetchPersonalCatches(user: User): Promise<CloudCatchRecord[]> {
  if (!user.emailVerified || !ID_PATTERN.test(user.uid)) return [];
  const path = `users/${user.uid}/catches`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'catches'),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as {
        uid: string;
        speciesId: string;
        multiplier: number;
        payout: number;
        createdAt?: Timestamp;
      };
      return {
        id: d.id,
        uid: data.uid,
        speciesId: data.speciesId,
        multiplier: data.multiplier,
        payout: data.payout,
        createdAtMs: data.createdAt ? data.createdAt.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCloudLeaderboard(user: User): Promise<CloudLeaderboardEntry[]> {
  if (!user.emailVerified) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      orderBy('bestPayout', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CloudLeaderboardEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
