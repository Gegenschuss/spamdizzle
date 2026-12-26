// Die Zeichnungen für Dosenrausch, alle auf einem Feld von 100 mal 100: [Pfad, Füllung, Linie, Breite]
import { el, graft, svg, t } from "./core.js";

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
/** Erwünschte Post, zum Beispiel Omas Brief */
export const BOWL = [["M8 44H92Q90 84 50 86Q10 84 8 44Z", "#e0304f"], ["M8 44Q50 60 92 44Q50 32 8 44Z", "#ffd21f"], ["M34 28Q28 20 34 10M52 28Q46 20 52 10M70 28Q64 20 70 10", "", INK, 5]];   // Suppe, für Kantine und Finale
export const LETTER = [["M9 26H91V80H9Z", "#fff"], ["M9 26L50 60L91 26Z", "#d5f0e2"], ["M50 80Q32 67 37 58Q44 51 50 60Q56 51 63 58Q68 67 50 80Z", "#2fb36a", INK, 4]];
/** Unverdauliches, siehe SOLID in match.js: Gummiente, Schlüssel, Löffel, Fernbedienung */
export const STUFF = [
  [["M18 60Q14 88 48 88Q86 88 90 52Q76 62 62 56Q72 50 72 34A22 22 0 0 0 28 34Q28 48 36 54Q22 52 18 60Z", "#ffd21f"], ["M29 32L10 37Q12 46 30 43Z", "#f0702f"], ["M44 32h.1", "", INK, 10], ["M44 70Q56 78 68 68", "", INK, 5]],
  [["M32 10A22 22 0 1 1 31.900 10ZM32 24A8 8 0 1 0 32.100 24Z", "#c9d4da"], ["M45 49L78 82L84 76L78 70L84 64L76 56L70 62L53 45Z", "#c9d4da"]],
  [["M50 7Q70 8 69 32Q68 46 57 51L61 88Q61 94 53 94Q46 94 45 88L43 51Q31 46 31 30Q32 8 50 7Z", "#c9d4da"], ["M42 26Q43 18 50 17", "", "#fff", 7]],
  [["M32 6H68Q74 6 74 12V88Q74 94 68 94H32Q26 94 26 88V12Q26 6 32 6Z", "#4a4f66"], ["M50 20h.1", "", "#e0304f", 13], ["M40 38h.1M60 38h.1M40 52h.1M60 52h.1M40 66h.1M60 66h.1", "", "#dfe8ec", 9], ["M42 81H58", "", "#ffd21f", 7]],
];
export const STUFF_NAMES = [t("Gummiente"), t("Schlüssel"), t("Löffel"), t("Fernbedienung")];
/** „Nur noch heute!“: ein gezacktes Preisschild */
export const OFFER = [["M50 6L60 17L74 12L78 26L92 30L87 44L96 54L85 63L87 78L72 80L64 93L51 85L37 93L29 80L14 77L16 63L5 53L14 43L9 29L23 26L27 12L41 17Z", "#ffd21f"], ["M36 65L64 35M37 38h.1M63 62h.1", "", INK, 9]];
export const BOSS = [["M20 34L6 8L38 26Z", "#e0304f"], ["M80 34L94 8L62 26Z", "#e0304f"], ["M7 28H93V90H7Z", "#fff"], ["M7 28L50 52L93 28Z", "#ffd9df"], ["M22 47L43 56M78 47L57 56", "", INK, 7], ["M35 62h.1M65 62h.1", "", "#e0304f", 9],
  ["M28 71H72Q70 86 50 86Q30 86 28 71Z", INK], ["M36 72L41 79L46 72ZM54 72L59 79L64 72Z", "#fff", "#fff", 2]];
/** Der Datenschutz: ein Schild mit Hörnern und einem Häkchen, das schon gesetzt ist */
const TERMS = [["M22 26L6 6L42 17Z", "#e0304f"], ["M78 26L94 6L58 17Z", "#e0304f"], ["M50 9L90 21Q93 70 50 95Q7 70 10 21Z", "#4b86f5"], ["M50 17L82 27Q84 66 50 86Q16 66 18 27Z", "#8db4ff", "#2f5fc4", 3], ["M41 18H59V36H41Z", "#fff", INK, 4], ["M45 27L49 32L56 22", "", "#2fb36a", 5],
  ["M24 38L43 47M76 38L57 47", "", INK, 7], ["M36 54h.1M64 54h.1", "", "#e0304f", 10], ["M30 64H70Q67 80 50 80Q33 80 30 64Z", INK], ["M38 65L43 72L48 65ZM52 65L57 72L62 65Z", "#fff", "#fff", 2]];
