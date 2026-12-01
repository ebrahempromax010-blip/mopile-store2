import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types/store';
import {
  buildVisionPhoneLookupPrompt,
  findStoreProductsMentionedInText,
} from './imageAttachment';

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'p-1',
    name: 'Samsung Galaxy S25 Ultra 256GB',
    brand: 'Samsung',
    category: 'Samsung',
    condition: 'new',
    price: 54000,
    specs: 'Snapdragon 8 Elite, 12GB RAM',
    images: [],
    inStock: true,
    hasTax: false,
  },
  {
    id: 'p-2',
    name: 'Apple iPhone 16 Pro Max 256GB',
    brand: 'Apple',
    category: 'Apple',
    condition: 'new',
    price: 72000,
    specs: 'A18 Pro',
    images: [],
    inStock: true,
    hasTax: true,
    taxAmount: '2500 ج.م',
  },
  {
    id: 'p-3',
    name: 'Xiaomi Redmi Note 14 Pro 256GB',
    brand: 'Xiaomi',
    category: 'Xiaomi',
    condition: 'new',
    price: 16500,
    specs: 'AMOLED 120Hz',
    images: [],
    inStock: false,
    hasTax: false,
  },
];

test('buildVisionPhoneLookupPrompt constructs Arabic and English Vision lookup instructions', () => {
  const arDefault = buildVisionPhoneLookupPrompt('', 'ar');
  assert.ok(arDefault.includes('Firestore'));
  assert.ok(arDefault.includes('الواتساب'));

  const arCustom = buildVisionPhoneLookupPrompt('بكام اللون التيتانيوم؟', 'ar');
  assert.ok(arCustom.includes('بكام اللون التيتانيوم؟'));

  const enCustom = buildVisionPhoneLookupPrompt('Is this phone in stock?', 'en');
  assert.ok(enCustom.includes('Is this phone in stock?'));
  assert.ok(enCustom.includes('WhatsApp'));
});

test('findStoreProductsMentionedInText matches in-stock products accurately and ignores out-of-stock items', () => {
  const exactHits = findStoreProductsMentionedInText(
    'الجهاز الظاهر في الصورة هو Samsung Galaxy S25 Ultra 256GB ومتوفر في وجيه ستور بسعر 54,000 ج.م.',
    SAMPLE_PRODUCTS
  );
  assert.equal(exactHits.length, 1);
  assert.equal(exactHits[0].id, 'p-1');

  const fuzzyHits = findStoreProductsMentionedInText(
    'البديل المتاح لدينا هو iPhone 16 Pro Max و Xiaomi Redmi Note 14 Pro',
    SAMPLE_PRODUCTS
  );
  // Out-of-stock p-3 must be ignored, while in-stock p-2 matches on tokens
  assert.equal(fuzzyHits.some((p) => p.id === 'p-3'), false);
  assert.equal(fuzzyHits.some((p) => p.id === 'p-2'), true);
});
