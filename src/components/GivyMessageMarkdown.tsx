import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { tokenizeInlineMarkdown, tokenizeMarkdownBlocks } from '../utils/chatStreamParser';

interface GivyMessageMarkdownProps {
  text: string;
  isStreaming?: boolean;
}

const InlineRenderer: React.FC<{ content: string }> = ({ content }) => {
  const segments = tokenizeInlineMarkdown(content);
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type === 'bold') {
          return (
            <strong key={idx} className="font-extrabold">
              {seg.value}
            </strong>
          );
        }
        if (seg.type === 'code') {
          return (
            <code
              key={idx}
              dir="ltr"
              className="mx-0.5 rounded bg-black/10 dark:bg-white/15 px-1.5 py-0.5 font-mono text-[0.88em]"
            >
              {seg.value}
            </code>
          );
        }
        if (seg.type === 'link') {
          return (
            <a
              key={idx}
              href={seg.href}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-[#FFCC00] underline-offset-2 font-bold hover:opacity-80"
            >
              {seg.label}
            </a>
          );
        }
        return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
      })}
    </>
  );
};

const CodeBlock: React.FC<{ language: string; content: string }> = ({ language, content }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div dir="ltr" className="my-2 overflow-hidden rounded-xl border border-white/10 bg-[#0D1017] text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3 py-1.5 text-[10px] font-mono text-slate-300">
        <span>{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10"
          aria-label="Copy code"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-[11px] sm:text-xs font-mono leading-relaxed">
        <code>{content}</code>
      </pre>
    </div>
  );
};

export const GivyMessageMarkdown: React.FC<GivyMessageMarkdownProps> = ({ text, isStreaming }) => {
  const blocks = tokenizeMarkdownBlocks(text);

  if (blocks.length === 0) {
    return isStreaming ? <span className="inline-block animate-pulse text-[#FFCC00]">▍</span> : null;
  }

  return (
    <div className="space-y-1.5 leading-relaxed">
      {blocks.map((block, bIdx) => {
        const isLast = bIdx === blocks.length - 1;

        if (block.type === 'code') {
          return <CodeBlock key={bIdx} language={block.language} content={block.content} />;
        }

        if (block.type === 'heading') {
          const sizeClass =
            block.level === 1
              ? 'text-sm sm:text-base font-extrabold mt-1'
              : block.level === 2
                ? 'text-xs sm:text-sm font-extrabold mt-1'
                : 'text-xs sm:text-sm font-bold mt-0.5';
          return (
            <div key={bIdx} className={sizeClass}>
              <InlineRenderer content={block.content} />
              {isLast && isStreaming && (
                <span className="ms-1 inline-block animate-pulse text-[#FFCC00]">▍</span>
              )}
            </div>
          );
        }

        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={bIdx}
              className={`space-y-1 ps-4 ${block.ordered ? 'list-decimal' : 'list-disc'}`}
            >
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>
                  <InlineRenderer content={item} />
                  {isLast && isStreaming && iIdx === block.items.length - 1 && (
                    <span className="ms-1 inline-block animate-pulse text-[#FFCC00]">▍</span>
                  )}
                </li>
              ))}
            </Tag>
          );
        }

        return (
          <p key={bIdx} className="whitespace-pre-line">
            <InlineRenderer content={block.content} />
            {isLast && isStreaming && (
              <span className="ms-1 inline-block animate-pulse text-[#FFCC00]">▍</span>
            )}
          </p>
        );
      })}
    </div>
  );
};
