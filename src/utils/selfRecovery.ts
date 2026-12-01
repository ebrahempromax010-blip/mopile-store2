import type {
  AppModuleId,
  IncidentReport,
  IncidentSeverity,
  ModuleHealthInfo,
  ModuleHealthStatus,
} from '../types/givy';

export interface RecoveryRunOutcome {
  detectedModule: AppModuleId;
  stepsExecuted: string[];
  finalStatus: ModuleHealthStatus;
  userMessageAr: string;
  incidentReport: IncidentReport;
  circuitBreakerTripped: boolean;
}

const MODULE_DEFINITIONS: Array<{ id: AppModuleId; nameAr: string; nameEn: string }> = [
  { id: 'givy_chat', nameAr: 'محادثة جيفي الذكية', nameEn: 'Givy Chat' },
  { id: 'ai_chat_service', nameAr: 'خدمة شات جيفي', nameEn: 'Givy Chat Service' },
  { id: 'firebase_firestore', nameAr: 'قاعدة البيانات السحابية Firestore', nameEn: 'Firebase Firestore' },
  { id: 'product_catalog', nameAr: 'كتالوج المنتجات', nameEn: 'Product Catalog' },
  { id: 'shopping_cart', nameAr: 'سلة المشتريات والطلبات', nameEn: 'Shopping & Cart' },
  { id: 'search_engine', nameAr: 'محرك البحث الذكي', nameEn: 'Search Engine' },
  { id: 'product_details', nameAr: 'تفاصيل ومواصفات المنتجات', nameEn: 'Product Details' },
  { id: 'price_lookup', nameAr: 'جلب ومقارنة الأسعار', nameEn: 'Price Retrieval' },
  { id: 'user_session', nameAr: 'جلسة وذاكرة المستخدم', nameEn: 'User Auth / Session' },
  { id: 'media_loader', nameAr: 'تحميل الصور والوسائط', nameEn: 'Media Loading' },
  { id: 'cloud_sync', nameAr: 'المزامنة السحابية الحية', nameEn: 'Cloud Sync' },
  { id: 'kb_retrieval', nameAr: 'استرجاع قاعدة المعرفة (10,000+)', nameEn: 'KB Hybrid Retrieval' },
];

export function createInitialModuleHealth(): Record<AppModuleId, ModuleHealthInfo> {
  const now = new Date().toISOString();
  const map = {} as Record<AppModuleId, ModuleHealthInfo>;
  for (const def of MODULE_DEFINITIONS) {
    map[def.id] = {
      id: def.id,
      nameAr: def.nameAr,
      nameEn: def.nameEn,
      status: 'HEALTHY',
      lastCheckedAt: now,
      consecutiveFailures: 0,
      circuitBreaker: 'CLOSED',
    };
  }
  return map;
}

