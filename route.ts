import { NextResponse } from "next/server";
import { MAX_SCRIPT_CHARS, localFilm, sanitizeFilm } from "@/lib/film";
import { NoProvider, generateJSON, limited } from "@/lib/ai";
import { FILM_SYSTEM } from "@/lib/prompts";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  let body: { script?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Send a JSON body." }, { status: 400 }); }
  const script = typeof body.script === "string" ? body.script.trim() : "";
  if (script.split(/\s+/).filter(Boolean).length < 6) return NextResponse.json({ error: "Write a longer script first." }, { status: 400 });
  if (script.length > MAX_SCRIPT_CHARS) return NextResponse.json({ error: `Scripts can be up to ${MAX_SCRIPT_CHARS} characters.` }, { status: 413 });

  try {
    const { data, provider } = await generateJSON(FILM_SYSTEM, `Narration:\n${script}`, 0.7);
    return NextResponse.json({ film: sanitizeFilm(data, script), source: "ai", provider });
  } catch (e) {
    if (e instanceof NoProvider) return NextResponse.json({ film: localFilm(script), source: "local" });
    return NextResponse.json({ film: localFilm(script), source: "local", note: "The AI could not answer, so the shots were planned offline." });
  }
}
