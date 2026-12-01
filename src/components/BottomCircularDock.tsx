import React, { useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Flame,
  Home,
  LayoutGrid,
  Percent,
  Settings,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react';
import type { BrandCategory, Language, SortByOption } from '../types/store';

interface BottomCircularDockProps {
  lang: Language;
  activeTab: 'home' | 'cart' | 'catalog' | 'accessories' | 'settings';
  selectedCategory: BrandCategory;
  sortBy: SortByOption;
  cartCount: number;
  unreadNotificationsCount: number;
  onGoHome: () => void;
  onOpenCart: () => void;
  onSelectCategory: (cat: BrandCategory) => void;
  onChangeSortBy: (sort: SortByOption) => void;
  onOpenSettings: () => void;
}

/** Custom SVG: Smartphone paired with Headphones ("تليفون بسماعة") for Accessories */
const PhoneHeadsetSvg: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Headphones arch wrapping around phone */}
    <path d="M5 14V11a9 9 0 0 1 18 0v3" />
    {/* Left & right ear cups */}
    <rect x="2.5" y="13" width="3.5" height="6.5" rx="1.6" />
    <rect x="22" y="13" width="3.5" height="6.5" rx="1.6" />
    {/* Central smartphone */}
    <rect x="9" y="8" width="10" height="16.5" rx="2.2" />
    <path d="M12.5 21.5h3" />
    <circle cx="14" cy="11.2" r="0.8" fill="currentColor" />
  </svg>
);

/** Custom SVG: Phone + Deals Tag ("فئات الموبايلات والعروض") */
const PhonesDealsSvg: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="6" y="4" width="12" height="20" rx="2.5" />
    <path d="M10.5 20.5h3" />
    <circle cx="20.5" cy="9.5" r="5" fill="var(--wageeh-gold, #FFCC00)" stroke="currentColor" />
    <path d="M18.7 11.3l3.6-3.6" stroke="#111317" strokeWidth="1.6" />
    <circle cx="19" cy="8" r="0.65" fill="#111317" stroke="none" />
    <circle cx="22" cy="11" r="0.65" fill="#111317" stroke="none" />
  </svg>
);

const PHONE_CATEGORIES: Array<{ key: BrandCategory; ar: string; en: string }> = [
  { key: 'deals', ar: 'العروض والباقات', en: 'Hot Deals' },
  { key: 'all', ar: 'كل الموبايلات', en: 'All Devices' },
  { key: 'Samsung', ar: 'سامسونج', en: 'Samsung' },
  { key: 'Apple', ar: 'أبل آيفون', en: 'Apple' },
  { key: 'Infinix', ar: 'إنفينيكس', en: 'Infinix' },
  { key: 'Xiaomi', ar: 'شاومي وريدمي', en: 'Xiaomi' },
  { key: 'OPPO', ar: 'أوبو', en: 'OPPO' },
  { key: 'Vivo', ar: 'فيفو', en: 'Vivo' },
  { key: 'used', ar: 'كسر زيرو ومستعمل', en: 'Pre-Owned' },
  { key: 'maintenance', ar: 'صيانة وسوفت وير', en: 'Maintenance' },
];

