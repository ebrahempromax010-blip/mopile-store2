import type { Language, Product } from '../types/store';

export interface CompressedChatImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
}

export async function compressImageFileForVision(
  file: File,
  maxDimension = 1024,
  quality = 0.82
): Promise<CompressedChatImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });

  if (!dataUrl) {
    throw new Error('ملف الصورة فارغ.');
  }

  return new Promise<CompressedChatImage>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const origW = img.naturalWidth || img.width || 800;
      const origH = img.naturalHeight || img.height || 600;
      const scale = Math.min(1, maxDimension / Math.max(origW, origH));
      const targetW = Math.max(1, Math.round(origW * scale));
      const targetH = Math.max(1, Math.round(origH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const cleanBase64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
        resolve({
          dataUrl,
          base64: cleanBase64,
          mimeType: file.type || 'image/jpeg',
          width: origW,
          height: origH,
        });
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const mimeType = 'image/jpeg';
      const compressedUrl = canvas.toDataURL(mimeType, quality);
      const base64 = compressedUrl.replace(/^data:[^;]+;base64,/, '');
      resolve({
        dataUrl: compressedUrl,
        base64,
        mimeType,
        width: targetW,
        height: targetH,
      });
    };
    img.onerror = () => reject(new Error('صيغة الصورة غير صالحة أو تالفة.'));
    img.src = dataUrl;
  });
}

export function buildVisionPhoneLookupPrompt(userText?: string, lang: Language = 'ar'): string {
  const cleanUserText = String(userText || '').trim();
  if (lang === 'en') {
    return [
      cleanUserText
        ? `User request alongside the attached image: "${cleanUserText}".`
        : 'Identify the smartphone shown in the attached photo.',
      'Carefully examine camera module layout, frame, screen cutout, logo, and finish color.',
      'Provide: 1) Exact Brand, Model Name, and Color.',
      '2) Key official specs.',
      '3) Compare strictly against the live G Store Firestore catalog provided in your context:',
      '   - If IN STOCK in G Store: state exact EGP price, available colors, and tax status.',
      '   - If NOT in stock: state clearly it is currently unavailable in G Store, suggest the closest in-stock alternatives with their prices, and provide our WhatsApp link so the customer can order or inquire immediately.',
    ].join('\n');
  }

  return [
    cleanUserText
      ? `طلب العميل مع الصورة المرفقة: "${cleanUserText}".`
      : 'افحص صورة الموبايل المرفقة بدقة وقولي ده موبايل إيه وموجود في المتجر بكام.',
    'افحص شكل الكاميرات، الفريم، البصمة، الشاشة، والشعار ولون الجهاز الفعلي في الصورة.',
    'المطلوب في ردك بالترتيب:',
    '1. حدد اسم الماركة والموديل الدقيق ولون الجهاز الظاهر في الصورة.',
    '2. اذكر أهم مواصفاته الرسمية.',
    '3. قارن الجهاز تلقائياً بالمخزون المتوفر حالياً في وجيه ستور (Firestore):',
    '   - لو الجهاز متوفر في المتجر: اذكر السعر الرسمي في وجيه ستور، الألوان المتاحة، وحالة الضريبة بوضوح.',
    '   - لو الجهاز غير متوفر حالياً بالمخزون: صرّح بذلك بأمانة، ورشّح للعميل أقرب 2 بديل متوفرين حالياً في المتجر بأسعارهم، وأضف رابط التواصل المباشر على الواتساب في آخر الرد.',
  ].join('\n');
}

export function findStoreProductsMentionedInText(text: string, products: Product[]): Product[] {
  const hay = String(text || '').toLowerCase();
  if (!hay.trim()) return [];
  const inStock = products.filter((p) => p.inStock !== false);

  const scored = inStock
    .map((p) => {
      const fullName = p.name.toLowerCase();
      if (hay.includes(fullName)) {
        return { p, score: 100 + fullName.length };
      }
      const tokens = fullName
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !/^(5g|4g|lte|new|used|gb|tb|ram)$/i.test(t));
      if (tokens.length < 2) return null;
      let hits = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) hits++;
      }
      const ratio = hits / tokens.length;
      if (hits >= 2 && ratio >= 0.65) {
        return { p, score: hits * 15 + ratio * 10 };
      }
      return null;
    })
    .filter((x): x is { p: Product; score: number } => x !== null)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 3).map((x) => x.p);
}
