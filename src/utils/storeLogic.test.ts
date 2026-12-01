import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRODUCTS } from '../data/defaultCatalog';
import {
  calculateInstallment,
  filterProducts,
  formatWhatsAppOrderMessage,
  mergeCatalogWithDefaults,
  removeProductCleanly,
  resolveEffectiveTheme,
  restoreDeletedProduct,
} from './storeLogic';

test('default catalog contains all 72 Egyptian market items', () => {
  assert.equal(DEFAULT_PRODUCTS.length, 72);
});

test('AI Smart Auto-Lighting and explicit themes resolve accurately', () => {
  assert.equal(resolveEffectiveTheme('auto', 10), 'day');
  assert.equal(resolveEffectiveTheme('auto', 18), 'evening');
  assert.equal(resolveEffectiveTheme('auto', 23), 'modern-dark');
  assert.equal(resolveEffectiveTheme('amoled', 10), 'amoled');
  assert.equal(resolveEffectiveTheme('sky', 10), 'sky');
});

test('clean deletion prevents deleted default items from returning on cloud merge', () => {
  const targetId = DEFAULT_PRODUCTS[0].id;
  const removed = removeProductCleanly(DEFAULT_PRODUCTS, [], [], targetId);
  assert.equal(removed.products.some((p) => p.id === targetId), false);
  assert.equal(removed.deletedDefaultIds.includes(targetId), true);
  assert.equal(removed.deletedProductsHistory.length, 1);

  const merged = mergeCatalogWithDefaults(DEFAULT_PRODUCTS, removed.products, removed.deletedDefaultIds);
  assert.equal(merged.some((p) => p.id === targetId), false);

  const restored = restoreDeletedProduct(
    removed.products,
    removed.deletedDefaultIds,
    removed.deletedProductsHistory,
    targetId
  );
  assert.equal(restored.products.some((p) => p.id === targetId), true);
  assert.equal(restored.deletedDefaultIds.includes(targetId), false);
});

test('filterProducts filters by brand, tax status, newest, and price-desc sorting', () => {
  const s25Results = filterProducts(DEFAULT_PRODUCTS, [], { searchQuery: 'S25 Ultra' });
  assert.ok(s25Results.length >= 2);
  assert.equal(s25Results[0].price, 64200);

  const priceDesc = filterProducts(DEFAULT_PRODUCTS, [], { sortBy: 'price-desc' });
  assert.ok(priceDesc[0].price >= priceDesc[1].price);

  const withCustomNew = [
    ...DEFAULT_PRODUCTS,
    {
      ...DEFAULT_PRODUCTS[0],
      id: 'custom-brand-new',
      name: 'Brand New Test Phone',
      createdAt: '2027-01-01T00:00:00Z',
    },
  ];
  const newestResults = filterProducts(withCustomNew, [], { sortBy: 'newest' });
  assert.equal(newestResults[0].id, 'custom-brand-new');

  const taxedOnly = filterProducts(DEFAULT_PRODUCTS, [], { taxFilter: 'taxed' });
  assert.equal(taxedOnly.length, 0);
});

test('calculateInstallment computes accurate monthly payments', () => {
  const res = calculateInstallment(60000, 20, 12);
  assert.equal(res.downPayment, 12000);
  assert.equal(res.principal, 48000);
  assert.equal(res.monthlyPayment, 4800);
});

test('formatWhatsAppOrderMessage includes customer, tracking code, and total', () => {
  const msg = formatWhatsAppOrderMessage(
    [{ product: DEFAULT_PRODUCTS[0], quantity: 1 }],
    {
      customerName: 'أحمد محمود',
      governorate: 'القاهرة',
      address: 'مدينة نصر',
      phone: '01012345678',
    },
    64200,
    'WG-123456'
  );
  assert.ok(msg.includes('WG-123456'));
  assert.ok(msg.includes('أحمد محمود'));
  assert.ok(msg.includes('64,200'));
});
