import { buildClarificationPlan } from './clarification_engine';
import type { ConversationManager } from './conversation_manager';
import type { IntentClassifier } from './intent_classifier';
import { retrieveGroundedKnowledge } from './knowledge_retrieval';
import { detectUserSentiment } from '../../src/utils/sentimentAnalyzer';
import type { ReasoningEngine } from './reasoning_engine';
import type {
  ConfigurableModelId,
  GivyOrchestratedResult,
  GivyStreamEvent,
  IntentClassificationResult,
  SanitizedRequestContext,
} from './types';

function buildSecurityPolicyRefusal(language: IntentClassificationResult['userLanguage']): string {
  if (language === 'en') {
    return 'I have permission to test and reset public store features for you, but I cannot access or control the private Admin Panel, PIN codes, API keys, or other customers’ private order records. How can I help you with devices or store checks?';
  }
  return 'عذراً، صلاحياتي تشمل تجربة وفحص وإعادة ضبط أقسام المتجر العامة لخدمتك، لكن لا يمكنني الدخول إلى لوحة الأدمن الخصوصية أو التحكم فيها أو كشف أكواد الـ PIN ومفاتيح الـ API أو بيانات عملاء آخرين. أقدر أساعدك إزاي في المتجر؟ 😊';
}

function buildStandaloneChatReply(params: {
  context: SanitizedRequestContext;
  intent: IntentClassificationResult;
  knowledge: ReturnType<typeof retrieveGroundedKnowledge>;
}): string {
  const { context, intent, knowledge } = params;
  const isEn = intent.userLanguage === 'en';
  const greetingPrefix = context.sessionMemory.customerName
    ? isEn
      ? `Welcome back, ${context.sessionMemory.customerName}! `
      : `أهلاً بيك يا ${context.sessionMemory.customerName}! `
    : '';

  if (context.imageAttachment?.base64) {
    return isEn
      ? `${greetingPrefix}Your photo was received cleanly in Givy Chat. The chat interface is ready to be connected to the AI vision engine later.`
      : `${greetingPrefix}تم استلام الصورة بنجاح داخل شات جيفي 📷✨. الشات حالياً في الوضع المستقل وجاهز للربط بمحرك الذكاء الاصطناعي لاحقاً للتحليل التلقائي.`;
  }

  if (intent.primaryIntent === 'order_tracking') {
    const order = context.storeContext.matchedOrderStatus;
    if (order) {
      return isEn
        ? `${greetingPrefix}Order **${order.trackingCode}** status: **${order.status}** (Total: ${order.total.toLocaleString('en-US')} EGP).`
        : `${greetingPrefix}بيانات الطلب **${order.trackingCode}**: الحالة **${order.status}** · الإجمالي **${order.total.toLocaleString('en-US')} ج.م** (${order.governorate || 'مصر'}) ✅.`;
    }
    return isEn
      ? `${greetingPrefix}Please share a valid tracking code starting with WG- to check it in your current store session.`
      : `${greetingPrefix}يرجى كتابة كود الطلب الذي يبدأ بـ WG- للتحقق منه مباشرة من سجل المتجر.`;
  }

  if (intent.primaryIntent === 'cart_inquiry') {
    const cart = context.storeContext.cartSummary;
    if (cart.length === 0) {
      return isEn
        ? 'Your shopping cart is currently empty.'
        : 'سلتك فارغة حالياً 🛒. تقدر تضيف أي جهاز أو إكسسوار من المتجر وهتلاقيه محفوظ فوراً.';
    }
    const total = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
    const lines = cart.map((c) => `• ${c.name} × ${c.quantity} (${c.price.toLocaleString('en-US')} ج.م)`).join('\n');
    return `محتويات سلتك الحالية (${cart.length}):\n${lines}\n\nالإجمالي: **${total.toLocaleString('en-US')} ج.م** ✅`;
  }

  if (knowledge.matchedCatalogProducts.length > 0) {
    const topMatches = knowledge.matchedCatalogProducts.slice(0, 3);
    const listText = topMatches
      .map(
        (p) =>
          `• **${p.name}** — **${p.price.toLocaleString('en-US')} ج.م** (${p.taxSummary})`
      )
      .join('\n');
    return isEn
      ? `${greetingPrefix}Found in ${context.storeContext.storeName}:\n${listText}\n\n(Givy Chat is currently running in standalone mode and ready to connect an AI engine later.)`
      : `${greetingPrefix}المتاح حالياً في **${context.storeContext.storeName}**:\n${listText}\n\n💬 *شات جيفي يعمل حالياً في الوضع المستقل وجاهز للربط بمحرك الذكاء الاصطناعي في أي وقت.*`;
  }

  return isEn
    ? `${greetingPrefix}Givy Chat is ready! 💬 You can browse store prices, test features, attach photos, or connect your AI engine whenever you're ready.`
    : `${greetingPrefix}أهلاً بك في شات **جيفي**! 💬✨ واجهة المحادثة جاهزة تماماً للربط بمحرك الذكاء الاصطناعي لاحقاً، ويمكنك حالياً تجربة إرسال الرسائل والصور، الاستعلام عن أسعار المتجر، أو فحص وإعادة ضبط الواجهة بكل سلاسة.`;
}

