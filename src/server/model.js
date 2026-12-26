// Asks a language model running on this computer (Ollama) what the controls should do. Only control labels,
// kinds and positions plus the person's own words are sent, and only to 127.0.0.1.
import { question, accept } from '../core/interpret.js';

const HOST = 'http://127.0.0.1:11434';
export async function findModel(wanted = process.env.REPLICATOR_MODEL) {
  try { const r = await fetch(`${HOST}/api/tags`, { signal: AbortSignal.timeout(1500) }), names = (await r.json()).models.map((m) => m.name); if (wanted) return names.find((n) => n === wanted || n === `${wanted}:latest`) ?? null; return names.find((n) => /^(qwen3|gemma[34]|llama[34]|mistral|phi4)/.test(n)) ?? null; } catch { return null; }
}
export async function askModel(model, controls, words, options = {}) {
  const q = question(controls, words, options), r = await fetch(`${HOST}/api/chat`, { method: 'POST', signal: AbortSignal.timeout(options.timeout ?? 60000), body: JSON.stringify({ model, stream: false, think: false, format: q.format, options: { temperature: 0, num_ctx: 4096, num_predict: 60 + 70 * controls.length }, messages: [{ role: 'system', content: q.system }, { role: 'user', content: q.prompt }] }) });
  if (!r.ok) throw new Error(`The local model answered with an error (${r.status}).`); let answer; try { answer = JSON.parse((await r.json()).message.content); } catch { throw new Error('The local model gave an answer that could not be read.'); } return accept(answer, controls, options);
}
