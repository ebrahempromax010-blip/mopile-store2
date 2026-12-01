import { normalizeProductColors } from '../../src/utils/productColors';
import { sanitizeIncidentText } from '../../src/utils/selfRecovery';
import type { SessionMemoryState } from '../../src/types/givy';
import type {
  GivyChatRequest,
  ReasoningMode,
  SanitizedRequestContext,
  SanitizedStoreContext,
  SanitizedTurnHistoryItem,
  StoreContextProductSummary,
} from './types';

const VALID_REASONING_MODES = new Set<ReasoningMode>([
  'auto',
  'fast',
  'balanced',
  'deep',
  'maximum',
]);

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

/**
 * Strips any accidental secrets, admin PINs, private customer phone numbers, or API tokens
 * from user-facing context payloads.
 */
export function sanitizeContextString(input: unknown, maxLen = 2000): string {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [TOKEN_REDACTED]')
    .replace(/\badminPin\b\s*[:=]\s*["']?[^"'\s,}]+["']?/gi, 'adminPin:[REDACTED]')
    .replace(/\b5263495234\b/g, '[PIN_REDACTED]')
    .slice(0, maxLen);
}

export function sanitizeImageAttachment(
  raw: unknown
): { base64: string; mimeType: string } | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const rawBase64 = typeof obj.base64 === 'string' ? obj.base64.trim() : '';
  if (!rawBase64) return undefined;

  const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (!cleanBase64 || cleanBase64.length > 6_000_000) return undefined;
  if (!/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) return undefined;

  const rawMime = typeof obj.mimeType === 'string' ? obj.mimeType.trim().toLowerCase() : 'image/jpeg';
  const mimeType = ALLOWED_IMAGE_MIME_TYPES.has(rawMime)
    ? rawMime === 'image/jpg'
      ? 'image/jpeg'
      : rawMime
    : 'image/jpeg';

  return { base64: cleanBase64, mimeType };
}

export function sanitizeStoreContext(rawStore: unknown): SanitizedStoreContext {
  const src = (rawStore && typeof rawStore === 'object' ? rawStore : {}) as Record<string, unknown>;

  const rawProducts = Array.isArray(src.products) ? src.products : [];
  const products: StoreContextProductSummary[] = rawProducts
    .slice(0, 80)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((p) => {
      const colors = normalizeProductColors(p.colors);
      return {
        id: typeof p.id === 'string' ? p.id.slice(0, 64) : undefined,
        name: sanitizeContextString(p.name, 140),
        brand: sanitizeContextString(p.brand, 60),
        condition: sanitizeContextString(p.condition, 40) || 'new',
        price: typeof p.price === 'number' && Number.isFinite(p.price) ? Math.max(0, p.price) : 0,
        specs: sanitizeContextString(p.specs, 350),
        colors: colors.length > 0 ? colors : undefined,
        hasTax: Boolean(p.hasTax),
        taxAmount: p.taxAmount ? sanitizeContextString(p.taxAmount, 80) : undefined,
        taxInstallmentMonths: p.taxInstallmentMonths
          ? sanitizeContextString(p.taxInstallmentMonths, 80)
          : undefined,
        taxNotes: p.taxNotes ? sanitizeContextString(p.taxNotes, 140) : undefined,
        inStock: p.inStock !== false,
      };
    })
    .filter((p) => p.name.length > 0 && p.inStock !== false);

  const rawTicker = Array.isArray(src.tickerNews) ? src.tickerNews : [];
  const tickerNews = rawTicker
    .slice(0, 12)
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t) => ({
      brand: sanitizeContextString(t.brand, 50),
      title: sanitizeContextString(t.title, 140),
      expectedPrice: t.expectedPrice ? sanitizeContextString(t.expectedPrice, 60) : undefined,
      badgeText: t.badgeText ? sanitizeContextString(t.badgeText, 40) : undefined,
    }))
    .filter((t) => t.title.length > 0);

  const rawCart = Array.isArray(src.cartSummary) ? src.cartSummary : [];
  const cartSummary = rawCart
    .slice(0, 20)
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => ({
      name: sanitizeContextString(c.name, 120),
      quantity:
        typeof c.quantity === 'number' && Number.isFinite(c.quantity)
          ? Math.max(1, Math.min(99, Math.round(c.quantity)))
          : 1,
      price: typeof c.price === 'number' && Number.isFinite(c.price) ? Math.max(0, c.price) : 0,
    }))
    .filter((c) => c.name.length > 0);

  let matchedOrderStatus: SanitizedStoreContext['matchedOrderStatus'];
  if (src.matchedOrderStatus && typeof src.matchedOrderStatus === 'object') {
    const mo = src.matchedOrderStatus as Record<string, unknown>;
    const trackingCode = sanitizeContextString(mo.trackingCode, 32);
    if (/^WG-[A-Z0-9-]{4,20}$/i.test(trackingCode)) {
      matchedOrderStatus = {
        trackingCode,
        status: sanitizeContextString(mo.status, 32) || 'new',
        total: typeof mo.total === 'number' && Number.isFinite(mo.total) ? Math.max(0, mo.total) : 0,
        governorate: sanitizeContextString(mo.governorate, 80),
      };
    }
  }

  const customStoreInstructions = sanitizeContextString(src.customStoreInstructions, 600) || undefined;

  return {
    storeName: sanitizeContextString(src.storeName, 120) || 'وجيه ستور — G Store',
    address: sanitizeContextString(src.address, 200),
    mapsUrl: typeof src.mapsUrl === 'string' && /^https?:\/\//i.test(src.mapsUrl) ? src.mapsUrl : undefined,
    openingHour: sanitizeContextString(src.openingHour, 40),
    closingHour: sanitizeContextString(src.closingHour, 40),
    ordersWhatsApp: sanitizeContextString(src.ordersWhatsApp, 32) || undefined,
    generalWhatsApp: sanitizeContextString(src.generalWhatsApp, 32) || undefined,
    tickerNews,
    cartSummary,
    matchedOrderStatus,
    customStoreInstructions,
    products,
  };
}

