import type { ProductColor } from '../types/store';

export const PRESET_PHONE_COLORS: Array<{ name: string; nameEn: string; hex: string }> = [
  { name: 'أسود تيتانيوم', nameEn: 'Titanium Black', hex: '#1C1E22' },
  { name: 'تيتانيوم طبيعي', nameEn: 'Natural Titanium', hex: '#9E9A90' },
  { name: 'تيتانيوم صحراوي', nameEn: 'Desert Titanium', hex: '#C7A683' },
  { name: 'أبيض لؤلؤي', nameEn: 'Pearl White', hex: '#F3F4F6' },
  { name: 'فضي', nameEn: 'Silver', hex: '#CBD5E1' },
  { name: 'أزرق سماوي', nameEn: 'Sky Blue', hex: '#38BDF8' },
  { name: 'أزرق داكن', nameEn: 'Navy Blue', hex: '#1E3A8A' },
  { name: 'أخضر زمردي', nameEn: 'Emerald Green', hex: '#10B981' },
  { name: 'بنفسجي', nameEn: 'Violet Purple', hex: '#8B5CF6' },
  { name: 'ذهبي', nameEn: 'Gold', hex: '#E5B842' },
  { name: 'وردي', nameEn: 'Rose Pink', hex: '#EC4899' },
  { name: 'برتقالي', nameEn: 'Orange', hex: '#F97316' },
];

export function isValidHexColor(hex?: string): boolean {
  return typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex.trim());
}

export function inferHexFromColorName(rawName: string): string {
  const lower = String(rawName || '').toLowerCase();
  if (/(desert|صحراوي|برونز|bronze|sand)/.test(lower)) return '#C7A683';
  if (/(natural\s*titanium|تيتانيوم\s*طبيعي|رمادي\s*تيتانيوم)/.test(lower)) return '#9E9A90';
  if (/(black|أسود|اسود|midnight|obsidian|graphite|phantom|jet|onyx|dark\s*gray)/.test(lower)) {
    return '#1C1E22';
  }
  if (/(white|أبيض|ابيض|starlight|pearl|chalk|ivory|frost|snow|cream)/.test(lower)) {
    return '#F3F4F6';
  }
  if (/(silver|فضي|platinum|mist)/.test(lower)) return '#CBD5E1';
  if (/(gold|ذهبي|champagne|amber)/.test(lower)) return '#E5B842';
  if (/(navy|ultramarine|أزرق\s*داكن|كحلي|cobalt|indigo)/.test(lower)) return '#1E3A8A';
  if (/(blue|أزرق|ازرق|sky|سماوي|ice|teal|cyan|aqua)/.test(lower)) return '#38BDF8';
  if (/(green|أخضر|اخضر|emerald|mint|sage|olive|jade)/.test(lower)) return '#10B981';
  if (/(purple|بنفسجي|violet|lavender|lilac|plum)/.test(lower)) return '#8B5CF6';
  if (/(pink|وردي|rose|coral|peach|magenta)/.test(lower)) return '#EC4899';
  if (/(red|أحمر|احمر|burgundy|crimson)/.test(lower)) return '#DC2626';
  if (/(orange|برتقالي|tangerine|copper)/.test(lower)) return '#F97316';
  if (/(yellow|أصفر|اصفر|lemon)/.test(lower)) return '#FACC15';
  if (/(gray|grey|رمادي|رصاصي|slate|charcoal)/.test(lower)) return '#64748B';
  return '#64748B';
}

export function normalizeProductColors(raw: unknown): ProductColor[] {
  const result: ProductColor[] = [];
  const seen = new Set<string>();

  const pushColor = (nameRaw: string, hexRaw?: string) => {
    const cleanName = nameRaw.trim().slice(0, 48);
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const hex = isValidHexColor(hexRaw) ? hexRaw!.trim() : inferHexFromColorName(cleanName);
    result.push({ name: cleanName, hex });
  };

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        pushColor(item);
      } else if (item && typeof item === 'object') {
        const obj = item as { name?: unknown; hex?: unknown };
        if (typeof obj.name === 'string') {
          pushColor(obj.name, typeof obj.hex === 'string' ? obj.hex : undefined);
        }
      }
    }
  } else if (typeof raw === 'string') {
    for (const part of raw.split(/[,،|]+/)) {
      pushColor(part);
    }
  }

  return result;
}
