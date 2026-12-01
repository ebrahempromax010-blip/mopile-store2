import {
  BRAND_UPDATES_TRACKER,
  findBrandReleaseOrUpdateInfo,
} from '../../src/data/brandUpdatesTracker';
import type { PriceReference } from '../../src/types/givy';
import type { Product } from '../../src/types/store';
import {
  extractRequestedVariant,
  findStrictInternalProduct,
  normalizePhoneText,
  pickMatchingVariant,
  resolvePhoneEntities,
} from '../../src/utils/phoneIntelligence';
import { getTaxBadgeSummary } from '../../src/utils/storeLogic';
import type {
  CatalogMatchRecord,
  RetrievedDeviceEvidence,
  RetrievedKnowledgeBundle,
  StoreContextProductSummary,
} from './types';

function toProductProxy(p: StoreContextProductSummary, idx: number): Product {
  return {
    id: p.id || `ctx-${idx}`,
    name: p.name,
    brand: (p.brand as Product['brand']) || 'Samsung',
    category: (p.brand as Product['category']) || 'Samsung',
    condition: (p.condition as Product['condition']) || 'new',
    price: p.price,
    specs: p.specs,
    colors: p.colors,
    images: [],
    inStock: p.inStock !== false,
    hasTax: p.hasTax,
    taxAmount: p.taxAmount,
    taxInstallmentMonths: p.taxInstallmentMonths,
    taxNotes: p.taxNotes,
  };
}

function toCatalogMatchRecord(
  p: Product,
  matchType: CatalogMatchRecord['matchType']
): CatalogMatchRecord {
  const colorNames = (p.colors || []).map((c) => c.name).filter(Boolean);
  return {
    name: p.name,
    brand: p.brand,
    condition: p.condition,
    price: p.price,
    specs: p.specs,
    hasTax: p.hasTax,
    ...(colorNames.length ? { colors: colorNames } : {}),
    taxSummary: getTaxBadgeSummary(p, 'ar'),
    matchType,
  };
}

export function searchStoreProductsByCriteria(
  products: StoreContextProductSummary[],
  criteria: {
    query?: string;
    brand?: string;
    condition?: string;
    maxPriceEgp?: number;
    minPriceEgp?: number;
    taxExemptOnly?: boolean;
    limit?: number;
  }
): CatalogMatchRecord[] {
  const qNorm = normalizePhoneText(criteria.query || '');
  const tokens = qNorm.split(' ').filter((t) => t.length >= 2);
  const limit = Math.min(20, Math.max(1, criteria.limit || 8));

  const scored = products
    .filter((p) => p.inStock !== false)
    .filter((p) => {
      if (criteria.brand && !p.brand.toLowerCase().includes(criteria.brand.toLowerCase())) {
        return false;
      }
      if (criteria.condition && p.condition.toLowerCase() !== criteria.condition.toLowerCase()) {
        return false;
      }
      if (typeof criteria.maxPriceEgp === 'number' && p.price > criteria.maxPriceEgp) {
        return false;
      }
      if (typeof criteria.minPriceEgp === 'number' && p.price < criteria.minPriceEgp) {
        return false;
      }
      if (criteria.taxExemptOnly && p.hasTax) {
        return false;
      }
      return true;
    })
    .map((p, idx) => {
      const proxy = toProductProxy(p, idx);
      const haystack = normalizePhoneText(`${p.name} ${p.brand} ${p.specs} ${p.condition}`);
      let score = 1;
      if (tokens.length > 0) {
        let matchedTokens = 0;
        for (const t of tokens) {
          if (haystack.includes(t)) matchedTokens++;
        }
        if (matchedTokens === 0) return null;
        score += matchedTokens * 10;
        if (haystack.includes(qNorm)) score += 25;
      }
      return { record: toCatalogMatchRecord(proxy, 'brand_or_budget_match'), score };
    })
    .filter((item): item is { record: CatalogMatchRecord; score: number } => item !== null)
    .sort((a, b) => b.score - a.score || a.record.price - b.record.price);

  return scored.slice(0, limit).map((s) => s.record);
}

