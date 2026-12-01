import type {
  BrandCategory,
  CartItem,
  EffectiveTheme,
  Language,
  Order,
  Product,
  SortByOption,
  ThemeMode,
} from '../types/store';

export function resolveEffectiveTheme(mode: ThemeMode, currentHour = new Date().getHours()): EffectiveTheme {
  if (mode !== 'auto') {
    return mode;
  }
  if (currentHour >= 6 && currentHour < 17) {
    return 'day';
  }
  if (currentHour >= 17 && currentHour < 20) {
    return 'evening';
  }
  return 'modern-dark';
}

export function isDarkEffectiveTheme(theme: EffectiveTheme): boolean {
  return theme === 'modern-dark' || theme === 'amoled';
}

export interface ProductFilterOptions {
  category?: BrandCategory;
  searchQuery?: string;
  taxFilter?: 'all' | 'exempt' | 'taxed';
  sortBy?: SortByOption;
}

export function mergeCatalogWithDefaults(
  defaultProducts: Product[],
  cloudProducts: Product[] | undefined,
  deletedDefaultIds: string[] = []
): Product[] {
  const deletedSet = new Set(deletedDefaultIds);
  if (!cloudProducts || cloudProducts.length === 0) {
    return defaultProducts.filter((p) => !deletedSet.has(p.id));
  }

  const cloudById = new Map<string, Product>();
  for (const cp of cloudProducts) {
    if (!deletedSet.has(cp.id)) {
      cloudById.set(cp.id, cp);
    }
  }

  const merged: Product[] = [];
  for (const dp of defaultProducts) {
    if (deletedSet.has(dp.id)) continue;
    const override = cloudById.get(dp.id);
    if (override) {
      merged.push(override);
      cloudById.delete(dp.id);
    } else {
      merged.push(dp);
    }
  }

  // Append custom admin-added products
  for (const remaining of cloudById.values()) {
    merged.push(remaining);
  }

  return merged;
}

export function removeProductCleanly(
  products: Product[],
  deletedDefaultIds: string[],
  deletedProductsHistory: Product[],
  productId: string
): {
  products: Product[];
  deletedDefaultIds: string[];
  deletedProductsHistory: Product[];
} {
  const target = products.find((p) => p.id === productId);
  const nextProducts = products.filter((p) => p.id !== productId);
  const nextDeletedIds = deletedDefaultIds.includes(productId)
    ? [...deletedDefaultIds]
    : [...deletedDefaultIds, productId];

  const alreadyInHistory = deletedProductsHistory.some((p) => p.id === productId);
  const nextHistory =
    target && !alreadyInHistory ? [target, ...deletedProductsHistory] : [...deletedProductsHistory];

  return {
    products: nextProducts,
    deletedDefaultIds: nextDeletedIds,
    deletedProductsHistory: nextHistory,
  };
}

export function restoreDeletedProduct(
  products: Product[],
  deletedDefaultIds: string[],
  deletedProductsHistory: Product[],
  productId: string
): {
  products: Product[];
  deletedDefaultIds: string[];
  deletedProductsHistory: Product[];
} {
  const target = deletedProductsHistory.find((p) => p.id === productId);
  const nextDeletedIds = deletedDefaultIds.filter((id) => id !== productId);
  const nextHistory = deletedProductsHistory.filter((p) => p.id !== productId);
  const exists = products.some((p) => p.id === productId);
  const nextProducts = target && !exists ? [target, ...products] : [...products];

  return {
    products: nextProducts,
    deletedDefaultIds: nextDeletedIds,
    deletedProductsHistory: nextHistory,
  };
}

export function filterProducts(
  products: Product[],
  deletedDefaultIds: string[],
  options: ProductFilterOptions
): Product[] {
  const deletedSet = new Set(deletedDefaultIds);
  const { category = 'all', searchQuery = '', taxFilter = 'all', sortBy = 'featured' } = options;
  const q = searchQuery.trim().toLowerCase();

  let list = products.filter((p) => !deletedSet.has(p.id));

  if (category !== 'all') {
    if (category === 'deals') {
      list = list.filter((p) => p.isDeal || (p.originalPrice && p.originalPrice > p.price));
    } else {
      list = list.filter((p) => p.category === category || p.brand === category);
    }
  }

  if (taxFilter === 'exempt') {
    list = list.filter((p) => !p.hasTax);
  } else if (taxFilter === 'taxed') {
    list = list.filter((p) => p.hasTax);
  }

  if (q) {
    const numericPrice = Number(q.replace(/[^\d]/g, ''));
    list = list.filter((p) => {
      const haystack = [
        p.name,
        p.nameEn || '',
        p.brand,
        p.category,
        p.specs,
        p.processor || '',
        p.ram || '',
        p.storage || '',
        p.camera || '',
        p.taxAmount || '',
        p.taxInstallmentMonths || '',
        ...(p.colors || []).map((c) => c.name),
      ]
        .join(' ')
        .toLowerCase();
      if (haystack.includes(q)) return true;
      if (numericPrice > 0 && q.replace(/[^\d]/g, '').length >= 3) {
        return Math.abs(p.price - numericPrice) <= numericPrice * 0.2;
      }
      return false;
    });
  }

  if (sortBy === 'price-asc') {
    list = [...list].sort((a, b) => a.price - b.price);
  } else if (sortBy === 'price-desc') {
    list = [...list].sort((a, b) => b.price - a.price);
  } else if (sortBy === 'newest') {
    const newestPattern = /(s25|iphone 17|xiaomi 15|find x8|x200|note 50|a56|custom-)/i;
    const indexMap = new Map(list.map((p, idx) => [p.id, idx]));
    list = [...list].sort((a, b) => {
      const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
      const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
      if (bTime !== aTime) return bTime - aTime;
      const aNew = newestPattern.test(`${a.id} ${a.name}`) ? 1 : 0;
      const bNew = newestPattern.test(`${b.id} ${b.name}`) ? 1 : 0;
      if (bNew !== aNew) return bNew - aNew;
      return (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0);
    });
  } else {
    list = [...list].sort((a, b) => {
      const aScore = (a.isFeatured ? 2 : 0) + (a.isDeal ? 1 : 0);
      const bScore = (b.isFeatured ? 2 : 0) + (b.isDeal ? 1 : 0);
      return bScore - aScore;
    });
  }

  return list;
}

