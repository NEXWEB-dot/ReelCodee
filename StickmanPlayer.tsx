"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Film } from "@/lib/film";
import { Engine } from "@/engine/engine";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function StickmanPlayer({ film, onReady }: { film: Film; onReady?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<Engine | null>(null);
  const raf = useRef(0);
  const frameRef = useRef(0);
  const playRef = useRef(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const voiceRef = useRef(true);
  const lastShot = useRef(-1);
  const [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState(0);
  const [total, setTotal] = useState(1);
  const [err, setErr] = useState("");
  const [voice, setVoice] = useState(true);
  const [label, setLabel] = useState(false);
  const [recording, setRecording] = useState(false);

  const show = useCallback((f: number) => {
    const e = engRef.current; if (!e) return;
    frameRef.current = f; e.renderFrame(f); setFrame(f);
  }, []);

  const speak = useCallback((text: string) => {
    if (typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = 1.12; u.pitch = 0.95; speechSynthesis.speak(u);
  }, []);

  const stop = useCallback(() => {
    playRef.current = false; setPlaying(false); cancelAnimationFrame(raf.current);
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }, []);

  const play = useCallback((from?: number) => {
    const e = engRef.current; if (!e) return;
    let start = from ?? frameRef.current; if (start >= e.total - 1) start = 0;
    const t0 = performance.now(); playRef.current = true; setPlaying(true); lastShot.current = -1;
    const tick = () => {
      if (!playRef.current) return;
      const f = Math.min(e.total - 1, start + Math.floor(((performance.now() - t0) * e.fps) / 1000));
      if (f !== frameRef.current) {
        show(f);
        const si = e.shotIndexAt(Math.min(f, e.total - 19));
        if (si !== lastShot.current && f < e.total - 18) { lastShot.current = si; if (voiceRef.current && !recRef.current) speak(e.film!.shots[si].text); }
      }
      if (f >= e.total - 1) {
        stop();
        if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [show, speak, stop]);

  useEffect(() => {
    let eng: Engine | null = null;
    try {
      eng = new Engine(canvasRef.current!, 720, 1280); eng.load(film); engRef.current = eng; setTotal(eng.total); setErr("");
      if (location.search.includes("debug")) (window as unknown as { __engine: Engine }).__engine = eng;
      show(0); onReady?.();
    } catch (e) { console.error(e); setErr("This browser could not start 3D graphics (WebGL). Try Chrome, Edge or Firefox on a computer."); }
    return () => { stop(); eng?.dispose(); engRef.current = null; };
  }, [film, onReady, show, stop]);

  useEffect(() => { voiceRef.current = voice; if (!voice && typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }, [voice]);

  const record = () => {
    const e = engRef.current; if (!e || recording) return;
    if (typeof MediaRecorder === "undefined") { setErr("Recording is not supported in this browser."); return; }
    stop(); const stream = e.out.captureStream(30);
    const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 }); const chunks: Blob[] = [];
    rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    rec.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks, { type: "video/webm" })); const a = document.createElement("a");
      a.href = url; a.download = `${film.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "video"}.webm`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      recRef.current = null; setRecording(false);
    };
    recRef.current = rec; setRecording(true); rec.start(); play(0);
  };

  const dl = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(film, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "film.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="sp">
      <div className="sp-stage">
        <canvas ref={canvasRef} className="sp-canvas" aria-label="Video preview" />
        {label && engRef.current && <span className="sp-label">{engRef.current.describe(frame)}</span>}
        {err && <p className="sp-err" role="alert">{err}</p>}
      </div>
      <div className="sp-bar">
        <button className="sp-btn" type="button" onClick={() => (playing ? stop() : play())} aria-label={playing ? "Pause" : "Play"}>{playing ? "❚❚" : "▶"}</button>
        <input className="sp-range" type="range" min={0} max={Math.max(1, total - 1)} value={frame} aria-label="Timeline"
          onChange={(e) => { stop(); show(Number(e.target.value)); }} />
        <span className="sp-time">{fmt(frame / 30)} / {fmt(total / 30)}</span>
      </div>
      <div className="sp-opts">
        <label><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Browser voice</label>
        <label><input type="checkbox" checked={label} onChange={(e) => setLabel(e.target.checked)} /> Shot labels</label>
        <button className="chip" type="button" onClick={record} disabled={recording}>{recording ? "Recording…" : "Download video (WebM)"}</button>
        <button className="chip" type="button" onClick={dl}>film.json</button>
      </div>
    </div>
  );
}
