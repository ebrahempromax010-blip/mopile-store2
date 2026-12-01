import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cloud,
  Film,
  Image as ImageIcon,
  Lock,
  Package,
  Palette,
  Phone,
  Plus,
  QrCode,
  Radio,
  RefreshCw,
  RotateCcw,
  Shield,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CloudSyncStatus,
  GivyCloudConfig,
  GivyCloudReasoningMode,
  Language,
  Order,
  OrderStatus,
  Product,
  ProductColor,
  ProductCondition,
  StockAlertSubscription,
  StoreSettings,
  TickerNewsItem,
  UserReport,
} from '../types/store';
import type {
  AppModuleId,
  IncidentReport,
  ModuleHealthInfo,
} from '../types/givy';
import {
  probeServerChatConnection,
  type ScannedProductDraftClient,
} from '../services/givyApiClient';
import { DEFAULT_GIVY_CLOUD_CONFIG, normalizeGivyCloudConfig } from '../utils/givyCloudConfig';
import { runSafeRecoverySequence } from '../utils/selfRecovery';
import { PRESET_PHONE_COLORS, normalizeProductColors } from '../utils/productColors';
import { formatEGP } from '../utils/storeLogic';
import { OFFICIAL_LOGO_URL } from '../data/defaultCatalog';
import { AdminBarcodeScannerModal } from './AdminBarcodeScannerModal';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  adminPin: string;
  onUpdateAdminPin: (newPin: string) => Promise<void> | void;
  settings: StoreSettings;
  onUpdateSettings: (next: StoreSettings) => Promise<void> | void;
  products: Product[];
  deletedProductsHistory: Product[];
  onSaveProduct: (product: Product) => Promise<void> | void;
  onDeleteProduct: (productId: string) => Promise<void> | void;
  onRestoreProduct: (productId: string) => Promise<void> | void;
  tickerNews: TickerNewsItem[];
  onSaveTickerNews: (next: TickerNewsItem[]) => Promise<void> | void;
  stockAlerts: StockAlertSubscription[];
  orders: Order[];
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void> | void;
  userReports: UserReport[];
  onResolveReport: (reportId: string) => Promise<void> | void;
  onDeleteReport: (reportId: string) => Promise<void> | void;
  cloudSyncStatus: CloudSyncStatus;
  onVerifyCloudSync: () => Promise<{ ok: boolean; message: string }>;
  givyConfig?: GivyCloudConfig;
  onSaveGivyConfig?: (next: GivyCloudConfig) => Promise<void> | void;
  moduleHealth?: Record<AppModuleId, ModuleHealthInfo>;
  onUpdateModuleHealth?: (next: Record<AppModuleId, ModuleHealthInfo>) => void;
  incidents?: IncidentReport[];
}

