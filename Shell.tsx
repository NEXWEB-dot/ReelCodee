"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";

/** Header, ambient glow, scroll state and magnetic buttons shared by every page. */
export default function Shell({ children, showHow = false }: { children: React.ReactNode; showHow?: boolean }) {
  const bgRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const onScroll = () => topRef.current?.classList.toggle("scrolled", window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const cleanups: Array<() => void> = [() => window.removeEventListener("scroll", onScroll)];

    if (fine && !reduced) {
      let raf = 0;
      const move = (e: PointerEvent) => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          bgRef.current?.style.setProperty("--gx", e.pageX + "px");
          bgRef.current?.style.setProperty("--gy", e.pageY + "px");
          const nx = (e.clientX / innerWidth - 0.5) * 2, ny = (e.clientY / innerHeight - 0.5) * 2;
          const reels = document.getElementById("home-reels");
          reels?.style.setProperty("--mx", nx.toFixed(3));
          reels?.style.setProperty("--my", ny.toFixed(3));
        });
      };
      document.addEventListener("pointermove", move);
      cleanups.push(() => document.removeEventListener("pointermove", move));

      const magnet = (e: PointerEvent) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-magnetic]");
        if (!el || (el as HTMLButtonElement).disabled) return;
        const b = el.getBoundingClientRect();
        el.style.translate = `${((e.clientX - (b.left + b.width / 2)) * 0.22).toFixed(1)}px ${((e.clientY - (b.top + b.height / 2)) * 0.3).toFixed(1)}px`;
      };
      const unmagnet = (e: PointerEvent) => {
        (e.target as HTMLElement).closest<HTMLElement>("[data-magnetic]")?.style.setProperty("translate", "0 0");
      };
      document.addEventListener("pointermove", magnet);
      document.addEventListener("pointerout", unmagnet);
      cleanups.push(() => { document.removeEventListener("pointermove", magnet); document.removeEventListener("pointerout", unmagnet); });
    }
    return () => cleanups.forEach((c) => c());
  }, []);

  return (
    <>
      <div className="bg" ref={bgRef} aria-hidden="true" />
      <div className="wrap">
        <header className="top" ref={topRef}>
          <Link className="logo" href="/"><i />Reelcode</Link>
          <nav className="nav">
            {showHow && (
              <button className="link" type="button" onClick={() => document.getElementById("how")?.scrollIntoView({ behavior: "smooth" })}>
                How it works
              </button>
            )}
            <Link className="btn small" href="/create" data-magnetic>Create video</Link>
          </nav>
        </header>
        {children}
      </div>
    </>
  );
}
