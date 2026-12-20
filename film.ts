/**
 * Film schema shared by the AI routes (server) and the engine (browser).
 * The model never writes 3D coordinates. It names sets, poses, faces and camera moves
 * from the fixed vocabularies below, and the engine does the staging.
 */

export const SETS = ["vault", "cell", "control", "street", "space"] as const;
export const LIGHTING = [
  "day-interior-window", "night-cell-moon", "vault-gold", "red-alert",
  "control-room-blue", "exterior-sunny", "space-sun", "fluorescent",
] as const;
export const SIZES = ["closeup", "medium", "wide", "insert", "macro"] as const;
export const MOVES = [
  "pushIn", "pullOut", "arcLeft", "arcRight", "craneUp", "craneDown",
  "trackWith", "handheld", "snapZoom", "whipPan", "revealPullback",
] as const;
export const TRANSITIONS = ["cut", "dissolve", "flashCut", "whipPan"] as const;
export const POSES = [
  "stand", "hip", "crossed", "point", "shrug", "wave", "facepalm", "shout", "lean",
  "sit", "carry", "phone", "dig", "sneak", "walk", "jump", "float",
] as const;
export const FACE_NAMES = [
  "neutral", "smug", "happy", "shock", "angry", "worried", "skeptic", "sleepy", "side", "shout", "grin", "grimace",
] as const;
export const MOUTHS = [
  "line", "smirk", "o", "shout", "grin", "grimace", "talk", // "talk" = lip-flap from the words
] as const;
export const PROPS = ["bag", "shovel", "lunchbox", "cash", "toilet", "button", "hole", "crate", "plant", "tv", "gold"] as const;
export const FX = ["dust", "sparks", "leaves", "money", "glints", "smoke"] as const;
export const BODIES = ["bean", "capsule", "egg", "tall"] as const;
export const HAIRS = ["tuft", "side-part", "bun", "buzz", "none"] as const;
export const HATS = ["none", "police", "cap", "beanie", "hardhat", "crown"] as const;
export const EXTRAS = ["nametag", "tie", "headset", "glasses", "sunglasses", "mustache", "stubble", "badge", "belt"] as const;
export const OUTFIT_COLORS = [
  "#f28a2e", "#f5c518", "#d9342b", "#7d4fc9", "#2fb5a6", "#2f5fd0", "#9aa0a8", "#6b4a2e", "#ef8fb3", "#4caf50", "#ffffff",
] as const;

type Pick<T extends readonly string[]> = T[number];

export type CastMember = {
  name: string;
  body: Pick<typeof BODIES>;
  color: string;
  hair: Pick<typeof HAIRS>;
  hairColor: string;
  hat: Pick<typeof HATS>;
  extras: Pick<typeof EXTRAS>[];
};
export type ActorCue = {
  id: string;
  x: number;
  z: number;
  poses: { at: number; pose: Pick<typeof POSES> }[];
  faces: { at: number; face: Pick<typeof FACE_NAMES>; mouth?: Pick<typeof MOUTHS> }[];
};
export type PropCue = { type: Pick<typeof PROPS>; x: number; z: number };
export type Shot = {
  text: string;
  set: Pick<typeof SETS>;
  lighting: Pick<typeof LIGHTING>;
  size: Pick<typeof SIZES>;
  move: Pick<typeof MOVES>;
  transition: Pick<typeof TRANSITIONS>;
  speaker?: string;
  actors: ActorCue[];
  props: PropCue[];
  fx: Pick<typeof FX>[];
  emph: string[];
  /** optional mid-shot lighting change, for example an alarm */
  lightingAt?: { at: number; preset: Pick<typeof LIGHTING> };
};
export type Film = { title: string; cast: Record<string, CastMember>; shots: Shot[] };

export type ScriptBeat = { beat: string; text: string };
export type ScriptResult = { title: string; beats: ScriptBeat[]; script: string };

export const FPS = 30;
export const WORD_SECONDS = 0.37; // about 2.7 words per second
export const MAX_SCRIPT_CHARS = 2500;
export const MAX_IDEA_CHARS = 300;

