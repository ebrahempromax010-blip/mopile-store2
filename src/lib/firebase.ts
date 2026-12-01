import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  doc,
  getDoc,
  setDoc,
  getDocFromServer,
  onSnapshot,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { validateFirebaseWebConfig } from './firebaseConfigValidation';

const rawEnvConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '',
};

const validation = validateFirebaseWebConfig(rawEnvConfig);
const validatedConfig = validation.config;

export const FIREBASE_CONFIG_ISSUE = validation.valid ? null : validation.reason;
export const isFirebaseConfigured = Boolean(validation.valid && validatedConfig);
export const FIREBASE_PROJECT_ID = validatedConfig?.projectId || 'local-mode';
export const STORE_DOC_PATH = 'wageeh_mobile_store/main_data';

const app: FirebaseApp | null = (() => {
  if (!validatedConfig) return null;
  try {
    return initializeApp(validatedConfig);
  } catch {
    return null;
  }
})();

export let analytics: Analytics | null = null;
if (app && validatedConfig?.measurementId && typeof window !== 'undefined') {
  void isAnalyticsSupported()
    .then((supported) => {
      if (supported && app) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      analytics = null;
    });
}

// Use in-memory Firestore local cache (store state is already mirrored safely in localStorage),
// avoiding IndexedDB AbortError / Allocate target crashes in sandboxed iframes or restricted browsers.
export const db: Firestore | null = (() => {
  if (!app) return null;
  try {
    return initializeFirestore(app, {
      localCache: memoryLocalCache(),
    });
  } catch {
    try {
      return getFirestore(app);
    } catch {
      return null;
    }
  }
})();

export function sanitizeForFirestore(value: unknown): unknown {
  if (value === undefined || typeof value === 'function') {
    return null;
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item));
  }
  const cleaned: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (val !== undefined && typeof val !== 'function') {
      cleaned[key] = sanitizeForFirestore(val);
    }
  }
  return cleaned;
}

function getStoreDocRef(firestore: Firestore, docPath = STORE_DOC_PATH) {
  const cleanPath = String(docPath || '').trim().replace(/^\/+|\/+$/g, '');
  const parts = cleanPath.split('/').filter(Boolean);
  if (parts.length >= 2 && parts.length % 2 === 0) {
    return doc(firestore, parts[0], ...parts.slice(1));
  }
  return doc(firestore, 'apps_data', parts[0] || 'default_app');
}

export async function saveCloudData(data: unknown, docPath = STORE_DOC_PATH): Promise<void> {
  if (!db) return;
  const ref = getStoreDocRef(db, docPath);
  const safeData = sanitizeForFirestore(data) as Record<string, unknown>;
  await setDoc(ref, safeData, { merge: true });
}

export async function loadCloudData(
  docPath = STORE_DOC_PATH
): Promise<Record<string, unknown> | null> {
  if (!db) return null;
  try {
    const ref = getStoreDocRef(db, docPath);
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function verifyCloudConnection(docPath = STORE_DOC_PATH): Promise<{
  ok: boolean;
  exists: boolean;
  data?: Record<string, unknown>;
  error?: string;
}> {
  if (!db) {
    return {
      ok: false,
      exists: false,
      error:
        FIREBASE_CONFIG_ISSUE === 'invalid_env_format'
          ? 'قيمة متغيرات البيئة VITE_FIREBASE_* غير صالحة (تحتوي على نص أو كود غير قياسي) — يرجى إدخال المعرفات النصية الصحيحة فقط أو تركها فارغة للوضع المحلي.'
          : 'Firebase is not configured (running with local cache)',
    };
  }
  try {
    const ref = getStoreDocRef(db, docPath);
    const snap = await getDocFromServer(ref);
    return {
      ok: true,
      exists: snap.exists(),
      data: snap.exists() ? (snap.data() as Record<string, unknown>) : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      exists: false,
      error: err instanceof Error ? err.message : 'Cloud verification failed',
    };
  }
}

export interface SnapshotMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
  exists: boolean;
}

export function subscribeCloudData(
  onData: (data: Record<string, unknown> | null, meta: SnapshotMeta) => void,
  onError?: (err: unknown) => void,
  docPath = STORE_DOC_PATH
): () => void {
  if (!db) {
    if (typeof onData === 'function') {
      onData(null, { fromCache: true, hasPendingWrites: false, exists: false });
    }
    return () => {};
  }

  const firestore = db;
  let active = true;
  let currentUnsub: Unsubscribe | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryAttempt = 0;

  const start = () => {
    if (!active) return;
    if (currentUnsub) {
      currentUnsub();
      currentUnsub = null;
    }
    const ref = getStoreDocRef(firestore, docPath);
    currentUnsub = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snapshot) => {
        retryAttempt = 0;
        if (typeof onData === 'function') {
          onData(
            snapshot.exists() ? (snapshot.data() as Record<string, unknown>) : null,
            {
              fromCache: snapshot.metadata.fromCache,
              hasPendingWrites: snapshot.metadata.hasPendingWrites,
              exists: snapshot.exists(),
            }
          );
        }
      },
      (error) => {
        if (currentUnsub) {
          currentUnsub();
          currentUnsub = null;
        }
        if (typeof onError === 'function') onError(error);
        const code = (error as { code?: string } | null)?.code || '';
        const nonRetryable =
          code === 'permission-denied' ||
          code === 'unauthenticated' ||
          code === 'invalid-argument';
        if (active && !nonRetryable) {
          const delayMs = Math.min(30_000, 3000 * Math.pow(2, retryAttempt));
          retryAttempt = Math.min(retryAttempt + 1, 4);
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(start, delayMs);
        }
      }
    );
  };

  start();

  return () => {
    active = false;
    if (retryTimer) clearTimeout(retryTimer);
    if (currentUnsub) currentUnsub();
  };
}