/** Noreply im Finale des Kapitels: rot vor Wut, mit dem Knopf „Allen antworten“ in der Hand */
const RAGE = [["M20 36L2 3L42 25Z", "#7d1230"], ["M80 36L98 3L58 25Z", "#7d1230"], ["M7 26H93V90H7Z", "#ff8fa8"], ["M7 26L50 52L93 26Z", "#e0304f"], ["M19 45L44 57M81 45L56 57", "", INK, 8], ["M35 62h.1M65 62h.1", "", "#ffd21f", 11],
  ["M24 70H76Q73 88 50 88Q27 88 24 70Z", INK], ["M32 71L38 79L44 71ZM56 71L62 79L68 71ZM44 87L50 80L56 87Z", "#fff", "#fff", 2], ["M82 66A15 15 0 1 1 81.900 66Z", "#ffd21f"], ["M80 74L73 81L80 88M88 74L81 81L88 88M82 81H92", "", INK, 4]];
const MODEM = [["M9 40H91V84H9Z", "#e9dfc8"], ["M16 34Q14 12 36 12H64Q86 12 84 34L68 38Q68 28 58 28H42Q32 28 32 38Z", "#4a4f66"], ["M22 45L43 53M78 45L57 53", "", INK, 6], ["M35 58h.1M65 58h.1", "", "#e0304f", 9],
  ["M36 72L42 67L48 75L54 67L60 75L66 69", "", INK, 5], ["M17 75h.1M27 75h.1", "", "#2fb36a", 7], ["M76 75h.1M84 75h.1", "", "#ffb52e", 7]];
const MAINFRAME = [["M11 5H89V95H11Z", "#8fb3c4"], ["M11 5H89V20H11Z", "#5d7f91"], ["M21 13h.1M31 13h.1M51 13h.1M71 13h.1", "", "#ffd21f", 6], ["M41 13h.1M61 13h.1", "", "#ff8fa8", 6],
  ["M32 30A14 14 0 1 1 31.900 30ZM68 30A14 14 0 1 1 67.900 30Z", "#fff"], ["M32 44h.1M68 44h.1", "", "#e0304f", 11], ["M17 25L43 34M83 25L57 34", "", INK, 6], ["M25 66H75V74H25Z", INK], ["M32 70H68V89H32Z", "#ffe9a8", INK, 4], ["M41 78h.1M41 84h.1M50 78h.1M59 84h.1", "", INK, 4]];
const VIKING = [["M24 36Q3 32 7 6Q14 23 34 21Z", CREAM], ["M76 36Q97 32 93 6Q86 23 66 21Z", CREAM], ["M20 40Q20 10 50 10Q80 10 80 40Z", "#c9d4da"], ["M50 10V36", "", INK, 5], ["M22 42H78V66H22Z", "#ffd9a0"],
  ["M18 50Q16 95 50 95Q84 95 82 50Q75 61 63 60Q50 53 37 60Q25 61 18 50Z", "#e0702f"], ["M17 34H83V45H17Z", "#f7c232"], ["M37 52h.1M63 52h.1", "", INK, 8], ["M36 69Q50 61 64 69Q64 86 50 86Q36 86 36 69Z", INK], ["M44 81Q50 77 56 81", "", "#ff8fa8", 6]];
