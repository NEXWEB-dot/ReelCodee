"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_SCRIPT, localFilm, MAX_IDEA_CHARS, MAX_SCRIPT_CHARS, wordsOf, type Film, type ScriptBeat } from "@/lib/film";

const StickmanPlayer = dynamic(() => import("./StickmanPlayer"), { ssr: false });
type Phase = "idle" | "working" | "ready";
const STEPS = ["Reading your script", "Casting the characters", "Directing the shots", "Building the world"];
const STYLES = [
  { id: "ink", name: "Ink stickmen, painted 3D", blurb: "Flat inked heads in lit, painted 3D sets.", img: "/styles/ink.jpg", soon: false },
  { id: "blocky", name: "Blocky game avatar", blurb: "Chunky game-world characters with big captions.", img: "/styles/blocky.jpg", soon: true },
  { id: "cozy", name: "Cozy 3D scene", blurb: "Warm stylised rooms and soft light.", img: "/styles/cozy.jpg", soon: true },
  { id: "silhouette", name: "Night silhouette", blurb: "Dark flat figures against a glowing city.", img: "/styles/silhouette.jpg", soon: true },
  { id: "doodle", name: "Bright doodle", blurb: "Clean stick figures in bright flat rooms.", img: "/styles/doodle.jpg", soon: true },
  { id: "cinematic", name: "Cinematic explainer", blurb: "Quiet editorial scenes with a title and a clock.", img: "/styles/cinematic.jpg", soon: true },
];
const IDEAS = [
  "A bank hires a burglar every year",
  "Why airport floors are never shiny",
  "The tunnel that ended inside a bakery",
];

