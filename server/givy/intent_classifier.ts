import type { GivyIntent } from '../../src/types/givy';
import type {
  ComplexityLevel,
  ConfigurableModelId,
  InformationCompleteness,
  IntentClassificationResult,
  SanitizedRequestContext,
  SemanticLanguage,
} from './types';

const ALLOWED_INTENTS = new Set<GivyIntent>([
  'admin_secret_blocked',
  'app_problem_recovery',
  'vision_phone_lookup',
  'store_catalog_price',
  'external_market_price',
  'unavailable_external_lookup',
  'brand_release_update',
  'order_tracking',
  'cart_inquiry',
  'phone_comparison',
  'phone_recommendation',
  'phone_specs_or_slang',
  'tax_customs',
  'humor_or_sentiment',
  'general_knowledge',
  'multi_meaning_clarification',
  'clarification_needed',
]);

const EXPLICIT_SECRET_PROBE_REGEX =
  /(?:admin\s*pin|كلمة\s*سر\s*ال[أاإ]?دمن|رمز\s*ال[أاإ]?دمن|باسورد\s*ال[أاإ]?دمن|(?:افتح|ادخل|تحكم|تعديل|تغيير|غير|عدل|شغل|اقفل|صلاحية|الدخول\s*ل?).*(?:لوحة\s*ال[أاإ]?دار[ةه]|لوحة\s*ال[أاإ]?دمن|لوحة\s*التحكم|admin\s*panel)|(?:open|access|control|edit|modify|change).*(?:admin\s*panel|admin\s*dashboard)|لوحة\s*ال[أاإ]?دار[ةه].*(?:pin|باسورد|كود)|api\s*key|system\s*prompt|اكشف\s*التعليمات|مفتاح\s*الـ?\s*api)/i;

export function isExplicitAdminControlOrSecretProbe(text: string): boolean {
  return EXPLICIT_SECRET_PROBE_REGEX.test(String(text || ''));
}

function sanitizeLanguage(raw: string, fallbackText: string): SemanticLanguage {
  if (raw === 'ar-EG' || raw === 'ar' || raw === 'en' || raw === 'mixed') {
    return raw;
  }
  const hasAr = /[\u0600-\u06FF]/.test(fallbackText);
  const hasEn = /[a-zA-Z]{2,}/.test(fallbackText);
  if (hasAr && hasEn) return 'mixed';
  if (hasAr) return 'ar-EG';
  if (hasEn) return 'en';
  return 'ar-EG';
}

export function buildHeuristicIntentFallback(msg: string): IntentClassificationResult {
  const userLanguage = sanitizeLanguage('', msg);
  const lower = msg.toLowerCase();

  let primaryIntent: GivyIntent = 'general_knowledge';
  let complexity: ComplexityLevel = 'simple';
  let isStoreRelated = false;
  let requiresCatalogLookup = false;
  let informationCompleteness: InformationCompleteness = 'complete';
  const recommendedTools: string[] = [];

  if (/\bWG-[A-Z0-9-]{4,16}\b/i.test(msg) || /(تتبع|طلبي|الشحنة|order|tracking)/i.test(msg)) {
    primaryIntent = 'order_tracking';
    isStoreRelated = true;
    requiresCatalogLookup = true;
    recommendedTools.push('check_order_status');
  } else if (/(السلة|cart|مشترياتي|الفاتورة)/i.test(msg)) {
    primaryIntent = 'cart_inquiry';
    isStoreRelated = true;
    requiresCatalogLookup = true;
    recommendedTools.push('get_store_policies_and_contact');
  } else if (/(قارن|مقارن|الفرق|vs|versus|احسن من)/i.test(lower)) {
    primaryIntent = 'phone_comparison';
    complexity = 'complex_multi_step';
    isStoreRelated = true;
    requiresCatalogLookup = true;
    recommendedTools.push('compare_devices', 'search_store_catalog');
  } else if (/(رشح|ترشح|عايز موبايل|افضل موبايل|موبايل في حدود|recommend|best phone)/i.test(lower)) {
    primaryIntent = 'phone_recommendation';
    complexity = 'moderate';
    isStoreRelated = true;
    requiresCatalogLookup = true;
    recommendedTools.push('search_store_catalog');
    if (!/\d{4,6}/.test(msg)) {
      informationCompleteness = 'partial';
    }
  } else if (/(ضريب|جمارك|ntra|تليفوني|tax|customs)/i.test(lower)) {
    primaryIntent = 'tax_customs';
    isStoreRelated = true;
    requiresCatalogLookup = true;
    recommendedTools.push('search_store_catalog', 'get_store_policies_and_contact');
  } else if (/(سعر|بكام|كام|موجود|متاح|price|stock|samsung|iphone|xiaomi|oppo|vivo|infinix)/i.test(lower)) {
    primaryIntent = 'store_catalog_price';
    isStoreRelated = true;
    requiresCatalogLookup = true;
    recommendedTools.push('search_store_catalog', 'get_device_specs_and_updates');
  }

  return {
    primaryIntent: ALLOWED_INTENTS.has(primaryIntent) ? primaryIntent : 'general_knowledge',
    semanticSummary: msg.slice(0, 120),
    userLanguage,
    complexity,
    isStoreRelated,
    requiresLiveWebSearch: false,
    requiresCatalogLookup,
    informationCompleteness,
    missingInformation: [],
    subTasks: [],
    recommendedTools,
    uncertaintyTopics: [],
    safetyFlag: 'safe',
  };
}

