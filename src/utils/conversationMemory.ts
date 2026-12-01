import type { ChatMessage, GivyCloudConfig, Language } from '../types/store';
import type { SessionMemoryState } from '../types/givy';
import { DEFAULT_GIVY_WELCOME_MESSAGE } from './givyCloudConfig';
import { resolvePhoneEntities } from './phoneIntelligence';

const SESSION_ID_KEY = 'givy_user_session_id_v1';
const CHAT_HISTORY_PREFIX = 'givy_chat_history_v2_';
const LONG_TERM_MEMORY_PREFIX = 'givy_longterm_memory_v3_';
const LEGACY_PREFIXES = ['givy_isolated_memory_v1_', 'givy_memory_backup_v1_'];

const MAX_LONG_TERM_SUMMARY_CHARS = 1800;

const NAME_STOPWORDS = new Set([
  'عايز',
  'عاوز',
  'محتاج',
  'بدور',
  'بفكر',
  'ممكن',
  'بسأل',
  'اسأل',
  'اسال',
  'بقولك',
  'لو',
  'من',
  'في',
  'على',
  'هنا',
  'فين',
  'ايه',
  'إيه',
  'معاك',
  'اسم',
  'واحد',
  'عميل',
  'زائر',
  'looking',
  'trying',
  'asking',
  'here',
  'just',
  'not',
  'happy',
  'sad',
  'from',
]);

const EGYPT_GOVERNORATES: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /(?:القاهرة|القاهره|cairo)/i, canonical: 'القاهرة' },
  { pattern: /(?:الجيزة|الجيزه|giza|اكتوبر|أكتوبر|الشيخ\s*زايد|فيصل|الهرم)/i, canonical: 'الجيزة' },
  { pattern: /(?:الإسكندرية|الاسكندرية|اسكندرية|اسكندريه|alexandria|alex)/i, canonical: 'الإسكندرية' },
  { pattern: /(?:الدقهلية|الدقهليه|المنصورة|المنصوره|mansoura)/i, canonical: 'الدقهلية (المنصورة)' },
  { pattern: /(?:الشرقية|الشرقيه|الزقازيق|zagazig)/i, canonical: 'الشرقية (الزقازيق)' },
  { pattern: /(?:الغربية|الغربيه|طنطا|tanta|المحلة|المحله)/i, canonical: 'الغربية (طنطا)' },
  { pattern: /(?:المنوفية|المنوفيه|شبين)/i, canonical: 'المنوفية' },
  { pattern: /(?:القليوبية|القليوبيه|بنها|شبرا)/i, canonical: 'القليوبية' },
  { pattern: /(?:البحيرة|البحيره|دمنهور)/i, canonical: 'البحيرة' },
  { pattern: /(?:كفر\s*الشيخ)/i, canonical: 'كفر الشيخ' },
  { pattern: /(?:دمياط|damietta)/i, canonical: 'دمياط' },
  { pattern: /(?:بورسعيد|port\s*said)/i, canonical: 'بورسعيد' },
  { pattern: /(?:الإسماعيلية|الاسماعيلية|اسماعيلية|اسماعيليه|ismailia)/i, canonical: 'الإسماعيلية' },
  { pattern: /(?:السويس|suez)/i, canonical: 'السويس' },
  { pattern: /(?:الفيوم|fayoum)/i, canonical: 'الفيوم' },
  { pattern: /(?:بني\s*سويف|beni\s*suef)/i, canonical: 'بني سويف' },
  { pattern: /(?:المنيا|minya)/i, canonical: 'المنيا' },
  { pattern: /(?:أسيوط|اسيوط|asyut|assiut)/i, canonical: 'أسيوط' },
  { pattern: /(?:سوهاج|sohag)/i, canonical: 'سوهاج' },
  { pattern: /(?:قنا|qena)/i, canonical: 'قنا' },
  { pattern: /(?:الأقصر|الاقصر|luxor)/i, canonical: 'الأقصر' },
  { pattern: /(?:أسوان|اسوان|aswan)/i, canonical: 'أسوان' },
  { pattern: /(?:الغردقة|الغردقه|البحر\s*الأحمر|hurghada)/i, canonical: 'البحر الأحمر (الغردقة)' },
  { pattern: /(?:شرم\s*الشيخ|جنوب\s*سيناء|sharm)/i, canonical: 'جنوب سيناء' },
  { pattern: /(?:مطروح|مرسى\s*مطروح|matrouh)/i, canonical: 'مطروح' },
];

