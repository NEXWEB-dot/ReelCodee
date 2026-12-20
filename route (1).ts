import { NextResponse } from "next/server";
import { DEMO_SCRIPT, MAX_IDEA_CHARS, type ScriptResult } from "@/lib/film";
import { NoProvider, generateJSON, limited } from "@/lib/ai";
import { SCRIPT_SYSTEM } from "@/lib/prompts";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  let body: { idea?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Send a JSON body." }, { status: 400 }); }
  const idea = typeof body.idea === "string" ? body.idea.trim() : "";
  if (!idea) return NextResponse.json({ error: "Write your idea first." }, { status: 400 });
  if (idea.length > MAX_IDEA_CHARS) return NextResponse.json({ error: `Keep the idea under ${MAX_IDEA_CHARS} characters.` }, { status: 413 });

  try {
    const { data, provider } = await generateJSON(SCRIPT_SYSTEM, `Idea: ${idea}`);
    const raw = data as { title?: unknown; beats?: { beat?: unknown; text?: unknown }[] };
    const beats = (Array.isArray(raw.beats) ? raw.beats : [])
      .map((b) => ({ beat: String(b.beat ?? "").slice(0, 20), text: String(b.text ?? "").trim().slice(0, 400) }))
      .filter((b) => b.text).slice(0, 14);
    if (beats.length < 4) throw new Error("bad-shape");
    const out: ScriptResult = { title: String(raw.title ?? "Untitled short").slice(0, 80), beats, script: beats.map((b) => b.text).join("\n") };
    return NextResponse.json({ ...out, source: "ai", provider });
  } catch (e) {
    if (e instanceof NoProvider) return NextResponse.json({ ...DEMO_SCRIPT, source: "demo" });
    return NextResponse.json({ ...DEMO_SCRIPT, source: "demo", note: "The AI could not answer, so a sample script is shown." });
  }
}
