import { detectAmbiguousPhoneQuery } from '../../src/utils/phoneIntelligence';
import type {
  ClarificationPlan,
  IntentClassificationResult,
  RetrievedKnowledgeBundle,
  SanitizedRequestContext,
} from './types';

function translateMissingItemToQuestion(item: string, isEnglish: boolean): string {
  const lower = item.toLowerCase();
  if (/budget|price|ميزانية|سعر/.test(lower)) {
    return isEnglish
      ? 'What is your approximate budget range?'
      : 'الميزانية التقريبية اللي حاططها كام جنيه؟';
  }
  if (/storage|ram|variant|مساحة|سعة|نسخة/.test(lower)) {
    return isEnglish
      ? 'Which storage capacity or condition (New / Kasr-Zero) do you prefer?'
      : 'تفضل مساحة تخزين معينة (زي 256GB أو 512GB) وهل تحب جديد ولا كسر زيرو؟';
  }
  if (/usage|priority|camera|gaming|استخدام|تصوير|ألعاب/.test(lower)) {
    return isEnglish
      ? 'What is your top priority (camera, gaming, battery, or daily smoothness)?'
      : 'أولويتك الأساسية إيه في الاستخدام (تصوير، ألعاب، بطارية، ولا استخدام يومي)؟';
  }
  if (/model|brand|device|موديل|ماركة|جهاز/.test(lower)) {
    return isEnglish
      ? 'Which specific phone model or brand are you considering?'
      : 'في موديل أو شركة معينة في بالك تقارن بينها؟';
  }
  if (/order|tracking|طلب|كود/.test(lower)) {
    return isEnglish
      ? 'Please share your WG-... tracking code so I can check your order status.'
      : 'ممكن تبعتلي كود التتبع (زي WG-123456) عشان أراجعلك حالة طلبك فوراً؟';
  }
  return item;
}

export function buildClarificationPlan(params: {
  context: SanitizedRequestContext;
  intent: IntentClassificationResult;
  knowledge: RetrievedKnowledgeBundle;
}): ClarificationPlan {
  const { context, intent, knowledge } = params;
  const isEnglish = intent.userLanguage === 'en';
  const ambiguousPhonePrompt = intent.isStoreRelated
    ? detectAmbiguousPhoneQuery(context.userMessage)
    : null;

  if (
    intent.primaryIntent === 'multi_meaning_clarification' ||
    (intent.informationCompleteness === 'ambiguous' && ambiguousPhonePrompt)
  ) {
    const questions = ambiguousPhonePrompt
      ? [ambiguousPhonePrompt]
      : intent.missingInformation.length > 0
        ? intent.missingInformation.slice(0, 2).map((m) => translateMissingItemToQuestion(m, isEnglish))
        : [
            isEnglish
              ? 'Could you clarify which exact option or context you mean?'
              : 'ممكن توضحلي تقصد أي اختيار أو تفاصيل تحديداً عشان أديك أدق إجابة؟',
          ];

    const interactiveOptions = isEnglish
      ? ['Recommend by budget', 'Compare two phones', 'Ask a general question']
      : ['رشحلي حسب ميزانيتي', 'قارن بين موبايلين', 'موضوع عام خارج المتجر'];

    return {
      needed: true,
      mode: 'ask_first',
      clarificationQuestions: questions,
      suggestedAssumptions: [],
      interactiveOptions,
      rationale: 'User query is ambiguous across multiple interpretations; asking briefly prevents wrong assumptions.',
    };
  }

  if (intent.informationCompleteness === 'partial' && intent.missingInformation.length > 0) {
    const questions = intent.missingInformation
      .slice(0, 2)
      .map((m) => translateMissingItemToQuestion(m, isEnglish));

    const interactiveOptions =
      intent.isStoreRelated && !context.sessionMemory.lastBudgetEgp
        ? isEnglish
          ? ['Under 15,000 EGP', '15,000 - 30,000 EGP', 'Flagship above 40,000 EGP']
          : ['تحت 15 ألف ج.م', 'من 15 لـ 30 ألف ج.م', 'فئة عليا فوق 40 ألف ج.م']
        : [];

    const assumptions: string[] = [];
    if (knowledge.deviceEvidence.length > 0 && knowledge.knowledgeGaps.length > 0) {
      assumptions.push(
        isEnglish
          ? 'Using standard reference variant details until you specify an exact storage/condition.'
          : 'هعرضلك تفاصيل النسخة القياسية مبدئياً ولو تقصد سعة أو حالة تانية قولي فوراً.'
      );
    }

    return {
      needed: true,
      mode: 'answer_with_assumptions',
      clarificationQuestions: questions,
      suggestedAssumptions: assumptions,
      interactiveOptions,
      rationale: 'Query is partially specified; providing helpful baseline guidance while asking clarifying follow-ups.',
    };
  }

  if (
    intent.primaryIntent === 'order_tracking' &&
    !context.storeContext.matchedOrderStatus &&
    !/\bWG-[A-Z0-9-]{4,16}\b/i.test(context.userMessage)
  ) {
    return {
      needed: true,
      mode: 'ask_first',
      clarificationQuestions: [
        isEnglish
          ? 'Please share your tracking code (format: WG-XXXXXX) to check your order status.'
          : 'عشان أتتبع طلبك بدقة، ابعتلي رقم التتبع اللي يبدأ بـ WG- (مثال: WG-123456).',
      ],
      suggestedAssumptions: [],
      interactiveOptions: [],
      rationale: 'Order tracking requires a WG-... tracking code.',
    };
  }

  return {
    needed: false,
    mode: 'none',
    clarificationQuestions: [],
    suggestedAssumptions: [],
    interactiveOptions: [],
    rationale: 'Query provides sufficient context to answer directly.',
  };
}
