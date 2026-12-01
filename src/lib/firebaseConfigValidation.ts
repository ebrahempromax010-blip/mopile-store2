export interface RawFirebaseWebConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  measurementId?: string;
}

export interface SanitizedFirebaseWebConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
}

export type FirebaseConfigValidationReason = 'ok' | 'missing_env' | 'invalid_env_format';

export interface FirebaseConfigValidationResult {
  valid: boolean;
  reason: FirebaseConfigValidationReason;
  config: SanitizedFirebaseWebConfig | null;
}

const FIREBASE_API_KEY_REGEX = /^[A-Za-z0-9_-]{10,120}$/;
const FIREBASE_PROJECT_ID_REGEX = /^[a-z][a-z0-9-]{2,62}[a-z0-9]$/;
const FIREBASE_APP_ID_REGEX = /^[0-9]+:[0-9]+:(web|android|ios):[A-Za-z0-9_-]+$/;
const FIREBASE_DOMAIN_REGEX = /^[A-Za-z0-9.-]+$/;
const FIREBASE_BUCKET_REGEX = /^[A-Za-z0-9._-]+$/;
const FIREBASE_SENDER_ID_REGEX = /^[0-9]{4,30}$/;
const FIREBASE_MEASUREMENT_ID_REGEX = /^G-[A-Z0-9]{4,20}$/;

export function isPrintableAsciiSingleLine(value: string): boolean {
  if (!value) return false;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x21 || code > 0x7e) {
      return false;
    }
  }
  return true;
}

function cleanOptionalField(value: unknown, pattern: RegExp): string | undefined {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return undefined;
  if (!isPrintableAsciiSingleLine(trimmed) || !pattern.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function validateFirebaseWebConfig(
  raw: RawFirebaseWebConfig
): FirebaseConfigValidationResult {
  const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '';
  const projectId = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
  const appId = typeof raw.appId === 'string' ? raw.appId.trim() : '';

  if (!apiKey && !projectId && !appId) {
    return { valid: false, reason: 'missing_env', config: null };
  }

  if (!apiKey || !projectId || !appId) {
    return { valid: false, reason: 'invalid_env_format', config: null };
  }

  if (
    !isPrintableAsciiSingleLine(apiKey) ||
    !FIREBASE_API_KEY_REGEX.test(apiKey) ||
    !isPrintableAsciiSingleLine(projectId) ||
    !FIREBASE_PROJECT_ID_REGEX.test(projectId) ||
    !isPrintableAsciiSingleLine(appId) ||
    !FIREBASE_APP_ID_REGEX.test(appId)
  ) {
    return { valid: false, reason: 'invalid_env_format', config: null };
  }

  const sanitized: SanitizedFirebaseWebConfig = {
    apiKey,
    projectId,
    appId,
  };

  const authDomain = cleanOptionalField(raw.authDomain, FIREBASE_DOMAIN_REGEX);
  const storageBucket = cleanOptionalField(raw.storageBucket, FIREBASE_BUCKET_REGEX);
  const messagingSenderId = cleanOptionalField(raw.messagingSenderId, FIREBASE_SENDER_ID_REGEX);
  const measurementId = cleanOptionalField(raw.measurementId, FIREBASE_MEASUREMENT_ID_REGEX);

  if (authDomain) sanitized.authDomain = authDomain;
  if (storageBucket) sanitized.storageBucket = storageBucket;
  if (messagingSenderId) sanitized.messagingSenderId = messagingSenderId;
  if (measurementId) sanitized.measurementId = measurementId;

  return { valid: true, reason: 'ok', config: sanitized };
}
