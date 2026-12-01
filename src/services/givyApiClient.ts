import type { GivyChatMetadata, GroundingSource, SessionMemoryState } from '../types/givy';
import type { GivyCloudModelId, Product, ProductColor, ProductCondition } from '../types/store';
import { parseSseBuffer } from '../utils/chatStreamParser';
import { DEFAULT_GIVY_CLOUD_MODELS } from '../utils/givyCloudConfig';

export type GivyReasoningMode = 'auto' | 'fast' | 'balanced' | 'deep' | 'maximum';
export type GivyThinkingLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';

export interface GivyPublicModelOption {
  id: GivyCloudModelId;
  label: string;
  labelAr: string;
  description: string;
  descriptionAr: string;
  supportsThinking: boolean;
  supportedThinkingLevels: GivyThinkingLevel[];
  isDefault: boolean;
}

export interface GivyStoreContextPayload {
  storeName?: string;
  address?: string;
  mapsUrl?: string;
  openingHour?: string;
  closingHour?: string;
  ordersWhatsApp?: string;
  generalWhatsApp?: string;
  customStoreInstructions?: string;
  tickerNews?: Array<{ brand: string; title: string; expectedPrice?: string; badgeText?: string }>;
  cartSummary?: Array<{ name: string; quantity: number; price: number }>;
  matchedOrderStatus?: Record<string, unknown>;
  products?: Array<{
    id?: string;
    name: string;
    brand: string;
    condition: string;
    price: number;
    specs: string;
    colors?: ProductColor[];
    hasTax: boolean;
    taxAmount?: string;
    taxInstallmentMonths?: string;
    taxNotes?: string;
  }>;
}

export interface GivyClientChatPayload {
  conversationId: string;
  message: string;
  history: Array<{ sender: 'user' | 'ai'; text: string }>;
  replaceHistory?: boolean;
  sessionMemory: SessionMemoryState;
  unavailableModel?: string;
  imageAttachment?: { base64: string; mimeType: string };
  storeContext: GivyStoreContextPayload;
  model?: string;
  reasoningMode?: GivyReasoningMode;
}

export interface ScannedProductDraftClient {
  name: string;
  brand: Product['brand'];
  category: Product['category'];
  condition: ProductCondition;
  modelCode?: string;
  detectedColor?: ProductColor;
  colors: ProductColor[];
  screen?: string;
  processor?: string;
  ram?: string;
  storage?: string;
  camera?: string;
  battery?: string;
  specs: string;
  images: string[];
  notes?: string;
  modelUsed?: string;
  groundingSources?: GroundingSource[];
}

export interface GivyServerConfigResponse {
  ok: boolean;
  chatReady: boolean;
  aiConnected: boolean;
  databaseConfigured?: boolean;
  defaultModel: string;
  allowModelSelection: boolean;
  models: GivyPublicModelOption[];
  capabilities?: string[];
}

async function parseErrorResponse(res: Response, fallbackMessage: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return fallbackMessage;
    try {
      const parsed = JSON.parse(text) as { message?: string; error?: string };
      return parsed.message || parsed.error || fallbackMessage;
    } catch {
      return text.slice(0, 200);
    }
  } catch {
    return fallbackMessage;
  }
}

export async function fetchGivyServerConfig(): Promise<GivyServerConfigResponse> {
  try {
    const res = await fetch('/api/ai/config', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      return (await res.json()) as GivyServerConfigResponse;
    }
  } catch {
    // Fall back gracefully when offline or while server boots
  }

  return {
    ok: false,
    chatReady: true,
    aiConnected: false,
    defaultModel: 'givy-chat',
    allowModelSelection: false,
    models: DEFAULT_GIVY_CLOUD_MODELS.map((m, idx) => ({
      id: m.id,
      label: m.label,
      labelAr: m.labelAr,
      description: 'Standalone Givy chat shell ready to connect.',
      descriptionAr: 'واجهة شات جيفي مستقلة وجاهزة للربط لاحقاً.',
      supportsThinking: m.supportsThinking,
      supportedThinkingLevels: m.supportedThinkingLevels,
      isDefault: idx === 0,
    })),
    capabilities: ['standalone_chat_shell'],
  };
}

export async function probeServerChatConnection(): Promise<{
  ok: boolean;
  latencyMs: number;
  errorCode?: string;
}> {
  const t0 = Date.now();
  try {
    const res = await fetch('/api/ai/probe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      latencyMs?: number;
      errorCode?: string;
    };
    return {
      ok: Boolean(data?.ok),
      latencyMs: typeof data?.latencyMs === 'number' ? data.latencyMs : Date.now() - t0,
      errorCode: data?.errorCode,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      errorCode: err instanceof Error ? err.message : 'SERVER_PROBE_FAILED',
    };
  }
}

