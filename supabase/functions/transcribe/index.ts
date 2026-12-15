// Supabase Edge Function: transcribe (voice typing for farmers)
// POST: the raw recording as the body (Content-Type audio/mp4, audio/webm, ...) and the language in the
//       "x-language" header (en, af, tn, zu). Returns { success, text }.
// GET:  which languages voice typing and translated answers are set up for, given the secrets.
//
// Deploy:  npx supabase functions deploy transcribe --remote=<project-ref>
// Secrets: see ../_shared/speech.ts (GROQ_API_KEY covers English and Afrikaans).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, json, pickProvider } from '../_shared/ai-provider.ts';
import { SpeechError, speechServiceFor, transcribe } from '../_shared/speech.ts';
import { LANGUAGES, type LanguageCode, toLanguage, translatorFor } from '../_shared/translate.ts';

const MAX_BYTES = 3 * 1024 * 1024; // about 3 minutes of the app's 64 kbit/s AAC; the app stops at 1 minute

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ success: false, error: 'Please sign in again.' }, 401);

    if (req.method === 'GET') {
      const hasAi = pickProvider('CROP_AI_MODEL') !== null;
      const languages = (Object.keys(LANGUAGES) as LanguageCode[]).map((code) => ({
        code,
        voice: speechServiceFor(code) !== null,
        translation: code === 'en' ? null : translatorFor(code, hasAi),
      }));
      return json({ success: true, languages });
    }
    if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405);

    const language = toLanguage(req.headers.get('x-language'));
    const mimeType = (req.headers.get('Content-Type') ?? '').split(';')[0].trim();
    const audio = new Uint8Array(await req.arrayBuffer());
    if (audio.length < 1000) return json({ success: false, error: 'The recording is empty. Hold the phone close and try again.' }, 400);
    if (audio.length > MAX_BYTES) return json({ success: false, error: 'The recording is too long. Please keep it under one minute.' }, 413);

    const audioType = mimeType.startsWith('audio/') || mimeType.startsWith('video/') ? mimeType : 'audio/mp4';
    const { text, service } = await transcribe(audio, audioType, language);
    if (!text) return json({ success: false, error: 'No words were heard. Please speak closer to the phone and try again.' }, 422);
    return json({ success: true, text: text.slice(0, 2000), service });
  } catch (err) {
    if (err instanceof SpeechError) return json({ success: false, error: err.message }, err.status);
    console.error('transcribe failed', err);
    return json({ success: false, error: 'Something went wrong. Please try again.' }, 500);
  }
});