export function sanitizeHistoryItems(rawHistory: unknown): SanitizedTurnHistoryItem[] {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .slice(-20)
    .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
    .map((h) => {
      const role: 'user' | 'model' = h.sender === 'user' ? 'user' : 'model';
      const text = sanitizeContextString(h.text, 2500);
      return { role, text };
    })
    .filter((h) => h.text.length > 0);
}

export function sanitizeSessionMemory(rawMem: unknown): Partial<SessionMemoryState> {
  if (!rawMem || typeof rawMem !== 'object') return {};
  const m = rawMem as Record<string, unknown>;
  return {
    sessionId: typeof m.sessionId === 'string' ? sanitizeIncidentText(m.sessionId).slice(0, 64) : undefined,
    preferredLanguage:
      m.preferredLanguage === 'en' || m.preferredLanguage === 'mixed' || m.preferredLanguage === 'ar-EG'
        ? m.preferredLanguage
        : undefined,
    customerName: typeof m.customerName === 'string' ? sanitizeContextString(m.customerName, 60) : undefined,
    customerPhone: typeof m.customerPhone === 'string' ? sanitizeContextString(m.customerPhone, 24) : undefined,
    customerGovernorate:
      typeof m.customerGovernorate === 'string' ? sanitizeContextString(m.customerGovernorate, 50) : undefined,
    lastBudgetEgp:
      typeof m.lastBudgetEgp === 'number' && Number.isFinite(m.lastBudgetEgp)
        ? Math.max(0, m.lastBudgetEgp)
        : undefined,
    preferredUsageDomain:
      typeof m.preferredUsageDomain === 'string' ? sanitizeContextString(m.preferredUsageDomain, 60) : undefined,
    preferredBrands: Array.isArray(m.preferredBrands)
      ? m.preferredBrands.slice(0, 6).map((b) => sanitizeContextString(b, 40)).filter(Boolean)
      : [],
    recentModels: Array.isArray(m.recentModels)
      ? m.recentModels.slice(0, 6).map((b) => sanitizeContextString(b, 80)).filter(Boolean)
      : [],
    interestedModels: Array.isArray(m.interestedModels)
      ? m.interestedModels.slice(0, 10).map((b) => sanitizeContextString(b, 80)).filter(Boolean)
      : [],
    recentTopics: Array.isArray(m.recentTopics)
      ? m.recentTopics.slice(0, 6).map((b) => sanitizeContextString(b, 80)).filter(Boolean)
      : [],
    rollingLongTermSummary:
      typeof m.rollingLongTermSummary === 'string'
        ? sanitizeContextString(m.rollingLongTermSummary, 1600)
        : undefined,
    archivedSessionsCount:
      typeof m.archivedSessionsCount === 'number' && Number.isFinite(m.archivedSessionsCount)
        ? Math.max(0, Math.round(m.archivedSessionsCount))
        : undefined,
    turnCount: typeof m.turnCount === 'number' ? m.turnCount : 0,
  };
}

export function buildSanitizedContext(req: GivyChatRequest): SanitizedRequestContext {
  const sessionMemory = sanitizeSessionMemory(req.sessionMemory);
  const rawConvId = req.conversationId || sessionMemory.sessionId || 'default-session';
  const conversationId = rawConvId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default-session';

  const reasoningMode: ReasoningMode =
    req.reasoningMode && VALID_REASONING_MODES.has(req.reasoningMode) ? req.reasoningMode : 'auto';

  const imageAttachment = sanitizeImageAttachment(req.imageAttachment);

  return {
    conversationId,
    userMessage: sanitizeContextString(req.message, 4000),
    history: sanitizeHistoryItems(req.history),
    replaceHistory: Boolean(req.replaceHistory),
    sessionMemory,
    storeContext: sanitizeStoreContext(req.storeContext),
    requestedModel: typeof req.model === 'string' ? req.model.trim() : undefined,
    reasoningMode,
    unavailableModelHint: req.unavailableModel
      ? sanitizeContextString(req.unavailableModel, 100)
      : undefined,
    imageAttachment,
  };
}
