// Supabase Edge Function: ai-disease-scan
// Deploy: npx supabase functions deploy ai-disease-scan
// Requires env var: OPENAI_API_KEY (set via: npx supabase secrets set OPENAI_API_KEY=sk-...)
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { animalType, description, symptoms } = await req.json();

    if (!description?.trim()) {
      return new Response(
        JSON.stringify({ success: false, error: 'Description is required' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    const openaiKey = Deno.env.get('OPENAI_API_KEY');
    if (!openaiKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'AI service not configured. Set OPENAI_API_KEY.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 503 }
      );
    }

    const prompt = `You are a veterinary disease diagnosis AI for a livestock and poultry farm management system.

Animal type: ${animalType || 'not specified'}
Observed condition / description: ${description}
Additional symptoms: ${symptoms || 'none provided'}

Respond ONLY with a valid JSON object in this exact structure — no markdown, no explanation:
{
  "diagnosis": "Most likely condition name",
  "confidence": 85,
  "severity": "high",
  "description": "Brief description of the condition",
  "causes": ["cause 1", "cause 2"],
  "treatments": ["treatment step 1", "treatment step 2", "treatment step 3"],
  "prevention": ["prevention tip 1", "prevention tip 2"],
  "urgency": "Immediate veterinary attention required",
  "estimatedRecovery": "7-10 days with treatment",
  "quarantineRequired": true
}

severity must be one of: low, medium, high, critical
confidence must be a number 0-100`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 600,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`OpenAI error: ${err}`);
    }

    const aiData = await response.json();
    const content = aiData.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty response from AI');

    const analysis = JSON.parse(content);

    return new Response(
      JSON.stringify({ success: true, analysis }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message || 'Unexpected error' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
