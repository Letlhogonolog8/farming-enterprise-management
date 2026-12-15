// AgriVoice Phase 2: the farmer's language for AI answers, voice typing and read-aloud.
// The choice is kept on the device. What each language can do depends on the server's secrets,
// so the app asks the transcribe function (GET) instead of assuming.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { invokeAiFunction, withTimeLimit } from './agrivoice';

// Keep in sync with supabase/functions/_shared/translate.ts.
export const LANGUAGES = [
  { code: 'en', name: 'English', speech: 'en-ZA' },
  { code: 'af', name: 'Afrikaans', speech: 'af-ZA' },
  { code: 'tn', name: 'Setswana', speech: 'tn-ZA' },
  { code: 'zu', name: 'isiZulu', speech: 'zu-ZA' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const languageName = (code: string | null | undefined) => LANGUAGES.find((l) => l.code === code)?.name ?? 'English';

const STORAGE_KEY = 'agrivoice.language';
let current: LanguageCode = 'en';
const listeners = new Set<(code: LanguageCode) => void>();
const loaded = AsyncStorage.getItem(STORAGE_KEY)
  .then((saved) => {
    if (LANGUAGES.some((l) => l.code === saved)) current = saved as LanguageCode;
  })
  .catch(() => undefined);

export function setLanguage(code: LanguageCode) {
  current = code;
  listeners.forEach((listener) => listener(code));
  AsyncStorage.setItem(STORAGE_KEY, code).catch(() => undefined);
}

/** The farmer's chosen language, shared by every screen that uses it. */
export function useLanguage(): [LanguageCode, (code: LanguageCode) => void] {
  const [language, setState] = useState<LanguageCode>(current);
  useEffect(() => {
    listeners.add(setState);
    loaded.then(() => setState(current));
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return [language, setLanguage];
}

export interface LanguageSupport {
  code: LanguageCode;
  /** Voice typing is set up for this language. */
  voice: boolean;
  /** Who translates AI answers into it: Google, the AI model, or nobody yet (English answers). */
  translation: 'google' | 'ai' | null;
}

let supportRequest: Promise<LanguageSupport[] | null> | null = null;

/** What the server supports per language; null while loading or if the transcribe function is not deployed. */
export function useLanguageSupport(): LanguageSupport[] | null {
  const [support, setSupport] = useState<LanguageSupport[] | null>(null);
  useEffect(() => {
    let alive = true;
    supportRequest ??= invokeAiFunction<{ languages: LanguageSupport[] }>('transcribe', null, { method: 'GET', timeoutMs: 20_000 })
      .then((data) => data.languages)
      .catch(() => {
        supportRequest = null; // try again next time a screen asks
        return null;
      });
    supportRequest.then((value) => alive && setSupport(value));
    return () => {
      alive = false;
    };
  }, []);
  return support;
}

/** Transcribes a recording (file or blob URI) into text in the given language. */
export async function transcribeRecording(uri: string, language: LanguageCode): Promise<string> {
  const audio = await withTimeLimit(
    fetch(uri).then((file) => file.arrayBuffer()),
    10_000,
    'The recording could not be read. Please record it again.',
  );
  const type = uri.includes('.webm') || uri.startsWith('blob:') ? 'audio/webm' : 'audio/mp4';
  const data = await invokeAiFunction<{ text: string }>('transcribe', audio, {
    headers: { 'Content-Type': type, 'x-language': language },
    timeoutMs: 30_000, // normally 1-2 seconds
  });
  return data.text;
}
