import { GoogleGenAI } from '@google/genai';

/**
 * Shared server-side Google Gemini client utility.
 * Reusable by both the AI Assistant and future timetable generation routes.
 *
 * Model note: Switched from `gemini-helium` (which hit its 20 req/day Free Tier limit
 * with HTTP 429 `too_many_requests`) to `gemini-3.5-flash-lite`, verified live with
 * HTTP 200 on the installed @google/genai Interactions API endpoint.
 */
export const GEMINI_FLASH_MODEL = 'gemini-3.5-flash-lite';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable the AI Assistant.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { statusCode?: number; code?: string }).code = 'GEMINI_NOT_CONFIGURED';
    throw err;
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

export type GeminiErrorCategory =
  | 'Invalid API key'
  | 'Unsupported model'
  | 'API quota exceeded'
  | 'Permission denied'
  | 'Server configuration error'
  | 'Gemini service unavailable'
  | 'Network or timeout error';

export interface ClassifiedGeminiError {
  statusCode: number;
  upstreamStatus: number | null;
  code: string;
  category: GeminiErrorCategory;
  message: string;
  model: string;
  retryable: boolean;
}

function sanitizeErrorText(input: string): string {
  // Ensure no accidental API key fragments are ever echoed to logs or clients
  return input
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/key=[^&\s]+/gi, 'key=[REDACTED]')
    .trim();
}

export function classifyGeminiError(
  error: unknown,
  model: string = GEMINI_FLASH_MODEL
): ClassifiedGeminiError {
  const errObj = error as {
    name?: string;
    status?: number;
    statusCode?: number;
    code?: string;
    message?: string;
    error?: { code?: number | string; status?: string; message?: string };
  };

  const numericStatus =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
        ? errObj.statusCode
        : typeof errObj?.error?.code === 'number'
          ? errObj.error.code
          : null;

  const rawCode = String(
    errObj?.code ??
      (typeof errObj?.error?.code === 'string' ? errObj.error.code : '') ??
      errObj?.error?.status ??
      ''
  ).toUpperCase();

  const rawMessage = sanitizeErrorText(
    errObj?.error?.message || errObj?.message || 'Unexpected Gemini API error.'
  );
  const lowerMessage = rawMessage.toLowerCase();

  if (rawCode === 'GEMINI_NOT_CONFIGURED') {
    return {
      statusCode: 503,
      upstreamStatus: null,
      code: 'GEMINI_NOT_CONFIGURED',
      category: 'Server configuration error',
      message:
        'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable live AI responses.',
      model,
      retryable: false,
    };
  }

  if (
    numericStatus === 400 &&
    (rawCode.includes('API_KEY_INVALID') ||
      lowerMessage.includes('api key') ||
      lowerMessage.includes('api_key_invalid'))
  ) {
    return {
      statusCode: 400,
      upstreamStatus: 400,
      code: 'API_KEY_INVALID',
      category: 'Invalid API key',
      message:
        'The configured GEMINI_API_KEY is invalid. Verify it in Settings > Secrets.',
      model,
      retryable: false,
    };
  }

  if (
    numericStatus === 403 ||
    rawCode.includes('PERMISSION_DENIED') ||
    lowerMessage.includes('permission_denied') ||
    lowerMessage.includes('permission denied')
  ) {
    return {
      statusCode: 403,
      upstreamStatus: numericStatus ?? 403,
      code: 'PERMISSION_DENIED',
      category: 'Permission denied',
      message:
        'Gemini API denied access for this key. Check API permissions and restrictions in Settings > Secrets.',
      model,
      retryable: false,
    };
  }

  if (
    numericStatus === 429 ||
    rawCode.includes('RESOURCE_EXHAUSTED') ||
    rawCode.includes('TOO_MANY_REQUESTS') ||
    lowerMessage.includes('rate limit') ||
    lowerMessage.includes('quota')
  ) {
    return {
      statusCode: 429,
      upstreamStatus: numericStatus ?? 429,
      code: 'RESOURCE_EXHAUSTED',
      category: 'API quota exceeded',
      message: rawMessage || `Quota or rate limit exceeded for model ${model}.`,
      model,
      retryable: false,
    };
  }

  if (
    numericStatus === 404 ||
    rawCode.includes('NOT_FOUND') ||
    lowerMessage.includes('model not found') ||
    lowerMessage.includes('unsupported model')
  ) {
    return {
      statusCode: 404,
      upstreamStatus: numericStatus ?? 404,
      code: 'MODEL_NOT_FOUND',
      category: 'Unsupported model',
      message: `Model "${model}" is not found or unsupported on this endpoint. (${rawMessage})`,
      model,
      retryable: false,
    };
  }

  if (
    numericStatus === 503 ||
    rawCode.includes('UNAVAILABLE') ||
    lowerMessage.includes('temporarily unavailable') ||
    lowerMessage.includes('overloaded')
  ) {
    return {
      statusCode: 503,
      upstreamStatus: numericStatus ?? 503,
      code: 'SERVICE_UNAVAILABLE',
      category: 'Gemini service unavailable',
      message: `The Gemini service (${model}) returned HTTP 503 unavailable. Please retry in a moment.`,
      model,
      retryable: true,
    };
  }

  if (
    lowerMessage.includes('fetch failed') ||
    lowerMessage.includes('network') ||
    lowerMessage.includes('timeout') ||
    lowerMessage.includes('timed out') ||
    lowerMessage.includes('econnreset') ||
    lowerMessage.includes('etimedout') ||
    lowerMessage.includes('enotfound')
  ) {
    return {
      statusCode: 502,
      upstreamStatus: numericStatus,
      code: 'NETWORK_ERROR',
      category: 'Network or timeout error',
      message: 'Could not reach the Gemini API due to a network or timeout error. Please retry.',
      model,
      retryable: true,
    };
  }

  if (numericStatus !== null && numericStatus >= 500) {
    return {
      statusCode: 502,
      upstreamStatus: numericStatus,
      code: 'UPSTREAM_ERROR',
      category: 'Gemini service unavailable',
      message: `Gemini API returned HTTP ${numericStatus}: ${rawMessage}`,
      model,
      retryable: true,
    };
  }

  return {
    statusCode:
      numericStatus !== null && numericStatus >= 400 && numericStatus < 600
        ? numericStatus
        : 500,
    upstreamStatus: numericStatus,
    code: rawCode || 'GEMINI_ERROR',
    category:
      numericStatus === 400 ? 'Server configuration error' : 'Gemini service unavailable',
    message: rawMessage,
    model,
    retryable: false,
  };
}

export async function withGeminiRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const classified = classifyGeminiError(error);
      if (!classified.retryable || attempt >= maxAttempts) {
        throw error;
      }
      const delayMs = 600 * attempt;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}
