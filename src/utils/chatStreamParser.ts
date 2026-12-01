import type { GivyChatMetadata } from '../types/givy';

export type ChatStreamEvent =
  | {
      type: 'status';
      stage: string;
      labelAr: string;
      labelEn: string;
    }
  | { type: 'meta'; metadata: Partial<GivyChatMetadata>; source?: string }
  | { type: 'chunk'; text: string }
  | { type: 'done'; reply: string; source?: string; metadata?: Partial<GivyChatMetadata> }
  | { type: 'error'; error: string; code?: string };

export interface ParsedSseBatch {
  events: ChatStreamEvent[];
  remainder: string;
}

/**
 * Parses incremental SSE text chunks safely even when JSON payloads split across network packets.
 */
export function parseSseBuffer(buffer: string): ParsedSseBatch {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remainder = blocks.pop() ?? '';
  const events: ChatStreamEvent[] = [];

  for (const block of blocks) {
    const dataLines = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart());

    if (dataLines.length === 0) continue;
    const rawPayload = dataLines.join('\n').trim();
    if (!rawPayload || rawPayload === '[DONE]') continue;

    try {
      const parsed = JSON.parse(rawPayload) as ChatStreamEvent;
      if (parsed && typeof parsed.type === 'string') {
        events.push(parsed);
      }
    } catch {
      // Ignore malformed partial SSE line safely
    }
  }

  return { events, remainder };
}

export type MarkdownBlock =
  | { type: 'code'; language: string; content: string }
  | { type: 'heading'; level: 1 | 2 | 3; content: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'paragraph'; content: string };

/**
 * Lightweight, safe block-level Markdown tokenizer (fenced code, headings, lists, paragraphs).
 * Avoids raw HTML injection while giving ChatGPT-grade formatting.
 */
export function tokenizeMarkdownBlocks(text: string): MarkdownBlock[] {
  const source = String(text || '').replace(/\r\n/g, '\n');
  if (!source.trim()) return [];

  const blocks: MarkdownBlock[] = [];
  const lines = source.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const language = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && /^```\s*$/.test(lines[i])) i++;
      blocks.push({ type: 'code', language, content: codeLines.join('\n') });
      continue;
    }

    // Blank line separator
    if (!line.trim()) {
      i++;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, content: headingMatch[2].trim() });
      i++;
      continue;
    }

    // Bullet list (- or * or •)
    if (/^\s*(?:[-*•])\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*(?:[-*•])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*(?:[-*•])\s+/, '').trim());
        i++;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Numbered list (1. 2. ...)
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, '').trim());
        i++;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (collect consecutive non-special lines)
    const paraLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i]) &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !/^\s*(?:[-*•])\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'paragraph', content: paraLines.join('\n') });
  }

  return blocks;
}

export type InlineSegment =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; label: string; href: string };

/**
 * Tokenizes inline bold (**...**), inline code (`...`), and safe http(s) links [label](url).
 */
export function tokenizeInlineMarkdown(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      segments.push({ type: 'bold', value: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      segments.push({ type: 'code', value: token.slice(1, -1) });
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        segments.push({ type: 'link', label: linkMatch[1], href: linkMatch[2] });
      } else {
        segments.push({ type: 'text', value: token });
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}

export type DetectedSpeechLanguage = 'ar' | 'en';

export function detectSpeechLanguage(text: string): DetectedSpeechLanguage {
  const arabicChars = (String(text || '').match(/[\u0600-\u06FF]/g) || []).length;
  const latinChars = (String(text || '').match(/[A-Za-z]/g) || []).length;
  if (arabicChars > 0 && arabicChars >= latinChars * 0.25) {
    return 'ar';
  }
  return arabicChars > 0 && latinChars === 0 ? 'ar' : 'en';
}

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

/**
 * Selects the highest-quality voice matching the detected language.
 * For Arabic: prioritizes Egyptian Arabic (ar-EG), then Gulf/Modern Arabic (ar-SA/ar-AE), then any ar*.
 * For English: prioritizes en-US / en-GB natural voices, then any en*.
 */
export function selectBestSpeechVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  lang: DetectedSpeechLanguage
): T | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  const scoreVoice = (v: T): number => {
    const vLang = (v.lang || '').toLowerCase().replace('_', '-');
    const vName = (v.name || '').toLowerCase();
    let score = -1;

    if (lang === 'ar') {
      if (vLang === 'ar-eg') score = 100;
      else if (vLang.startsWith('ar-eg')) score = 95;
      else if (vLang === 'ar-sa') score = 75;
      else if (vLang === 'ar-ae' || vLang === 'ar-001') score = 70;
      else if (vLang.startsWith('ar')) score = 60;
      else return -1;

      if (/(salma|shakir|hoda|egypt|مصر)/.test(vName)) score += 25;
    } else {
      if (vLang === 'en-us') score = 100;
      else if (vLang === 'en-gb') score = 95;
      else if (vLang.startsWith('en')) score = 75;
      else return -1;

      if (/(aria|jenny|guy|natural|neural)/.test(vName)) score += 20;
    }

    if (/(google|natural|neural|microsoft|enhanced|premium)/.test(vName)) score += 15;
    if (v.localService === false) score += 5;
    if (v.default) score += 2;
    return score;
  };

  let best: T | null = null;
  let bestScore = -1;
  for (const voice of voices) {
    const s = scoreVoice(voice);
    if (s > bestScore) {
      bestScore = s;
      best = voice;
    }
  }
  return best;
}

/**
 * Thoroughly prepares AI replies (Arabic / English / mixed) for fluent, natural Web Speech narration.
 * Removes markdown, URLs, code syntax, tables, and emoji/symbol noise while expanding Arabic store shorthand.
 */
export function prepareTextForSpeech(text: string): string {
  const source = String(text || '');
  const lang = detectSpeechLanguage(source);
  const codeReplacement = lang === 'ar' ? ' كود برمجي ' : ' code snippet ';

  let cleaned = source
    .replace(/```[\s\S]*?```/g, codeReplacement)
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s)]+/gi, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>+\s?/gm, '')
    .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/[*•_~`#<>{}[\]\\^]/g, ' ')
    // Strip pictographs/emojis so TTS engines do not read out Unicode emoji descriptions
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ');

  if (lang === 'ar') {
    cleaned = cleaned
      .replace(/ج\.م/g, ' جنيه مصري ')
      .replace(/\bG\s*Store\b/gi, 'جي ستور')
      .replace(/(\d+)\s*GB\b/gi, '$1 جيجابايت ')
      .replace(/(\d+)\s*TB\b/gi, '$1 تيرابايت ')
      .replace(/(\d+)\s*MP\b/gi, '$1 ميجابيكسل ')
      .replace(/(\d+)\s*mAh\b/gi, '$1 مللي أمبير ')
      .replace(/(\d+)\s*Hz\b/gi, '$1 هيرتز ')
      .replace(/(\d+)\s*W\b/gi, '$1 وات ');
  }

  return cleaned
    .replace(/\s*([،,;؛.!?؟])\s*/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips markdown syntax for clean Text-to-Speech narration.
 */
export function stripMarkdownForSpeech(text: string): string {
  return prepareTextForSpeech(text);
}