/** Ein knurrendes Loch: So viele Kalorien fehlen noch */
export const HUNGER = [["M6 34Q28 14 50 22Q72 14 94 34Q92 84 50 90Q8 84 6 34Z", "#7d1230"], ["M12 38Q30 26 50 32Q70 26 88 38L80 50L70 38L60 51L50 40L40 51L30 38L20 50Z", "#fff", INK, 4], ["M26 76Q50 56 74 76Q62 86 50 86Q38 86 26 76Z", "#ff8fa8", INK, 4]];
const FLAME = [["M50 95Q12 92 14 58Q16 40 30 32Q28 46 38 48Q34 20 58 4Q56 22 68 32Q74 26 73 18Q92 38 87 62Q84 92 50 95Z", "#f0702f"], ["M50 95Q28 92 29 72Q30 60 40 54Q42 64 50 62Q50 48 60 42Q74 58 71 74Q68 92 50 95Z", "#ffd21f"], ["M28 50L43 57M72 50L57 57", "", INK, 6], ["M37 64h.1M63 64h.1", "", "#e0304f", 10], ["M36 77Q50 70 64 77Q62 88 50 88Q38 88 36 77Z", INK], ["M44 85Q50 81 56 85", "", "#ff8fa8", 4]];
const GAS = [["M24 82Q5 82 7 64Q9 50 22 50Q16 30 34 26Q42 8 60 14Q78 16 78 34Q95 38 93 58Q94 80 74 82Q62 94 50 86Q36 94 24 82Z", "#b9d65c"], ["M26 40Q34 30 44 32M70 28Q76 32 76 38", "", "#e4f59a", 6], ["M24 47L41 52M76 47L59 52", "", INK, 6], ["M34 58h.1M66 58h.1", "", INK, 9], ["M24 68h.1M76 68h.1", "", "#8fb11e", 12], ["M50 64A7 8 0 1 1 49.900 64Z", INK], ["M88 82q6 4 2 9M12 84q-6 4-2 9", "", INK, 4]];
const REAR = [["M10 80q-9 1-8 9q8 6 16 0ZM90 80q9 1 8 9q-8 6-16 0Z", "#b9d65c"], ["M50 5A45 45 0 1 1 49.900 5Z", "#c9d4da"], ["M50 14A36 36 0 1 1 49.900 14Z", "#e6edf0", "#8fa3ad", 3], ["M50 7V31", "", INK, 6], ["M36 22h.1M36 27h.1M31 24h.1M64 22h.1M64 27h.1M69 24h.1", "", "#4b86f5", 4], ["M25 38L44 47M75 38L56 47", "", INK, 7], ["M35 54h.1M65 54h.1", "", "#e0304f", 11], ["M34 68Q50 60 66 68Q66 83 50 83Q34 83 34 68Z", INK], ["M42 78Q50 73 58 78", "", "#ff8fa8", 5]];
/** Zwei Endgegner fürs Püree: ein Umschlag mit Stempel und schlechter Laune, und ein Kalender, der jeden Tag schon verplant hat */
const BOUNCE = [["M4 24H96V84H4Z", "#fff6f2"], ["M4 24L50 60L96 24", ""], ["M18 66L62 40L72 56L28 82Z", "#fff"], ["M18 66L62 40L72 56L28 82Z", "", "#e0304f", 5], ["M30 66L60 49", "", "#e0304f", 6], ["M26 34L44 42M74 34L56 42", "", INK, 6], ["M36 46h.1M64 46h.1", "", INK, 9]];
const CALENDAR = [["M12 18H88V94H12Z", "#fff"], ["M12 18H88V40H12Z", "#e0304f"], ["M30 8V26M70 8V26", "", INK, 7], ["M28 54h.1M50 54h.1M72 54h.1M28 82h.1M50 82h.1M72 82h.1", "", "#ff8fa8", 13], ["M36 64h.1M64 64h.1", "", INK, 11], ["M28 56L42 61M72 56L58 61", "", INK, 5], ["M36 78Q50 68 64 78", "", INK, 6]];
/** Norberts Maschine: eine graue Schreibmaschine, die niemanden mehr braucht */
const ENGINE = [["M27 5H73V38H27Z", "#fff"], ["M35 14H65M35 23H57", "", INK, 4], ["M8 32H92V66H8Z", "#aab5c0"], ["M3 38h.1M97 38h.1", "", "#5c6675", 11], ["M4 66H96L90 95H10Z", "#5c6675"], ["M33 40A10 10 0 1 1 32.900 40ZM67 40A10 10 0 1 1 66.900 40Z", "#fff"], ["M33 51h.1M67 51h.1", "", "#e0304f", 9],
  ["M20 37L43 45M80 37L57 45", "", INK, 6], ["M22 76h.1M36 76h.1M50 76h.1M64 76h.1M78 76h.1M29 86h.1M43 86h.1M57 86h.1M71 86h.1", "", CREAM, 8]];
/** Die meisten Endgegner sind Umschläge mit Hörnern. Unterwegs stehen einige andere im Weg, und ganz am Ende einer, mit dem niemand rechnet. */
const FOES = { 12: [BOSS, t("Noreply")], 24: [TERMS, t("Datenschutz")], 36: [RAGE, t("Noreply")], 48: [MODEM, t("Das Modem")], 60: [MAINFRAME, t("Großrechner")], 72: [VIKING, t("Wikingerchor")], 84: [FLAME, t("Sodbrennen")], 96: [GAS, t("Die Blähung")], 108: [ENGINE, t("Die Maschine")],
  112: [BOUNCE, t("Unzustellbar")], 116: [CALENDAR, t("Terminkalender")], 120: [REAR, t("Der Hintern")] };
export const foe = level => FOES[level]?.[0] || BOSS, foeName = level => FOES[level]?.[1];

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
