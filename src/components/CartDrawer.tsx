import React, { useState } from 'react';
import { Check, Copy, Minus, Plus, ShoppingBag, Trash2, MessageCircle, X } from 'lucide-react';
import type { CartItem, Language, Order, StoreSettings } from '../types/store';
import {
  buildOrderFromCheckout,
  formatEGP,
  formatWhatsAppOrderMessage,
  getWhatsAppUrl,
} from '../utils/storeLogic';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  lang: Language;
  settings: StoreSettings;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onOrderCreated: (order: Order) => Promise<void> | void;
  onClearCart: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  lang,
  settings,
  onUpdateQty,
  onRemoveItem,
  onOrderCreated,
  onClearCart,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout' | 'done'>('cart');
  const [customerName, setCustomerName] = useState('');
  const [governorate, setGovernorate] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lastSummaryText, setLastSummaryText] = useState('');
  const [lastTrackingCode, setLastTrackingCode] = useState('');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const total = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const handleCopySummary = async (summary?: string) => {
    const textToCopy =
      summary ||
      formatWhatsAppOrderMessage(
        items,
        {
          customerName: customerName || 'عميل وجيه ستور',
          governorate: governorate || '—',
          address: address || '—',
          phone: phone || '—',
          notes,
        },
        total,
        lastTrackingCode || 'WG-PREVIEW'
      );
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleConfirmCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !governorate.trim() || !address.trim() || !phone.trim()) {
      setErrorMsg(
        lang === 'ar'
          ? 'من فضلك أكمل الاسم والمحافظة والعنوان التفصيلي ورقم الهاتف.'
          : 'Please complete name, governorate, detailed address, and phone.'
      );
      return;
    }
    setErrorMsg('');

    const order = buildOrderFromCheckout(items, {
      customerName,
      governorate,
      address,
      phone,
      notes,
    });
    const message = formatWhatsAppOrderMessage(
      items,
      { customerName, governorate, address, phone, notes },
      order.total,
      order.trackingCode
    );

    setLastSummaryText(message);
    setLastTrackingCode(order.trackingCode);

    await onOrderCreated(order);
    onClearCart();
    setStep('done');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'سلة المشتريات' : 'Shopping Cart'}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-s shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#FFCC00]" />
            <h2 className="text-base font-extrabold">
              {lang === 'ar' ? 'سلة المشتريات' : 'Shopping Cart'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep('cart');
              onClose();
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl hover:bg-black/5"
            aria-label={lang === 'ar' ? 'إغلاق السلة' : 'Close cart'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {step === 'done' ? (
            <div className="space-y-4 py-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                <Check className="h-7 w-7" />
              </div>
              <h3 className="text-lg font-extrabold">
                {lang === 'ar' ? 'تم تسجيل طلبك وتجهيز رسالة واتساب!' : 'Order Saved & WhatsApp Ready!'}
              </h3>
              <p className="text-xs opacity-80">
                {lang === 'ar'
                  ? `رقم التتبع الخاص بك: ${lastTrackingCode}`
                  : `Your Tracking Code: ${lastTrackingCode}`}
              </p>
              <div className="flex flex-col gap-2 pt-2">
                <a
                  href={getWhatsAppUrl(settings.ordersWhatsApp, lastSummaryText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-extrabold text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{lang === 'ar' ? 'فتح واتساب الطلبات الآن' : 'Open Orders WhatsApp'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopySummary(lastSummaryText)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                  <span>
                    {copied
                      ? lang === 'ar'
                        ? 'تم نسخ ملخص الطلب'
                        : 'Order summary copied'
                      : lang === 'ar'
                        ? 'نسخ ملخص الطلب'
                        : 'Copy Order Summary'}
                  </span>
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <ShoppingBag className="mx-auto h-10 w-10 opacity-30" />
              <p className="text-sm font-bold opacity-75">
                {lang === 'ar' ? 'السلة فارغة حالياً' : 'Your cart is empty'}
              </p>
              <p className="text-xs opacity-60">
                {lang === 'ar'
                  ? 'تصفح الموبايلات والإكسسوارات وأضف ما يناسبك.'
                  : 'Browse phones and accessories to add items.'}
              </p>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.product.id}
                  className="flex items-start justify-between gap-3 rounded-xl border p-3.5"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold truncate">{item.product.name}</p>
                    <p className="mt-0.5 text-xs font-bold text-[#B58900] dark:text-[#FFCC00] font-mono-num">
                      {formatEGP(item.product.price * item.quantity, lang)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.product.id, -1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border"
                      style={{ borderColor: 'var(--border-hairline)' }}
                      aria-label={lang === 'ar' ? 'إنقاص الكمية' : 'Decrease quantity'}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-extrabold font-mono-num">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.product.id, 1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border"
                      style={{ borderColor: 'var(--border-hairline)' }}
                      aria-label={lang === 'ar' ? 'زيادة الكمية' : 'Increase quantity'}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10"
                      aria-label={lang === 'ar' ? `حذف ${item.product.name}` : `Remove ${item.product.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleConfirmCheckout} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">
                  {lang === 'ar' ? 'الاسم بالكامل *' : 'Full Name *'}
                </label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: محمد أحمد علي' : 'Full Name'}
                  className="h-10 w-full rounded-xl border px-3 text-sm"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {lang === 'ar' ? 'المحافظة / مكان التوصيل *' : 'Governorate / Area *'}
                </label>
                <input
                  required
                  value={governorate}
                  onChange={(e) => setGovernorate(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: القاهرة - مدينة نصر' : 'Cairo - Nasr City'}
                  className="h-10 w-full rounded-xl border px-3 text-sm"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {lang === 'ar' ? 'العنوان التفصيلي *' : 'Detailed Address *'}
                </label>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={lang === 'ar' ? 'الشارع، رقم العمارة، الدور، الشقة' : 'Street, Building, Apt'}
                  className="h-10 w-full rounded-xl border px-3 text-sm"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {lang === 'ar' ? 'رقم الهاتف *' : 'Phone Number *'}
                </label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010xxxxxxxx"
                  className="h-10 w-full rounded-xl border px-3 text-sm font-mono-num"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {lang === 'ar' ? 'ملاحظات إضافية (اختياري)' : 'Additional Notes (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: استلام من الفرع / هدية عيد ميلاد / اللون المفضل'
                      : 'Pickup at store / Gift / Preferred color'
                  }
                  className="w-full rounded-xl border p-3 text-sm"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => handleCopySummary()}
                className="inline-flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                <span>
                  {copied
                    ? lang === 'ar'
                      ? 'تم نسخ ملخص الطلب'
                      : 'Summary Copied'
                    : lang === 'ar'
                      ? 'نسخ ملخص الطلب بنص منسق'
                      : 'Copy Formatted Order Summary'}
                </span>
              </button>

              {errorMsg && <p className="text-xs font-bold text-red-500">{errorMsg}</p>}
            </form>
          )}
        </div>

        {/* Footer CTA */}
        {items.length > 0 && step !== 'done' && (
          <div
            className="border-t p-5 space-y-3"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between text-sm font-extrabold">
              <span>{lang === 'ar' ? 'الإجمالي:' : 'Total:'}</span>
              <span className="text-lg text-[#B58900] dark:text-[#FFCC00] font-mono-num">
                {formatEGP(total, lang)}
              </span>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full min-h-[48px] rounded-xl bg-[#FFCC00] px-4 py-3 text-sm font-extrabold text-[#111317] hover:bg-[#E6B800]"
              >
                {lang === 'ar' ? 'إتمام الشراء' : 'Proceed to Checkout'}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="min-h-[46px] rounded-xl border px-4 py-2 text-xs font-bold"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  {lang === 'ar' ? 'رجوع' : 'Back'}
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  className="flex-1 min-h-[46px] rounded-xl bg-[#25D366] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#20BD5A]"
                >
                  {lang === 'ar' ? 'تأكيد وإرسال عبر واتساب' : 'Confirm & Send via WhatsApp'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
