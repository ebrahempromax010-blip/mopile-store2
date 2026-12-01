import React, { useState } from 'react';
import { Download, Globe, Search, Settings, Smartphone, X, Share } from 'lucide-react';
import type { Language, StoreSettings } from '../types/store';
import { usePWAInstall } from '../utils/pwa';
import { OFFICIAL_LOGO_URL } from '../data/defaultCatalog';

interface HeaderProps {
  lang: Language;
  onToggleLang: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  settings: StoreSettings;
  unreadNotificationsCount: number;
  onOpenUserSettings: () => void;
  onGoHome: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  onToggleLang,
  searchQuery,
  onSearchChange,
  settings,
  unreadNotificationsCount,
  onOpenUserSettings,
  onGoHome,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [installFeedback, setInstallFeedback] = useState('');

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setShowInstallModal(true);
    } else {
      setShowInstallModal(true);
    }
  };

  const brandName = lang === 'ar' ? settings.storeName : settings.storeNameEn;

  return (
    <>
      <header
        className="sticky top-0 z-40 border-b backdrop-blur-md transition-colors"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="mx-auto max-w-7xl px-3 sm:px-6">
          {/* Row 1: Brand + Compact Actions */}
          <div className="flex h-14 items-center justify-between gap-3">
            <button
              type="button"
              onClick={onGoHome}
              className="flex min-h-[44px] items-center gap-2.5 text-start focus-visible:outline-2 focus-visible:outline-[#FFCC00]"
              aria-label={brandName}
            >
              <img
                src={settings.logoUrl || OFFICIAL_LOGO_URL}
                alt="شعار وجيه لخدمات المحمول"
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-[#FFCC00]"
              />
              <span className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                <span className="sm:hidden">{lang === 'ar' ? 'وجيه ستور' : 'Wageeh'}</span>
                <span className="hidden sm:inline">{brandName}</span>
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition hover:opacity-90 whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--wageeh-gold, #FFCC00)',
                    color: 'var(--wageeh-accent-fg, #111317)',
                  }}
                  aria-label={lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'}
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span className="sm:hidden">{lang === 'ar' ? 'تثبيت' : 'Install'}</span>
                  <span className="hidden sm:inline">
                    {lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleLang}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 hover:border-[#FFCC00]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
                aria-label={lang === 'ar' ? 'تغيير اللغة إلى الإنجليزية' : 'Switch to Arabic'}
              >
                <Globe className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenUserSettings}
                className="relative inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border transition hover:border-[#FFCC00]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
                aria-label={lang === 'ar' ? 'إعدادات المظهر والإشعارات' : 'Settings & Notifications'}
              >
                <Settings className="h-4.5 w-4.5" />
                {unreadNotificationsCount > 0 && (
                  <span
                    data-testid="settings-unread-dot"
                    className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white"
                    title={
                      lang === 'ar'
                        ? `${unreadNotificationsCount} إشعار جديد`
                        : `${unreadNotificationsCount} unread alerts`
                    }
                  />
                )}
              </button>
            </div>
          </div>

          {/* Row 2: Smart Search Bar */}
          <div className="pb-2.5">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute start-3 h-4 w-4 opacity-55"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'ابحث بالاسم، الماركة، المعالج، الرام، أو السعر (مثال: S25 Ultra أو 256GB)...'
                    : 'Search by model, brand, CPU, RAM, or price...'
                }
                aria-label={lang === 'ar' ? 'البحث الذكي عن المنتجات' : 'Smart product search'}
                className="h-10 w-full rounded-xl border ps-9 pe-9 text-sm outline-none transition focus:border-[#FFCC00]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-primary)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute end-2 inline-flex h-7 w-7 items-center justify-center rounded-md opacity-70 hover:opacity-100"
                  aria-label={lang === 'ar' ? 'مسح البحث' : 'Clear search'}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* PWA Install Guide Modal (Android & iOS Safari visual guide) */}
      {showInstallModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-modal-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={settings.logoUrl || OFFICIAL_LOGO_URL}
                  alt="Wageeh App Icon"
                  className="h-12 w-12 rounded-xl object-cover ring-2 ring-[#FFCC00]"
                />
                <div>
                  <h3 id="pwa-modal-title" className="text-base font-extrabold">
                    {lang === 'ar' ? 'تثبيت تطبيق وجيه ستور' : 'Install Wageeh Store App'}
                  </h3>
                  <p className="text-xs opacity-75">
                    {lang === 'ar'
                      ? 'أيقونة رسمية على شاشتك الرئيسية وتصفح فائق السرعة'
                      : 'Add official icon to your home screen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/5"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm">
              {isIOS ? (
                <div
                  className="rounded-xl border p-4 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <p className="font-bold flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[#FFCC00]" />
                    {lang === 'ar'
                      ? 'خطوات التثبيت على الآيفون (Safari):'
                      : 'Install steps on iPhone (Safari):'}
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed opacity-90">
                    <li>
                      {lang === 'ar'
                        ? 'اضغط على أيقونة المشاركة (Share) في شريط متصفح Safari بالأسفل.'
                        : 'Tap the Share icon at the bottom of Safari.'}
                    </li>
                    <li>
                      {lang === 'ar'
                        ? 'مرر للأسفل واختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).'
                        : 'Scroll down and tap "Add to Home Screen".'}
                    </li>
                    <li>
                      {lang === 'ar'
                        ? 'اضغط "إضافة" (Add) وسيظهر لوجو وجيه ستور كتطبيق مستقل.'
                        : 'Tap "Add" to install Wageeh Store as a standalone app.'}
                    </li>
                  </ol>
                </div>
              ) : (
                <div
                  className="rounded-xl border p-4 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <p className="font-bold flex items-center gap-2">
                    <Share className="h-4 w-4 text-[#FFCC00]" />
                    {lang === 'ar'
                      ? 'التثبيت المباشر على أندرويد والكمبيوتر:'
                      : 'Install on Android & Desktop:'}
                  </p>
                  <p className="text-xs leading-relaxed opacity-85">
                    {lang === 'ar'
                      ? 'افتح قائمة المتصفح (⋮) في أعلى الشاشة واختر "تثبيت التطبيق" (Install App) أو "الإضافة إلى الشاشة الرئيسية".'
                      : 'Open your browser menu (⋮) and choose "Install App" or "Add to Home screen".'}
                  </p>
                  {installFeedback && (
                    <p className="text-xs font-semibold text-amber-600">{installFeedback}</p>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const accepted = await install();
                    if (accepted) {
                      setShowInstallModal(false);
                    } else {
                      setInstallFeedback(
                        lang === 'ar'
                          ? 'يمكنك التثبيت في أي وقت من قائمة المتصفح.'
                          : 'You can install anytime from the browser menu.'
                      );
                    }
                  }}
                  className="rounded-xl bg-[#FFCC00] px-4 py-2.5 text-xs font-bold text-[#111317] hover:bg-[#E6B800]"
                >
                  {lang === 'ar' ? 'تثبيت الآن' : 'Install Now'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="rounded-xl border px-4 py-2.5 text-xs font-bold"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {lang === 'ar' ? 'فهمت' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
