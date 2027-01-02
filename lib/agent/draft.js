// Optional polish of Nest's drafts by the language model, in B&N's voice,
// using the drafts staff edited and sent before as examples. The model gets
// only the draft itself: no prices beyond what's in it, no market data, no
// competitor names. Its output must pass the same guard; if it doesn't, or
// the model is unavailable, the template draft stands.
import { guard } from './policy.js';

const URL = 'https://integrations.emergentagent.com/llm/v1/chat/completions';
const MODEL = process.env.NEST_AGENT_MODEL || 'claude-haiku-4-5';

const SYSTEM = `You edit short emails for Boro & Nest, a NYC general contractor. Rewrite the draft so it is warm, plain and brief.
Rules: keep every fact, date, address, name, link and dollar amount exactly as given; add no new facts, prices, promises, discounts or deadlines; never mention other companies, costs, margins or market prices; keep any [bracketed] placeholder unchanged; no emoji; sign off "Boro & Nest".
Reply with JSON only: {"subject": "...", "body": "..."}`;

export async function polishDraft({ subject, body, audience, allowedAmounts = [], examples = [] }, { forbiddenNames = [], fetchImpl = fetch } = {}) {
  const key = process.env.EMERGENT_LLM_KEY;
  if (!key || process.env.NEST_AGENT_POLISH === 'off') return { subject, body };
  const shots = examples.slice(0, 3).map((e, i) => `Example ${i + 1} that staff approved:\n${e}`).join('\n\n');
  try {
    const res = await fetchImpl(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: MODEL, max_tokens: 500, temperature: 0.3,
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: `${shots ? `${shots}\n\n` : ''}Draft subject: ${subject}\nDraft body:\n${body}` }]
      }),
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) return { subject, body };
    const d = await res.json();
    const text = d?.choices?.[0]?.message?.content || '';
    const out = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    if (typeof out.subject !== 'string' || typeof out.body !== 'string' || !out.body.trim()) return { subject, body };
    // Placeholders and links must survive.
    for (const keep of [...body.matchAll(/\[[^\]]+\]|https?:\/\/\S+/g)].map(m => m[0])) if (!out.body.includes(keep)) return { subject, body };
    if (guard(`${out.subject}\n${out.body}`, { audience, forbiddenNames, allowedAmounts }).length) return { subject, body };
    return { subject: out.subject.slice(0, 200), body: out.body.slice(0, 8000), polished: true };
  } catch {
    return { subject, body };
  }
}
