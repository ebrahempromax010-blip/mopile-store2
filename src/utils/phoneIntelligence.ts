import type { Product } from '../types/store';
import type { PhoneKnowledgeEntry, PhoneVariantSpec, PriceReference } from '../types/givy';
import { PHONE_KNOWLEDGE_DB } from '../data/phoneKnowledgeDb';
import { formatEGP } from './storeLogic';

export function normalizePhoneText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ايفون|آيفون/g, 'iphone')
    .replace(/سامسونج/g, 'samsung')
    .replace(/شاومي|شاومى/g, 'xiaomi')
    .replace(/ريدمي/g, 'redmi')
    .replace(/بوكو/g, 'poco')
    .replace(/اوبو|أوبو/g, 'oppo')
    .replace(/فيفو/g, 'vivo')
    .replace(/انفينيكس|انفنكس/g, 'infinix')
    .replace(/ريلمي/g, 'realme')
    .replace(/هونر/g, 'honor')
    .replace(/بيكسل/g, 'pixel')
    .replace(/وان بلس|ون بلس/g, 'oneplus')
    .replace(/الترا/g, 'ultra')
    .replace(/برو ماكس/g, 'pro max')
    .replace(/برو/g, 'pro')
    .replace(/بلس|\+/g, ' plus ')
    .replace(/اكس/g, 'x')
    .replace(/اس/g, 's')
    .replace(/\bs26u\b/g, 'samsung galaxy s26 ultra')
    .replace(/\bs25u\b/g, 'samsung galaxy s25 ultra')
    .replace(/\bs24u\b/g, 'samsung galaxy s24 ultra')
    .replace(/\b17pm\b/g, 'iphone 17 pro max')
    .replace(/\b16pm\b/g, 'iphone 16 pro max')
    .replace(/\b15pm\b/g, 'iphone 15 pro max')
    .replace(/\bx300p\b/g, 'vivo x300 pro')
    .replace(/\brn14pp\b/g, 'redmi note 14 pro plus')
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface RequestedVariantFilter {
  storage?: string; // e.g., '256GB' or '512GB'
  ram?: string; // e.g., '12GB' or '16GB'
  condition?: 'new' | 'kasr-zero' | 'used';
  regionHint?: string;
}

export function extractRequestedVariant(query: string): RequestedVariantFilter {
  const q = query.toLowerCase();
  const storageUnitBoundary = '(?=\\s|$|[^\\u0600-\\u06FFa-z0-9])';
  const storageRegex = new RegExp(
    `\\b(64)\\s*(?:gb|g|جيجا|جيجابايت)${storageUnitBoundary}|\\b(128|256|512)(?:\\s*(?:gb|g|جيجا|جيجابايت)${storageUnitBoundary}|\\b(?!\\s*(?:mp|hz|w|mah|nit|fps|ميجا|هرتز|واط|مللي)))|\\b(1)\\s*(?:tb|تيرا)${storageUnitBoundary}`,
    'i'
  );
  const storageMatch = q.match(storageRegex);
  const ramMatch = q.match(/\b(4|6|8|12|16)\s*(?:gb\s*ram|ram|رام)(?=\s|$|[^\u0600-\u06FFa-z0-9])/i);
  let storage: string | undefined;
  if (storageMatch) {
    storage = storageMatch[3] ? '1TB' : `${storageMatch[1] || storageMatch[2]}GB`;
  }
  const ram = ramMatch ? `${ramMatch[1]}GB` : undefined;
  const condition = q.includes('كسر زيرو')
    ? 'kasr-zero'
    : q.includes('مستعمل')
      ? 'used'
      : q.includes('جديد')
        ? 'new'
        : undefined;
  const regionHint = q.includes('امريكي') || q.includes('us')
    ? 'US eSIM'
    : q.includes('صيني') || q.includes('china')
      ? 'China ROM'
      : q.includes('جلوبال') || q.includes('global')
        ? 'Global'
        : q.includes('شرق اوسط') || q.includes('محلي')
          ? 'Middle East / Egypt'
          : undefined;
  return { storage, ram, condition, regionHint };
}

