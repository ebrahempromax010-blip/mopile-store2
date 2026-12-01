import React from 'react';
import { Home, LayoutGrid, Percent, ShieldCheck, ShoppingBag, Wrench } from 'lucide-react';
import type { Language } from '../types/store';

export type HubKey = 'home' | 'categories' | 'deals' | 'tools' | 'cart' | 'admin';

interface CircularHubsProps {
  activeHub: HubKey;
  onSelectHub: (hub: HubKey) => void;
  cartCount: number;
  lang: Language;
}

export const CircularHubs: React.FC<CircularHubsProps> = ({
  activeHub,
  onSelectHub,
  cartCount,
  lang,
}) => {
  const hubs: Array<{
    key: HubKey;
    labelAr: string;
    labelEn: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      key: 'home',
      labelAr: 'الرئيسية',
      labelEn: 'Home',
      icon: <Home className="h-5 w-5 sm:h-6 sm:w-6" />,
    },
    {
      key: 'categories',
      labelAr: 'الأقسام والماركات',
      labelEn: 'Brands',
      icon: <LayoutGrid className="h-5 w-5 sm:h-6 sm:w-6" />,
    },
    {
      key: 'deals',
      labelAr: 'العروض والباقات',
      labelEn: 'Deals',
      icon: <Percent className="h-5 w-5 sm:h-6 sm:w-6" />,
    },
    {
      key: 'tools',
      labelAr: 'أدوات وجيه الذكية',
      labelEn: 'Smart Tools',
      icon: <Wrench className="h-5 w-5 sm:h-6 sm:w-6" />,
    },
    {
      key: 'cart',
      labelAr: 'سلة المشتريات',
      labelEn: 'Cart',
      icon: <ShoppingBag className="h-5 w-5 sm:h-6 sm:w-6" />,
      badge: cartCount,
    },
    {
      key: 'admin',
      labelAr: 'لوحة الأدمن',
      labelEn: 'Admin',
      icon: <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6" />,
    },
  ];

  return (
    <nav
      aria-label={lang === 'ar' ? 'خانات الوصول السريع' : 'Quick Access Circular Hubs'}
      className="mx-auto max-w-7xl px-3 py-4 sm:px-6"
    >
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 sm:gap-4">
        {hubs.map((hub) => {
          const isActive = activeHub === hub.key;
          return (
            <button
              key={hub.key}
              type="button"
              onClick={() => onSelectHub(hub.key)}
              className="group flex flex-col items-center gap-2 rounded-2xl p-2 text-center transition focus-visible:outline-2 focus-visible:outline-[#FFCC00]"
              aria-current={isActive ? 'page' : undefined}
            >
              <div
                className={`relative flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 transition-transform duration-200 group-hover:-translate-y-0.5 ${
                  isActive
                    ? 'border-[#FFCC00] bg-[#FFCC00] text-[#111317] shadow-md'
                    : 'border-transparent hover:border-[#FFCC00]'
                }`}
                style={
                  !isActive
                    ? {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }
                    : undefined
                }
              >
                {hub.icon}
                {typeof hub.badge === 'number' && hub.badge > 0 && (
                  <span
                    data-testid="hub-cart-count"
                    className="absolute -top-1 -end-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#111317] px-1 text-[11px] font-bold text-[#FFCC00] ring-2 ring-[#FFCC00] font-mono-num"
                  >
                    {hub.badge}
                  </span>
                )}
              </div>
              <span
                className={`text-xs font-bold leading-tight whitespace-nowrap ${
                  isActive ? 'text-[#B58900] dark:text-[#FFCC00]' : 'opacity-90'
                }`}
              >
                {lang === 'ar' ? hub.labelAr : hub.labelEn}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
