import type {
  GivyCloudConfig,
  GivyCloudModelId,
  GivyCloudReasoningMode,
  GivyModelCloudSpec,
} from '../types/store';

export const CURRENT_GIVY_CLOUD_VERSION = 8;

export const DEFAULT_GIVY_WELCOME_MESSAGE =
  'أهلاً بيك يا فندم في G Store / وجيه ستور (وجيه لخدمات المحمول)! ❤️📱\nأنا "جيفي" شات المتجر: اسألني عن أجهزة المتجر، الأسعار، السلة، أو اختبر خدمات الموقع في أي وقت (جاهز للربط بمحرك الذكاء الاصطناعي لاحقاً ✨).';

export const DEFAULT_GIVY_CLOUD_MODELS: GivyModelCloudSpec[] = [
  {
    id: 'givy-chat',
    label: 'Givy Chat · Standalone (Ready to Connect)',
    labelAr: 'شات جيفي · جاهز للربط',
    enabled: true,
    supportsThinking: false,
    supportedThinkingLevels: ['LOW', 'MEDIUM', 'HIGH'],
  },
];

export const DEFAULT_GIVY_CLOUD_CONFIG: GivyCloudConfig = {
  version: CURRENT_GIVY_CLOUD_VERSION,
  enabled: true,
  allowModelSelection: false,
  defaultModel: 'givy-chat',
  defaultReasoningMode: 'fast',
  adaptiveThinkingEnabled: true,
  emotionalAndProactiveEnabled: true,
  models: DEFAULT_GIVY_CLOUD_MODELS,
  welcomeMessage: DEFAULT_GIVY_WELCOME_MESSAGE,
  customStoreInstructions: '',
};

const VALID_MODEL_IDS = new Set<GivyCloudModelId>(['givy-chat']);

const VALID_REASONING_MODES = new Set<GivyCloudReasoningMode>([
  'auto',
  'fast',
  'balanced',
  'deep',
  'maximum',
]);