export const BottomCircularDock: React.FC<BottomCircularDockProps> = ({
  lang,
  activeTab,
  selectedCategory,
  sortBy,
  cartCount,
  unreadNotificationsCount,
  onGoHome,
  onOpenCart,
  onSelectCategory,
  onChangeSortBy,
  onOpenSettings,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);

  const handleChooseCategory = (cat: BrandCategory) => {
    onSelectCategory(cat);
    setSheetOpen(false);
    document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleChooseSort = (nextSort: SortByOption) => {
    onChangeSortBy(nextSort);
    setSheetOpen(false);
    document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      {/* Categories, Deals & Sort Sheet popped from Circle 3 */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 pb-24 backdrop-blur-xs"
          onClick={() => setSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'فئات الموبايلات والعروض والترتيب' : 'Categories, Deals & Sort'}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border p-4 sm:p-5 shadow-2xl space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                    color: 'var(--wageeh-accent-fg, #111317)',
                  }}
                >
                  <Percent className="h-4 w-4" />
                </span>
                <h2 className="text-sm sm:text-base font-extrabold">
                  {lang === 'ar' ? 'العروض، فئات الموبايلات والترتيب' : 'Deals, Categories & Sorting'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
                aria-label={lang === 'ar' ? 'إغلاق القائمة' : 'Close menu'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Sort Section */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold opacity-75">
                {lang === 'ar' ? 'ترتيب المنتجات حسب:' : 'Sort By:'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      key: 'newest',
                      ar: 'الأحدث وصولاً',
                      en: 'Newest First',
                      icon: <Sparkles className="h-3.5 w-3.5" />,
                    },
                    {
                      key: 'price-desc',
                      ar: 'السعر: من الأعلى للأقل',
                      en: 'Price: High to Low',
                      icon: <ArrowDownWideNarrow className="h-3.5 w-3.5" />,
                    },
                    {
                      key: 'price-asc',
                      ar: 'السعر: من الأقل للأعلى',
                      en: 'Price: Low to High',
                      icon: <ArrowUpNarrowWide className="h-3.5 w-3.5" />,
                    },
                    {
                      key: 'featured',
                      ar: 'الأكثر تميزاً',
                      en: 'Featured',
                      icon: <Flame className="h-3.5 w-3.5" />,
                    },
                  ] as const
                ).map((s) => {
                  const active = sortBy === s.key;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => handleChooseSort(s.key)}
                      className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        active ? 'shadow-sm' : 'hover:border-[#FFCC00]'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                              color: 'var(--wageeh-accent-fg, #111317)',
                              borderColor: 'var(--wageeh-gold, #FFCC00)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface-muted)',
                              borderColor: 'var(--border-hairline)',
                            }
                      }
                    >
                      {s.icon}
                      <span className="truncate">{lang === 'ar' ? s.ar : s.en}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Categories Grid */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold opacity-75">
                {lang === 'ar' ? 'اختر الفئة أو الماركة:' : 'Browse Categories:'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PHONE_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => handleChooseCategory(cat.key)}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition hover:border-[#FFCC00]"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                              color: 'var(--wageeh-accent-fg, #111317)',
                              borderColor: 'var(--wageeh-gold, #FFCC00)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface-muted)',
                              borderColor: 'var(--border-hairline)',
                            }
                      }
                    >
                      {cat.key === 'deals' ? (
                        <Percent className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <LayoutGrid className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      )}
                      <span>{lang === 'ar' ? cat.ar : cat.en}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Circular Bar: 4 Main Circles + Side Circular Accessories Hub */}
      <nav
        aria-label={lang === 'ar' ? 'شريط التنقل الدائري السفلي' : 'Bottom Circular Navigation'}
        className="fixed bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 sm:gap-3 px-2 max-w-[98vw]"
      >
        {/* Main 4 Circular Tabs */}
        <div
          className="flex items-center gap-1.5 sm:gap-3 rounded-full border px-2.5 py-1.5 shadow-2xl backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          {/* 1. Home */}
          <button
            type="button"
            onClick={() => {
              setSheetOpen(false);
              onGoHome();
            }}
            aria-label={lang === 'ar' ? 'الصفحة الرئيسية' : 'Home'}
            className="group flex flex-col items-center justify-center gap-0.5 rounded-full px-1.5 py-0.5 transition"
          >
            <span
              className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border transition group-hover:scale-105"
              style={
                activeTab === 'home'
                  ? {
                      backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                      color: 'var(--wageeh-accent-fg, #111317)',
                      borderColor: 'var(--wageeh-gold, #FFCC00)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-hairline)',
                    }
              }
            >
              <Home className="h-5 w-5" />
            </span>
            <span className="text-[10px] font-extrabold whitespace-nowrap">
              {lang === 'ar' ? 'الرئيسية' : 'Home'}
            </span>
          </button>

          {/* 2. Cart */}
          <button
            type="button"
            onClick={() => {
              setSheetOpen(false);
              onOpenCart();
            }}
            aria-label={lang === 'ar' ? 'سلة المشتريات السفلية' : 'Bottom Cart'}
            className="group flex flex-col items-center justify-center gap-0.5 rounded-full px-1.5 py-0.5 transition"
          >
            <span
              className="relative flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border transition group-hover:scale-105"
              style={
                activeTab === 'cart'
                  ? {
                      backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                      color: 'var(--wageeh-accent-fg, #111317)',
                      borderColor: 'var(--wageeh-gold, #FFCC00)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-hairline)',
                    }
              }
            >
              <ShoppingCart className="h-5 w-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -end-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#111317] px-1 text-[10px] font-bold text-[#FFCC00] ring-2 ring-[#FFCC00] font-mono-num">
                  {cartCount}
                </span>
              )}
            </span>
            <span className="text-[10px] font-extrabold whitespace-nowrap">
              {lang === 'ar' ? 'السلة' : 'Cart'}
            </span>
          </button>

          {/* 3. Deals, Mobile Categories & Sort */}
          <button
            type="button"
            onClick={() => setSheetOpen((prev) => !prev)}
            aria-label={lang === 'ar' ? 'العروض وفئات الموبايلات والترتيب' : 'Deals, Phones & Sort'}
            aria-expanded={sheetOpen}
            className="group flex flex-col items-center justify-center gap-0.5 rounded-full px-1.5 py-0.5 transition"
          >
            <span
              className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border transition group-hover:scale-105"
              style={
                sheetOpen || activeTab === 'catalog'
                  ? {
                      backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                      color: 'var(--wageeh-accent-fg, #111317)',
                      borderColor: 'var(--wageeh-gold, #FFCC00)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-hairline)',
                    }
              }
            >
              <PhonesDealsSvg className="h-5.5 w-5.5" />
            </span>
            <span className="text-[10px] font-extrabold whitespace-nowrap">
              {lang === 'ar' ? 'العروض والفئات' : 'Deals & Phones'}
            </span>
          </button>

          {/* 4. Settings (4th Circular Hub) */}
          <button
            type="button"
            onClick={() => {
              setSheetOpen(false);
              onOpenSettings();
            }}
            aria-label={lang === 'ar' ? 'الإعدادات السفلية' : 'Bottom Settings'}
            className="group flex flex-col items-center justify-center gap-0.5 rounded-full px-1.5 py-0.5 transition"
          >
            <span
              className="relative flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border transition group-hover:scale-105"
              style={
                activeTab === 'settings'
                  ? {
                      backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                      color: 'var(--wageeh-accent-fg, #111317)',
                      borderColor: 'var(--wageeh-gold, #FFCC00)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-hairline)',
                    }
              }
            >
              <Settings className="h-5 w-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white" />
              )}
            </span>
            <span className="text-[10px] font-extrabold whitespace-nowrap">
              {lang === 'ar' ? 'الإعدادات' : 'Settings'}
            </span>
          </button>
        </div>

        {/* Side Circular Hub: Accessories (Phone + Headphones SVG) */}
        <button
          type="button"
          onClick={() => {
            setSheetOpen(false);
            onSelectCategory('accessories');
            document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
          }}
          aria-label={lang === 'ar' ? 'الإكسسوارات' : 'Accessories'}
          className="group flex flex-col items-center justify-center gap-0.5 rounded-full border px-2.5 py-1.5 shadow-2xl backdrop-blur-md transition hover:scale-105"
          style={
            activeTab === 'accessories'
              ? {
                  backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                  color: 'var(--wageeh-accent-fg, #111317)',
                  borderColor: 'var(--wageeh-gold, #FFCC00)',
                }
              : {
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--wageeh-gold, #FFCC00)',
                  color: 'var(--text-primary)',
                }
          }
        >
          <span
            className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full"
            style={
              activeTab === 'accessories'
                ? { backgroundColor: 'rgba(0,0,0,0.12)' }
                : { backgroundColor: 'var(--bg-surface-muted)' }
            }
          >
            <PhoneHeadsetSvg className="h-6 w-6" />
          </span>
          <span className="text-[10px] font-extrabold whitespace-nowrap">
            {lang === 'ar' ? 'إكسسوارات' : 'Accessories'}
          </span>
        </button>
      </nav>
    </>
  );
};