export default function CreateFlow() {
  const [mode, setMode] = useState<"idea" | "script">("idea");
  const [idea, setIdea] = useState("");
  const [script, setScript] = useState("");
  const [beats, setBeats] = useState<ScriptBeat[]>([]);
  const [title, setTitle] = useState("");
  const [notice, setNotice] = useState("");
  const [writing, setWriting] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);
  const [film, setFilm] = useState<Film | null>(null);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState(0);
  const [pill, setPill] = useState({ x: 0, w: 0 });
  const abort = useRef<AbortController | null>(null);
  const tabI = useRef<HTMLButtonElement>(null), tabS = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null), renderRef = useRef<HTMLDivElement>(null);

  const words = script.trim() ? wordsOf(script).length : 0;
  const secs = Math.round(words / 2.7);
  const stepNo = phase === "idle" ? 2 : 3;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const go = (el: HTMLElement | null, block: ScrollLogicalPosition = "start") => el?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block });

  useEffect(() => {
    const el = mode === "idea" ? tabI.current : tabS.current;
    if (el) setPill({ x: el.offsetLeft - 4, w: el.offsetWidth });
  }, [mode]);
  useEffect(() => () => abort.current?.abort(), []);

  // Static copy (no server): plan everything in the browser so the demo still works.
  const offline = (url: string, body: unknown) => url.endsWith("/script")
    ? { ...DEMO_SCRIPT, source: "demo", note: "This copy runs without a server, so a sample script is shown. The live site writes scripts from your idea with AI." }
    : { film: localFilm((body as { script: string }).script), source: "local", note: "This copy runs without a server, so the shots were planned in your browser with simple rules. The live site directs with AI." };
  const post = async (url: string, body: unknown, signal: AbortSignal) => {
    let res: Response;
    try { res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal }); }
    catch (e) { if ((e as Error).name === "AbortError") throw e; return offline(url, body); }
    const data = await res.json().catch(() => null);
    if (!data || (!res.ok && !data.error)) return offline(url, body);
    if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
    return data;
  };

  const writeScript = async () => {
    if (!idea.trim() || writing) return;
    abort.current?.abort(); const ac = new AbortController(); abort.current = ac;
    setWriting(true); setError(""); setNotice("");
    try {
      const d = await post("/api/script", { idea }, ac.signal);
      setScript(d.script); setBeats(d.beats ?? []); setTitle(d.title ?? ""); setFlash((n) => n + 1);
      setNotice(d.source === "demo" ? (d.note ?? "No AI key is set on this server, so this is a sample script about a different idea. Add GEMINI_API_KEY to write scripts from your own ideas.") : d.provider && d.provider !== "gemini" ? `Gemini was busy, so a backup model (${d.provider}) wrote this.` : "");
    } catch (e) { if ((e as Error).name !== "AbortError") setError((e as Error).message); }
    finally { setWriting(false); }
  };
  const demoScript = () => { setScript(DEMO_SCRIPT.script); setBeats(DEMO_SCRIPT.beats); setTitle(DEMO_SCRIPT.title); setNotice(""); setFlash((n) => n + 1); };

  const create = useCallback(async () => {
    if (words < 6 || phase === "working") return;
    abort.current?.abort(); const ac = new AbortController(); abort.current = ac;
    setPhase("working"); setError(""); setFilm(null); setStep(0);
    setTimeout(() => go(renderRef.current, "nearest"), 60);
    const tick = setInterval(() => setStep((s) => Math.min(s + 1, 2)), 700);
    try {
      const d = await post("/api/film", { script }, ac.signal);
      clearInterval(tick); setStep(3);
      if (d.note) setNotice(d.note); else if (d.source === "local") setNotice("No AI key is set on this server, so the shots were planned offline with simple rules. Add GEMINI_API_KEY for AI directing.");
      else if (d.provider && d.provider !== "gemini") setNotice(`Gemini was busy, so a backup model (${d.provider}) directed this.`);
      else setNotice("");
      setFilm({ ...d.film, title: title || d.film.title }); setStep(4); setPhase("ready");
    } catch (e) {
      clearInterval(tick);
      if ((e as Error).name !== "AbortError") { setError((e as Error).message); setPhase("idle"); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script, words, phase, title]);

  const hint = !words ? "Add a script to see the length" : secs < 45 ? `${words} words · about ${secs}s · a little short, aim for 145–170 words`
    : secs <= 62 ? `${words} words · about ${secs}s · good length` : `${words} words · about ${secs}s · long, trim to stay under a minute`;

  return (
    <main>
      <div className="page-head">
        <h2>Make a story short</h2>
        <p>Drop in an idea or a script. Reelcode directs it as flat ink stickmen in a painted 3D world and plays it in your browser.</p>
        <ol className="stepper" aria-label="Progress">
          {["Style", "Script", "Video"].map((l, i) => { const n = i + 1; return <li key={l} className={n === stepNo ? "on" : n < stepNo ? "done" : ""}><b>{n < stepNo ? "\u2713" : n}</b><span>{l}</span></li>; })}
        </ol>
      </div>

      <div className="step-label">Style</div>
      <div className="styles" role="group" aria-label="Video styles">
        {STYLES.map((st, i) => (
          <button key={st.id} type="button" className="style-card" style={{ ["--i" as string]: i }}
            aria-pressed={!st.soon} disabled={st.soon} aria-label={st.soon ? `${st.name}, coming soon` : `${st.name}, selected`}>
            <div className="thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={st.img} alt="" loading="lazy" />
              <span className={st.soon ? "soon" : "pick on"}>{st.soon ? "Coming soon" : "Selected"}</span>
            </div>
            <div className="meta"><h3>{st.name}</h3><p>{st.blurb}</p></div>
          </button>
        ))}
      </div>

      <section ref={panelRef}>
        <div className="step-label">Your story</div>
        <div className="script-panel one-col">
          <div className="editor">
            <div className="seg" role="tablist" aria-label="Script source">
              <span className="pill" style={{ width: pill.w, transform: `translateX(${pill.x}px)` }} />
              <button ref={tabI} role="tab" aria-selected={mode === "idea"} onClick={() => setMode("idea")}>Start from an idea</button>
              <button ref={tabS} role="tab" aria-selected={mode === "script"} onClick={() => setMode("script")}>I have a script</button>
            </div>

            {mode === "idea" && (
              <div className="idea-row">
                <input id="idea" className="field" type="text" maxLength={MAX_IDEA_CHARS} value={idea} placeholder="One line. For example: a bank that hires burglars"
                  aria-label="Your idea" onChange={(e) => setIdea(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") writeScript(); }} />
                <button className="btn" type="button" onClick={writeScript} disabled={!idea.trim() || writing} data-magnetic>{writing ? "Writing…" : "Write script"} <span className="arr" aria-hidden="true">→</span></button>
              </div>
            )}
            {mode === "idea" && <div className="chips">{IDEAS.map((i) => <button key={i} type="button" className="chip" onClick={() => setIdea(i)}>{i}</button>)}</div>}

            {beats.length > 0 && (
              <ol className="beats" aria-label="Story beats">
                {beats.map((b, i) => <li key={i}><b>{b.beat}</b><span>{b.text}</span></li>)}
              </ol>
            )}

            <textarea key={flash} id="script" className={flash ? "flash" : ""} aria-label="Video script" value={script} maxLength={MAX_SCRIPT_CHARS}
              placeholder={mode === "idea" ? "Your script appears here. You can edit it before creating the video." : "Paste your narration. One idea per line works best. Aim for 145–170 words."}
              onChange={(e) => { setScript(e.target.value); if (beats.length) setBeats([]); }}
              onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); create(); } }} />
            <div className="chips">
              <button type="button" className="chip" onClick={demoScript}>Use a demo script</button>
              <button type="button" className="chip" onClick={() => { setScript(""); setBeats([]); }}>Clear</button>
            </div>
            <div className="meter" aria-hidden="true"><i style={{ width: Math.min(100, (secs / 62) * 100) + "%" }} /></div>
            <div className="editor-foot">
              <span className={"count" + (secs >= 45 && secs <= 62 ? " ok" : "")} aria-live="polite">{hint}</span>
              <div className="actions">
                <button className="btn" type="button" onClick={create} disabled={words < 6 || phase === "working"} data-magnetic>
                  {phase === "working" ? "Creating…" : "Create video"} <span className="arr" aria-hidden="true">→</span>
                </button>
              </div>
            </div>
            {notice && <p className="note-line" role="status">{notice}</p>}
            {error && <p className="err" role="alert">{error}</p>}
            <p className="tip">Tip: press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to create.</p>
          </div>
        </div>

        {phase !== "idle" && (
          <div className="render sp-render" ref={renderRef}>
            <div>
              <h3>{phase === "ready" ? "Your video is ready" : "Creating your video"}</h3>
              <div className={"bar" + (phase === "working" ? " run" : "")} aria-hidden="true"><i style={{ width: (Math.min(step, 4) / 4) * 100 + "%" }} /></div>
              <ul className="steps">{STEPS.map((l, i) => <li key={l} className={i < step || phase === "ready" ? "done" : i === step ? "on" : ""}>{l}</li>)}</ul>
              {film && (
                <>
                  <p className="note">{film.shots.length} shots · {Object.keys(film.cast).length} characters · 1080×1920 look, previewed at 720p. Voice is your browser&rsquo;s voice and timing is estimated, not synced to a recording.</p>
                  <div className="cast">{Object.entries(film.cast).map(([id, c]) => <span key={id} className="cast-chip"><i style={{ background: c.color }} />{c.name}</span>)}</div>
                  <div className="actions">
                    <button className="btn ghost" type="button" onClick={() => { setPhase("idle"); go(panelRef.current); }}>Edit script</button>
                  </div>
                </>
              )}
            </div>
            <div>{film ? <StickmanPlayer film={film} /> : <div className="sp-skel" aria-hidden="true" />}</div>
          </div>
        )}
      </section>
    </main>
  );
}
