import type { ChatTurnContent, SanitizedTurnHistoryItem } from './types';

export interface StoredConversationSession {
  conversationId: string;
  turns: SanitizedTurnHistoryItem[];
  rollingSummary: string;
  createdAt: string;
  updatedAt: string;
  totalTurnsCount: number;
}

export interface ConversationManager {
  getSession(conversationId: string): StoredConversationSession | null;
  hydrateFromClientHistory(
    conversationId: string,
    clientHistory: SanitizedTurnHistoryItem[],
    replaceHistory?: boolean
  ): StoredConversationSession;
  appendTurn(
    conversationId: string,
    userText: string,
    modelText: string
  ): StoredConversationSession;
  buildConversationContents(
    conversationId: string,
    currentUserMessage: string,
    clientHistory?: SanitizedTurnHistoryItem[],
    replaceHistory?: boolean,
    imageAttachment?: { base64: string; mimeType: string },
    visionPromptText?: string
  ): { contents: ChatTurnContent[]; rollingSummary: string };
  clearConversation(conversationId: string): boolean;
  getActiveSessionCount(): number;
}

const MAX_ACTIVE_TURNS = 16;
const MAX_SESSIONS_IN_MEMORY = 400;

function compactOldTurnsIntoSummary(
  existingSummary: string,
  turnsToCompact: SanitizedTurnHistoryItem[]
): string {
  if (turnsToCompact.length === 0) return existingSummary;
  const snippets = turnsToCompact.map((t) => {
    const speaker = t.role === 'user' ? 'User' : 'Givy';
    const clean = t.text.replace(/\s+/g, ' ').slice(0, 140);
    return `${speaker}: ${clean}`;
  });
  const merged = [existingSummary, ...snippets].filter(Boolean).join(' | ');
  return merged.slice(-1400);
}

export function createConversationManager(options?: {
  maxSessions?: number;
  maxActiveTurns?: number;
}): ConversationManager {
  const maxSessions = options?.maxSessions ?? MAX_SESSIONS_IN_MEMORY;
  const maxActiveTurns = options?.maxActiveTurns ?? MAX_ACTIVE_TURNS;
  const sessions = new Map<string, StoredConversationSession>();

  const touchLRU = (id: string, session: StoredConversationSession) => {
    sessions.delete(id);
    sessions.set(id, session);
    if (sessions.size > maxSessions) {
      const oldestKey = sessions.keys().next().value;
      if (oldestKey) sessions.delete(oldestKey);
    }
  };

  return {
    getSession(conversationId) {
      return sessions.get(conversationId) ?? null;
    },

    hydrateFromClientHistory(conversationId, clientHistory, replaceHistory = false) {
      const existing = sessions.get(conversationId);
      if (!replaceHistory && existing && existing.turns.length > 0) {
        touchLRU(conversationId, existing);
        return existing;
      }

      const now = new Date().toISOString();
      const overflowCount = Math.max(0, clientHistory.length - maxActiveTurns);
      const compactedSummary =
        overflowCount > 0
          ? compactOldTurnsIntoSummary('', clientHistory.slice(0, overflowCount))
          : '';
      const activeTurns = clientHistory.slice(-maxActiveTurns);

      const created: StoredConversationSession = {
        conversationId,
        turns: activeTurns,
        rollingSummary: compactedSummary,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        totalTurnsCount: clientHistory.length,
      };
      touchLRU(conversationId, created);
      return created;
    },

    appendTurn(conversationId, userText, modelText) {
      const now = new Date().toISOString();
      const current =
        sessions.get(conversationId) ??
        ({
          conversationId,
          turns: [],
          rollingSummary: '',
          createdAt: now,
          updatedAt: now,
          totalTurnsCount: 0,
        } satisfies StoredConversationSession);

      const nextTurns: SanitizedTurnHistoryItem[] = [
        ...current.turns,
        { role: 'user', text: userText.slice(0, 4000), timestamp: now },
        { role: 'model', text: modelText.slice(0, 6000), timestamp: now },
      ];

      let rollingSummary = current.rollingSummary;
      let trimmedTurns = nextTurns;
      if (nextTurns.length > maxActiveTurns) {
        const overflow = nextTurns.slice(0, nextTurns.length - maxActiveTurns);
        rollingSummary = compactOldTurnsIntoSummary(rollingSummary, overflow);
        trimmedTurns = nextTurns.slice(-maxActiveTurns);
      }

      const updated: StoredConversationSession = {
        ...current,
        turns: trimmedTurns,
        rollingSummary,
        updatedAt: now,
        totalTurnsCount: current.totalTurnsCount + 2,
      };
      touchLRU(conversationId, updated);
      return updated;
    },

    buildConversationContents(
      conversationId,
      currentUserMessage,
      clientHistory = [],
      replaceHistory = false,
      imageAttachment,
      visionPromptText
    ) {
      const session = this.hydrateFromClientHistory(
        conversationId,
        clientHistory,
        replaceHistory
      );
      const historyTurns = session.turns;

      const finalText = (
        imageAttachment?.base64
          ? visionPromptText || currentUserMessage
          : currentUserMessage
      ).trim();

      const rawTurns: SanitizedTurnHistoryItem[] = [
        ...historyTurns.filter((t) => Boolean(t.text && t.text.trim())),
        { role: 'user', text: finalText },
      ];

      const normalized: SanitizedTurnHistoryItem[] = [];
      for (const turn of rawTurns) {
        if (normalized.length === 0 && turn.role === 'model') {
          continue;
        }
        const prev = normalized[normalized.length - 1];
        if (prev && prev.role === turn.role) {
          if (prev.text.trim() !== turn.text.trim()) {
            prev.text = `${prev.text}\n${turn.text}`;
          }
          continue;
        }
        normalized.push({ ...turn });
      }

      const contents: ChatTurnContent[] = normalized.map((t, idx) => {
        const isFinalUserTurn = idx === normalized.length - 1 && t.role === 'user';
        if (isFinalUserTurn && imageAttachment?.base64) {
          const cleanData = imageAttachment.base64.replace(/^data:[^;]+;base64,/i, '');
          return {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: imageAttachment.mimeType || 'image/jpeg',
                  data: cleanData,
                },
              },
              { text: t.text },
            ],
          };
        }
        return {
          role: t.role,
          parts: [{ text: t.text }],
        };
      });

      return {
        contents,
        rollingSummary: session.rollingSummary,
      };
    },

    clearConversation(conversationId) {
      return sessions.delete(conversationId);
    },

    getActiveSessionCount() {
      return sessions.size;
    },
  };
}
