import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiApiError,
  fetchAiHealth,
  formatAiError,
  generateRiskAnalysis,
  sendChatMessage,
} from '../ai';
import { buildRiskSnapshot } from '../riskSnapshot';

describe('ai client module', () => {
  const mockSnapshot = buildRiskSnapshot(1_000_000);

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('sendChatMessage', () => {
    it('sends conversation and returns formatted response', async () => {
      const mockResponse = {
        reply: 'VaR is 1.05% of the portfolio.',
        model: 'gemini-3.5-flash',
        used_risk_context: true,
      };

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          text: async () => JSON.stringify(mockResponse),
        }),
      );

      const result = await sendChatMessage(
        [{ role: 'user', content: 'Explain VaR' }],
        mockSnapshot,
      );

      expect(result.reply).toBe('VaR is 1.05% of the portfolio.');
      expect(result.model).toBe('gemini-3.5-flash');
      expect(result.used_risk_context).toBe(true);
    });

    it('throws AiApiError on server 429 quota error', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 429,
          text: async () =>
            JSON.stringify({
              detail: 'The Gemini free-tier rate limit or quota was reached.',
              code: 'gemini_upstream_error',
            }),
        }),
      );

      await expect(
        sendChatMessage([{ role: 'user', content: 'Hello' }], mockSnapshot),
      ).rejects.toThrow(AiApiError);
    });

    it('throws network_error on fetch failure', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockRejectedValue(new Error('Connection refused')),
      );

      try {
        await sendChatMessage([{ role: 'user', content: 'Hello' }], mockSnapshot);
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(AiApiError);
        expect((err as AiApiError).code).toBe('network_error');
      }
    });
  });

  describe('generateRiskAnalysis', () => {
    it('sends risk snapshot and receives structured analysis', async () => {
      const mockAnalysis = {
        headline: 'Portfolio displays resilient market risk profile.',
        summary: 'The portfolio is diversified across Moroccan equities and bonds.',
        key_risks: ['Concentration in banking sector.', 'Fat-tail risk.'],
        recommendations: ['Monitor 1d VaR.', 'Review stress tests.'],
        data_caveat: 'All data is simulated for academic demonstration.',
        model: 'gemini-3.5-flash',
      };

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          text: async () => JSON.stringify(mockAnalysis),
        }),
      );

      const result = await generateRiskAnalysis(mockSnapshot, 'Executive summary');

      expect(result.headline).toContain('resilient');
      expect(result.key_risks).toHaveLength(2);
      expect(result.recommendations).toHaveLength(2);
      expect(result.model).toBe('gemini-3.5-flash');
    });

    it('throws AiApiError when server returns 503', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 503,
          text: async () =>
            JSON.stringify({
              detail: 'GEMINI_API_KEY is not configured.',
              code: 'gemini_not_configured',
            }),
        }),
      );

      await expect(generateRiskAnalysis(mockSnapshot)).rejects.toThrow(AiApiError);
    });
  });

  describe('fetchAiHealth', () => {
    it('returns health payload when server is reachable', async () => {
      const mockHealth = {
        status: 'ok',
        service: 'riskwise-ai',
        gemini_configured: true,
        model: 'gemini-3.5-flash',
        data_mode: 'simulated',
        note: 'The API key is stored server-side and never returned to clients.',
      };

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => mockHealth,
        }),
      );

      const health = await fetchAiHealth();
      expect(health.gemini_configured).toBe(true);
      expect(health.model).toBe('gemini-3.5-flash');
    });
  });

  describe('formatAiError', () => {
    it('formats 429 quota error with friendly guidance', () => {
      const err = new AiApiError('Quota exceeded', { status: 429 });
      const msg = formatAiError(err);
      expect(msg).toContain('rate limit or quota was reached');
    });

    it('formats 503 unconfigured key error with guidance', () => {
      const err = new AiApiError('Missing key', { status: 503, code: 'gemini_not_configured' });
      const msg = formatAiError(err);
      expect(msg).toContain('backend/.env');
    });

    it('formats network error with command guidance', () => {
      const err = new AiApiError('Failed fetch', { code: 'network_error' });
      const msg = formatAiError(err);
      expect(msg).toContain('run-backend.cmd');
    });
  });
});