export async function scanProductBarcodeWithAi(payload: {
  codeText?: string;
  imageBase64?: string;
  mimeType?: string;
  model?: string;
}): Promise<ScannedProductDraftClient> {
  const res = await fetch('/api/ai/scan-barcode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errMsg = await parseErrorResponse(
      res,
      `تعذر تحليل الباركود عبر الخادم (${res.status}).`
    );
    throw new Error(errMsg);
  }

  return (await res.json()) as ScannedProductDraftClient;
}

export async function resetRemoteGivyConversation(conversationId: string): Promise<void> {
  if (!conversationId) return;
  try {
    await fetch(`/api/ai/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE',
    });
  } catch {
    // Ignore non-critical remote cleanup errors
  }
}

export async function syncCustomerMemoryWithServer(
  sessionMemory: SessionMemoryState
): Promise<{ ok: boolean; memory: SessionMemoryState; databaseConfigured: boolean }> {
  try {
    const res = await fetch('/api/ai/memory/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sessionMemory }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        memory?: SessionMemoryState;
        databaseConfigured?: boolean;
      };
      if (data?.memory) {
        return {
          ok: Boolean(data.ok),
          memory: data.memory,
          databaseConfigured: Boolean(data.databaseConfigured),
        };
      }
    }
  } catch {
    // Non-blocking fallback when offline or server busy
  }
  return {
    ok: false,
    memory: sessionMemory,
    databaseConfigured: false,
  };
}

export async function streamGivyChat(params: {
  payload: GivyClientChatPayload;
  signal: AbortSignal;
  onStatus?: (stage: { stage: string; labelAr: string; labelEn: string }) => void;
  onMeta?: (metadata: Partial<GivyChatMetadata>) => void;
  onChunk?: (accumulatedText: string) => void;
}): Promise<{ reply: string; metadata: Partial<GivyChatMetadata> }> {
  const { payload, signal, onStatus, onMeta, onChunk } = params;

  const res = await fetch('/api/ai/chat/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const errMsg = await parseErrorResponse(res, `AI request failed (${res.status})`);
    throw new Error(errMsg);
  }

  let accumulated = '';
  let latestMetadata: Partial<GivyChatMetadata> = {};

  const applyEvents = (
    events: ReturnType<typeof parseSseBuffer>['events']
  ) => {
    for (const evt of events) {
      if (evt.type === 'status') {
        onStatus?.({
          stage: evt.stage,
          labelAr: evt.labelAr,
          labelEn: evt.labelEn,
        });
      } else if (evt.type === 'meta') {
        latestMetadata = { ...latestMetadata, ...evt.metadata };
        onMeta?.(latestMetadata);
      } else if (evt.type === 'chunk') {
        if (evt.text) {
          accumulated += evt.text;
          onChunk?.(accumulated);
        }
      } else if (evt.type === 'done') {
        if (evt.reply && !accumulated.trim()) {
          accumulated = evt.reply;
          onChunk?.(accumulated);
        } else if (evt.reply) {
          accumulated = evt.reply;
        }
        if (evt.metadata) {
          latestMetadata = { ...latestMetadata, ...evt.metadata };
          onMeta?.(latestMetadata);
        }
      } else if (evt.type === 'error') {
        throw new Error(evt.error || evt.code || 'CHAT_STREAM_ERROR');
      }
    }
  };

  if (!res.body) {
    const fullText = await res.text();
    const { events, remainder } = parseSseBuffer(`${fullText}\n\n`);
    applyEvents(events);
    if (remainder.trim()) {
      const tail = parseSseBuffer(`${remainder}\n\n`);
      applyEvents(tail.events);
    }
  } else {
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let sseBuffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const parsed = parseSseBuffer(sseBuffer);
      sseBuffer = parsed.remainder;
      applyEvents(parsed.events);
    }

    sseBuffer += decoder.decode();
    if (sseBuffer.trim()) {
      const parsedTail = parseSseBuffer(`${sseBuffer}\n\n`);
      applyEvents(parsedTail.events);
    }
  }

  const finalReply = accumulated.trim();
  if (!finalReply) {
    throw new Error('CHAT_EMPTY_RESPONSE');
  }

  return {
    reply: finalReply,
    metadata: latestMetadata,
  };
}
