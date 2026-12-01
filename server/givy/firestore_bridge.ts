import type { SessionMemoryState } from '../../src/types/givy';
import { isPrintableAsciiSingleLine } from '../../src/lib/firebaseConfigValidation';
import {
  mergeSessionMemories,
  resolveCustomerMemoryDocPaths,
} from '../../src/utils/conversationMemory';

const PROJECT_ID_REGEX = /^[a-z][a-z0-9-]{2,62}[a-z0-9]$/;
const API_KEY_REGEX = /^[A-Za-z0-9_-]{10,120}$/;

export interface ServerFirestoreConfig {
  configured: boolean;
  projectId?: string;
  apiKey?: string;
}

export function resolveServerFirestoreConfig(
  env: Record<string, string | undefined> = process.env
): ServerFirestoreConfig {
  const rawProjectId = (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const rawApiKey = (env.FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY || '').trim();

  if (
    !isPrintableAsciiSingleLine(rawProjectId) ||
    !PROJECT_ID_REGEX.test(rawProjectId) ||
    !isPrintableAsciiSingleLine(rawApiKey) ||
    !API_KEY_REGEX.test(rawApiKey)
  ) {
    return { configured: false };
  }

  return {
    configured: true,
    projectId: rawProjectId,
    apiKey: rawApiKey,
  };
}

export type FirestoreRestValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

export function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return null;
  const v = val as Record<string, unknown>;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return String(v.stringValue);
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('arrayValue' in v && v.arrayValue && typeof v.arrayValue === 'object') {
    const arr = (v.arrayValue as { values?: unknown[] }).values;
    return Array.isArray(arr) ? arr.map((item) => decodeFirestoreValue(item)) : [];
  }
  if ('mapValue' in v && v.mapValue && typeof v.mapValue === 'object') {
    const fields = (v.mapValue as { fields?: Record<string, unknown> }).fields;
    return decodeFirestoreFields(fields);
  }
  return null;
}

export function decodeFirestoreFields(
  fields?: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [key, val] of Object.entries(fields)) {
    out[key] = decodeFirestoreValue(val);
  }
  return out;
}

export function encodeFirestoreValue(value: unknown): FirestoreRestValue {
  if (value === null || value === undefined || typeof value === 'function') {
    return { nullValue: null };
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { nullValue: null };
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (value instanceof Date) {
    return { stringValue: value.toISOString() };
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map((item) => encodeFirestoreValue(item)),
      },
    };
  }
  if (typeof value === 'object') {
    return {
      mapValue: {
        fields: encodeFirestoreFields(value as Record<string, unknown>),
      },
    };
  }
  return { stringValue: String(value) };
}

export function encodeFirestoreFields(
  obj: Record<string, unknown>
): Record<string, FirestoreRestValue> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined && typeof val !== 'function') {
      fields[key] = encodeFirestoreValue(val);
    }
  }
  return fields;
}

export interface ServerFirestoreBridge {
  isConfigured(): boolean;
  getProjectId(): string | null;
  fetchDocument(docPath: string, timeoutMs?: number): Promise<Record<string, unknown> | null>;
  saveDocument(docPath: string, data: Record<string, unknown>, timeoutMs?: number): Promise<boolean>;
  fetchStoreMainData(forceRefresh?: boolean): Promise<Record<string, unknown> | null>;
  hydrateCustomerMemory(localMemory: SessionMemoryState): Promise<SessionMemoryState>;
  persistCustomerMemory(memory: SessionMemoryState): Promise<void>;
}

export function createServerFirestoreBridge(options?: {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): ServerFirestoreBridge {
  const cfg = resolveServerFirestoreConfig(options?.env);
  const fetchFn = options?.fetchImpl ?? globalThis.fetch;

  let storeCache: { data: Record<string, unknown> | null; fetchedAt: number } = {
    data: null,
    fetchedAt: 0,
  };
  const STORE_CACHE_TTL_MS = 15_000;

  const buildDocUrl = (docPath: string): string | null => {
    if (!cfg.configured || !cfg.projectId || !cfg.apiKey) return null;
    const clean = String(docPath || '').trim().replace(/^\/+|\/+$/g, '');
    if (!clean || clean.split('/').length % 2 !== 0) return null;
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/${clean}?key=${encodeURIComponent(cfg.apiKey)}`;
  };

  return {
    isConfigured() {
      return cfg.configured;
    },

    getProjectId() {
      return cfg.projectId || null;
    },

    async fetchDocument(docPath, timeoutMs = 1200) {
      const url = buildDocUrl(docPath);
      if (!url || typeof fetchFn !== 'function') return null;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchFn(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const json = (await res.json()) as { fields?: Record<string, unknown> };
        if (!json?.fields) return null;
        return decodeFirestoreFields(json.fields);
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },

    async saveDocument(docPath, data, timeoutMs = 1800) {
      const url = buildDocUrl(docPath);
      if (!url || typeof fetchFn !== 'function') return false;

      const keys = Object.keys(data).filter((k) => data[k] !== undefined);
      if (keys.length === 0) return false;
      const maskQuery = keys
        .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
        .join('&');
      const patchUrl = `${url}&${maskQuery}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchFn(patchUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ fields: encodeFirestoreFields(data) }),
          signal: controller.signal,
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
      }
    },

    async fetchStoreMainData(forceRefresh = false) {
      if (!cfg.configured) return null;
      const now = Date.now();
      if (!forceRefresh && storeCache.data && now - storeCache.fetchedAt < STORE_CACHE_TTL_MS) {
        return storeCache.data;
      }
      const data = await this.fetchDocument('wageeh_mobile_store/main_data', 1400);
      if (data) {
        storeCache = { data, fetchedAt: now };
      }
      return storeCache.data;
    },

    async hydrateCustomerMemory(localMemory) {
      if (!cfg.configured) return localMemory;
      const { allDocPaths } = resolveCustomerMemoryDocPaths(localMemory);
      if (allDocPaths.length === 0) return localMemory;

      const results = await Promise.all(
        allDocPaths.map((p) => this.fetchDocument(p, 900))
      );
      let merged = localMemory;
      for (const docData of results) {
        if (docData) {
          merged = mergeSessionMemories(merged, docData as Partial<SessionMemoryState>);
        }
      }
      return merged;
    },

    async persistCustomerMemory(memory) {
      if (!cfg.configured) return;
      const { allDocPaths } = resolveCustomerMemoryDocPaths(memory);
      const safeMemory: Record<string, unknown> = {
        ...memory,
        lastUpdatedAt: memory.lastUpdatedAt || new Date().toISOString(),
      };
      await Promise.all(
        allDocPaths.map((p) => this.saveDocument(p, safeMemory, 1800))
      );
    },
  };
}
