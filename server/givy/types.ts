import type {
  GivyIntent,
  GroundingSource,
  IncidentReport,
  ModuleHealthInfo,
  PriceReference,
  SentimentAnalysisResult,
  SessionMemoryState,
} from '../../src/types/givy';
import type { Product, ProductColor } from '../../src/types/store';

export type ConfigurableModelId = 'givy-chat';

export type ReasoningMode = 'auto' | 'fast' | 'balanced' | 'deep' | 'maximum';

export type GivyThinkingLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';

export type ChatTurnPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export interface ChatTurnContent {
  role: 'user' | 'model';
  parts: ChatTurnPart[];
}

export interface ModelOptionDescriptor {
  id: ConfigurableModelId;
  label: string;
  labelAr: string;
  description: string;
  descriptionAr: string;
  supportsThinking: boolean;
  supportedThinkingLevels: GivyThinkingLevel[];
  supportsHybridTools: boolean;
  isDefault: boolean;
}

export interface StoreContextProductSummary {
  id?: string;
  name: string;
  brand: string;
  condition: string;
  price: number;
  specs: string;
  hasTax: boolean;
  colors?: ProductColor[];
  taxAmount?: string;
  taxInstallmentMonths?: string;
  taxNotes?: string;
  inStock?: boolean;
}

export interface SanitizedStoreContext {
  storeName: string;
  address: string;
  mapsUrl?: string;
  openingHour: string;
  closingHour: string;
  ordersWhatsApp?: string;
  generalWhatsApp?: string;
  tickerNews: Array<{
    brand: string;
    title: string;
    expectedPrice?: string;
    badgeText?: string;
  }>;
  cartSummary: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
  matchedOrderStatus?: {
    trackingCode: string;
    status: string;
    total: number;
    governorate: string;
  };
  customStoreInstructions?: string;
  products: StoreContextProductSummary[];
}

export interface SanitizedTurnHistoryItem {
  role: 'user' | 'model';
  text: string;
  timestamp?: string;
}

export interface SanitizedRequestContext {
  conversationId: string;
  userMessage: string;
  history: SanitizedTurnHistoryItem[];
  replaceHistory?: boolean;
  sessionMemory: Partial<SessionMemoryState>;
  storeContext: SanitizedStoreContext;
  requestedModel?: string;
  reasoningMode: ReasoningMode;
  unavailableModelHint?: string;
  imageAttachment?: {
    base64: string;
    mimeType: string;
  };
}

export type SemanticLanguage = 'ar-EG' | 'ar' | 'en' | 'mixed';

export type ComplexityLevel = 'simple' | 'moderate' | 'complex_multi_step';

export type InformationCompleteness = 'complete' | 'partial' | 'ambiguous';

export interface IntentClassificationResult {
  primaryIntent: GivyIntent;
  semanticSummary: string;
  userLanguage: SemanticLanguage;
  complexity: ComplexityLevel;
  isStoreRelated: boolean;
  requiresLiveWebSearch: boolean;
  requiresCatalogLookup: boolean;
  informationCompleteness: InformationCompleteness;
  missingInformation: string[];
  subTasks: string[];
  recommendedTools: string[];
  uncertaintyTopics: string[];
  safetyFlag: 'safe' | 'admin_secret_request';
}

export interface ClarificationPlan {
  needed: boolean;
  mode: 'none' | 'answer_with_assumptions' | 'ask_first';
  clarificationQuestions: string[];
  suggestedAssumptions: string[];
  interactiveOptions: string[];
  rationale: string;
}

export interface CatalogMatchRecord {
  name: string;
  brand: string;
  condition: string;
  price: number;
  specs: string;
  hasTax: boolean;
  colors?: string[];
  taxSummary: string;
  matchType: 'exact_variant' | 'different_variant' | 'brand_or_budget_match';
}

export interface RetrievedDeviceEvidence {
  modelName: string;
  brand: string;
  releaseYear: number;
  tier: string;
  display: string;
  processor: string;
  camera: string;
  batteryAndCharging: string;
  durabilityAndIp: string;
  softwareAndUpdates: string;
  connectivity: string;
  strengths: string[];
  tradeoffs: string[];
  inStoreExact: CatalogMatchRecord | null;
  inStoreOtherVariant: CatalogMatchRecord | null;
  externalReference?: {
    variantLabel: string;
    estimatedEgp?: number;
    estimatedUsd?: number;
    sourceName?: string;
  };
}

export interface RetrievedKnowledgeBundle {
  matchedCatalogProducts: CatalogMatchRecord[];
  deviceEvidence: RetrievedDeviceEvidence[];
  brandUpdates: Array<{
    brand: string;
    latestFlagship: string;
    latestOsVersion: string;
    upcomingWindow: string;
    recentHighlights: string[];
    verificationNote: string;
  }>;
  priceReferences: PriceReference[];
  unavailableModel?: string;
  knowledgeGaps: string[];
  requiresLiveWebVerification: boolean;
}

export interface ToolExecutionRecord {
  toolName: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
  foundMatch: boolean;
  uncertaintyFlag?: string;
}

export interface ReasoningPlanResult {
  thinkingLevel: GivyThinkingLevel;
  subSteps: string[];
  toolRoundsExecuted: number;
  toolsUsed: ToolExecutionRecord[];
  toolConversationContents: ChatTurnContent[];
  draftAnalysisNotes: string;
  priceReferences: PriceReference[];
  groundingSources: GroundingSource[];
  uncertaintySignals: string[];
  confidenceLevel: 'high' | 'medium' | 'low';
}

export interface GivyChatRequest {
  conversationId?: string;
  message: string;
  history?: Array<{ sender: 'user' | 'ai'; text: string }>;
  replaceHistory?: boolean;
  sessionMemory?: Partial<SessionMemoryState>;
  unavailableModel?: string;
  storeContext?: Record<string, unknown>;
  model?: string;
  reasoningMode?: ReasoningMode;
  imageAttachment?: {
    base64: string;
    mimeType: string;
  };
}

export interface GivyOrchestratedResult {
  conversationId: string;
  reply: string;
  source: 'givy_chat' | 'policy_guard';
  metadata: {
    intent: GivyIntent;
    sentiment?: SentimentAnalysisResult;
    modelUsed: ConfigurableModelId;
    reasoningMode: ReasoningMode;
    thinkingLevel: GivyThinkingLevel;
    complexity: ComplexityLevel;
    toolsUsed: string[];
    subTasks?: string[];
    uncertaintyNotice?: string;
    clarificationQuestions?: string[];
    interactiveOptions?: string[];
    groundingSources?: GroundingSource[];
    priceReferences?: PriceReference[];
    unavailableModel?: string;
    verificationTimestamp: string;
    confidenceLevel?: 'high' | 'medium' | 'low';
  };
}

export type GivyStreamEvent =
  | {
      type: 'status';
      stage: 'analyzing_intent' | 'retrieving_knowledge' | 'reasoning_and_tools' | 'streaming_response';
      labelAr: string;
      labelEn: string;
    }
  | { type: 'meta'; source: 'givy_chat' | 'policy_guard'; metadata: Partial<GivyOrchestratedResult['metadata']> }
  | { type: 'chunk'; text: string }
  | {
      type: 'done';
      reply: string;
      source: 'givy_chat' | 'policy_guard';
      metadata: GivyOrchestratedResult['metadata'];
    }
  | { type: 'error'; code: string; error: string };

export interface GivyCoreDependencies {
  chatHealth: ModuleHealthInfo;
  onIncident?: (report: IncidentReport) => void;
  productsFallback?: Product[];
}