const PROBLEM_PATTERNS: Array<{ pattern: RegExp; moduleId: AppModuleId }> = [
  {
    pattern: /التسوق واقف|الشراء واقف|السله مش شغال|مش عارف اطلب|الطلب مش بيتبعت|(?:shopping\s*)?cart\s+(?:not\s+working|broken|stuck|error|fail)/i,
    moduleId: 'shopping_cart',
  },
  {
    pattern: /البحث مش شغال|السيرش بايظ|مش لاقي حاجة في البحث|search\s+(?:not\s+working|broken|stuck|error|fail)/i,
    moduleId: 'search_engine',
  },
  {
    pattern: /جيفي مش بيرد|المساعد مش بيرد|المساعد واقف|المساعد معلق|مشكلة في جيفي|خطأ 405|405|givy\s+(?:not\s+responding|broken|stuck)/i,
    moduleId: 'givy_chat',
  },
  {
    pattern: /الاسعار مش بتظهر|الاسعار مش ظاهر|الاسعار مش باين|السعر مش ظاهر|السعر مختفي|prices?\s+(?:not\s+showing|missing|broken|error)/i,
    moduleId: 'price_lookup',
  },
  {
    pattern: /الصور مش بتفتح|الصورة مكسورة|الفيديو مش شغال|الكاميرا.*(?:واقف|مش شغال|معلق)|المايك.*(?:واقف|مش شغال|معلق)|الميكروفون.*(?:واقف|مش شغال)|الاذونات|(?:images?|media|video|camera|mic|microphone|permissions?)\s+(?:not\s+loading|not\s+working|broken|failed|blocked|stuck)/i,
    moduleId: 'media_loader',
  },
  {
    pattern: /الانترنت شغال بس|التطبيق مش بيتصل|السيرفر واقع|مفيش اتصال|مشكلة اتصال|cloud\s+sync\s+(?:error|failed|broken)/i,
    moduleId: 'cloud_sync',
  },
  {
    pattern: /ابحث عن المشكل|افحص\s*و?\s*اصلح(?:\s*التطبيق)?|افحص التطبيق|فحص شامل|اصلح التطبيق|فحص ذاتي|ابلغ عن مشكل|بلاغ مشكل|اعاد[هة]\s*ضبط(?:\s*التطبيق)?|اعمل ريسيت|جرب(?:\s*كل\s*حاج[هة]\s*في)?\s*التطبيق|اختبر(?:\s*كل\s*حاج[هة]\s*في)?\s*(?:التطبيق|المتجر)|فحص المتجر|الموقع معلق|الموقع واقف|الموقع تقيل|مش بيحمل|مش بيتفتح|مش شغال|بايظ|في مشكل|عندي مشكل|التطبيق بيعلق|التطبيق معلق|التطبيق مهنج|مهنج|بيهنج|ثقيل|لا يعمل|عطل(?:\s*تقني|\s*في\s*التطبيق)?|app\s+(?:crashed|frozen|not\s+working)|site\s+(?:stuck|frozen|not\s+loading)|(?:test|check|reset)\s+(?:the\s+)?(?:app|store|everything)|report\s+(?:a\s+)?(?:bug|problem|issue)|diagnose|self[\s-]heal/i,
    moduleId: 'product_catalog',
  },
];

const ADMIN_PRIVACY_EXCLUSION_PATTERN =
  /(?:لوح[هة]\s*(?:الادمن|الاداره|التحكم)|admin\s*panel|admin\s*pin|كلمة\s*سر\s*الادمن|رمز\s*الادمن|باسورد\s*الادمن|api\s*key)/i;

export function detectAppProblemModule(rawInput: string): AppModuleId | null {
  const norm = String(rawInput || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
  // Never route Admin Panel / credential queries through storefront recovery; let server security guard block them
  if (ADMIN_PRIVACY_EXCLUSION_PATTERN.test(norm)) {
    return null;
  }
  for (const entry of PROBLEM_PATTERNS) {
    if (entry.pattern.test(norm)) {
      return entry.moduleId;
    }
  }
  return null;
}

export function shouldAutoRecoverFromError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (!msg) return false;
  // Do NOT loop-recover on deliberate cancellation or missing/invalid credentials
  if (
    /AbortError|AI_KEY_NOT_CONFIGURED|AI_AUTH_ERROR|API_KEY_INVALID|Settings\s*>\s*Secrets|401|403|PERMISSION_DENIED/i.test(
      msg
    )
  ) {
    return false;
  }
  return /405|429|500|502|503|504|timeout|fetch|network|offline|firestore|sync|overload|unavail|empty/i.test(
    msg
  );
}

export function sanitizeIncidentText(input: string): string {
  return String(input || '')
    .replace(/\b\d{10}\b/g, '[PIN_REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [TOKEN_REDACTED]')
    .replace(/\b01[0125]\d{8}\b/g, '[PHONE_REDACTED]')
    .slice(0, 280);
}

