// Shared by the AI edge functions (crop-diagnose, ai-disease-scan): picks the AI provider from the
// project's secrets, calls it, and turns provider errors into messages a farmer can act on.
// Folders starting with "_" are not deployed as functions; the CLI bundles this file into each function that imports it.
//
// Secrets (set at least one key):
//   GROQ_API_KEY    Groq, has a free tier (https://console.groq.com/keys)
//   GEMINI_API_KEY  Google Gemini (https://aistudio.google.com/apikey); free tier not available to every project
//   OPENAI_API_KEY  OpenAI, paid
//   AI_PROVIDER     optional: "groq", "gemini" or "openai". Default: the first of these whose key is set.

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-language',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// All providers speak the OpenAI chat-completions format. Listed in default order.
const PROVIDERS = {
  groq: {
    label: 'Groq',
    keyEnv: 'GROQ_API_KEY',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'qwen/qwen3.8-27b', // vision model
    // Groq counts about 1,800 tokens per photo whatever its size, and the free tier allows 7,000 input tokens
    // a minute, so three photos plus the prompt do not fit. Extension officers still see every photo.
    maxImages: 2,
    // Qwen is a reasoning model: switch thinking off and keep it out of the
    // answer ("raw" reasoning is rejected in JSON mode anyway).
    options: {
      max_completion_tokens: 1500,
      response_format: { type: 'json_object' },
      reasoning_format: 'hidden',
      reasoning_effort: 'none',
    },
  },
  gemini: {
    label: 'Google Gemini',
    keyEnv: 'GEMINI_API_KEY',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-flash-latest',
    maxImages: 3,
    // Gemini models think before answering and that counts against max_tokens,
    // so leave room and keep thinking short. JSON output is enforced by the prompt.
    options: { max_tokens: 4096, reasoning_effort: 'low' },
  },
  openai: {
    label: 'OpenAI',
    keyEnv: 'OPENAI_API_KEY',
    url: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    maxImages: 3,
    options: { max_tokens: 900, response_format: { type: 'json_object' } },
  },
} as const;

type ProviderName = keyof typeof PROVIDERS;
export type Provider = (typeof PROVIDERS)[ProviderName] & {
  name: ProviderName;
  apiKey: string;
  model: string;
  /** Secret that overrides the model, named in the "model not available" message. */
  modelEnv: string;
};

export const NOT_CONFIGURED = 'AI service not configured. Set GROQ_API_KEY (free tier), GEMINI_API_KEY or OPENAI_API_KEY.';

/** `modelEnv` names an optional secret that overrides the provider's default model, e.g. CROP_AI_MODEL. */
export function pickProvider(modelEnv: string): Provider | null {
  const wanted = (Deno.env.get('AI_PROVIDER') ?? '').trim().toLowerCase();
  const all = Object.keys(PROVIDERS) as ProviderName[];
  const order: ProviderName[] = all.includes(wanted as ProviderName) ? [wanted as ProviderName] : all;
  for (const name of order) {
    const apiKey = Deno.env.get(PROVIDERS[name].keyEnv)?.trim();
    if (apiKey) {
      const model = Deno.env.get(modelEnv)?.trim() || PROVIDERS[name].defaultModel;
      return { ...PROVIDERS[name], name, apiKey, model, modelEnv };
    }
  }
  return null;
}

/**
 * A farmer-readable reason that also tells an administrator what to fix. Never includes the provider's text.
 * `orElse` is the fallback offered to the farmer, e.g. "send the report to an extension officer".
 */
export function providerError(provider: Provider, status: number, detail: string, orElse: string): string {
  const d = detail.toLowerCase();
  if (status === 403 && d.includes('free tier')) {
    return `The ${provider.label} free tier is not available for this account. Ask your administrator to turn on billing or use another AI provider.`;
  }
  const badKey = ['api key not valid', 'api_key_invalid', 'invalid_api_key', 'invalid auth key'].some((s) => d.includes(s));
  if (status === 401 || status === 403 || badKey) {
    return `The AI service key is not valid. Ask your administrator to check the ${provider.label} API key.`;
  }
  if (status === 429) {
    if (d.includes('insufficient_quota')) {
      return `The AI service account has no credit left. Ask your administrator to add billing credit on ${provider.label}.`;
    }
    // Groq: "tokens per day (TPD)"; Gemini: "...RequestsPerDayPerProject...".
    if (d.includes('per day') || d.includes('perday') || d.includes('(rpd)') || d.includes('(tpd)')) {
      return `The free AI allowance is used up for today. Please try again tomorrow, or ${orElse}.`;
    }
    return `The AI service is busy. Please wait a minute and try again, or ${orElse}.`;
  }
  if (status === 413) {
    // Groq's free tier rejects a single request larger than its per-minute token allowance.
    return `The request is too large for the AI service. Ask your administrator to check the AI settings, or ${orElse}.`;
  }
  if (status === 404 || (d.includes('model') && (d.includes('not found') || d.includes('does not exist')))) {
    return `The AI model name is not available. Ask your administrator to check the ${provider.modelEnv} setting.`;
  }
  return `The AI check failed. Please try again, or ${orElse}.`;
}

/**
 * Sends a chat-completions request built from `request` (model and provider options are added here).
 * Waits once and retries if the provider asks for a short pause (per-minute limits).
 */
export async function callModel(provider: Provider, request: Record<string, unknown>): Promise<Response> {
  const body = JSON.stringify({ model: provider.model, temperature: 0.2, ...provider.options, ...request });
  const send = () =>
    fetch(provider.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${provider.apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(60_000),
      body,
    });
  const first = await send();
  const wait = Number(first.headers.get('retry-after'));
  if (first.status !== 429 || !(wait > 0 && wait <= 20)) return first;
  await first.body?.cancel();
  await new Promise((resolve) => setTimeout(resolve, wait * 1000));
  return send();
}

/** Request fields that raise the provider's output-token limit to at least `n` (the field name differs per provider). */
export function withMaxOutput(provider: Provider, n: number): Record<string, number> {
  const options = provider.options as Record<string, unknown>;
  const key = 'max_completion_tokens' in options ? 'max_completion_tokens' : 'max_tokens';
  return { [key]: Math.max(n, Number(options[key]) || 0) };
}

/** Models sometimes wrap JSON in ``` fences or add a sentence around it. */
export function parseModelJson(content: unknown): unknown {
  if (typeof content !== 'string') return null;
  try {
    return JSON.parse(content);
  } catch {
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(content.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}
