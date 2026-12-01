import test from 'node:test';
import assert from 'node:assert/strict';
import { inferHexFromColorName, normalizeProductColors } from './productColors';
import {
  mapBrowserNotificationPermission,
  mapNavigatorPermissionState,
} from './permissions';

test('productColors normalizes strings, deduplicates colors, and infers accurate hex swatches', () => {
  assert.equal(inferHexFromColorName('Desert Titanium'), '#C7A683');
  assert.equal(inferHexFromColorName('أسود تيتانيوم'), '#1C1E22');
  assert.equal(inferHexFromColorName('أزرق سماوي'), '#38BDF8');

  const normalized = normalizeProductColors([
    'أسود تيتانيوم',
    { name: 'أسود تيتانيوم', hex: '#1C1E22' },
    { name: 'تيتانيوم صحراوي', hex: '#C7A683' },
    { name: 'أخضر زمردي' },
  ]);

  assert.equal(normalized.length, 3);
  assert.deepEqual(normalized[0], { name: 'أسود تيتانيوم', hex: '#1C1E22' });
  assert.deepEqual(normalized[1], { name: 'تيتانيوم صحراوي', hex: '#C7A683' });
  assert.deepEqual(normalized[2], { name: 'أخضر زمردي', hex: '#10B981' });
});

test('permissions status mapping converts browser and navigator states cleanly', () => {
  assert.equal(mapBrowserNotificationPermission('granted'), 'granted');
  assert.equal(mapBrowserNotificationPermission('denied'), 'denied');
  assert.equal(mapBrowserNotificationPermission('default'), 'prompt');
  assert.equal(mapBrowserNotificationPermission(undefined), 'unsupported');

  assert.equal(mapNavigatorPermissionState('granted'), 'granted');
  assert.equal(mapNavigatorPermissionState('prompt'), 'prompt');
  assert.equal(mapNavigatorPermissionState('denied'), 'denied');
  assert.equal(mapNavigatorPermissionState(undefined), 'unsupported');
});
