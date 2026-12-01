import React from 'react';
import type { BrandCategory, Language, Product, SortByOption } from '../types/store';
import { ProductCard } from './ProductCard';
import { OFFICIAL_LOGO_URL } from '../data/defaultCatalog';

interface ProductGridProps {
  products: Product[];
  lang: Language;
  selectedCategory: BrandCategory;
  onSelectCategory: (cat: BrandCategory) => void;
  taxFilter: 'all' | 'exempt' | 'taxed';
  onChangeTaxFilter: (val: 'all' | 'exempt' | 'taxed') => void;
  sortBy: SortByOption;
  onChangeSortBy: (val: SortByOption) => void;
  wishlistIds: string[];
  compareIds: string[];
  onToggleWishlist: (id: string) => void;
  onToggleCompare: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
  logoUrl?: string;
}

const CATEGORY_TABS: Array<{ key: BrandCategory; ar: string; en: string }> = [
  { key: 'all', ar: 'الكل', en: 'All' },
  { key: 'Samsung', ar: 'سامسونج', en: 'Samsung' },
  { key: 'Apple', ar: 'أبل آيفون', en: 'Apple' },
  { key: 'Xiaomi', ar: 'شاومي وريدمي', en: 'Xiaomi' },
  { key: 'OPPO', ar: 'أوبو', en: 'OPPO' },
  { key: 'Vivo', ar: 'فيفو', en: 'Vivo' },
  { key: 'Infinix', ar: 'إنفينيكس', en: 'Infinix' },
  { key: 'used', ar: 'كسر زيرو ومستعمل', en: 'Pre-Owned' },
  { key: 'accessories', ar: 'إكسسوارات أصلية', en: 'Accessories' },
  { key: 'maintenance', ar: 'صيانة وسوفت وير', en: 'Repairs' },
  { key: 'deals', ar: 'العروض والباقات', en: 'Deals' },
];

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  lang,
  selectedCategory,
  onSelectCategory,
  taxFilter,
  onChangeTaxFilter,
  sortBy,
  onChangeSortBy,
  wishlistIds,
  compareIds,
  onToggleWishlist,
  onToggleCompare,
  onAddToCart,
  onOpenDetail,
  logoUrl,
}) => {
  return (
    <section
      id="catalog-section"
      aria-label={lang === 'ar' ? 'كتالوج وجيه ستور' : 'Wageeh Store Catalog'}
      className="relative mx-auto max-w-7xl px-3 pb-24 sm:px-6"
    >
      {/* Category & Brand Filter Strip with subtle Wageeh emblem watermark */}
      <div
        className="relative overflow-hidden rounded-2xl border p-3 sm:p-4 mb-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <img
          src={logoUrl || OFFICIAL_LOGO_URL}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -end-4 -top-4 h-24 w-24 rounded-full object-cover opacity-[0.07]"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 w-full lg:w-auto">
            {CATEGORY_TABS.map((tab) => {
              const active = selectedCategory === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onSelectCategory(tab.key)}
                  className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                    active ? 'shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                          color: 'var(--wageeh-accent-fg, #111317)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface-muted)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  {lang === 'ar' ? tab.ar : tab.en}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tax Filter */}
            <div
              className="flex items-center gap-1 rounded-xl p-1"
              style={{ backgroundColor: 'var(--bg-surface-muted)' }}
              role="group"
              aria-label={lang === 'ar' ? 'تصفية حسب حالة الضريبة' : 'Filter by tax status'}
            >
              {(
                [
                  { key: 'all', ar: 'كل الأجهزة', en: 'All Tax' },
                  { key: 'exempt', ar: 'خالص الضريبة', en: 'Tax-Cleared' },
                  { key: 'taxed', ar: 'عليه ضريبة', en: 'With Tax' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onChangeTaxFilter(opt.key)}
                  className={`min-h-[32px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                    taxFilter === opt.key ? 'bg-[#111317] text-[#FFCC00]' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {lang === 'ar' ? opt.ar : opt.en}
                </button>
              ))}
            </div>

            {/* Sort Select */}
            <select
              value={sortBy}
              onChange={(e) => onChangeSortBy(e.target.value as SortByOption)}
              aria-label={lang === 'ar' ? 'ترتيب المنتجات' : 'Sort products'}
              className="h-9 rounded-xl border px-3 text-xs font-bold outline-none focus:border-[#FFCC00]"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface-muted)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="featured">{lang === 'ar' ? 'الأكثر تميزاً' : 'Featured'}</option>
              <option value="newest">{lang === 'ar' ? 'الأحدث وصولاً' : 'Newest First'}</option>
              <option value="price-desc">{lang === 'ar' ? 'السعر: من الأعلى للأقل' : 'Price: High to Low'}</option>
              <option value="price-asc">{lang === 'ar' ? 'السعر: من الأقل للأعلى' : 'Price: Low to High'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="mb-4 flex items-center justify-between text-xs font-bold opacity-75">
        <span>
          {lang === 'ar'
            ? `عرض ${products.length} منتج وخدمة بأسعار السوق المصري الحقيقية`
            : `Showing ${products.length} items at live Egyptian market prices`}
        </span>
      </div>

      {/* Empty State or Grid */}
      {products.length === 0 ? (
        <div
          className="rounded-2xl border p-10 text-center"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p className="text-base font-extrabold">
            {lang === 'ar' ? 'لا توجد منتجات مطابقة لبحثك حالياً' : 'No matching products found'}
          </p>
          <p className="mt-1 text-xs opacity-75">
            {lang === 'ar'
              ? 'جرب مسح الفلاتر أو اسأل مساعد وجيه الذكي لترشيح بديل مناسب.'
              : 'Try clearing filters or ask Wageeh Smart Assistant for alternatives.'}
          </p>
          <button
            type="button"
            onClick={() => {
              onSelectCategory('all');
              onChangeTaxFilter('all');
            }}
            className="mt-4 rounded-xl bg-[#FFCC00] px-4 py-2 text-xs font-extrabold text-[#111317]"
          >
            {lang === 'ar' ? 'عرض جميع المنتجات' : 'Show All Products'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              lang={lang}
              isWishlisted={wishlistIds.includes(product.id)}
              isCompared={compareIds.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onToggleCompare={onToggleCompare}
              onAddToCart={onAddToCart}
              onOpenDetail={onOpenDetail}
              logoUrl={logoUrl}
            />
          ))}
        </div>
      )}
    </section>
  );
};
