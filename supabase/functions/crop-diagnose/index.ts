// Supabase Edge Function: crop-diagnose (AgriVoice AI)
// Looks at a farmer's maize crop report (photos + description) and stores AI suggestions on it.
//
// Requires supabase_agrivoice.sql to have been run.
// Deploy:  npx supabase functions deploy crop-diagnose --remote=<project-ref>
// Secrets: an AI key, see ../_shared/ai-provider.ts (GROQ_API_KEY has a free tier).
//   CROP_AI_MODEL   optional model override for the chosen provider; must accept image input.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { encodeBase64 } from 'jsr:@std/encoding@^1/base64';
import { callModel, corsHeaders, json, NOT_CONFIGURED, parseModelJson, pickProvider, providerError } from '../_shared/ai-provider.ts';
import { buildSystemPrompt, buildUserText, sanitizeAnalysis } from './analysis.ts';

const BUCKET = 'crop-photos';
const DAILY_LIMIT_PER_USER = 20;
const OR_ELSE = 'send the report to an extension officer';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // 1. Signed-in users only: the app's public anon key on its own is not enough.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ success: false, error: 'Please sign in again.' }, 401);

    const provider = pickProvider('CROP_AI_MODEL');
    if (!provider) return json({ success: false, error: NOT_CONFIGURED }, 503);

    const body = await req.json().catch(() => ({}));
    const reportId = body?.reportId;
    if (typeof reportId !== 'string') return json({ success: false, error: 'reportId is required' }, 400);

    // 2. Load the report as the user, so row-level security decides access.
    const { data: report, error: reportError } = await userClient
      .from('crop_reports')
      .select('id, growth_stage, description, photo_paths, status')
      .eq('id', reportId)
      .maybeSingle();
    if (reportError) throw reportError;
    if (!report) return json({ success: false, error: 'Report not found' }, 404);
    if (report.status !== 'submitted' && report.status !== 'ai_analysed') {
      return json({ success: false, error: 'This report is already with an extension officer.' }, 409);
    }

    // 3. Per-user daily limit to protect the AI budget.
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await admin
      .from('crop_reports')
      .select('id', { count: 'exact', head: true })
      .eq('reported_by', user.id)
      .gte('ai_analysed_at', since);
    if (countError) throw countError;
    if ((count ?? 0) >= DAILY_LIMIT_PER_USER) {
      return json({
        success: false,
        error: `You have reached today's limit of ${DAILY_LIMIT_PER_USER} AI checks. You can still send this report to an extension officer.`,
      }, 429);
    }

    // 4. Read the private photos as the user (storage policies apply) and send
    //    them inline: Gemini does not fetch image links, and OpenAI accepts both.
    const images: string[] = [];
    for (const path of (report.photo_paths as string[]).slice(0, provider.maxImages)) {
      const { data: blob, error: downloadError } = await userClient.storage.from(BUCKET).download(path);
      if (downloadError || !blob) {
        console.error('photo download failed', path, downloadError);
        continue;
      }
      const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
      images.push(`data:${mime};base64,${encodeBase64(new Uint8Array(await blob.arrayBuffer()))}`);
    }
    if (images.length === 0) return json({ success: false, error: 'Could not load the photos for this report.' }, 422);

    // 5. Ask the model.
    const aiResponse = await callModel(provider, {
      messages: [
        { role: 'system', content: buildSystemPrompt() },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: buildUserText({
                growthStage: report.growth_stage,
                description: report.description ?? '',
                photoCount: images.length,
              }),
            },
            ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
          ],
        },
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
      return json({
        success: false,
        error: 'The AI check returned an unreadable answer. Please try again, or send the report to an extension officer.',
      }, 502);
    }

    const analysis = sanitizeAnalysis(parsed);

    // 6. Save it. Clients cannot write AI fields themselves, so this uses the service role.
    const { error: updateError } = await admin
      .from('crop_reports')
      .update({
        ai_result: analysis,
        ai_model: provider.model,
        ai_analysed_at: new Date().toISOString(),
        status: 'ai_analysed',
      })
      .eq('id', report.id)
      .in('status', ['submitted', 'ai_analysed']);
    if (updateError) throw updateError;

    return json({ success: true, analysis });
  } catch (err) {
    console.error('crop-diagnose failed', err);
    return json({ success: false, error: 'Something went wrong. Please try again.' }, 500);
  }
});
