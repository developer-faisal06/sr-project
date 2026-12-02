import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

// Models tried, in order, when the configured one cannot answer
// (free-tier capacity comes and goes per model — measured live:
// the same model can answer 6/6 in one window and 0/4 minutes
// later, while a sibling model still answers). Trying the chain
// server-side keeps the first response fast instead of making the
// client wait through its own retries.
const FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const MODEL_TIMEOUT_MS = 25000;

// Conversation memory: how much of the saved chat history is sent
// back to the model so it can remember what was said earlier in
// THIS conversation (names, amounts, follow-up questions).
const MEMORY_TURNS = 20;
const MEMORY_FETCH = 30;
const MAX_TURN_CHARS = 1500;
const MAX_MEMORY_CHARS = 12000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Turn a raw Google API failure into a message the admin panel can actually act on.
function describeGeminiFailure(result: any, fallback: string) {
  const status = String(result?.error?.status || '');
  const message = String(result?.error?.message || fallback);

  if (/API key not valid|API_KEY_INVALID/i.test(message)) {
    return 'GEMINI_API_KEY is invalid or revoked. Create a new key at https://aistudio.google.com/apikey and update the Supabase secret.';
  }
  if (status === 'PERMISSION_DENIED' || status === 'UNAUTHENTICATED') {
    return `Gemini rejected this key (${status}). Check that the key is restricted to the Generative Language API. Details: ${message}`;
  }
  if (status === 'NOT_FOUND') {
    return `Gemini model not found. Update the "AI model" setting in Live Support Control. Details: ${message}`;
  }
  if (status === 'RESOURCE_EXHAUSTED') {
    return `Gemini quota exceeded for this key. Try another model or enable billing. Details: ${message}`;
  }
  return message;
}

// Build the Gemini multi-turn contents from the conversation's
// saved messages — this is the bot's memory. The client saves the
// user's message BEFORE calling this function, so the current
// question is normally already the last USER row; it is appended
// only when it is not there yet (direct API calls, retries after a
// lost save). Gemini requires alternating roles starting with
// 'user', so consecutive same-role rows are merged and any leading
// model turns are dropped. Client-saved "temporarily unavailable"
// fallback rows are left out — they are not real answers and would
// teach the model to repeat them.
function buildContents(rows: any[], currentMessage: string) {
  const turns: { role: string; text: string }[] = [];
  for (const row of rows || []) {
    if (row.provider === 'fallback') continue;
    const role = row.sender_type === 'USER' ? 'user' : (row.sender_type === 'AI' || row.sender_type === 'AGENT') ? 'model' : null;
    if (!role) continue;
    const text = String(row.content || '').trim().slice(0, MAX_TURN_CHARS);
    if (!text) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.text = `${last.text}\n${text}`.slice(0, MAX_TURN_CHARS);
    else turns.push({ role, text });
  }
  while (turns.length && turns[0].role !== 'user') turns.shift();
  const lastTurn = turns[turns.length - 1];
  if (!lastTurn || lastTurn.role !== 'user' || lastTurn.text.trim() !== currentMessage.trim()) {
    if (lastTurn && lastTurn.role === 'user') lastTurn.text = `${lastTurn.text}\n${currentMessage}`.slice(0, MAX_TURN_CHARS);
    else turns.push({ role: 'user', text: currentMessage });
  }
  // Keep the newest turns within the size budget.
  const kept: { role: string; text: string }[] = [];
  let total = 0;
  for (let i = turns.length - 1; i >= 0 && kept.length < MEMORY_TURNS; i -= 1) {
    total += turns[i].text.length;
    if (total > MAX_MEMORY_CHARS && kept.length > 0) break;
    kept.unshift(turns[i]);
  }
  while (kept.length && kept[0].role !== 'user') kept.shift();
  if (!kept.length) kept.push({ role: 'user', text: currentMessage });
  return kept.map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] }));
}

