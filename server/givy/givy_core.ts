import {
  BRAND_UPDATES_TRACKER,
  findBrandReleaseOrUpdateInfo,
} from '../../src/data/brandUpdatesTracker';
import type { ModuleHealthInfo, SessionMemoryState } from '../../src/types/givy';
import {
  createEmptySessionMemory,
  updateMemoryFromTurn,
} from '../../src/utils/conversationMemory';
import { createInitialModuleHealth, recordModuleSuccess } from '../../src/utils/selfRecovery';
import { buildClarificationPlan } from './clarification_engine';
import { buildSanitizedContext, sanitizeStoreContext } from './context_manager';
import {
  createConversationManager,
  type ConversationManager,
} from './conversation_manager';
import {
  createServerFirestoreBridge,
  type ServerFirestoreBridge,
} from './firestore_bridge';
import {
  createIntentClassifier,
  type IntentClassifier,
} from './intent_classifier';
import { retrieveGroundedKnowledge } from './knowledge_retrieval';
import {
  createReasoningEngine,
  type ReasoningEngine,
} from './reasoning_engine';
import {
  createResponseOrchestrator,
  type ResponseOrchestrator,
} from './response_orchestrator';
import {
  analyzeProductBarcodeStandalone,
  type BarcodeScanRequest,
  type ScannedProductDraft,
} from './barcode_scanner';
import type {
  GivyChatRequest,
  GivyOrchestratedResult,
  GivyStreamEvent,
  IntentClassificationResult,
  ModelOptionDescriptor,
  SanitizedRequestContext,
} from './types';

export const STANDALONE_MODEL_OPTIONS: ModelOptionDescriptor[] = [
  {
    id: 'givy-chat',
    label: 'Givy Chat · Standalone (Ready to Connect)',
    labelAr: 'شات جيفي · جاهز للربط',
    description: 'Standalone chat shell ready to connect any AI provider later.',
    descriptionAr: 'واجهة شات مستقلة وجاهزة للربط بمحرك الذكاء الاصطناعي لاحقاً.',
    supportsThinking: false,
    supportedThinkingLevels: ['LOW', 'MEDIUM', 'HIGH'],
    supportsHybridTools: false,
    isDefault: true,
  },
];

export interface GivyCore {
  conversationManager: ConversationManager;
  intentClassifier: IntentClassifier;
  reasoningEngine: ReasoningEngine;
  responseOrchestrator: ResponseOrchestrator;
  firestoreBridge: ServerFirestoreBridge;
  isConfigured(): boolean;
  getPublicConfig(): {
    chatReady: boolean;
    aiConnected: boolean;
    databaseConfigured: boolean;
    defaultModel: string;
    allowModelSelection: boolean;
    models: ModelOptionDescriptor[];
    activeSessionsCount: number;
    capabilities: string[];
  };
  validateModel(modelId?: string): { valid: boolean; resolved: 'givy-chat'; reason?: string };
  chat(request: GivyChatRequest): Promise<GivyOrchestratedResult>;
  streamChat(
    request: GivyChatRequest,
    emit: (event: GivyStreamEvent) => void,
    abortSignal?: AbortSignal
  ): Promise<void>;
  scanBarcode(request: BarcodeScanRequest): Promise<ScannedProductDraft>;
  resetConversation(conversationId: string): boolean;
  getLiveBrandUpdates(brandQuery: string): Promise<{
    ok: true;
    updatedAt: string;
    brands: typeof BRAND_UPDATES_TRACKER;
  }>;
  getChatHealth(): ModuleHealthInfo;
  resetChatHealth(): ModuleHealthInfo;
  probeConnection(): Promise<{ ok: boolean; chatReady: boolean; aiConnected: boolean; latencyMs: number }>;
}

