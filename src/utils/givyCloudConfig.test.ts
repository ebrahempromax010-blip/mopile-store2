import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRENT_GIVY_CLOUD_VERSION,
  DEFAULT_GIVY_CLOUD_CONFIG,
  DEFAULT_GIVY_CLOUD_MODELS,
  buildEffectiveGivyModels,
  normalizeGivyCloudConfig,
  shouldPublishGivyCloudUpgrade,
} from './givyCloudConfig';

test('normalizeGivyCloudConfig provides standalone defaults and migrates older configs cleanly', () => {
  const def = normalizeGivyCloudConfig(undefined);
  assert.equal(def.version, CURRENT_GIVY_CLOUD_VERSION);
  assert.equal(def.enabled, true);
  assert.equal(def.defaultModel, 'givy-chat');
  assert.equal(def.defaultReasoningMode, 'fast');
  assert.equal(def.models.length, 1);

  // Disabling all models falls back cleanly to keeping the standalone model enabled
  const allDisabled = normalizeGivyCloudConfig({
    version: CURRENT_GIVY_CLOUD_VERSION,
    defaultModel: 'givy-chat',
    models: DEFAULT_GIVY_CLOUD_MODELS.map((m) => ({ ...m, enabled: false })),
  });
  assert.equal(allDisabled.models.some((m) => m.enabled), true);
  assert.equal(allDisabled.defaultModel, 'givy-chat');

  // Legacy v7 docs smoothly upgrade to v8 standalone config
  const migratedFromLegacy = normalizeGivyCloudConfig({
    version: 7,
    defaultReasoningMode: 'auto',
    allowModelSelection: true,
  });
  assert.equal(migratedFromLegacy.version, CURRENT_GIVY_CLOUD_VERSION);
  assert.equal(migratedFromLegacy.defaultModel, 'givy-chat');
  assert.equal(migratedFromLegacy.defaultReasoningMode, 'fast');
  assert.equal(migratedFromLegacy.allowModelSelection, false);
});

test('shouldPublishGivyCloudUpgrade detects missing or outdated givyConfig in Firestore documents', () => {
  assert.equal(shouldPublishGivyCloudUpgrade(null), false);
  assert.equal(shouldPublishGivyCloudUpgrade({ products: [] }), true);
  assert.equal(shouldPublishGivyCloudUpgrade({ givyConfig: { version: 7 } }), true);
  assert.equal(
    shouldPublishGivyCloudUpgrade({
      givyConfig: {
        version: CURRENT_GIVY_CLOUD_VERSION,
        models: [],
      },
    }),
    true
  );
  assert.equal(
    shouldPublishGivyCloudUpgrade({
      givyConfig: DEFAULT_GIVY_CLOUD_CONFIG,
    }),
    false
  );
});

test('buildEffectiveGivyModels preserves server metadata for the standalone chat channel', () => {
  const cloud = normalizeGivyCloudConfig({
    version: CURRENT_GIVY_CLOUD_VERSION,
    defaultModel: 'givy-chat',
    models: DEFAULT_GIVY_CLOUD_MODELS,
  });

  const merged = buildEffectiveGivyModels(
    [
      {
        id: 'givy-chat',
        label: 'Server Givy Chat',
        labelAr: 'شات جيفي من الخادم',
        description: 'Desc',
        descriptionAr: 'وصف',
        supportsThinking: false,
        supportedThinkingLevels: ['LOW', 'MEDIUM', 'HIGH'],
        isDefault: true,
      },
    ],
    cloud
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'givy-chat');
  assert.equal(merged[0].labelAr, 'شات جيفي من الخادم');
  assert.equal(merged[0].isDefault, true);
});

test('normalizeGivyCloudConfig omits any legacy client-side API key fields', () => {
  const legacyKey = 'gemini' + 'ApiKey';
  const normalized = normalizeGivyCloudConfig({
    defaultModel: 'givy-chat',
    ...({ [legacyKey]: 'LegacyKeyValue123' } as Record<string, unknown>),
  });
  assert.equal(legacyKey in normalized, false);
  assert.equal(shouldPublishGivyCloudUpgrade({ [legacyKey]: 'LegacyToken' }), true);
  assert.equal(
    shouldPublishGivyCloudUpgrade({
      givyConfig: { ...DEFAULT_GIVY_CLOUD_CONFIG, [legacyKey]: 'LegacyToken' },
    }),
    true
  );
});