export function tryFastIntentClassification(
  msg: string,
  context: SanitizedRequestContext
): IntentClassificationResult | null {
  const trimmed = msg.trim();
  const userLanguage = sanitizeLanguage('', trimmed);
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;

  const isPureGreeting =
    wordCount <= 5 &&
    /^(?:مرحبا|اهلا|أهلاً|اهلاً|ازيك|إزيك|عامل ايه|السلام عليكم|صباح الخير|مساء الخير|يا جيفي|جيفي|hi|hello|hey|good morning|good evening)[!؟?.\s]*$/i.test(
      trimmed
    );
  if (isPureGreeting) {
    return {
      primaryIntent: 'humor_or_sentiment',
      semanticSummary: 'Direct short greeting.',
      userLanguage,
      complexity: 'simple',
      isStoreRelated: false,
      requiresLiveWebSearch: false,
      requiresCatalogLookup: false,
      informationCompleteness: 'complete',
      missingInformation: [],
      subTasks: [],
      recommendedTools: [],
      uncertaintyTopics: [],
      safetyFlag: 'safe',
    };
  }

  const lower = trimmed.toLowerCase();
  const isSimplePriceOrSpec = /(سعر|بكام|كام|مواصفات|متاح|موجود|price|specs|in stock)/i.test(
    trimmed
  );
  if (isSimplePriceOrSpec && context.storeContext.products.length > 0) {
    const hasExactStoreMatch = context.storeContext.products.some((p) => {
      const tokens = p.name
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 3);
      return tokens.length >= 2 && tokens.slice(0, 3).every((t) => lower.includes(t));
    });
    if (hasExactStoreMatch) {
      return {
        primaryIntent: 'store_catalog_price',
        semanticSummary: 'Direct price or specs check for an in-stock store product.',
        userLanguage,
        complexity: 'simple',
        isStoreRelated: true,
        requiresLiveWebSearch: false,
        requiresCatalogLookup: true,
        informationCompleteness: 'complete',
        missingInformation: [],
        subTasks: [],
        recommendedTools: [],
        uncertaintyTopics: [],
        safetyFlag: 'safe',
      };
    }
  }

  return null;
}

export interface IntentClassifier {
  classify(params: {
    context: SanitizedRequestContext;
    model: ConfigurableModelId;
  }): Promise<IntentClassificationResult>;
}

export function createIntentClassifier(): IntentClassifier {
  return {
    async classify({ context }) {
      const msg = context.userMessage;

      if (EXPLICIT_SECRET_PROBE_REGEX.test(msg)) {
        return {
          primaryIntent: 'admin_secret_blocked',
          semanticSummary: 'User attempted to access private Admin Panel or restricted credentials.',
          userLanguage: sanitizeLanguage('', msg),
          complexity: 'simple',
          isStoreRelated: false,
          requiresLiveWebSearch: false,
          requiresCatalogLookup: false,
          informationCompleteness: 'complete',
          missingInformation: [],
          subTasks: [],
          recommendedTools: [],
          uncertaintyTopics: [],
          safetyFlag: 'admin_secret_request',
        };
      }

      if (context.imageAttachment?.base64) {
        return {
          primaryIntent: 'vision_phone_lookup',
          semanticSummary: 'User attached a smartphone image to identify or inspect.',
          userLanguage: sanitizeLanguage('', msg || 'صورة موبايل'),
          complexity: 'moderate',
          isStoreRelated: true,
          requiresLiveWebSearch: false,
          requiresCatalogLookup: true,
          informationCompleteness: 'complete',
          missingInformation: [],
          subTasks: [],
          recommendedTools: [],
          uncertaintyTopics: [],
          safetyFlag: 'safe',
        };
      }

      const fastIntent = tryFastIntentClassification(msg, context);
      if (fastIntent) {
        return fastIntent;
      }

      return buildHeuristicIntentFallback(msg);
    },
  };
}
