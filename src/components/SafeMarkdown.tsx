import ReactMarkdown from 'react-markdown';

function isSafeExternalUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Renders model-generated Markdown strictly through React elements (no raw HTML injection)
 * and blocks unsafe URL schemes such as javascript: or data:.
 */
export function SafeMarkdown({ content, compact = false }: { content: string; compact?: boolean }) {
  return (
    <div className={compact ? 'text-sm leading-relaxed text-[#1E2430]' : 'text-[15px] leading-[1.7] text-[#1E2430]'}>
      <ReactMarkdown
        skipHtml
        components={{
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          ul: ({ children }) => <ul className="list-disc pl-5 mb-3 space-y-1.5 last:mb-0">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-5 mb-3 space-y-1.5 last:mb-0">{children}</ol>,
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold text-[#14171F]">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          h1: ({ children }) => <h4 className="font-serif text-base font-semibold text-[#14171F] mt-4 mb-2 first:mt-0">{children}</h4>,
          h2: ({ children }) => <h4 className="font-serif text-base font-semibold text-[#14171F] mt-4 mb-2 first:mt-0">{children}</h4>,
          h3: ({ children }) => <h4 className="text-sm font-semibold text-[#14171F] mt-3 mb-1.5 first:mt-0">{children}</h4>,
          blockquote: ({ children }) => (
            <blockquote className="my-3 pl-4 pr-3 py-2 bg-[#F7F8FA] rounded-lg border border-[#E2E5EB] text-[#3B4354] italic">
              {children}
            </blockquote>
          ),
          code: ({ children }) => (
            <code className="font-mono text-[13px] px-1.5 py-0.5 rounded bg-[#EEF0F4] text-[#1E3A5F]">
              {children}
            </code>
          ),
          a: ({ href, children }) =>
            isSafeExternalUrl(href) ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#1E3A5F] underline underline-offset-2 hover:text-[#162C49]"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