export function retrieveGroundedKnowledge(params: {
  query: string;
  storeProducts: StoreContextProductSummary[];
  unavailableModelHint?: string;
}): RetrievedKnowledgeBundle {
  const { query, storeProducts, unavailableModelHint } = params;
  const proxyProducts = storeProducts.map(toProductProxy);
  const entities = resolvePhoneEntities(query);
  const variantFilter = extractRequestedVariant(query);
  const nowIso = new Date().toISOString();

  const priceReferences: PriceReference[] = [];
  const deviceEvidence: RetrievedDeviceEvidence[] = [];
  const knowledgeGaps: string[] = [];

  for (const entry of entities.slice(0, 4)) {
    const strict = findStrictInternalProduct(entry.modelName, proxyProducts, variantFilter);
    const { variant, exactStorageMatched } = pickMatchingVariant(entry, variantFilter);

    const exactRec = strict.exact ? toCatalogMatchRecord(strict.exact, 'exact_variant') : null;
    const altRec = strict.sameModelDifferentVariant
      ? toCatalogMatchRecord(strict.sameModelDifferentVariant, 'different_variant')
      : null;

    if (exactRec) {
      priceReferences.push({
        sourceKind: 'internal_official',
        labelAr: 'سعر رسمي متوفر في مخزون وجيه ستور',
        modelName: exactRec.name,
        priceEgp: exactRec.price,
        currency: 'EGP',
        country: 'Egypt',
        sourceName: 'G Store Live Inventory',
        verifiedAt: nowIso,
      });
    } else {
      priceReferences.push({
        sourceKind: 'external_reference',
        labelAr: variant.estimatedExternalMarketEgp
          ? 'سعر استرشادي خارجي (غير متوفر بالمخزون)'
          : 'غير متوفر بالمخزون — يتطلب تحقق خارجي',
        modelName: entry.modelName,
        variantLabel: `${variant.ram} / ${variant.storage}`,
        priceEgp: variant.estimatedExternalMarketEgp,
        currency: 'EGP',
        country: 'Egypt',
        sourceName: variant.externalSourceName || 'مرجع المواصفات الخارجي',
        verifiedAt: nowIso,
      });

      if (!variant.estimatedExternalMarketEgp) {
        knowledgeGaps.push(`لا يوجد سعر خارجي مؤكد أو سعر بيع داخلي مسجل حالياً لهاتف ${entry.modelName}.`);
      }
      if (variantFilter.storage && !exactStorageMatched) {
        knowledgeGaps.push(
          `المستخدم طلب سعة ${variantFilter.storage} لهاتف ${entry.modelName}، بينما النسخة المرجعية المتاحة في قاعدة البيانات هي ${variant.storage}.`
        );
      }
    }

    deviceEvidence.push({
      modelName: entry.modelName,
      brand: entry.brand,
      releaseYear: entry.releaseYear,
      tier: entry.tier,
      display: entry.display,
      processor: entry.processor,
      camera: entry.camera,
      batteryAndCharging: entry.batteryAndCharging,
      durabilityAndIp: entry.durabilityAndIp,
      softwareAndUpdates: entry.softwareAndUpdates,
      connectivity: entry.connectivity,
      strengths: entry.strengths,
      tradeoffs: entry.tradeoffs,
      inStoreExact: exactRec,
      inStoreOtherVariant: altRec,
      externalReference: exactRec
        ? undefined
        : {
            variantLabel: `${variant.ram} · ${variant.storage} · ${variant.regionVersion}`,
            estimatedEgp: variant.estimatedExternalMarketEgp,
            estimatedUsd: variant.estimatedExternalUsd,
            sourceName: variant.externalSourceName,
          },
    });
  }

  // Budget extraction for direct store matching when user mentions a budget
  const budgetMatch = query.match(/\b(\d{4,6})\b/);
  const numericBudget = budgetMatch ? Number(budgetMatch[1]) : undefined;

  const matchedCatalogProducts = searchStoreProductsByCriteria(storeProducts, {
    query: entities.length > 0 ? undefined : query,
    maxPriceEgp: numericBudget && numericBudget >= 1000 ? Math.round(numericBudget * 1.15) : undefined,
    limit: 8,
  });

  const brandTrackerHit = findBrandReleaseOrUpdateInfo(query);
  const brandUpdates = (brandTrackerHit ? [brandTrackerHit] : BRAND_UPDATES_TRACKER.slice(0, 7)).map(
    (b) => ({
      brand: b.brand,
      latestFlagship: b.recentFlagships[0]?.model || b.brand,
      latestOsVersion: b.latestOsAndUi,
      upcomingWindow:
        b.upcomingReleases[0]?.expectedExactDate ||
        b.upcomingReleases[0]?.expectedWindow ||
        'يُعلن لاحقاً',
      recentHighlights: [
        ...b.recentFlagships.slice(0, 2).map((f) => `${f.model}: ${f.launchDate}`),
        ...b.upcomingReleases.slice(0, 2).map((u) => `${u.model} (${u.expectedWindow})`),
      ],
      verificationNote: b.updatePolicy,
    })
  );

  const detectedUnavailable =
    unavailableModelHint ||
    deviceEvidence.find((d) => !d.inStoreExact && !d.inStoreOtherVariant)?.modelName;

  if (entities.length === 0 && matchedCatalogProducts.length === 0 && /موبايل|هاتف|تليفون|جوال|سعر|phone|samsung|apple|iphone|xiaomi|vivo|oppo|honor/i.test(query)) {
    knowledgeGaps.push('لم يتم العثور على تطابق مباشر لهذا الاستفسار في كتالوج المتجر الحالي.');
  }

  const requiresLiveWebVerification =
    Boolean(detectedUnavailable) ||
    (entities.length > 0 && knowledgeGaps.length > 0) ||
    /بره المحل|سعر.*خارج|تحديث|هينزل|موعد|أخبار|اخبار|latest\s*news|release\s*date|launch\s*date/i.test(
      query
    );

  return {
    matchedCatalogProducts,
    deviceEvidence,
    brandUpdates,
    priceReferences,
    unavailableModel: detectedUnavailable,
    knowledgeGaps,
    requiresLiveWebVerification,
  };
}
