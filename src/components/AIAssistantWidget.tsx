import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Bot,
  Brain,
  Camera,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Pencil,
  RotateCcw,
  Send,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  Square,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CartItem,
  ChatMessage,
  CloudSyncStatus,
  GivyCloudConfig,
  Language,
  Order,
  Product,
  StockAlertSubscription,
  StoreSettings,
  TickerNewsItem,
} from '../types/store';
import type {
  AppModuleId,
  GivyChatMetadata,
  IncidentReport,
  ModuleHealthInfo,
  SessionMemoryState,
} from '../types/givy';
import {
  fetchGivyServerConfig,
  probeServerChatConnection,
  streamGivyChat,
  type GivyPublicModelOption,
  type GivyReasoningMode,
} from '../services/givyApiClient';
import { updateMemoryFromTurn } from '../utils/conversationMemory';
import {
  detectAppProblemModule,
  runSafeRecoverySequence,
  shouldAutoRecoverFromError,
} from '../utils/selfRecovery';
import {
  compressImageFileForVision,
  findStoreProductsMentionedInText,
  type CompressedChatImage,
} from '../utils/imageAttachment';
import { resolvePhoneEntities } from '../utils/phoneIntelligence';
import { calculateInstallment, filterProducts, formatEGP } from '../utils/storeLogic';
import {
  detectSpeechLanguage,
  prepareTextForSpeech,
  selectBestSpeechVoice,
} from '../utils/chatStreamParser';
import {
  prepareEditAndResendMessages,
  prepareResendUserMessage,
} from '../utils/chatMessageActions';
import {
  buildEffectiveGivyModels,
  DEFAULT_GIVY_CLOUD_CONFIG,
} from '../utils/givyCloudConfig';
import { getAppPermissionStatuses, requestAppPermission } from '../utils/permissions';
import { GivyMessageMarkdown } from './GivyMessageMarkdown';

