// Supabase Edge Function: ai-disease-scan (livestock and poultry)
// Suggests a possible condition from a farmer's description of a sick animal. Signed-in users only.
//
// Deploy:  npx supabase functions deploy ai-disease-scan --remote=<project-ref>
// Secrets: an AI key, see ../_shared/ai-provider.ts (GROQ_API_KEY has a free tier).
//   LIVESTOCK_AI_MODEL  optional model override for the chosen provider.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { callModel, corsHeaders, json, NOT_CONFIGURED, parseModelJson, pickProvider, providerError } from '../_shared/ai-provider.ts';
import { LANGUAGES, toLanguage, translateFields, translatorFor } from '../_shared/translate.ts';
import {
  ANIMAL_TYPES,
  buildSystemPrompt,
  buildUserText,
  fieldsToLivestockTranslation,
  livestockToFields,
  sanitizeAnalysis,
} from './analysis.ts';

const OR_ELSE = 'contact a veterinarian';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405);

  try {
    // 1. Signed-in users only: the app's public anon key on its own is not enough.
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ success: false, error: 'Please sign in again.' }, 401);

    const body = await req.json().catch(() => ({}));
    const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 2000) : '';
    if (!description) return json({ success: false, error: 'Please describe the signs you see.' }, 400);
    const symptoms = typeof body?.symptoms === 'string' ? body.symptoms.trim().slice(0, 500) : '';
    const animalType = (ANIMAL_TYPES as readonly string[]).includes(body?.animalType) ? body.animalType : '';
    const language = toLanguage(body?.language);

    const provider = pickProvider('LIVESTOCK_AI_MODEL');
    if (!provider) return json({ success: false, error: NOT_CONFIGURED }, 503);

    // 2. Ask the model.
    const aiResponse = await callModel(provider, {
      messages: [
        { role: 'system', content: buildSystemPrompt() },
        { role: 'user', content: buildUserText({ animalType, description, symptoms }) },
      ],
    });
    if (!aiResponse.ok) {
      const detail = await aiResponse.text();
      console.error(`${provider.label} error`, aiResponse.status, detail);
      return json({ success: false, error: providerError(provider, aiResponse.status, detail, OR_ELSE) }, 502);
    }

    const aiData = await aiResponse.json();
    const content = aiData?.choices?.[0]?.message?.content;
    const parsed = parseModelJson(content);
    if (!parsed) {
      console.error('Unreadable AI response', provider.model, content);
      return json({ success: false, error: `The AI check returned an unreadable answer. Please try again, or ${OR_ELSE}.` }, 502);
    }

    const analysis = sanitizeAnalysis(parsed);

    // 3. Farmer's language; the English answer is still returned if translation is not possible.
    let notice: string | null = null;
    if (language !== 'en') {
      const result = translatorFor(language, true)
        ? await translateFields(provider, livestockToFields(analysis), language, [analysis.diagnosis])
        : null;
      if (result) analysis.translation = fieldsToLivestockTranslation(analysis, result.fields, language, result.by);
      else notice = `This answer is in English: answers in ${LANGUAGES[language]} are not available right now.`;
    }

    return json({ success: true, analysis, notice, model: provider.model });
  } catch (err) {
    console.error('ai-disease-scan failed', err);
    return json({ success: false, error: 'Something went wrong. Please try again.' }, 500);
  }
});
