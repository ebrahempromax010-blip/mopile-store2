import React from 'react';
import { MessageCircle } from 'lucide-react';
import type { Language, StoreSettings } from '../types/store';
import { getWhatsAppUrl, sanitizeWhatsAppNumber } from '../utils/storeLogic';

interface FloatingWhatsAppProps {
  settings: StoreSettings;
  lang: Language;
}

export const FloatingWhatsApp: React.FC<FloatingWhatsAppProps> = ({ settings, lang }) => {
  const cleanNumber = sanitizeWhatsAppNumber(settings.generalWhatsApp);
  if (!cleanNumber) return null;

  const url = getWhatsAppUrl(
    cleanNumber,
    lang === 'ar'
      ? 'السلام عليكم، عندي استفسار عام بخصوص وجيه ستور'
      : 'Hello Wageeh Store, I have a general inquiry'
  );

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label={lang === 'ar' ? 'واتساب الاستفسارات العام' : 'General WhatsApp Inquiries'}
      className="fixed bottom-24 md:bottom-5 end-3 md:end-5 z-40 flex h-11 w-11 md:h-12 md:w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl ring-2 ring-white transition hover:scale-105 hover:bg-[#20BD5A]"
    >
      <MessageCircle className="h-6 w-6" />
    </a>
  );
};
