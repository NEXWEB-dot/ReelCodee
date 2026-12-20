/**
 * Provider chain: Gemini -> any OpenAI-compatible API (Groq by default) -> Cloudflare Workers AI -> caller's offline fallback.
 * A provider that fails is skipped for a short time, so a dead one costs the first visitor a wait and nobody after.
 */
export type AIResult = { data: unknown; provider: string };
export class NoProvider extends Error { constructor() { super("no-provider"); } }

const env = (k: string) => process.env[k] || "";
const TIMEOUT = 20_000;
const down = new Map<string, number>();
const isDown = (p: string) => (down.get(p) ?? 0) > Date.now();
const markDown = (p: string, ms = 60_000) => down.set(p, Date.now() + ms);

const parse = (text: string) => JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, ""));

async function gemini(system: string, user: string, temperature: number) {
  const base = env("GEMINI_BASE_URL") || "https://generativelanguage.googleapis.com/v1beta";
  const model = env("GEMINI_MODEL") || "gemini-flash-lite-latest";
  const res = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { temperature, responseMimeType: "application/json", maxOutputTokens: 8192 },
    }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`gemini-${res.status}`);
  const d = await res.json();
  const text = d?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
  if (!text) throw new Error("gemini-empty");
  return parse(text);
}

/** Any OpenAI-compatible chat API. Defaults to Groq. Works with OpenRouter, Together, etc. by changing the three FALLBACK_ variables. */
async function openaiCompatible(system: string, user: string, temperature: number) {
  const base = (env("FALLBACK_BASE_URL") || "https://api.groq.com/openai/v1").replace(/\/$/, "");
  const model = env("FALLBACK_MODEL") || "openai/gpt-oss-120b";
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env("FALLBACK_API_KEY")}` },
    body: JSON.stringify({
      model, temperature, max_tokens: 6000,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system + "\nReturn a single JSON object and nothing else." }, { role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`fallback-${res.status}`);
  const d = await res.json();
  const text = d?.choices?.[0]?.message?.content;
  if (!text) throw new Error("fallback-empty");
  return parse(text);
}

/** Cloudflare Workers AI through the AI binding. No extra key. Only exists when deployed on Cloudflare with the binding. */
async function workersAI(system: string, user: string, temperature: number) {
  let binding: { run: (model: string, input: unknown) => Promise<unknown> } | undefined;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    binding = (getCloudflareContext().env as { AI?: typeof binding }).AI;
  } catch { /* not running on Cloudflare */ }
  if (!binding) throw new NoProvider();
  const model = env("WORKERS_AI_MODEL") || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const out = (await Promise.race([
    binding.run(model, { messages: [{ role: "system", content: system + "\nReturn a single JSON object and nothing else." }, { role: "user", content: user }], temperature, max_tokens: 4096, response_format: { type: "json_object" } }),
    new Promise((_, rej) => setTimeout(() => rej(new Error("workers-ai-timeout")), TIMEOUT)),
  ])) as { response?: unknown; choices?: { message?: { content?: string } }[] };
  const r = out?.response;
  if (r && typeof r === "object") return r; // already parsed JSON
  const text = (typeof r === "string" ? r : out?.choices?.[0]?.message?.content) ?? "";
  if (!text) throw new Error("workers-ai-empty");
  return parse(text);
}

type Provider = { name: string; enabled: () => boolean; run: typeof gemini };
const PROVIDERS: Provider[] = [
  { name: "gemini", enabled: () => !!env("GEMINI_API_KEY"), run: gemini },
  { name: "fallback", enabled: () => !!env("FALLBACK_API_KEY"), run: openaiCompatible },
  { name: "workers-ai", enabled: () => true, run: workersAI },
];

/** True when at least one provider has credentials. Workers AI is only discovered when tried. */
export const anyKey = () => PROVIDERS.some((p) => p.name !== "workers-ai" && p.enabled());

export async function generateJSON(system: string, user: string, temperature = 0.8): Promise<AIResult> {
  let tried = 0;
  for (const p of PROVIDERS) {
    if (!p.enabled() || isDown(p.name)) continue;
    try {
      const data = await p.run(system, user, temperature);
      return { data, provider: p.name };
    } catch (e) {
      if (e instanceof NoProvider) continue;
      tried++; markDown(p.name, e instanceof SyntaxError ? 15_000 : 60_000);
      console.warn(`[ai] ${p.name} failed: ${(e as Error).message}`);
    }
  }
  if (!tried && !anyKey()) throw new NoProvider();
  throw new Error("all-providers-failed");
}

/** Tiny in-memory limiter so one visitor cannot burn the free quota. Use a shared store in production. */
const hits = new Map<string, number[]>();
export function limited(ip: string, max = 8, windowMs = 60_000) {
  const now = Date.now(); const arr = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}