export interface InstallmentResult {
  price: number;
  downPayment: number;
  principal: number;
  months: number;
  annualRatePercent: number;
  totalWithInterest: number;
  monthlyPayment: number;
}

export function calculateInstallment(
  price: number,
  downPaymentPercent: number,
  months: 6 | 12 | 18 | 24
): InstallmentResult {
  const safePrice = Math.max(0, price);
  const clampedDownPct = Math.min(80, Math.max(0, downPaymentPercent));
  const downPayment = Math.round((safePrice * clampedDownPct) / 100);
  const principal = Math.max(0, safePrice - downPayment);

  const annualRateMap: Record<6 | 12 | 18 | 24, number> = {
    6: 12,
    12: 20,
    18: 26,
    24: 32,
  };
  const annualRatePercent = annualRateMap[months];
  const totalInterestFactor = 1 + (annualRatePercent / 100) * (months / 12);
  const totalWithInterest = Math.round(principal * totalInterestFactor);
  const monthlyPayment = months > 0 ? Math.round(totalWithInterest / months) : totalWithInterest;

  return {
    price: safePrice,
    downPayment,
    principal,
    months,
    annualRatePercent,
    totalWithInterest,
    monthlyPayment,
  };
}

export function formatEGP(amount: number, lang: Language = 'ar'): string {
  const formatted = new Intl.NumberFormat('en-US').format(Math.round(amount));
  return lang === 'ar' ? `${formatted} ج.م` : `${formatted} EGP`;
}

export function generateTrackingCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `WG-${num}`;
}

export function formatWhatsAppOrderMessage(
  items: CartItem[],
  customer: {
    customerName: string;
    governorate: string;
    address: string;
    phone: string;
    notes?: string;
  },
  total: number,
  trackingCode: string
): string {
  const lines = [
    `*طلب جديد - وجيه ستور (وجيه لخدمات المحمول)*`,
    `رقم التتبع: ${trackingCode}`,
    `--------------------------------`,
    `*بيانات العميل:*`,
    `الاسم: ${customer.customerName}`,
    `المحافظة / المنطقة: ${customer.governorate}`,
    `العنوان التفصيلي: ${customer.address}`,
    `رقم الهاتف: ${customer.phone}`,
    customer.notes ? `ملاحظات: ${customer.notes}` : null,
    `--------------------------------`,
    `*المنتجات المطلوبة:*`,
    ...items.map(
      (item, idx) =>
        `${idx + 1}. ${item.product.name} (الكمية: ${item.quantity}) — ${formatEGP(
          item.product.price * item.quantity,
          'ar'
        )}`
    ),
    `--------------------------------`,
    `*الإجمالي:* ${formatEGP(total, 'ar')}`,
  ].filter(Boolean);

  return lines.join('\n');
}

export function sanitizeWhatsAppNumber(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('01') && digits.length === 11) {
    return `2${digits}`;
  }
  return digits;
}

export function getWhatsAppUrl(phoneNumber: string, message: string): string {
  const clean = sanitizeWhatsAppNumber(phoneNumber);
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${clean}?text=${encoded}`;
}

export function buildOrderFromCheckout(
  items: CartItem[],
  customer: {
    customerName: string;
    governorate: string;
    address: string;
    phone: string;
    notes?: string;
  }
): Order {
  const total = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const trackingCode = generateTrackingCode();
  return {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    trackingCode,
    customerName: customer.customerName.trim(),
    governorate: customer.governorate.trim(),
    address: customer.address.trim(),
    phone: customer.phone.trim(),
    notes: customer.notes?.trim() || '',
    items: items.map((i) => ({
      productId: i.product.id,
      name: i.product.name,
      price: i.product.price,
      quantity: i.quantity,
    })),
    total,
    status: 'new',
    createdAt: new Date().toISOString(),
  };
}

export function getTaxBadgeSummary(product: Product, lang: Language = 'ar'): string {
  if (product.hasTax) {
    const amount = product.taxAmount?.trim() || (lang === 'ar' ? 'محددة' : 'Applicable');
    const months = product.taxInstallmentMonths?.trim();
    if (lang === 'ar') {
      return months
        ? `عليه ضريبة: ${amount} · ${months}`
        : `عليه ضريبة: ${amount}`;
    }
    return months ? `Tax: ${amount} · ${months}` : `Tax: ${amount}`;
  }
  return lang === 'ar'
    ? product.taxInstallmentMonths || 'خالص الضريبة / بدون ضريبة إضافية'
    : 'Tax-Cleared / No Extra Tax';
}
