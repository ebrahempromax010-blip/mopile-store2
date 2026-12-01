import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Compass,
  GitCompareArrows,
  Heart,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  X,
} from 'lucide-react';
import type { Language, Order, Product, StoreSettings } from '../types/store';
import { calculateInstallment, formatEGP, getTaxBadgeSummary, getWhatsAppUrl } from '../utils/storeLogic';

export type SmartToolKey =
  | 'compare'
  | 'installments'
  | 'trade-in'
  | 'advisor'
  | 'tracker'
  | 'codes'
  | 'wishlist';

interface SmartToolsModalProps {
  isOpen: boolean;
  initialTool: SmartToolKey;
  onClose: () => void;
  products: Product[];
  compareList: Product[];
  wishlistIds: string[];
  orders: Order[];
  settings: StoreSettings;
  lang: Language;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (id: string) => void;
}

export const SmartToolsModal: React.FC<SmartToolsModalProps> = ({
  isOpen,
  initialTool,
  onClose,
  products,
  compareList,
  wishlistIds,
  orders,
  settings,
  lang,
  onAddToCart,
  onToggleWishlist,
}) => {
  const [activeTool, setActiveTool] = useState<SmartToolKey>(initialTool);
  const phonesOnly = useMemo(
    () => products.filter((p) => p.condition !== 'service' && p.condition !== 'accessory'),
    [products]
  );

  // Compare state
  const [phoneAId, setPhoneAId] = useState<string>(compareList[0]?.id || phonesOnly[0]?.id || '');
  const [phoneBId, setPhoneBId] = useState<string>(
    compareList[1]?.id || phonesOnly[15]?.id || phonesOnly[1]?.id || ''
  );

  // Installment calculator state
  const [calcProductId, setCalcProductId] = useState<string>(phonesOnly[0]?.id || '');
  const [calcDownPct, setCalcDownPct] = useState(20);
  const [calcMonths, setCalcMonths] = useState<6 | 12 | 18 | 24>(12);

  // Trade-in state
  const [tradeModel, setTradeModel] = useState('');
  const [tradeStorage, setTradeStorage] = useState('128GB');
  const [tradeBattery, setTradeBattery] = useState('90%');
  const [tradeCondition, setTradeCondition] = useState('ممتازة بدون خدوش');
  const [tradeTarget, setTradeTarget] = useState('');

  // 3-step Buying Advisor state
  const [advStep, setAdvStep] = useState<1 | 2 | 3 | 4>(1);
  const [advBudget, setAdvBudget] = useState<number>(20000);
  const [advPriority, setAdvPriority] = useState<'gaming' | 'camera' | 'battery' | 'daily'>('daily');
  const [advBrand, setAdvBrand] = useState<string>('any');

  // Order Tracker state
  const [trackQuery, setTrackQuery] = useState('');

  React.useEffect(() => {
    setActiveTool(initialTool);
  }, [initialTool]);

  React.useEffect(() => {
    if (compareList[0]) setPhoneAId(compareList[0].id);
    if (compareList[1]) setPhoneBId(compareList[1].id);
  }, [compareList]);

  if (!isOpen) return null;

  const phoneA = phonesOnly.find((p) => p.id === phoneAId) || phonesOnly[0];
  const phoneB = phonesOnly.find((p) => p.id === phoneBId) || phonesOnly[1];
  const calcProduct = phonesOnly.find((p) => p.id === calcProductId) || phonesOnly[0];
  const calcRes = calculateInstallment(calcProduct?.price || 0, calcDownPct, calcMonths);

  const advisorMatches = (() => {
    let pool = phonesOnly.filter((p) => p.price <= advBudget * 1.15);
    if (advBrand !== 'any') {
      const brandPool = pool.filter((p) => p.brand === advBrand);
      if (brandPool.length > 0) pool = brandPool;
    }
    if (advPriority === 'gaming') {
      pool.sort((a, b) => {
        const aScore = /120|144|elite|gen 3|8200|8300|9300|9400/i.test(a.specs) ? 1 : 0;
        const bScore = /120|144|elite|gen 3|8200|8300|9300|9400/i.test(b.specs) ? 1 : 0;
        return bScore - aScore || Math.abs(a.price - advBudget) - Math.abs(b.price - advBudget);
      });
    } else if (advPriority === 'camera') {
      pool.sort((a, b) => {
        const aScore = /200mp|ois|leica|zeiss|hasselblad|48mp/i.test(a.specs) ? 1 : 0;
        const bScore = /200mp|ois|leica|zeiss|hasselblad|48mp/i.test(b.specs) ? 1 : 0;
        return bScore - aScore || Math.abs(a.price - advBudget) - Math.abs(b.price - advBudget);
      });
    } else {
      pool.sort((a, b) => Math.abs(a.price - advBudget) - Math.abs(b.price - advBudget));
    }
    return pool.slice(0, 3);
  })();

  const trackedOrders = trackQuery.trim()
    ? orders.filter(
        (o) =>
          o.phone.includes(trackQuery.trim()) ||
          o.trackingCode.toLowerCase().includes(trackQuery.trim().toLowerCase())
      )
    : orders.slice(0, 5);

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));

  const toolsMenu: Array<{ key: SmartToolKey; ar: string; en: string; icon: React.ReactNode }> = [
    { key: 'compare', ar: 'مقارنة هاتفين', en: 'Compare', icon: <GitCompareArrows className="h-4 w-4" /> },
    { key: 'installments', ar: 'حاسبة التقسيط', en: 'Installments', icon: <Calculator className="h-4 w-4" /> },
    { key: 'trade-in', ar: 'استبدل جهازك', en: 'Trade-In', icon: <RefreshCw className="h-4 w-4" /> },
    { key: 'advisor', ar: 'مستشار الشراء', en: 'Advisor', icon: <Compass className="h-4 w-4" /> },
    { key: 'tracker', ar: 'تتبع الطلبات', en: 'Track Order', icon: <PackageSearch className="h-4 w-4" /> },
    { key: 'codes', ar: 'الأكواد والضمان', en: 'Check Codes', icon: <ShieldCheck className="h-4 w-4" /> },
    { key: 'wishlist', ar: `المفضلة (${wishlistedProducts.length})`, en: `Wishlist (${wishlistedProducts.length})`, icon: <Heart className="h-4 w-4" /> },
  ];

  const handleSendTradeIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tradeModel.trim()) return;
    const msg = `مرحباً وجيه ستور، أريد تقييم واستبدال جهازي القديم:\n• الموديل: ${tradeModel}\n• المساحة: ${tradeStorage}\n• صحة البطارية: ${tradeBattery}\n• الحالة: ${tradeCondition}${
      tradeTarget ? `\n• الجهاز المطلوب: ${tradeTarget}` : ''
    }`;
    window.location.href = getWhatsAppUrl(settings.generalWhatsApp, msg);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'أدوات وجيه الذكية' : 'Wageeh Smart Tools'}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <h2 className="text-base sm:text-lg font-extrabold">
            {lang === 'ar' ? 'أدوات وجيه الذكية' : 'Wageeh Smart Tools'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl hover:bg-black/5"
            aria-label={lang === 'ar' ? 'إغلاق الأدوات' : 'Close tools'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tool Selector Tabs */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto border-b px-4 py-2.5 no-scrollbar"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {toolsMenu.map((t) => {
            const active = activeTool === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTool(t.key)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                  active ? 'bg-[#FFCC00] text-[#111317] shadow-sm' : 'hover:bg-black/5'
                }`}
              >
                {t.icon}
                <span>{lang === 'ar' ? t.ar : t.en}</span>
              </button>
            );
          })}
        </div>

        {/* Tool Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* 1. COMPARE 2 PHONES */}
          {activeTool === 'compare' && phoneA && phoneB && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold mb-1 opacity-75">
                    {lang === 'ar' ? 'الهاتف الأول' : 'First Phone'}
                  </label>
                  <select
                    value={phoneA.id}
                    onChange={(e) => setPhoneAId(e.target.value)}
                    className="h-10 w-full rounded-xl border px-3 text-sm font-bold"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    {phonesOnly.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatEGP(p.price, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1 opacity-75">
                    {lang === 'ar' ? 'الهاتف الثاني' : 'Second Phone'}
                  </label>
                  <select
                    value={phoneB.id}
                    onChange={(e) => setPhoneBId(e.target.value)}
                    className="h-10 w-full rounded-xl border px-3 text-sm font-bold"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    {phonesOnly.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatEGP(p.price, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                      <th className="p-3 text-start font-extrabold">{lang === 'ar' ? 'المواصفة' : 'Spec'}</th>
                      <th className="p-3 text-start font-extrabold">{phoneA.name}</th>
                      <th className="p-3 text-start font-extrabold">{phoneB.name}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                    <tr>
                      <td className="p-3 font-bold opacity-75">{lang === 'ar' ? 'السعر' : 'Price'}</td>
                      <td className="p-3 font-extrabold font-mono-num text-[#B58900] dark:text-[#FFCC00]">
                        {formatEGP(phoneA.price, lang)}
                      </td>
                      <td className="p-3 font-extrabold font-mono-num text-[#B58900] dark:text-[#FFCC00]">
                        {formatEGP(phoneB.price, lang)}
                      </td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold opacity-75">{lang === 'ar' ? 'الشاشة' : 'Screen'}</td>
                      <td className="p-3">{phoneA.screen || phoneA.specs}</td>
                      <td className="p-3">{phoneB.screen || phoneB.specs}</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold opacity-75">{lang === 'ar' ? 'المعالج' : 'Processor'}</td>
                      <td className="p-3">{phoneA.processor || '—'}</td>
                      <td className="p-3">{phoneB.processor || '—'}</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold opacity-75">{lang === 'ar' ? 'الرام / المساحة' : 'RAM / Storage'}</td>
                      <td className="p-3 font-mono-num">
                        {phoneA.ram || '—'} / {phoneA.storage || '—'}
                      </td>
                      <td className="p-3 font-mono-num">
                        {phoneB.ram || '—'} / {phoneB.storage || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold opacity-75">{lang === 'ar' ? 'الكاميرا' : 'Camera'}</td>
                      <td className="p-3">{phoneA.camera || '—'}</td>
                      <td className="p-3">{phoneB.camera || '—'}</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold opacity-75">{lang === 'ar' ? 'البطارية' : 'Battery'}</td>
                      <td className="p-3">{phoneA.battery || '—'}</td>
                      <td className="p-3">{phoneB.battery || '—'}</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold opacity-75">{lang === 'ar' ? 'موقف الضريبة' : 'Tax Status'}</td>
                      <td className="p-3 font-bold">{getTaxBadgeSummary(phoneA, lang)}</td>
                      <td className="p-3 font-bold">{getTaxBadgeSummary(phoneB, lang)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2. INSTALLMENT CALCULATOR */}
          {activeTool === 'installments' && calcProduct && (
            <div className="space-y-4 max-w-xl mx-auto">
              <div>
                <label className="block text-xs font-bold mb-1.5 opacity-80">
                  {lang === 'ar' ? 'اختر الموبايل لحساب القسط' : 'Choose Phone'}
                </label>
                <select
                  value={calcProduct.id}
                  onChange={(e) => setCalcProductId(e.target.value)}
                  className="h-11 w-full rounded-xl border px-3 text-sm font-bold"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  {phonesOnly.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatEGP(p.price, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span>{lang === 'ar' ? 'نسبة المقدم' : 'Down Payment'}</span>
                  <span className="font-mono-num">{calcDownPct}% ({formatEGP(calcRes.downPayment, lang)})</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={70}
                  step={5}
                  value={calcDownPct}
                  onChange={(e) => setCalcDownPct(Number(e.target.value))}
                  className="w-full accent-[#FFCC00]"
                />
              </div>

              <div className="grid grid-cols-4 gap-2">
                {([6, 12, 18, 24] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCalcMonths(m)}
                    className={`min-h-[42px] rounded-xl text-xs font-extrabold ${
                      calcMonths === m ? 'bg-[#FFCC00] text-[#111317]' : 'border'
                    }`}
                    style={calcMonths !== m ? { borderColor: 'var(--border-hairline)' } : undefined}
                  >
                    {m} {lang === 'ar' ? 'شهر' : 'mo'}
                  </button>
                ))}
              </div>

              <div
                className="rounded-2xl border p-5 text-center space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <p className="text-xs font-bold opacity-75">
                  {lang === 'ar' ? 'القسط الشهري التقريبي' : 'Estimated Monthly Payment'}
                </p>
                <p className="text-3xl font-extrabold text-[#B58900] dark:text-[#FFCC00] font-mono-num">
                  {formatEGP(calcRes.monthlyPayment, lang)}
                </p>
                <p className="text-xs opacity-75">
                  {lang === 'ar'
                    ? `المبلغ المتبقي الممول: ${formatEGP(calcRes.principal, lang)} على ${calcMonths} شهر`
                    : `Financed: ${formatEGP(calcRes.principal, lang)} over ${calcMonths} months`}
                </p>
              </div>
            </div>
          )}

          {/* 3. TRADE-IN */}
          {activeTool === 'trade-in' && (
            <form onSubmit={handleSendTradeIn} className="space-y-3.5 max-w-xl mx-auto">
              <p className="text-xs opacity-80">
                {lang === 'ar'
                  ? 'اكتب مواصفات موبايلك القديم وهنبعتلك تقييمه فوراً على واتساب لحساب فرق البدل.'
                  : 'Enter your current phone details to get an instant trade-in quote via WhatsApp.'}
              </p>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {lang === 'ar' ? 'اسم وموديل جهازك القديم *' : 'Current Phone Model *'}
                </label>
                <input
                  required
                  value={tradeModel}
                  onChange={(e) => setTradeModel(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: iPhone 13 Pro' : 'e.g. iPhone 13 Pro'}
                  className="h-10 w-full rounded-xl border px-3 text-sm"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {lang === 'ar' ? 'المساحة' : 'Storage'}
                  </label>
                  <input
                    value={tradeStorage}
                    onChange={(e) => setTradeStorage(e.target.value)}
                    className="h-10 w-full rounded-xl border px-3 text-sm"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {lang === 'ar' ? 'نسبة البطارية' : 'Battery Health'}
                  </label>
                  <input
                    value={tradeBattery}
                    onChange={(e) => setTradeBattery(e.target.value)}
                    className="h-10 w-full rounded-xl border px-3 text-sm"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {lang === 'ar' ? 'حالة الجهاز والكرتونة' : 'Condition & Box'}
                </label>
                <input
                  value={tradeCondition}
                  onChange={(e) => setTradeCondition(e.target.value)}
                  className="h-10 w-full rounded-xl border px-3 text-sm"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {lang === 'ar' ? 'الموبايل الجديد اللي حابب تبدل ليه (اختياري)' : 'Target Phone (optional)'}
                </label>
                <input
                  value={tradeTarget}
                  onChange={(e) => setTradeTarget(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: iPhone 16 Pro Max' : 'e.g. iPhone 16 Pro Max'}
                  className="h-10 w-full rounded-xl border px-3 text-sm"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#FFCC00] px-4 py-2.5 text-sm font-extrabold text-[#111317] hover:bg-[#E6B800]"
              >
                {lang === 'ar' ? 'إرسال طلب التقييم عبر واتساب' : 'Send Trade-In Quote on WhatsApp'}
              </button>
            </form>
          )}

          {/* 4. 3-STEP BUYING ADVISOR */}
          {activeTool === 'advisor' && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div className="flex items-center justify-between text-xs font-bold opacity-75">
                <span>
                  {lang === 'ar'
                    ? advStep <= 3
                      ? `الخطوة ${advStep} من 3`
                      : 'أفضل الترشيحات ليك'
                    : advStep <= 3
                      ? `Step ${advStep} of 3`
                      : 'Top Recommendations'}
                </span>
                {advStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setAdvStep(1)}
                    className="underline text-[#B58900] dark:text-[#FFCC00]"
                  >
                    {lang === 'ar' ? 'إعادة الاختيار' : 'Start Over'}
                  </button>
                )}
              </div>

              {advStep === 1 && (
                <div className="space-y-3">
                  <h3 className="text-base font-extrabold">
                    {lang === 'ar' ? '1. ميزانيتك في حدود كام؟' : '1. What is your target budget?'}
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {[6500, 10000, 18000, 28000, 50000, 90000].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          setAdvBudget(b);
                          setAdvStep(2);
                        }}
                        className="min-h-[48px] rounded-xl border px-3 py-2 text-xs font-extrabold hover:border-[#FFCC00] font-mono-num"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-surface-muted)',
                        }}
                      >
                        {lang === 'ar' ? `حوالي ${formatEGP(b, 'ar')}` : `Around ${formatEGP(b, 'en')}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {advStep === 2 && (
                <div className="space-y-3">
                  <h3 className="text-base font-extrabold">
                    {lang === 'ar' ? '2. إيه أهم استخدام ليك؟' : '2. Primary usage?'}
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { k: 'gaming', ar: 'ألعاب وببجي وأداء عالي', en: 'Gaming & Performance' },
                        { k: 'camera', ar: 'تصوير احترافي وفيديو', en: 'Camera & Video' },
                        { k: 'battery', ar: 'بطارية ضخمة وشحن سريع', en: 'Battery & Fast Charge' },
                        { k: 'daily', ar: 'استخدام يومي وشغل متوازن', en: 'Balanced Daily Use' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        onClick={() => {
                          setAdvPriority(opt.k);
                          setAdvStep(3);
                        }}
                        className="min-h-[52px] rounded-xl border px-4 py-3 text-xs font-extrabold hover:border-[#FFCC00]"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-surface-muted)',
                        }}
                      >
                        {lang === 'ar' ? opt.ar : opt.en}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {advStep === 3 && (
                <div className="space-y-3">
                  <h3 className="text-base font-extrabold">
                    {lang === 'ar' ? '3. بتفضل شركة معينة؟' : '3. Preferred brand?'}
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      { k: 'any', ar: 'أي شركة مناسبة' },
                      { k: 'Samsung', ar: 'سامسونج' },
                      { k: 'Apple', ar: 'أبل آيفون' },
                      { k: 'Xiaomi', ar: 'شاومي' },
                      { k: 'OPPO', ar: 'أوبو' },
                      { k: 'Vivo', ar: 'فيفو' },
                      { k: 'Infinix', ar: 'إنفينيكس' },
                    ].map((b) => (
                      <button
                        key={b.k}
                        type="button"
                        onClick={() => {
                          setAdvBrand(b.k);
                          setAdvStep(4);
                        }}
                        className="min-h-[44px] rounded-xl border px-3 py-2 text-xs font-extrabold hover:border-[#FFCC00]"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-surface-muted)',
                        }}
                      >
                        {b.ar}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {advStep === 4 && (
                <div className="space-y-3">
                  <h3 className="text-base font-extrabold">
                    {lang === 'ar' ? 'أفضل الترشيحات ليك من مخزوننا:' : 'Top matches from our stock:'}
                  </h3>
                  {advisorMatches.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface-muted)',
                      }}
                    >
                      <div>
                        <p className="text-sm font-extrabold">{m.name}</p>
                        <p className="text-xs opacity-75">{m.specs}</p>
                        <p className="mt-1 text-xs font-bold text-[#B58900] dark:text-[#FFCC00] font-mono-num">
                          {formatEGP(m.price, lang)} · {getTaxBadgeSummary(m, lang)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddToCart(m)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#FFCC00] px-4 py-2 text-xs font-extrabold text-[#111317] shrink-0"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        <span>{lang === 'ar' ? 'أضف للسلة' : 'Add'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. ORDER & REPAIR TRACKER */}
          {activeTool === 'tracker' && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <label className="block text-xs font-bold mb-1.5">
                  {lang === 'ar' ? 'ابحث برقم الهاتف أو كود التتبع (WG-...)' : 'Search by Phone or Tracking Code'}
                </label>
                <input
                  type="text"
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  placeholder="010xxxxxxxx / WG-123456"
                  className="h-11 w-full rounded-xl border px-3 text-sm font-mono-num"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>

              {trackedOrders.length === 0 ? (
                <p className="text-xs opacity-75 py-6 text-center">
                  {lang === 'ar' ? 'لا توجد طلبات مسجلة مطابقة حالياً.' : 'No matching orders found.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {trackedOrders.map((o) => {
                    const statusMap: Record<Order['status'], string> = {
                      new: lang === 'ar' ? 'طلب جديد (قيد المراجعة)' : 'New (Pending Review)',
                      shipped: lang === 'ar' ? 'تم شحن الطلب / جاري التوصيل 🚚' : 'Shipped / Out for Delivery',
                      delivered: lang === 'ar' ? 'تم التوصيل والاستلام ✅' : 'Delivered ✅',
                      cancelled: lang === 'ar' ? 'ملغي' : 'Cancelled',
                    };
                    return (
                      <div
                        key={o.id}
                        className="rounded-xl border p-4 space-y-1.5"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-surface-muted)',
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold font-mono-num text-[#B58900] dark:text-[#FFCC00]">
                            {o.trackingCode}
                          </span>
                          <span className="text-xs font-extrabold">{statusMap[o.status]}</span>
                        </div>
                        <p className="text-xs font-bold">
                          {o.customerName} · {o.governorate}
                        </p>
                        <p className="text-xs opacity-75">
                          {o.items.map((i) => `${i.name} (×${i.quantity})`).join('، ')}
                        </p>
                        <p className="text-xs font-extrabold font-mono-num">
                          {lang === 'ar' ? 'الإجمالي: ' : 'Total: '}
                          {formatEGP(o.total, lang)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 6. SECRET DIAGNOSTIC CODES & WARRANTY CHECK */}
          {activeTool === 'codes' && (
            <div className="space-y-3 max-w-2xl mx-auto text-xs sm:text-sm">
              {[
                {
                  code: '*#06#',
                  titleAr: 'فحص رقم السيريال (IMEI) ومنظومة الضريبة "تليفوني"',
                  descAr: 'اطلب الكود من لوحة الاتصال لمطابقة رقم الـ IMEI مع الكرتونة والفاتورة، وللاستعلام عن موقف الضريبة على تطبيق تليفوني.',
                },
                {
                  code: '*#0*#',
                  titleAr: 'فحص الشاشة والألوان والتاتش لأجهزة سامسونج',
                  descAr: 'يفتح قائمة اختبار الألوان (Red/Green/Blue) وحساسية اللمس والسماعة والاهتزاز والحساسات.',
                },
                {
                  code: 'True Tone & Face ID',
                  titleAr: 'فحص شاشة الآيفون وكاميرا العمق الأصلية',
                  descAr: 'تأكد من وجود خيار True Tone في مركز التحكم وعمل Face ID بسلاسة لضمان عدم تغيير الشاشة.',
                },
                {
                  code: 'Battery Health %',
                  titleAr: 'فحص صحة البطارية للأجهزة المستعملة وكسر الزيرو',
                  descAr: 'في وجيه ستور نوضح نسبة البطارية الفعلية لكل جهاز مع فاتورة وضمان المحل.',
                },
              ].map((item) => (
                <div
                  key={item.code}
                  className="rounded-xl border p-4"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-extrabold">{item.titleAr}</h4>
                    <code className="rounded-md bg-[#111317] px-2 py-0.5 text-xs font-bold text-[#FFCC00] font-mono-num">
                      {item.code}
                    </code>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed opacity-80">{item.descAr}</p>
                </div>
              ))}
            </div>
          )}

          {/* 7. WISHLIST */}
          {activeTool === 'wishlist' && (
            <div className="space-y-3 max-w-2xl mx-auto">
              {wishlistedProducts.length === 0 ? (
                <p className="py-10 text-center text-sm opacity-75">
                  {lang === 'ar'
                    ? 'قائمة المفضلة فارغة حالياً. اضغط على القلب في أي منتج لحفظه هنا!'
                    : 'Your wishlist is empty. Tap the heart icon on any product!'}
                </p>
              ) : (
                wishlistedProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    <div>
                      <p className="text-sm font-extrabold">{p.name}</p>
                      <p className="text-xs font-bold text-[#B58900] dark:text-[#FFCC00] font-mono-num">
                        {formatEGP(p.price, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onAddToCart(p)}
                        className="rounded-xl bg-[#FFCC00] px-3 py-1.5 text-xs font-extrabold text-[#111317]"
                      >
                        {lang === 'ar' ? 'أضف للسلة' : 'Add to Cart'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleWishlist(p.id)}
                        className="rounded-xl border px-3 py-1.5 text-xs font-bold text-red-500"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {lang === 'ar' ? 'إزالة' : 'Remove'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
