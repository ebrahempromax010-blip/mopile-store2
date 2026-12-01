export interface BrandReleaseEntry {
  brand: string;
  aliases: string[];
  latestOsAndUi: string;
  recentFlagships: Array<{
    model: string;
    launchDate: string;
    egyptArrivalNote: string;
  }>;
  upcomingReleases: Array<{
    model: string;
    expectedWindow: string;
    expectedExactDate?: string;
    confidence: 'official_announced' | 'industry_schedule' | 'expected_cycle';
    highlights: string;
  }>;
  updatePolicy: string;
}

export const BRAND_UPDATES_TRACKER: BrandReleaseEntry[] = [
  {
    brand: 'Apple',
    aliases: ['apple', 'iphone', 'ابل', 'أبل', 'ايفون', 'آيفون', 'ios'],
    latestOsAndUi: 'iOS 26 / iOS 19 & Apple Intelligence (دعم عربي محسن وتحديثات أمنية دورية)',
    recentFlagships: [
      {
        model: 'iPhone 17 Series (17 / 17 Air / 17 Pro / 17 Pro Max)',
        launchDate: 'سبتمبر 2025 (الإعلان الرسمي 9 سبتمبر 2025 · الطرح العالمي 19 سبتمبر 2025)',
        egyptArrivalNote: 'متوفر في السوق المصري ومتاح منه إصدارات بضمان وضريبة خالصة في وجيه ستور',
      },
      {
        model: 'iPhone 18 Series (18 / 18 Pro / 18 Pro Max)',
        launchDate: 'سبتمبر 2026 (الطرح الرسمي العالمي منتصف سبتمبر 2026)',
        egyptArrivalNote: 'بعض النسخ وصلت عالمياً وتصل مصر تدريجياً حسب التوافر والضريبة',
      },
    ],
    upcomingReleases: [
      {
        model: 'iPhone 18e / iPhone SE Next',
        expectedWindow: 'الربع الأول من 2027 (فبراير – مارس 2027)',
        confidence: 'expected_cycle',
        highlights: 'شريحة A19/A20 محسنة، مودم أبل المدمج، كاميرا 48MP',
      },
      {
        model: 'iPhone 19 Series',
        expectedWindow: 'سبتمبر 2027 (موعد مؤتمر أبل السنوي الثابت)',
        confidence: 'industry_schedule',
        highlights: 'تطوير Face ID تحت الشاشة ومعالج الجيل الجديد بمعمارية 2nm',
      },
    ],
    updatePolicy: 'دعم تحديثات iOS رئيسية لمدة 5–7 سنوات لكافة أجهزة iPhone الحديثة.',
  },
  {
    brand: 'Samsung',
    aliases: ['samsung', 'galaxy', 'سامسونج', 'جالاكسي', 'جلاكسي', 'one ui'],
    latestOsAndUi: 'Android 16 + One UI 8 / One UI 8.5 مع Galaxy AI المتطور',
    recentFlagships: [
      {
        model: 'Samsung Galaxy S25 / S25+ / S25 Ultra',
        launchDate: '22 يناير 2025 (Galaxy Unpacked) · التوفر العالمي 7 فبراير 2025',
        egyptArrivalNote: 'متوفر رسمياً في وجيه ستور بضمان محلي وخالص الضريبة',
      },
      {
        model: 'Samsung Galaxy S25 Edge',
        launchDate: 'مايو 2025 (طرح محدود عالمياً)',
        egyptArrivalNote: 'نسخة فائقة النحافة بمعالج Snapdragon 8 Elite',
      },
      {
        model: 'Samsung Galaxy S26 / S26+ / S26 Ultra',
        launchDate: 'يناير – فبراير 2026 (حدث Galaxy Unpacked السنوي)',
        egyptArrivalNote: 'ينزل مصر بعد الإطلاق العالمي بأسبوعين إلى 4 أسابيع',
      },
      {
        model: 'Samsung Galaxy Z Fold8 & Z Flip8',
        launchDate: 'يوليو 2026 (حدث Unpacked الصيفي)',
        egyptArrivalNote: 'أحدث جيل شاشات قابلة للطي ومفصل أنحف',
      },
    ],
    upcomingReleases: [
      {
        model: 'Samsung Galaxy S27 / S27 Ultra',
        expectedWindow: 'يناير – فبراير 2027 (دورة Unpacked الشتوية)',
        confidence: 'industry_schedule',
        highlights: 'أحدث معالج Snapdragon/Exynos، شاشات M-series مضادة للانعكاس وOne UI 9',
      },
      {
        model: 'Samsung Galaxy A57 / A37 5G',
        expectedWindow: 'مارس 2027 (دورة سلسلة A السنوية)',
        confidence: 'expected_cycle',
        highlights: 'دعم 6 سنوات تحديثات، مقاومة ماء IP67/IP68 وشحن 45W',
      },
    ],
    updatePolicy: '7 سنوات تحديثات نظام وأمان لسلسلة S وZ، و6 سنوات لسلسلة A الجديدة.',
  },
  {
    brand: 'Xiaomi / Redmi / POCO',
    aliases: ['xiaomi', 'redmi', 'poco', 'شاومي', 'شاومى', 'ريدمي', 'بوكو', 'hyperos'],
    latestOsAndUi: 'Android 16 + HyperOS 3 / HyperOS 2.2 مع ربط ذكي وتبريد محسن',
    recentFlagships: [
      {
        model: 'Xiaomi 15 / 15 Pro / 15 Ultra',
        launchDate: 'أكتوبر 2024 – مارس 2025 (الطرح العالمي في MWC مارس 2025)',
        egyptArrivalNote: 'متوفر بنسخ جلوبال وإصدارات Leica الاحترافية',
      },
      {
        model: 'Xiaomi 16 / 16 Pro / Xiaomi 17 Series',
        launchDate: 'أكتوبر – نوفمبر 2025 (الصين) وMWC فبراير/مارس 2026 عالمياً',
        egyptArrivalNote: 'يصل للأسواق العربية بعد الطرح العالمي مباشرة',
      },
      {
        model: 'Redmi Note 14 & Note 15 Series',
        launchDate: 'ديسمبر 2024 – يناير 2026 (الإصدارات العالمية)',
        egyptArrivalNote: 'الأكثر مبيعاً في الفئة المتوسطة بمصر',
      },
    ],
    upcomingReleases: [
      {
        model: 'Xiaomi 17 Ultra / Next Global Flagship',
        expectedWindow: 'فبراير – مارس 2027 (معرض MWC برشلونة)',
        confidence: 'industry_schedule',
        highlights: 'عدسات Leica مطورة، بطاريات سيليكون-كربون +6000mAh، وشحن فائق 90W-120W',
      },
      {
        model: 'POCO F8 Pro / POCO X8 Pro',
        expectedWindow: 'يناير – مايو 2027',
        confidence: 'expected_cycle',
        highlights: 'أعلى أداء ألعاب بأفضل قيمة سعرية',
      },
    ],
    updatePolicy: '4 إلى 5 سنوات تحديثات أندرويد + تحديثات أمان شهرية وربع سنوية.',
  },
  {
    brand: 'OPPO',
    aliases: ['oppo', 'find', 'reno', 'اوبو', 'أوبو', 'رينو', 'فايند', 'coloros'],
    latestOsAndUi: 'Android 16 + ColorOS 16 مع أدوات الذكاء الاصطناعي للتصوير والترجمة',
    recentFlagships: [
      {
        model: 'OPPO Find X8 / X8 Pro / Find X9 Series',
        launchDate: 'نوفمبر 2024 (X8) وأواخر 2025 / 2026 (X9)',
        egyptArrivalNote: 'تعاون Hasselblad ومقاومة مياه IP69',
      },
      {
        model: 'OPPO Reno 13 / Reno 14 / Reno 15 Series',
        launchDate: 'يناير – منتصف 2025/2026 في الأسواق العالمية ومصر',
        egyptArrivalNote: 'تصميم أنيق وبورتريه احترافي',
      },
    ],
    upcomingReleases: [
      {
        model: 'OPPO Find X10 / Reno 16 Series',
        expectedWindow: 'النصف الأول من 2027 (تحديث نصف سنوي لسلسلة Reno)',
        confidence: 'expected_cycle',
        highlights: 'بطاريات سيليكون ضخمة وشحن SuperVOOC 80W–100W',
      },
    ],
    updatePolicy: '4–5 سنوات تحديثات رئيسية لفئة Find و3–4 سنوات لسلسلة Reno.',
  },
  {
    brand: 'Vivo',
    aliases: ['vivo', 'iqoo', 'فيفو', 'ايكو', 'originos', 'funtouch'],
    latestOsAndUi: 'Android 16 + Funtouch OS 16 / OriginOS 6',
    recentFlagships: [
      {
        model: 'Vivo X200 / X200 Pro',
        launchDate: 'أكتوبر 2024 (الصين) وديسمبر 2024 – يناير 2025 عالمياً',
        egyptArrivalNote: 'عدسات ZEISS 200MP APO وبطارية 6000mAh',
      },
      {
        model: 'Vivo X300 / X300 Pro',
        launchDate: 'أكتوبر – نوفمبر 2025 (الإطلاق الأول) و2026 عالمياً',
        egyptArrivalNote: 'يتم جلبه بالطلب ومتابعة السعر الاسترشادي الخارجي في وجيه ستور',
      },
    ],
    upcomingReleases: [
      {
        model: 'Vivo V50 / V60 & X400 Series',
        expectedWindow: 'فبراير – أكتوبر 2027',
        confidence: 'expected_cycle',
        highlights: 'تطوير Aura Light وبصريات ZEISS للبورتريه',
      },
    ],
    updatePolicy: '4 سنوات تحديثات أندرويد + 5 سنوات أمان لأجهزة الفئة العليا.',
  },
  {
    brand: 'Honor / Realme / OnePlus / Google Pixel / Infinix / Tecno',
    aliases: [
      'honor',
      'هونر',
      'realme',
      'ريلمي',
      'oneplus',
      'وان بلس',
      'ون بلس',
      'pixel',
      'google',
      'بيكسل',
      'جوجل',
      'infinix',
      'انفينيكس',
      'إنفينيكس',
      'tecno',
      'تكنو',
      'huawei',
      'هواوي',
      'nothing',
      'ناثنج',
    ],
    latestOsAndUi: 'Android 16 (Pixel UI / MagicOS / Realme UI / OxygenOS / XOS / HiOS) & HarmonyOS',
    recentFlagships: [
      {
        model: 'Google Pixel 10 / 10 Pro & Pixel 11 Series',
        launchDate: 'أغسطس 2025 (Pixel 10) وأغسطس 2026 (Pixel 11)',
        egyptArrivalNote: 'يصل بالطلب المسبق وبعض النسخ الدولية الخالصة الضريبة',
      },
      {
        model: 'Honor Magic 7 / Magic 8 Pro & Realme GT 7 / GT 8 Pro',
        launchDate: 'نوفمبر – يناير من كل دورة سنوية',
        egyptArrivalNote: 'بطاريات عملاقة 6000–7000mAh وشحن صاروخي',
      },
      {
        model: 'Infinix Note 50 / GT 30 Pro & Tecno Camon 40',
        launchDate: 'الربع الأول والثاني سنوياً',
        egyptArrivalNote: 'شعبية كبيرة في السوق المصري بسعر اقتصادي',
      },
    ],
    upcomingReleases: [
      {
        model: 'تحديثات 2027 لجميع الشركات',
        expectedWindow: 'يناير – أغسطس 2027 حسب مؤتمرات CES وMWC وMade by Google',
        confidence: 'industry_schedule',
        highlights: 'يتم تأكيد اليوم الدقيق فور توفر التحديث الرسمي المباشر',
      },
    ],
    updatePolicy: 'Google Pixel حتى 7 سنوات، Honor/OnePlus حتى 4–6 سنوات، Infinix/Tecno من 2–3 سنوات.',
  },
];

export function findBrandReleaseOrUpdateInfo(query: string): BrandReleaseEntry | null {
  const q = String(query || '').toLowerCase();
  for (const entry of BRAND_UPDATES_TRACKER) {
    if (entry.aliases.some((alias) => q.includes(alias))) {
      return entry;
    }
  }
  return null;
}

export function getAllBrandsUpdatesSummary(): string {
  return BRAND_UPDATES_TRACKER.map((entry) => {
    const rec = entry.recentFlagships
      .map((r) => `${r.model}: ${r.launchDate}`)
      .join(' | ');
    const upc = entry.upcomingReleases
      .map((u) => `${u.model} (${u.expectedWindow})`)
      .join(' | ');
    return `• ${entry.brand} [${entry.latestOsAndUi}] -> حديثاً: ${rec} | القادم: ${upc}`;
  }).join('\n');
}