export const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean);
export const shotSeconds = (text: string) => Math.min(3.6, Math.max(1.2, wordsOf(text).length * WORD_SECONDS + 0.12));
export const shotFrames = (text: string) => Math.round(shotSeconds(text) * FPS);

/* ---------------- helpers ---------------- */

const oneOf = <T extends readonly string[]>(list: T, v: unknown, fallback: T[number]): T[number] =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T[number]) : fallback;
const num = (v: unknown, a: number, b: number, d: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : d;
  return Math.min(b, Math.max(a, n));
};
const hex = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d);
const cleanId = (s: unknown, i: number) =>
  (typeof s === "string" ? s.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) : "") || `c${i}`;

export const DEFAULT_CAST: Record<string, CastMember> = {
  dot: { name: "DOT", body: "bean", color: "#f5c518", hair: "tuft", hairColor: "#a4592a", hat: "none", extras: ["nametag"] },
  rusk: { name: "RUSK", body: "tall", color: "#2fb5a6", hair: "none", hairColor: "#222222", hat: "police", extras: ["glasses", "mustache", "badge", "belt"] },
};

/* ---------------- sanitiser ---------------- */

/** Turns whatever the model returned into a Film the engine can always play. */
export function sanitizeFilm(raw: unknown, narration: string): Film {
  try {
    const r = raw as { title?: unknown; cast?: Record<string, Partial<CastMember>>; shots?: unknown[] };
    if (!r || typeof r !== "object" || !Array.isArray(r.shots) || r.shots.length < 3) return localFilm(narration);

    const cast: Record<string, CastMember> = {};
    const entries = Object.entries(r.cast && typeof r.cast === "object" ? r.cast : {}).slice(0, 5);
    entries.forEach(([k, c], i) => {
      const id = cleanId(k, i);
      cast[id] = {
        name: String(c?.name ?? id).toUpperCase().slice(0, 10),
        body: oneOf(BODIES, c?.body, "bean"),
        color: (OUTFIT_COLORS as readonly string[]).includes(String(c?.color).toLowerCase()) ? String(c?.color).toLowerCase() : hex(c?.color, "#f5c518"),
        hair: oneOf(HAIRS, c?.hair, "tuft"),
        hairColor: hex(c?.hairColor, "#a4592a"),
        hat: oneOf(HATS, c?.hat, "none"),
        extras: Array.isArray(c?.extras) ? (c!.extras as unknown[]).map((e) => oneOf(EXTRAS, e, "badge")).filter((e, j, a) => a.indexOf(e) === j).slice(0, 4) : [],
      };
    });
    if (!Object.keys(cast).length) Object.assign(cast, DEFAULT_CAST);
    // never two characters in the same outfit colour
    const used = new Set<string>();
    for (const c of Object.values(cast)) {
      if (used.has(c.color)) c.color = (OUTFIT_COLORS as readonly string[]).find((x) => !used.has(x)) ?? c.color;
      used.add(c.color);
    }
    const ids = Object.keys(cast);

    const shots: Shot[] = [];
    for (const s of r.shots.slice(0, 90) as Record<string, unknown>[]) {
      const text = typeof s?.text === "string" ? s.text.trim().replace(/\s+/g, " ").slice(0, 200) : "";
      if (!text) continue;
      const rawActors = Array.isArray(s.actors) ? (s.actors as Record<string, unknown>[]) : [];
      const actors: ActorCue[] = rawActors
        .map((a, i) => {
          const id = cleanId(a?.id, i);
          if (!cast[id]) return null;
          const poses = (Array.isArray(a.poses) ? a.poses : a.pose ? [{ at: 0, pose: a.pose }] : []) as { at?: unknown; pose?: unknown }[];
          const faces = (Array.isArray(a.faces) ? a.faces : a.face ? [{ at: 0, face: a.face }] : []) as { at?: unknown; face?: unknown; mouth?: unknown }[];
          return {
            id,
            x: num(a.x, -1.1, 1.1, i === 0 ? -0.4 : 0.4),
            z: num(a.z, -1.2, 0.6, -0.25 * i),
            poses: (poses.length ? poses : [{ at: 0, pose: "stand" }]).slice(0, 4).map((p) => ({ at: num(p.at, 0, 3.5, 0), pose: oneOf(POSES, p.pose, "stand") })),
            faces: (faces.length ? faces : [{ at: 0, face: "neutral" }]).slice(0, 5).map((f) => ({
              at: num(f.at, 0, 3.5, 0),
              face: oneOf(FACE_NAMES, f.face, "neutral"),
              mouth: f.mouth ? oneOf(MOUTHS, f.mouth, "line") : undefined,
            })),
          } as ActorCue;
        })
        .filter(Boolean)
        .slice(0, 3) as ActorCue[];
      const props: PropCue[] = (Array.isArray(s.props) ? (s.props as Record<string, unknown>[]) : [])
        .slice(0, 3)
        .map((p, i) => ({ type: oneOf(PROPS, p?.type, "crate"), x: num(p?.x, -1.4, 1.4, 0.9 - i), z: num(p?.z, -1.2, 0.4, -0.3) }));
      const lightingAt = s.lightingAt as { at?: unknown; preset?: unknown } | undefined;
      shots.push({
        text,
        set: oneOf(SETS, s.set, "vault"),
        lighting: oneOf(LIGHTING, s.lighting, "fluorescent"),
        size: oneOf(SIZES, s.size, "medium"),
        move: oneOf(MOVES, s.move, "pushIn"),
        transition: oneOf(TRANSITIONS, s.transition, "cut"),
        speaker: typeof s.speaker === "string" && cast[cleanId(s.speaker, 0)] ? cleanId(s.speaker, 0) : undefined,
        actors: actors.length ? actors : [{ id: ids[0], x: 0, z: 0, poses: [{ at: 0, pose: "stand" }], faces: [{ at: 0, face: "neutral" }] }],
        props,
        fx: (Array.isArray(s.fx) ? s.fx : []).map((f) => oneOf(FX, f, "dust")).slice(0, 3),
        emph: (Array.isArray(s.emph) ? s.emph : []).filter((e): e is string => typeof e === "string").slice(0, 2),
        lightingAt: lightingAt && lightingAt.preset ? { at: num(lightingAt.at, 0, 3.5, 1), preset: oneOf(LIGHTING, lightingAt.preset, "red-alert") } : undefined,
      });
    }
    if (shots.length < 3) return localFilm(narration);
    return { title: typeof r.title === "string" ? r.title.slice(0, 80) : "Untitled short", cast, shots: splitLongShots(shots) };
  } catch {
    return localFilm(narration);
  }
}