interface AIAssistantWidgetProps {
  isOpen: boolean;
  onToggle: () => void;
  messages: ChatMessage[];
  onAppendMessage: (msg: ChatMessage) => void;
  onReplaceMessages?: (nextMessages: ChatMessage[]) => void;
  givyConfig?: GivyCloudConfig;
  sessionMemory: SessionMemoryState;
  onUpdateSessionMemory: (next: SessionMemoryState) => void;
  onLinkCustomerProfile?: (identifier: string) => Promise<SessionMemoryState | null>;
  moduleHealth: Record<AppModuleId, ModuleHealthInfo>;
  onUpdateModuleHealth: (next: Record<AppModuleId, ModuleHealthInfo>) => void;
  onRecordIncident: (incident: IncidentReport) => Promise<void> | void;
  onVerifyCloudSync: () => Promise<{ ok: boolean; message: string }>;
  onDiagnosticResetState?: () => void;
  isOnline: boolean;
  products: Product[];
  cloudSyncStatus: CloudSyncStatus;
  settings: StoreSettings;
  lang: Language;
  cartItems?: CartItem[];
  orders?: Order[];
  tickerNews?: TickerNewsItem[];
  onAutoSubscribeStockAlert?: (modelTitle: string, phone?: string) => Promise<StockAlertSubscription>;
  onSaveBugReport: (reportText: string) => Promise<void> | void;
  onAddToCart: (product: Product) => void;
  onOpenProduct: (product: Product) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const AIAssistantWidget: React.FC<AIAssistantWidgetProps> = ({
  isOpen,
  onToggle,
  messages,
  onAppendMessage,
  onReplaceMessages,
  givyConfig = DEFAULT_GIVY_CLOUD_CONFIG,
  sessionMemory,
  onUpdateSessionMemory,
  onLinkCustomerProfile,
  moduleHealth,
  onUpdateModuleHealth,
  onRecordIncident,
  onVerifyCloudSync,
  onDiagnosticResetState,
  isOnline,
  products,
  cloudSyncStatus,
  settings,
  lang,
  cartItems = [],
  orders = [],
  tickerNews = [],
  onAutoSubscribeStockAlert,
  onSaveBugReport,
  onAddToCart,
  onOpenProduct,
}) => {
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingStage, setStreamingStage] = useState<{ labelAr: string; labelEn: string } | null>(
    null
  );
  const [streamingMeta, setStreamingMeta] = useState<Partial<GivyChatMetadata> | null>(null);
  const [serverModels, setServerModels] = useState<GivyPublicModelOption[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>(
    givyConfig.defaultModel || 'givy-chat'
  );
  const [serverAllowsSelection, setServerAllowsSelection] = useState<boolean>(false);
  const [reasoningMode, setReasoningMode] = useState<GivyReasoningMode>(
    givyConfig.defaultReasoningMode || 'fast'
  );
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [pendingImage, setPendingImage] = useState<CompressedChatImage | null>(null);
  const [imageAttachBusy, setImageAttachBusy] = useState(false);
  const [imageAttachError, setImageAttachError] = useState('');
  const [alertPhones, setAlertPhones] = useState<Record<string, string>>({});
  const [savedAlertPhones, setSavedAlertPhones] = useState<Record<string, boolean>>({});
  const [databaseConfigured, setDatabaseConfigured] = useState<boolean>(true);
  const [profileLinkOpen, setProfileLinkOpen] = useState<boolean>(false);
  const [profileIdentifierInput, setProfileIdentifierInput] = useState<string>('');
  const [profileLinkBusy, setProfileLinkBusy] = useState<boolean>(false);
  const [profileLinkFeedback, setProfileLinkFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const bottomRef = useRef<HTMLDivElement>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const streamingTextRef = useRef('');
  const userPickedModelRef = useRef(false);
  const userPickedReasoningRef = useRef(false);

  const availableModels = buildEffectiveGivyModels(serverModels, givyConfig);
  const allowModelSelection = serverAllowsSelection && givyConfig.allowModelSelection;

  const supportsSpeechInput =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  useEffect(() => {
    let active = true;
    fetchGivyServerConfig().then((cfg) => {
      if (!active || !cfg) return;
      if (typeof cfg.databaseConfigured === 'boolean') {
        setDatabaseConfigured(cfg.databaseConfigured);
      }
      setServerModels(cfg.models || []);
      setServerAllowsSelection(Boolean(cfg.allowModelSelection));
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    const enabledIds = new Set(availableModels.map((m) => m.id));
    if (!userPickedModelRef.current || !enabledIds.has(selectedModel)) {
      const nextDefault = enabledIds.has(givyConfig.defaultModel)
        ? givyConfig.defaultModel
        : availableModels[0]?.id || 'givy-chat';
      setSelectedModel(nextDefault);
    }
    if (!userPickedReasoningRef.current) {
      setReasoningMode(givyConfig.defaultReasoningMode || 'fast');
    }
  }, [givyConfig.defaultModel, givyConfig.defaultReasoningMode, availableModels, selectedModel]);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, streamingText, isOpen]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopGenerating = () => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId((prev) => (prev === msgId ? null : prev)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSpeakMessage = (msgId: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }

    void requestAppPermission('audio');
    window.speechSynthesis.cancel();

    const spokenText = prepareTextForSpeech(text);
    if (!spokenText) return;

    const detectedLang = detectSpeechLanguage(spokenText);

    const speakWithLoadedVoices = () => {
      const utterance = new SpeechSynthesisUtterance(spokenText);
      const voices = window.speechSynthesis.getVoices() || [];
      const bestVoice = selectBestSpeechVoice(voices, detectedLang);
      if (bestVoice) {
        utterance.voice = bestVoice;
        utterance.lang = bestVoice.lang;
      } else {
        utterance.lang = detectedLang === 'ar' ? 'ar-EG' : 'en-US';
      }
      utterance.rate = detectedLang === 'ar' ? 0.98 : 1.02;
      utterance.pitch = 1.0;
      utterance.onend = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
      utterance.onerror = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
      setSpeakingMsgId(msgId);
      window.speechSynthesis.speak(utterance);
    };

    const existingVoices = window.speechSynthesis.getVoices();
    if (existingVoices.length > 0) {
      speakWithLoadedVoices();
    } else {
      let spoken = false;
      const onVoicesReady = () => {
        if (spoken) return;
        spoken = true;
        window.speechSynthesis.removeEventListener('voiceschanged', onVoicesReady);
        speakWithLoadedVoices();
      };
      window.speechSynthesis.addEventListener('voiceschanged', onVoicesReady);
      setTimeout(() => {
        if (!spoken) {
          spoken = true;
          window.speechSynthesis.removeEventListener('voiceschanged', onVoicesReady);
          speakWithLoadedVoices();
        }
      }, 220);
    }
  };

  const handleToggleVoiceInput = async () => {
    if (typeof window === 'undefined') return;
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRecCtor =
      ((window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as
        | (new () => SpeechRecognitionInstance)
        | undefined;
    if (!SpeechRecCtor) return;

    const micPerm = await requestAppPermission('microphone');
    if (micPerm === 'denied') {
      onAppendMessage({
        id: `a-mic-${Date.now()}`,
        sender: 'ai',
        text:
          lang === 'ar'
            ? 'الميكروفون محظور حالياً في المتصفح 🎙️. تقدر تسمح به من إعدادات المتصفح أو من قسم الأذونات في الإعدادات.'
            : 'Microphone permission is blocked in browser settings.',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    try {
      const recognition = new SpeechRecCtor();
      recognition.lang = lang === 'ar' ? 'ar-EG' : 'en-US';
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()));
        }
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const registerUnavailableAlertIfNeeded = async (modelName?: string) => {
    if (!modelName || !onAutoSubscribeStockAlert) return undefined;
    try {
      const sub = await onAutoSubscribeStockAlert(modelName);
      return sub.id;
    } catch {
      return undefined;
    }
  };

  const findMatchingStoreProducts = (query: string): Product[] => {
    const q = query.toLowerCase().trim();
    if (!q) return [];
    const inStock = products.filter((p) => p.inStock !== false);
    const matches = inStock.filter((p) => {
      const nameL = p.name.toLowerCase();
      const brandL = p.brand.toLowerCase();
      return q.includes(nameL) || (brandL.length >= 4 && q.includes(brandL));
    });
    return matches.slice(0, 3);
  };

  const detectUnavailableModel = (query: string): string | undefined => {
    const entities = resolvePhoneEntities(query);
    if (entities.length === 0) return undefined;
    const target = entities[0];
    const inStore = products.some(
      (p) => p.inStock !== false && p.name.toLowerCase().includes(target.modelName.toLowerCase())
    );
    return inStore ? undefined : target.modelName;
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageAttachError('');
    setImageAttachBusy(true);
    try {
      const compressed = await compressImageFileForVision(file);
      setPendingImage(compressed);
    } catch (err) {
      setImageAttachError(
        err instanceof Error && err.message
          ? err.message
          : lang === 'ar'
            ? 'تعذر تجهيز الصورة المرفوعة.'
            : 'Unable to process image.'
      );
    } finally {
      setImageAttachBusy(false);
    }
  };

  const sendMessage = async (
    textToSend: string,
    options?: {
      skipUserAppend?: boolean;
      historyOverride?: ChatMessage[];
      replaceHistory?: boolean;
      imageAttachment?: CompressedChatImage | null;
    }
  ) => {
    const activeImage = options?.imageAttachment !== undefined ? options.imageAttachment : pendingImage;
    const rawText = textToSend.trim();
    const effectiveText =
      rawText ||
      (activeImage
        ? lang === 'ar'
          ? 'افحص صورة الموبايل دي وقولي نوعه إيه وموجود في المتجر بكام؟'
          : 'Identify this phone from the photo and check if it is in stock.'
        : '');

    if (!effectiveText || isTyping) return;

    if (!options?.skipUserAppend) {
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        sender: 'user',
        text: effectiveText,
        imageDataUrl: activeImage?.dataUrl,
        timestamp: new Date().toISOString(),
      };
      onAppendMessage(userMsg);
      setInput('');
      setPendingImage(null);
      setImageAttachError('');
    }

    setIsTyping(true);
    streamingTextRef.current = '';
    setStreamingText('');
    setStreamingStage(null);
    setStreamingMeta(null);

    const updatedMemory = updateMemoryFromTurn(
      sessionMemory,
      activeImage ? `${effectiveText} (بحث بصورة)` : effectiveText
    );
    onUpdateSessionMemory(updatedMemory);

    const executeSelfHealing = async (moduleId: AppModuleId, promptLabel: string) => {
      return runSafeRecoverySequence({
        moduleId,
        userPrompt: promptLabel,
        currentHealth: moduleHealth,
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : isOnline,
        catalogCount: products.length,
        kbCount: products.length,
        onUpdateHealth: onUpdateModuleHealth,
        probeBackend: () => probeServerChatConnection(),
        resetServerHealth: async () => {
          try {
            const res = await fetch('/api/recover', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ moduleId }),
            });
            return res.ok;
          } catch {
            return false;
          }
        },
        testStoreCapabilities: () => {
          const testedFeatures: string[] = [];
          const issuesFound: string[] = [];

          // 1. Test catalog & pricing integrity
          const validProducts = products.filter((p) => p.price > 0 && Boolean(p.name));
          testedFeatures.push(`الكتالوج (${validProducts.length})`);
          if (validProducts.length === 0) issuesFound.push('الكتالوج فارغ');

          // 2. Test search & category/tax filter engine
          const filteredSample = filterProducts(products, [], {
            category: 'all',
            searchQuery: 'Samsung',
            taxFilter: 'all',
            sortBy: 'featured',
          });
          testedFeatures.push(`البحث والفلاتر (${filteredSample.length})`);

          // 3. Test installment calculator
          const inst = calculateInstallment(20000, 10, 12);
          testedFeatures.push(`حاسبة الأقساط (${inst.monthlyPayment > 0 ? 'سليمة' : 'تحتاج مراجعة'})`);
          if (inst.monthlyPayment <= 0) issuesFound.push('حاسبة الأقساط');

          // 4. Verify cart & news ticker readiness (read-only)
          testedFeatures.push(`السلة (${cartItems.length}) والأخبار (${tickerNews.length})`);

          return {
            ok: issuesFound.length === 0,
            testedFeatures,
            issuesFound,
            adminPanelLocked: true,
          };
        },
        resyncCloud: async () => {
          const res = await onVerifyCloudSync();
          return { ok: res.ok };
        },
        reinitSearchAndState: onDiagnosticResetState,
        checkPermissions: async () => {
          const perms = await getAppPermissionStatuses();
          return {
            ...perms,
            speechRecognition: supportsSpeechInput,
          };
        },
      });
    };

    try {
      // Autonomous Self-Healing Flow when user reports any technical/loading/price issue
      const detectedProblemModule = !activeImage ? detectAppProblemModule(effectiveText) : null;
      if (detectedProblemModule) {
        setStreamingStage({
          labelAr: 'جيفي يفحص التطبيق ويعيد مزامنة قاعدة البيانات والواجهة تلقائياً...',
          labelEn: 'Auto-healing store checks & cloud sync...',
        });
        const recovery = await executeSelfHealing(detectedProblemModule, effectiveText);
        void onRecordIncident(recovery.incidentReport);
        void onSaveBugReport(effectiveText);
        onAppendMessage({
          id: `a-${Date.now()}`,
          sender: 'ai',
          text: recovery.userMessageAr,
          timestamp: new Date().toISOString(),
          metadata: {
            intent: 'app_problem_recovery',
            recoveryTriggered: true,
            verificationTimestamp: new Date().toISOString(),
          },
        });
        return;
      }

      const trackingCodeMatch = effectiveText.match(/\b(WG-[A-Z0-9-]{4,16})\b/i);
      const matchedOrder = trackingCodeMatch
        ? orders.find((o) => o.trackingCode.toUpperCase() === trackingCodeMatch[1].toUpperCase())
        : undefined;

      const unavailableModel = activeImage ? undefined : detectUnavailableModel(effectiveText);

      const safeStoreContext = {
        storeName: settings.storeName,
        address: settings.address,
        mapsUrl: settings.mapsUrl,
        openingHour: settings.openingHour,
        closingHour: settings.closingHour,
        ordersWhatsApp: settings.ordersWhatsApp,
        generalWhatsApp: settings.generalWhatsApp,
        customStoreInstructions: givyConfig.customStoreInstructions || undefined,
        tickerNews: tickerNews.slice(0, 8).map((tn) => ({
          brand: tn.brand,
          title: tn.title,
          expectedPrice: tn.expectedPrice,
          badgeText: tn.badgeText,
        })),
        cartSummary: cartItems.map((ci) => ({
          name: ci.product.name,
          quantity: ci.quantity,
          price: ci.product.price,
        })),
        matchedOrderStatus: matchedOrder
          ? {
              trackingCode: matchedOrder.trackingCode,
              status: matchedOrder.status,
              total: matchedOrder.total,
              governorate: matchedOrder.governorate,
            }
          : undefined,
        products: products
          .filter((p) => p.inStock !== false)
          .slice(0, 65)
          .map((p) => ({
            id: p.id,
            name: p.name,
            brand: p.brand,
            condition: p.condition,
            price: p.price,
            specs: p.specs,
            colors: p.colors,
            hasTax: p.hasTax,
            taxAmount: p.taxAmount,
            taxInstallmentMonths: p.taxInstallmentMonths,
            taxNotes: p.taxNotes,
          })),
      };

      const historySource = options?.historyOverride ?? messages;
      const runStreamOnce = async () => {
        const abortController = new AbortController();
        streamAbortRef.current = abortController;
        return streamGivyChat({
          payload: {
            conversationId: updatedMemory.sessionId,
            message: effectiveText,
            history: historySource.slice(-12).map((m) => ({ sender: m.sender, text: m.text })),
            replaceHistory: Boolean(options?.replaceHistory),
            sessionMemory: updatedMemory,
            unavailableModel,
            imageAttachment: activeImage
              ? { base64: activeImage.base64, mimeType: activeImage.mimeType }
              : undefined,
            storeContext: safeStoreContext,
            model: selectedModel || undefined,
            reasoningMode,
          },
          signal: abortController.signal,
          onStatus: (stage) => {
            setStreamingStage({ labelAr: stage.labelAr, labelEn: stage.labelEn });
          },
          onMeta: (meta) => {
            setStreamingMeta(meta);
          },
          onChunk: (acc) => {
            streamingTextRef.current = acc;
            setStreamingText(acc);
          },
        });
      };

      let result: { reply: string; metadata: Partial<GivyChatMetadata> };
      try {
        result = await runStreamOnce();
      } catch (firstErr) {
        if (firstErr instanceof Error && firstErr.name === 'AbortError') {
          throw firstErr;
        }
        if (shouldAutoRecoverFromError(firstErr)) {
          setStreamingStage({
            labelAr: 'حدث تعذر عابر — جاري الإصلاح الذاتي وفحص الاتصال...',
            labelEn: 'Transient issue detected — auto-healing & checking server...',
          });
          const autoRecovery = await executeSelfHealing('givy_chat', effectiveText);
          void onRecordIncident(autoRecovery.incidentReport);
          const chatServerReady = autoRecovery.stepsExecuted.some((s) =>
            s.startsWith('chat_server_ok_')
          );
          if (!chatServerReady) {
            throw firstErr;
          }
          streamingTextRef.current = '';
          setStreamingText('');
          result = await runStreamOnce();
        } else {
          throw firstErr;
        }
      }

      const { reply: accumulated, metadata: serverMetadata } = result;
      if (!accumulated.trim()) {
        throw new Error(
          lang === 'ar'
            ? 'لم يصل رد من محرك الذكاء الاصطناعي. حاول مرة أخرى.'
            : 'No response received from AI engine. Please try again.'
        );
      }

      // Extract identified model into Infinite Memory & match store cards
      onUpdateSessionMemory(
        updateMemoryFromTurn(updatedMemory, accumulated.slice(0, 220), activeImage ? 'نتيجة فحص صورة' : undefined)
      );

      const matchedByQuery = findMatchingStoreProducts(effectiveText);
      const matchedByReply = findStoreProductsMentionedInText(accumulated, products);
      const mergedProductsMap = new Map<string, Product>();
      for (const p of [...matchedByQuery, ...matchedByReply]) {
        mergedProductsMap.set(p.id, p);
      }
      const matchedProducts = Array.from(mergedProductsMap.values()).slice(0, 3);

      const finalUnavailableModel = unavailableModel || serverMetadata.unavailableModel;
      const alertId = await registerUnavailableAlertIfNeeded(finalUnavailableModel);

      const mergedMetadata: GivyChatMetadata = {
        intent: serverMetadata.intent || (activeImage ? 'vision_phone_lookup' : 'general_knowledge'),
        ...serverMetadata,
        unavailableModel: finalUnavailableModel,
        stockAlertAutoSubscribed: Boolean(alertId),
        stockAlertId: alertId,
      };

      onAppendMessage({
        id: `a-${Date.now()}`,
        sender: 'ai',
        text: accumulated,
        timestamp: new Date().toISOString(),
        suggestedProducts: matchedProducts.length > 0 ? matchedProducts : undefined,
        metadata: mergedMetadata,
      });
      if (
        mergedMetadata.modelUsed &&
        mergedMetadata.modelUsed !== selectedModel &&
        availableModels.some((m) => m.id === mergedMetadata.modelUsed)
      ) {
        setSelectedModel(mergedMetadata.modelUsed);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        const partial = streamingTextRef.current;
        if (partial.trim()) {
          onAppendMessage({
            id: `a-${Date.now()}`,
            sender: 'ai',
            text: partial,
            timestamp: new Date().toISOString(),
            metadata: {
              intent: streamingMeta?.intent || 'general_knowledge',
              ...streamingMeta,
            },
          });
        }
        return;
      }

      const errMessage =
        err instanceof Error && err.message
          ? err.message
          : lang === 'ar'
            ? 'تعذر الاتصال بمحرك الذكاء الاصطناعي حالياً.'
            : 'Unable to reach AI service right now.';

      onAppendMessage({
        id: `a-${Date.now()}`,
        sender: 'ai',
        text: errMessage,
        timestamp: new Date().toISOString(),
        metadata: {
          intent: 'general_knowledge',
        },
      });
    } finally {
      streamAbortRef.current = null;
      streamingTextRef.current = '';
      setStreamingText('');
      setStreamingStage(null);
      setStreamingMeta(null);
      setIsTyping(false);
    }
  };

  const handleResendUserMessage = (msgId: string) => {
    if (isTyping) return;
    const plan = prepareResendUserMessage(messages, msgId);
    if (!plan) return;
    if (plan.mode === 'in_place_latest' && plan.updatedMessages && onReplaceMessages) {
      onReplaceMessages(plan.updatedMessages);
      void sendMessage(plan.textToSend, {
        skipUserAppend: true,
        historyOverride: plan.historyBeforeTarget,
        replaceHistory: true,
      });
      return;
    }
    void sendMessage(plan.textToSend);
  };

  const handleStartEditMessage = (msg: ChatMessage) => {
    if (isTyping || msg.sender !== 'user') return;
    setEditingMsgId(msg.id);
    setEditingText(msg.text);
  };

  const handleCancelEditMessage = () => {
    setEditingMsgId(null);
    setEditingText('');
  };

  const handleSaveAndResendEdit = (msgId: string) => {
    if (isTyping) return;
    const plan = prepareEditAndResendMessages(messages, msgId, editingText);
    if (!plan) return;
    setEditingMsgId(null);
    setEditingText('');
    if (onReplaceMessages) {
      onReplaceMessages(plan.updatedMessages);
      void sendMessage(plan.editedText, {
        skipUserAppend: true,
        historyOverride: plan.historyBeforeTarget,
        replaceHistory: true,
      });
    } else {
      void sendMessage(plan.editedText);
    }
  };

  if (!givyConfig.enabled) {
    return null;
  }

  const quickPrompts =
    lang === 'ar'
      ? [
          'رشحلي موبايل في حدود 20 ألف',
          'iPhone 18 هينزل إمتى؟',
          'مواصفات vivo X300 Pro',
          'قارن S25 Ultra و iPhone 16 Pro Max',
          'أخبار تحديثات شركات الموبايلات',
        ]
      : [
          'Help me choose a phone',
          'When will iPhone 18 launch?',
          'Compare S25 Ultra vs iPhone 16 Pro Max',
          'vivo X300 Pro specs & external price',
        ];

  return (
    <>
      {/* Floating AI Assistant Trigger */}
      <button
        type="button"
        onClick={onToggle}
        className="fixed bottom-24 md:bottom-5 start-3 md:start-5 z-40 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#111317] px-3.5 py-2 text-xs font-extrabold text-[#FFCC00] shadow-xl ring-2 ring-[#FFCC00] transition hover:scale-105"
        aria-label={lang === 'ar' ? 'فتح مساعد وجيه الذكي (جيفي)' : 'Open Wageeh Smart Assistant'}
      >
        <Bot className="h-5 w-5 shrink-0" />
        <span className="hidden sm:inline">
          {lang === 'ar' ? 'جيفي · مساعد G Store' : 'Givy · G Store AI'}
        </span>
      </button>

      {/* AI Chat Drawer / Workspace */}
      {isOpen && (
        <div
          className={`fixed inset-0 z-50 flex items-end sm:items-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm ${
            isExpanded ? 'justify-center' : 'justify-start'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'محادثة جيفي مساعد G Store الذكي' : 'Givy AI Chat'}
        >
          <div
            className={`flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border shadow-2xl transition-all duration-200 ${
              isExpanded
                ? 'h-[92vh] sm:h-[86vh] w-full sm:max-w-3xl'
                : 'h-[85vh] sm:h-[650px] w-full sm:max-w-md'
            }`}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between bg-[#111317] px-4 py-3.5 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFCC00] text-[#111317]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold truncate">
                    {lang === 'ar' ? 'جيفي — مساعد G Store / وجيه ستور' : 'Givy — G Store Smart AI'}
                  </h2>
                  <p className="text-[11px] text-[#FFCC00] flex items-center gap-1 truncate">
                    <Cloud className="h-3 w-3 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? `شات جيفي · جاهز للربط (${cloudSyncStatus.state})`
                        : `Givy Chat · Ready to Connect (${cloudSyncStatus.state})`}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  className="hidden sm:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
                  aria-label={
                    isExpanded
                      ? lang === 'ar'
                        ? 'تصغير نافذة المحادثة'
                        : 'Compact chat view'
                      : lang === 'ar'
                        ? 'توسيع نافذة المحادثة'
                        : 'Expand chat view'
                  }
                  title={isExpanded ? (lang === 'ar' ? 'تصغير' : 'Compact') : lang === 'ar' ? 'توسيع' : 'Expand'}
                >
                  {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopGenerating();
                    onToggle();
                  }}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/10"
                  aria-label={lang === 'ar' ? 'إغلاق المساعد الذكي' : 'Close AI chat'}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Configurable Model & Reasoning Bar */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Brain className="h-3.5 w-3.5 text-[#FFCC00] shrink-0" />
                {allowModelSelection && availableModels.length > 1 ? (
                  <select
                    aria-label={lang === 'ar' ? 'اختيار وضع المحادثة' : 'Select chat mode'}
                    value={selectedModel || availableModels.find((m) => m.isDefault)?.id || 'givy-chat'}
                    disabled={isTyping}
                    onChange={(e) => {
                      userPickedModelRef.current = true;
                      setSelectedModel(e.target.value);
                    }}
                    className="rounded-lg border px-2 py-0.5 text-[11px] font-bold outline-none focus:border-[#FFCC00] disabled:opacity-60"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    {availableModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {lang === 'ar' ? m.labelAr : m.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span
                    className="rounded-lg border px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    {lang === 'ar' ? 'شات جيفي · جاهز للربط' : 'Givy Chat · Ready to Connect'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                <label htmlFor="givy-reasoning-select" className="text-[10px] opacity-70 font-bold">
                  {lang === 'ar' ? 'التفكير:' : 'Reasoning:'}
                </label>
                <select
                  id="givy-reasoning-select"
                  aria-label={lang === 'ar' ? 'مستوى الاستدلال' : 'Reasoning mode'}
                  value={reasoningMode}
                  disabled={isTyping}
                  onChange={(e) => {
                    userPickedReasoningRef.current = true;
                    setReasoningMode(e.target.value as GivyReasoningMode);
                  }}
                  className="rounded-lg border px-2 py-0.5 text-[11px] font-bold outline-none focus:border-[#FFCC00] disabled:opacity-60"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <option value="auto">{lang === 'ar' ? 'تلقائي ذكي' : 'Auto'}</option>
                  <option value="fast">{lang === 'ar' ? 'سريع' : 'Fast'}</option>
                  <option value="balanced">{lang === 'ar' ? 'متوازن' : 'Balanced'}</option>
                  <option value="deep">{lang === 'ar' ? 'عميق' : 'Deep'}</option>
                  <option value="maximum">{lang === 'ar' ? 'أقصى استدلال' : 'Max Reasoning'}</option>
                </select>
                {onLinkCustomerProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileLinkOpen((prev) => !prev);
                      setProfileLinkFeedback(null);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold transition ${
                      sessionMemory.customerPhone || sessionMemory.accountHandle
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'hover:border-[#FFCC00]'
                    }`}
                    style={
                      !(sessionMemory.customerPhone || sessionMemory.accountHandle)
                        ? {
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--bg-surface-muted)',
                          }
                        : undefined
                    }
                    title={
                      lang === 'ar'
                        ? 'مزامنة ذاكرة العميل عبر المتصفحات والهواتف والحسابات'
                        : 'Sync customer memory across browsers, phones & accounts'
                    }
                  >
                    <UserCheck className="h-3 w-3 shrink-0" />
                    <span className="max-w-[110px] truncate">
                      {sessionMemory.customerPhone ||
                        sessionMemory.accountHandle ||
                        (lang === 'ar' ? 'ربط هاتف / حساب' : 'Sync Profile')}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {profileLinkOpen && onLinkCustomerProfile && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const clean = profileIdentifierInput.trim();
                  if (!clean || profileLinkBusy) return;
                  setProfileLinkBusy(true);
                  setProfileLinkFeedback(null);
                  try {
                    const synced = await onLinkCustomerProfile(clean);
                    if (synced) {
                      setProfileIdentifierInput('');
                      setProfileLinkFeedback({
                        ok: true,
                        text:
                          lang === 'ar'
                            ? `تم ربط (${synced.customerPhone || synced.accountHandle}) ومزامنة سجل المحادثات بنجاح${databaseConfigured ? ' عبر السحابة' : ''}.`
                            : `Synced profile (${synced.customerPhone || synced.accountHandle}) across devices.`,
                      });
                    } else {
                      setProfileLinkFeedback({
                        ok: false,
                        text:
                          lang === 'ar'
                            ? 'أدخل رقم هاتف صحيح (8-15 رقم) أو اسم حساب/إيميل (3 أحرف على الأقل).'
                            : 'Enter a valid phone number or account/email handle.',
                      });
                    }
                  } finally {
                    setProfileLinkBusy(false);
                  }
                }}
                className="flex flex-col gap-1.5 border-b px-3 py-2 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={profileIdentifierInput}
                    onChange={(e) => setProfileIdentifierInput(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? 'رقم هاتفك (010...) أو حسابك/إيميلك لحفظ واسترجاع سجلّك'
                        : 'Phone (010...) or account/email to sync memory'
                    }
                    aria-label={
                      lang === 'ar'
                        ? 'رقم الهاتف أو الحساب لمزامنة الذاكرة'
                        : 'Phone or account handle for memory sync'
                    }
                    className="flex-1 rounded-lg border px-2.5 py-1 text-[11px] outline-none focus:border-[#FFCC00]"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={profileLinkBusy || !profileIdentifierInput.trim()}
                    className="shrink-0 rounded-lg bg-[#FFCC00] px-2.5 py-1 text-[11px] font-extrabold text-[#111317] hover:bg-[#E6B800] disabled:opacity-50"
                  >
                    {profileLinkBusy
                      ? lang === 'ar'
                        ? 'جاري الربط...'
                        : 'Syncing...'
                      : lang === 'ar'
                        ? 'ربط ومزامنة'
                        : 'Sync'}
                  </button>
                </div>
                {profileLinkFeedback && (
                  <p
                    className={`text-[10px] font-bold ${
                      profileLinkFeedback.ok
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {profileLinkFeedback.text}
                  </p>
                )}
              </form>
            )}


            {/* Quick Prompts */}
            <div
              className="flex gap-1.5 overflow-x-auto border-b px-3 py-2 no-scrollbar"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={isTyping}
                  onClick={() => sendMessage(qp)}
                  className="shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold hover:border-[#FFCC00] whitespace-nowrap disabled:opacity-50"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  {qp}
                </button>
              ))}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {m.sender === 'user' && editingMsgId === m.id ? (
                    <div className="w-full max-w-[92%] rounded-2xl border-2 border-[#FFCC00] bg-[#111317] p-3 text-white space-y-2 shadow-lg">
                      <textarea
                        rows={2}
                        autoFocus
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSaveAndResendEdit(m.id);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            handleCancelEditMessage();
                          }
                        }}
                        aria-label={lang === 'ar' ? 'تعديل نص الرسالة' : 'Edit message text'}
                        className="w-full resize-none rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs sm:text-sm text-white outline-none focus:border-[#FFCC00]"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={handleCancelEditMessage}
                          className="rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/20"
                        >
                          {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={!editingText.trim() || isTyping}
                          onClick={() => handleSaveAndResendEdit(m.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FFCC00] px-3 py-1.5 text-[11px] font-extrabold text-[#111317] hover:bg-[#E6B800] disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          <span>{lang === 'ar' ? 'حفظ وإعادة الإرسال' : 'Save & Resend'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                        m.sender === 'user'
                          ? 'bg-[#FFCC00] text-[#111317] font-bold whitespace-pre-line'
                          : m.isOrderNotification
                            ? 'border-2 border-[#FFCC00] bg-[#111317] text-white'
                            : 'border'
                      }`}
                      style={
                        m.sender === 'ai' && !m.isOrderNotification
                          ? {
                              backgroundColor: 'var(--bg-surface-muted)',
                              borderColor: 'var(--border-hairline)',
                            }
                          : undefined
                      }
                    >
                      {m.sender === 'user' ? (
                        <div className="space-y-2">
                          {m.imageDataUrl && (
                            <img
                              src={m.imageDataUrl}
                              alt={lang === 'ar' ? 'صورة موبايل مرفوعة' : 'Uploaded phone photo'}
                              className="max-h-44 w-auto rounded-xl border border-black/15 object-cover"
                            />
                          )}
                          <div>
                            <span>{m.text}</span>
                            {m.editedAt && (
                              <span className="ms-1.5 inline-block rounded bg-black/15 px-1.5 py-0.5 text-[9px] font-extrabold">
                                {lang === 'ar' ? 'تم التعديل' : 'Edited'}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <GivyMessageMarkdown text={m.text} />
                      )}
                    </div>
                  )}

                  {/* Sender Action Bar: Edit, Resend, Copy */}
                  {m.sender === 'user' && editingMsgId !== m.id && (
                    <div className="mt-1 flex items-center gap-1 px-1 text-[10px] opacity-75">
                      <button
                        type="button"
                        disabled={isTyping}
                        onClick={() => handleStartEditMessage(m)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                        aria-label={lang === 'ar' ? 'تعديل الرسالة' : 'Edit message'}
                      >
                        <Pencil className="h-3 w-3" />
                        <span>{lang === 'ar' ? 'تعديل' : 'Edit'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isTyping}
                        onClick={() => handleResendUserMessage(m.id)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                        aria-label={lang === 'ar' ? 'إعادة إرسال الرسالة' : 'Resend message'}
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{lang === 'ar' ? 'إعادة إرسال' : 'Resend'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyMessage(m.id, m.text)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-black/5 dark:hover:bg-white/10"
                        aria-label={lang === 'ar' ? 'نسخ الرسالة' : 'Copy message'}
                      >
                        {copiedMsgId === m.id ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>
                          {copiedMsgId === m.id
                            ? lang === 'ar'
                              ? 'تم النسخ'
                              : 'Copied'
                            : lang === 'ar'
                              ? 'نسخ'
                              : 'Copy'}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* ChatGPT-style Action Bar for AI messages */}
                  {m.sender === 'ai' && (
                    <div className="mt-1 flex items-center gap-1 px-1 text-[10px] opacity-70">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(m.id, m.text)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-black/5 dark:hover:bg-white/10"
                        aria-label={lang === 'ar' ? 'نسخ الرد' : 'Copy response'}
                      >
                        {copiedMsgId === m.id ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedMsgId === m.id ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}</span>
                      </button>

                      {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(m.id, m.text)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-black/5 dark:hover:bg-white/10"
                          aria-label={
                            speakingMsgId === m.id
                              ? lang === 'ar'
                                ? 'إيقاف القراءة الصوتية'
                                : 'Stop reading aloud'
                              : lang === 'ar'
                                ? 'استماع للرد صوتياً'
                                : 'Read aloud'
                          }
                        >
                          {speakingMsgId === m.id ? (
                            <VolumeX className="h-3 w-3 text-[#FFCC00]" />
                          ) : (
                            <Volume2 className="h-3 w-3" />
                          )}
                          <span>{speakingMsgId === m.id ? (lang === 'ar' ? 'إيقاف' : 'Stop') : lang === 'ar' ? 'استماع' : 'Listen'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Uncertainty Notice when facts/prices/releases are unverified */}
                  {m.sender === 'ai' && m.metadata?.uncertaintyNotice && (
                    <div className="mt-1.5 flex items-start gap-1.5 max-w-[92%] rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{m.metadata.uncertaintyNotice}</span>
                    </div>
                  )}

                  {/* Interactive Needs Discovery / Clarification Options */}
                  {m.sender === 'ai' &&
                    m.metadata?.interactiveOptions &&
                    m.metadata.interactiveOptions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 max-w-[92%]">
                        {m.metadata.interactiveOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            disabled={isTyping}
                            onClick={() => sendMessage(opt)}
                            className="rounded-xl border border-[#FFCC00]/60 bg-[#FFCC00]/15 px-2.5 py-1.5 text-[11px] font-extrabold text-[#111317] dark:text-[#FFCC00] hover:bg-[#FFCC00] hover:text-[#111317] transition disabled:opacity-50"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}

                  {/* Auto Stock Availability Alert Banner for unavailable products */}
                  {m.sender === 'ai' && m.metadata?.unavailableModel && (
                    <div className="mt-1.5 w-full max-w-[90%] rounded-xl border border-[#FFCC00]/50 bg-[#FFCC00]/10 p-2.5 text-[11px]">
                      <div className="flex items-center gap-1.5 font-extrabold text-[#B58900] dark:text-[#FFCC00]">
                        <BellRing className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {lang === 'ar'
                            ? `تم تفعيل إشعار التوفر لـ ${m.metadata.unavailableModel} — ولما يتوفر هنبعتلك فوراً!`
                            : `Stock alert active for ${m.metadata.unavailableModel} — we'll notify you!`}
                        </span>
                      </div>
                      {onAutoSubscribeStockAlert && !savedAlertPhones[m.id] && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const phoneVal = (alertPhones[m.id] || '').trim();
                            if (!phoneVal) return;
                            await onAutoSubscribeStockAlert(m.metadata!.unavailableModel!, phoneVal);
                            setSavedAlertPhones((prev) => ({ ...prev, [m.id]: true }));
                          }}
                          className="mt-2 flex items-center gap-1.5"
                        >
                          <input
                            type="tel"
                            value={alertPhones[m.id] || ''}
                            onChange={(e) =>
                              setAlertPhones((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                            placeholder={
                              lang === 'ar' ? 'رقم واتساب إضافي (اختياري)' : 'Optional WhatsApp'
                            }
                            className="h-8 flex-1 rounded-lg border px-2 text-[11px] outline-none focus:border-[#FFCC00]"
                            style={{
                              borderColor: 'var(--border-hairline)',
                              backgroundColor: 'var(--bg-surface)',
                            }}
                          />
                          <button
                            type="submit"
                            className="h-8 rounded-lg bg-[#FFCC00] px-2.5 text-[11px] font-extrabold text-[#111317]"
                          >
                            {lang === 'ar' ? 'حفظ' : 'Save'}
                          </button>
                        </form>
                      )}
                      {savedAlertPhones[m.id] && (
                        <p className="mt-1 flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                          <Check className="h-3 w-3" />
                          <span>
                            {lang === 'ar'
                              ? 'تم ربط رقمك بإشعار التوفر في السحابة ✓'
                              : 'Phone saved to cloud restock alert ✓'}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Direct WhatsApp Button for Photo Search or Unavailable Devices */}
                  {m.sender === 'ai' &&
                    (m.metadata?.intent === 'vision_phone_lookup' || Boolean(m.metadata?.unavailableModel)) && (
                      <div className="mt-1.5">
                        <a
                          href={`https://wa.me/${(settings.ordersWhatsApp || settings.generalWhatsApp || '201000000000').replace(/[^\d]/g, '')}?text=${encodeURIComponent(
                            m.metadata?.unavailableModel
                              ? `أهلاً وجيه ستور، أستفسر عن توفر/بديل ${m.metadata.unavailableModel}`
                              : 'أهلاً وجيه ستور، أستفسر عن موبايل من البحث بالصور عبر جيفي'
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700 transition"
                        >
                          <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {lang === 'ar' ? 'تواصل وطلب على الواتساب مباشرة' : 'Chat on WhatsApp'}
                          </span>
                        </a>
                      </div>
                    )}

                  {/* Internal vs External Price Badge & Grounding Citations */}
                  {m.sender === 'ai' &&
                    m.metadata?.priceReferences &&
                    m.metadata.priceReferences.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[90%]">
                        {m.metadata.priceReferences.map((pr, idx) => (
                          <span
                            key={`${pr.modelName}-${idx}`}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-extrabold border ${
                              pr.sourceKind === 'internal_official'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {pr.sourceKind === 'external_reference' && (
                              <ShieldAlert className="h-3 w-3 shrink-0" />
                            )}
                            <span>
                              {pr.modelName}: {pr.labelAr}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                  {m.sender === 'ai' &&
                    m.metadata?.groundingSources &&
                    m.metadata.groundingSources.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[90%]">
                        {m.metadata.groundingSources.slice(0, 4).map((src, i) => (
                          <a
                            key={`${src.uri}-${i}`}
                            href={src.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold hover:border-[#FFCC00]"
                            style={{
                              borderColor: 'var(--border-hairline)',
                              backgroundColor: 'var(--bg-surface)',
                            }}
                          >
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate max-w-[160px]">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    )}

                  {m.suggestedProducts && m.suggestedProducts.length > 0 && (
                    <div className="mt-2 flex flex-col gap-1.5 w-full max-w-[90%]">
                      {m.suggestedProducts.map((sp) => (
                        <div
                          key={sp.id}
                          className="flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenProduct(sp)}
                            className="text-start min-w-0 flex-1"
                          >
                            <p className="font-extrabold truncate">{sp.name}</p>
                            <p className="text-[11px] font-bold text-[#B58900] dark:text-[#FFCC00] font-mono-num">
                              {formatEGP(sp.price, lang)}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddToCart(sp)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFCC00] text-[#111317]"
                            aria-label={`أضف ${sp.name} للسلة`}
                          >
                            <ShoppingCart className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {/* Active Streaming Bubble */}
              {isTyping && (
                <div className="flex flex-col items-start">
                  {streamingText ? (
                    <div
                      className="max-w-[92%] rounded-2xl border px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <GivyMessageMarkdown text={streamingText} isStreaming />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs opacity-75"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <span className="inline-flex gap-1">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#FFCC00]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#FFCC00] [animation-delay:120ms]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#FFCC00] [animation-delay:240ms]" />
                      </span>
                      <span>
                        {streamingStage
                          ? lang === 'ar'
                            ? streamingStage.labelAr
                            : streamingStage.labelEn
                          : lang === 'ar'
                            ? 'جيفي بيفكر ويبحث في المصادر...'
                            : 'Givy is reasoning & checking sources...'}
                      </span>
                    </div>
                  )}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Pending Image Attachment Preview */}
            {(pendingImage || imageAttachError) && (
              <div
                className="border-t px-3 py-2 flex items-center justify-between gap-2 text-xs"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                {pendingImage ? (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={pendingImage.dataUrl}
                      alt={lang === 'ar' ? 'معاينة الصورة المرفقة' : 'Attached image preview'}
                      className="h-11 w-11 rounded-lg border border-[#FFCC00] object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-extrabold truncate">
                        {lang === 'ar' ? 'صورة جاهزة للإرسال في شات جيفي' : 'Image ready for Givy Chat'}
                      </p>
                      <p className="text-[10px] opacity-75">
                        {lang === 'ar' ? 'اضغط إرسال للتعرف على الموديل ومطابقته بالمخزون' : 'Click Send to identify & match catalog'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <span className="font-bold text-red-500">{imageAttachError}</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingImage(null);
                    setImageAttachError('');
                  }}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                  aria-label={lang === 'ar' ? 'إزالة الصورة المرفقة' : 'Remove attached image'}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Input Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (isTyping) {
                  stopGenerating();
                } else {
                  void sendMessage(input);
                }
              }}
              className="flex items-end gap-2 border-t p-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={isTyping || imageAttachBusy}
                onChange={handleImageFileChange}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                disabled={isTyping || imageAttachBusy}
                onChange={handleImageFileChange}
              />

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={isTyping || imageAttachBusy}
                className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border transition hover:border-[#FFCC00] disabled:opacity-50"
                style={{
                  borderColor: pendingImage ? '#FFCC00' : 'var(--border-hairline)',
                  backgroundColor: pendingImage ? 'rgba(255, 204, 0, 0.14)' : 'var(--bg-surface-muted)',
                }}
                aria-label={lang === 'ar' ? 'التقاط صورة بالكاميرا مباشرة' : 'Take phone photo with camera'}
                title={lang === 'ar' ? 'تصوير مباشر بالكاميرا' : 'Take photo with camera'}
              >
                {imageAttachBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#FFCC00]" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                disabled={isTyping || imageAttachBusy}
                className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border transition hover:border-[#FFCC00] disabled:opacity-50"
                style={{
                  borderColor: pendingImage ? '#FFCC00' : 'var(--border-hairline)',
                  backgroundColor: pendingImage ? 'rgba(255, 204, 0, 0.14)' : 'var(--bg-surface-muted)',
                }}
                aria-label={lang === 'ar' ? 'رفع صورة من استوديو الموبايل' : 'Upload phone photo from gallery'}
                title={lang === 'ar' ? 'رفع صورة من المعرض' : 'Upload photo from gallery'}
              >
                <ImageIcon className="h-4 w-4" />
              </button>

              {supportsSpeechInput && (
                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  disabled={isTyping}
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                    isListening
                      ? 'border-red-500 bg-red-500/15 text-red-500 animate-pulse'
                      : 'hover:border-[#FFCC00]'
                  }`}
                  style={
                    !isListening
                      ? {
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-surface-muted)',
                        }
                      : undefined
                  }
                  aria-label={
                    isListening
                      ? lang === 'ar'
                        ? 'إيقاف التسجيل الصوتي'
                        : 'Stop voice input'
                      : lang === 'ar'
                        ? 'تحدث بالصوت مع جيفي'
                        : 'Voice input'
                  }
                >
                  {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
                </button>
              )}

              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (!isTyping && (input.trim() || pendingImage)) {
                      void sendMessage(input);
                    }
                  }
                }}
                placeholder={
                  pendingImage
                    ? lang === 'ar'
                      ? 'اكتب سؤال عن الصورة (اختياري) واضغط إرسال...'
                      : 'Optional note about this photo...'
                    : lang === 'ar'
                      ? 'اسأل جيفي أو ارفع صورة موبايل...'
                      : 'Ask Givy or upload a phone photo...'
                }
                aria-label={lang === 'ar' ? 'اكتب رسالتك لمساعد جيفي' : 'Type message to Givy AI'}
                className="max-h-28 min-h-[44px] flex-1 resize-none rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-[#FFCC00]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              />

              {isTyping ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white hover:bg-red-600 transition"
                  aria-label={lang === 'ar' ? 'إيقاف التوليد' : 'Stop generating'}
                  title={lang === 'ar' ? 'إيقاف التوليد' : 'Stop generating'}
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() && !pendingImage}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFCC00] text-[#111317] disabled:opacity-50"
                  aria-label={lang === 'ar' ? 'إرسال' : 'Send'}
                >
                  <Send className="h-4.5 w-4.5" />
                </button>
              )}
            </form>
          </div>
        </div>
      )}
    </>
  );
};