type AdminTab =
  | 'identity'
  | 'products'
  | 'news'
  | 'contacts'
  | 'orders'
  | 'reports'
  | 'health'
  | 'security';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isOpen,
  onClose,
  lang,
  adminPin,
  onUpdateAdminPin,
  settings,
  onUpdateSettings,
  products,
  deletedProductsHistory,
  onSaveProduct,
  onDeleteProduct,
  onRestoreProduct,
  tickerNews,
  onSaveTickerNews,
  stockAlerts,
  orders,
  onUpdateOrderStatus,
  userReports,
  onResolveReport,
  onDeleteReport,
  cloudSyncStatus,
  onVerifyCloudSync,
  givyConfig,
  onSaveGivyConfig,
  moduleHealth,
  onUpdateModuleHealth,
  incidents = [],
}) => {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('identity');

  const [cloudSyncLoading, setCloudSyncLoading] = useState(false);
  const [cloudSyncMsg, setCloudSyncMsg] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState('');

  // Local draft settings
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [savedFeedback, setSavedFeedback] = useState('');

  // Product editor state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pBrand, setPBrand] = useState<Product['brand']>('Samsung');
  const [pCategory, setPCategory] = useState<Product['category']>('Samsung');
  const [pCondition, setPCondition] = useState<ProductCondition>('new');
  const [pPrice, setPPrice] = useState('');
  const [pOrigPrice, setPOrigPrice] = useState('');
  const [pSpecs, setPSpecs] = useState('');
  const [pScreen, setPScreen] = useState('');
  const [pProcessor, setPProcessor] = useState('');
  const [pRam, setPRam] = useState('');
  const [pStorage, setPStorage] = useState('');
  const [pCamera, setPCamera] = useState('');
  const [pBattery, setPBattery] = useState('');
  const [pBatteryHealth, setPBatteryHealth] = useState('');
  const [pColors, setPColors] = useState<ProductColor[]>([]);
  const [customColorName, setCustomColorName] = useState('');
  const [customColorHex, setCustomColorHex] = useState('#1C1E22');
  const [pImages, setPImages] = useState<string[]>([]);
  const [pVideoUrl, setPVideoUrl] = useState('');
  const [pHasTax, setPHasTax] = useState(false);
  const [pTaxAmount, setPTaxAmount] = useState('');
  const [pTaxMonths, setPTaxMonths] = useState('');
  const [pTaxNotes, setPTaxNotes] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState('');

  // News draft
  const [nBrand, setNBrand] = useState('Samsung');
  const [nTitle, setNTitle] = useState('');
  const [nSpecs, setNSpecs] = useState('');
  const [nPrice, setNPrice] = useState('');

  // Security PIN change
  const [newPin, setNewPin] = useState('');
  const [pinSaveMsg, setPinSaveMsg] = useState('');

  // Givy Cloud Config draft
  const [draftGivyConfig, setDraftGivyConfig] = useState<GivyCloudConfig>(() =>
    normalizeGivyCloudConfig(givyConfig ?? DEFAULT_GIVY_CLOUD_CONFIG)
  );
  const [givySaveBusy, setGivySaveBusy] = useState(false);
  const [givySaveMsg, setGivySaveMsg] = useState('');

  React.useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  React.useEffect(() => {
    setDraftGivyConfig(normalizeGivyCloudConfig(givyConfig ?? DEFAULT_GIVY_CLOUD_CONFIG));
  }, [givyConfig]);

  if (!isOpen) return null;

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === adminPin) {
      setUnlocked(true);
      setPinError('');
      setPinInput('');
    } else {
      setPinError(
        lang === 'ar'
          ? 'الرمز السري غير صحيح. أدخل الرمز المكون من 10 أرقام.'
          : 'Invalid 10-digit PIN.'
      );
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setPName('');
    setPBrand('Samsung');
    setPCategory('Samsung');
    setPCondition('new');
    setPPrice('');
    setPOrigPrice('');
    setPSpecs('');
    setPScreen('');
    setPProcessor('');
    setPRam('');
    setPStorage('');
    setPCamera('');
    setPBattery('');
    setPBatteryHealth('');
    setPColors([]);
    setCustomColorName('');
    setPImages([]);
    setPVideoUrl('');
    setPHasTax(false);
    setPTaxAmount('');
    setPTaxMonths('');
    setPTaxNotes('');
    setScanFeedback('');
  };

  const startEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setPName(p.name);
    setPBrand(p.brand);
    setPCategory(p.category);
    setPCondition(p.condition);
    setPPrice(String(p.price));
    setPOrigPrice(p.originalPrice ? String(p.originalPrice) : '');
    setPSpecs(p.specs);
    setPScreen(p.screen || '');
    setPProcessor(p.processor || '');
    setPRam(p.ram || '');
    setPStorage(p.storage || '');
    setPCamera(p.camera || '');
    setPBattery(p.battery || '');
    setPBatteryHealth(p.batteryHealth ? String(p.batteryHealth) : '');
    setPColors(normalizeProductColors(p.colors));
    setPImages(p.images || []);
    setPVideoUrl(p.videoUrl || '');
    setPHasTax(Boolean(p.hasTax));
    setPTaxAmount(p.taxAmount || '');
    setPTaxMonths(p.taxInstallmentMonths || '');
    setPTaxNotes(p.taxNotes || '');
    setScanFeedback('');
  };

  const handleTogglePresetColor = (preset: { name: string; hex: string }) => {
    setPColors((prev) => {
      const exists = prev.some((c) => c.name.toLowerCase() === preset.name.toLowerCase());
      if (exists) {
        return prev.filter((c) => c.name.toLowerCase() !== preset.name.toLowerCase());
      }
      return [...prev, { name: preset.name, hex: preset.hex }];
    });
  };

  const handleAddCustomColor = () => {
    const clean = customColorName.trim();
    if (!clean) return;
    setPColors((prev) => normalizeProductColors([...prev, { name: clean, hex: customColorHex }]));
    setCustomColorName('');
  };

  const handleBarcodeExtracted = (draft: ScannedProductDraftClient) => {
    if (draft.name) setPName(draft.name);
    if (draft.brand) setPBrand(draft.brand);
    if (draft.category) setPCategory(draft.category);
    if (draft.condition) setPCondition(draft.condition);
    if (draft.specs) setPSpecs(draft.specs);
    if (draft.screen) setPScreen(draft.screen);
    if (draft.processor) setPProcessor(draft.processor);
    if (draft.ram) setPRam(draft.ram);
    if (draft.storage) setPStorage(draft.storage);
    if (draft.camera) setPCamera(draft.camera);
    if (draft.battery) setPBattery(draft.battery);
    const extractedColors = normalizeProductColors([
      ...(draft.detectedColor ? [draft.detectedColor] : []),
      ...(draft.colors || []),
    ]);
    if (extractedColors.length > 0) {
      setPColors((prev) => normalizeProductColors([...extractedColors, ...prev]));
    }
    if (draft.images && draft.images.length > 0) {
      setPImages((prev) => Array.from(new Set([...draft.images, ...prev])).slice(0, 6));
    }
    setScanFeedback(
      draft.notes
        ? `✓ ${draft.notes}`
        : `✓ تم استخراج بيانات "${draft.name}" واللون والمواصفات بنجاح — راجع السعر واضغط حفظ.`
    );
  };

  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim() || !pPrice.trim()) return;
    const priceNum = Number(pPrice);
    const origNum = pOrigPrice.trim() ? Number(pOrigPrice) : undefined;
    const battNum = pBatteryHealth.trim() ? Number(pBatteryHealth) : undefined;

    const nextProduct: Product = {
      id: editingProductId || `custom-${Date.now()}`,
      name: pName.trim(),
      brand: pBrand,
      category: pCategory,
      condition: pCondition,
      price: isNaN(priceNum) ? 0 : priceNum,
      originalPrice: origNum && !isNaN(origNum) ? origNum : undefined,
      isDeal: Boolean(origNum && origNum > priceNum),
      specs: pSpecs.trim() || 'مواصفات قياسية',
      screen: pScreen.trim() || undefined,
      processor: pProcessor.trim() || undefined,
      ram: pRam.trim() || undefined,
      storage: pStorage.trim() || undefined,
      camera: pCamera.trim() || undefined,
      battery: pBattery.trim() || undefined,
      batteryHealth: battNum && !isNaN(battNum) ? battNum : undefined,
      colors: pColors.length > 0 ? pColors : undefined,
      images: pImages,
      videoUrl: pVideoUrl.trim() || undefined,
      inStock: true,
      hasTax: pHasTax,
      taxAmount: pTaxAmount.trim() || (pHasTax ? 'محددة' : '0 جنيه'),
      taxInstallmentMonths: pTaxMonths.trim() || (pHasTax ? '' : 'خالص الضريبة'),
      taxNotes: pTaxNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    await onSaveProduct(nextProduct);
    resetProductForm();
  };

  const handleSaveSettingsClick = async () => {
    await onUpdateSettings(draftSettings);
    setSavedFeedback(lang === 'ar' ? 'تم الحفظ والمزامنة السحابية ✓' : 'Saved & Synced ✓');
    setTimeout(() => setSavedFeedback(''), 2500);
  };

  const handleDeletePromoVideo = async () => {
    const next = { ...draftSettings, promoVideoUrl: '' };
    setDraftSettings(next);
    await onUpdateSettings(next);
  };

  const filteredAdminProducts = products.filter((p) =>
    productSearch.trim()
      ? p.name.toLowerCase().includes(productSearch.trim().toLowerCase()) ||
        p.brand.toLowerCase().includes(productSearch.trim().toLowerCase())
      : true
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'لوحة تحكم الأدمن السحابية' : 'Cloud Admin Panel'}
    >
      <div
        className="relative flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Subtle Official Wageeh Logo Watermark inside Admin Panel */}
        <img
          src={settings.logoUrl || OFFICIAL_LOGO_URL}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-auto h-64 w-64 rounded-full object-cover opacity-[0.04] select-none"
        />

        {/* Top Bar */}
        <div className="relative flex items-center justify-between bg-[#111317] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-[#FFCC00]" />
            <h2 className="text-sm sm:text-base font-extrabold">
              {lang === 'ar' ? 'لوحة تحكم وجيه ستور السحابية' : 'Wageeh Cloud Admin Panel'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {unlocked && (
              <button
                type="button"
                onClick={() => setUnlocked(false)}
                className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20"
              >
                {lang === 'ar' ? 'قفل' : 'Lock'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/10"
              aria-label={lang === 'ar' ? 'إغلاق لوحة الإدارة' : 'Close Admin Panel'}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* PIN Gate */}
        {!unlocked ? (
          <form
            onSubmit={handleUnlock}
            className="relative flex flex-1 flex-col items-center justify-center p-8 text-center"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#111317] text-[#FFCC00] ring-2 ring-[#FFCC00]">
              <Lock className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold">
              {lang === 'ar' ? 'منطقة محمية لإدارة المتجر' : 'Protected Store Administration'}
            </h3>
            <p className="mt-1 text-xs opacity-75">
              {lang === 'ar'
                ? 'أدخل الرمز السري المكون من 10 أرقام للدخول إلى لوحة الإدارة.'
                : 'Enter the 10-digit security PIN to access management controls.'}
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={10}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
              placeholder="••••••••••"
              aria-label={lang === 'ar' ? 'الرمز السري المكون من 10 أرقام' : '10-digit Admin PIN'}
              className="mt-4 h-12 w-64 rounded-xl border px-4 text-center text-lg font-bold tracking-[0.25em] font-mono-num outline-none focus:border-[#FFCC00]"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            />
            {pinError && <p className="mt-2 text-xs font-bold text-red-500">{pinError}</p>}
            <button
              type="submit"
              className="mt-4 min-h-[44px] w-64 rounded-xl bg-[#FFCC00] px-5 py-2.5 text-sm font-extrabold text-[#111317] hover:bg-[#E6B800]"
            >
              {lang === 'ar' ? 'فتح لوحة الإدارة' : 'Unlock Admin Panel'}
            </button>
          </form>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div
              className="relative flex items-center gap-1.5 overflow-x-auto border-b px-4 py-2.5 no-scrollbar"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {(
                [
                  { k: 'identity', ar: 'الهوية والفيديو الإعلاني', icon: <Film className="h-4 w-4" /> },
                  { k: 'products', ar: `المنتجات والضريبة (${products.length})`, icon: <Package className="h-4 w-4" /> },
                  { k: 'news', ar: 'أخبار الشركات', icon: <Radio className="h-4 w-4" /> },
                  { k: 'contacts', ar: 'الأرقام والمواعيد', icon: <Phone className="h-4 w-4" /> },
                  { k: 'orders', ar: `الطلبات (${orders.length})`, icon: <ShoppingBag className="h-4 w-4" /> },
                  { k: 'reports', ar: `البلاغات (${userReports.filter((r) => r.status === 'open').length})`, icon: <AlertTriangle className="h-4 w-4" /> },
                  { k: 'health', ar: 'السحابة والصحة', icon: <RefreshCw className="h-4 w-4" /> },
                  { k: 'security', ar: 'الأمان (PIN)', icon: <Lock className="h-4 w-4" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.k}
                  type="button"
                  onClick={() => setActiveTab(tab.k)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                    activeTab === tab.k ? 'bg-[#FFCC00] text-[#111317]' : 'hover:bg-black/5'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.ar}</span>
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="relative flex-1 overflow-y-auto p-5 space-y-5">
              {/* TAB 1: IDENTITY & BLACK PROMO CINEMA BOX */}
              {activeTab === 'identity' && (
                <div className="space-y-5 max-w-2xl">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold mb-1">اسم المتجر (عربي)</label>
                      <input
                        value={draftSettings.storeName}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, storeName: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Store Name (EN)</label>
                      <input
                        value={draftSettings.storeNameEn}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, storeNameEn: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      />
                    </div>
                  </div>

                  {/* Black Promo Cinema Box Section */}
                  <div
                    className="rounded-2xl border p-4 space-y-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <h3 className="text-sm font-extrabold flex items-center gap-2">
                      <Film className="h-4 w-4 text-[#FFCC00]" />
                      <span>المربع الإعلاني الأسود العلوي (تشغيل تلقائي)</span>
                    </h3>
                    <div>
                      <label className="block text-xs font-bold mb-1">رابط الفيديو الإعلاني (URL)</label>
                      <input
                        value={draftSettings.promoVideoUrl}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, promoVideoUrl: e.target.value })
                        }
                        placeholder="https://.../promo.mp4"
                        className="h-10 w-full rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer min-h-[40px] items-center gap-2 rounded-xl bg-[#111317] px-3.5 py-2 text-xs font-bold text-[#FFCC00]">
                        <Upload className="h-4 w-4" />
                        <span>رفع فيديو إعلاني من الهاتف</span>
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 1_200_000) {
                              setSavedFeedback(
                                'حجم الفيديو أكبر من 1.2 ميجا — يرجى ضغط الفيديو أو استخدام رابط فيديو مباشر (https://) بدلاً من الرفع المباشر.'
                              );
                              return;
                            }
                            const url = await readFileAsDataUrl(file);
                            const next = { ...draftSettings, promoVideoUrl: url };
                            setDraftSettings(next);
                            await onUpdateSettings(next);
                          }}
                        />
                      </label>

                      {draftSettings.promoVideoUrl && (
                        <button
                          type="button"
                          onClick={handleDeletePromoVideo}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>حذف الفيديو الإعلاني الأسود</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Upload Wallpapers */}
                  <div
                    className="rounded-2xl border p-4 space-y-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <h3 className="text-sm font-extrabold flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-[#FFCC00]" />
                      <span>إضافة خلفيات جديدة من الهاتف</span>
                    </h3>
                    <label className="inline-flex cursor-pointer min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold hover:border-[#FFCC00]">
                      <Upload className="h-4 w-4" />
                      <span>اختيار صورة خلفية</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const dataUrl = await readFileAsDataUrl(file);
                          const nextWp = {
                            id: `wp-${Date.now()}`,
                            name: file.name.slice(0, 24),
                            nameEn: file.name.slice(0, 24),
                            type: 'custom' as const,
                            url: dataUrl,
                          };
                          const next = {
                            ...draftSettings,
                            customWallpapers: [...(draftSettings.customWallpapers || []), nextWp],
                          };
                          setDraftSettings(next);
                          await onUpdateSettings(next);
                        }}
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleSaveSettingsClick}
                      className="min-h-[44px] rounded-xl bg-[#FFCC00] px-6 py-2.5 text-sm font-extrabold text-[#111317]"
                    >
                      حفظ التغييرات ومزامنة السحابة
                    </button>
                    {savedFeedback && (
                      <span className="text-xs font-bold text-emerald-600">{savedFeedback}</span>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: PRODUCTS & TAX/MONTHS MANAGER */}
              {activeTab === 'products' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleProductSubmit}
                    className="rounded-2xl border p-4 space-y-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold">
                        {editingProductId ? 'تعديل المنتج' : 'إضافة منتج جديد للكتالوج'}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setScannerOpen(true)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#111317] px-3.5 py-1.5 text-xs font-extrabold text-[#FFCC00] ring-1 ring-[#FFCC00]/60 transition hover:opacity-90"
                        >
                          <QrCode className="h-4 w-4 shrink-0" />
                          <span>التصوير وقراءة الـ QR Code / الباركود</span>
                        </button>
                        {editingProductId && (
                          <button
                            type="button"
                            onClick={resetProductForm}
                            className="text-xs font-bold underline"
                          >
                            إلغاء التعديل
                          </button>
                        )}
                      </div>
                    </div>

                    {scanFeedback && (
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {scanFeedback}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        required
                        value={pName}
                        onChange={(e) => setPName(e.target.value)}
                        placeholder="اسم الجهاز / المنتج *"
                        className="h-10 rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <select
                        value={pCategory}
                        onChange={(e) => {
                          const cat = e.target.value as Product['category'];
                          setPCategory(cat);
                          if (cat === 'used') setPCondition('kasr-zero');
                          else if (cat === 'accessories') {
                            setPBrand('Accessories');
                            setPCondition('accessory');
                          } else if (cat === 'maintenance') {
                            setPBrand('Maintenance');
                            setPCondition('service');
                          } else {
                            setPBrand(cat as Product['brand']);
                            setPCondition('new');
                          }
                        }}
                        className="h-10 rounded-xl border px-3 text-sm font-bold"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      >
                        <option value="Samsung">Samsung</option>
                        <option value="Apple">Apple</option>
                        <option value="Xiaomi">Xiaomi</option>
                        <option value="OPPO">OPPO</option>
                        <option value="Vivo">Vivo</option>
                        <option value="Infinix">Infinix</option>
                        <option value="used">مستعمل / كسر زيرو</option>
                        <option value="accessories">إكسسوارات</option>
                        <option value="maintenance">صيانة</option>
                      </select>
                      <select
                        value={pCondition}
                        onChange={(e) => setPCondition(e.target.value as ProductCondition)}
                        className="h-10 rounded-xl border px-3 text-sm font-bold"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      >
                        <option value="new">جديد</option>
                        <option value="kasr-zero">كسر زيرو</option>
                        <option value="used">مستعمل</option>
                        <option value="accessory">إكسسوار</option>
                        <option value="service">صيانة</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        required
                        type="number"
                        value={pPrice}
                        onChange={(e) => setPPrice(e.target.value)}
                        placeholder="السعر بالجنيه *"
                        className="h-10 rounded-xl border px-3 text-sm font-mono-num"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <input
                        type="number"
                        value={pOrigPrice}
                        onChange={(e) => setPOrigPrice(e.target.value)}
                        placeholder="السعر قبل الخصم (اختياري)"
                        className="h-10 rounded-xl border px-3 text-sm font-mono-num"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <input
                        type="number"
                        value={pBatteryHealth}
                        onChange={(e) => setPBatteryHealth(e.target.value)}
                        placeholder="نسبة البطارية % (للمستعمل)"
                        className="h-10 rounded-xl border px-3 text-sm font-mono-num"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                    </div>

                    <input
                      value={pSpecs}
                      onChange={(e) => setPSpecs(e.target.value)}
                      placeholder="المواصفات الكاملة (الشاشة، الرام، المساحة، الكاميرا، البطارية)"
                      className="h-10 w-full rounded-xl border px-3 text-sm"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                    />

                    {/* Detailed Structured Specs (auto-filled by QR/Barcode scanner or manual) */}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <input
                        value={pScreen}
                        onChange={(e) => setPScreen(e.target.value)}
                        placeholder="الشاشة (مثال: 6.9 OLED 120Hz)"
                        className="h-9 rounded-lg border px-2.5 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <input
                        value={pProcessor}
                        onChange={(e) => setPProcessor(e.target.value)}
                        placeholder="المعالج (مثال: Snapdragon 8 Elite)"
                        className="h-9 rounded-lg border px-2.5 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <input
                        value={pRam}
                        onChange={(e) => setPRam(e.target.value)}
                        placeholder="الرام (مثال: 12GB)"
                        className="h-9 rounded-lg border px-2.5 text-xs font-mono-num"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <input
                        value={pStorage}
                        onChange={(e) => setPStorage(e.target.value)}
                        placeholder="المساحة (مثال: 256GB)"
                        className="h-9 rounded-lg border px-2.5 text-xs font-mono-num"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <input
                        value={pCamera}
                        onChange={(e) => setPCamera(e.target.value)}
                        placeholder="الكاميرا (مثال: 200MP)"
                        className="h-9 rounded-lg border px-2.5 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <input
                        value={pBattery}
                        onChange={(e) => setPBattery(e.target.value)}
                        placeholder="البطارية (مثال: 5000mAh)"
                        className="h-9 rounded-lg border px-2.5 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                    </div>

                    {/* Available Colors (Colors) Selector */}
                    <div
                      className="rounded-xl border p-3 space-y-2.5"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-extrabold">
                          <Palette className="h-4 w-4 text-[#FFCC00]" />
                          <span>الألوان المتوفرة (Colors):</span>
                        </span>
                        <span className="text-[11px] opacity-70">
                          {pColors.length > 0 ? `تم اختيار ${pColors.length} لون` : 'اختر لوناً أو أكثر'}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {PRESET_PHONE_COLORS.map((preset) => {
                          const active = pColors.some(
                            (c) => c.name.toLowerCase() === preset.name.toLowerCase()
                          );
                          return (
                            <button
                              key={preset.name}
                              type="button"
                              onClick={() => handleTogglePresetColor(preset)}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                active
                                  ? 'border-[#FFCC00] bg-[#FFCC00]/15 ring-1 ring-[#FFCC00]'
                                  : 'hover:border-[#FFCC00]/60'
                              }`}
                              style={!active ? { borderColor: 'var(--border-hairline)' } : undefined}
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-black/20 dark:border-white/25"
                                style={{ backgroundColor: preset.hex }}
                              />
                              <span>{preset.name}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="color"
                          value={customColorHex}
                          onChange={(e) => setCustomColorHex(e.target.value)}
                          aria-label="اختر درجة اللون"
                          className="h-9 w-10 cursor-pointer rounded-lg border p-0.5"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        />
                        <input
                          value={customColorName}
                          onChange={(e) => setCustomColorName(e.target.value)}
                          placeholder="أو اكتب اسم لون مخصص (مثال: أخضر تيتانيوم)"
                          className="h-9 flex-1 min-w-[160px] rounded-lg border px-2.5 text-xs"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomColor}
                          className="h-9 rounded-lg bg-[#111317] px-3 text-xs font-extrabold text-[#FFCC00]"
                        >
                          إضافة لون
                        </button>
                      </div>

                      {pColors.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {pColors.map((col, idx) => (
                            <span
                              key={`${col.name}-${idx}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold"
                              style={{
                                borderColor: 'var(--border-hairline)',
                                backgroundColor: 'var(--bg-surface-muted)',
                              }}
                            >
                              <span
                                className="h-3 w-3 rounded-full border border-black/20"
                                style={{ backgroundColor: col.hex || '#64748B' }}
                              />
                              <span>{col.name}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPColors((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-red-500 hover:opacity-80"
                                aria-label={`حذف ${col.name}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Part 9: Tax & Installment Months Fields */}
                    <div
                      className="rounded-xl border p-3 space-y-2.5"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold">حالة الضريبة وعدد الشهور (مربوطة بالذكاء الاصطناعي):</span>
                        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pHasTax}
                            onChange={(e) => setPHasTax(e.target.checked)}
                            className="h-4 w-4 accent-[#FFCC00]"
                          />
                          <span>{pHasTax ? 'نعم — عليه ضريبة' : 'لأ — معفى أو خالص الضريبة'}</span>
                        </label>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <input
                          value={pTaxAmount}
                          onChange={(e) => setPTaxAmount(e.target.value)}
                          placeholder="قيمة الضريبة (مثال: 700 جنيه أو 38.5%)"
                          className="h-9 rounded-lg border px-2.5 text-xs"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                        />
                        <input
                          value={pTaxMonths}
                          onChange={(e) => setPTaxMonths(e.target.value)}
                          placeholder="عدد الشهور / السداد (مثال: 6 شهور)"
                          className="h-9 rounded-lg border px-2.5 text-xs"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                        />
                        <input
                          value={pTaxNotes}
                          onChange={(e) => setPTaxNotes(e.target.value)}
                          placeholder="ملاحظة الضريبة / السداد (اختياري)"
                          className="h-9 rounded-lg border px-2.5 text-xs"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                        />
                      </div>
                    </div>

                    {/* Multi-Image & Video Upload */}
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold hover:border-[#FFCC00]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>رفع صور متعددة ({pImages.length})</span>
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []).slice(0, 4);
                            const urls = await Promise.all(files.map(readFileAsDataUrl));
                            setPImages((prev) => [...prev, ...urls]);
                          }}
                        />
                      </label>
                      <input
                        value={pVideoUrl}
                        onChange={(e) => setPVideoUrl(e.target.value)}
                        placeholder="رابط فيديو تعريفي للمنتج (اختياري)"
                        className="h-9 flex-1 min-w-[180px] rounded-xl border px-3 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                    </div>

                    {pImages.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {pImages.map((imgUrl, idx) => (
                          <div
                            key={`${imgUrl.slice(0, 24)}-${idx}`}
                            className="relative h-16 w-16 overflow-hidden rounded-xl border bg-white/60 p-1"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            <img
                              src={imgUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setPImages((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="h-full w-full object-contain"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPImages((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="حذف الصورة"
                              className="absolute top-0.5 end-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#FFCC00] px-5 py-2 text-xs font-extrabold text-[#111317]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{editingProductId ? 'حفظ تعديل المنتج' : 'حفظ وإضافة المنتج للكتالوج'}</span>
                    </button>
                  </form>

                  {/* Product List & Search */}
                  <div className="space-y-2.5">
                    <input
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="ابحث داخل منتجات الأدمن للتعديل أو الحذف..."
                      className="h-10 w-full rounded-xl border px-3 text-sm"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                    />
                    <div className="max-h-72 overflow-y-auto space-y-2">
                      {filteredAdminProducts.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 rounded-xl border p-3 text-xs"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-extrabold truncate">{p.name}</p>
                            <p className="opacity-75 font-mono-num">
                              {formatEGP(p.price, 'ar')} · {p.hasTax ? `ضريبة: ${p.taxAmount || 'نعم'} (${p.taxInstallmentMonths || '—'})` : 'خالص الضريبة'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditProduct(p)}
                              className="rounded-lg border px-2.5 py-1.5 font-bold hover:border-[#FFCC00]"
                              style={{ borderColor: 'var(--border-hairline)' }}
                            >
                              تعديل
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(p.id)}
                              className="rounded-lg bg-red-600 px-2.5 py-1.5 font-bold text-white"
                            >
                              حذف
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Deleted Products History & Restore */}
                  {deletedProductsHistory.length > 0 && (
                    <div
                      className="rounded-2xl border p-4 space-y-2"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                    >
                      <h4 className="text-xs font-extrabold">
                        سجل المنتجات المحذوفة ({deletedProductsHistory.length}) — محمية من الاستعادة التلقائية
                      </h4>
                      <div className="space-y-1.5">
                        {deletedProductsHistory.map((dp) => (
                          <div key={dp.id} className="flex items-center justify-between text-xs">
                            <span className="truncate">{dp.name}</span>
                            <button
                              type="button"
                              onClick={() => onRestoreProduct(dp.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#FFCC00] px-2.5 py-1 font-extrabold text-[#111317]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>استعادة</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: BRAND TICKER NEWS */}
              {activeTab === 'news' && (
                <div className="space-y-4 max-w-2xl">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!nTitle.trim()) return;
                      const item: TickerNewsItem = {
                        id: `news-${Date.now()}`,
                        brand: nBrand,
                        title: nTitle.trim(),
                        specsSummary: nSpecs.trim() || 'ترقبوا التوفر في وجيه ستور',
                        expectedPrice: nPrice.trim() || undefined,
                        createdAt: new Date().toISOString(),
                      };
                      await onSaveTickerNews([item, ...tickerNews]);
                      setNTitle('');
                      setNSpecs('');
                      setNPrice('');
                    }}
                    className="rounded-2xl border p-4 space-y-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <h3 className="text-sm font-extrabold">إضافة خبر أو نزول موديل جديد للشريط المتحرك</h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <select
                        value={nBrand}
                        onChange={(e) => setNBrand(e.target.value)}
                        className="h-10 rounded-xl border px-3 text-sm font-bold"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      >
                        <option value="Samsung">Samsung</option>
                        <option value="Apple">Apple</option>
                        <option value="Xiaomi">Xiaomi</option>
                        <option value="OPPO">OPPO</option>
                        <option value="Vivo">Vivo</option>
                        <option value="Infinix">Infinix</option>
                      </select>
                      <input
                        required
                        value={nTitle}
                        onChange={(e) => setNTitle(e.target.value)}
                        placeholder="عنوان الخبر أو الموديل *"
                        className="h-10 sm:col-span-2 rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={nSpecs}
                        onChange={(e) => setNSpecs(e.target.value)}
                        placeholder="أبرز المواصفات"
                        className="h-10 rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                      <input
                        value={nPrice}
                        onChange={(e) => setNPrice(e.target.value)}
                        placeholder="السعر المتوقع / الرسمي"
                        className="h-10 rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl bg-[#FFCC00] px-4 py-2 text-xs font-extrabold text-[#111317]"
                    >
                      نشر في شريط الأخبار
                    </button>
                  </form>

                  <div className="space-y-2">
                    {tickerNews.map((n) => (
                      <div
                        key={n.id}
                        className="flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      >
                        <div>
                          <span className="font-extrabold text-[#B58900] dark:text-[#FFCC00]">{n.brand}: </span>
                          <span className="font-bold">{n.title}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSaveTickerNews(tickerNews.filter((x) => x.id !== n.id))}
                          className="text-red-500 font-bold"
                        >
                          حذف
                        </button>
                      </div>
                    ))}
                  </div>

                  {stockAlerts.length > 0 && (
                    <div className="rounded-xl border p-3.5 text-xs space-y-2" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-extrabold">طلبات إشعارات التوفر ({stockAlerts.length})</p>
                        <span className="text-[11px] opacity-70">
                          بانتظار التوفر: {stockAlerts.filter((sa) => !sa.fulfilled).length} • تم الإشعار: {stockAlerts.filter((sa) => sa.fulfilled).length}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {stockAlerts.map((sa) => (
                          <div
                            key={sa.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2"
                            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                          >
                            <div className="min-w-0">
                              <p className="font-bold truncate">{sa.modelTitle}</p>
                              <p className="text-[11px] opacity-75">
                                {sa.source === 'givy_chat' ? 'من محادثة جيفي' : 'من شريط الأخبار'}
                                {sa.phone ? ` • واتساب: ${sa.phone}` : ''}
                                {sa.fulfilledProductName ? ` • توفر: ${sa.fulfilledProductName}` : ''}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                sa.fulfilled
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {sa.fulfilled ? 'تم التوفر والإشعار ✓' : 'بانتظار التوفر 🔔'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: CONTACTS, NUMBERS, HOURS & LINKS */}
              {activeTab === 'contacts' && (
                <div className="space-y-3 max-w-2xl text-xs">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block font-bold mb-1">رقم واتساب الطلبات والتوصيل (لسلة المشتريات)</label>
                      <input
                        value={draftSettings.ordersWhatsApp}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, ordersWhatsApp: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border px-3 text-sm font-mono-num"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">رقم واتساب الاستفسارات العام (للزر العائم)</label>
                      <input
                        value={draftSettings.generalWhatsApp}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, generalWhatsApp: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border px-3 text-sm font-mono-num"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">رقم الاتصال المباشر</label>
                      <input
                        value={draftSettings.directPhone}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, directPhone: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border px-3 text-sm font-mono-num"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">رابط الفرع على خرائط جوجل</label>
                      <input
                        value={draftSettings.mapsUrl}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, mapsUrl: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">ميعاد الفتح (يقرأه الذكاء الاصطناعي)</label>
                      <input
                        value={draftSettings.openingHour}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, openingHour: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">ميعاد القفل (يقرأه الذكاء الاصطناعي)</label>
                      <input
                        value={draftSettings.closingHour}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, closingHour: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border px-3 text-sm"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">عنوان المحل التفصيلي</label>
                    <input
                      value={draftSettings.address}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, address: e.target.value })
                      }
                      className="h-10 w-full rounded-xl border px-3 text-sm"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={draftSettings.facebookUrl}
                      onChange={(e) => setDraftSettings({ ...draftSettings, facebookUrl: e.target.value })}
                      placeholder="رابط فيسبوك"
                      className="h-10 rounded-xl border px-3 text-sm"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                    />
                    <input
                      value={draftSettings.tiktokUrl}
                      onChange={(e) => setDraftSettings({ ...draftSettings, tiktokUrl: e.target.value })}
                      placeholder="رابط تيك توك"
                      className="h-10 rounded-xl border px-3 text-sm"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                    />
                    <input
                      value={draftSettings.instagramUrl}
                      onChange={(e) => setDraftSettings({ ...draftSettings, instagramUrl: e.target.value })}
                      placeholder="رابط إنستغرام"
                      className="h-10 rounded-xl border px-3 text-sm"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                    />
                    <input
                      value={draftSettings.youtubeUrl}
                      onChange={(e) => setDraftSettings({ ...draftSettings, youtubeUrl: e.target.value })}
                      placeholder="رابط يوتيوب"
                      className="h-10 rounded-xl border px-3 text-sm"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                    />
                  </div>
                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleSaveSettingsClick}
                      className="min-h-[44px] rounded-xl bg-[#FFCC00] px-6 py-2.5 text-sm font-extrabold text-[#111317]"
                    >
                      حفظ الأرقام والمواعيد
                    </button>
                    {savedFeedback && (
                      <span className="text-xs font-bold text-emerald-600">{savedFeedback}</span>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: ORDERS INBOX (TRIGGERS AI NOTIFICATIONS ON SHIPPED/DELIVERED) */}
              {activeTab === 'orders' && (
                <div className="space-y-3">
                  {orders.length === 0 ? (
                    <p className="py-10 text-center text-sm opacity-75">لا توجد طلبات واردة حتى الآن.</p>
                  ) : (
                    orders.map((o) => (
                      <div
                        key={o.id}
                        className="rounded-xl border p-4 space-y-2.5 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold font-mono-num text-[#B58900] dark:text-[#FFCC00]">
                            {o.trackingCode} — {o.customerName}
                          </span>
                          <span className="font-extrabold font-mono-num">{formatEGP(o.total, 'ar')}</span>
                        </div>
                        <p className="opacity-85">
                          {o.governorate} · {o.address} · هاتف: <span className="font-mono-num">{o.phone}</span>
                        </p>
                        <p className="font-bold">
                          {o.items.map((i) => `${i.name} (×${i.quantity})`).join('، ')}
                        </p>
                        {o.notes && <p className="opacity-75">ملاحظات: {o.notes}</p>}

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {(
                            [
                              { s: 'new', label: 'طلب جديد' },
                              { s: 'shipped', label: 'تم شحن الطلب' },
                              { s: 'delivered', label: 'تم التوصيل والاستلام' },
                              { s: 'cancelled', label: 'ملغي' },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.s}
                              type="button"
                              onClick={() => onUpdateOrderStatus(o.id, btn.s)}
                              className={`min-h-[34px] rounded-lg px-3 py-1 font-extrabold transition ${
                                o.status === btn.s
                                  ? 'bg-[#FFCC00] text-[#111317]'
                                  : 'border hover:border-[#FFCC00]'
                              }`}
                              style={o.status !== btn.s ? { borderColor: 'var(--border-hairline)' } : undefined}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 6: AI BUG REPORTS INBOX */}
              {activeTab === 'reports' && (
                <div className="space-y-3">
                  {userReports.length === 0 ? (
                    <p className="py-10 text-center text-sm opacity-75">
                      لا توجد بلاغات تقنية مسجلة من العملاء.
                    </p>
                  ) : (
                    userReports.map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      >
                        <div>
                          <p className="font-extrabold">{r.message}</p>
                          <p className="mt-1 opacity-70">
                            الحالة: {r.status === 'resolved' ? 'تم الحل ✅' : 'بلاغ مفتوح 🔴'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {r.status !== 'resolved' && (
                            <button
                              type="button"
                              onClick={() => onResolveReport(r.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>تم الحل</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteReport(r.id)}
                            className="rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white"
                          >
                            حذف البلاغ
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 7: CLOUD SYNC & APP HEALTH MONITOR */}
              {activeTab === 'health' && (
                <div className="space-y-4">
                  <div
                    className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm font-extrabold">
                        <Cloud
                          className={`h-5 w-5 ${
                            cloudSyncStatus.state === 'synced' && !cloudSyncStatus.fromCache
                              ? 'text-emerald-500'
                              : 'text-amber-500'
                          }`}
                        />
                        <span>
                          المزامنة السحابية للمتجر (Firestore:{' '}
                          <span className="font-mono-num">{cloudSyncStatus.projectId}</span>)
                        </span>
                      </div>
                      <p className="text-xs opacity-80">
                        المسار السحابي: <span className="font-mono-num font-bold">wageeh_mobile_store/main_data</span> · الحالة:{' '}
                        <span className="font-bold">
                          {cloudSyncStatus.state === 'synced' && !cloudSyncStatus.fromCache
                            ? 'متصل ومحدّث لحظياً ✅'
                            : cloudSyncStatus.fromCache
                              ? 'متصل من الذاكرة المؤقتة (جاري المزامنة)'
                              : 'جاري الاتصال بالسحابة...'}
                        </span>
                      </p>
                      {cloudSyncMsg && (
                        <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          {cloudSyncMsg}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={cloudSyncLoading}
                      onClick={async () => {
                        setCloudSyncLoading(true);
                        setCloudSyncMsg('');
                        const res = await onVerifyCloudSync();
                        setCloudSyncMsg(res.message);
                        setCloudSyncLoading(false);
                      }}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#FFCC00] px-4 py-2 text-xs font-extrabold text-[#111317] disabled:opacity-60"
                    >
                      <RefreshCw className={`h-4 w-4 ${cloudSyncLoading ? 'animate-spin' : ''}`} />
                      <span>فحص ومزامنة السحابة الآن</span>
                    </button>
                  </div>

                  {/* GIVY STANDALONE CHAT CLOUD SYNC CONFIG */}
                  <div
                    className="rounded-2xl border p-4 space-y-4"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <h3 className="flex items-center gap-2 text-sm font-extrabold">
                          <Bot className="h-4 w-4 text-[#FFCC00]" />
                          <span>إعدادات شات جيفي المستقل (متزامنة عبر Firestore)</span>
                        </h3>
                        <p className="text-[11px] opacity-75">
                          المسار السحابي:{' '}
                          <span dir="ltr" className="inline-block font-mono-num font-bold">
                            wageeh_mobile_store/main_data → givyConfig (v{draftGivyConfig.version})
                          </span>
                          {' · '}واجهة شات جاهزة للربط مستقبلاً وتعمل حالياً في الوضع المستقل للجميع.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{draftGivyConfig.enabled ? 'مفعل للجميع · جاهز للربط ✅' : 'مخفي مؤقتاً'}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <label className="flex items-center justify-between gap-2 rounded-xl border p-3 cursor-pointer" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}>
                        <span className="font-bold">إظهار وتفعيل شات جيفي للجميع</span>
                        <input
                          type="checkbox"
                          checked={draftGivyConfig.enabled}
                          onChange={(e) =>
                            setDraftGivyConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[#FFCC00]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded-xl border p-3 cursor-pointer" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}>
                        <span className="font-bold">تفعيل الفحص والإصلاح الذاتي للواجهة</span>
                        <input
                          type="checkbox"
                          checked={draftGivyConfig.adaptiveThinkingEnabled}
                          onChange={(e) =>
                            setDraftGivyConfig((prev) => ({
                              ...prev,
                              adaptiveThinkingEnabled: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[#FFCC00]"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label htmlFor="admin-givy-reasoning-mode" className="block font-extrabold mb-1">
                          نمط الاستجابة الافتراضي للشات
                        </label>
                        <select
                          id="admin-givy-reasoning-mode"
                          value={draftGivyConfig.defaultReasoningMode}
                          onChange={(e) =>
                            setDraftGivyConfig((prev) => ({
                              ...prev,
                              defaultReasoningMode: e.target.value as GivyCloudReasoningMode,
                            }))
                          }
                          className="h-10 w-full rounded-xl border px-3 font-bold"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                        >
                          <option value="auto">تلقائي ذكي</option>
                          <option value="fast">سريع</option>
                          <option value="balanced">متوازن</option>
                          <option value="deep">عميق</option>
                          <option value="maximum">أقصى تفصيل</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="admin-givy-custom-instructions" className="block text-xs font-extrabold mb-1">
                          تعليمات إضافية لجيفي عبر المتجر (اختياري)
                        </label>
                        <input
                          id="admin-givy-custom-instructions"
                          type="text"
                          value={draftGivyConfig.customStoreInstructions || ''}
                          onChange={(e) =>
                            setDraftGivyConfig((prev) => ({
                              ...prev,
                              customStoreInstructions: e.target.value,
                            }))
                          }
                          placeholder="مثال: ركز على عروض الأقساط والهدايا المتوفرة..."
                          className="h-10 w-full rounded-xl border px-3 text-xs outline-none focus:border-[#FFCC00]"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={givySaveBusy || !onSaveGivyConfig}
                        onClick={async () => {
                          if (!onSaveGivyConfig) return;
                          setGivySaveBusy(true);
                          setGivySaveMsg('');
                          try {
                            const normalized = normalizeGivyCloudConfig({
                              ...draftGivyConfig,
                              updatedAt: new Date().toISOString(),
                            });
                            setDraftGivyConfig(normalized);
                            await onSaveGivyConfig(normalized);
                            setGivySaveMsg('تم حفظ ومزامنة إعدادات جيفي في Firestore للجميع ✓');
                          } finally {
                            setGivySaveBusy(false);
                          }
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#FFCC00] px-4 py-2 text-xs font-extrabold text-[#111317] disabled:opacity-60"
                      >
                        <Cloud className="h-4 w-4" />
                        <span>حفظ ومزامنة إعدادات جيفي في Firestore</span>
                      </button>
                      {givySaveMsg && (
                        <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          {givySaveMsg}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <div>
                      <h3 className="text-sm font-extrabold">نظام المراقبة الصحية والإصلاح الذاتي التلقائي</h3>
                      <p className="text-xs opacity-75">
                        يراقب خدمة الشات ومزامنة Firestore ويعالج الأعطال المؤقتة بأمان دون المساس بسلة المشتريات أو ذاكرة العملاء.
                      </p>
                      {recoveryNotice && (
                        <p className="mt-1 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          {recoveryNotice}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={recoveryBusy}
                      onClick={async () => {
                        setRecoveryBusy(true);
                        setRecoveryNotice('');
                        try {
                          const outcome = await runSafeRecoverySequence({
                            moduleId: 'givy_chat',
                            userPrompt: 'admin_health_check',
                            currentHealth: moduleHealth || ({} as Record<AppModuleId, ModuleHealthInfo>),
                            isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
                            catalogCount: products.length,
                            kbCount: products.length,
                            onUpdateHealth: onUpdateModuleHealth,
                            probeBackend: () => probeServerChatConnection(),
                            resyncCloud: async () => {
                              const res = await onVerifyCloudSync();
                              return { ok: res.ok };
                            },
                          });
                          setRecoveryNotice(
                            outcome.finalStatus === 'HEALTHY'
                              ? 'تم الفحص والإصلاح الذاتي وإعادة مزامنة Firestore وخدمة الشات بنجاح ✓'
                              : 'تم الفحص وتفعيل وضع الاحتياط الآمن بنجاح ✓'
                          );
                        } finally {
                          setRecoveryBusy(false);
                        }
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#FFCC00] px-4 py-2 text-xs font-extrabold text-[#111317]"
                    >
                      <RefreshCw className={`h-4 w-4 ${recoveryBusy ? 'animate-spin' : ''}`} />
                      <span>تشغيل فحص واسترداد آمن الآن</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {Object.values(moduleHealth || {}).map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border p-3 text-xs space-y-1"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold">{m.nameAr}</span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                              m.status === 'HEALTHY'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : m.status === 'RECOVERING' || m.status === 'DEGRADED'
                                  ? 'bg-amber-500/15 text-amber-600'
                                  : 'bg-red-500/15 text-red-600'
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                        <p className="opacity-70 text-[11px] font-mono-num">
                          Circuit: {m.circuitBreaker} · Fails: {m.consecutiveFailures}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold">سجل الحوادث المنقح (Sanitized Incidents · {incidents.length})</h4>
                    {incidents.length === 0 ? (
                      <p className="text-xs opacity-70">لا توجد حوادث تقنية مسجلة في هذه الجلسة ✅</p>
                    ) : (
                      incidents.slice(0, 10).map((inc) => (
                        <div
                          key={inc.id}
                          className="rounded-xl border p-3 text-xs space-y-1"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                        >
                          <p className="font-extrabold">
                            [{inc.moduleId}] {inc.errorCode} · {inc.recoveryOutcome}
                          </p>
                          <p className="opacity-80">{inc.sanitizedSummary}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 8: SECURITY (10-DIGIT PIN) */}
              {activeTab === 'security' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!/^\d{10}$/.test(newPin)) {
                      setPinSaveMsg('يجب أن يتكون الرمز السري من 10 أرقام بالضبط.');
                      return;
                    }
                    await onUpdateAdminPin(newPin);
                    setNewPin('');
                    setPinSaveMsg('تم تحديث الرمز السري وحفظه سحابياً في Firestore بنجاح ✓');
                    setTimeout(() => setPinSaveMsg(''), 3000);
                  }}
                  className="max-w-md space-y-3"
                >
                  <h3 className="text-sm font-extrabold">تغيير الرمز السري للوحة الإدارة (10 أرقام)</h3>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={10}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                    placeholder="أدخل 10 أرقام جديدة"
                    className="h-11 w-full rounded-xl border px-3 text-sm font-mono-num tracking-widest"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-muted)' }}
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-xl bg-[#FFCC00] px-5 py-2 text-xs font-extrabold text-[#111317]"
                  >
                    حفظ الرمز السري الجديد
                  </button>
                  {pinSaveMsg && <p className="text-xs font-bold text-emerald-600">{pinSaveMsg}</p>}
                </form>
              )}
            </div>
          </>
        )}
      </div>

      <AdminBarcodeScannerModal
        isOpen={scannerOpen}
        lang={lang}
        onClose={() => setScannerOpen(false)}
        onProductExtracted={handleBarcodeExtracted}
      />
    </div>
  );
};