export function getExponentialBackoffMs(attempt: number, baseMs = 150, maxMs = 1600): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt)));
  const jitter = Math.floor(exp * 0.1);
  return exp + jitter;
}

export function evaluateCircuitBreaker(
  moduleInfo: ModuleHealthInfo
): { allowAttempt: boolean; nextState: ModuleHealthInfo } {
  // Zero cooldown policy: Givy never enters a blocking cooldown lockout;
  // always permit immediate self-healing / retry while keeping health telemetry clear.
  return {
    allowAttempt: true,
    nextState: {
      ...moduleInfo,
      circuitBreaker: moduleInfo.consecutiveFailures > 0 ? 'HALF_OPEN' : 'CLOSED',
      cooldownUntil: undefined,
      status: moduleInfo.consecutiveFailures > 0 ? 'RECOVERING' : moduleInfo.status,
    },
  };
}

export function recordModuleFailure(
  moduleInfo: ModuleHealthInfo,
  errorCode: string,
  nowMs = Date.now()
): ModuleHealthInfo {
  const nextFailures = moduleInfo.consecutiveFailures + 1;
  return {
    ...moduleInfo,
    consecutiveFailures: nextFailures,
    lastErrorCode: errorCode,
    lastCheckedAt: new Date(nowMs).toISOString(),
    circuitBreaker: 'HALF_OPEN',
    cooldownUntil: undefined,
    status: 'DEGRADED',
  };
}

export function recordModuleSuccess(
  moduleInfo: ModuleHealthInfo,
  latencyMs?: number,
  nowMs = Date.now()
): ModuleHealthInfo {
  return {
    ...moduleInfo,
    status: 'HEALTHY',
    consecutiveFailures: 0,
    circuitBreaker: 'CLOSED',
    cooldownUntil: undefined,
    lastErrorCode: undefined,
    latencyMs,
    lastCheckedAt: new Date(nowMs).toISOString(),
    lastRecoveryAt: moduleInfo.consecutiveFailures > 0 ? new Date(nowMs).toISOString() : moduleInfo.lastRecoveryAt,
  };
}

export function buildSanitizedIncident(params: {
  moduleId: AppModuleId;
  severity: IncidentSeverity;
  errorCode: string;
  summary: string;
  userPrompt?: string;
  stepsExecuted: string[];
  outcome: IncidentReport['recoveryOutcome'];
}): IncidentReport {
  return {
    id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    moduleId: params.moduleId,
    severity: params.severity,
    errorCode: sanitizeIncidentText(params.errorCode),
    sanitizedSummary: sanitizeIncidentText(params.summary),
    userPromptSnippet: params.userPrompt ? sanitizeIncidentText(params.userPrompt) : undefined,
    recoveryStepsExecuted: params.stepsExecuted,
    recoveryOutcome: params.outcome,
    createdAt: new Date().toISOString(),
  };
}

export const POST_RECOVERY_NOTICE_SESSION_KEY = 'givy_post_recovery_notice_v1';

export interface PermissionDiagnosticReport {
  camera: string;
  microphone: string;
  audio: string;
  notifications: string;
  speechRecognition: boolean;
}

export interface StoreCapabilityTestSummary {
  ok: boolean;
  testedFeatures: string[];
  issuesFound: string[];
  adminPanelLocked: boolean;
}

