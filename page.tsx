import Link from "next/link";
import Shell from "@/components/Shell";
import HomeReels from "@/components/HomeReels";

const BEATS = ["Hook", "The rule", "The skeptic", "The action", "The consequence", "The pivot", "The mechanism", "The button"];
const WORDS = ["Turn", "viral", "ideas", "into", "your", "content."];

export default function Home() {
  const marquee = [...BEATS, ...BEATS];
  return (
    <Shell showHow>
      <main>
        <section className="hero">
          <p className="eyebrow rise"><span className="dot" />AI video from code</p>
          <h1 aria-label="Turn viral ideas into your content.">
            {WORDS.map((w, i) => (
              <span key={w} className={"w" + (w === "your" ? " accent" : "")} style={{ ["--i" as string]: i }} aria-hidden="true">{w}</span>
            ))}
          </h1>
          <p className="lede rise" style={{ ["--d" as string]: ".65s" }}>
            Drop in one line. Reelcode writes the story, directs flat ink stickmen in a painted 3D world, and plays it right in your browser.
          </p>
          <div className="cta rise" style={{ ["--d" as string]: ".8s" }}>
            <Link className="btn lg" href="/create" data-magnetic>Create video <span className="arr" aria-hidden="true">→</span></Link>
            <span className="cta-note">No editing timeline. Just your idea.</span>
          </div>
          <HomeReels />
        </section>

        <div className="marquee" aria-hidden="true">
          <div className="track">{marquee.map((s, i) => <span key={i}>{s}</span>)}</div>
        </div>

        <section className="how" id="how">
          <h2>From idea to video in three steps</h2>
          <div className="how-grid">
            <div className="how-item"><b>01</b><h3>Drop in an idea</h3><p>One line is enough. Or paste a script you already wrote.</p></div>
            <div className="how-item"><b>02</b><h3>Get a story</h3><p>A hook, a twist and a clever explanation, in about a minute of narration. Edit every line.</p></div>
            <div className="how-item"><b>03</b><h3>Watch it play</h3><p>Characters, sets, lighting and camera are built in code and rendered live in your browser.</p></div>
          </div>
          <div className="cta"><Link className="btn lg" href="/create" data-magnetic>Create video <span className="arr" aria-hidden="true">→</span></Link></div>
        </section>
        <footer className="foot">Reelcode · Drop an idea, get a video.</footer>
      </main>
    </Shell>
  );
}