async function askGemini(apiKey: string, model: string, systemText: string, contents: any[]) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS);
  try {
    const response = await fetch(`${GEMINI_BASE}/models/${model}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemText }] },
        contents,
      }),
    });
    const result = await response.json();
    if (!response.ok) return { ok: false, result };
    const answer = result?.candidates?.[0]?.content?.parts?.map((part: any) => part.text || '').join('') || '';
    if (!answer) return { ok: false, result };
    return { ok: true, answer };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const body = await request.json();
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return json({ error: 'GEMINI_API_KEY secret is missing on the Supabase project. Run: npx supabase secrets set GEMINI_API_KEY=your_key' }, 400);
    }

    if (body.action === 'list_models') {
      const response = await fetch(`${GEMINI_BASE}/models?key=${apiKey}`);
      const result = await response.json();
      if (!response.ok) {
        return json({ error: describeGeminiFailure(result, 'Could not discover Gemini models.') }, 400);
      }
      const models = (result.models || [])
        .filter((model: any) => (model.supportedGenerationMethods || []).includes('generateContent'))
        .map((model: any) => ({
          name: model.name?.replace('models/', ''),
          displayName: model.displayName,
          inputTokenLimit: model.inputTokenLimit,
          outputTokenLimit: model.outputTokenLimit
        }));
      return json({ models });
    }

    const message = String(body.message || '').trim();
    const conversationId = body.conversation_id;
    if (!message || !conversationId) return json({ error: 'Message and conversation_id are required.' }, 400);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const handoffRequested = /\b(human|agent|person|representative|support team|talk to someone|real person)\b/i.test(message);
    if (handoffRequested) {
      await supabase.from('ai_chat_conversations').update({ status: 'WAITING_FOR_HUMAN', handoff_requested: true, handoff_reason: 'User requested human assistance', updated_at: new Date().toISOString() }).eq('id', conversationId);
      if (body.user_id) {
        await supabase.from('support_tickets').insert({ user_id: body.user_id, subject: 'Live Support Handoff', category: 'Live Chat', priority: 'NORMAL', status: 'OPEN' });
      }
    }

    const { data: settings, error: settingsError } = await supabase.from('system_settings').select('ai_chatbot_enabled, ai_system_prompt, ai_model').eq('id', 'global_config').maybeSingle();
    if (settingsError) return json({ error: `Could not read system_settings: ${settingsError.message}. Run the live support tables migration.` }, 400);
    if (settings?.ai_chatbot_enabled === false) return json({ error: 'Live Support is currently disabled. Enable it from Admin → Live Support Control.' }, 400);

    const { data: documents } = await supabase.from('ai_knowledge_documents').select('title, category, content').eq('status', 'PUBLISHED').eq('is_public', true).limit(20);
    const knowledge = (documents || []).map((doc) => `[${doc.category}] ${doc.title}\n${doc.content}`).join('\n\n');
    const systemPrompt = settings?.ai_system_prompt || 'You are SR Investment Live Support. Never request passwords, OTPs, private keys, or payment secrets. Never guarantee profits. Transfer uncertain cases to human support.';
    const systemText = knowledge ? `${systemPrompt}\n\nKnowledge:\n${knowledge}` : systemPrompt;

    // Memory: read this conversation's saved messages back so the
    // model remembers the earlier part of the chat. No new table —
    // ai_chat_messages already stores every message.
    const { data: historyRows } = await supabase
      .from('ai_chat_messages')
      .select('sender_type, content, provider, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(MEMORY_FETCH);
    const contents = buildContents([...(historyRows || [])].reverse(), message);

    const configured = settings?.ai_model || 'gemini-2.0-flash';
    const chain = [configured, ...FALLBACK_MODELS.filter((m) => m !== configured)];
    let lastFailure: any = null;
    for (const model of chain) {
      try {
        const attempt = await askGemini(apiKey, model, systemText, contents);
        if (attempt.ok && attempt.answer) {
          await supabase.from('ai_chat_messages').insert({ conversation_id: conversationId, sender_type: 'AI', content: attempt.answer, provider: 'gemini', model });
          return json({ answer: attempt.answer, provider: 'gemini', model, handoff_requested: handoffRequested });
        }
        lastFailure = attempt.result;
      } catch (error) {
        // Network drop / timeout on this model — try the next one.
        lastFailure = { error: { message: error instanceof Error ? error.message : 'Model request failed.' } };
      }
    }
    return json({ error: describeGeminiFailure(lastFailure, 'Gemini request failed.') }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Live AI request failed.' }, 400);
  }
});