/** The rhythm rule: no shot longer than about 3.5 s, so long clauses are cut in two with a new angle. */
function splitLongShots(shots: Shot[]): Shot[] {
  const out: Shot[] = [];
  for (const s of shots) {
    const w = wordsOf(s.text);
    if (w.length <= 9) { out.push(s); continue; }
    const mid = Math.ceil(w.length / 2);
    const a = w.slice(0, mid).join(" "), b = w.slice(mid).join(" ");
    out.push({ ...s, text: a, emph: [] });
    const alt: Shot["size"] = s.size === "closeup" ? "medium" : s.size === "wide" ? "medium" : "closeup";
    out.push({
      ...s, text: b, size: alt, transition: "cut", lightingAt: undefined,
      move: s.move === "pushIn" ? "arcRight" : "pushIn",
      actors: s.actors.map((x) => ({ ...x, poses: x.poses.map((p) => ({ ...p, at: 0 })).slice(-1), faces: x.faces.slice(-1).map((f) => ({ ...f, at: 0 })) })),
    });
  }
  return out;
}

/* ---------------- offline planner ---------------- */

const KW = {
  vault: /\b(bank|vault|gold|cash|money|safe|coin|bar|rich|teller)\b/i,
  cell: /\b(prison|cell|jail|inmate|tunnel|dig|dug|mattress|shovel|bunk)\b/i,
  control: /\b(camera|cameras|screen|monitor|alarm|computer|password|radio|control|signal|server|keyboard)\b/i,
  street: /\b(street|town|outside|morning|church|city|road|walks? past|janitor|friday|monday)\b/i,
  space: /\b(space|ship|star|stars|orbit|earth|moon|planet|rocket|astronaut)\b/i,
  danger: /\b(alarm|siren|alert|impossible|breach|caught|panic|red|trap)\b/i,
  night: /\b(night|midnight|dark|asleep|sleep|moon)\b/i,
};
const SIZE_CYCLE: Shot["size"][] = ["medium", "closeup", "wide", "medium", "insert", "closeup", "medium", "wide", "medium", "closeup"];
const MOVE_CYCLE: Shot["move"][] = ["pushIn", "arcRight", "pullOut", "craneUp", "arcLeft", "trackWith", "pushIn", "craneDown", "snapZoom", "arcRight"];
const POSE_CYCLE: Shot["actors"][number]["poses"][number]["pose"][] = ["stand", "hip", "crossed", "lean", "stand", "hip"];
const SET_PROP: Record<string, Pick<typeof PROPS>> = { vault: "button", cell: "hole", control: "tv", street: "plant", space: "crate" };
const SET_LIGHT: Record<string, Pick<typeof LIGHTING>> = {
  vault: "vault-gold", cell: "day-interior-window", control: "control-room-blue", street: "exterior-sunny", space: "space-sun",
};

