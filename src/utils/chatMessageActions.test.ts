import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChatMessage } from '../types/store';
import {
  prepareEditAndResendMessages,
  prepareResendUserMessage,
} from './chatMessageActions';

const SAMPLE_THREAD: ChatMessage[] = [
  { id: 'welcome', sender: 'ai', text: 'أهلاً بك!', timestamp: '2026-01-01T10:00:00Z' },
  { id: 'u1', sender: 'user', text: 'سعر ايفون 16 كام', timestamp: '2026-01-01T10:01:00Z' },
  { id: 'g1', sender: 'ai', text: 'السعر 78,000 جنيه', timestamp: '2026-01-01T10:01:05Z' },
  { id: 'u2', sender: 'user', text: 'طيب وسعر S25 Ultra', timestamp: '2026-01-01T10:02:00Z' },
  { id: 'g2', sender: 'ai', text: 'السعر 68,500 جنيه', timestamp: '2026-01-01T10:02:05Z' },
];

test('prepareEditAndResendMessages validates non-empty input, sets editedAt, and truncates trailing turns', () => {
  assert.equal(prepareEditAndResendMessages(SAMPLE_THREAD, 'u1', '   '), null);
  assert.equal(prepareEditAndResendMessages(SAMPLE_THREAD, 'g1', 'hack'), null);

  const plan = prepareEditAndResendMessages(
    SAMPLE_THREAD,
    'u1',
    '  سعر ايفون 16 برو ماكس 512 جيجا كام؟  ',
    '2026-01-01T10:05:00Z'
  );
  assert.ok(plan);
  assert.equal(plan.editedText, 'سعر ايفون 16 برو ماكس 512 جيجا كام؟');
  assert.equal(plan.historyBeforeTarget.length, 1);
  assert.equal(plan.historyBeforeTarget[0].id, 'welcome');
  assert.equal(plan.updatedMessages.length, 2);
  assert.equal(plan.updatedMessages[1].id, 'u1');
  assert.equal(plan.updatedMessages[1].editedAt, '2026-01-01T10:05:00Z');
});

test('prepareResendUserMessage handles latest user message in-place and earlier message as append_fresh', () => {
  const latestPlan = prepareResendUserMessage(SAMPLE_THREAD, 'u2');
  assert.ok(latestPlan);
  assert.equal(latestPlan.mode, 'in_place_latest');
  assert.equal(latestPlan.skipUserAppend, true);
  assert.equal(latestPlan.replaceHistory, true);
  assert.equal(latestPlan.updatedMessages?.length, 4);
  assert.equal(latestPlan.historyBeforeTarget?.length, 3);
  assert.equal(latestPlan.textToSend, 'طيب وسعر S25 Ultra');

  const earlierPlan = prepareResendUserMessage(SAMPLE_THREAD, 'u1');
  assert.ok(earlierPlan);
  assert.equal(earlierPlan.mode, 'append_fresh');
  assert.equal(earlierPlan.skipUserAppend, false);
  assert.equal(earlierPlan.replaceHistory, false);
  assert.equal(earlierPlan.textToSend, 'سعر ايفون 16 كام');
});