export function resolvePhoneEntities(query: string): PhoneKnowledgeEntry[] {
  const norm = normalizePhoneText(query);
  if (!norm) return [];

  const matches: Array<{ entry: PhoneKnowledgeEntry; score: number }> = [];
  for (const entry of PHONE_KNOWLEDGE_DB) {
    let score = 0;
    const candidates = [
      entry.modelName,
      ...entry.aliases,
      ...entry.arabicNames,
    ].map(normalizePhoneText);

    for (const c of candidates) {
      if (!c) continue;
      if (norm === c) {
        score = Math.max(score, 100);
      } else if (norm.includes(c) && c.length >= 3) {
        score = Math.max(score, 60 + Math.min(c.length, 30));
      }
    }
    if (score > 0) {
      matches.push({ entry, score });
    }
  }

  return matches.sort((a, b) => b.score - a.score).map((m) => m.entry);
}

export function detectAmbiguousPhoneQuery(query: string): string | null {
  const norm = normalizePhoneText(query);
  if (resolvePhoneEntities(query).length > 0) return null;

  if (/^(?:عايز|اسعار|سعر|مقارنه|افضل)?\s*(?:ايفون برو|iphone pro)$/.test(norm)) {
    return 'تقصد أي إصدار من آيفون برو بالظبط؟ (iPhone 17 Pro / 17 Pro Max ولا 16 Pro / 16 Pro Max ولا 15 Pro كسر زيرو) وبأي مساحة (256GB ولا 512GB)؟ 📱🍏';
  }
  if (/^(?:عايز|سعر|ايه رايك في)?\s*(?:الترا|ultra|سامسونج الترا)$/.test(norm)) {
    return 'تقصد أي موديل ألترا تحديداً يا فندم؟ (Samsung S26 Ultra ولا S25 Ultra ولا S24 Ultra ولا Xiaomi 15 Ultra)؟ 🎯📱';
  }
  if (/^(?:سعر|موبايل)?\s*(?:سامسونج|ايفون|شاومي|اوبو|فيفو|انفينيكس)$/.test(norm)) {
    return 'محتاج تعرف سعر موديل معين من الماركة دي ولا عايز ترشيح حسب ميزانيتك؟ قولي الموديل أو الميزانية وهجبلك التفاصيل فوراً 💡📱';
  }
  return null;
}

export function pickMatchingVariant(
  entry: PhoneKnowledgeEntry,
  filter: RequestedVariantFilter
): { variant: PhoneVariantSpec; exactStorageMatched: boolean } {
  if (filter.storage) {
    const exact = entry.variants.find(
      (v) => v.storage.toUpperCase() === filter.storage!.toUpperCase()
    );
    if (exact) return { variant: exact, exactStorageMatched: true };
    return { variant: entry.variants[0], exactStorageMatched: false };
  }
  return { variant: entry.variants[0], exactStorageMatched: true };
}

const TIER_TOKENS = ['ultra', 'pro', 'max', 'plus', 'mini', 'fe', 'lite', 'neo'];

export function findStrictInternalProduct(
  modelName: string,
  products: Product[],
  filter: RequestedVariantFilter
): { exact: Product | null; sameModelDifferentVariant: Product | null } {
  const modelNorm = normalizePhoneText(modelName);
  const tokens = modelNorm.split(' ').filter((t) => t.length >= 1 && t !== 'galaxy');
  const modelTokenSet = new Set(tokens);

  const modelCandidates = products.filter((p) => {
    const pNorm = normalizePhoneText(`${p.name} ${p.nameEn || ''} ${p.brand}`);
    const pTokens = new Set(pNorm.split(' ').filter(Boolean));
    const allModelTokensPresent = tokens.every((t) => pTokens.has(t));
    if (!allModelTokensPresent) return false;
    // Prevent base models (e.g., iPhone 16) from matching Pro/Max/Ultra variants and vice versa
    return TIER_TOKENS.every((tier) => modelTokenSet.has(tier) === pTokens.has(tier));
  });

  if (modelCandidates.length === 0) {
    return { exact: null, sameModelDifferentVariant: null };
  }

  for (const p of modelCandidates) {
    const specsText = `${p.name} ${p.specs} ${p.storage || ''} ${p.ram || ''}`.toUpperCase();
    const storageOk = !filter.storage || specsText.includes(filter.storage.toUpperCase());
    const ramOk = !filter.ram || specsText.includes(filter.ram.toUpperCase());
    const condOk = !filter.condition || p.condition === filter.condition;
    if (storageOk && ramOk && condOk) {
      return { exact: p, sameModelDifferentVariant: null };
    }
  }

  return { exact: null, sameModelDifferentVariant: modelCandidates[0] };
}

