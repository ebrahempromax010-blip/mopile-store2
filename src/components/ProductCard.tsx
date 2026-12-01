import React from 'react';
import { GitCompareArrows, Heart, PlayCircle, ShoppingCart, Smartphone, Wrench, Headphones } from 'lucide-react';
import type { Language, Product } from '../types/store';
import { formatEGP, getTaxBadgeSummary } from '../utils/storeLogic';
import { OFFICIAL_LOGO_URL } from '../data/defaultCatalog';

interface ProductCardProps {
  product: Product;
  lang: Language;
  isWishlisted: boolean;
  isCompared: boolean;
  onToggleWishlist: (id: string) => void;
  onToggleCompare: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
  logoUrl?: string;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  lang,
  isWishlisted,
  isCompared,
  onToggleWishlist,
  onToggleCompare,
  onAddToCart,
  onOpenDetail,
  logoUrl,
}) => {
  const hasImage = product.images && product.images.length > 0 && Boolean(product.images[0]);
  const discountPct =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  const conditionLabel = (() => {
    switch (product.condition) {
      case 'kasr-zero':
        return lang === 'ar' ? 'كسر زيرو مضمون' : 'Certified Pre-Owned';
      case 'used':
        return lang === 'ar' ? 'مستعمل مفحوص' : 'Inspected Used';
      case 'accessory':
        return lang === 'ar' ? 'إكسسوار أصلي' : 'Original Accessory';
      case 'service':
        return lang === 'ar' ? 'خدمة صيانة' : 'Repair Service';
      default:
        return lang === 'ar' ? 'جديد متبرشم' : 'Brand New';
    }
  })();

  const taxSummary = getTaxBadgeSummary(product, lang);

  return (
    <article
      className="group relative flex flex-col overflow-hidden rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FFCC00] hover:shadow-md"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Visual Area with Official Wageeh Watermark */}
      <div
        className="relative aspect-[4/3] w-full overflow-hidden border-b"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {/* Subtle Wageeh Official Logo Watermark */}
        <img
          src={logoUrl || OFFICIAL_LOGO_URL}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-auto h-28 w-28 rounded-full object-cover opacity-[0.11] select-none"
        />

        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="relative flex h-full w-full items-center justify-center p-4 text-center focus-visible:outline-2 focus-visible:outline-[#FFCC00]"
          aria-label={lang === 'ar' ? `عرض تفاصيل ${product.name}` : `View ${product.name}`}
        >
          {hasImage ? (
            <img
              src={product.images[0]}
              alt={product.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2.5">
              {product.condition === 'service' ? (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#FFCC00]/60 bg-[#111317] text-[#FFCC00] shadow-md">
                  <Wrench className="h-8 w-8" />
                </div>
              ) : product.condition === 'accessory' ? (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#FFCC00]/60 bg-[#111317] text-[#FFCC00] shadow-md">
                  <Headphones className="h-8 w-8" />
                </div>
              ) : (
                <div className="relative flex items-center justify-center">
                  {/* Sleek Device Silhouette tailored by brand/form-factor */}
                  <div
                    className={`relative flex flex-col justify-between rounded-2xl border-2 border-[#FFCC00]/70 bg-gradient-to-b from-[#1E222B] to-[#0E1014] p-2 shadow-lg ${
                      /fold/i.test(product.name) ? 'h-24 w-20' : 'h-24 w-14'
                    }`}
                  >
                    {/* Camera Module Accent */}
                    <div className="flex items-start justify-between">
                      {product.brand === 'Apple' ? (
                        <div className="grid grid-cols-2 gap-0.5 rounded-md bg-black/50 p-1">
                          <span className="h-2 w-2 rounded-full bg-[#FFCC00]" />
                          <span className="h-2 w-2 rounded-full bg-slate-300" />
                          <span className="h-2 w-2 rounded-full bg-slate-400" />
                        </div>
                      ) : product.brand === 'Xiaomi' || product.brand === 'Vivo' || product.brand === 'OPPO' ? (
                        <div className="mx-auto flex h-5 w-5 items-center justify-center rounded-full border border-[#FFCC00]/80 bg-black/60">
                          <span className="h-2 w-2 rounded-full bg-[#FFCC00]" />
                        </div>
                      ) : (
                        <div className="flex flex-col gap-0.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#FFCC00]" />
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                        </div>
                      )}
                    </div>
                    <div className="text-center">
                      <span className="block text-[9px] font-extrabold tracking-wider text-[#FFCC00] uppercase">
                        {product.brand}
                      </span>
                      {(product.ram || product.storage) && (
                        <span className="block text-[8px] font-bold text-slate-300 font-mono-num">
                          {product.storage || product.ram}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold opacity-80">
                <Smartphone className="h-3 w-3 text-[#B58900] dark:text-[#FFCC00]" />
                {product.brand}
                {product.ram && product.storage ? ` · ${product.ram}/${product.storage}` : ''}
              </span>
            </div>
          )}
        </button>

        {/* Top single status tag + video indicator */}
        <div className="pointer-events-none absolute top-2.5 start-2.5 flex items-center gap-1.5">
          {discountPct > 0 ? (
            <span className="rounded-md bg-[#FFCC00] px-2 py-0.5 text-[11px] font-extrabold text-[#111317] font-mono-num">
              -{discountPct}%
            </span>
          ) : (
            <span className="rounded-md bg-[#111317]/85 px-2 py-0.5 text-[11px] font-bold text-[#FFCC00]">
              {conditionLabel}
            </span>
          )}
          {product.videoUrl && (
            <span className="inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
              <PlayCircle className="h-3 w-3 text-[#FFCC00]" />
              {lang === 'ar' ? 'فيديو' : 'Video'}
            </span>
          )}
        </div>

        {/* Top-End Action Icons (Wishlist & Compare) */}
        <div className="absolute top-2 end-2 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onToggleWishlist(product.id)}
            className="flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition hover:border-[#FFCC00]"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-surface) 88%, transparent)',
              borderColor: 'var(--border-hairline)',
            }}
            aria-label={
              isWishlisted
                ? lang === 'ar'
                  ? `إزالة ${product.name} من المفضلة`
                  : `Remove ${product.name} from wishlist`
                : lang === 'ar'
                  ? `إضافة ${product.name} للمفضلة`
                  : `Add ${product.name} to wishlist`
            }
          >
            <Heart
              className={`h-4 w-4 ${isWishlisted ? 'fill-red-500 text-red-500' : 'opacity-75'}`}
            />
          </button>

          {product.condition !== 'service' && product.condition !== 'accessory' && (
            <button
              type="button"
              onClick={() => onToggleCompare(product)}
              className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition hover:border-[#FFCC00] ${
                isCompared ? 'bg-[#FFCC00] text-[#111317] border-[#FFCC00]' : ''
              }`}
              style={
                !isCompared
                  ? {
                      backgroundColor: 'color-mix(in srgb, var(--bg-surface) 88%, transparent)',
                      borderColor: 'var(--border-hairline)',
                    }
                  : undefined
              }
              aria-label={
                lang === 'ar' ? `مقارنة ${product.name}` : `Compare ${product.name}`
              }
            >
              <GitCompareArrows className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Content Area */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold opacity-70">
            <span>{product.brand}</span>
            <span aria-hidden="true">·</span>
            <span>{conditionLabel}</span>
            {product.batteryHealth && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{product.batteryHealth}%</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            className="mt-1 block text-start text-sm sm:text-base font-extrabold leading-snug hover:text-[#B58900] dark:hover:text-[#FFCC00] line-clamp-2"
          >
            {product.name}
          </button>

          <p className="mt-1.5 text-xs leading-relaxed opacity-75 line-clamp-2">{product.specs}</p>

          {product.colors && product.colors.length > 0 && (
            <div
              className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold"
              aria-label={lang === 'ar' ? 'الألوان المتوفرة' : 'Available colors'}
            >
              <span className="opacity-70">{lang === 'ar' ? 'الألوان:' : 'Colors:'}</span>
              <div className="flex items-center gap-1">
                {product.colors.slice(0, 5).map((col, idx) => (
                  <span
                    key={`${col.name}-${idx}`}
                    title={col.name}
                    className="inline-block h-3.5 w-3.5 rounded-full border border-black/20 dark:border-white/25 shadow-xs"
                    style={{ backgroundColor: col.hex || '#64748B' }}
                  />
                ))}
              </div>
              <span className="truncate max-w-[140px] opacity-85">
                {product.colors.map((c) => c.name).join(' · ')}
              </span>
            </div>
          )}

          {/* Tax & Installment Months Line */}
          <p
            className={`mt-2 text-[11px] font-bold ${
              product.hasTax
                ? 'text-amber-600 dark:text-[#FFCC00]'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {taxSummary}
          </p>
        </div>

        <div className="mt-3.5 pt-3 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
            {product.pricePrefix && (
              <span className="block text-[10px] font-semibold opacity-70">{product.pricePrefix}</span>
            )}
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-extrabold font-mono-num">
                {formatEGP(product.price, lang)}
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="text-xs line-through opacity-50 font-mono-num">
                  {formatEGP(product.originalPrice, lang)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onAddToCart(product)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition hover:opacity-90 active:scale-[0.98] whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--wageeh-gold, #FFCC00)',
              color: 'var(--wageeh-accent-fg, #111317)',
            }}
            aria-label={lang === 'ar' ? `أضف ${product.name} للسلة` : `Add ${product.name} to cart`}
          >
            <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
            <span>{lang === 'ar' ? 'أضف للسلة' : 'Add'}</span>
          </button>
        </div>
      </div>
    </article>
  );
};
