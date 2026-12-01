import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { usePortfolio } from './PortfolioContext';
import { buildRiskSnapshot } from '../lib/riskSnapshot';
import type { AiRiskSnapshot } from '../lib/riskSnapshot';
import {
  fetchAiHealth,
  formatAiError,
  generateRiskAnalysis,
  sendChatMessage,
} from '../lib/ai';
import type {
  AiChatMessage,
  AiHealthStatus,
  AiRiskAnalysisResponse,
} from '../lib/ai';

interface AiContextValue {
  isChatOpen: boolean;
  openChat: (initialPrompt?: string) => void;
  closeChat: () => void;
  messages: AiChatMessage[];
  isSending: boolean;
  error: string | null;
  sendMessage: (text: string) => Promise<void>;
  retryLastMessage: () => Promise<void>;
  clearChat: () => void;

  health: AiHealthStatus | null;
  healthLoading: boolean;
  checkHealth: () => Promise<void>;

  currentSnapshot: AiRiskSnapshot;
  riskAnalysis: AiRiskAnalysisResponse | null;
  isAnalyzing: boolean;
  analysisError: string | null;
  generateAnalysis: (focus?: string) => Promise<AiRiskAnalysisResponse | null>;
  clearAnalysis: () => void;
}

const AiContext = createContext<AiContextValue | null>(null);

const INITIAL_GREETING: AiChatMessage = {
  role: 'assistant',
  content:
    'Hello! I am your RISKWISE AI Risk Analyst. I am grounded in your live portfolio snapshot and ready to interpret your Value at Risk (VaR), Expected Shortfall, stress tests, and Kupiec backtest results. What would you like to explore?',
};

export function AiProvider({ children }: { children: ReactNode }) {
  const { totalValue } = usePortfolio();

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([INITIAL_GREETING]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [health, setHealth] = useState<AiHealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [riskAnalysis, setRiskAnalysis] = useState<AiRiskAnalysisResponse | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Compute live snapshot grounded in the TypeScript financial engine
  const currentSnapshot = useMemo(() => buildRiskSnapshot(totalValue), [totalValue]);

  const checkHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const data = await fetchAiHealth();
      setHealth(data);
    } catch {
      // Failed to reach backend or error
      setHealth(null);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isSending) return;

      const userMessage: AiChatMessage = { role: 'user', content: trimmed };
      const updatedMessages = [...messages, userMessage];

      // Keep up to 30 messages max as allowed by backend contract
      const boundedMessages = updatedMessages.slice(-28);

      setMessages(boundedMessages);
      setIsSending(true);
      setError(null);

      try {
        // Send history starting from the first user message
        const payloadMessages = boundedMessages.filter(
          (m, idx) => !(idx === 0 && m.role === 'assistant'),
        );
        const finalMessagesToSend =
          payloadMessages.length > 0 ? payloadMessages : [userMessage];

        const response = await sendChatMessage(finalMessagesToSend, currentSnapshot);
        const assistantMessage: AiChatMessage = {
          role: 'assistant',
          content: response.reply,
        };
        setMessages((prev) => [...prev, assistantMessage]);
      } catch (err) {
        const errorMsg = formatAiError(err);
        setError(errorMsg);
      } finally {
        setIsSending(false);
      }
    },
    [messages, isSending, currentSnapshot],
  );

  const retryLastMessage = useCallback(async () => {
    const lastUserIdx = messages.map((m) => m.role).lastIndexOf('user');
    if (lastUserIdx === -1) return;
    const lastUserText = messages[lastUserIdx].content;
    // Re-trigger sending with this text
    const prevHistory = messages.slice(0, lastUserIdx);
    setMessages(prevHistory);
    await sendMessage(lastUserText);
  }, [messages, sendMessage]);

  const openChat = useCallback(
    (initialPrompt?: string) => {
      setIsChatOpen(true);
      if (initialPrompt && initialPrompt.trim()) {
        sendMessage(initialPrompt.trim());
      }
    },
    [sendMessage],
  );

  const closeChat = useCallback(() => {
    setIsChatOpen(false);
  }, []);

  const clearChat = useCallback(() => {
    setMessages([INITIAL_GREETING]);
    setError(null);
  }, []);

  const generateAnalysis = useCallback(
    async (focus?: string): Promise<AiRiskAnalysisResponse | null> => {
      setIsAnalyzing(true);
      setAnalysisError(null);
      try {
        const result = await generateRiskAnalysis(currentSnapshot, focus);
        setRiskAnalysis(result);
        return result;
      } catch (err) {
        const errorMsg = formatAiError(err);
        setAnalysisError(errorMsg);
        return null;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [currentSnapshot],
  );

  const clearAnalysis = useCallback(() => {
    setRiskAnalysis(null);
    setAnalysisError(null);
  }, []);

  const value = useMemo<AiContextValue>(
    () => ({
      isChatOpen,
      openChat,
      closeChat,
      messages,
      isSending,
      error,
      sendMessage,
      retryLastMessage,
      clearChat,
      health,
      healthLoading,
      checkHealth,
      currentSnapshot,
      riskAnalysis,
      isAnalyzing,
      analysisError,
      generateAnalysis,
      clearAnalysis,
    }),
    [
      isChatOpen,
      openChat,
      closeChat,
      messages,
      isSending,
      error,
      sendMessage,
      retryLastMessage,
      clearChat,
      health,
      healthLoading,
      checkHealth,
      currentSnapshot,
      riskAnalysis,
      isAnalyzing,
      analysisError,
      generateAnalysis,
      clearAnalysis,
    ],
  );

  return <AiContext.Provider value={value}>{children}</AiContext.Provider>;
}

export function useAi(): AiContextValue {
  const context = useContext(AiContext);
  if (!context) {
    throw new Error('useAi must be used within an AiProvider');
  }
  return context;
}
