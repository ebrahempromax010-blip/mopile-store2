import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendToCompactedLongTermSummary,
  buildPersonalizedWelcomeMessage,
  clearLegacyGivyCaches,
  createEmptySessionMemory,
  extractCustomerProfileFromText,
  getOrCreateIsolatedSessionId,
  loadIsolatedUserMemory,
  mergeSessionMemories,
  recordSessionOpenInMemory,
  resolveCustomerMemoryDocPaths,
  saveIsolatedUserMemory,
  updateMemoryFromTurn,
} from './conversationMemory';

function installMockLocalStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const mockStorage = {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
  (globalThis as unknown as { localStorage: typeof mockStorage }).localStorage = mockStorage;
  return store;
}

test('clearLegacyGivyCaches deletes obsolete v1 AI memory/backup keys while preserving store keys', () => {
  const store = installMockLocalStorage({
    givy_isolated_memory_v1_usr_123: '{"old":true}',
    givy_memory_backup_v1_usr_123: '{"backup":true}',
    wageeh_store_cache_v1: '{"products":[]}',
    wageeh_user_prefs_v1: '{"lang":"ar"}',
    givy_longterm_memory_v3_usr_123: '{"version":3}',
  });

  const removed = clearLegacyGivyCaches();
  assert.equal(removed, 2);
  assert.equal(store.has('givy_isolated_memory_v1_usr_123'), false);
  assert.equal(store.has('givy_memory_backup_v1_usr_123'), false);
  assert.equal(store.has('wageeh_store_cache_v1'), true);
  assert.equal(store.has('wageeh_user_prefs_v1'), true);
  assert.equal(store.has('givy_longterm_memory_v3_usr_123'), true);
});

test('Fresh Chat + Infinite Memory: resets visible messages on reload while preserving long-term facts in v3 storage', () => {
  const store = installMockLocalStorage();

  const sid1 = getOrCreateIsolatedSessionId();
  const sid2 = getOrCreateIsolatedSessionId();
  assert.equal(sid1, sid2);
  assert.match(sid1, /^usr_[a-z0-9_]+$/i);

  const mem = createEmptySessionMemory(sid1);
  const nextMem = updateMemoryFromTurn(
    mem,
    'أنا اسمي كريم من القاهرة ورقمي 01012345678 عايز موبايل Samsung S25 Ultra في حدود 50000'
  );
  assert.equal(nextMem.turnCount, 1);
  assert.equal(nextMem.lastBudgetEgp, 50000);
  assert.equal(nextMem.customerName, 'كريم');
  assert.equal(nextMem.customerPhone, '01012345678');
  assert.equal(nextMem.customerGovernorate, 'القاهرة');
  assert.ok(nextMem.preferredBrands.includes('Samsung'));
  assert.ok((nextMem.interestedModels || []).some((m) => /s25 ultra/i.test(m)));
  assert.ok((nextMem.rollingLongTermSummary || '').length > 0);

  saveIsolatedUserMemory(sid1, nextMem, [
    {
      id: 'u-1',
      sender: 'user',
      text: 'عايز موبايل Samsung S25 Ultra',
      timestamp: '2026-01-01T00:00:00.000Z',
    },
  ]);

  assert.equal(store.has(`givy_longterm_memory_v3_${sid1}`), true);
  const rawStored = store.get(`givy_longterm_memory_v3_${sid1}`) || '';
  assert.equal(rawStored.includes('"messages"'), false);

  const loaded = loadIsolatedUserMemory(sid1);
  assert.equal(loaded.memory.sessionId, sid1);
  assert.equal(loaded.memory.turnCount, 1);
  assert.equal(loaded.memory.customerName, 'كريم');
  assert.equal(loaded.memory.lastBudgetEgp, 50000);
  assert.equal(loaded.messages.length, 0);
});

test('migrates legacy v2 storage seamlessly to v3 while resetting visible messages', () => {
  const sid = 'usr_migrate_test_1';
  const store = installMockLocalStorage({
    [`givy_chat_history_v2_${sid}`]: JSON.stringify({
      memory: {
        sessionId: sid,
        preferredBrands: ['Apple'],
        recentModels: ['iPhone 16 Pro Max'],
        lastBudgetEgp: 75000,
        turnCount: 4,
      },
      messages: [{ id: 'old', sender: 'user', text: 'hi' }],
    }),
  });

  const loaded = loadIsolatedUserMemory(sid);
  assert.equal(loaded.messages.length, 0);
  assert.equal(loaded.memory.turnCount, 4);
  assert.equal(loaded.memory.lastBudgetEgp, 75000);
  assert.deepEqual(loaded.memory.interestedModels, ['iPhone 16 Pro Max']);
  assert.equal(store.has(`givy_chat_history_v2_${sid}`), false);
  assert.equal(store.has(`givy_longterm_memory_v3_${sid}`), true);
});

