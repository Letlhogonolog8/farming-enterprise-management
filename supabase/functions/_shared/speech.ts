// Speech-to-text for farmers' voice notes. Which service handles a language depends on the secrets set:
//   English, Afrikaans  Groq Whisper (GROQ_API_KEY, free tier). Whisper has no Setswana or isiZulu.
//   isiZulu             Lelapa Vulavula (LELAPA_API_KEY, 100 free calls a month), else Google.
//   Setswana            Google Cloud Speech-to-Text only (GOOGLE_SERVICE_ACCOUNT, billing on).
import { googleConfigured, GoogleError, googleTranscribe } from './google.ts';
import type { LanguageCode } from './translate.ts';

export type SpeechService = 'groq' | 'lelapa' | 'google';

const env = (name: string) => !!Deno.env.get(name)?.trim();

export function speechServiceFor(language: LanguageCode): SpeechService | null {
  const groq = env('GROQ_API_KEY');
  const google = googleConfigured();
  switch (language) {
    case 'en':
    case 'af':
      return groq ? 'groq' : google ? 'google' : null;
    case 'zu':
      return env('LELAPA_API_KEY') ? 'lelapa' : google ? 'google' : null;
    case 'tn':
      return google ? 'google' : null;
  }
}

/**
 * Words Whisper should expect, which helps it spell farm terms.
 * Afrikaans was tuned on 9 real recordings of one sentence (2026-12): natural sentences beat a word list
 * ("gate" right 9/9 instead of 0/9, "mielies" 8/9 instead of 0/9). Keep it short, with the maize words last:
 * a longer version spelled them worse. Re-test on recordings before changing it.
 */
const WHISPER_HINTS: Partial<Record<LanguageCode, string>> = {
  en: 'Maize, fall armyworm, stalk borer, caterpillars, leaf blight, grey leaf spot, rust, streak virus, fertiliser, whorl.',
  af: 'Die koei, skape en hoenders is siek, hoes en wil nie vreet nie. Die plante verlep van die droogte. My mielies lyk siek. ' +
    'Ek sien ruspes en stamboorders in die kelk. Die blare het gate, strepe, roes en geel kolle.',
};

/** Subtitle credits Whisper makes up for silence or noise, e.g. "Ondertitels ingediend door die Amara.org gemeenschap". */
const MADE_UP_TEXT = /amara\.org|ondertitel|subtitles? by|thanks? (you )?for watching/i;

/** The spoken text, without what Whisper invents when nobody is speaking. Empty when no words were heard. */
export function spokenText(result: { text?: unknown; segments?: unknown } | null): string {
  const segments = Array.isArray(result?.segments) ? result.segments : [];
  const parts: string[] = segments.length
    ? segments.filter((s) => !(Number(s?.no_speech_prob) > 0.6)).map((s) => String(s?.text ?? ''))
    : [String(result?.text ?? '')];
  const text = parts.filter((part) => !MADE_UP_TEXT.test(part)).join(' ').replace(/\s+/g, ' ').trim();
  return /\p{L}/u.test(text) ? text : '';
}

/** A failure with a message the farmer can act on. `status` is the HTTP status to return. */
export class SpeechError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function speechError(service: SpeechService, status: number): SpeechError {
  const name = { groq: 'Groq', lelapa: 'Lelapa', google: 'Google' }[service];
  if (status === 401 || status === 403) {
    return new SpeechError(502, `The voice service key is not valid. Ask your administrator to check the ${name} key.`);
  }
  if (status === 429 || status === 503 || status === 504) {
    return new SpeechError(502, 'The voice service is busy. Please wait a minute and try again, or type your message.');
  }
  if (status === 413) return new SpeechError(413, 'The recording is too long. Please keep it under one minute.');
  if (status === 400 || status === 415 || status === 422) {
    return new SpeechError(502, 'The voice service could not read this recording. Please try again, or type your message.');
  }
  return new SpeechError(502, 'Voice typing failed. Please try again, or type your message.');
}

export async function transcribe(audio: Uint8Array<ArrayBuffer>, mimeType: string, language: LanguageCode): Promise<{ text: string; service: SpeechService }> {
  const service = speechServiceFor(language);
  if (!service) throw new SpeechError(501, 'Voice typing is not set up for this language yet. Use the microphone on your keyboard, or type.');
  const fileName = `voice.${mimeType.includes('webm') ? 'webm' : mimeType.includes('ogg') ? 'ogg' : mimeType.includes('wav') ? 'wav' : 'm4a'}`;
  const file = new Blob([audio], { type: mimeType });

  try {
    if (service === 'groq') {
      const form = new FormData();
      form.append('file', file, fileName);
      form.append('model', 'whisper-large-v3');
      form.append('language', language);
      form.append('temperature', '0');
      form.append('response_format', 'verbose_json'); // includes how likely each part is to be silence
      if (WHISPER_HINTS[language]) form.append('prompt', WHISPER_HINTS[language]!);
      const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${Deno.env.get('GROQ_API_KEY')!.trim()}` },
        body: form,
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) {
        console.error('Groq transcription error', res.status, await res.text());
        throw speechError(service, res.status);
      }
      return { text: spokenText(await res.json()), service };
    }

    if (service === 'lelapa') {
      const form = new FormData();
      form.append('file', file, fileName);
      const res = await fetch('https://api.lelapa.ai/v1/transcribe/sync?lang_code=zul', {
        method: 'POST',
        headers: { 'X-CLIENT-TOKEN': Deno.env.get('LELAPA_API_KEY')!.trim() },
        body: form,
        signal: AbortSignal.timeout(150_000), // Lelapa says long or noisy clips can take up to 2.5 minutes
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || (data?.transcription_status && data.transcription_status !== 'COMPLETED')) {
        console.error('Lelapa transcription error', res.status, JSON.stringify(data));
        throw speechError(service, res.ok ? 422 : res.status);
      }
      return { text: String(data?.transcription_text ?? '').trim(), service };
    }

    return { text: await googleTranscribe(audio, language), service };
  } catch (err) {
    if (err instanceof SpeechError) throw err;
    if (err instanceof GoogleError) {
      console.error('Google transcription error', err.message);
      throw speechError(service, err.status);
    }
    console.error(`${service} transcription failed`, err);
    throw speechError(service, 0);
  }
}
