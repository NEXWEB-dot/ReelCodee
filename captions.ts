import { clamp, lerp } from "./math";

/** One bold word at a time: white, 9 px black stroke, soft shadow, centred at 70% height. Pops 0.6 to 1.08 to 1.0 over 4 frames. */
export function drawCaption(g: CanvasRenderingContext2D, W: number, H: number, word: string, localFrame: number, emph: boolean) {
  const k = W / 1080;
  const p = clamp(localFrame / 4);
  const pop = p < 0.6 ? lerp(0.6, 1.08, 1 - Math.pow(1 - p / 0.6, 3)) : lerp(1.08, 1.0, (p - 0.6) / 0.4);
  const s = pop * (emph ? 1.15 : 1);
  g.save();
  g.translate(W / 2, H * 0.7); g.scale(s, s);
  g.font = `800 ${74 * k}px Poppins, "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.miterLimit = 2;
  g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 6 * k; g.shadowOffsetY = 4 * k;
  g.lineWidth = 9 * k; g.strokeStyle = "#000"; g.strokeText(word, 0, 0);
  g.shadowColor = "transparent"; g.fillStyle = emph ? "#ffd84a" : "#ffffff"; g.fillText(word, 0, 0);
  g.restore();
}
