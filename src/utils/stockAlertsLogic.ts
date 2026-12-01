import type { Product, StockAlertSubscription } from '../types/store';

export function normalizeModelMatchKey(text: string): string {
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
    .replace(/الترا/g, 'ultra')
    .replace(/برو ماكس/g, 'pro max')
    .replace(/برو/g, 'pro')
    .replace(/بلس|\+/g, ' plus ')
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GENERIC_BRAND_OR_NOISE = new Set([
  'galaxy',
  'mobile',
  'phone',
  'موبايل',
  'تليفون',
  'جهاز',
  '5g',
  '4g',
  'جديد',
  'متبرشم',
  'كسر',
  'زيرو',
]);

export function doesProductMatchAlert(
  product: Pick<Product, 'name' | 'nameEn' | 'brand' | 'inStock'>,
  alert: Pick<StockAlertSubscription, 'modelTitle' | 'normalizedKey' | 'fulfilled'>
): boolean {
  if (alert.fulfilled || !product.inStock) return false;
  const prodKey = normalizeModelMatchKey(`${product.name} ${product.nameEn || ''}`);
  const alertKey = normalizeModelMatchKey(alert.normalizedKey || alert.modelTitle);
  if (!prodKey || !alertKey) return false;

  if (prodKey.includes(alertKey) || alertKey.includes(prodKey)) {
    return true;
  }

  const alertTokens = alertKey
    .split(' ')
    .filter((t) => t.length >= 2 && !GENERIC_BRAND_OR_NOISE.has(t));
  const prodTokens = new Set(
    prodKey.split(' ').filter((t) => t.length >= 2 && !GENERIC_BRAND_OR_NOISE.has(t))
  );

  if (alertTokens.length === 0) return false;
  // Require every distinguishing token (especially numbers/tiers like s26, ultra, x300, pro, 18) to match
  const exactTokenMatches = alertTokens.filter((t) => prodTokens.has(t));
  const minRequired = alertTokens.length <= 2 ? alertTokens.length : Math.max(2, alertTokens.length - 1);
  return exactTokenMatches.length >= minRequired;
}

export function matchAndFulfillStockAlerts(
  product: Product,
  stockAlerts: StockAlertSubscription[],
  nowIso = new Date().toISOString()
): {
  nextAlerts: StockAlertSubscription[];
  newlyFulfilled: StockAlertSubscription[];
} {
  const newlyFulfilled: StockAlertSubscription[] = [];
  const nextAlerts = stockAlerts.map((alert) => {
    if (doesProductMatchAlert(product, alert)) {
      const updated: StockAlertSubscription = {
        ...alert,
        fulfilled: true,
        fulfilledProductId: product.id,
        fulfilledProductName: product.name,
        fulfilledProductPrice: product.price,
        fulfilledAt: nowIso,
      };
      newlyFulfilled.push(updated);
      return updated;
    }
    return alert;
  });

  return { nextAlerts, newlyFulfilled };
}

export function upsertGivyStockAlert(params: {
  modelTitle: string;
  sessionId: string;
  stockAlerts: StockAlertSubscription[];
  phone?: string;
}): {
  alert: StockAlertSubscription;
  nextAlerts: StockAlertSubscription[];
  alreadyExisted: boolean;
} {
  const cleanTitle = params.modelTitle.trim();
  const normKey = normalizeModelMatchKey(cleanTitle);
  const existing = params.stockAlerts.find(
    (a) =>
      !a.fulfilled &&
      (a.requesterSessionId === params.sessionId || !a.requesterSessionId) &&
      normalizeModelMatchKey(a.normalizedKey || a.modelTitle) === normKey
  );

  if (existing) {
    if (params.phone && params.phone.trim() !== existing.phone) {
      const updated: StockAlertSubscription = { ...existing, phone: params.phone.trim() };
      return {
        alert: updated,
        nextAlerts: params.stockAlerts.map((a) => (a.id === existing.id ? updated : a)),
        alreadyExisted: true,
      };
    }
    return { alert: existing, nextAlerts: params.stockAlerts, alreadyExisted: true };
  }

  const created: StockAlertSubscription = {
    id: `alert-givy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    newsId: `givy-watch-${normKey.replace(/\s+/g, '-')}`,
    modelTitle: cleanTitle,
    normalizedKey: normKey,
    requesterSessionId: params.sessionId,
    source: 'givy_chat',
    phone: params.phone?.trim() || undefined,
    createdAt: new Date().toISOString(),
    fulfilled: false,
  };

  return {
    alert: created,
    nextAlerts: [created, ...params.stockAlerts],
    alreadyExisted: false,
  };
}
