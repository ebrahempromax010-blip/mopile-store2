import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ADMIN_PIN,
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_TICKER_NEWS,
  DEFAULT_WALLPAPERS,
  OFFICIAL_LOGO_URL,
} from './data/defaultCatalog';
import {
  FIREBASE_PROJECT_ID,
  loadCloudData,
  saveCloudData,
  subscribeCloudData,
  verifyCloudConnection,
} from './lib/firebase';
import type {
  AccentColor,
  BrandCategory,
  CartItem,
  ChatMessage,
  CloudSyncStatus,
  GivyCloudConfig,
  Language,
  Order,
  OrderStatus,
  Product,
  SortByOption,
  StockAlertSubscription,
  StoreCloudData,
  StoreSettings,
  ThemeMode,
  TickerNewsItem,
  UserNotification,
  UserReport,
} from './types/store';
import type { AppModuleId, IncidentReport, ModuleHealthInfo, SessionMemoryState } from './types/givy';
import {
  buildPersonalizedWelcomeMessage,
  clearLegacyGivyCaches,
  getOrCreateIsolatedSessionId,
  loadIsolatedUserMemory,
  mergeSessionMemories,
  normalizeAccountSlug,
  normalizePhoneKey,
  recordSessionOpenInMemory,
  resolveCustomerMemoryDocPaths,
  saveIsolatedUserMemory,
} from './utils/conversationMemory';
import {
  DEFAULT_GIVY_CLOUD_CONFIG,
  normalizeGivyCloudConfig,
  shouldPublishGivyCloudUpgrade,
} from './utils/givyCloudConfig';
import {
  createInitialModuleHealth,
  POST_RECOVERY_NOTICE_SESSION_KEY,
} from './utils/selfRecovery';
import {
  resetRemoteGivyConversation,
  syncCustomerMemoryWithServer,
} from './services/givyApiClient';
import {
  filterProducts,
  formatEGP,
  isDarkEffectiveTheme,
  mergeCatalogWithDefaults,
  removeProductCleanly,
  resolveEffectiveTheme,
  restoreDeletedProduct,
} from './utils/storeLogic';
import {
  matchAndFulfillStockAlerts,
  normalizeModelMatchKey,
  upsertGivyStockAlert,
} from './utils/stockAlertsLogic';
import { sendBrowserNotificationIfPermitted } from './utils/permissions';
import { useOnlineStatus } from './utils/pwa';
import { Header } from './components/Header';
import { LiveBrandTicker } from './components/LiveBrandTicker';
import { PromoCinemaBox } from './components/PromoCinemaBox';
import { CircularHubs, type HubKey } from './components/CircularHubs';
import { ProductGrid } from './components/ProductGrid';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SmartToolsModal, type SmartToolKey } from './components/SmartToolsModal';
import { CartDrawer } from './components/CartDrawer';
import { UserSettingsModal } from './components/UserSettingsModal';
import { AIAssistantWidget } from './components/AIAssistantWidget';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { AdminPanel } from './components/AdminPanel';
import { BottomCircularDock } from './components/BottomCircularDock';

const LOCAL_CACHE_KEY = 'wageeh_store_cache_v1';
const USER_PREFS_KEY = 'wageeh_user_prefs_v1';

interface UserPrefs {
  lang: Language;
  themeMode: ThemeMode;
  accentColor?: AccentColor;
  wallpaperId: string;
  wishlistIds: string[];
  cart: Array<{ productId: string; quantity: number }>;
  notifications: UserNotification[];
}

function loadUserPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(USER_PREFS_KEY);
    if (raw) return JSON.parse(raw) as UserPrefs;
  } catch {
    // ignore
  }
  return {
    lang: 'ar',
    themeMode: 'auto',
    accentColor: 'gold',
    wallpaperId: 'wp-wageeh-watermark',
    wishlistIds: [],
    cart: [],
    notifications: [],
  };
}

function loadCachedCloud(): Partial<StoreCloudData> {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (raw) return JSON.parse(raw) as Partial<StoreCloudData>;
  } catch {
    // ignore
  }
  return {};
}

