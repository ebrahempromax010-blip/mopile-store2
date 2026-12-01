import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPrintableAsciiSingleLine,
  validateFirebaseWebConfig,
} from './firebaseConfigValidation';

test('validateFirebaseWebConfig rejects pasted JS code with Arabic comments', () => {
  const result = validateFirebaseWebConfig({
    apiKey: 'AIzaSyTestKey1234567890',
    projectId:
      'import { initializeApp } from "firebase/app"; // إزالة أي حقول قيمتها undefined',
    appId: '1:953211886019:web:82e8e11a7e3b48b9214576',
  });

  assert.equal(result.valid, false);
  assert.equal(result.reason, 'invalid_env_format');
  assert.equal(result.config, null);
});

test('validateFirebaseWebConfig reports missing_env when credentials are empty', () => {
  const result = validateFirebaseWebConfig({
    apiKey: '',
    projectId: '',
    appId: '',
  });

  assert.equal(result.valid, false);
  assert.equal(result.reason, 'missing_env');
  assert.equal(result.config, null);
});

test('validateFirebaseWebConfig accepts valid single-line ASCII config and strips invalid optional fields', () => {
  const result = validateFirebaseWebConfig({
    apiKey: '  AIzaSyTestKey1234567890  ',
    authDomain: 'my-store-app.firebaseapp.com',
    projectId: 'my-store-app',
    storageBucket: 'my-store-app.firebasestorage.app',
    messagingSenderId: '953211886019',
    appId: '1:953211886019:web:82e8e11a7e3b48b9214576',
    measurementId: 'G-INVALID COMMENT // عربي',
  });

  assert.equal(result.valid, true);
  assert.equal(result.reason, 'ok');
  assert.ok(result.config);
  assert.equal(result.config?.projectId, 'my-store-app');
  assert.equal(result.config?.measurementId, undefined);
});

test('isPrintableAsciiSingleLine blocks non-ISO-8859-1 and control characters', () => {
  assert.equal(isPrintableAsciiSingleLine('wageeh-store-123'), true);
  assert.equal(isPrintableAsciiSingleLine('متجر-وجيه'), false);
  assert.equal(isPrintableAsciiSingleLine('line1\nline2'), false);
});
