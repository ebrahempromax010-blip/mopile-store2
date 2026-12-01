import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectSpeechLanguage,
  parseSseBuffer,
  prepareTextForSpeech,
  selectBestSpeechVoice,
  stripMarkdownForSpeech,
  tokenizeInlineMarkdown,
  tokenizeMarkdownBlocks,
} from './chatStreamParser';

test('parseSseBuffer parses chunked SSE events across partial packet boundaries', () => {
  const part1 = 'data: {"type":"meta","source":"gemini","metadata":{"intent":"general_knowledge"}}\n\ndata: {"type":"ch';
  const part2 = 'unk","text":"أهلاً "}\n\ndata: {"type":"chunk","text":"يا فندم!"}\n\ndata: {"type":"done","reply":"أهلاً يا فندم!"}\n\n';

  const res1 = parseSseBuffer(part1);
  assert.equal(res1.events.length, 1);
  assert.equal(res1.events[0].type, 'meta');
  assert.equal(res1.remainder, 'data: {"type":"ch');

  const res2 = parseSseBuffer(res1.remainder + part2);
  assert.equal(res2.events.length, 3);
  assert.equal(res2.events[0].type, 'chunk');
  if (res2.events[0].type === 'chunk') {
    assert.equal(res2.events[0].text, 'أهلاً ');
  }
  assert.equal(res2.events[1].type, 'chunk');
  assert.equal(res2.events[2].type, 'done');
  assert.equal(res2.remainder, '');
});

test('tokenizeMarkdownBlocks parses headings, fenced code, bullet/ordered lists, and paragraphs safely', () => {
  const sample = [
    '### مواصفات سريعة',
    '',
    '- الشاشة 120Hz',
    '- البطارية **5000mAh**',
    '',
    '```ts',
    'const price = 45000;',
    '```',
    '',
    '1. الخطوة الأولى',
    '2. الخطوة الثانية',
    '',
    'تحت أمرك في أي وقت.',
  ].join('\n');

  const blocks = tokenizeMarkdownBlocks(sample);
  assert.equal(blocks.length, 5);
  assert.deepEqual(blocks[0], { type: 'heading', level: 3, content: 'مواصفات سريعة' });
  assert.deepEqual(blocks[1], {
    type: 'list',
    ordered: false,
    items: ['الشاشة 120Hz', 'البطارية **5000mAh**'],
  });
  assert.deepEqual(blocks[2], {
    type: 'code',
    language: 'ts',
    content: 'const price = 45000;',
  });
  assert.deepEqual(blocks[3], {
    type: 'list',
    ordered: true,
    items: ['الخطوة الأولى', 'الخطوة الثانية'],
  });
  assert.deepEqual(blocks[4], { type: 'paragraph', content: 'تحت أمرك في أي وقت.' });
});

test('tokenizeInlineMarkdown parses bold, inline code, and safe https links while ignoring javascript: URLs', () => {
  const segs = tokenizeInlineMarkdown(
    'جرب **Galaxy S25** أو الكود `WG-100` ورابط [المتجر](https://example.com) أو [خطر](javascript:alert(1))'
  );
  assert.equal(segs.some((s) => s.type === 'bold' && s.value === 'Galaxy S25'), true);
  assert.equal(segs.some((s) => s.type === 'code' && s.value === 'WG-100'), true);
  assert.equal(
    segs.some((s) => s.type === 'link' && s.label === 'المتجر' && s.href === 'https://example.com'),
    true
  );
  assert.equal(
    segs.some((s) => s.type === 'link' && s.href.startsWith('javascript:')),
    false
  );
});

test('stripMarkdownForSpeech and prepareTextForSpeech clean markdown, emojis, and expand Arabic units for clear Egyptian narration', () => {
  const clean = stripMarkdownForSpeech(
    '### أهلاً ❤️📱\n**جيفي** في G Store مع سعة 256GB بسعر 50,000 ج.م وبطارية 5000mAh ورابط [اضغط](https://example.com)'
  );
  assert.equal(clean.includes('**'), false);
  assert.equal(clean.includes('###'), false);
  assert.equal(clean.includes('https://'), false);
  assert.equal(clean.includes('📱'), false);
  assert.ok(clean.includes('جيفي'));
  assert.ok(clean.includes('جنيه مصري'));
  assert.ok(clean.includes('256 جيجابايت'));
  assert.ok(clean.includes('5000 مللي أمبير'));

  const enClean = prepareTextForSpeech('Hello! Check **Galaxy S25** at https://example.com 🚀');
  assert.equal(enClean.includes('🚀'), false);
  assert.equal(enClean.includes('https://'), false);
  assert.ok(enClean.includes('Galaxy S25'));
});

test('detectSpeechLanguage and selectBestSpeechVoice prioritize Egyptian Arabic (ar-EG) and native English voices', () => {
  assert.equal(detectSpeechLanguage('أهلاً يا فندم، سعر iPhone 16 Pro ممتاز'), 'ar');
  assert.equal(detectSpeechLanguage('Hello! Here is the comparison for Samsung S25 Ultra.'), 'en');

  const voices = [
    { name: 'Google Arabic', lang: 'ar-SA', localService: false },
    { name: 'Microsoft Salma Online (Natural) - Arabic (Egypt)', lang: 'ar-EG', localService: false },
    { name: 'Microsoft Hoda - Arabic (Egypt)', lang: 'ar-EG', localService: true },
    { name: 'Google US English', lang: 'en-US', localService: false },
    { name: 'Daniel', lang: 'en-GB', localService: true },
  ];

  const arBest = selectBestSpeechVoice(voices, 'ar');
  assert.equal(arBest?.lang, 'ar-EG');
  assert.ok(arBest?.name.includes('Salma'));

  const enBest = selectBestSpeechVoice(voices, 'en');
  assert.equal(enBest?.lang, 'en-US');
});
