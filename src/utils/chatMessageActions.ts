import type { ChatMessage } from '../types/store';

export interface EditAndResendPlan {
  updatedMessages: ChatMessage[];
  historyBeforeTarget: ChatMessage[];
  editedText: string;
}

/**
 * Updates a sender ('user') message inline, marks `editedAt`, and truncates any
 * subsequent replies so the assistant cleanly re-evaluates from the edited message.
 */
export function prepareEditAndResendMessages(
  messages: ChatMessage[],
  targetMessageId: string,
  nextText: string,
  nowIso = new Date().toISOString()
): EditAndResendPlan | null {
  const trimmed = nextText.trim();
  if (!trimmed) return null;

  const targetIndex = messages.findIndex(
    (m) => m.id === targetMessageId && m.sender === 'user'
  );
  if (targetIndex === -1) return null;

  const historyBeforeTarget = messages.slice(0, targetIndex);
  const targetMsg = messages[targetIndex];
  const updatedTarget: ChatMessage = {
    ...targetMsg,
    text: trimmed,
    editedAt: nowIso,
  };

  return {
    updatedMessages: [...historyBeforeTarget, updatedTarget],
    historyBeforeTarget,
    editedText: trimmed,
  };
}

export interface ResendUserMessagePlan {
  mode: 'in_place_latest' | 'append_fresh';
  textToSend: string;
  updatedMessages?: ChatMessage[];
  historyBeforeTarget?: ChatMessage[];
  skipUserAppend: boolean;
  replaceHistory: boolean;
}

/**
 * Builds the cleanest resend plan for any sender ('user') message:
 * - If it's the latest user message in the chat (e.g. after a network error or wanting
 *   a fresh answer), drops the trailing reply and re-runs in-place without duplicating
 *   the user's bubble.
 * - If it's an earlier user message in a longer thread, keeps prior context intact and
 *   resends it as a fresh message at the end of the conversation.
 */
export function prepareResendUserMessage(
  messages: ChatMessage[],
  targetMessageId: string
): ResendUserMessagePlan | null {
  const targetIndex = messages.findIndex(
    (m) => m.id === targetMessageId && m.sender === 'user'
  );
  if (targetIndex === -1) return null;

  const targetMsg = messages[targetIndex];
  const trimmed = targetMsg.text.trim();
  if (!trimmed) return null;

  let lastUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].sender === 'user') {
      lastUserIndex = i;
      break;
    }
  }

  if (targetIndex === lastUserIndex) {
    return {
      mode: 'in_place_latest',
      textToSend: trimmed,
      updatedMessages: messages.slice(0, targetIndex + 1),
      historyBeforeTarget: messages.slice(0, targetIndex),
      skipUserAppend: true,
      replaceHistory: true,
    };
  }

  return {
    mode: 'append_fresh',
    textToSend: trimmed,
    skipUserAppend: false,
    replaceHistory: false,
  };
}
