import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildSanitizedIncident,
  createInitialModuleHealth,
  recordModuleSuccess,
  sanitizeIncidentText,
} from './src/utils/selfRecovery';
import type { IncidentReport } from './src/types/givy';
import { createGivyCore } from './server/givy/givy_core';

dotenv.config({ path: '.env.local', override: false });
dotenv.config({ override: false });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const serverHealth = createInitialModuleHealth();
const incidentLog: IncidentReport[] = [];
const givyCore = createGivyCore();

function logServerIncident(report: IncidentReport) {
  incidentLog.unshift(report);
  if (incidentLog.length > 100) incidentLog.length = 100;
}

async function startServer() {
  const app = express();
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', async (req, res) => {
    const config = givyCore.getPublicConfig();
    if (req.query.probe === '1') {
      const probe = await givyCore.probeConnection();
      serverHealth.ai_chat_service = givyCore.getChatHealth();
      res.json({
        ok: probe.ok,
        service: 'wageeh-g-store',
        chatReady: config.chatReady,
        aiConnected: config.aiConnected,
        databaseConfigured: config.databaseConfigured,
        model: config.defaultModel,
        capabilities: config.capabilities,
        probe,
      });
      return;
    }
    res.json({
      ok: true,
      service: 'wageeh-g-store',
      chatReady: config.chatReady,
      aiConnected: config.aiConnected,
      databaseConfigured: config.databaseConfigured,
      model: config.defaultModel,
      capabilities: config.capabilities,
    });
  });

  app.post('/api/ai/probe', async (_req, res) => {
    const probe = await givyCore.probeConnection();
    serverHealth.ai_chat_service = givyCore.getChatHealth();
    res.json(probe);
  });

  app.get('/api/health/modules', (_req, res) => {
    serverHealth.ai_chat_service = givyCore.getChatHealth();
    res.json({
      ok: true,
      modules: Object.values(serverHealth),
      recentIncidentsCount: incidentLog.length,
    });
  });

  app.post('/api/recover', (req, res) => {
    const { moduleId } = req.body || {};
    if (moduleId && serverHealth[moduleId as keyof typeof serverHealth]) {
      serverHealth[moduleId as keyof typeof serverHealth] = recordModuleSuccess(
        serverHealth[moduleId as keyof typeof serverHealth]
      );
      if (moduleId === 'ai_chat_service') {
        serverHealth.ai_chat_service = givyCore.resetChatHealth();
      }
    } else {
      for (const key of Object.keys(serverHealth) as Array<keyof typeof serverHealth>) {
        serverHealth[key] = recordModuleSuccess(serverHealth[key]);
      }
      serverHealth.ai_chat_service = givyCore.resetChatHealth();
    }

    const inc = buildSanitizedIncident({
      moduleId: moduleId || 'givy_chat',
      severity: 'low',
      errorCode: 'MANUAL_OR_AUTO_RECOVERY',
      summary: 'Server module health verified and circuit breakers reset',
      stepsExecuted: ['module_circuit_reset'],
      outcome: 'recovered',
    });
    logServerIncident(inc);

    res.json({
      ok: true,
      modules: Object.values(serverHealth),
      incident: inc,
    });
  });

  app.get('/api/incidents', (_req, res) => {
    res.json({ ok: true, incidents: incidentLog });
  });

  app.post('/api/incidents', (req, res) => {
    const { moduleId, severity, errorCode, summary, stepsExecuted, outcome } = req.body || {};
    const report = buildSanitizedIncident({
      moduleId: moduleId || 'product_catalog',
      severity: severity || 'medium',
      errorCode: sanitizeIncidentText(String(errorCode || 'CLIENT_INCIDENT')),
      summary: sanitizeIncidentText(String(summary || 'Client reported issue')),
      stepsExecuted: Array.isArray(stepsExecuted) ? stepsExecuted.slice(0, 12) : [],
      outcome: outcome || 'degraded_fallback',
    });
    logServerIncident(report);
    res.json({ ok: true, incident: report });
  });

  app.get('/api/ai/models', (_req, res) => {
    res.json({
      ok: true,
      ...givyCore.getPublicConfig(),
    });
  });

  app.get('/api/ai/config', (_req, res) => {
    res.json({
      ok: true,
      ...givyCore.getPublicConfig(),
    });
  });

  app.delete('/api/ai/conversations/:id', (req, res) => {
    const id = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const cleared = id ? givyCore.resetConversation(id) : false;
    res.json({ ok: true, conversationId: id, cleared });
  });

  app.post('/api/ai/memory/sync', async (req, res) => {
    const incoming = req.body?.sessionMemory;
    if (!incoming || typeof incoming !== 'object' || typeof incoming.sessionId !== 'string') {
      res.status(400).json({ error: 'INVALID_SESSION_MEMORY' });
      return;
    }
    try {
      const hydrated = await givyCore.firestoreBridge.hydrateCustomerMemory(incoming);
      await givyCore.firestoreBridge.persistCustomerMemory(hydrated);
      res.json({
        ok: true,
        databaseConfigured: givyCore.firestoreBridge.isConfigured(),
        memory: hydrated,
      });
    } catch {
      res.json({
        ok: false,
        databaseConfigured: givyCore.firestoreBridge.isConfigured(),
        memory: incoming,
      });
    }
  });

  app.get('/api/updates/brands', async (req, res) => {
    const brandQuery = String(req.query.brand || '').trim();
    const result = await givyCore.getLiveBrandUpdates(brandQuery);
    res.json(result);
  });

  app.post('/api/ai/chat', async (req, res) => {
    const { message, imageAttachment } = req.body || {};
    const hasMessage = typeof message === 'string' && message.trim().length > 0;
    const hasImage =
      imageAttachment &&
      typeof imageAttachment === 'object' &&
      typeof imageAttachment.base64 === 'string' &&
      imageAttachment.base64.trim().length > 0;
    if (!hasMessage && !hasImage) {
      res.status(400).json({ error: 'Message or image attachment is required' });
      return;
    }

    try {
      const result = await givyCore.chat(req.body);
      serverHealth.ai_chat_service = givyCore.getChatHealth();
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CHAT_ERROR';
      res.status(500).json({ error: 'CHAT_ERROR', message: msg });
    }
  });

  app.post('/api/ai/chat/stream', async (req, res) => {
    const { message, imageAttachment } = req.body || {};
    const hasMessage = typeof message === 'string' && message.trim().length > 0;
    const hasImage =
      imageAttachment &&
      typeof imageAttachment === 'object' &&
      typeof imageAttachment.base64 === 'string' &&
      imageAttachment.base64.trim().length > 0;
    if (!hasMessage && !hasImage) {
      res.status(400).json({ error: 'Message or image attachment is required' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendSse = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const abortController = new AbortController();
    req.on('close', () => {
      abortController.abort();
    });

    try {
      await givyCore.streamChat(
        req.body,
        (event) => sendSse(event as unknown as Record<string, unknown>),
        abortController.signal
      );
      serverHealth.ai_chat_service = givyCore.getChatHealth();
      if (!res.writableEnded) res.end();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CHAT_STREAM_ERROR';
      logServerIncident(
        buildSanitizedIncident({
          moduleId: 'ai_chat_service',
          severity: 'medium',
          errorCode: 'CHAT_STREAM_ERROR',
          summary: sanitizeIncidentText(msg),
          stepsExecuted: ['circuit_breaker_checked'],
          outcome: 'failed',
        })
      );
      sendSse({
        type: 'error',
        code: 'CHAT_STREAM_ERROR',
        error: msg,
      });
      if (!res.writableEnded) res.end();
    }
  });

  app.post('/api/ai/scan-barcode', async (req, res) => {
    const { codeText, imageBase64, mimeType, model } = req.body || {};
    const hasCode = typeof codeText === 'string' && codeText.trim().length > 0;
    const hasImage = typeof imageBase64 === 'string' && imageBase64.trim().length > 0;
    if (!hasCode && !hasImage) {
      res.status(400).json({
        error: 'BARCODE_OR_IMAGE_REQUIRED',
        message: 'يرجى تصوير الباركود أو إدخال الكود أولاً.',
      });
      return;
    }

    try {
      const draft = await givyCore.scanBarcode({
        codeText: hasCode ? codeText : undefined,
        imageBase64: hasImage ? imageBase64 : undefined,
        mimeType: typeof mimeType === 'string' ? mimeType : undefined,
        model: typeof model === 'string' ? model : undefined,
      });
      res.json(draft);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SCAN_FAILED';
      res.status(500).json({ error: 'BARCODE_SCAN_ERROR', message: msg });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Wageeh G Store server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
