// OpenRouter / New API / Cursor style real-token billing calculator and multi-provider usage extractor.

/** 1 CNY = 100 credits (1 credit = ¥0.01). */
export const CREDITS_PER_YUAN = 100;

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface TokenPricing {
  inputPricePer1M: number;
  outputPricePer1M: number;
  markupMultiplier: number;
  minCredits: number;
}

/**
 * Converts real input/output tokens + upstream unit prices + retail markup multiplier into integer credits.
 * Always rounds up (Math.ceil) and enforces `minCredits` (at least 1 credit for non-zero usage).
 */
export function calculateTokenCredits(usage: TokenUsage | null, pricing: TokenPricing): number {
  const minCredits = Math.max(0, Math.round(pricing.minCredits));
  if (!usage || (usage.inputTokens <= 0 && usage.outputTokens <= 0)) {
    return Math.max(1, minCredits);
  }
  const inputYuan = (Math.max(0, usage.inputTokens) / 1_000_000) * Math.max(0, pricing.inputPricePer1M);
  const outputYuan = (Math.max(0, usage.outputTokens) / 1_000_000) * Math.max(0, pricing.outputPricePer1M);
  const multiplier = Math.max(0.1, pricing.markupMultiplier);
  const rawCredits = (inputYuan + outputYuan) * multiplier * CREDITS_PER_YUAN;
  return Math.max(Math.max(1, minCredits), Math.ceil(rawCredits));
}

/**
 * Extracts real token usage from OpenAI Chat Completions, OpenAI Responses API, Anthropic Messages API,
 * and Google Gemini (both JSON responses and SSE streams).
 */
export function extractTokenUsage(rawText: string): TokenUsage | null {
  let inputTokens = 0;
  let outputTokens = 0;
  let found = false;

  const inspectObject = (obj: unknown) => {
    if (!obj || typeof obj !== 'object') return;
    const rec = obj as Record<string, unknown>;

    // 1. OpenAI Chat Completions / Responses / Anthropic top-level `usage`
    const usage = rec.usage as Record<string, unknown> | undefined;
    if (usage && typeof usage === 'object') {
      const inp =
        (typeof usage.prompt_tokens === 'number' ? usage.prompt_tokens : undefined) ??
        (typeof usage.input_tokens === 'number' ? usage.input_tokens : undefined);
      const out =
        (typeof usage.completion_tokens === 'number' ? usage.completion_tokens : undefined) ??
        (typeof usage.output_tokens === 'number' ? usage.output_tokens : undefined);
      if (inp !== undefined) {
        inputTokens = Math.max(inputTokens, inp);
        found = true;
      }
      if (out !== undefined) {
        outputTokens = Math.max(outputTokens, out);
        found = true;
      }
    }

    // 2. Anthropic SSE `message_start` wraps usage inside `message.usage`
    const message = rec.message as Record<string, unknown> | undefined;
    if (message && typeof message === 'object' && message.usage) {
      inspectObject({ usage: message.usage });
    }

    // 3. OpenAI Responses SSE `response.completed` wraps usage inside `response.usage`
    const response = rec.response as Record<string, unknown> | undefined;
    if (response && typeof response === 'object' && response.usage) {
      inspectObject({ usage: response.usage });
    }

    // 4. Google Gemini `usageMetadata`
    const meta = rec.usageMetadata as Record<string, unknown> | undefined;
    if (meta && typeof meta === 'object') {
      if (typeof meta.promptTokenCount === 'number') {
        inputTokens = Math.max(inputTokens, meta.promptTokenCount);
        found = true;
      }
      if (typeof meta.candidatesTokenCount === 'number') {
        outputTokens = Math.max(outputTokens, meta.candidatesTokenCount);
        found = true;
      }
    }
  };

  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // Try whole JSON first (non-streaming responses)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        for (const item of parsed) inspectObject(item);
      } else {
        inspectObject(parsed);
      }
      return found ? { inputTokens, outputTokens } : null;
    } catch {
      // Fall through to SSE line-by-line parsing
    }
  }

  // Parse SSE `data: {...}` lines
  for (const line of trimmed.split('\n')) {
    const clean = line.trim();
    if (!clean.startsWith('data:')) continue;
    const payload = clean.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    try {
      inspectObject(JSON.parse(payload));
    } catch {
      // Ignore partial or non-JSON SSE chunks
    }
  }

  return found ? { inputTokens, outputTokens } : null;
}

/**
 * Ensures OpenAI-compatible streaming `/chat/completions` requests include `stream_options.include_usage = true`
 * so the upstream provider emits the final `usage` chunk for accurate billing.
 */
export function injectStreamUsageOption(bodyBuf: ArrayBuffer | undefined, subPath: string, provider: string): ArrayBuffer | undefined {
  if (!bodyBuf || provider === 'anthropic' || provider === 'gemini') return bodyBuf;
  if (!subPath.includes('chat/completions')) return bodyBuf;
  try {
    const text = new TextDecoder().decode(bodyBuf);
    const json = JSON.parse(text) as Record<string, unknown>;
    if (json.stream === true) {
      const prev = (json.stream_options && typeof json.stream_options === 'object' ? json.stream_options : {}) as Record<
        string,
        unknown
      >;
      json.stream_options = { ...prev, include_usage: true };
      const encoded = new TextEncoder().encode(JSON.stringify(json));
      return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength);
    }
  } catch {
    // Non-JSON body: pass through untouched
  }
  return bodyBuf;
}
