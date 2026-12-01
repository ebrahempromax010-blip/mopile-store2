import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptySessionMemory } from '../utils/conversationMemory';
import {
  fetchGivyServerConfig,
  probeServerChatConnection,
  resetRemoteGivyConversation,
  scanProductBarcodeWithAi,
  streamGivyChat,
  type GivyClientChatPayload,
} from './givyApiClient';

function createSseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(encoder.encode(c));
      }
      controller.close();
    },
  });
}

function buildPayload(): GivyClientChatPayload {
  return {
    conversationId: 'sess_test_1',
    message: 'سعر Galaxy S25 Ultra كام؟',
    history: [],
    sessionMemory: createEmptySessionMemory('sess_test_1'),
    storeContext: {
      storeName: 'وجيه ستور',
      products: [],
    },
  };
}

test('fetchGivyServerConfig and probeServerChatConnection hit /api/ai/config and /api/ai/probe', async () => {
  const originalFetch = globalThis.fetch;
  const called: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    called.push(url);
    if (url === '/api/ai/config') {
      return new Response(
        JSON.stringify({
          ok: true,
          chatReady: true,
          aiConnected: false,
          defaultModel: 'givy-chat',
          allowModelSelection: false,
          models: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: true, chatReady: true, aiConnected: false, latencyMs: 12 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const cfg = await fetchGivyServerConfig();
    assert.equal(cfg.ok, true);
    assert.equal(cfg.chatReady, true);
    assert.equal(cfg.aiConnected, false);
    assert.equal(cfg.defaultModel, 'givy-chat');

    const probe = await probeServerChatConnection();
    assert.equal(probe.ok, true);
    assert.equal(probe.latencyMs, 12);
    assert.deepEqual(called, ['/api/ai/config', '/api/ai/probe']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('streamGivyChat parses SSE status, meta, chunk, and done events cleanly from /api/ai/chat/stream', async () => {
  const originalFetch = globalThis.fetch;
  const statuses: string[] = [];
  const accumulatedChunks: string[] = [];
  let capturedMetaModel: string | undefined;

  globalThis.fetch = (async () => {
    const body = createSseStream([
      'data: {"type":"status","stage":"analyzing_intent","labelAr":"جيفي يجهز الرد","labelEn":"Preparing chat response"}\n\n',
      'data: {"type":"meta","metadata":{"modelUsed":"givy-chat"}}\n\n',
      'data: {"type":"chunk","text":"أهلاً "}\n\n',
      'data: {"type":"chunk","text":"بيك في وجيه ستور!"}\n\n',
      'data: {"type":"done","reply":"أهلاً بيك في وجيه ستور!","metadata":{"modelUsed":"givy-chat"}}\n\n',
    ]);
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }) as typeof fetch;

  try {
    const result = await streamGivyChat({
      payload: buildPayload(),
      signal: new AbortController().signal,
      onStatus: (st) => statuses.push(st.stage),
      onMeta: (m) => {
        capturedMetaModel = m.modelUsed;
      },
      onChunk: (acc) => accumulatedChunks.push(acc),
    });

    assert.deepEqual(statuses, ['analyzing_intent']);
    assert.equal(capturedMetaModel, 'givy-chat');
    assert.deepEqual(accumulatedChunks, ['أهلاً ', 'أهلاً بيك في وجيه ستور!']);
    assert.equal(result.reply, 'أهلاً بيك في وجيه ستور!');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('streamGivyChat propagates server HTTP errors and SSE error events without masking', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async () => {
    return new Response(
      JSON.stringify({
        error: 'SERVICE_UNAVAILABLE',
        message: 'خدمة الشات متوقفة مؤقتاً',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    await assert.rejects(
      streamGivyChat({
        payload: buildPayload(),
        signal: new AbortController().signal,
      }),
      /خدمة الشات متوقفة مؤقتاً/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  globalThis.fetch = (async () => {
    const body = createSseStream([
      'data: {"type":"error","code":"CHAT_STREAM_ERROR","error":"تعذر إتمام الطلب"}\n\n',
    ]);
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }) as typeof fetch;

  try {
    await assert.rejects(
      streamGivyChat({
        payload: buildPayload(),
        signal: new AbortController().signal,
      }),
      /تعذر إتمام الطلب/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('scanProductBarcodeWithAi and resetRemoteGivyConversation call server routes', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    calls.push({ url, method });
    if (url === '/api/ai/scan-barcode') {
      return new Response(
        JSON.stringify({
          name: 'Samsung Galaxy S25 Ultra 256GB',
          brand: 'Samsung',
          category: 'Samsung',
          condition: 'new',
          colors: [{ name: 'أسود تيتانيوم', hex: '#1C1E22' }],
          specs: 'Snapdragon 8 Elite · 256GB',
          images: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  try {
    const draft = await scanProductBarcodeWithAi({ codeText: 'SM-S938BZKDEGY' });
    assert.equal(draft.name, 'Samsung Galaxy S25 Ultra 256GB');
    assert.equal(draft.colors[0]?.name, 'أسود تيتانيوم');

    await resetRemoteGivyConversation('sess_abc');
    assert.deepEqual(calls, [
      { url: '/api/ai/scan-barcode', method: 'POST' },
      { url: '/api/ai/conversations/sess_abc', method: 'DELETE' },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
