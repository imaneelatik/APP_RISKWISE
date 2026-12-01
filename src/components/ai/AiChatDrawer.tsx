import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  TrendingDown,
  User,
  X,
} from 'lucide-react';
import { useAi } from '../../context/AiContext';
import { formatMAD, formatPercent } from '../../lib/format';
import { cn } from '../../lib/utils';

const SUGGESTED_PROMPTS = [
  'Explain our 1-day 95% VaR and Expected Shortfall in plain terms.',
  'Assess how the 2008 Subprime Crisis scenario impacts our portfolio.',
  'Interpret our Kupiec backtest exceptions and model reliability.',
  'How do our top asset holdings contribute to overall portfolio volatility?',
];

/**
 * Format markdown-like text with bolding and bullet points into React nodes.
 */
function FormattedMessage({ text }: { text: string }) {
  const lines = text.split('\n');

  return (
    <div className="space-y-2 text-xs leading-relaxed text-slate-700">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        // Bullet point
        if (trimmed.startsWith('* ') || trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          const bulletText = trimmed.replace(/^(\*|-|•)\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
              <span>{renderInlineMarkdown(bulletText)}</span>
            </div>
          );
        }

        // Numbered list
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="shrink-0 font-bold text-teal-600">{numMatch[1]}.</span>
              <span>{renderInlineMarkdown(numMatch[2])}</span>
            </div>
          );
        }

        return <p key={idx}>{renderInlineMarkdown(trimmed)}</p>;
      })}
    </div>
  );
}

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-ink-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