export function buildInternalVsExternalPriceReply(
  query: string,
  products: Product[]
): { reply: string; priceReferences: PriceReference[]; suggestedProducts: Product[] } | null {
  const entities = resolvePhoneEntities(query);
  if (entities.length !== 1) return null;

  const entry = entities[0];
  const filter = extractRequestedVariant(query);
  const { exact, sameModelDifferentVariant } = findStrictInternalProduct(
    entry.modelName,
    products,
    filter
  );
  const nowIso = new Date().toISOString();

  if (exact) {
    const taxText = exact.hasTax
      ? `عليه ضريبة (${exact.taxAmount || 'محددة'} · ${exact.taxInstallmentMonths || '—'})`
      : 'خالص الضريبة ✅';
    const ref: PriceReference = {
      sourceKind: 'internal_official',
      labelAr: 'سعر رسمي متاح في مخزون وجيه ستور / G Store',
      modelName: exact.name,
      variantLabel: [exact.ram, exact.storage].filter(Boolean).join(' / ') || undefined,
      priceEgp: exact.price,
      currency: 'EGP',
      country: 'Egypt',
      sourceName: 'G Store Authorized Internal Catalog',
      verifiedAt: nowIso,
    };
    return {
      reply: `📱 **${exact.name}** (متوفر رسمياً في مخزوننا):\n• السعر الرسمي بالمحل: **${exact.pricePrefix ? exact.pricePrefix + ' ' : ''}${formatEGP(exact.price, 'ar')}**\n• المواصفات: ${exact.specs}\n• حالة الضريبة: ${taxText}`,
      priceReferences: [ref],
      suggestedProducts: [exact],
    };
  }

  const { variant, exactStorageMatched } = pickMatchingVariant(entry, filter);
  const estPrice = variant.estimatedExternalMarketEgp;
  const variantDesc = `${variant.ram} RAM · ${variant.storage} · ${variant.regionVersion} · ${variant.warrantyType}`;

  const mismatchNote =
    sameModelDifferentVariant
      ? `\n\n📌 ملحوظة مطابقة النسخ: النسخة المتوفرة حالياً في المحل هي **${sameModelDifferentVariant.name}** بسعر **${formatEGP(sameModelDifferentVariant.price, 'ar')}**، ولم يتم خلطها مع نسخة **${filter.storage || filter.ram || filter.condition}** المطلوبة.`
      : !exactStorageMatched && filter.storage
        ? `\n⚠️ تنبيه: لم يُطلب أو يُطابق سعة **${filter.storage}** بدقة، والبيان المعروض أدناه لنسخة **${variant.storage}**.`
        : '';

  const extRef: PriceReference = {
    sourceKind: 'external_reference',
    labelAr: 'سعر استرشادي خارجي (غير مسجل في مخزون المحل)',
    modelName: entry.modelName,
    variantLabel: variantDesc,
    priceEgp: estPrice,
    currency: 'EGP',
    country: 'Egypt',
    sourceName: variant.externalSourceName || 'مرجع السوق الخارجي',
    verifiedAt: nowIso,
  };

  const pricePart = estPrice
    ? `الموديل ده **غير متوفر حالياً** في مخزون وجيه ستور (G Store) — السعر لسه مش متسجل عندنا في G Store، لكن جبتلك كل تفاصيله من المصادر الخارجية: سعره الاسترشادي حوالي **${formatEGP(estPrice, 'ar')}**${variant.estimatedExternalUsd ? ` (عالمياً ~ $${variant.estimatedExternalUsd})` : ''} لنسخة (**${variantDesc}**)، وده **سعر استرشادي خارجي** مش سعر بيع المحل الرسمي.`
    : `الموديل **${entry.modelName}** (${variantDesc}) **غير متوفر حالياً** في مخزون وجيه ستور (G Store) ومفيش سعر خارجي مؤكد 100%؛ تقدر تتواصل معانا على واتساب الاستفسارات لتأكيد السعر وقت التوفر.`;

  return {
    reply: `🔍 **${entry.modelName}**\n${pricePart}\n\n• المعالج: ${entry.processor}\n• الشاشة: ${entry.display}\n• الكاميرا: ${entry.camera}\n• البطارية والشحن: ${entry.batteryAndCharging}\n• التحديثات والحماية: ${entry.softwareAndUpdates} · ${entry.durabilityAndIp}${mismatchNote}\n\n🔔 **ولما يتوفر في المتجر هبعتلك إشعار فوراً!**`,
    priceReferences: [extRef],
    suggestedProducts: sameModelDifferentVariant ? [sameModelDifferentVariant] : [],
  };
}

