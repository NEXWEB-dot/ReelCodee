"use client";
import { useEffect, useRef } from "react";

const REELS = [
  { id: "a", name: "Hook", video: "/media/reel1.mp4" },
  { id: "b", name: "Reveal", video: "/media/reel2.mp4" },
  { id: "c", name: "Mechanism", video: "/media/reel3.mp4" },
];

export default function HomeReels() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    ref.current?.querySelectorAll("video").forEach((v) => v.play().catch(() => {}));
  }, []);
  return (
    <div className="reels" id="home-reels" ref={ref}>
      {REELS.map((s, i) => (
        <div className="reel" key={s.id} style={{ ["--i" as string]: i }}>
          <div className="float">
            <div className="frame">
              <video src={s.video} muted loop playsInline autoPlay preload="metadata" />
              <span className="live">Preview</span>
              <span className="tag">{s.name}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
