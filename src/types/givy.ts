export type SentimentLabel =
  | 'sad'
  | 'frustrated'
  | 'angry'
  | 'anxious'
  | 'teasing_bot_mood'
  | 'soothing_bot'
  | 'joyful'
  | 'neutral';

export interface SentimentAnalysisResult {
  sentiment: SentimentLabel;
  score: number; // -1.0 (very negative) to +1.0 (very positive)
  confidence: number; // 0.0 to 1.0
  emotions: string[];
  empathyResponse: string | null;
  empathyPrefix?: string | null;
}

export type GivyKnowledgeCategory =
  | 'Phone recommendations'
  | 'Usage & budgets'
  | 'Cameras'
  | 'Batteries'
  | 'Performance & gaming'
  | 'Displays'
  | 'Comparisons'
  | 'Manufacturers/models/abbreviations'
  | 'Storage & RAM'
  | 'Water resistance & durability'
  | 'OS & updates'
  | 'Connectivity & networks'
  | 'Accessories'
  | 'Warranty & maintenance'
  | 'Tech & science'
  | 'Health education'
  | 'Education/languages/culture'
  | 'Programming/business/general';

export const GIVY_CATEGORY_QUOTAS: Record<GivyKnowledgeCategory, number> = {
  'Phone recommendations': 1200,
  'Usage & budgets': 900,
  Cameras: 850,
  Batteries: 650,
  'Performance & gaming': 900,
  Displays: 450,
  Comparisons: 1200,
  'Manufacturers/models/abbreviations': 900,
  'Storage & RAM': 400,
  'Water resistance & durability': 350,
  'OS & updates': 450,
  'Connectivity & networks': 300,
  Accessories: 400,
  'Warranty & maintenance': 350,
  'Tech & science': 400,
  'Health education': 200,
  'Education/languages/culture': 250,
  'Programming/business/general': 400,
};

export type FactType = 'OFFICIAL' | 'GENERAL' | 'ESTIMATE' | 'DYNAMIC_PRICE_REQUIRED';

export type KnowledgeReviewStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'NEEDS_VERIFICATION';

export interface GivyKnowledgeRecord {
  id: string; // GIVY_000001 .. GIVY_010000
  title: string;
  category: GivyKnowledgeCategory;
  subCategory: string;
  language: 'ar-EG' | 'ar' | 'en' | 'mixed';
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  intent: string;
  keywords: string[];
  aliases: string[];
  arabicSynonyms: string[];
  englishTerms: string[];
  userQuestions: string[];
  answer: string;
  summary: string;
  recommendations: string[];
  warnings: string[];
  relatedModels: string[];
  relatedIds: string[];
  factType: FactType;
  needsFreshVerification: boolean;
  confidenceLevel: 'high' | 'medium' | 'reference';
  sourceName: string;
  sourceType: 'store_catalog' | 'manufacturer_spec' | 'editorial_kb' | 'medical_general' | 'reference';
  lastVerified: string;
  reviewStatus: KnowledgeReviewStatus;
  updatedAt: string;
  batchNumber: number;
}

export interface GivyBatchManifest {
  version: number;
  generatedAt: string;
  totalRecords: number;
  totalBatches: number;
  batchSize: number;
  categoryCounts: Record<GivyKnowledgeCategory, number>;
  validationPassed: boolean;
  duplicatesFound: number;
  missingFieldsFound: number;
}

export interface PhoneVariantSpec {
  sku: string;
  ram: string;
  storage: string;
  regionVersion: 'Middle East / Egypt' | 'Global' | 'US eSIM' | 'European' | 'China ROM';
  warrantyType: 'Official Local Warranty' | 'International' | 'Store Checked';
  condition: 'new' | 'kasr-zero' | 'used';
  colorOptions: string[];
  estimatedExternalMarketEgp?: number;
  estimatedExternalUsd?: number;
  externalSourceName?: string;
}

export interface PhoneKnowledgeEntry {
  id: string;
  brand: string;
  modelName: string;
  aliases: string[];
  arabicNames: string[];
  releaseYear: number;
  tier: 'flagship' | 'upper-mid' | 'mid-range' | 'budget';
  display: string;
  processor: string;
  camera: string;
  batteryAndCharging: string;
  durabilityAndIp: string;
  softwareAndUpdates: string;
  connectivity: string;
  variants: PhoneVariantSpec[];
  strengths: string[];
  tradeoffs: string[];
}