export function createGivyCore(options?: {
  firestoreBridge?: ServerFirestoreBridge;
  customReplyBuilder?: (params: {
    context: SanitizedRequestContext;
    intent: IntentClassificationResult;
  }) => Promise<string> | string;
}): GivyCore {
  const firestoreBridge = options?.firestoreBridge ?? createServerFirestoreBridge();
  const conversationManager = createConversationManager();
  const intentClassifier = createIntentClassifier();
  const reasoningEngine = createReasoningEngine();
  const responseOrchestrator = createResponseOrchestrator({
    conversations: conversationManager,
    intentClassifier,
    reasoningEngine,
    customReplyBuilder: options?.customReplyBuilder,
  });

  let chatHealth: ModuleHealthInfo = createInitialModuleHealth().ai_chat_service;

  const enrichSanitizedContextWithDatabase = async (
    sanitized: SanitizedRequestContext,
    rawRequest: GivyChatRequest
  ): Promise<SanitizedRequestContext> => {
    if (!firestoreBridge.isConfigured()) {
      return sanitized;
    }

    const needsCatalogEnrichment = sanitized.storeContext.products.length === 0;
    const baseSession: SessionMemoryState = {
      ...createEmptySessionMemory(sanitized.sessionMemory.sessionId || sanitized.conversationId),
      ...sanitized.sessionMemory,
      sessionId: sanitized.sessionMemory.sessionId || sanitized.conversationId,
      lastUpdatedAt: sanitized.sessionMemory.lastUpdatedAt || new Date().toISOString(),
      preferredLanguage: sanitized.sessionMemory.preferredLanguage || 'ar-EG',
      preferredBrands: sanitized.sessionMemory.preferredBrands || [],
      recentModels: sanitized.sessionMemory.recentModels || [],
      recentTopics: sanitized.sessionMemory.recentTopics || [],
      turnCount: sanitized.sessionMemory.turnCount || 0,
    };

    const [storeDoc, hydratedMemory] = await Promise.all([
      needsCatalogEnrichment ? firestoreBridge.fetchStoreMainData() : Promise.resolve(null),
      firestoreBridge.hydrateCustomerMemory(baseSession),
    ]);

    let storeContext = sanitized.storeContext;
    if (storeDoc) {
      const dbStore = sanitizeStoreContext({
        ...(rawRequest.storeContext || {}),
        ...(storeDoc.settings && typeof storeDoc.settings === 'object' ? storeDoc.settings : {}),
        products: Array.isArray(storeDoc.products) ? storeDoc.products : storeContext.products,
        tickerNews: Array.isArray(storeDoc.tickerNews)
          ? storeDoc.tickerNews
          : storeContext.tickerNews,
        customStoreInstructions:
          storeContext.customStoreInstructions ||
          (storeDoc.givyConfig &&
          typeof storeDoc.givyConfig === 'object' &&
          typeof (storeDoc.givyConfig as Record<string, unknown>).customStoreInstructions === 'string'
            ? ((storeDoc.givyConfig as Record<string, unknown>).customStoreInstructions as string)
            : undefined),
      });
      storeContext = {
        ...storeContext,
        products: storeContext.products.length > 0 ? storeContext.products : dbStore.products,
        tickerNews:
          storeContext.tickerNews.length > 0 ? storeContext.tickerNews : dbStore.tickerNews,
        customStoreInstructions:
          storeContext.customStoreInstructions || dbStore.customStoreInstructions,
      };
    }

    return {
      ...sanitized,
      storeContext,
      sessionMemory: hydratedMemory,
    };
  };

  const persistTurnMemoryAsync = (ctx: SanitizedRequestContext, replyText?: string) => {
    if (!firestoreBridge.isConfigured()) return;
    const baseMem: SessionMemoryState = {
      ...createEmptySessionMemory(ctx.sessionMemory.sessionId || ctx.conversationId),
      ...ctx.sessionMemory,
      sessionId: ctx.sessionMemory.sessionId || ctx.conversationId,
      lastUpdatedAt: ctx.sessionMemory.lastUpdatedAt || new Date().toISOString(),
      preferredLanguage: ctx.sessionMemory.preferredLanguage || 'ar-EG',
      preferredBrands: ctx.sessionMemory.preferredBrands || [],
      recentModels: ctx.sessionMemory.recentModels || [],
      recentTopics: ctx.sessionMemory.recentTopics || [],
      turnCount: ctx.sessionMemory.turnCount || 0,
    };
    const updated = updateMemoryFromTurn(baseMem, ctx.userMessage, replyText?.slice(0, 80));
    void firestoreBridge.persistCustomerMemory(updated).catch(() => {});
  };

  return {
    conversationManager,
    intentClassifier,
    reasoningEngine,
    responseOrchestrator,
    firestoreBridge,

    isConfigured() {
      return true;
    },

    getPublicConfig() {
      return {
        chatReady: true,
        aiConnected: false,
        databaseConfigured: firestoreBridge.isConfigured(),
        defaultModel: 'givy-chat',
        allowModelSelection: false,
        models: STANDALONE_MODEL_OPTIONS,
        activeSessionsCount: conversationManager.getActiveSessionCount(),
        capabilities: [
          'standalone_chat_shell',
          'store_catalog_lookup',
          'infinite_customer_memory',
          'multi_device_memory_sync',
          'autonomous_self_healing',
        ],
      };
    },

    validateModel(modelId?: string) {
      const trimmed = String(modelId || '').trim();
      if (!trimmed || trimmed === 'givy-chat') {
        return { valid: true, resolved: 'givy-chat' };
      }
      return {
        valid: false,
        resolved: 'givy-chat',
        reason: `Model "${trimmed}" is not enabled in standalone mode.`,
      };
    },

    async chat(request) {
      const sanitized = buildSanitizedContext(request);
      const enriched = await enrichSanitizedContextWithDatabase(sanitized, request);
      const result = await responseOrchestrator.runTurn(enriched);
      chatHealth = recordModuleSuccess(chatHealth);
      persistTurnMemoryAsync(enriched, result.reply);
      return result;
    },

    async streamChat(request, emit, abortSignal) {
      const sanitized = buildSanitizedContext(request);
      const enriched = await enrichSanitizedContextWithDatabase(sanitized, request);
      let finalReply = '';
      await responseOrchestrator.streamTurn(
        enriched,
        (event) => {
          if (event.type === 'done' && event.reply) {
            finalReply = event.reply;
          }
          emit(event);
        },
        abortSignal
      );
      chatHealth = recordModuleSuccess(chatHealth);
      persistTurnMemoryAsync(enriched, finalReply);
    },

    async scanBarcode(request) {
      return analyzeProductBarcodeStandalone({ request });
    },

    resetConversation(conversationId) {
      return conversationManager.clearConversation(conversationId);
    },

    async getLiveBrandUpdates(brandQuery) {
      const matched = brandQuery ? findBrandReleaseOrUpdateInfo(brandQuery) : null;
      const baseline = matched ? [matched] : BRAND_UPDATES_TRACKER;

      return {
        ok: true,
        updatedAt: new Date().toISOString(),
        brands: baseline,
      };
    },

    getChatHealth() {
      return chatHealth;
    },

    resetChatHealth() {
      chatHealth = recordModuleSuccess(chatHealth);
      return chatHealth;
    },

    async probeConnection() {
      return {
        ok: true,
        chatReady: true,
        aiConnected: false,
        latencyMs: 1,
      };
    },
  };
}

export {
  buildClarificationPlan,
  buildSanitizedContext,
  retrieveGroundedKnowledge,
};
