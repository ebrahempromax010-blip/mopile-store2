import React, { useState } from 'react';
import { Bell, Check, Radio, X } from 'lucide-react';
import type { Language, TickerNewsItem } from '../types/store';

interface LiveBrandTickerProps {
  items: TickerNewsItem[];
  lang: Language;
  reservedNewsIds: string[];
  onReserveAlert: (item: TickerNewsItem, phone?: string) => void;
}

export const LiveBrandTicker: React.FC<LiveBrandTickerProps> = ({
  items,
  lang,
  reservedNewsIds,
  onReserveAlert,
}) => {
  const [selectedNews, setSelectedNews] = useState<TickerNewsItem | null>(null);
  const [alertPhone, setAlertPhone] = useState('');

  if (items.length === 0) return null;

  const isReserved = (id: string) => reservedNewsIds.includes(id);

  return (
    <>
      <section
        aria-label={lang === 'ar' ? 'شريط أخبار السيرفرات العالمية' : 'Global Brand News Ticker'}
        className="border-b bg-[#111317] text-white"
        style={{ borderColor: 'rgba(255, 204, 0, 0.25)' }}
      >
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-2 sm:px-6">
          <div className="flex shrink-0 items-center gap-1.5 rounded-md bg-[#FFCC00] px-2 py-1 text-[11px] font-extrabold text-[#111317] whitespace-nowrap">
            <Radio className="h-3.5 w-3.5 shrink-0" />
            <span>{lang === 'ar' ? 'أخبار الشركات' : 'Brand Feed'}</span>
          </div>

          <div className="relative flex-1 overflow-hidden" dir="ltr">
            <div className="flex w-max items-center gap-6 animate-ticker-ltr">
              {[...items, ...items].map((item, idx) => (
                <button
                  key={`${item.id}-${idx}`}
                  type="button"
                  onClick={() => setSelectedNews(item)}
                  className="inline-flex items-center gap-2 text-xs text-slate-100 hover:text-[#FFCC00] transition whitespace-nowrap"
                >
                  <span className="font-bold text-[#FFCC00]">{item.brand}</span>
                  <span>·</span>
                  <span>{lang === 'ar' ? item.title : item.titleEn || item.title}</span>
                  {item.expectedPrice && (
                    <>
                      <span>·</span>
                      <span className="font-mono-num text-[#FFCC00]">{item.expectedPrice}</span>
                    </>
                  )}
                  <span className="underline decoration-[#FFCC00]/60 underline-offset-4 text-[11px] text-[#FFCC00]">
                    {isReserved(item.id)
                      ? lang === 'ar'
                        ? 'تم الحجز ✓'
                        : 'Alert Set ✓'
                      : lang === 'ar'
                        ? 'احجز إشعار فور التوفر'
                        : 'Notify Me'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {selectedNews && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#FFCC00]">{selectedNews.brand}</p>
                <h3 className="mt-1 text-base font-extrabold">
                  {lang === 'ar' ? selectedNews.title : selectedNews.titleEn || selectedNews.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/5"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed opacity-85">{selectedNews.specsSummary}</p>
            {selectedNews.expectedPrice && (
              <p className="mt-2 text-sm font-bold">
                {lang === 'ar' ? 'السعر المتوقع / الحالي: ' : 'Price: '}
                <span className="font-mono-num text-[#B58900] dark:text-[#FFCC00]">
                  {selectedNews.expectedPrice}
                </span>
              </p>
            )}

            {isReserved(selectedNews.id) ? (
              <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'تم تسجيل طلب الإشعار! ستصلك نقطة حمراء وتنبيه فور توفر هذا الموديل في وجيه ستور.'
                    : 'Alert reserved! We will notify you as soon as this model is in stock.'}
                </span>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onReserveAlert(selectedNews, alertPhone);
                  setAlertPhone('');
                }}
                className="mt-4 space-y-3"
              >
                <label className="block text-xs font-semibold opacity-80">
                  {lang === 'ar'
                    ? 'رقم الموبايل (اختياري للتنبيه عبر واتساب أو داخل التطبيق):'
                    : 'Phone number (optional for WhatsApp/in-app alert):'}
                  <input
                    type="tel"
                    value={alertPhone}
                    onChange={(e) => setAlertPhone(e.target.value)}
                    placeholder="010xxxxxxxx"
                    className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-[#FFCC00]"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  />
                </label>
                <button
                  type="submit"
                  className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FFCC00] px-4 py-2.5 text-sm font-extrabold text-[#111317] hover:bg-[#E6B800]"
                >
                  <Bell className="h-4 w-4" />
                  <span>
                    {lang === 'ar' ? 'احجز إشعار فور التوفر' : 'Reserve Availability Alert'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
