// Die Zeichnungen für Dosenrausch, alle auf einem Feld von 100 mal 100: [Pfad, Füllung, Linie, Breite]
import { el, graft, svg } from "./core.js";

export const INK = "#3b0a18", CREAM = "#fff6f2";
export const ART = [
  [["M14 42Q14 25 30 25H70Q86 25 86 42V60Q86 77 70 77H30Q14 77 14 60Z", "#f2708d"], ["M14 42Q14 25 30 25H70Q86 25 86 42Q86 56 70 56H30Q14 56 14 42Z", "#ffb0c0"], ["M32 38h.1M52 45h.1M66 35h.1M44 33h.1M60 68h.1M30 67h.1", "", "#d8405f", 7]],
  [["M31 85A17 17 0 0 1 15 61L61 15A17 17 0 0 1 85 39L39 85Q35 87 31 85Z", "#4b86f5"], ["M38 38L62 62L85 39A17 17 0 0 0 61 15Z", "#fff"], ["M27 63L34 56", "", "#fff", 7]],
  [["M15 84L9 30L31 45L50 14L69 45L91 30L85 84Z", "#ffd21f"], ["M62 49Q52 40 43 48Q37 55 37 61Q37 67 43 74Q52 82 62 73", "", INK, 8], ["M30 57H53M30 66H51", "", INK, 6]],
  [["M50 13A37 37 0 1 1 49.900 13Z", "#2fb36a"], ["M50 14V28M50 72V86M14 50H28M72 50H86M24.500 24.500L34.500 34.500M65.500 65.500L75.500 75.500M75.500 24.500L65.500 34.500M34.500 65.500L24.500 75.500", "", "#fff", 9], ["M50 31A19 19 0 1 1 49.900 31Z", "#fff"], ["M50 39L53.500 46.500L61.500 47.500L55.500 53L57 61L50 57L43 61L44.500 53L38.500 47.500L46.500 46.500Z", "#2fb36a", INK, 3]],
  [["M34 48Q46 24 65 38Q74 42 91 29Q85 53 91 79Q74 64 65 72Q46 86 32 66L46 58Z", "#9a63f0"], ["M62 43Q70 56 62 68", "", INK, 5], ["M73 50L80 56L73 62", "", "#cdb0ff", 6], ["M52 46h.1", "", "#fff", 15], ["M51 47h.1", "", INK, 7], ["M14 12V62Q14 74 23 74Q31 74 31 62", "", INK, 14], ["M14 12V62Q14 74 23 74Q31 74 31 62", "", "#ffd21f", 6]],
  [["M16 38H84V84H16Z", "#f0913a"], ["M16 38L28 19H72L84 38Z", "#ffbe7a"], ["M43 19H57L60 38H40Z", CREAM, INK, 4], ["M50 40A19 19 0 1 1 49.900 40Z", "#e0304f"], ["M50 49V60M50 69h.1", "", "#fff", 8]],
  [["M39 25H51V46H39Z", "#dfe8ec"], ["M21 10H69V27H21Z", "#e0304f"], ["M25 40H65V80H25Z", "#23c4c0"], ["M11 74H79V91H11Z", "#e0304f"], ["M36 50V65", "", "#fff", 7], ["M65 66Q78 66 78 54", "", INK, 7], ["M78 26A14 14 0 1 1 77.900 26Z", "#fff"], ["M78 40L84 34", "", INK, 5]],
];
export const MAIL = [["M9 26H91V80H9Z", "#fff"], ["M9 26L50 60L91 26Z", "#ffd9df"], ["M27 57L42 62M73 57L58 62", "", INK, 6], ["M36 68h.1M64 68h.1", "", INK, 8]];
export const BOSS = [["M20 34L6 8L38 26Z", "#e0304f"], ["M80 34L94 8L62 26Z", "#e0304f"], ["M7 28H93V90H7Z", "#fff"], ["M7 28L50 52L93 28Z", "#ffd9df"], ["M22 47L43 56M78 47L57 56", "", INK, 7], ["M35 62h.1M65 62h.1", "", "#e0304f", 9],
  ["M28 71H72Q70 86 50 86Q30 86 28 71Z", INK], ["M36 72L41 79L46 72ZM54 72L59 79L64 72Z", "#fff", "#fff", 2]];

export function paint(ctx, shapes, sticker = true) {
  ctx.lineJoin = ctx.lineCap = "round";
  if (sticker) {   // heller Rand um das Ganze, so heben sich die dunklen Umrisse vom Feld ab
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 15;
    for (const [d, fill] of shapes) if (fill) ctx.stroke(new Path2D(d));
  }
  for (const [d, fill, line = INK, wide = 6] of shapes) {
    const path = new Path2D(d);
    if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
    ctx.strokeStyle = line;
    ctx.lineWidth = wide;
    ctx.stroke(path);
  }
}
/** Dasselbe als Bild auf der Seite */
export const picture = shapes => graft(svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }), shapes.map(([d, fill, line = INK, wide = 6]) =>
  `<path d="${d}" fill="${fill || "none"}" stroke="${line}" stroke-width="${wide}" stroke-linejoin="round" stroke-linecap="round"/>`).join(""));
export function sheet(size, draw) {
  const canvas = el("canvas", { width: Math.ceil(size), height: Math.ceil(size) }), ctx = canvas.getContext("2d");
  ctx.scale(size / 100, size / 100);
  draw(ctx);
  return canvas;
}
