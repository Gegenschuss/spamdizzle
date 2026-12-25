// Die Medaillen aus dem Spiel. Sie werden jedes Mal vom Spielstand abgelesen, eigens gemerkt wird nichts, und für die des
// Filters zählen sie nicht: Wer nie spielt, dem fehlt dort nichts.

import { ART, BOSS, INK, MAIL } from "./art.js";
import { el, graft, number, svg, t } from "./core.js";

/** Was in einem Spielstand steckt: [Level, Sterne, Tag, Level mit drei Sternen, Geheimnisse, gekostete Mails, Rekord]. Dasselbe rechnen web.py (game) und demo/saves.js. */
export const haul = ({ level, stars, day, lore, mails, best }) => [level, [...stars].reduce((sum, n) => sum + Number(n), 0), day, [...stars.slice(0, 108)].filter(n => n === "3").length, lore.length, mails.length, best[0]?.[0] || 0];

const COPPER = ["#e08a4f", "#f3b98d"], SILVER = ["#c3cfd6", "#eef3f5"], GOLD = ["#f7c232", "#ffe9a0"], done = ([level]) => level - 1;
const WAVES = [["M8 62Q22 48 36 62T64 62T92 62V84Q50 98 8 84Z", "#5cc3d0"], ["M50 12V54M50 14L78 48H50Z", "#fff"], ["M24 52H76L68 66H32Z", "#b97a48"]], STAR = [["M50 10L62 38L92 40L69 60L77 90L50 73L23 90L31 60L8 40L38 38Z", "#ffd21f"]];
const FEATS = [   // [Name, wofür, wie weit, nötig, Metall, Bild]
  [t("Erster Biss"), t("Level 1 geschafft"), done, 1, COPPER, ART[0]],
  [t("Hörner gestutzt"), t("Den ersten Endgegner verputzt"), done, 12, COPPER, BOSS],
  [t("Das Meer ist leer"), t("Das Spam-Meer durchquert"), done, 36, SILVER, WAVES],
  [t("Ausgekurt"), t("Bad Klischee überstanden"), done, 72, SILVER, [["M18 24H82L54 58V84H70V90H30V84H46V58Z", "#cfe4ff"], ["M31 36H69L50 57Z", "#ff8fa8", INK, 4], ["M66 30L82 6", "", "#2fb36a", 6]]],
  [t("Ganz am Ende"), t("Die Geschichte zu Ende gebracht"), done, 108, GOLD, [["M12 18H88V82H12Z", "#fff"], ["M62 26H80V48H62Z", "#ff8fa8", INK, 4], ["M22 58H54M22 70H44", "", INK, 5], ["M24 30Q34 22 44 30T56 30", "", "#4a4f66", 4]]],
  [t("Sterneküche"), t("{0} Level mit drei Sternen", number.format(36)), row => row[3], 36, SILVER, STAR],
  [t("Blankes Blech"), t("Alle 108 Level mit drei Sternen"), row => row[3], 108, GOLD, [["M22 26V78Q22 90 50 90Q78 90 78 78V26Z", "#dfe8ec"], ["M50 14Q78 14 78 26Q78 38 50 38Q22 38 22 26Q22 14 50 14Z", "#fff"], ["M50 46L55 57L67 58L58 66L61 78L50 71L39 78L42 66L33 58L45 57Z", "#ffd21f", INK, 4]]],
  [t("Einmal quer durchs Postfach"), t("Jede Spammail im Sammelalbum gekostet"), row => row[5], 24, SILVER, MAIL],
  [t("Kalorienbombe"), t("{0} Kalorien in einem Level", number.format(50000)), row => row[6], 50000, SILVER, [["M46 34A30 30 0 1 1 45.900 34Z", "#7d4452"], ["M62 38L72 24Q82 14 90 24", "", INK, 7], ["M30 58Q34 46 46 46", "", "#fff", 7]]],
  [t("Root"), t("Alle {0} Geheimnisse im Terminal gefunden", 52), row => row[4], 52, GOLD, [["M10 18H90V82H10Z", "#2a0713"], ["M24 36L40 50L24 64M48 66H72", "", "#ffd21f", 8]]],
];
export const COUNT = FEATS.length;

/** Eine Münze am Band. Noch nicht verdient: nur der Umriss */
function coin([, , , , [rim, face], shapes], won) {
  const ribbon = d => `<path d="${d}" fill="${won ? "#e0304f" : "none"}" stroke="${won ? INK : "none"}" stroke-width="3" stroke-linejoin="round"/>`;
  return graft(svg("svg", { class: "medal", viewBox: "0 0 120 146", "aria-hidden": "true" }), !won ? `<circle cx="60" cy="96" r="45" fill="none" stroke="currentColor" stroke-width="2.500" stroke-dasharray="7 6"/>` :
    ribbon("M22-4H46L68 48H52Z") + ribbon("M98-4H74L52 48H68Z") + `<circle cx="60" cy="96" r="46" fill="${rim}" stroke="${INK}" stroke-width="3.500"/><circle cx="60" cy="96" r="36" fill="${face}" stroke="${INK}" stroke-width="2"/><g transform="translate(35 71) scale(.5)">` +
    shapes.map(([d, fill, line = INK, wide = 6]) => `<path d="${d}" fill="${fill || "none"}" stroke="${line}" stroke-width="${wide}" stroke-linejoin="round" stroke-linecap="round"/>`).join("") + "</g>");
}
/** Die Nummern der Medaillen, die in diesen Spielständen stecken */
export const earned = rows => FEATS.flatMap(([, , have, goal], i) => rows.some(row => have(row) >= goal) ? [i] : []);
export const title = i => FEATS[i][0];
export const badge = i => el("p", { className: "perk medaled" }, coin(FEATS[i], true), el("span", { textContent: t("Neue Medaille: {0}", title(i)) }));
/** Die ganze Reihe. rows: die Spielstände, aus denen gelesen wird, der beste zählt */
export function cabinet(rows) {
  const won = earned(rows);
  return el("ul", { className: "medals" }, ...FEATS.map((feat, i) => {
    const [name, deed, have, goal] = feat, most = Math.max(0, ...rows.map(have)), got = won.includes(i), bar = el("i");
    bar.style.width = Math.max(3, most / goal * 100) + "%";
    return el("li", { className: got ? "" : "missing" }, coin(feat, got), el("strong", { textContent: name }), el("span", { textContent: deed }), ...got || goal === 1 ? [] : [el("span", { className: "meter", "aria-hidden": "true" }, bar), el("small", { textContent: t("{0} von {1}", number.format(most), number.format(goal)) })]);
  }));
}