export default function App() {
  const isOnline = useOnlineStatus();
  const initialPrefs = useMemo(() => loadUserPrefs(), []);
  const initialCache = useMemo(() => loadCachedCloud(), []);

  const sanitizeSettings = (raw?: Partial<StoreSettings>): StoreSettings => {
    const merged = raw ? { ...DEFAULT_STORE_SETTINGS, ...raw } : DEFAULT_STORE_SETTINGS;
    if (merged.promoVideoUrl && /^blob:/i.test(merged.promoVideoUrl.trim())) {
      merged.promoVideoUrl = '';
    }
    return merged;
  };

  // Store cloud-synced state
  const [settings, setSettings] = useState<StoreSettings>(() =>
    sanitizeSettings(initialCache.settings)
  );
  const [deletedDefaultIds, setDeletedDefaultIds] = useState<string[]>(
    initialCache.deletedDefaultIds || []
  );
  const [deletedProductsHistory, setDeletedProductsHistory] = useState<Product[]>(
    initialCache.deletedProductsHistory || []
  );
  const [products, setProducts] = useState<Product[]>(() =>
    mergeCatalogWithDefaults(
      DEFAULT_PRODUCTS,
      initialCache.products,
      initialCache.deletedDefaultIds || []
    )
  );
  const [tickerNews, setTickerNews] = useState<TickerNewsItem[]>(
    initialCache.tickerNews?.length ? initialCache.tickerNews : DEFAULT_TICKER_NEWS
  );
  const [orders, setOrders] = useState<Order[]>(initialCache.orders || []);
  const [userReports, setUserReports] = useState<UserReport[]>(initialCache.userReports || []);
  const [stockAlerts, setStockAlerts] = useState<StockAlertSubscription[]>(
    initialCache.stockAlerts || []
  );
  const [givyConfig, setGivyConfig] = useState<GivyCloudConfig>(() =>
    normalizeGivyCloudConfig(initialCache.givyConfig)
  );
  const givyUpgradePublishedRef = useRef(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>({
    state: 'connecting',
    fromCache: true,
    knowledgeCount: 0,
    projectId: FIREBASE_PROJECT_ID,
  });
  const [adminPin, setAdminPin] = useState<string>(
    initialCache.adminPin && initialCache.adminPin !== '1020304050'
      ? initialCache.adminPin
      : DEFAULT_ADMIN_PIN
  );

  // User local state
  const [lang, setLang] = useState<Language>(initialPrefs.lang);
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialPrefs.themeMode);
  const [accentColor, setAccentColor] = useState<AccentColor>(initialPrefs.accentColor || 'gold');
  const [selectedWallpaperId, setSelectedWallpaperId] = useState<string>(initialPrefs.wallpaperId);
  const [wishlistIds, setWishlistIds] = useState<string[]>(initialPrefs.wishlistIds);
  const [notifications, setNotifications] = useState<UserNotification[]>(
    initialPrefs.notifications || []
  );
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    const map = new Map(products.map((p) => [p.id, p]));
    return (initialPrefs.cart || [])
      .map((c) => {
        const prod = map.get(c.productId);
        return prod ? { product: prod, quantity: c.quantity } : null;
      })
      .filter((x): x is CartItem => x !== null);
  });

  // Navigation & Modal state
  const [activeHub, setActiveHub] = useState<HubKey>('home');
  const [selectedCategory, setSelectedCategory] = useState<BrandCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [taxFilter, setTaxFilter] = useState<'all' | 'exempt' | 'taxed'>('all');
  const [sortBy, setSortBy] = useState<SortByOption>('featured');
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [compareList, setCompareList] = useState<Product[]>([]);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<SmartToolKey>('compare');
  const [cartOpen, setCartOpen] = useState(false);
  const [userSettingsOpen, setUserSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const isolatedSessionId = useMemo(() => getOrCreateIsolatedSessionId(), []);
  const initialMemoryLoad = useMemo(
    () => loadIsolatedUserMemory(isolatedSessionId),
    [isolatedSessionId]
  );
  const [sessionMemory, setSessionMemory] = useState<SessionMemoryState>(() => {
    const base = initialMemoryLoad.memory;
    if (base.deviceLabel || typeof navigator === 'undefined') return base;
    const ua = navigator.userAgent || '';
    const deviceLabel = /Android/i.test(ua)
      ? 'Android Browser'
      : /iPhone|iPad|iPod/i.test(ua)
        ? 'iOS Browser'
        : 'Desktop Browser';
    return { ...base, deviceLabel };
  });
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    buildPersonalizedWelcomeMessage(initialMemoryLoad.memory, givyConfig, initialPrefs.lang),
  ]);
  const lastCloudMemorySigRef = useRef<string>('');
  const lastHydratedKeyRef = useRef<string>('');
  const sessionMemoryRef = useRef<SessionMemoryState>(sessionMemory);
  sessionMemoryRef.current = sessionMemory;
  const [moduleHealth, setModuleHealth] = useState<Record<AppModuleId, ModuleHealthInfo>>(
    () => createInitialModuleHealth()
  );
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const deliveredAlertIdsRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = localStorage.getItem('givy_delivered_alerts_v1');
        return new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
      } catch {
        return new Set<string>();
      }
    })()
  );

  const deliverFulfilledStockAlerts = (alerts: StockAlertSubscription[]) => {
    const matchesForThisUser = alerts.filter(
      (sa) =>
        sa.fulfilled === true &&
        !deliveredAlertIdsRef.current.has(sa.id) &&
        (!sa.requesterSessionId || sa.requesterSessionId === isolatedSessionId)
    );
    if (matchesForThisUser.length === 0) return;

    for (const sa of matchesForThisUser) {
      deliveredAlertIdsRef.current.add(sa.id);
      const productLabel = sa.fulfilledProductName || sa.modelTitle;
      const priceLabel = sa.fulfilledProductPrice
        ? ` بسعر ${formatEGP(sa.fulfilledProductPrice, 'ar')}`
        : '';
      const notifTitle = `توفر الآن: ${productLabel} 🎉`;
      const notifBody = `الموديل اللي سألت عنه (${sa.modelTitle}) وصل مخزون وجيه ستور الآن${priceLabel}! تقدر تطلبه فوراً.`;

      setNotifications((prev) => [
        {
          id: `notif-restock-${sa.id}`,
          title: notifTitle,
          body: notifBody,
          type: 'restock',
          read: false,
          createdAt: sa.fulfilledAt || new Date().toISOString(),
        },
        ...prev,
      ]);

      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai-restock-${sa.id}`,
          sender: 'ai',
          text: `🔔🎉 **خبر حلو يا فندم!** الموديل **${productLabel}** اللي سألت عنه قبل كده وطلبت إشعاره توفر الآن رسمياً في مخزون وجيه ستور${priceLabel}! ❤️📱\nتقدر تطلبه دلوقتي أو تسألني عن تفاصيله وضريبته فوراً!`,
          timestamp: sa.fulfilledAt || new Date().toISOString(),
          isOrderNotification: true,
        },
      ]);

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(notifTitle, { body: notifBody });
        } catch {
          // ignore notification constructor errors in restricted iframes
        }
      }
    }

    try {
      localStorage.setItem(
        'givy_delivered_alerts_v1',
        JSON.stringify(Array.from(deliveredAlertIdsRef.current).slice(-200))
      );
    } catch {
      // ignore storage quota errors
    }
  };

  // Clean up obsolete legacy AI cache keys once on boot & check post-recovery notice
  useEffect(() => {
    clearLegacyGivyCaches();
    try {
      const savedNotice = sessionStorage.getItem(POST_RECOVERY_NOTICE_SESSION_KEY);
      if (savedNotice) {
        sessionStorage.removeItem(POST_RECOVERY_NOTICE_SESSION_KEY);
        setAiOpen(true);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ai-post-rec-${Date.now()}`,
            sender: 'ai',
            text: savedNotice,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    } catch {
      // ignore sessionStorage restrictions
    }
  }, []);

  // Hydrate & merge customer long-term memory across browser, phone, and account docs
  useEffect(() => {
    const hydrateKey = `${isolatedSessionId}|${sessionMemory.customerPhone || ''}|${sessionMemory.accountHandle || ''}`;
    if (lastHydratedKeyRef.current === hydrateKey) return;
    lastHydratedKeyRef.current = hydrateKey;

    let active = true;
    const snapshot = sessionMemoryRef.current;
    const { allDocPaths } = resolveCustomerMemoryDocPaths(snapshot);

    void Promise.all([
      syncCustomerMemoryWithServer(snapshot),
      ...allDocPaths.map((docPath) => loadCloudData(docPath)),
    ])
      .then(([serverSync, ...clientDocs]) => {
        if (!active) return;
        let merged = sessionMemoryRef.current;
        if (serverSync?.memory) {
          merged = mergeSessionMemories(merged, serverSync.memory);
        }
        for (const docData of clientDocs) {
          if (docData && typeof docData === 'object') {
            merged = mergeSessionMemories(merged, docData as Partial<SessionMemoryState>);
          }
        }
        const beforeSig = JSON.stringify({
          n: sessionMemoryRef.current.customerName,
          p: sessionMemoryRef.current.customerPhone,
          a: sessionMemoryRef.current.accountHandle,
          g: sessionMemoryRef.current.customerGovernorate,
          b: sessionMemoryRef.current.lastBudgetEgp,
          s: sessionMemoryRef.current.rollingLongTermSummary,
          t: sessionMemoryRef.current.turnCount,
          m: sessionMemoryRef.current.interestedModels,
        });
        const afterSig = JSON.stringify({
          n: merged.customerName,
          p: merged.customerPhone,
          a: merged.accountHandle,
          g: merged.customerGovernorate,
          b: merged.lastBudgetEgp,
          s: merged.rollingLongTermSummary,
          t: merged.turnCount,
          m: merged.interestedModels,
        });
        if (afterSig !== beforeSig) {
          lastCloudMemorySigRef.current = afterSig;
          setSessionMemory(merged);
          setChatMessages((prev) =>
            prev.length === 1 && prev[0]?.sender === 'ai'
              ? [buildPersonalizedWelcomeMessage(merged, givyConfig, lang)]
              : prev
          );
        }
      })
      .catch(() => {
        // non-blocking fallback to local memory
      });

    return () => {
      active = false;
    };
  }, [isolatedSessionId, sessionMemory.customerPhone, sessionMemory.accountHandle]);

  // Persist Infinite Long-Term Memory locally + sync across browser/phone/account in Firestore
  useEffect(() => {
    saveIsolatedUserMemory(isolatedSessionId, sessionMemory, []);

    const hasPersistableData =
      sessionMemory.turnCount > 0 ||
      Boolean(sessionMemory.customerPhone) ||
      Boolean(sessionMemory.accountHandle) ||
      Boolean(sessionMemory.customerName) ||
      (sessionMemory.interestedModels && sessionMemory.interestedModels.length > 0);
    if (!hasPersistableData) return;

    const sig = JSON.stringify({
      n: sessionMemory.customerName,
      p: sessionMemory.customerPhone,
      a: sessionMemory.accountHandle,
      g: sessionMemory.customerGovernorate,
      b: sessionMemory.lastBudgetEgp,
      s: sessionMemory.rollingLongTermSummary,
      t: sessionMemory.turnCount,
      m: sessionMemory.interestedModels,
    });
    if (sig === lastCloudMemorySigRef.current) return;

    const timer = window.setTimeout(() => {
      lastCloudMemorySigRef.current = sig;
      const { allDocPaths } = resolveCustomerMemoryDocPaths(sessionMemory);
      for (const docPath of allDocPaths) {
        void saveCloudData(sessionMemory, docPath).catch(() => undefined);
      }
      void syncCustomerMemoryWithServer(sessionMemory);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [isolatedSessionId, sessionMemory]);

  // Apply Language RTL/LTR
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Apply 6 Lighting Themes + Accent Color to <html>
  useEffect(() => {
    const applyTheme = () => {
      const effective = resolveEffectiveTheme(themeMode);
      const root = document.documentElement;
      root.classList.remove(
        'theme-day',
        'theme-evening',
        'theme-sky',
        'theme-modern-dark',
        'theme-amoled',
        'dark'
      );
      root.classList.add(`theme-${effective}`);
      if (isDarkEffectiveTheme(effective)) {
        root.classList.add('dark');
      }
      root.setAttribute('data-accent', accentColor);
    };
    applyTheme();
    if (themeMode === 'auto') {
      const timer = setInterval(applyTheme, 60000);
      return () => clearInterval(timer);
    }
  }, [themeMode, accentColor]);

  // Persist user preferences locally
  useEffect(() => {
    try {
      const payload: UserPrefs = {
        lang,
        themeMode,
        accentColor,
        wallpaperId: selectedWallpaperId,
        wishlistIds,
        cart: cartItems.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        notifications,
      };
      localStorage.setItem(USER_PREFS_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [lang, themeMode, accentColor, selectedWallpaperId, wishlistIds, cartItems, notifications]);

  // Cache cloud data locally
  useEffect(() => {
    try {
      const cache: Partial<StoreCloudData> = {
        settings,
        products,
        deletedDefaultIds,
        deletedProductsHistory,
        tickerNews,
        orders,
        userReports,
        stockAlerts,
        givyConfig,
        adminPin,
      };
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // ignore
    }
  }, [
    settings,
    products,
    deletedDefaultIds,
    deletedProductsHistory,
    tickerNews,
    orders,
    userReports,
    stockAlerts,
    givyConfig,
    adminPin,
  ]);

  // Subscribe to Firebase Firestore real-time cloud sync (shared across ALL users worldwide)
  useEffect(() => {
    const unsub = subscribeCloudData(
      (cloud, meta) => {
        const c = (cloud || {}) as Partial<StoreCloudData>;
        if (c.settings) {
          setSettings(sanitizeSettings(c.settings));
        }
        const nextDeletedIds = Array.isArray(c.deletedDefaultIds) ? c.deletedDefaultIds : [];
        if (Array.isArray(c.deletedDefaultIds)) {
          setDeletedDefaultIds(nextDeletedIds);
        }
        if (Array.isArray(c.deletedProductsHistory)) {
          setDeletedProductsHistory(c.deletedProductsHistory);
        }
        if (Array.isArray(c.products)) {
          setProducts(mergeCatalogWithDefaults(DEFAULT_PRODUCTS, c.products, nextDeletedIds));
        }
        if (Array.isArray(c.tickerNews) && c.tickerNews.length > 0) {
          setTickerNews(c.tickerNews);
        }
        if (Array.isArray(c.orders)) {
          setOrders(c.orders);
        }
        if (Array.isArray(c.userReports)) {
          setUserReports(c.userReports);
        }
        if (Array.isArray(c.stockAlerts)) {
          setStockAlerts(c.stockAlerts);
          deliverFulfilledStockAlerts(c.stockAlerts);
        }
        if (c.givyConfig) {
          const normalized = normalizeGivyCloudConfig(c.givyConfig);
          setGivyConfig(normalized);
        }
        if (!meta.fromCache && !givyUpgradePublishedRef.current && shouldPublishGivyCloudUpgrade(c)) {
          givyUpgradePublishedRef.current = true;
          const normalizedGivy = normalizeGivyCloudConfig({
            ...(c.givyConfig || DEFAULT_GIVY_CLOUD_CONFIG),
            updatedAt: new Date().toISOString(),
          });
          setGivyConfig(normalizedGivy);
          void persistCloudPatch({ givyConfig: normalizedGivy });
        }
        if (
          typeof c.adminPin === 'string' &&
          c.adminPin.length === 10 &&
          c.adminPin !== '1020304050'
        ) {
          setAdminPin(c.adminPin);
        }

        setCloudSyncStatus({
          state: meta.fromCache ? 'connecting' : 'synced',
          fromCache: meta.fromCache,
          lastSyncedAt: new Date().toISOString(),
          knowledgeCount: Array.isArray(c.products) ? c.products.length : products.length,
          projectId: FIREBASE_PROJECT_ID,
        });
      },
      (err) => {
        setCloudSyncStatus((prev) => ({
          ...prev,
          state: navigator.onLine ? 'error' : 'offline',
          errorMessage: err instanceof Error ? err.message : 'Sync interrupted',
        }));
      }
    );
    return () => unsub();
  }, []);

  const persistCloudPatch = async (patch: Partial<StoreCloudData>) => {
    try {
      await Promise.race([
        saveCloudData({
          ...patch,
          lastUpdated: new Date().toISOString(),
        }),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {
      // IndexedDB persistence + localStorage cache still preserve changes offline
    }
  };

  const applyFreshCloudSnapshot = (c: Partial<StoreCloudData>) => {
    if (c.settings) {
      setSettings(sanitizeSettings(c.settings));
    }
    const nextDeletedIds = Array.isArray(c.deletedDefaultIds) ? c.deletedDefaultIds : deletedDefaultIds;
    if (Array.isArray(c.deletedDefaultIds)) {
      setDeletedDefaultIds(nextDeletedIds);
    }
    if (Array.isArray(c.deletedProductsHistory)) {
      setDeletedProductsHistory(c.deletedProductsHistory);
    }
    if (Array.isArray(c.products)) {
      setProducts(mergeCatalogWithDefaults(DEFAULT_PRODUCTS, c.products, nextDeletedIds));
    }
    if (Array.isArray(c.tickerNews) && c.tickerNews.length > 0) {
      setTickerNews(c.tickerNews);
    }
    if (Array.isArray(c.orders)) {
      setOrders(c.orders);
    }
    if (Array.isArray(c.userReports)) {
      setUserReports(c.userReports);
    }
    if (Array.isArray(c.stockAlerts)) {
      setStockAlerts(c.stockAlerts);
      deliverFulfilledStockAlerts(c.stockAlerts);
    }
    if (c.givyConfig) {
      const normalized = normalizeGivyCloudConfig(c.givyConfig);
      setGivyConfig(normalized);
    }
  };

  // Safe read-only Firestore re-sync used by autonomous self-healing for visitors
  const handleResyncStoreFromCloud = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const check = await verifyCloudConnection();
      if (!check.ok) {
        const errMsg = check.error || 'Cloud fetch failed';
        setCloudSyncStatus((prev) => ({
          ...prev,
          state: navigator.onLine ? 'error' : 'offline',
          errorMessage: errMsg,
        }));
        return { ok: false, message: errMsg };
      }
      if (check.exists && check.data) {
        applyFreshCloudSnapshot(check.data as Partial<StoreCloudData>);
      }
      setCloudSyncStatus({
        state: 'synced',
        fromCache: false,
        lastSyncedAt: new Date().toISOString(),
        knowledgeCount: Array.isArray(check.data?.products)
          ? (check.data?.products as unknown[]).length
          : products.length,
        projectId: FIREBASE_PROJECT_ID,
      });
      return { ok: true, message: 'Firestore synced' };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Cloud resync error' };
    }
  };

  const handleVerifyCloudSync = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const check = await verifyCloudConnection();
      if (!check.ok || !check.exists) {
        setCloudSyncStatus((prev) => ({
          ...prev,
          state: 'error',
          errorMessage: check.error || 'تعذر الوصول إلى السيرفر',
        }));
        return {
          ok: false,
          message: `تعذر التحقق من السيرفر: ${check.error || 'تحقق من الإنترنت'}`,
        };
      }
      if (check.data) {
        applyFreshCloudSnapshot(check.data as Partial<StoreCloudData>);
      }
      const syncedGivyConfig = normalizeGivyCloudConfig({
        ...givyConfig,
        updatedAt: new Date().toISOString(),
      });
      setGivyConfig(syncedGivyConfig);
      await saveCloudData({
        settings,
        tickerNews,
        givyConfig: syncedGivyConfig,
        lastUpdated: new Date().toISOString(),
      });
      setCloudSyncStatus({
        state: 'synced',
        fromCache: false,
        lastSyncedAt: new Date().toISOString(),
        knowledgeCount: products.length,
        projectId: FIREBASE_PROJECT_ID,
      });
      return {
        ok: true,
        message: `تم التحقق من الاتصال المباشر بالسحابة (${FIREBASE_PROJECT_ID}) ومزامنة بيانات المتجر بنجاح ✓`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'فشل الاتصال بالسحابة',
      };
    }
  };

  // Filtered products
  const visibleProducts = useMemo(
    () =>
      filterProducts(products, deletedDefaultIds, {
        category: selectedCategory,
        searchQuery,
        taxFilter,
        sortBy,
      }),
    [products, deletedDefaultIds, selectedCategory, searchQuery, taxFilter, sortBy]
  );

  // Handlers
  const handleSelectHub = (hub: HubKey) => {
    setActiveHub(hub);
    if (hub === 'home') {
      setSelectedCategory('all');
      setTaxFilter('all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (hub === 'categories') {
      document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
    } else if (hub === 'deals') {
      setSelectedCategory('deals');
      document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
    } else if (hub === 'tools') {
      setActiveTool('compare');
      setToolsModalOpen(true);
    } else if (hub === 'cart') {
      setCartOpen(true);
    } else if (hub === 'admin') {
      setAdminOpen(true);
    }
  };

  const handleAddToCart = (product: Product) => {
    setCartItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((i) =>
          i.product.id === productId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCartItems((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const handleToggleWishlist = (id: string) => {
    setWishlistIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleToggleCompare = (product: Product) => {
    setCompareList((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) return prev.filter((p) => p.id !== product.id);
      const next = [...prev.slice(-1), product];
      if (next.length === 2) {
        setActiveTool('compare');
        setToolsModalOpen(true);
      }
      return next;
    });
  };

  const handleOrderCreated = async (order: Order) => {
    const nextOrders = [order, ...orders];
    setOrders(nextOrders);
    await persistCloudPatch({ orders: nextOrders });
    // Silent on new order: no noisy AI alert until admin ships or delivers!
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    const nextOrders = orders.map((o) =>
      o.id === orderId ? { ...o, status, updatedAt: new Date().toISOString() } : o
    );
    setOrders(nextOrders);
    await persistCloudPatch({ orders: nextOrders });

    if (status === 'shipped') {
      const title = `تم شحن طلبك (${targetOrder?.trackingCode || ''})`;
      const body =
        'خبر حلو يا فندم! تم شحن طلبيتك من وجيه لخدمات الهاتف المحمول وهي الآن في الطريق للتوصيل إليك. خليك قريب من تليفونك المندوب هيتواصل معاك! 🚚✨';
      setChatMessages((prev) => [
        ...prev,
        {
          id: `ship-${Date.now()}`,
          sender: 'ai',
          text: body,
          timestamp: new Date().toISOString(),
          isOrderNotification: true,
        },
      ]);
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          title,
          body,
          type: 'order-shipped',
          read: false,
          createdAt: new Date().toISOString(),
          orderId,
        },
        ...prev,
      ]);
      sendBrowserNotificationIfPermitted(title, body);
    } else if (status === 'delivered') {
      const title = `تم توصيل طلبك بنجاح (${targetOrder?.trackingCode || ''})`;
      const body =
        'تم تسليم واستلام طلبيتك بنجاح! 🎉 نتمنى لك تجربة رائعة مع جهازك الجديد من وجيه لخدمات الهاتف المحمول، ولو احتجت أي مساعدة أو استفسار إحنا معاك في أي وقت! ❤️📱';
      setChatMessages((prev) => [
        ...prev,
        {
          id: `del-${Date.now()}`,
          sender: 'ai',
          text: body,
          timestamp: new Date().toISOString(),
          isOrderNotification: true,
        },
      ]);
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          title,
          body,
          type: 'order-delivered',
          read: false,
          createdAt: new Date().toISOString(),
          orderId,
        },
        ...prev,
      ]);
      sendBrowserNotificationIfPermitted(title, body);
    }
  };

  const handleSaveBugReport = async (reportText: string) => {
    const newReport: UserReport = {
      id: `rep-${Date.now()}`,
      message: reportText,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    const nextReports = [newReport, ...userReports];
    setUserReports(nextReports);
    await persistCloudPatch({ userReports: nextReports });
  };

  const handleRecordIncident = async (incident: IncidentReport) => {
    setIncidents((prev) => [incident, ...prev].slice(0, 50));
    try {
      await saveCloudData(incident, `givy_incidents/${incident.id}`);
    } catch {
      // safe non-blocking
    }
  };

  const handleResolveReport = async (reportId: string) => {
    const nextReports = userReports.map((r) =>
      r.id === reportId
        ? { ...r, status: 'resolved' as const, resolvedAt: new Date().toISOString() }
        : r
    );
    setUserReports(nextReports);
    await persistCloudPatch({ userReports: nextReports });
    const title = 'تم حل بلاغك الفني ✅';
    const body = 'شكراً لتواصلك! إدارة وجيه ستور راجعت بلاغك وتم حل المشكلة بنجاح.';
    setNotifications((prev) => [
      {
        id: `notif-rep-${Date.now()}`,
        title,
        body,
        type: 'report-resolved',
        read: false,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    sendBrowserNotificationIfPermitted(title, body);
  };

  const handleDeleteReport = async (reportId: string) => {
    const nextReports = userReports.filter((r) => r.id !== reportId);
    setUserReports(nextReports);
    await persistCloudPatch({ userReports: nextReports });
  };

  const handleReserveStockAlert = async (newsItem: TickerNewsItem, phone?: string) => {
    const sub: StockAlertSubscription = {
      id: `alert-${Date.now()}`,
      newsId: newsItem.id,
      modelTitle: newsItem.title,
      normalizedKey: normalizeModelMatchKey(newsItem.title),
      requesterSessionId: isolatedSessionId,
      source: 'ticker',
      phone: phone?.trim() || undefined,
      createdAt: new Date().toISOString(),
      fulfilled: false,
    };
    const nextAlerts = [sub, ...stockAlerts];
    setStockAlerts(nextAlerts);
    await persistCloudPatch({ stockAlerts: nextAlerts });
  };

  const handleAutoSubscribeStockAlert = async (
    modelTitle: string,
    phone?: string
  ): Promise<StockAlertSubscription> => {
    const { alert, nextAlerts } = upsertGivyStockAlert({
      modelTitle,
      sessionId: isolatedSessionId,
      stockAlerts,
      phone,
    });
    setStockAlerts(nextAlerts);
    await persistCloudPatch({ stockAlerts: nextAlerts });
    return alert;
  };

  const handleLinkCustomerProfile = async (
    rawIdentifier: string
  ): Promise<SessionMemoryState | null> => {
    const clean = String(rawIdentifier || '').trim();
    if (!clean) return null;

    const phoneKey = normalizePhoneKey(clean);
    const accountSlug = !phoneKey ? normalizeAccountSlug(clean) : undefined;
    if (!phoneKey && !accountSlug) {
      return null;
    }

    const candidate: SessionMemoryState = {
      ...sessionMemoryRef.current,
      customerPhone: phoneKey || sessionMemoryRef.current.customerPhone,
      accountHandle: accountSlug || sessionMemoryRef.current.accountHandle,
      lastUpdatedAt: new Date().toISOString(),
    };

    const { allDocPaths } = resolveCustomerMemoryDocPaths(candidate);
    const [serverSync, ...clientDocs] = await Promise.all([
      syncCustomerMemoryWithServer(candidate),
      ...allDocPaths.map((docPath) => loadCloudData(docPath)),
    ]);

    let merged = candidate;
    if (serverSync?.memory) {
      merged = mergeSessionMemories(merged, serverSync.memory);
    }
    for (const docData of clientDocs) {
      if (docData && typeof docData === 'object') {
        merged = mergeSessionMemories(merged, docData as Partial<SessionMemoryState>);
      }
    }

    merged = {
      ...merged,
      customerPhone: phoneKey || merged.customerPhone,
      accountHandle: accountSlug || merged.accountHandle,
      lastUpdatedAt: new Date().toISOString(),
    };

    lastHydratedKeyRef.current = `${isolatedSessionId}|${merged.customerPhone || ''}|${merged.accountHandle || ''}`;
    lastCloudMemorySigRef.current = JSON.stringify({
      n: merged.customerName,
      p: merged.customerPhone,
      a: merged.accountHandle,
      g: merged.customerGovernorate,
      b: merged.lastBudgetEgp,
      s: merged.rollingLongTermSummary,
      t: merged.turnCount,
      m: merged.interestedModels,
    });

    setSessionMemory(merged);
    saveIsolatedUserMemory(isolatedSessionId, merged, []);
    setChatMessages((prev) =>
      prev.length <= 1 && prev[0]?.sender === 'ai'
        ? [buildPersonalizedWelcomeMessage(merged, givyConfig, lang)]
        : prev
    );

    const finalPaths = resolveCustomerMemoryDocPaths(merged).allDocPaths;
    await Promise.allSettled([
      ...finalPaths.map((docPath) => saveCloudData(merged, docPath)),
      syncCustomerMemoryWithServer(merged),
    ]);

    return merged;
  };

  const handleSaveProduct = async (product: Product) => {
    const exists = products.some((p) => p.id === product.id);
    const nextProducts = exists
      ? products.map((p) => (p.id === product.id ? product : p))
      : [product, ...products];

    const { nextAlerts, newlyFulfilled } = matchAndFulfillStockAlerts(product, stockAlerts);
    if (newlyFulfilled.length > 0) {
      setStockAlerts(nextAlerts);
      deliverFulfilledStockAlerts(newlyFulfilled);
    }

    setProducts(nextProducts);
    await persistCloudPatch({
      products: nextProducts,
      ...(newlyFulfilled.length > 0 ? { stockAlerts: nextAlerts } : {}),
    });
  };

  const handleDeleteProduct = async (productId: string) => {
    const clean = removeProductCleanly(
      products,
      deletedDefaultIds,
      deletedProductsHistory,
      productId
    );
    setProducts(clean.products);
    setDeletedDefaultIds(clean.deletedDefaultIds);
    setDeletedProductsHistory(clean.deletedProductsHistory);
    setCartItems((prev) => prev.filter((c) => c.product.id !== productId));
    if (detailProduct?.id === productId) setDetailProduct(null);
    await persistCloudPatch({
      products: clean.products,
      deletedDefaultIds: clean.deletedDefaultIds,
      deletedProductsHistory: clean.deletedProductsHistory,
    });
  };

  const handleRestoreProduct = async (productId: string) => {
    const restored = restoreDeletedProduct(
      products,
      deletedDefaultIds,
      deletedProductsHistory,
      productId
    );
    const restoredProd = restored.products.find((p) => p.id === productId);
    let nextAlerts = stockAlerts;
    let newlyFulfilled: StockAlertSubscription[] = [];
    if (restoredProd) {
      const matchRes = matchAndFulfillStockAlerts(restoredProd, stockAlerts);
      nextAlerts = matchRes.nextAlerts;
      newlyFulfilled = matchRes.newlyFulfilled;
      if (newlyFulfilled.length > 0) {
        setStockAlerts(nextAlerts);
        deliverFulfilledStockAlerts(newlyFulfilled);
      }
    }
    setProducts(restored.products);
    setDeletedDefaultIds(restored.deletedDefaultIds);
    setDeletedProductsHistory(restored.deletedProductsHistory);
    await persistCloudPatch({
      products: restored.products,
      deletedDefaultIds: restored.deletedDefaultIds,
      deletedProductsHistory: restored.deletedProductsHistory,
      ...(newlyFulfilled.length > 0 ? { stockAlerts: nextAlerts } : {}),
    });
  };

  // Wallpaper background style
  const activeWallpaper = [...DEFAULT_WALLPAPERS, ...(settings.customWallpapers || [])].find(
    (w) => w.id === selectedWallpaperId
  );

  const totalCartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);
  const unreadNotifsCount = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="relative min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
        backgroundImage:
          activeWallpaper?.type === 'custom' && activeWallpaper.url
            ? `linear-gradient(rgba(0,0,0,0.28), rgba(0,0,0,0.28)), url(${activeWallpaper.url})`
            : activeWallpaper?.type === 'pattern' && activeWallpaper.cssBackground !== 'none'
              ? activeWallpaper.cssBackground
              : undefined,
        backgroundSize: activeWallpaper?.type === 'custom' ? 'cover' : '24px 24px',
        backgroundAttachment: activeWallpaper?.type === 'custom' ? 'fixed' : undefined,
      }}
    >
      {/* Subtle Wageeh Official Watermark Layer when watermark wallpaper is active */}
      {(!activeWallpaper || activeWallpaper.type === 'watermark') && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 opacity-[0.035] bg-center bg-no-repeat"
          style={{
            backgroundImage: `url(${settings.logoUrl || OFFICIAL_LOGO_URL})`,
            backgroundSize: '340px 340px',
          }}
        />
      )}

      {/* Offline Status Banner */}
      {!isOnline && (
        <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-extrabold text-[#111317]">
          {lang === 'ar'
            ? 'أنت الآن في وضع عدم الاتصال — يتم تصفح البيانات المخزنة محلياً بأمان'
            : 'Offline Mode — Using cached store catalog'}
        </div>
      )}

      <div className="relative z-10 flex-1 flex flex-col">
        <Header
          lang={lang}
          onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          settings={settings}
          unreadNotificationsCount={unreadNotifsCount}
          onOpenUserSettings={() => setUserSettingsOpen(true)}
          onGoHome={() => handleSelectHub('home')}
        />

        <LiveBrandTicker
          items={tickerNews}
          lang={lang}
          reservedNewsIds={stockAlerts.map((a) => a.newsId)}
          onReserveAlert={handleReserveStockAlert}
        />

        <main className="flex-1">
          <PromoCinemaBox settings={settings} lang={lang} />

          <CircularHubs
            activeHub={activeHub}
            onSelectHub={handleSelectHub}
            cartCount={totalCartCount}
            lang={lang}
          />

          <ProductGrid
            products={visibleProducts}
            lang={lang}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            taxFilter={taxFilter}
            onChangeTaxFilter={setTaxFilter}
            sortBy={sortBy}
            onChangeSortBy={setSortBy}
            wishlistIds={wishlistIds}
            compareIds={compareList.map((p) => p.id)}
            onToggleWishlist={handleToggleWishlist}
            onToggleCompare={handleToggleCompare}
            onAddToCart={handleAddToCart}
            onOpenDetail={setDetailProduct}
            logoUrl={settings.logoUrl}
          />
        </main>

        {/* Footer */}
        <footer
          className="border-t pt-6 pb-28 px-4 text-center text-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <img
                src={settings.logoUrl || OFFICIAL_LOGO_URL}
                alt="Wageeh Mobile Store"
                className="h-7 w-7 rounded-full object-cover ring-1 ring-[#FFCC00]"
              />
              <span className="font-extrabold">
                {lang === 'ar' ? settings.storeName : settings.storeNameEn}
              </span>
            </div>
            <p className="opacity-75">
              {lang === 'ar' ? settings.address : settings.addressEn} · {settings.openingHour} –{' '}
              {settings.closingHour}
            </p>
            <div className="flex items-center gap-3 font-bold">
              {settings.mapsUrl && (
                <a href={settings.mapsUrl} target="_blank" rel="noreferrer" className="hover:text-[#FFCC00]">
                  {lang === 'ar' ? 'خريطة الفرع' : 'Maps'}
                </a>
              )}
              {settings.facebookUrl && (
                <a href={settings.facebookUrl} target="_blank" rel="noreferrer" className="hover:text-[#FFCC00]">
                  Facebook
                </a>
              )}
              {settings.tiktokUrl && (
                <a href={settings.tiktokUrl} target="_blank" rel="noreferrer" className="hover:text-[#FFCC00]">
                  TikTok
                </a>
              )}
            </div>
          </div>
        </footer>
      </div>

      {/* Floating Controls */}
      <AIAssistantWidget
        isOpen={aiOpen}
        onToggle={() => {
          setAiOpen((prev) => {
            const nextOpen = !prev;
            if (nextOpen) {
              // Fresh Chat visual slate + clean remote buffer + Infinite Long-Term Memory greeting
              const nextMem = recordSessionOpenInMemory(sessionMemory);
              setSessionMemory(nextMem);
              setChatMessages([buildPersonalizedWelcomeMessage(nextMem, givyConfig, lang)]);
              void resetRemoteGivyConversation(isolatedSessionId);
            } else {
              // Clear transient visual messages when closing while infinite memory remains saved
              setChatMessages([buildPersonalizedWelcomeMessage(sessionMemory, givyConfig, lang)]);
            }
            return nextOpen;
          });
        }}
        messages={chatMessages}
        onAppendMessage={(msg) => setChatMessages((prev) => [...prev, msg])}
        onReplaceMessages={(nextMessages) => setChatMessages(nextMessages)}
        givyConfig={givyConfig}
        sessionMemory={sessionMemory}
        onUpdateSessionMemory={setSessionMemory}
        onLinkCustomerProfile={handleLinkCustomerProfile}
        moduleHealth={moduleHealth}
        onUpdateModuleHealth={setModuleHealth}
        onRecordIncident={handleRecordIncident}
        onVerifyCloudSync={handleResyncStoreFromCloud}
        onDiagnosticResetState={() => {
          setActiveHub('home');
          setSearchQuery('');
          setTaxFilter('all');
          setSelectedCategory('all');
          setSortBy('featured');
          setDetailProduct(null);
          setCompareList([]);
          setToolsModalOpen(false);
          setCartOpen(false);
          setUserSettingsOpen(false);
          // Strictly never touch adminOpen, adminPin, or private AdminPanel controls
          void handleResyncStoreFromCloud();
        }}
        isOnline={isOnline}
        products={products}
        cloudSyncStatus={cloudSyncStatus}
        settings={settings}
        lang={lang}
        cartItems={cartItems}
        orders={orders}
        tickerNews={tickerNews}
        onAutoSubscribeStockAlert={handleAutoSubscribeStockAlert}
        onSaveBugReport={handleSaveBugReport}
        onAddToCart={handleAddToCart}
        onOpenProduct={(p) => {
          setAiOpen(false);
          setDetailProduct(p);
        }}
      />

      <FloatingWhatsApp settings={settings} lang={lang} />

      <BottomCircularDock
        lang={lang}
        activeTab={
          userSettingsOpen
            ? 'settings'
            : cartOpen
              ? 'cart'
              : selectedCategory === 'accessories'
                ? 'accessories'
                : selectedCategory !== 'all' || sortBy !== 'featured'
                  ? 'catalog'
                  : 'home'
        }
        selectedCategory={selectedCategory}
        sortBy={sortBy}
        cartCount={totalCartCount}
        unreadNotificationsCount={unreadNotifsCount}
        onGoHome={() => handleSelectHub('home')}
        onOpenCart={() => setCartOpen(true)}
        onSelectCategory={setSelectedCategory}
        onChangeSortBy={setSortBy}
        onOpenSettings={() => setUserSettingsOpen(true)}
      />

      {/* Modals & Drawers */}
      <ProductDetailModal
        product={detailProduct}
        lang={lang}
        onClose={() => setDetailProduct(null)}
        onAddToCart={handleAddToCart}
        logoUrl={settings.logoUrl}
      />

      <SmartToolsModal
        isOpen={toolsModalOpen}
        initialTool={activeTool}
        onClose={() => setToolsModalOpen(false)}
        products={products}
        compareList={compareList}
        wishlistIds={wishlistIds}
        orders={orders}
        settings={settings}
        lang={lang}
        onAddToCart={handleAddToCart}
        onToggleWishlist={handleToggleWishlist}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        lang={lang}
        settings={settings}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onOrderCreated={handleOrderCreated}
        onClearCart={() => setCartItems([])}
      />

      <UserSettingsModal
        isOpen={userSettingsOpen}
        onClose={() => setUserSettingsOpen(false)}
        lang={lang}
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
        accentColor={accentColor}
        onChangeAccentColor={setAccentColor}
        selectedWallpaperId={selectedWallpaperId}
        onSelectWallpaper={setSelectedWallpaperId}
        settings={settings}
        notifications={notifications}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        compareList={compareList}
        onOpenCompareTool={() => {
          setActiveTool('compare');
          setToolsModalOpen(true);
        }}
      />

      <AdminPanel
        isOpen={adminOpen}
        onClose={() => setAdminOpen(false)}
        lang={lang}
        adminPin={adminPin}
        onUpdateAdminPin={async (nextPin) => {
          setAdminPin(nextPin);
          await persistCloudPatch({ adminPin: nextPin });
        }}
        settings={settings}
        onUpdateSettings={async (next) => {
          setSettings(next);
          await persistCloudPatch({ settings: next });
        }}
        products={products}
        deletedProductsHistory={deletedProductsHistory}
        onSaveProduct={handleSaveProduct}
        onDeleteProduct={handleDeleteProduct}
        onRestoreProduct={handleRestoreProduct}
        tickerNews={tickerNews}
        onSaveTickerNews={async (next) => {
          setTickerNews(next);
          await persistCloudPatch({ tickerNews: next });
        }}
        stockAlerts={stockAlerts}
        orders={orders}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        userReports={userReports}
        onResolveReport={handleResolveReport}
        onDeleteReport={handleDeleteReport}
        cloudSyncStatus={cloudSyncStatus}
        onVerifyCloudSync={handleVerifyCloudSync}
        givyConfig={givyConfig}
        onSaveGivyConfig={async (nextGivy) => {
          const normalized = normalizeGivyCloudConfig({
            ...nextGivy,
            updatedAt: new Date().toISOString(),
          });
          setGivyConfig(normalized);
          await persistCloudPatch({ givyConfig: normalized });
        }}
        moduleHealth={moduleHealth}
        onUpdateModuleHealth={setModuleHealth}
        incidents={incidents}
      />
    </div>
  );
}
