import React, { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { Language, StoreSettings } from '../types/store';
import { OFFICIAL_LOGO_URL } from '../data/defaultCatalog';

interface PromoCinemaBoxProps {
  settings: StoreSettings;
  lang: Language;
}

export const PromoCinemaBox: React.FC<PromoCinemaBoxProps> = ({ settings, lang }) => {
  const [muted, setMuted] = useState(true);
  const [videoError, setVideoError] = useState(false);

  const rawVideoUrl = settings.promoVideoUrl?.trim() || '';
  const isValidVideoUrl = Boolean(rawVideoUrl) && !/^blob:/i.test(rawVideoUrl);
  const hasVideo = isValidVideoUrl && !videoError;

  return (
    <section
      aria-label={lang === 'ar' ? 'الشاشة الإعلانية لوجيه ستور' : 'Wageeh Store Promo Cinema'}
      className="mx-auto max-w-7xl px-3 pt-3 sm:px-6 sm:pt-4"
    >
      <div
        data-testid="promo-cinema-box"
        className="relative overflow-hidden rounded-2xl border-2 border-[#FFCC00]/60 bg-[#08090C] shadow-lg"
      >
        {hasVideo ? (
          <div className="relative aspect-[16/7] sm:aspect-[21/7] w-full bg-black">
            <video
              key={settings.promoVideoUrl}
              src={settings.promoVideoUrl}
              autoPlay
              loop
              muted={muted}
              playsInline
              onError={() => setVideoError(true)}
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
            <div className="absolute bottom-3 start-3 flex items-center gap-2">
              <img
                src={settings.logoUrl || OFFICIAL_LOGO_URL}
                alt="وجيه لخدمات المحمول"
                className="h-7 w-7 rounded-full object-cover ring-1 ring-[#FFCC00]"
              />
              <span className="text-xs font-bold text-white drop-shadow">
                {lang === 'ar' ? settings.storeName : settings.storeNameEn}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              className="absolute bottom-3 end-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-black/75 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-sm hover:bg-black"
              aria-label={
                muted
                  ? lang === 'ar'
                    ? 'تشغيل الصوت'
                    : 'Unmute video'
                  : lang === 'ar'
                    ? 'كتم الصوت'
                    : 'Mute video'
              }
            >
              {muted ? <VolumeX className="h-4 w-4 text-[#FFCC00]" /> : <Volume2 className="h-4 w-4 text-[#FFCC00]" />}
              <span>{muted ? (lang === 'ar' ? 'صوت' : 'Sound') : lang === 'ar' ? 'كتم' : 'Mute'}</span>
            </button>
          </div>
        ) : (
          <div className="flex min-h-[155px] sm:min-h-[195px] flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#060709] via-[#111317] to-[#08090C] px-4 py-6 text-center">
            <div className="relative">
              <div className="absolute -inset-2 rounded-full bg-[#FFCC00]/15 blur-md" aria-hidden="true" />
              <img
                src={settings.logoUrl || OFFICIAL_LOGO_URL}
                alt="شعار وجيه لخدمات المحمول"
                referrerPolicy="no-referrer"
                className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-full object-cover ring-2 ring-[#FFCC00] shadow-xl"
              />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-white sm:text-xl text-balance">
                {lang === 'ar' ? settings.storeName : settings.storeNameEn}
              </h1>
              <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                {lang === 'ar'
                  ? 'هواتف جديدة · كسر زيرو مضمون · إكسسوارات أصلية · صيانة فورية بالضمان'
                  : 'Brand New Phones · Certified Pre-Owned · Original Accessories · Express Repair'}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
