import type { GroundingSource } from '../../src/types/givy';
import type { Product, ProductColor, ProductCondition } from '../../src/types/store';
import { normalizeProductColors } from '../../src/utils/productColors';
import type { ConfigurableModelId } from './types';

export interface BarcodeScanRequest {
  codeText?: string;
  imageBase64?: string;
  mimeType?: string;
  model?: string;
}

export interface ScannedProductDraft {
  name: string;
  brand: Product['brand'];
  category: Product['category'];
  condition: ProductCondition;
  modelCode?: string;
  detectedColor?: ProductColor;
  colors: ProductColor[];
  screen?: string;
  processor?: string;
  ram?: string;
  storage?: string;
  camera?: string;
  battery?: string;
  specs: string;
  images: string[];
  notes?: string;
  modelUsed: ConfigurableModelId;
  groundingSources: GroundingSource[];
}

const ALLOWED_BRANDS = new Set<Product['brand']>([
  'Samsung',
  'Apple',
  'Xiaomi',
  'OPPO',
  'Vivo',
  'Infinix',
  'Accessories',
  'Maintenance',
]);

function normalizeBrand(rawBrand: string, rawName: string): Product['brand'] {
  const candidate = String(rawBrand || '').trim();
  for (const allowed of ALLOWED_BRANDS) {
    if (allowed.toLowerCase() === candidate.toLowerCase()) {
      return allowed;
    }
  }
  const combined = `${candidate} ${rawName}`.toLowerCase();
  if (/(apple|iphone|airpods|ipad)/.test(combined)) return 'Apple';
  if (/(samsung|galaxy)/.test(combined)) return 'Samsung';
  if (/(xiaomi|redmi|poco)/.test(combined)) return 'Xiaomi';
  if (/(oppo|reno|find)/.test(combined)) return 'OPPO';
  if (/(vivo|iqoo)/.test(combined)) return 'Vivo';
  if (/(infinix|hot|note|gt)/.test(combined)) return 'Infinix';
  if (/(charger|cable|case|cover|buds|earbuds|watch|power\s*bank|شاحن|جراب|سماعة)/.test(combined)) {
    return 'Accessories';
  }
  return 'Samsung';
}

function normalizeCategory(
  rawCategory: string,
  brand: Product['brand'],
  condition: ProductCondition
): Product['category'] {
  if (condition === 'used' || condition === 'kasr-zero') return 'used';
  if (brand === 'Accessories' || condition === 'accessory') return 'accessories';
  if (brand === 'Maintenance' || condition === 'service') return 'maintenance';
  const candidate = String(rawCategory || '').trim().toLowerCase();
  if (candidate === 'used') return 'used';
  if (candidate === 'accessories') return 'accessories';
  if (candidate === 'maintenance') return 'maintenance';
  return brand as Exclude<Product['brand'], 'Accessories' | 'Maintenance'>;
}

function normalizeCondition(raw: string): ProductCondition {
  const lower = String(raw || '').toLowerCase();
  if (/(kasr|كسر)/.test(lower)) return 'kasr-zero';
  if (/(used|مستعمل)/.test(lower)) return 'used';
  if (/(accessory|إكسسوار|اكسسوار)/.test(lower)) return 'accessory';
  if (/(service|صيانة)/.test(lower)) return 'service';
  return 'new';
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  if (host === '::1' || /^(fe80|f[cd][0-9a-f]{0,2}):/i.test(host)) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (isPrivateOrLocalHostname(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function sanitizeImageUrls(rawImages: unknown): string[] {
  if (!Array.isArray(rawImages)) return [];
  const valid: string[] = [];
  const seen = new Set<string>();
  for (const item of rawImages) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) continue;
    if (!isSafePublicHttpsUrl(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    valid.push(trimmed);
    if (valid.length >= 4) break;
  }
  return valid;
}

export function parseScannedProductResponse(
  rawText: string,
  meta: {
    codeText?: string;
    modelUsed: ConfigurableModelId;
    groundingSources: GroundingSource[];
  }
): ScannedProductDraft {
  const cleaned = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  let parsed: Record<string, unknown> = {};
  if (jsonMatch) {
    try {
      parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  const rawName = String(parsed.name || parsed.modelName || meta.codeText || '').trim();
  const brand = normalizeBrand(String(parsed.brand || ''), rawName);
  const condition = normalizeCondition(String(parsed.condition || 'new'));
  const category = normalizeCategory(String(parsed.category || ''), brand, condition);

  const detectedColors = normalizeProductColors(
    parsed.detectedColor ? [parsed.detectedColor] : undefined
  );
  const listColors = normalizeProductColors(parsed.colors);
  const combinedColors = normalizeProductColors([...detectedColors, ...listColors]);

  const screen = typeof parsed.screen === 'string' ? parsed.screen.trim() : undefined;
  const processor = typeof parsed.processor === 'string' ? parsed.processor.trim() : undefined;
  const ram = typeof parsed.ram === 'string' ? parsed.ram.trim() : undefined;
  const storage = typeof parsed.storage === 'string' ? parsed.storage.trim() : undefined;
  const camera = typeof parsed.camera === 'string' ? parsed.camera.trim() : undefined;
  const battery = typeof parsed.battery === 'string' ? parsed.battery.trim() : undefined;

  const fallbackSpecsParts = [
    screen ? `شاشة ${screen}` : '',
    processor ? `معالج ${processor}` : '',
    ram && storage ? `${ram} / ${storage}` : storage || ram || '',
    camera ? `كاميرا ${camera}` : '',
    battery ? `بطارية ${battery}` : '',
  ].filter(Boolean);

  const specs =
    (typeof parsed.specs === 'string' && parsed.specs.trim()) ||
    fallbackSpecsParts.join(' · ') ||
    'مواصفات مستخرجة من كود العلبة';

  return {
    name: rawName || 'هاتف ذكي (يرجى مراجعة الاسم)',
    brand,
    category,
    condition,
    modelCode: typeof parsed.modelCode === 'string' ? parsed.modelCode.trim() : undefined,
    detectedColor: detectedColors[0] || combinedColors[0],
    colors: combinedColors,
    screen,
    processor,
    ram,
    storage,
    camera,
    battery,
    specs,
    images: sanitizeImageUrls(parsed.images),
    notes: typeof parsed.notes === 'string' ? parsed.notes.trim() : undefined,
    modelUsed: meta.modelUsed,
    groundingSources: meta.groundingSources,
  };
}

export async function analyzeProductBarcodeStandalone(params: {
  request: BarcodeScanRequest;
}): Promise<ScannedProductDraft> {
  const codeText = String(params.request.codeText || '').trim();
  const imageBase64 = String(params.request.imageBase64 || '').trim();

  if (!codeText && !imageBase64) {
    throw new Error('BARCODE_OR_IMAGE_REQUIRED');
  }

  return parseScannedProductResponse(
    JSON.stringify({
      name: codeText || 'منتج ممسوح بالكود',
      modelCode: codeText || undefined,
      notes: 'تم قراءة الكود محلياً بنجاح (الشات جاهز للربط بمحرك التحليل لاحقاً).',
    }),
    {
      codeText,
      modelUsed: 'givy-chat',
      groundingSources: [],
    }
  );
}