test('extractCustomerProfileFromText skips Arabic stopwords and detects English names/locations', () => {
  const stop = extractCustomerProfileFromText('معاك عايز اسأل عن سعر ايفون');
  assert.equal(stop.customerName, undefined);

  const en = extractCustomerProfileFromText('My name is Omar Ali from Giza 01122334455');
  assert.equal(en.customerName, 'Omar Ali');
  assert.equal(en.customerGovernorate, 'الجيزة');
  assert.equal(en.customerPhone, '01122334455');
});

test('appendToCompactedLongTermSummary redacts secrets/images and bounds length cleanly', () => {
  let summary = '';
  for (let i = 0; i < 30; i++) {
    summary = appendToCompactedLongTermSummary(
      summary,
      `استفسار رقم ${i} عن موبايل Xiaomi مع مفتاح AIzaSyDemoSecretKey1234567890 وPIN 5263495234 data:image/jpeg;base64,AAAA`
    );
  }
  assert.ok(summary.length <= 1800);
  assert.equal(summary.includes('5263495234'), false);
  assert.equal(summary.includes('AIzaSyDemoSecretKey1234567890'), false);
  assert.equal(summary.includes('base64,AAAA'), false);
  assert.ok(summary.includes('[ملخص أقدم:'));
});

test('recordSessionOpenInMemory and buildPersonalizedWelcomeMessage recall customer context', () => {
  const empty = createEmptySessionMemory('usr_welcome_1');
  const firstOpen = recordSessionOpenInMemory(empty);
  assert.equal(firstOpen.archivedSessionsCount, 0);

  const defaultWelcome = buildPersonalizedWelcomeMessage(empty, null, 'ar');
  assert.equal(defaultWelcome.sender, 'ai');
  assert.ok(defaultWelcome.text.includes('جيفي'));

  const withTurn = updateMemoryFromTurn(
    empty,
    'أنا اسمي كريم وعايز سامسونج في حدود 25000'
  );
  const reopened = recordSessionOpenInMemory(withTurn);
  assert.equal(reopened.archivedSessionsCount, 1);

  const personalizedAr = buildPersonalizedWelcomeMessage(reopened, null, 'ar');
  assert.ok(personalizedAr.text.includes('كريم'));
  assert.ok(personalizedAr.text.includes('25,000'));

  const personalizedEn = buildPersonalizedWelcomeMessage(reopened, null, 'en');
  assert.ok(personalizedEn.text.includes('كريم'));
  assert.ok(personalizedEn.text.includes('25,000'));
});

test('resolveCustomerMemoryDocPaths and mergeSessionMemories support isolated browser, account, and phone profiles', () => {
  const mem = {
    ...createEmptySessionMemory('usr_browser_a'),
    customerPhone: '01098765432',
    accountHandle: 'WageehUser@gmail.com',
    customerName: 'أحمد',
    preferredBrands: ['Apple'],
    recentModels: ['iPhone 16 Pro'],
    turnCount: 2,
    lastUpdatedAt: '2026-12-01T08:00:00.000Z',
  };

  const paths = resolveCustomerMemoryDocPaths(mem);
  assert.equal(paths.browserDocPath, 'givy_customer_memories/browser_usr_browser_a');
  assert.equal(paths.phoneDocPath, 'givy_customer_memories/phone_01098765432');
  assert.equal(paths.accountDocPath, 'givy_customer_memories/account_wageehuser@gmail.com');
  assert.equal(paths.allDocPaths.length, 3);

  const cloudFromOtherPhone = {
    sessionId: 'usr_browser_b',
    customerName: 'أحمد محمود',
    customerGovernorate: 'الإسكندرية',
    lastBudgetEgp: 42000,
    preferredBrands: ['Samsung'],
    recentModels: ['Galaxy S25 Ultra'],
    rollingLongTermSummary: '• سأل عن Samsung Galaxy S25 Ultra',
    turnCount: 6,
    lastUpdatedAt: '2026-12-01T10:00:00.000Z',
  };

  const merged = mergeSessionMemories(mem, cloudFromOtherPhone);
  assert.equal(merged.customerName, 'أحمد محمود');
  assert.equal(merged.customerPhone, '01098765432');
  assert.equal(merged.customerGovernorate, 'الإسكندرية');
  assert.equal(merged.lastBudgetEgp, 42000);
  assert.equal(merged.turnCount, 6);
  assert.ok(merged.preferredBrands.includes('Apple'));
  assert.ok(merged.preferredBrands.includes('Samsung'));
  assert.ok(merged.recentModels.includes('iPhone 16 Pro'));
  assert.ok(merged.recentModels.includes('Galaxy S25 Ultra'));
  assert.ok((merged.rollingLongTermSummary || '').includes('Galaxy S25 Ultra'));
});