export function buildPhoneComparisonReply(
  query: string,
  products: Product[]
): { reply: string; suggestedProducts: Product[]; priceReferences: PriceReference[] } | null {
  const norm = normalizePhoneText(query);
  const looksLikeCompare =
    /قارن|مقارن|الفرق بين|\bvs\b|احسن ولا|ولا\s/.test(norm);
  const entities = resolvePhoneEntities(query);
  if (!looksLikeCompare && entities.length < 2) return null;
  if (entities.length < 2) return null;

  const [a, b] = entities.slice(0, 2);
  const filter = extractRequestedVariant(query);
  const aStore = findStrictInternalProduct(a.modelName, products, filter).exact;
  const bStore = findStrictInternalProduct(b.modelName, products, filter).exact;
  const aVar = pickMatchingVariant(a, filter).variant;
  const bVar = pickMatchingVariant(b, filter).variant;
  const nowIso = new Date().toISOString();

  const priceRefs: PriceReference[] = [];
  const aPriceStr = aStore
    ? `${formatEGP(aStore.price, 'ar')} (سعر رسمي بالمحل ✅)`
    : aVar.estimatedExternalMarketEgp
      ? `~${formatEGP(aVar.estimatedExternalMarketEgp, 'ar')} (سعر استرشادي خارجي — غير متوفر بالمخزون)`
      : 'غير مسجل حالياً';
  const bPriceStr = bStore
    ? `${formatEGP(bStore.price, 'ar')} (سعر رسمي بالمحل ✅)`
    : bVar.estimatedExternalMarketEgp
      ? `~${formatEGP(bVar.estimatedExternalMarketEgp, 'ar')} (سعر استرشادي خارجي — غير متوفر بالمخزون)`
      : 'غير مسجل حالياً';

  priceRefs.push({
    sourceKind: aStore ? 'internal_official' : 'external_reference',
    labelAr: aStore ? 'سعر رسمي بالمحل' : 'سعر استرشادي خارجي',
    modelName: a.modelName,
    variantLabel: `${aVar.ram} / ${aVar.storage}`,
    priceEgp: aStore?.price ?? aVar.estimatedExternalMarketEgp,
    currency: 'EGP',
    country: 'Egypt',
    sourceName: aStore ? 'G Store Catalog' : aVar.externalSourceName || 'سعر استرشادي خارجي',
    verifiedAt: nowIso,
  });
  priceRefs.push({
    sourceKind: bStore ? 'internal_official' : 'external_reference',
    labelAr: bStore ? 'سعر رسمي بالمحل' : 'سعر استرشادي خارجي',
    modelName: b.modelName,
    variantLabel: `${bVar.ram} / ${bVar.storage}`,
    priceEgp: bStore?.price ?? bVar.estimatedExternalMarketEgp,
    currency: 'EGP',
    country: 'Egypt',
    sourceName: bStore ? 'G Store Catalog' : bVar.externalSourceName || 'سعر استرشادي خارجي',
    verifiedAt: nowIso,
  });

  const text = `⚔️ **مقارنة شاملة: ${a.modelName} مقابل ${b.modelName}**\n\n` +
    `1️⃣ **الشاشة:**\n• ${a.modelName}: ${a.display}\n• ${b.modelName}: ${b.display}\n\n` +
    `2️⃣ **المعالج والأداء:**\n• ${a.modelName}: ${a.processor}\n• ${b.modelName}: ${b.processor}\n\n` +
    `3️⃣ **الكاميرا والتصوير:**\n• ${a.modelName}: ${a.camera}\n• ${b.modelName}: ${b.camera}\n\n` +
    `4️⃣ **البطارية والشحن:**\n• ${a.modelName}: ${a.batteryAndCharging}\n• ${b.modelName}: ${b.batteryAndCharging}\n\n` +
    `5️⃣ **المتانة والتحديثات:**\n• ${a.modelName}: ${a.durabilityAndIp} · ${a.softwareAndUpdates}\n• ${b.modelName}: ${b.durabilityAndIp} · ${b.softwareAndUpdates}\n\n` +
    `6️⃣ **النسخة والسعر (${aVar.storage} vs ${bVar.storage}):**\n• ${a.modelName}: ${aPriceStr}\n• ${b.modelName}: ${bPriceStr}\n\n` +
    `💡 **الخلاصة العملية:**\n• اختار **${a.modelName}** لو أولويتك: ${a.strengths[0]}.\n• اختار **${b.modelName}** لو أولويتك: ${b.strengths[0]}.`;

  return {
    reply: text,
    suggestedProducts: [aStore, bStore].filter((p): p is Product => Boolean(p)),
    priceReferences: priceRefs,
  };
}