export type AppModuleId =
  | 'givy_chat'
  | 'ai_chat_service'
  | 'firebase_firestore'
  | 'product_catalog'
  | 'shopping_cart'
  | 'search_engine'
  | 'product_details'
  | 'price_lookup'
  | 'user_session'
  | 'media_loader'
  | 'cloud_sync'
  | 'kb_retrieval';

export type ModuleHealthStatus =
  | 'HEALTHY'
  | 'DEGRADED'
  | 'TEMPORARILY_UNAVAILABLE'
  | 'RECOVERING'
  | 'FAILED';

export interface ModuleHealthInfo {
  id: AppModuleId;
  nameAr: string;
  nameEn: string;
  status: ModuleHealthStatus;
  lastCheckedAt: string;
  latencyMs?: number;
  consecutiveFailures: number;
  circuitBreaker: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  cooldownUntil?: string;
  lastErrorCode?: string;
  lastRecoveryAt?: string;
}

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface IncidentReport {
  id: string;
  moduleId: AppModuleId;
  severity: IncidentSeverity;
  errorCode: string;
  sanitizedSummary: string;
  userPromptSnippet?: string;
  recoveryStepsExecuted: string[];
  recoveryOutcome: 'recovered' | 'degraded_fallback' | 'failed';
  createdAt: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface PriceReference {
  sourceKind: 'internal_official' | 'external_reference';
  labelAr: string;
  modelName: string;
  variantLabel?: string;
  priceEgp?: number;
  currency: string;
  country: string;
  sourceName: string;
  sourceUri?: string;
  verifiedAt: string;
}

export type GivyIntent =
  | 'admin_secret_blocked'
  | 'app_problem_recovery'
  | 'vision_phone_lookup'
  | 'store_catalog_price'
  | 'external_market_price'
  | 'unavailable_external_lookup'
  | 'brand_release_update'
  | 'order_tracking'
  | 'cart_inquiry'
  | 'phone_comparison'
  | 'phone_recommendation'
  | 'phone_specs_or_slang'
  | 'tax_customs'
  | 'humor_or_sentiment'
  | 'general_knowledge'
  | 'multi_meaning_clarification'
  | 'clarification_needed';

export interface GivyChatMetadata {
  intent: GivyIntent;
  sentiment?: SentimentAnalysisResult;
  groundingSources?: GroundingSource[];
  verificationTimestamp?: string;
  priceReferences?: PriceReference[];
  kbRecordIds?: string[];
  factType?: FactType;
  modelUsed?: string;
  reasoningMode?: 'auto' | 'fast' | 'balanced' | 'deep' | 'maximum';
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  complexity?: 'simple' | 'moderate' | 'complex_multi_step';
  toolsUsed?: string[];
  subTasks?: string[];
  uncertaintyNotice?: string;
  clarificationQuestions?: string[];
  confidenceLevel?: 'high' | 'medium' | 'low';
  recoveryTriggered?: boolean;
  unavailableModel?: string;
  stockAlertAutoSubscribed?: boolean;
  stockAlertId?: string;
  suppressStoreProducts?: boolean;
  interactiveOptions?: string[];
  needsDiscoveryDomain?: string;
}

export interface SessionMemoryState {
  sessionId: string;
  lastUpdatedAt: string;
  preferredLanguage: 'ar-EG' | 'en' | 'mixed';
  customerName?: string;
  customerPhone?: string;
  accountHandle?: string;
  deviceLabel?: string;
  customerGovernorate?: string;
  lastBudgetEgp?: number;
  preferredUsageDomain?: string;
  preferredBrands: string[];
  recentModels: string[];
  interestedModels?: string[];
  recentTopics: string[];
  rollingLongTermSummary?: string;
  archivedSessionsCount?: number;
  lastSessionOpenedAt?: string;
  pendingClarificationTopic?: string;
  turnCount: number;
}

export interface MemoryBackupSnapshot {
  version: number;
  sessionId: string;
  savedAt: string;
  checksum: string;
  sessionMemory: SessionMemoryState;
  messageCount: number;
}
