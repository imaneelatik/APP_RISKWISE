/**
 * Browser-side client for the RISKWISE AI backend.
 *
 * The Gemini API key never reaches this file: the browser calls `/api/*`
 * endpoints, and the FastAPI backend (server-side) calls Google.
 * Vite proxies `/api` to `http://127.0.0.1:8000` in development.
 */

import type { AiRiskSnapshot } from './riskSnapshot';

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiChatResponse {
  reply: string;
  model: string;
  used_risk_context: boolean;
}

export interface AiRiskAnalysisResponse {
  headline: string;
  summary: string;
  key_risks: string[];
  recommendations: string[];
  data_caveat: string;
  model: string;
}

export interface AiHealthStatus {
  status: string;
  service: string;
  gemini_configured: boolean;
  model: string;
  data_mode: string;
  note: string;
}

export class AiApiError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(message: string, options: { code?: string; status?: number } = {}) {
    super(message);
    this.name = 'AiApiError';
    this.code = options.code;
    this.status = options.status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Format a user-friendly error message based on error code or HTTP status.
 */
export function formatAiError(error: unknown): string {
  if (error instanceof AiApiError) {
    if (error.code === 'gemini_not_configured') {
      return 'Gemini API key is not configured in backend/.env. Please configure your key and restart the backend.';
    }
    if (error.status === 429 || error.code === 'rate_limit_exceeded') {
      return 'The Gemini API rate limit or quota was reached. Please wait a minute and retry.';
    }
    if (error.status === 503) {
      return error.message || 'Gemini service is temporarily overloaded. Please retry in a few moments.';
    }
    if (error.status === 504) {
      return 'The Gemini request timed out. Please check your network connection and retry.';
    }
    if (error.code === 'network_error') {
      return 'Cannot connect to the AI backend. Run "run-backend.cmd" to start the server on port 8000.';
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred while communicating with the AI service.';
}

/**
 * Check backend health and Gemini configuration status.
 */
export async function fetchAiHealth(): Promise<AiHealthStatus> {
  let response: Response;
  try {
    response = await fetch('/api/health');
  } catch {
    throw new AiApiError('Cannot reach the AI backend service.', { code: 'network_error' });
  }

  if (!response.ok) {
    throw new AiApiError(`Health check failed with HTTP ${response.status}`, {
      status: response.status,
    });
  }

  const payload: unknown = await response.json();
  if (!isRecord(payload) || typeof payload.gemini_configured !== 'boolean') {
    throw new AiApiError('Invalid health response from backend.', { code: 'invalid_response' });
  }

  return payload as unknown as AiHealthStatus;
}

/**
 * Send the conversation plus the current risk snapshot to the backend.
 *
 * Throws `AiApiError` with a stable `code` / HTTP `status` so the UI can show a
 * useful message (missing key, quota, timeout, backend down, ...).
 */
export async function sendChatMessage(
  messages: AiChatMessage[],
  snapshot?: AiRiskSnapshot | null,
): Promise<AiChatResponse> {
  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages,
        risk_snapshot: snapshot || undefined,
      }),
    });
  } catch {
    throw new AiApiError(
      'Cannot reach the AI backend. Start it on port 8000 and retry.',
      { code: 'network_error' },
    );
  }

  const raw = await response.text();
  let payload: unknown = null;
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const detail =
      isRecord(payload) && typeof payload.detail === 'string'
        ? payload.detail
        : `The AI backend returned HTTP ${response.status}.`;
    const code =
      isRecord(payload) && typeof payload.code === 'string' ? payload.code : undefined;
    throw new AiApiError(detail, { code, status: response.status });
  }

  if (
    !isRecord(payload) ||
    typeof payload.reply !== 'string' ||
    typeof payload.model !== 'string'
  ) {
    throw new AiApiError('The AI backend returned an unexpected response.', {
      code: 'invalid_response',
      status: response.status,
    });
  }

  return {
    reply: payload.reply,
    model: payload.model,
    used_risk_context: payload.used_risk_context === true,
  };
}

/**
 * Generate a structured risk analysis note from the current risk snapshot.
 */
export async function generateRiskAnalysis(
  snapshot: AiRiskSnapshot,
  focus?: string,
): Promise<AiRiskAnalysisResponse> {
  let response: Response;
  try {
    response = await fetch('/api/risk-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        risk_snapshot: snapshot,
        focus: focus?.trim() || undefined,
      }),
    });
  } catch {
    throw new AiApiError(
      'Cannot reach the AI backend. Start it on port 8000 and retry.',
      { code: 'network_error' },
    );
  }

  const raw = await response.text();
  let payload: unknown = null;
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const detail =
      isRecord(payload) && typeof payload.detail === 'string'
        ? payload.detail
        : `The AI backend returned HTTP ${response.status}.`;
    const code =
      isRecord(payload) && typeof payload.code === 'string' ? payload.code : undefined;
    throw new AiApiError(detail, { code, status: response.status });
  }

  if (
    !isRecord(payload) ||
    typeof payload.headline !== 'string' ||
    typeof payload.summary !== 'string' ||
    !Array.isArray(payload.key_risks) ||
    !Array.isArray(payload.recommendations) ||
    typeof payload.data_caveat !== 'string' ||
    typeof payload.model !== 'string'
  ) {
    throw new AiApiError('The AI backend returned an unexpected response structure.', {
      code: 'invalid_response',
      status: response.status,
    });
  }

  return {
    headline: payload.headline,
    summary: payload.summary,
    key_risks: payload.key_risks as string[],
    recommendations: payload.recommendations as string[],
    data_caveat: payload.data_caveat,
    model: payload.model,
  };
}