/** Splits narration into filmable clauses of roughly 3 to 9 words. */
export function clauses(narration: string): string[] {
  const out: string[] = [];
  const sentences = narration.replace(/\r/g, "").split(/\n+|(?<=[.!?])\s+(?=[A-Z"\u201C])/).map((s) => s.trim()).filter(Boolean);
  for (const sen of sentences) {
    const parts = sen.split(/(?<=[,;:\u2014])\s+/);
    let cur = "";
    for (const p of parts) {
      if (cur && wordsOf(cur + " " + p).length > 9) { out.push(cur); cur = p; } else cur = cur ? cur + " " + p : p;
    }
    if (cur) out.push(cur);
  }
  // break anything still too long, and merge one or two word crumbs into a neighbour
  const final: string[] = [];
  for (const c of out) {
    const w = wordsOf(c);
    if (w.length > 11) { const m = Math.ceil(w.length / 2); final.push(w.slice(0, m).join(" "), w.slice(m).join(" ")); } else final.push(c);
  }
  const merged: string[] = [];
  for (const c of final) {
    if (merged.length && wordsOf(c).length <= 2 && wordsOf(merged[merged.length - 1] + " " + c).length <= 11) merged[merged.length - 1] += " " + c;
    else merged.push(c);
  }
  return merged.slice(0, 90);
}

export function localFilm(narration: string): Film {
  const cast = JSON.parse(JSON.stringify(DEFAULT_CAST)) as Record<string, CastMember>;
  const [hero, other] = Object.keys(cast);
  const list = clauses(narration);
  let set: Shot["set"] = "vault";
  let speakerFlip = 0;
  const shots: Shot[] = list.map((text, i) => {
    for (const k of ["space", "cell", "control", "street", "vault"] as const) if (KW[k].test(text)) { set = k; break; }
    const quoted = /["\u201C\u201D]/.test(text);
    const speaker = quoted ? (speakerFlip++ % 2 === 0 ? other : hero) : undefined;
    const danger = KW.danger.test(text);
    let size = SIZE_CYCLE[i % SIZE_CYCLE.length];
    if (i === 0) size = "medium";
    if (set === "space" && size !== "wide") size = "wide";
    const lighting: Shot["lighting"] = danger ? "red-alert" : KW.night.test(text) && set === "cell" ? "night-cell-moon" : SET_LIGHT[set];
    const q = /\?/.test(text), ex = /!/.test(text);
    const face1: ActorCue["faces"][number]["face"] = q ? "worried" : ex ? "shock" : quoted ? "smug" : i % 3 === 0 ? "neutral" : "happy";
    const face2: ActorCue["faces"][number]["face"] = q ? "skeptic" : ex ? "shout" : quoted ? "grin" : "smug";
    const pose: ActorCue["poses"][number]["pose"] =
      q ? "shrug" : ex ? "shout" : /\b(point|look|there|this)\b/i.test(text) ? "point" :
      /\b(walk|walks|crawl|leave|leaves|left)\b/i.test(text) ? "walk" : /\b(dig|dug)\b/i.test(text) ? "dig" :
      /\b(hold|holding|carry|bag|cash|gold)\b/i.test(text) ? "carry" : /\b(phone|call|screen)\b/i.test(text) ? "phone" :
      POSE_CYCLE[i % POSE_CYCLE.length];
    const solo = set === "space" || size === "closeup" || size === "insert" || i % 2 === 1;
    const actors: ActorCue[] = (solo ? [speaker ?? (i % 4 === 3 ? other : hero)] : [hero, other]).map((id, j, arr) => ({
      id,
      x: arr.length === 1 ? 0 : j === 0 ? -0.42 : 0.42,
      z: -0.2 * j,
      poses: [{ at: 0, pose: j === 0 ? pose : "stand" }, ...(j === 0 && !ex ? [{ at: 1.1, pose: POSE_CYCLE[(i + 2) % POSE_CYCLE.length] }] : [])],
      faces: [{ at: 0, face: j === 0 ? face1 : "neutral" }, { at: shotSeconds(text) * 0.5, face: j === 0 ? face2 : "side", mouth: id === speaker ? "talk" : undefined }],
    }));
    const lowerFirst = text.replace(/[^\w\s]/g, "").split(/\s+/);
    return {
      text, set, lighting, size,
      move: danger && i % 2 ? "handheld" : MOVE_CYCLE[i % MOVE_CYCLE.length],
      transition: /\b(morning|later|next|every|then|years|by midnight)\b/i.test(text) ? "dissolve" : danger && i % 3 === 0 ? "flashCut" : "cut",
      speaker, actors,
      props: size === "insert" || size === "macro" ? [{ type: SET_PROP[set], x: 0.7, z: -0.3 }] : [],
      fx: danger ? ["sparks"] : set === "street" ? ["leaves"] : ["dust"],
      emph: i === list.length - 1 ? [lowerFirst[lowerFirst.length - 1]] : [],
      lightingAt: undefined,
    } as Shot;
  });
  return { title: "Untitled short", cast, shots: splitLongShots(shots) };
}

/* ---------------- demo script (works without an API key) ---------------- */

export const DEMO_SCRIPT: ScriptResult = {
  title: "The burglar the bank hired",
  beats: [
    { beat: "Hook", text: "The bank pays a burglar to break into its vault every year. And it celebrates when he gets in. But why?" },
    { beat: "Setup", text: "Meet Dot. Years ago, Dot cracked safes for a living. Now the bank hires him for one night, with one rule: get in without being seen." },
    { beat: "Skeptic", text: "The guard laughs. \"Nobody beats my cameras.\"" },
    { beat: "Action", text: "Dot just walks past them in a janitor's vest. Nobody asks his name." },
    { beat: "Consequence", text: "By midnight he is standing inside the vault, holding a gold bar. The guard stares. \"That's impossible.\"" },
    { beat: "Pivot", text: "You see, the cameras were never the weak spot. The people were." },
    { beat: "Mechanism", text: "Dot leaves a note on the vault door, listing every door left unlocked and every password taped under a keyboard." },
    { beat: "Button", text: "The bank fixes them all by Friday. A burglar who gets caught costs millions. A burglar who gets hired costs a salary." },
  ],
  script: "",
};
DEMO_SCRIPT.script = DEMO_SCRIPT.beats.map((b) => b.text).join("\n");