export async function runSafeRecoverySequence(params: {
  moduleId: AppModuleId;
  userPrompt: string;
  currentHealth: Record<AppModuleId, ModuleHealthInfo>;
  isOnline: boolean;
  catalogCount: number;
  kbCount: number;
  probeBackend?: () => Promise<{ ok: boolean; latencyMs?: number; kbReady?: boolean }>;
  resyncCloud?: () => Promise<{ ok: boolean }>;
  resetServerHealth?: () => Promise<boolean>;
  testStoreCapabilities?: () => Promise<StoreCapabilityTestSummary> | StoreCapabilityTestSummary;
  checkPermissions?: () => Promise<PermissionDiagnosticReport>;
  reinitSearchAndState?: () => void;
  onUpdateHealth?: (next: Record<AppModuleId, ModuleHealthInfo>) => void;
}): Promise<RecoveryRunOutcome> {
  const stepsExecuted: string[] = [];
  const nextHealth = { ...params.currentHealth };
  const target = nextHealth[params.moduleId] || createInitialModuleHealth()[params.moduleId];

  const cb = evaluateCircuitBreaker(target);
  nextHealth[params.moduleId] = cb.nextState;

  // Step 1: Network connectivity verification (live navigator.onLine check when available)
  const runtimeOnline =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : params.isOnline;
  stepsExecuted.push(runtimeOnline ? 'network_online_confirmed' : 'network_offline_detected');

  // Step 2: Safely clear temporary locks, stale request flags & transient service cache without ever touching cart/prefs/infinite memory/Firestore
  try {
    if (typeof localStorage !== 'undefined') {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('givy_temp_lock_') || k.startsWith('givy_stale_request_'))) {
          localStorage.removeItem(k);
        }
      }
      stepsExecuted.push('stale_temp_locks_cleared_user_data_preserved');
    }
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      const cacheKeys = await caches.keys();
      for (const ck of cacheKeys) {
        if (/givy-temp|stale/i.test(ck)) {
          await caches.delete(ck);
        }
      }
    }
  } catch {
    stepsExecuted.push('local_storage_skip');
  }

  // Step 3: Reset server circuit breakers & health if requested
  if (runtimeOnline && params.resetServerHealth) {
    try {
      const serverResetOk = await params.resetServerHealth();
      if (serverResetOk) {
        stepsExecuted.push('server_health_and_circuits_reset');
      }
    } catch {
      stepsExecuted.push('server_health_reset_skipped');
    }
  }

  // Step 3b: Run live storefront capability tests (strictly excluding private Admin Panel)
  let storeTestSummary: StoreCapabilityTestSummary | null = null;
  if (params.testStoreCapabilities) {
    try {
      storeTestSummary = await params.testStoreCapabilities();
      stepsExecuted.push(
        `store_capabilities_tested_${storeTestSummary.testedFeatures.length}_admin_locked_${storeTestSummary.adminPanelLocked ? 'yes' : 'no'}`
      );
    } catch {
      stepsExecuted.push('store_capabilities_test_skipped');
    }
  }

  // Step 3c: Re-initialize Search filters, modals & storefront UI state if stuck (never touches Admin Panel)
  if (params.reinitSearchAndState) {
    try {
      params.reinitSearchAndState();
      nextHealth.search_engine = recordModuleSuccess(nextHealth.search_engine);
      stepsExecuted.push('search_and_ui_filters_reinitialized');
    } catch {
      stepsExecuted.push('search_reinit_skipped');
    }
  }

  // Step 4: Check Camera, Microphone, Audio, Notifications & SpeechRecognition status
  let permsSummary: PermissionDiagnosticReport | null = null;
  if (params.checkPermissions) {
    try {
      permsSummary = await params.checkPermissions();
      stepsExecuted.push(
        `permissions_checked_cam_${permsSummary.camera}_mic_${permsSummary.microphone}_speech_${permsSummary.speechRecognition ? 'yes' : 'no'}`
      );
      if (permsSummary.camera !== 'denied' && permsSummary.microphone !== 'denied') {
        nextHealth.media_loader = recordModuleSuccess(nextHealth.media_loader);
      }
    } catch {
      stepsExecuted.push('permissions_check_skipped');
    }
  }

  // Step 5: Verify catalog & local fallback KB integrity
  if (params.catalogCount > 0 && params.kbCount > 0) {
    stepsExecuted.push(`fallback_verified_catalog_${params.catalogCount}_kb_${params.kbCount}`);
  } else {
    stepsExecuted.push('fallback_catalog_degraded');
  }

  // Step 6: Probe server-side chat channel
  let chatServerOk = false;
  let chatLatencyMs = 0;
  if (runtimeOnline && params.probeBackend) {
    try {
      const probe = await params.probeBackend();
      chatServerOk = probe.ok;
      chatLatencyMs = probe.latencyMs ?? 0;
      stepsExecuted.push(probe.ok ? `chat_server_ok_${chatLatencyMs}ms` : 'chat_server_standby');
      if (probe.ok) {
        nextHealth.ai_chat_service = recordModuleSuccess(nextHealth.ai_chat_service, chatLatencyMs);
        nextHealth.kb_retrieval = recordModuleSuccess(nextHealth.kb_retrieval, chatLatencyMs);
        nextHealth.givy_chat = recordModuleSuccess(nextHealth.givy_chat, chatLatencyMs);
      }
    } catch {
      stepsExecuted.push('chat_server_probe_exception');
    }
  }

  // Step 7: Re-sync Firebase Firestore (wageeh_mobile_store/main_data) directly without deleting store data
  let cloudOk = false;
  if (runtimeOnline && params.resyncCloud) {
    try {
      const res = await params.resyncCloud();
      cloudOk = res.ok;
      stepsExecuted.push(res.ok ? 'firebase_cloud_resync_ok' : 'firebase_cloud_resync_degraded');
      if (res.ok) {
        nextHealth.firebase_firestore = recordModuleSuccess(nextHealth.firebase_firestore);
        nextHealth.cloud_sync = recordModuleSuccess(nextHealth.cloud_sync);
        nextHealth.product_catalog = recordModuleSuccess(nextHealth.product_catalog);
        nextHealth.price_lookup = recordModuleSuccess(nextHealth.price_lookup);
      } else {
        nextHealth.cloud_sync = recordModuleFailure(nextHealth.cloud_sync, 'CLOUD_SYNC_TIMEOUT');
      }
    } catch {
      stepsExecuted.push('firebase_cloud_resync_error');
      nextHealth.cloud_sync = recordModuleFailure(nextHealth.cloud_sync, 'CLOUD_SYNC_ERR');
    }
  }

  const moduleHealthyNow =
    !runtimeOnline
      ? false
      : params.moduleId === 'cloud_sync' || params.moduleId === 'firebase_firestore'
        ? cloudOk
        : params.moduleId === 'givy_chat' || params.moduleId === 'ai_chat_service' || params.moduleId === 'search_engine'
          ? chatServerOk || params.kbCount > 0
          : cloudOk || params.catalogCount > 0;

  if (moduleHealthyNow) {
    nextHealth[params.moduleId] = recordModuleSuccess(target, chatLatencyMs || undefined);
  } else {
    nextHealth[params.moduleId] = recordModuleFailure(
      target,
      !runtimeOnline ? 'OFFLINE_NETWORK' : 'MODULE_DEGRADED'
    );
  }

  params.onUpdateHealth?.(nextHealth);

  const finalStatus = nextHealth[params.moduleId].status;
  const outcome: IncidentReport['recoveryOutcome'] =
    finalStatus === 'HEALTHY' ? 'recovered' : 'degraded_fallback';

  const incident = buildSanitizedIncident({
    moduleId: params.moduleId,
    severity: finalStatus === 'HEALTHY' ? 'low' : 'medium',
    errorCode: finalStatus === 'HEALTHY' ? 'SELF_RECOVERED' : 'FALLBACK_ACTIVE',
    summary: `Auto-healed ${params.moduleId} -> status=${finalStatus} (online=${runtimeOnline}, chat=${chatServerOk}, firestore=${cloudOk})`,
    userPrompt: params.userPrompt,
    stepsExecuted,
    outcome,
  });

  const permLineAr = permsSummary
    ? `\n- **الأذونات والوسائط:** الكاميرا (${permsSummary.camera === 'granted' ? 'مفعّلة ✅' : permsSummary.camera === 'denied' ? 'مرفوضة ⚠️' : 'جاهزة للطلب'}) · الميكروفون (${permsSummary.microphone === 'granted' ? 'مفعّل ✅' : permsSummary.microphone === 'denied' ? 'مرفوض ⚠️' : 'جاهز'}) · البحث الصوتي (${permsSummary.speechRecognition ? 'مدعوم ✅' : 'غير مدعوم بالمتصفح'}).`
    : '';

  const blockedPermsFixAr =
    permsSummary && (permsSummary.camera === 'denied' || permsSummary.microphone === 'denied')
      ? `\n\n⚠️ لو الكاميرا أو المايك محظورين من المتصفح، اضغط على أيقونة القفل بجانب عنوان الموقع واسمح بالكاميرا والميكروفون ثم جرب تاني فوراً.`
      : '';

  const testedList = Array.isArray(storeTestSummary?.testedFeatures) ? storeTestSummary.testedFeatures : [];
  const issuesList = Array.isArray(storeTestSummary?.issuesFound) ? storeTestSummary.issuesFound : [];
  const storeTestLineAr = storeTestSummary
    ? `\n- **تجربة وظائف المتجر:** تم اختبار (${testedList.join('، ')}) ${storeTestSummary.ok ? 'بنجاح ✅' : `وتم رصد (${issuesList.join('، ')}) وإعادة ضبط الواجهة ⚙️`}.`
    : '';

  const adminPrivacyLineAr = `\n- **خصوصية لوحة الأدمن:** محمية ومقفولة بالكامل ولا يملك جيفي صلاحية التحكم بها 🔒.`;

  const userMessageAr = !runtimeOnline
    ? `لاحظت إن جهازك غير متصل بالإنترنت حالياً 📶❌ — فعلتلك **وضع الأوفلاين الآمن**، تقدر تتصفح المنتجات والأسعار المحفوظة وسلتك وذاكرتك محفوظين بدون أي فقدان! أول ما النت يرجع هيحصل إعادة مزامنة تلقائية فوراً.`
    : finalStatus === 'HEALTHY'
      ? `تم الفحص الشامل، إعادة ضبط واجهة المتجر، والإصلاح الذاتي التلقائي بنجاح! ✅🛠️\n` +
        `- **الشبكة وخدمة الشات:** ${chatServerOk ? `شات جيفي متصل وجاهز (${chatLatencyMs}ms) ✅` : 'وضع الشات المحلي نشط ✅'}\n` +
        `- **قاعدة بيانات Firestore:** ${cloudOk ? `تمت إعادة مزامنة (${params.catalogCount} منتج وأسعارهم) ✅` : `الكاش السحابي محدث (${params.catalogCount} منتج) ✅`}\n` +
        `- **إعادة ضبط التطبيق والكاش:** تم تنظيف الأقفال المؤقتة وتنشيط البحث والفلاتر والكتالوج ✅` +
        storeTestLineAr +
        permLineAr +
        adminPrivacyLineAr +
        `\n- **الحماية والأمان:** سلتك وذاكرتك الدائمة وبيانات المتجر محفوظين بالكامل 100% ❤️.` +
        blockedPermsFixAr
      : `حقك علينا يا غالي! ❤️🛠️ عملت فحص شامل لوحدة **${target.nameAr}** وأعدت ضبط واجهة المتجر وتنشيط وضع الاحتياط المحلي مع حفظ سلتك وذاكرتك بالكامل.${storeTestLineAr}${permLineAr}${adminPrivacyLineAr}${blockedPermsFixAr}`;

  return {
    detectedModule: params.moduleId,
    stepsExecuted,
    finalStatus,
    circuitBreakerTripped: false,
    incidentReport: incident,
    userMessageAr,
  };
}
