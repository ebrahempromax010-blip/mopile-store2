import type { SentimentAnalysisResult, SentimentLabel } from '../types/givy';

const SENTIMENT_RULES: Array<{
  sentiment: SentimentLabel;
  pattern: RegExp;
  score: number;
  confidence: number;
  emotions: string[];
  empathyResponse: string | null;
}> = [
  {
    sentiment: 'angry',
    pattern: /(?:زفت|سيء جداً|مقرف|نصب|حرامية|مستفز|خربان|بايظ خالص|angry|furious|terrible|scam)/i,
    score: -0.85,
    confidence: 0.85,
    emotions: ['anger', 'frustration'],
    empathyResponse: 'حقك علينا تماماً يا فندم، متفهم جداً ضيقك وهنحل الموضوع فوراً.',
  },
  {
    sentiment: 'frustrated',
    pattern: /(?:زهقت|تعبت|مش شغال|معلق|مشكلة|مش عارف|مهنج|بيهنج|مش راضي|frustrated|stuck|broken)/i,
    score: -0.55,
    confidence: 0.8,
    emotions: ['frustration'],
    empathyResponse: 'ولا يهمك يا غالي، هتابع معاك خطوة بخطوة لحد ما كل حاجة تظبط تمام.',
  },
  {
    sentiment: 'sad',
    pattern: /(?:زعلان|محبط|مضايق|حزين|للاسف|للأسف|خسارة|sad|disappointed|upset)/i,
    score: -0.5,
    confidence: 0.78,
    emotions: ['sadness'],
    empathyResponse: 'ماتزعلش أبداً، إحنا هنا دايماً علشان نساعدك توصل لأحسن اختيار.',
  },
  {
    sentiment: 'anxious',
    pattern: /(?:خايف|قلقان|متردد|محتار|مش متأكد|أخاف|worried|anxious|confused)/i,
    score: -0.3,
    confidence: 0.75,
    emotions: ['uncertainty', 'concern'],
    empathyResponse: 'اطمن خالص، هوضحلك كل التفاصيل بكل صراحة وشفافية عشان تختار وإنت مطمن.',
  },
  {
    sentiment: 'teasing_bot_mood',
    pattern: /(?:دمك خفيف|بتهزر|يا روبوت|يا جيفي|انت ذكي|شطور|هههه|😂|🤣|لوول|lol|haha)/i,
    score: 0.65,
    confidence: 0.8,
    emotions: ['playful', 'humor'],
    empathyResponse: null,
  },
  {
    sentiment: 'joyful',
    pattern: /(?:شكراً|شكرا|تسلم|ممتاز|عاش|جامد|حلو|رائع|تحفة|مبسوط|الله ينور|thanks|awesome|great|love)/i,
    score: 0.85,
    confidence: 0.85,
    emotions: ['gratitude', 'joy'],
    empathyResponse: null,
  },
];

export function detectUserSentiment(input: string): SentimentAnalysisResult {
  const clean = String(input || '').trim();
  if (!clean) {
    return {
      sentiment: 'neutral',
      score: 0,
      confidence: 0.5,
      emotions: [],
      empathyResponse: null,
    };
  }

  for (const rule of SENTIMENT_RULES) {
    if (rule.pattern.test(clean)) {
      return {
        sentiment: rule.sentiment,
        score: rule.score,
        confidence: rule.confidence,
        emotions: rule.emotions,
        empathyResponse: rule.empathyResponse,
        empathyPrefix: rule.empathyResponse,
      };
    }
  }

  return {
    sentiment: 'neutral',
    score: 0.1,
    confidence: 0.6,
    emotions: [],
    empathyResponse: null,
  };
}
