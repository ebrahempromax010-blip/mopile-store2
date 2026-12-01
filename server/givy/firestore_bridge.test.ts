import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createServerFirestoreBridge,
  decodeFirestoreFields,
  encodeFirestoreFields,
  resolveServerFirestoreConfig,
} from './firestore_bridge';
import { createEmptySessionMemory } from '../../src/utils/conversationMemory';

test('resolveServerFirestoreConfig validates ASCII projectId & apiKey and ignores malformed values', () => {
  const invalid = resolveServerFirestoreConfig({
    VITE_FIREBASE_PROJECT_ID: 'import { initializeApp } // عربي',
    VITE_FIREBASE_API_KEY: 'AIzaSyValidKey1234567',
  });
  assert.equal(invalid.configured, false);

  const valid = resolveServerFirestoreConfig({
    VITE_FIREBASE_PROJECT_ID: 'wageeh-store-prod',
    VITE_FIREBASE_API_KEY: 'AIzaSyValidKey1234567',
  });
  assert.equal(valid.configured, true);
  assert.equal(valid.projectId, 'wageeh-store-prod');
});

test('encodeFirestoreFields and decodeFirestoreFields round-trip nested store & memory payloads', () => {
  const sample = {
    customerName: 'كريم أحمد',
    turnCount: 4,
    lastBudgetEgp: 25000.5,
    active: true,
    preferredBrands: ['Samsung', 'Apple'],
    nested: { city: 'الجيزة', verified: true },
  };
  const encoded = encodeFirestoreFields(sample);
  const decoded = decodeFirestoreFields(encoded);
  assert.deepEqual(decoded, sample);
});

test('createServerFirestoreBridge hydrates and persists isolated customer memories across browser/phone paths', async () => {
  const calls: Array<{ url: string; method: string }> = [];
  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method || 'GET';
    calls.push({ url, method });

    if (method === 'GET' && url.includes('phone_01012345678')) {
      return new Response(
        JSON.stringify({
          fields: encodeFirestoreFields({
            sessionId: 'usr_other_phone',
            customerName: 'كريم',
            customerPhone: '01012345678',
            preferredBrands: ['Samsung'],
            recentModels: ['Galaxy S25 Ultra'],
            turnCount: 5,
            lastUpdatedAt: '2026-12-01T10:00:00.000Z',
          }),
        }),
        { status: 200 }
      );
    }

    return new Response(JSON.stringify({ fields: {} }), { status: 200 });
  };

  const bridge = createServerFirestoreBridge({
    env: {
      FIREBASE_PROJECT_ID: 'wageeh-store-prod',
      FIREBASE_API_KEY: 'AIzaSyValidKey1234567',
    },
    fetchImpl: mockFetch,
  });

  const baseMem = {
    ...createEmptySessionMemory('usr_new_browser'),
    customerPhone: '01012345678',
    turnCount: 1,
    lastUpdatedAt: '2026-12-01T08:00:00.000Z',
  };

  const hydrated = await bridge.hydrateCustomerMemory(baseMem);
  assert.equal(hydrated.customerName, 'كريم');
  assert.equal(hydrated.turnCount, 5);
  assert.ok(hydrated.recentModels.includes('Galaxy S25 Ultra'));

  await bridge.persistCustomerMemory(hydrated);
  assert.ok(calls.some((c) => c.method === 'PATCH' && c.url.includes('browser_usr_new_browser')));
  assert.ok(calls.some((c) => c.method === 'PATCH' && c.url.includes('phone_01012345678')));
});
