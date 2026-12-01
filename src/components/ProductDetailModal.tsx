import React, { useState } from 'react';
import {
  Calculator,
  Check,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  X,
} from 'lucide-react';
import type { Language, Product } from '../types/store';
import { calculateInstallment, formatEGP, getTaxBadgeSummary } from '../utils/storeLogic';
import { OFFICIAL_LOGO_URL } from '../data/defaultCatalog';

interface ProductDetailModalProps {
  product: Product | null;
  lang: Language;
  onClose: () => void;
  onAddToCart: (product: Product) => void;
  logoUrl?: string;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  lang,
  onClose,
  onAddToCart,
  logoUrl,
}) => {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [downPct, setDownPct] = useState(20);
  const [months, setMonths] = useState<6 | 12 | 18 | 24>(12);
  const [sharedCopied, setSharedCopied] = useState(false);

  React.useEffect(() => {
    setSelectedImageIdx(0);
    setSelectedColorIdx(0);
  }, [product?.id]);

  if (!product) return null;

  const images = product.images && product.images.length > 0 ? product.images : [];
  const activeImg = images[selectedImageIdx] || images[0];
  const productColors = product.colors && product.colors.length > 0 ? product.colors : [];
  const activeColor = productColors[selectedColorIdx] || productColors[0];
  const installment = calculateInstallment(product.price, downPct, months);

  const handleShare = async () => {
    const text = `${product.name} — ${formatEGP(product.price, 'ar')}\n${product.specs}\n${getTaxBadgeSummary(
      product,
      'ar'
    )}\nوجيه ستور - وجيه لخدمات المحمول`;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, text, url: window.location.href });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setSharedCopied(true);
        setTimeout(() => setSharedCopied(false), 2000);
      }
    } catch {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setSharedCopied(true);
        setTimeout(() => setSharedCopied(false), 2000);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div
        className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Top Modal Header */}
        <div
          className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b px-5 py-3.5 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <span className="text-xs font-bold opacity-75">
            {product.brand} · {product.condition === 'kasr-zero' ? 'كسر زيرو' : product.condition === 'new' ? 'جديد' : product.category}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold hover:border-[#FFCC00]"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              {sharedCopied ? <Check className="h-4 w-4 text-emerald-500" /> : <Share2 className="h-4 w-4" />}
              <span>
                {sharedCopied
                  ? lang === 'ar'
                    ? 'تم النسخ'
                    : 'Copied'
                  : lang === 'ar'
                    ? 'مشاركة سريعة'
                    : 'Share'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl hover:bg-black/5"
              aria-label={lang === 'ar' ? 'إغلاق التفاصيل' : 'Close details'}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 p-5 md:grid-cols-2">
          {/* Left Column: Gallery + Product Video */}
          <div className="space-y-3">
            <div
              className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <img
                src={logoUrl || OFFICIAL_LOGO_URL}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 m-auto h-36 w-36 rounded-full object-cover opacity-[0.12]"
              />
              {activeImg ? (
                <img
                  src={activeImg}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="relative h-full w-full object-contain p-4"
                />
              ) : (
                <div className="relative flex flex-col items-center gap-2 text-center p-6">
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#111317] text-[#FFCC00] ring-2 ring-[#FFCC00]">
                    <Smartphone className="h-10 w-10" />
                  </div>
                  <p className="text-sm font-extrabold">{product.name}</p>
                  <p className="text-xs opacity-70">{product.brand}</p>
                </div>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 p-1 ${
                      selectedImageIdx === idx ? 'border-[#FFCC00]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img src={img} alt="" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}

            {product.videoUrl && (
              <div className="overflow-hidden rounded-2xl border bg-black" style={{ borderColor: 'var(--border-hairline)' }}>
                <video
                  src={product.videoUrl}
                  controls
                  playsInline
                  className="w-full max-h-56 object-cover"
                />
              </div>
            )}
          </div>

          {/* Right Column: Summary + Tax & Months + Installment Calculator */}
          <div className="space-y-4">
            <div>
              <h2 id="pdp-title" className="text-xl font-extrabold sm:text-2xl text-balance">
                {product.name}
              </h2>
              <div className="mt-2 flex items-baseline gap-2.5">
                {product.pricePrefix && (
                  <span className="text-xs font-bold opacity-75">{product.pricePrefix}</span>
                )}
                <span className="text-2xl font-extrabold text-[#B58900] dark:text-[#FFCC00] font-mono-num">
                  {formatEGP(product.price, lang)}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <span className="text-sm line-through opacity-50 font-mono-num">
                    {formatEGP(product.originalPrice, lang)}
                  </span>
                )}
              </div>
            </div>

            {/* Available Colors Section */}
            {productColors.length > 0 && (
              <div
                className="rounded-xl border p-3.5 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold">
                    {lang === 'ar' ? 'الألوان المتوفرة:' : 'Available Colors:'}
                  </span>
                  {activeColor && (
                    <span className="font-bold text-[#B58900] dark:text-[#FFCC00]">
                      {activeColor.name}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {productColors.map((col, idx) => {
                    const isSelected = idx === selectedColorIdx || (selectedColorIdx >= productColors.length && idx === 0);
                    return (
                      <button
                        key={`${col.name}-${idx}`}
                        type="button"
                        onClick={() => setSelectedColorIdx(idx)}
                        className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                          isSelected
                            ? 'border-[#FFCC00] ring-1 ring-[#FFCC00]'
                            : 'hover:border-[#FFCC00]/60'
                        }`}
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: isSelected ? '#FFCC00' : 'var(--border-hairline)',
                        }}
                      >
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-black/20 dark:border-white/25"
                          style={{ backgroundColor: col.hex || '#64748B' }}
                        />
                        <span>{col.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Specs Card */}
            <div
              className="rounded-xl border p-3.5 space-y-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p className="font-bold text-sm">{product.specs}</p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                {product.screen && (
                  <div>
                    <span className="opacity-65">{lang === 'ar' ? 'الشاشة: ' : 'Display: '}</span>
                    <span className="font-bold">{product.screen}</span>
                  </div>
                )}
                {product.processor && (
                  <div>
                    <span className="opacity-65">{lang === 'ar' ? 'المعالج: ' : 'CPU: '}</span>
                    <span className="font-bold">{product.processor}</span>
                  </div>
                )}
                {product.ram && (
                  <div>
                    <span className="opacity-65">{lang === 'ar' ? 'الرام: ' : 'RAM: '}</span>
                    <span className="font-bold font-mono-num">{product.ram}</span>
                  </div>
                )}
                {product.storage && (
                  <div>
                    <span className="opacity-65">{lang === 'ar' ? 'المساحة: ' : 'Storage: '}</span>
                    <span className="font-bold font-mono-num">{product.storage}</span>
                  </div>
                )}
                {product.camera && (
                  <div>
                    <span className="opacity-65">{lang === 'ar' ? 'الكاميرا: ' : 'Camera: '}</span>
                    <span className="font-bold">{product.camera}</span>
                  </div>
                )}
                {product.battery && (
                  <div>
                    <span className="opacity-65">{lang === 'ar' ? 'البطارية: ' : 'Battery: '}</span>
                    <span className="font-bold">{product.battery}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Part 9: Tax & Installment Months Summary Card */}
            <div
              className="rounded-xl border p-3.5"
              style={{
                borderColor: product.hasTax ? 'rgba(245, 158, 11, 0.45)' : 'rgba(16, 185, 129, 0.35)',
                backgroundColor: product.hasTax
                  ? 'rgba(245, 158, 11, 0.08)'
                  : 'rgba(16, 185, 129, 0.08)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{lang === 'ar' ? 'موقف الضريبة والجمارك المسجل:' : 'Registered Tax Status:'}</span>
              </div>
              <p className="mt-1.5 text-sm font-bold">{getTaxBadgeSummary(product, lang)}</p>
              {product.hasTax && (
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-90">
                  <span>
                    {lang === 'ar' ? 'قيمة الضريبة: ' : 'Tax Amount: '}
                    <strong>{product.taxAmount || 'محددة'}</strong>
                  </span>
                  <span>
                    {lang === 'ar' ? 'عدد الشهور / السداد: ' : 'Months: '}
                    <strong>{product.taxInstallmentMonths || 'غير محدد'}</strong>
                  </span>
                </div>
              )}
              {product.taxNotes && (
                <p className="mt-1 text-xs opacity-80">{product.taxNotes}</p>
              )}
            </div>

            {/* Built-in Installment Calculator */}
            {product.condition !== 'service' && (
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Calculator className="h-4 w-4 text-[#FFCC00]" />
                    {lang === 'ar' ? 'حاسبة التقسيط التقريبية' : 'Installment Estimator'}
                  </span>
                  <span className="text-xs font-bold font-mono-num">
                    {lang === 'ar' ? `مقدم ${downPct}%` : `${downPct}% Down`}
                  </span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={70}
                  step={5}
                  value={downPct}
                  onChange={(e) => setDownPct(Number(e.target.value))}
                  aria-label={lang === 'ar' ? 'نسبة المقدم' : 'Down payment percentage'}
                  className="w-full accent-[#FFCC00]"
                />

                <div className="grid grid-cols-4 gap-1.5">
                  {([6, 12, 18, 24] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMonths(m)}
                      className={`rounded-lg py-1.5 text-xs font-bold transition ${
                        months === m ? 'bg-[#FFCC00] text-[#111317]' : 'border'
                      }`}
                      style={months !== m ? { borderColor: 'var(--border-hairline)' } : undefined}
                    >
                      {m} {lang === 'ar' ? 'شهر' : 'mo'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <span>
                    {lang === 'ar' ? 'المقدم: ' : 'Down: '}
                    <strong className="font-mono-num">{formatEGP(installment.downPayment, lang)}</strong>
                  </span>
                  <span>
                    {lang === 'ar' ? 'القسط الشهري: ' : 'Monthly: '}
                    <strong className="text-sm font-extrabold text-[#B58900] dark:text-[#FFCC00] font-mono-num">
                      {formatEGP(installment.monthlyPayment, lang)}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onAddToCart(product);
                onClose();
              }}
              className="inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#FFCC00] px-5 py-3 text-sm font-extrabold text-[#111317] shadow-sm transition hover:bg-[#E6B800]"
            >
              <ShoppingCart className="h-4.5 w-4.5" />
              <span>{lang === 'ar' ? 'أضف للسلة الآن' : 'Add to Cart Now'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