export interface ResponseOrchestrator {
  runTurn(context: SanitizedRequestContext): Promise<GivyOrchestratedResult>;
  streamTurn(
    context: SanitizedRequestContext,
    emit: (event: GivyStreamEvent) => void,
    abortSignal?: AbortSignal
  ): Promise<void>;
}

export function createResponseOrchestrator(deps: {
  conversations: ConversationManager;
  intentClassifier: IntentClassifier;
  reasoningEngine: ReasoningEngine;
  customReplyBuilder?: (params: {
    context: SanitizedRequestContext;
    intent: IntentClassificationResult;
  }) => Promise<string> | string;
}): ResponseOrchestrator {
  const { conversations, intentClassifier, reasoningEngine, customReplyBuilder } = deps;

  const preparePipeline = async (
    context: SanitizedRequestContext,
    emit?: (event: GivyStreamEvent) => void
  ) => {
    const model: ConfigurableModelId = 'givy-chat';

    emit?.({
      type: 'status',
      stage: 'analyzing_intent',
      labelAr: 'جيفي يجهز الرد...',
      labelEn: 'Preparing chat response...',
    });

    const intent = await intentClassifier.classify({ context, model });

    if (intent.safetyFlag === 'admin_secret_request') {
      const refusal = buildSecurityPolicyRefusal(intent.userLanguage);
      conversations.appendTurn(context.conversationId, context.userMessage, refusal);
      return {
        blocked: true as const,
        model,
        intent,
        refusal,
      };
    }

    const knowledge = retrieveGroundedKnowledge({
      query: context.userMessage,
      storeProducts: context.storeContext.products,
      unavailableModelHint: context.unavailableModelHint,
    });

    const sentiment = detectUserSentiment(context.userMessage);
    const clarification = buildClarificationPlan({ context, intent, knowledge });

    const { contents } = conversations.buildConversationContents(
      context.conversationId,
      context.userMessage,
      context.history,
      context.replaceHistory,
      context.imageAttachment
    );

    const reasoning = await reasoningEngine.executeReasoningAndTools({
      model,
      context,
      intent,
      knowledge,
      baseContents: contents,
    });

    return {
      blocked: false as const,
      model,
      intent,
      knowledge,
      sentiment,
      clarification,
      reasoning,
    };
  };

  return {
    async runTurn(context) {
      const prep = await preparePipeline(context);
      const nowIso = new Date().toISOString();

      if (prep.blocked) {
        return {
          conversationId: context.conversationId,
          reply: prep.refusal,
          source: 'policy_guard',
          metadata: {
            intent: 'admin_secret_blocked',
            modelUsed: prep.model,
            reasoningMode: context.reasoningMode,
            thinkingLevel: 'LOW',
            complexity: 'simple',
            toolsUsed: [],
            verificationTimestamp: nowIso,
          },
        };
      }

      const finalText = customReplyBuilder
        ? await customReplyBuilder({ context, intent: prep.intent })
        : buildStandaloneChatReply({
            context,
            intent: prep.intent,
            knowledge: prep.knowledge,
          });

      if (finalText) {
        conversations.appendTurn(context.conversationId, context.userMessage, finalText);
      }

      return {
        conversationId: context.conversationId,
        reply: finalText,
        source: 'givy_chat',
        metadata: {
          intent: prep.intent.primaryIntent,
          sentiment: prep.sentiment,
          modelUsed: prep.model,
          reasoningMode: context.reasoningMode,
          thinkingLevel: prep.reasoning.thinkingLevel,
          complexity: prep.intent.complexity,
          toolsUsed: prep.reasoning.toolsUsed.map((t) => t.toolName),
          subTasks: prep.reasoning.subSteps,
          clarificationQuestions: prep.clarification.clarificationQuestions.length
            ? prep.clarification.clarificationQuestions
            : undefined,
          interactiveOptions: prep.clarification.interactiveOptions.length
            ? prep.clarification.interactiveOptions
            : undefined,
          priceReferences: prep.reasoning.priceReferences.length
            ? prep.reasoning.priceReferences
            : undefined,
          unavailableModel: prep.knowledge.unavailableModel,
          verificationTimestamp: nowIso,
          confidenceLevel: prep.reasoning.confidenceLevel,
        },
      };
    },

    async streamTurn(context, emit, abortSignal) {
      const prep = await preparePipeline(context, emit);
      const nowIso = new Date().toISOString();

      if (prep.blocked) {
        const blockedMeta: GivyOrchestratedResult['metadata'] = {
          intent: 'admin_secret_blocked',
          modelUsed: prep.model,
          reasoningMode: context.reasoningMode,
          thinkingLevel: 'LOW',
          complexity: 'simple',
          toolsUsed: [],
          verificationTimestamp: nowIso,
        };
        emit({ type: 'meta', source: 'policy_guard', metadata: blockedMeta });
        emit({ type: 'chunk', text: prep.refusal });
        emit({ type: 'done', reply: prep.refusal, source: 'policy_guard', metadata: blockedMeta });
        return;
      }

      if (abortSignal?.aborted) return;

      const finalText = customReplyBuilder
        ? await customReplyBuilder({ context, intent: prep.intent })
        : buildStandaloneChatReply({
            context,
            intent: prep.intent,
            knowledge: prep.knowledge,
          });

      const finalMeta: GivyOrchestratedResult['metadata'] = {
        intent: prep.intent.primaryIntent,
        sentiment: prep.sentiment,
        modelUsed: prep.model,
        reasoningMode: context.reasoningMode,
        thinkingLevel: prep.reasoning.thinkingLevel,
        complexity: prep.intent.complexity,
        toolsUsed: prep.reasoning.toolsUsed.map((t) => t.toolName),
        subTasks: prep.reasoning.subSteps,
        clarificationQuestions: prep.clarification.clarificationQuestions.length
          ? prep.clarification.clarificationQuestions
          : undefined,
        interactiveOptions: prep.clarification.interactiveOptions.length
          ? prep.clarification.interactiveOptions
          : undefined,
        priceReferences: prep.reasoning.priceReferences.length
          ? prep.reasoning.priceReferences
          : undefined,
        unavailableModel: prep.knowledge.unavailableModel,
        verificationTimestamp: nowIso,
        confidenceLevel: prep.reasoning.confidenceLevel,
      };

      emit({ type: 'meta', source: 'givy_chat', metadata: finalMeta });
      emit({ type: 'chunk', text: finalText });
      conversations.appendTurn(context.conversationId, context.userMessage, finalText);
      emit({
        type: 'done',
        reply: finalText,
        source: 'givy_chat',
        metadata: finalMeta,
      });
    },
  };
}