export function normalizeGivyCloudConfig(raw?: Partial<GivyCloudConfig> | null): GivyCloudConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_GIVY_CLOUD_CONFIG,
      models: DEFAULT_GIVY_CLOUD_MODELS.map((m) => ({ ...m })),
    };
  }

  const rawModelsMap = new Map<string, Partial<GivyModelCloudSpec>>();
  if (Array.isArray(raw.models)) {
    for (const item of raw.models) {
      if (item && typeof item.id === 'string' && VALID_MODEL_IDS.has(item.id as GivyCloudModelId)) {
        rawModelsMap.set(item.id, item);
      }
    }
  }

  const normalizedModels: GivyModelCloudSpec[] = DEFAULT_GIVY_CLOUD_MODELS.map((def) => {
    const override = rawModelsMap.get(def.id);
    return {
      ...def,
      enabled: override?.enabled !== undefined ? Boolean(override.enabled) : true,
    };
  });

  if (!normalizedModels.some((m) => m.enabled)) {
    normalizedModels[0].enabled = true;
  }

  const isUpgradeFromOlderVersion =
    typeof raw.version === 'number' &&
    Number.isFinite(raw.version) &&
    raw.version < CURRENT_GIVY_CLOUD_VERSION;

  const candidateDefault = isUpgradeFromOlderVersion
    ? DEFAULT_GIVY_CLOUD_CONFIG.defaultModel
    : typeof raw.defaultModel === 'string' && VALID_MODEL_IDS.has(raw.defaultModel as GivyCloudModelId)
      ? (raw.defaultModel as GivyCloudModelId)
      : DEFAULT_GIVY_CLOUD_CONFIG.defaultModel;

  const isDefaultEnabled = normalizedModels.some((m) => m.id === candidateDefault && m.enabled);
  const resolvedDefaultModel = isDefaultEnabled
    ? candidateDefault
    : (normalizedModels.find((m) => m.enabled)?.id ?? DEFAULT_GIVY_CLOUD_CONFIG.defaultModel);

  const defaultReasoningMode = isUpgradeFromOlderVersion
    ? DEFAULT_GIVY_CLOUD_CONFIG.defaultReasoningMode
    : typeof raw.defaultReasoningMode === 'string' &&
        VALID_REASONING_MODES.has(raw.defaultReasoningMode as GivyCloudReasoningMode)
      ? (raw.defaultReasoningMode as GivyCloudReasoningMode)
      : DEFAULT_GIVY_CLOUD_CONFIG.defaultReasoningMode;

  const welcomeMessage =
    typeof raw.welcomeMessage === 'string' && raw.welcomeMessage.trim()
      ? raw.welcomeMessage.trim().slice(0, 600)
      : DEFAULT_GIVY_WELCOME_MESSAGE;

  const customStoreInstructions =
    typeof raw.customStoreInstructions === 'string'
      ? raw.customStoreInstructions.trim().slice(0, 600)
      : '';

  return {
    version:
      typeof raw.version === 'number' && Number.isFinite(raw.version)
        ? Math.max(CURRENT_GIVY_CLOUD_VERSION, Math.round(raw.version))
        : CURRENT_GIVY_CLOUD_VERSION,
    enabled: raw.enabled !== false,
    allowModelSelection: Boolean(raw.allowModelSelection && !isUpgradeFromOlderVersion),
    defaultModel: resolvedDefaultModel,
    defaultReasoningMode,
    adaptiveThinkingEnabled: raw.adaptiveThinkingEnabled !== false,
    emotionalAndProactiveEnabled: raw.emotionalAndProactiveEnabled !== false,
    models: normalizedModels,
    welcomeMessage,
    customStoreInstructions,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function shouldPublishGivyCloudUpgrade(cloudDoc: Record<string, unknown> | null | undefined): boolean {
  if (!cloudDoc || typeof cloudDoc !== 'object') return false;
  const legacyKeyName = 'gemini' + 'ApiKey';
  if (legacyKeyName in cloudDoc) return true;
  const raw = cloudDoc.givyConfig as (Partial<GivyCloudConfig> & Record<string, unknown>) | undefined;
  if (!raw || typeof raw !== 'object') return true;
  if (legacyKeyName in raw) return true;
  if (typeof raw.version !== 'number' || raw.version < CURRENT_GIVY_CLOUD_VERSION) return true;
  if (!Array.isArray(raw.models) || raw.models.length === 0) {
    return true;
  }
  return false;
}

export interface MergedPublicModelOption {
  id: string;
  label: string;
  labelAr: string;
  description: string;
  descriptionAr: string;
  supportsThinking: boolean;
  supportedThinkingLevels: string[];
  isDefault: boolean;
}

export function buildEffectiveGivyModels(
  serverModels: MergedPublicModelOption[],
  cloudConfig: GivyCloudConfig
): MergedPublicModelOption[] {
  const serverMap = new Map(serverModels.map((m) => [m.id, m]));
  const result: MergedPublicModelOption[] = [];

  for (const cloudSpec of cloudConfig.models) {
    if (!cloudSpec.enabled) continue;
    const srv = serverMap.get(cloudSpec.id);
    result.push({
      id: cloudSpec.id,
      label: srv?.label || cloudSpec.label,
      labelAr: srv?.labelAr || cloudSpec.labelAr,
      description:
        srv?.description ||
        'Standalone Givy chat channel ready to connect an AI engine later.',
      descriptionAr:
        srv?.descriptionAr ||
        'قناة شات جيفي مستقلة وجاهزة للربط بمحرك الذكاء الاصطناعي لاحقاً.',
      supportsThinking: srv?.supportsThinking ?? cloudSpec.supportsThinking,
      supportedThinkingLevels:
        srv?.supportedThinkingLevels?.length
          ? srv.supportedThinkingLevels
          : cloudSpec.supportedThinkingLevels,
      isDefault: cloudSpec.id === cloudConfig.defaultModel,
    });
  }

  return result;
}