export function AiChatDrawer() {
  const {
    isChatOpen,
    closeChat,
    messages,
    isSending,
    error,
    sendMessage,
    retryLastMessage,
    clearChat,
    health,
    currentSnapshot,
  } = useAi();

  const [input, setInput] = useState('');
  const [showSnapshotDetails, setShowSnapshotDetails] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom when messages update
  useEffect(() => {
    if (isChatOpen) {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isSending, isChatOpen]);

  // Focus textarea when opened
  useEffect(() => {
    if (isChatOpen) {
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 150);
    }
  }, [isChatOpen]);

  // Escape key closes drawer
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isChatOpen) {
        closeChat();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isChatOpen, closeChat]);

  const handleSend = async () => {
    if (!input.trim() || isSending) return;
    const text = input;
    setInput('');
    await sendMessage(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  if (!isChatOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-navy-950/50 backdrop-blur-sm transition-opacity animate-fade-in"
        onClick={closeChat}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <section
        role="dialog"
        aria-label="AI Risk Analyst Chat"
        className="fixed inset-y-0 right-0 flex w-full max-w-lg flex-col bg-white shadow-2xl transition-transform animate-slide-left"
      >
        {/* Header */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/70 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-teal-500 to-brand-600 text-white shadow-sm shadow-teal-500/20">
              <Sparkles size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-ink-900">AI Risk Analyst</h2>
                <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                  {health?.model ?? 'Gemini 3.5 Flash'}
                </span>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    health?.gemini_configured ? 'bg-emerald-500' : 'bg-amber-500',
                  )}
                />
                {health?.gemini_configured ? 'Connected to Gemini API' : 'Checking status...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={clearChat}
              title="Clear conversation"
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
              aria-label="Clear conversation"
            >
              <RotateCcw size={15} />
            </button>
            <button
              onClick={closeChat}
              title="Close drawer"
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
              aria-label="Close drawer"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Live Portfolio Context Snapshot Bar */}
        <div className="border-b border-slate-200 bg-slate-100/60 px-4 py-2.5 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingDown size={14} className="text-brand-600" />
              <span className="font-semibold text-ink-900">Live Snapshot Context:</span>
              <span className="font-medium text-slate-700">
                {formatMAD(currentSnapshot.portfolio_value)}
              </span>
            </div>
            <button
              onClick={() => setShowSnapshotDetails(!showSnapshotDetails)}
              className="flex items-center gap-1 text-[11px] font-semibold text-brand-600 transition hover:text-brand-700"
            >
              {showSnapshotDetails ? 'Hide figures' : 'View figures'}
              {showSnapshotDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>

          {showSnapshotDetails && (
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600 shadow-sm animate-fade-in">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">1d 95% VaR</p>
                <p className="font-bold text-ink-900">
                  {formatMAD(currentSnapshot.var_amount)} (
                  {formatPercent(currentSnapshot.var_percent, 2)})
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Expected Shortfall</p>
                <p className="font-bold text-ink-900">
                  {formatMAD(currentSnapshot.es_amount)} (
                  {formatPercent(currentSnapshot.es_percent, 2)})
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Annual Volatility</p>
                <p className="font-bold text-ink-900">
                  {formatPercent(currentSnapshot.annual_volatility, 2)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Risk Level</p>
                <p className="font-bold text-brand-600">
                  {currentSnapshot.risk_level} ({currentSnapshot.risk_score}/100)
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Message list */}
        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 scrollbar-slim">
          {messages.map((message, index) => {
            const isUser = message.role === 'user';
            return (
              <div
                key={index}
                className={cn('flex items-start gap-2.5', isUser ? 'flex-row-reverse' : 'flex-row')}
              >
                {/* Avatar */}
                <div
                  className={cn(
                    'grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold shadow-sm',
                    isUser
                      ? 'bg-navy-900 text-white'
                      : 'bg-gradient-to-br from-teal-500 to-brand-600 text-white',
                  )}
                >
                  {isUser ? <User size={14} /> : <Bot size={15} />}
                </div>

                {/* Bubble */}
                <div
                  className={cn(
                    'group relative max-w-[85%] rounded-2xl px-4 py-3 shadow-xs',
                    isUser
                      ? 'rounded-tr-xs bg-navy-900 text-white'
                      : 'rounded-tl-xs border border-slate-200/90 bg-slate-50/80 text-ink-900',
                  )}
                >
                  {isUser ? (
                    <p className="text-xs leading-relaxed whitespace-pre-wrap">{message.content}</p>
                  ) : (
                    <>
                      <FormattedMessage text={message.content} />
                      <div className="mt-2 flex items-center justify-between border-t border-slate-200/60 pt-1.5 text-[10px] text-slate-400">
                        <span>Grounded in portfolio snapshot</span>
                        <button
                          onClick={() => handleCopy(message.content, index)}
                          className="flex items-center gap-1 transition hover:text-ink-900"
                          title="Copy response"
                        >
                          {copiedIndex === index ? (
                            <>
                              <Check size={12} className="text-emerald-500" />
                              <span className="text-emerald-600">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {/* Loading state indicator */}
          {isSending && (
            <div className="flex items-start gap-2.5 animate-fade-in">
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-teal-500 to-brand-600 text-white shadow-sm">
                <Bot size={15} />
              </div>
              <div className="rounded-2xl rounded-tl-xs border border-teal-200/80 bg-teal-50/50 px-4 py-3 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-teal-500" />
                  </span>
                  Gemini is analyzing portfolio risk...
                </div>
              </div>
            </div>
          )}

          {/* Error notification banner */}
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-800 animate-shake">
              <div className="flex items-start gap-2">
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
                <div className="flex-1">
                  <p className="font-semibold text-rose-900">AI Request Failed</p>
                  <p className="mt-0.5 leading-snug">{error}</p>
                  <button
                    onClick={retryLastMessage}
                    className="mt-2 inline-flex items-center gap-1 font-semibold text-rose-900 underline hover:text-rose-950"
                  >
                    <RefreshCw size={12} /> Retry request
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Starter suggested prompts */}
          {messages.length <= 1 && (
            <div className="mt-4 space-y-2 pt-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Suggested questions:
              </p>
              <div className="flex flex-col gap-1.5">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => sendMessage(prompt)}
                    disabled={isSending}
                    className="text-left rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 transition hover:border-teal-300 hover:bg-teal-50/40 hover:text-teal-900 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Input box */}
        <footer className="border-t border-slate-200/80 bg-white p-3 sm:p-4">
          <div className="relative rounded-xl border border-slate-300 bg-white shadow-xs focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20">
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder="Ask the AI Risk Analyst a question (e.g., 'Explain our 95% VaR')..."
              className="w-full resize-none bg-transparent px-3 py-2 text-xs text-ink-900 placeholder:text-slate-400 focus:outline-hidden disabled:opacity-50"
            />
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
              <span className="flex items-center gap-1 text-[10px] text-slate-400">
                <Info size={11} />
                Shift+Enter for newline
              </span>
              <button
                onClick={handleSend}
                disabled={!input.trim() || isSending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-500 active:scale-95 disabled:pointer-events-none disabled:opacity-40"
              >
                <Send size={13} />
                <span>Send</span>
              </button>
            </div>
          </div>
          <p className="mt-2 text-center text-[10px] text-slate-400">
            Educational material · Does not constitute investment advice · Simulated market data
          </p>
        </footer>
      </section>
    </div>
  );
}
