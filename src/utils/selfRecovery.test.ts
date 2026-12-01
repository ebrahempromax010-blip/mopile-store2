import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialModuleHealth,
  detectAppProblemModule,
  evaluateCircuitBreaker,
  recordModuleFailure,
  runSafeRecoverySequence,
  sanitizeIncidentText,
  shouldAutoRecoverFromError,
} from './selfRecovery';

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

test('detectAppProblemModule identifies Arabic and English problem reports including camera/mic/full diagnose', () => {
  assert.equal(detectAppProblemModule('الموقع معلق ومش بيحمل'), 'product_catalog');
  assert.equal(detectAppProblemModule('ابحث عن المشكلة اللي في التطبيق'), 'product_catalog');
  assert.equal(detectAppProblemModule('افحص وأصلح التطبيق'), 'product_catalog');
  assert.equal(detectAppProblemModule('جرب كل حاجة في التطبيق واعمل اعادة ضبط'), 'product_catalog');
  assert.equal(detectAppProblemModule('ابلغ عن مشكلة في المتجر'), 'product_catalog');
  assert.equal(detectAppProblemModule('الكاميرا واقفة مش شغالة'), 'media_loader');
  assert.equal(detectAppProblemModule('الكاميرا أو المايك واقفين'), 'media_loader');
  assert.equal(detectAppProblemModule('الأسعار مش ظاهرة عندي'), 'price_lookup');
  assert.equal(detectAppProblemModule('خطأ 405 في جيفي مش بيرد'), 'givy_chat');
  assert.equal(detectAppProblemModule('السلة مش شغالة ومش عارف اطلب'), 'shopping_cart');
  assert.equal(detectAppProblemModule('افتح لوحة الادمن وغير الاسعار'), null);
  assert.equal(detectAppProblemModule('عايز اعرف سعر ايفون 16'), null);
});

test('zero cooldown policy never blocks retries even after multiple failures', () => {
  let info = createInitialModuleHealth().ai_chat_service;
  for (let i = 0; i < 6; i++) {
    info = recordModuleFailure(info, 'ERR_TEMP');
  }
  assert.equal(info.cooldownUntil, undefined);
  assert.notEqual(info.circuitBreaker, 'OPEN');
  const cb = evaluateCircuitBreaker(info);
  assert.equal(cb.allowAttempt, true);
  assert.equal(cb.nextState.cooldownUntil, undefined);
});

test('shouldAutoRecoverFromError recovers on transient failures and ignores auth/abort errors', () => {
  assert.equal(shouldAutoRecoverFromError(new Error('AI request failed (405)')), true);
  assert.equal(shouldAutoRecoverFromError(new Error('503 Service Unavailable')), true);
  assert.equal(shouldAutoRecoverFromError(new Error('Network timeout during fetch')), true);
  assert.equal(shouldAutoRecoverFromError(new Error('AI_KEY_NOT_CONFIGURED')), false);
  assert.equal(shouldAutoRecoverFromError(new Error('401 API_KEY_INVALID')), false);
  assert.equal(
    shouldAutoRecoverFromError(new Error('يرجى إضافة المفتاح من Settings > Secrets')),
    false
  );
  const abortErr = new Error('Aborted');
  abortErr.name = 'AbortError';
  assert.equal(shouldAutoRecoverFromError(abortErr), false);
});

test('sanitizeIncidentText redacts PIN, bearer tokens, and phone numbers', () => {
  const sanitized = sanitizeIncidentText(
    'PIN 5263495234 Bearer tok_abc.123 phone 01012345678'
  );
  assert.equal(sanitized.includes('5263495234'), false);
  assert.equal(sanitized.includes('tok_abc.123'), false);
  assert.equal(sanitized.includes('01012345678'), false);
});

test('runSafeRecoverySequence checks permissions, re-inits search, clears stale locks, preserves cart/memory, and resyncs cloud', async () => {
  const store = installMockLocalStorage({
    givy_temp_lock_req1: '1',
    givy_stale_request_abc: '1',
    wageeh_cart_v1: '[{"id":"p1"}]',
    givy_longterm_memory_v3_usr_1: '{"version":3}',
  });

  let probeCalled = false;
  let serverResetCalled = false;
  let storeTestsCalled = false;
  let resyncCalled = false;
  let searchReinitCalled = false;
  let permsChecked = false;
  let updatedHealth = createInitialModuleHealth();

  const outcome = await runSafeRecoverySequence({
    moduleId: 'price_lookup',
    userPrompt: 'جرب كل حاجة في التطبيق والموقع معلق والأسعار مش ظاهرة',
    currentHealth: updatedHealth,
    isOnline: true,
    catalogCount: 24,
    kbCount: 12000,
    reinitSearchAndState: () => {
      searchReinitCalled = true;
    },
    testStoreCapabilities: () => {
      storeTestsCalled = true;
      return {
        ok: true,
        testedFeatures: ['الكتالوج', 'الأسعار', 'الفلاتر', 'حاسبة الأقساط', 'السلة', 'الأخبار'],
        issuesFound: [],
        adminPanelLocked: true,
      };
    },
    checkPermissions: async () => {
      permsChecked = true;
      return {
        camera: 'granted',
        microphone: 'granted',
        audio: 'granted',
        notifications: 'granted',
        speechRecognition: true,
      };
    },
    resetServerHealth: async () => {
      serverResetCalled = true;
      return true;
    },
    probeBackend: async () => {
      probeCalled = true;
      return { ok: true, latencyMs: 42, kbReady: true };
    },
    resyncCloud: async () => {
      resyncCalled = true;
      return { ok: true };
    },
    onUpdateHealth: (next) => {
      updatedHealth = next;
    },
  });

  assert.equal(probeCalled, true);
  assert.equal(serverResetCalled, true);
  assert.equal(storeTestsCalled, true);
  assert.equal(resyncCalled, true);
  assert.equal(searchReinitCalled, true);
  assert.equal(permsChecked, true);
  assert.equal(outcome.finalStatus, 'HEALTHY');
  assert.equal(outcome.circuitBreakerTripped, false);
  assert.equal(store.has('givy_temp_lock_req1'), false);
  assert.equal(store.has('givy_stale_request_abc'), false);
  assert.equal(store.has('wageeh_cart_v1'), true);
  assert.equal(store.has('givy_longterm_memory_v3_usr_1'), true);
  assert.ok(outcome.stepsExecuted.includes('stale_temp_locks_cleared_user_data_preserved'));
  assert.ok(outcome.stepsExecuted.includes('search_and_ui_filters_reinitialized'));
  assert.ok(outcome.stepsExecuted.includes('store_capabilities_tested_6_admin_locked_yes'));
  assert.ok(outcome.stepsExecuted.includes('server_health_and_circuits_reset'));
  assert.ok(outcome.stepsExecuted.includes('chat_server_ok_42ms'));
  assert.ok(outcome.stepsExecuted.includes('firebase_cloud_resync_ok'));
  assert.ok(outcome.userMessageAr.includes('24'));
  assert.ok(outcome.userMessageAr.includes('الأذونات والوسائط'));
  assert.ok(outcome.userMessageAr.includes('خصوصية لوحة الأدمن'));
});
