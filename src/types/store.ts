export type Language = 'ar' | 'en';

export type ThemeMode = 'auto' | 'day' | 'evening' | 'sky' | 'modern-dark' | 'amoled';

export type EffectiveTheme = 'day' | 'evening' | 'sky' | 'modern-dark' | 'amoled';

export type AccentColor = 'gold' | 'sky' | 'emerald' | 'violet';

export type SortByOption = 'featured' | 'newest' | 'price-asc' | 'price-desc';

export type BrandCategory =
  | 'all'
  | 'Samsung'
  | 'Apple'
  | 'Xiaomi'
  | 'OPPO'
  | 'Vivo'
  | 'Infinix'
  | 'used'
  | 'accessories'
  | 'maintenance'
  | 'deals';

export type ProductCondition = 'new' | 'kasr-zero' | 'used' | 'service' | 'accessory';

export interface ProductColor {
  name: string;
  hex?: string;
}

export interface Product {
  id: string;
  name: string;
  nameEn?: string;
  brand: 'Samsung' | 'Apple' | 'Xiaomi' | 'OPPO' | 'Vivo' | 'Infinix' | 'Accessories' | 'Maintenance';
  category: Exclude<BrandCategory, 'all' | 'deals'>;
  condition: ProductCondition;
  price: number;
  originalPrice?: number;
  pricePrefix?: string; // e.g. "يبدأ من" for maintenance services
  isDeal?: boolean;
  isFeatured?: boolean;
  specs: string;
  screen?: string;
  ram?: string;
  storage?: string;
  processor?: string;
  camera?: string;
  battery?: string;
  batteryHealth?: number; // for used / kasr-zero iPhones/phones
  supports5G?: boolean;
  hasNFC?: boolean;
  colors?: ProductColor[];
  images: string[];
  videoUrl?: string;
  inStock: boolean;
  // Part 9: Tax & Installment Months fields
  hasTax: boolean;
  taxAmount?: string;
  taxInstallmentMonths?: string;
  taxNotes?: string;
  createdAt?: string;
  isDefault?: boolean;
}

export interface TickerNewsItem {
  id: string;
  brand: string;
  title: string;
  titleEn?: string;
  specsSummary: string;
  expectedPrice?: string;
  badgeText?: string;
  createdAt: string;
}

export interface WallpaperOption {
  id: string;
  name: string;
  nameEn: string;
  type: 'watermark' | 'pattern' | 'custom';
  url?: string;
  cssBackground?: string;
}

export interface StoreSettings {
  storeName: string;
  storeNameEn: string;
  logoUrl: string;
  promoVideoUrl: string;
  ordersWhatsApp: string;
  generalWhatsApp: string;
  directPhone: string;
  address: string;
  addressEn: string;
  mapsUrl: string;
  openingHour: string;
  closingHour: string;
  facebookUrl: string;
  tiktokUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  customWallpapers: WallpaperOption[];
}

export type OrderStatus = 'new' | 'shipped' | 'delivered' | 'cancelled';

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItemSummary {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  trackingCode: string;
  customerName: string;
  governorate: string;
  address: string;
  phone: string;
  notes?: string;
  items: OrderItemSummary[];
  total: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface UserReport {
  id: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
}

export interface StockAlertSubscription {
  id: string;
  newsId: string;
  modelTitle: string;
  normalizedKey?: string;
  requesterSessionId?: string;
  source?: 'ticker' | 'givy_chat';
  phone?: string;
  createdAt: string;
  fulfilled?: boolean;
  fulfilledProductId?: string;
  fulfilledProductName?: string;
  fulfilledProductPrice?: number;
  fulfilledAt?: string;
}

export interface UserNotification {
  id: string;
  title: string;
  body: string;
  type: 'order-shipped' | 'order-delivered' | 'restock' | 'report-resolved' | 'info';
  read: boolean;
  createdAt: string;
  orderId?: string;
}

import type { GivyChatMetadata } from './givy';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  editedAt?: string;
  imageDataUrl?: string;
  suggestedProducts?: Product[];
  isOrderNotification?: boolean;
  metadata?: GivyChatMetadata;
}

export type AiKnowledgeCategory =
  | 'greetings'
  | 'tax'
  | 'models'
  | 'used'
  | 'recommendations'
  | 'maintenance'
  | 'accessories'
  | 'orders';

export interface AiKnowledgeItem {
  id: string;
  category: AiKnowledgeCategory;
  question: string;
  answer: string;
  keywords: string[];
  updatedAt?: string;
  isCustom?: boolean;
}

export interface CloudSyncStatus {
  state: 'connecting' | 'synced' | 'offline' | 'error';
  fromCache: boolean;
  lastSyncedAt?: string;
  knowledgeCount: number;
  projectId: string;
  errorMessage?: string;
}

export type GivyCloudModelId = 'givy-chat';

export type GivyCloudReasoningMode = 'auto' | 'fast' | 'balanced' | 'deep' | 'maximum';

export interface GivyModelCloudSpec {
  id: GivyCloudModelId;
  label: string;
  labelAr: string;
  enabled: boolean;
  supportsThinking: boolean;
  supportedThinkingLevels: Array<'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH'>;
}

export interface GivyCloudConfig {
  version: number;
  enabled: boolean;
  allowModelSelection: boolean;
  defaultModel: GivyCloudModelId;
  defaultReasoningMode: GivyCloudReasoningMode;
  adaptiveThinkingEnabled: boolean;
  emotionalAndProactiveEnabled: boolean;
  models: GivyModelCloudSpec[];
  welcomeMessage?: string;
  customStoreInstructions?: string;
  updatedAt?: string;
}

export interface StoreCloudData {
  settings: StoreSettings;
  products: Product[];
  deletedDefaultIds: string[];
  deletedProductsHistory: Product[];
  tickerNews: TickerNewsItem[];
  orders: Order[];
  userReports: UserReport[];
  stockAlerts: StockAlertSubscription[];
  givyConfig?: GivyCloudConfig;
  aiKnowledgeBase?: AiKnowledgeItem[];
  aiKnowledgeVersion?: number;
  adminPin?: string;
  lastUpdated?: string;
}

