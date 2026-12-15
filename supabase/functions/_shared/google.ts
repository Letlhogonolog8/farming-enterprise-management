// Google Cloud access for the language features: Translation (Setswana, isiZulu, Afrikaans) and
// Speech-to-Text V2 (Setswana and isiZulu voice notes). Off unless the secret below is set.
//
// Secret:
//   GOOGLE_SERVICE_ACCOUNT  a service-account key file (JSON) for a Google Cloud project with the
//                           "Cloud Translation API" and "Cloud Speech-to-Text API" enabled and billing on.
//                           Either the JSON itself or the JSON encoded as base64 (easier to paste).
// Optional overrides (the defaults follow Google's language table at the time of writing):
//   GOOGLE_STT_TN  "<location>/<model>" for Setswana, default "global/long"
//   GOOGLE_STT_ZU  "<location>/<model>" for isiZulu, default "eu/chirp_3"
import { encodeBase64 } from 'jsr:@std/encoding@^1/base64';

interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
}

function serviceAccount(): ServiceAccount | null {
  const raw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT')?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw.startsWith('{') ? raw : new TextDecoder().decode(base64ToBytes(raw)));
    return parsed?.client_email && parsed?.private_key && parsed?.project_id ? parsed : null;
  } catch {
    console.error('GOOGLE_SERVICE_ACCOUNT is not a valid service-account key');
    return null;
  }
}

export function googleConfigured(): boolean {
  return serviceAccount() !== null;
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64.replace(/\s/g, ''));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const base64url = (bytes: Uint8Array) => encodeBase64(bytes).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

let cachedToken: { value: string; expires: number } | null = null;

/** OAuth access token for the service account (signed JWT exchanged at Google's token endpoint), cached ~55 min. */
async function accessToken(sa: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const header = base64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = base64url(enc.encode(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '');
  const key = await crypto.subtle.importKey(
    'pkcs8',
    base64ToBytes(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${header}.${claims}`)));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${base64url(signature)}`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new GoogleError(res.status, `token: ${JSON.stringify(data)}`);
  cachedToken = { value: data.access_token, expires: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return cachedToken.value;
}

export class GoogleError extends Error {
  constructor(public status: number, detail: string) {
    super(`Google ${status}: ${detail.slice(0, 500)}`);
  }
}

async function googleFetch(url: string, body: unknown, timeoutMs: number): Promise<any> {
  const sa = serviceAccount();
  if (!sa) throw new GoogleError(503, 'not configured');
  const res = await fetch(url.replace('{project}', encodeURIComponent(sa.project_id)), {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken(sa)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new GoogleError(res.status, JSON.stringify(data));
  return data;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unescapeHtml = (s: string) =>
  s.replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/**
 * Translates English texts with Cloud Translation (v2 API, OAuth). Names in `keepInEnglish` are wrapped in
 * translate="no" spans so pest and disease names stay recognisable to officers and agro-dealers.
 */
export async function googleTranslate(texts: string[], target: string, keepInEnglish: readonly string[]): Promise<string[]> {
  const protect = (text: string) =>
    keepInEnglish.reduce(
      (html, name) => html.split(escapeHtml(name)).join(`<span translate="no">${escapeHtml(name)}</span>`),
      escapeHtml(text),
    );
  const data = await googleFetch(
    'https://translation.googleapis.com/language/translate/v2',
    { q: texts.map(protect), source: 'en', target, format: 'html' },
    30_000,
  );
  const out: unknown[] = data?.data?.translations ?? [];
  if (out.length !== texts.length) throw new GoogleError(502, `expected ${texts.length} translations, got ${out.length}`);
  return out.map((t: any, i) => (typeof t?.translatedText === 'string' ? unescapeHtml(t.translatedText).trim() : texts[i]));
}

const STT_LANGUAGE: Record<string, { code: string; env: string; fallback: string }> = {
  tn: { code: 'tn-Latn-ZA', env: 'GOOGLE_STT_TN', fallback: 'global/long' },
  zu: { code: 'zu-ZA', env: 'GOOGLE_STT_ZU', fallback: 'eu/chirp_3' },
  af: { code: 'af-ZA', env: 'GOOGLE_STT_AF', fallback: 'eu/chirp_3' },
  en: { code: 'en-ZA', env: 'GOOGLE_STT_EN', fallback: 'eu/chirp_3' },
};

/** Speech-to-Text V2 synchronous recognition (clips up to about a minute). Returns the transcript. */
export async function googleTranscribe(audio: Uint8Array, language: string): Promise<string> {
  const lang = STT_LANGUAGE[language];
  if (!lang) throw new GoogleError(400, `no speech settings for ${language}`);
  const [location, model] = (Deno.env.get(lang.env)?.trim() || lang.fallback).split('/');
  const host = location === 'global' ? 'speech.googleapis.com' : `${location}-speech.googleapis.com`;
  const data = await googleFetch(
    `https://${host}/v2/projects/{project}/locations/${location}/recognizers/_:recognize`,
    {
      config: { autoDecodingConfig: {}, languageCodes: [lang.code], model },
      content: encodeBase64(audio),
    },
    90_000,
  );
  const results: any[] = data?.results ?? [];
  return results.map((r) => r?.alternatives?.[0]?.transcript ?? '').join(' ').replace(/\s+/g, ' ').trim();
}