export function clearLegacyGivyCaches(): number {
  if (typeof localStorage === 'undefined') return 0;
  let removed = 0;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && LEGACY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
      removed++;
    }
  } catch {
    // ignore storage access errors
  }
  return removed;
}

export function getOrCreateIsolatedSessionId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(SESSION_ID_KEY);
      if (existing && /^[a-z0-9_-]{8,64}$/i.test(existing)) {
        return existing;
      }
      const created = `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(SESSION_ID_KEY, created);
      return created;
    }
  } catch {
    // ignore storage errors
  }
  return 'usr_ephemeral_session';
}

export function createEmptySessionMemory(sessionId: string): SessionMemoryState {
  return {
    sessionId,
    lastUpdatedAt: new Date().toISOString(),
    preferredLanguage: 'ar-EG',
    preferredBrands: [],
    recentModels: [],
    interestedModels: [],
    recentTopics: [],
    rollingLongTermSummary: '',
    archivedSessionsCount: 0,
    turnCount: 0,
  };
}

function normalizeLoadedMemory(raw: Partial<SessionMemoryState>, sessionId: string): SessionMemoryState {
  const base = createEmptySessionMemory(sessionId);
  const recentModels = Array.isArray(raw.recentModels) ? raw.recentModels.slice(0, 8) : [];
  const interestedModels = Array.isArray(raw.interestedModels)
    ? raw.interestedModels.slice(0, 15)
    : recentModels;
  return {
    ...base,
    ...raw,
    sessionId,
    preferredBrands: Array.isArray(raw.preferredBrands) ? raw.preferredBrands.slice(0, 8) : [],
    recentModels,
    interestedModels,
    recentTopics: Array.isArray(raw.recentTopics) ? raw.recentTopics.slice(0, 10) : [],
    rollingLongTermSummary:
      typeof raw.rollingLongTermSummary === 'string'
        ? raw.rollingLongTermSummary.slice(-MAX_LONG_TERM_SUMMARY_CHARS)
        : '',
    archivedSessionsCount:
      typeof raw.archivedSessionsCount === 'number' && Number.isFinite(raw.archivedSessionsCount)
        ? raw.archivedSessionsCount
        : 0,
    turnCount:
      typeof raw.turnCount === 'number' && Number.isFinite(raw.turnCount) ? raw.turnCount : 0,
  };
}

export function loadIsolatedUserMemory(sessionId: string): {
  memory: SessionMemoryState;
  messages: ChatMessage[];
} {
  if (typeof localStorage === 'undefined') {
    return {
      memory: createEmptySessionMemory(sessionId),
      messages: [],
    };
  }

  // Fresh Chat UI: always return empty visible messages [], while loading Infinite Long-Term Memory
  try {
    const rawV3 = localStorage.getItem(`${LONG_TERM_MEMORY_PREFIX}${sessionId}`);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as { memory?: Partial<SessionMemoryState> };
      if (parsed?.memory && parsed.memory.sessionId === sessionId) {
        return {
          memory: normalizeLoadedMemory(parsed.memory, sessionId),
          messages: [],
        };
      }
    }

    // One-time seamless migration from legacy v2 storage without losing customer facts
    const rawV2 = localStorage.getItem(`${CHAT_HISTORY_PREFIX}${sessionId}`);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2) as {
        memory?: Partial<SessionMemoryState>;
      };
      if (parsedV2?.memory && parsedV2.memory.sessionId === sessionId) {
        const migrated = normalizeLoadedMemory(parsedV2.memory, sessionId);
        saveIsolatedUserMemory(sessionId, migrated, []);
        localStorage.removeItem(`${CHAT_HISTORY_PREFIX}${sessionId}`);
        return {
          memory: migrated,
          messages: [],
        };
      }
    }
  } catch {
    // ignore corrupted session storage and start cleanly
  }

  return {
    memory: createEmptySessionMemory(sessionId),
    messages: [],
  };
}

export function saveIsolatedUserMemory(
  sessionId: string,
  memory: SessionMemoryState,
  _messages?: ChatMessage[]
): void {
  if (!sessionId || memory.sessionId !== sessionId) return;
  const compactMemory = normalizeLoadedMemory(memory, sessionId);
  try {
    if (typeof localStorage !== 'undefined') {
      // Persist ONLY compact Infinite Long-Term Memory (never bloated chat transcripts/images)
      localStorage.setItem(
        `${LONG_TERM_MEMORY_PREFIX}${sessionId}`,
        JSON.stringify({ version: 3, memory: compactMemory })
      );
    }
  } catch {
    // ignore quota errors
  }
}

export function sanitizeMemorySnippet(text: string): string {
  return String(text || '')
    .replace(/\b\d{10}\b/g, '[REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED]')
    .replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/gi, '[صورة مرفقة]')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractCustomerProfileFromText(text: string): {
  customerName?: string;
  customerPhone?: string;
  accountHandle?: string;
  customerGovernorate?: string;
} {
  const clean = sanitizeMemorySnippet(text);
  let customerName: string | undefined;
  let customerPhone: string | undefined;
  let accountHandle: string | undefined;
  let customerGovernorate: string | undefined;

  const phoneMatch = clean.match(/\b(01[0125]\d{8})\b/);
  if (phoneMatch) {
    customerPhone = phoneMatch[1];
  }

  const emailMatch = clean.match(/\b([a-zA-Z0-9._%+-]{2,40}@[a-zA-Z0-9.-]{2,40}\.[a-zA-Z]{2,12})\b/);
  if (emailMatch) {
    accountHandle = emailMatch[1].toLowerCase();
  } else {
    const arAcctMatch = clean.match(/(?:حسابي|الاكونت|الأكونت|يوزر|account)\s*[:@]?\s*([A-Za-z0-9._-]{3,32})/i);
    if (arAcctMatch) {
      accountHandle = arAcctMatch[1].toLowerCase();
    }
  }

  for (const gov of EGYPT_GOVERNORATES) {
    if (gov.pattern.test(clean)) {
      customerGovernorate = gov.canonical;
      break;
    }
  }

  const arNameMatch = clean.match(
    /(?:أنا\s+اسمي|انا\s+اسمي|اسمي|معاك|معك|اخوك|أخوك)\s+([\u0600-\u06FFA-Za-z]{2,18})(?:\s+([\u0600-\u06FFA-Za-z]{2,18}))?/i
  );
  const enNameMatch = clean.match(
    /(?:my\s+name\s+is|i'm|i\s+am|call\s+me)\s+([A-Za-z]{2,18})(?:\s+([A-Za-z]{2,18}))?/i
  );

  const candidateFirst = arNameMatch?.[1] || enNameMatch?.[1];
  const candidateSecond = arNameMatch?.[2] || enNameMatch?.[2];
  if (candidateFirst && !NAME_STOPWORDS.has(candidateFirst.toLowerCase())) {
    if (
      candidateSecond &&
      !NAME_STOPWORDS.has(candidateSecond.toLowerCase()) &&
      !/^(عايز|محتاج|بدور|من|في|وعايز|ومعايا|with|from|and)$/i.test(candidateSecond)
    ) {
      customerName = `${candidateFirst} ${candidateSecond}`;
    } else {
      customerName = candidateFirst;
    }
  }

  return { customerName, customerPhone, accountHandle, customerGovernorate };
}

export function normalizeAccountSlug(raw?: string): string | undefined {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._@-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return clean.length >= 3 ? clean : undefined;
}

export function normalizePhoneKey(raw?: string): string | undefined {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length < 8 || digits.length > 15) return undefined;
  return digits;
}

export function resolveCustomerMemoryDocPaths(
  memory: Pick<SessionMemoryState, 'sessionId' | 'customerPhone' | 'accountHandle'>
): {
  browserDocPath: string;
  phoneDocPath?: string;
  accountDocPath?: string;
  allDocPaths: string[];
} {
  const safeSession =
    String(memory.sessionId || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64) || 'usr_ephemeral_session';
  const browserDocPath = `givy_customer_memories/browser_${safeSession}`;

  const phoneDigits = normalizePhoneKey(memory.customerPhone);
  const phoneDocPath = phoneDigits ? `givy_customer_memories/phone_${phoneDigits}` : undefined;

  const accountSlug = normalizeAccountSlug(memory.accountHandle);
  const accountDocPath = accountSlug ? `givy_customer_memories/account_${accountSlug}` : undefined;

  const allDocPaths = [browserDocPath, phoneDocPath, accountDocPath].filter(
    (p): p is string => Boolean(p)
  );
  return { browserDocPath, phoneDocPath, accountDocPath, allDocPaths };
}

export function mergeSessionMemories(
  local: SessionMemoryState,
  cloud?: Partial<SessionMemoryState> | null
): SessionMemoryState {
  if (!cloud || typeof cloud !== 'object') return local;

  const localTs = Date.parse(local.lastUpdatedAt || '') || 0;
  const cloudTs = Date.parse(String(cloud.lastUpdatedAt || '')) || 0;
  const preferCloud = cloudTs > localTs;

  const preferredBrands = Array.from(
    new Set([
      ...(Array.isArray(cloud.preferredBrands) ? cloud.preferredBrands : []),
      ...local.preferredBrands,
    ])
  ).slice(0, 10);

  const recentModels = Array.from(
    new Set([
      ...(preferCloud && Array.isArray(cloud.recentModels) ? cloud.recentModels : local.recentModels),
      ...(preferCloud ? local.recentModels : Array.isArray(cloud.recentModels) ? cloud.recentModels : []),
    ])
  ).slice(0, 10);

  const interestedModels = Array.from(
    new Set([
      ...(local.interestedModels || []),
      ...(Array.isArray(cloud.interestedModels) ? cloud.interestedModels : []),
      ...recentModels,
    ])
  ).slice(0, 20);

  const recentTopics = Array.from(
    new Set([
      ...local.recentTopics,
      ...(Array.isArray(cloud.recentTopics) ? cloud.recentTopics : []),
    ])
  ).slice(0, 12);

  let mergedSummary = local.rollingLongTermSummary || '';
  if (typeof cloud.rollingLongTermSummary === 'string' && cloud.rollingLongTermSummary.trim()) {
    const cloudLines = cloud.rollingLongTermSummary
      .split('\n')
      .map((l) => l.replace(/^•\s*/, '').trim())
      .filter(Boolean);
    for (const line of cloudLines) {
      mergedSummary = appendToCompactedLongTermSummary(mergedSummary, line);
    }
  }

  return {
    ...local,
    lastUpdatedAt: preferCloud && cloud.lastUpdatedAt ? String(cloud.lastUpdatedAt) : local.lastUpdatedAt,
    preferredLanguage:
      (preferCloud ? cloud.preferredLanguage : local.preferredLanguage) ||
      local.preferredLanguage ||
      'ar-EG',
    customerName: preferCloud
      ? cloud.customerName || local.customerName
      : local.customerName || cloud.customerName,
    customerPhone: local.customerPhone || cloud.customerPhone,
    accountHandle: local.accountHandle || cloud.accountHandle,
    deviceLabel: local.deviceLabel || cloud.deviceLabel,
    customerGovernorate: preferCloud
      ? cloud.customerGovernorate || local.customerGovernorate
      : local.customerGovernorate || cloud.customerGovernorate,
    lastBudgetEgp: preferCloud
      ? cloud.lastBudgetEgp ?? local.lastBudgetEgp
      : local.lastBudgetEgp ?? cloud.lastBudgetEgp,
    preferredUsageDomain: preferCloud
      ? cloud.preferredUsageDomain || local.preferredUsageDomain
      : local.preferredUsageDomain || cloud.preferredUsageDomain,
    preferredBrands,
    recentModels,
    interestedModels,
    recentTopics,
    rollingLongTermSummary: mergedSummary,
    archivedSessionsCount: Math.max(
      local.archivedSessionsCount || 0,
      typeof cloud.archivedSessionsCount === 'number' ? cloud.archivedSessionsCount : 0
    ),
    turnCount: Math.max(
      local.turnCount || 0,
      typeof cloud.turnCount === 'number' ? cloud.turnCount : 0
    ),
  };
}

export function appendToCompactedLongTermSummary(
  existingSummary: string | undefined,
  newNote: string
): string {
  const cleanNote = sanitizeMemorySnippet(newNote).slice(0, 180);
  if (!cleanNote) return existingSummary || '';

  const existingLines = String(existingSummary || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (existingLines.some((l) => l === `• ${cleanNote}` || l.includes(cleanNote))) {
    return existingLines.join('\n').slice(-MAX_LONG_TERM_SUMMARY_CHARS);
  }

  const nextLines = [...existingLines, `• ${cleanNote}`];
  let joined = nextLines.join('\n');

  // Compact oldest entries if growing beyond budget so infinite history keeps core facts
  if (joined.length > MAX_LONG_TERM_SUMMARY_CHARS) {
    const older = nextLines.slice(0, Math.max(1, nextLines.length - 10));
    const recent = nextLines.slice(-10);
    const condensedOlder = `[ملخص أقدم: ${older
      .map((l) => l.replace(/^•\s*/, '').slice(0, 42))
      .join(' | ')
      .slice(0, 420)}]`;
    joined = [condensedOlder, ...recent].join('\n').slice(-MAX_LONG_TERM_SUMMARY_CHARS);
  }

  return joined;
}

export function updateMemoryFromTurn(
  current: SessionMemoryState,
  userMessage: string,
  assistantSummaryHint?: string
): SessionMemoryState {
  const cleanMsg = sanitizeMemorySnippet(userMessage);
  const entities = resolvePhoneEntities(cleanMsg);
  const models = entities.map((m) => m.modelName);
  const budgetMatch = cleanMsg.match(/\b(\d{4,6})\b/);
  const candidateBudget = budgetMatch ? Number(budgetMatch[1]) : undefined;
  const nextBudget =
    candidateBudget && candidateBudget >= 1000 && candidateBudget <= 300000
      ? candidateBudget
      : current.lastBudgetEgp;

  const profile = extractCustomerProfileFromText(cleanMsg);

  const recentModels = Array.from(new Set([...models, ...current.recentModels])).slice(0, 8);
  const interestedModels = Array.from(
    new Set([...models, ...(current.interestedModels || []), ...current.recentModels])
  ).slice(0, 15);
  const detectedBrandsFromText: string[] = [];
  if (/(?:سامسونج|جلاكسي|samsung|galaxy)/i.test(cleanMsg)) detectedBrandsFromText.push('Samsung');
  if (/(?:ايفون|آيفون|ابل|أبل|iphone|apple)/i.test(cleanMsg)) detectedBrandsFromText.push('Apple');
  if (/(?:شاومي|ريدمي|بوكو|xiaomi|redmi|poco)/i.test(cleanMsg)) detectedBrandsFromText.push('Xiaomi');
  if (/(?:اوبو|أوبو|رينو|oppo|reno)/i.test(cleanMsg)) detectedBrandsFromText.push('OPPO');
  if (/(?:فيفو|vivo)/i.test(cleanMsg)) detectedBrandsFromText.push('Vivo');
  if (/(?:انفينيكس|إنفينيكس|infinix)/i.test(cleanMsg)) detectedBrandsFromText.push('Infinix');

  const preferredBrands = Array.from(
    new Set([...current.preferredBrands, ...entities.map((m) => m.brand), ...detectedBrandsFromText])
  ).slice(0, 8);

  const hasLatinWords = /\b[a-zA-Z]{2,}\b/.test(cleanMsg);
  const hasArabicWords = /[\u0600-\u06FF]{2,}/.test(cleanMsg);
  const preferredLanguage =
    hasLatinWords && !hasArabicWords
      ? 'en'
      : hasLatinWords && hasArabicWords
        ? 'mixed'
        : 'ar-EG';

  const summaryBits: string[] = [];
  if (models.length > 0) {
    summaryBits.push(models.slice(0, 2).join(' + '));
  } else if (cleanMsg.length >= 6) {
    summaryBits.push(cleanMsg.slice(0, 85));
  }
  if (candidateBudget && candidateBudget >= 1000) {
    summaryBits.push(`ميزانية ${candidateBudget}`);
  }
  if (assistantSummaryHint) {
    summaryBits.push(sanitizeMemorySnippet(assistantSummaryHint).slice(0, 60));
  }

  const nextSummary = appendToCompactedLongTermSummary(
    current.rollingLongTermSummary,
    summaryBits.join(' — ')
  );

  return {
    ...current,
    lastUpdatedAt: new Date().toISOString(),
    preferredLanguage,
    customerName: profile.customerName || current.customerName,
    customerPhone: profile.customerPhone || current.customerPhone,
    accountHandle: profile.accountHandle || current.accountHandle,
    customerGovernorate: profile.customerGovernorate || current.customerGovernorate,
    lastBudgetEgp: nextBudget,
    preferredBrands,
    recentModels,
    interestedModels,
    rollingLongTermSummary: nextSummary,
    turnCount: current.turnCount + 1,
  };
}

export function recordSessionOpenInMemory(current: SessionMemoryState): SessionMemoryState {
  const nowIso = new Date().toISOString();
  const hasHistory =
    current.turnCount > 0 ||
    Boolean(current.customerName) ||
    Boolean(current.rollingLongTermSummary);

  return {
    ...current,
    lastSessionOpenedAt: nowIso,
    archivedSessionsCount: hasHistory
      ? (current.archivedSessionsCount || 0) + 1
      : current.archivedSessionsCount || 0,
  };
}

export function buildPersonalizedWelcomeMessage(
  memory: SessionMemoryState,
  givyConfig?: Partial<GivyCloudConfig> | null,
  lang: Language = 'ar'
): ChatMessage {
  const baseWelcome = givyConfig?.welcomeMessage?.trim() || DEFAULT_GIVY_WELCOME_MESSAGE;
  const hasCustomerContext =
    Boolean(memory.customerName) ||
    (memory.interestedModels && memory.interestedModels.length > 0) ||
    Boolean(memory.lastBudgetEgp) ||
    memory.preferredBrands.length > 0 ||
    memory.turnCount > 0;

  if (!hasCustomerContext) {
    return {
      id: `welcome-${Date.now()}`,
      sender: 'ai',
      text:
        lang === 'en' && !givyConfig?.welcomeMessage
          ? 'Welcome to G Store / Wageeh Mobile Store! Ask me about any phone, upload a phone photo to check stock, compare models, or ask any general question.'
          : baseWelcome,
      timestamp: new Date().toISOString(),
    };
  }

  if (lang === 'en') {
    const greeting = memory.customerName ? `Welcome back, ${memory.customerName}!` : 'Welcome back!';
    const recallParts: string[] = [];
    if (memory.interestedModels?.length) {
      recallParts.push(`recent interest in ${memory.interestedModels.slice(0, 2).join(', ')}`);
    } else if (memory.preferredBrands.length) {
      recallParts.push(`favorite brands (${memory.preferredBrands.slice(0, 2).join(', ')})`);
    }
    if (memory.lastBudgetEgp) {
      recallParts.push(`budget ~${memory.lastBudgetEgp.toLocaleString('en-US')} EGP`);
    }
    const recallLine = recallParts.length
      ? ` I still remember your ${recallParts.join(' and ')}.`
      : '';
    return {
      id: `welcome-${Date.now()}`,
      sender: 'ai',
      text: `${greeting} ❤️📱 Fresh conversation ready.${recallLine} How can I help you today? You can also upload any phone photo for instant matching!`,
      timestamp: new Date().toISOString(),
    };
  }

  const nameGreeting = memory.customerName
    ? `أهلاً بيك من تاني يا أستاذ **${memory.customerName}**! ❤️📱`
    : 'أهلاً بيك من تاني في وجيه ستور! ❤️📱';

  const contextNotes: string[] = [];
  if (memory.interestedModels && memory.interestedModels.length > 0) {
    contextNotes.push(`اهتمامك السابق بـ **${memory.interestedModels.slice(0, 2).join(' و ')}**`);
  } else if (memory.preferredBrands.length > 0) {
    contextNotes.push(`تفضيلك لـ **${memory.preferredBrands.slice(0, 2).join(' / ')}**`);
  }
  if (memory.lastBudgetEgp) {
    contextNotes.push(`ميزانيتك (${memory.lastBudgetEgp.toLocaleString('en-US')} جنيه)`);
  }

  const recallSentence =
    contextNotes.length > 0
      ? `\nمحادثة جديدة نظيفة جاهزة، ولسه فاكر ${contextNotes.join(' و')} عشان نوصل لأفضل اختيار فوراً.`
      : '\nمحادثة جديدة نظيفة جاهزة، وذاكرتي محتفظة بكل تفضيلاتك السابقة.';

  return {
    id: `welcome-${Date.now()}`,
    sender: 'ai',
    text: `${nameGreeting}${recallSentence}\nتقدر تسألني عن أي موبايل، ترفع صورته من الكاميرا/الجاليري، أو تسأل في أي موضوع عام! ✨`,
    timestamp: new Date().toISOString(),
  };
}
