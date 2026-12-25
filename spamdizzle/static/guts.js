// Karte 3, Level 73 bis 108: Dieter von innen. Innen ist Dieter größer als außen, und am Ende geht es wieder hinaus ins Meer.

import { INK } from "./art.js";
import { t } from "./core.js";
import { dice } from "./match.js";
import { BLUE, C, D, G, GLASS, GOLD, GREEN, ORANGE, P, PINK, R, RED, STEEL, T, VIOLET, WOOD, box, cut, f, letter, line, region, route, sign, smooth, times } from "./pen.js";

const FLESH = "#c9486a", DARK = "#a8345a", ROSY = "#ff9db0", PALE = "#ffc4ce", ACID = "#c6e84a", MINT = "#a5e3c4";
const A = smooth([[150, 176], [280, 190], [372, 262], [380, 380], [372, 480], [440, 570], [560, 640], [690, 660], [790, 600], [836, 500], [880, 410]]);
const B = smooth([[880, 410], [890, 300], [900, 180], [1000, 122], [1100, 180], [1104, 300], [1130, 420], [1240, 450], [1320, 380], [1316, 260], [1330, 150], [1430, 118], [1510, 190], [1514, 320], [1500, 450]]);
const E = smooth([[1500, 450], [1506, 570], [1440, 650], [1300, 640], [1180, 610], [1060, 650], [1040, 770], [960, 868], [820, 880], [660, 870], [500, 890], [340, 866], [200, 850]]);
const bare = { halo: "" }, print = { halo: "", plain: true };
/** n Stellen in gleichen Abständen */
const even = (points, n) => cut(points, n - 1).map(piece => piece[0]);
const tube = (p, w, color, inner) => P(line(p), "none", w + 12, INK, 'stroke-linecap="round"') + P(line(p), "none", w, color, 'stroke-linecap="round"') + P(line(p), "none", w * .58, inner, 'stroke-linecap="round"');
const folds = (p, n, w, color) => even(p, n).slice(1, -1).map(([x, y], i, l) => { const q = l[Math.min(l.length - 1, i + 1)], r = l[Math.max(0, i - 1)], a = Math.atan2(q[1] - r[1], q[0] - r[0]) + Math.PI / 2; return P(`M${f(x + Math.cos(a) * w)} ${f(y + Math.sin(a) * w)}L${f(x + Math.cos(a) * w * .66)} ${f(y + Math.sin(a) * w * .66)}M${f(x - Math.cos(a) * w)} ${f(y - Math.sin(a) * w)}L${f(x - Math.cos(a) * w * .66)} ${f(y - Math.sin(a) * w * .66)}`, "none", 5, color); }).join("");
const face = (glad = 1) => C(-7, -3, 2.800, INK, 0) + C(7, -3, 2.800, INK, 0) + P(glad ? "M-6 4Q0 10 6 4" : "M-6 8Q0 2 6 8", "none", 3);
const germ = (x, y, c, art, s = 1, glad = 1) => G(x, y, s, art ? times(10, i => D(i * 36, P("M0 -17V-25", "none", 4))) + C(0, 0, 18, c, 4) : P("M-24 0q-10 -8 -18 0M24 0q10 8 18 0", "none", 4) + R(-24, -15, 48, 30, c, 4, 15), face(glad));
const STOMACH = smooth([[330, 500], [350, 640], [420, 740], [560, 786], [720, 772], [832, 700], [880, 590], [896, 470], [840, 430], [800, 500], [720, 548], [600, 520], [500, 470], [420, 440], [350, 440]], true);
const TRAIL = route(A, B, E), { track } = TRAIL, night = { halo: "#6b1230", thick: .34 }, bumps = [...even(E, 27), E.at(-1)];
const grin = C(-20, -14, 6, "#fff", 0) + C(20, -14, 6, "#fff", 0) + C(-19, -13, 3, INK, 0) + C(21, -13, 3, INK, 0) + P("M-12 6Q0 20 12 6");

export const WORLD = {
  name: t("Verdauung"), ground: FLESH, ...TRAIL,
  places: [
    [t("Mund"), t("Bitte nicht auf den Goldzahn treten."), 110, 90, 60],
    [t("Rutsche"), t("Kinder unter drei Jahren nur in Begleitung eines Schinkens."), 252, 346, 58],
    [t("Säuresee"), t("37 Grad Wassertemperatur, Schaumkrone das ganze Jahr. Die Ente ist aus Gummi und hat es überlebt."), 600, 726, 60],
    [t("Sodbrennen"), t("Letzter Ausbruch: die scharfe Mail vom Dienstag."), 628, 470, 56],
    [t("Herz (für Schinken)"), t("Schlägt ein bisschen schneller, wenn echter Spam kommt."), 560, 296, 64],
    [t("Leber, das Klärwerk"), t("Drei Filter, keine Pause. Jeder Filter hat mal klein angefangen."), 712, 208, 74],
    [t("Galle, übergelaufen"), t("Kommt hoch, sobald jemand „Nur eine kurze Frage“ schreibt."), 764, 352, 42],
    [t("Achterbahn Dünndarm"), t("Sieben Meter lang. Vordrängeln lohnt sich nicht, hier kommt jeder dran."), 1230, 176, 44],
    [t("Zottenwald"), t("Hier wird alles Brauchbare herausgesucht. Bisher: nichts."), 1000, 330, 58],
    [t("Nieren"), t("Zwei Stück. Eine ist die Sicherheitskopie."), 1226, 256, 62],
    [t("Vitaminstand"), t("Kein einziger Kunde seit der Eröffnung."), 1418, 330, 56],
    [t("Blinddarm"), t("Sackgasse. Hier wartet noch eine Mail von 2009 auf Antwort."), 1530, 740, 60],
    [t("Bakterienstadt"), t("38 Billionen Einwohner, und keiner räumt auf."), 1264, 850, 110],
    [t("Linie 2"), t("Verkehrt nur in eine Richtung. Rückfahrten sind unüblich."), 872, 760, 50],
    [t("Ausgang"), t("Mündet im Spamordner. Bitte alles mitnehmen, was ihr hereingebracht habt."), 60, 850, 76],
  ],
  beings: () => [
    [500, 712, 100, 80, "bob", G(0, 12, .95, P("M-34 6Q-40 -18 -20 -12Q-6 -4 6 -12Q-6 -40 16 -42Q38 -40 34 -18L48 -12L32 -6Q36 20 4 22Q-26 24 -34 6Z", GOLD, 5), C(20, -26, 3.500, INK, 0))], [620, 710, 110, 90, "bob", G(0, 16, .85, D(-14, P("M-46 0H46L32 28H-34Z", WOOD, 5), P("M0 0V-58", "none", 6), P("M4 -56L34 -14H4Z", "#fff", 4), P("M10 -30h12M10 -22h16", "none", 3, RED)))], [742, 726, 60, 56, "bob", box(0, 0, .8, 12)],
    [560, 296, 230, 170, "beat", G(0, 16, 1, P("M0 56C-74 4 -70 -56 -26 -54Q-6 -52 0 -34Q6 -52 26 -54C70 -56 74 4 0 56Z", RED, 6), P("M-18 -52V-78M8 -50V-84Q8 -92 22 -92", "none", 16), P("M-18 -52V-78M8 -50V-84Q8 -92 22 -92", "none", 7, BLUE), grin, P("M-96 -10q-12 12 0 26M96 -10q12 12 0 26", "none", 5, "#fff"))],
    [1130, 930, 90, 40, "swim", germ(0, 0, MINT, 0)], [1226, 940, 60, 60, "bob", germ(0, 0, GOLD, 1)], [1320, 934, 90, 40, "swim", germ(0, 0, PINK, 0, 1, 0)], [1420, 940, 60, 60, "bob", germ(0, 0, "#8fd3ee", 1)], [1186, 750, 60, 60, "bob", germ(0, 0, "#8fd3ee", 1, .9)], [1330, 736, 90, 40, "swim", germ(0, 0, MINT, 0, .9)], [700, 960, 50, 50, "bob", germ(0, 0, VIOLET, 1, .8)],
  ],
  draw() {
    const random = dice(41);
    return [
    R(0, 0, 1600, 1000, FLESH, 0, 0), times(15, i => P(`M-20 ${20 + i * 70}Q${200 + random() * 200} ${-30 + i * 70 + random() * 90} ${600} ${10 + i * 70 + random() * 60}T1100 ${20 + i * 70 + random() * 60}T1640 ${i * 70 + random() * 90}`, "none", 9, DARK, 'opacity=".45"')),
    times(40, i => C(random() * 1600, random() * 1000, 4 + random() * 9, i % 2 ? DARK : "#d9637f", 0, "", 'opacity=".7"')),
    // Mund
    P("M-10 60Q120 20 214 74Q262 120 254 190Q250 262 190 286Q90 312 -10 270Z", "#7a1838", 7), P("M-10 236Q70 190 176 202Q214 232 170 262Q80 290 -10 262Z", PINK, 5), P("M4 236Q90 216 160 230", "none", 5, "#e0607f"), times(4, i => R(4 + i * 44, 58 - (i < 3 ? 4 * i : 4), 38, 38, "#fff", 5, 9)), times(4, i => R(4 + i * 42, 256 + (i === 3 ? -4 : 4), 36, 32, "#fff", 5, 9)), R(92, 58, 34, 34, GOLD, 5, 9), P("M206 82Q196 118 208 122Q222 120 214 84Z", PINK, 5),
    // Speiseroehre als Rutsche
    tube(A.slice(12, 60), 74, ROSY, PALE), folds(A.slice(14, 58), 14, 37, "#e0607f"),
    G(258, 366, 1, P("M50 60V-34", "none", 8), R(-68, -46, 122, 48, GOLD, 5, 6), T(-7, -26, t("Rutschen auf"), 16, INK, { ...print, fit: 112 }), T(-7, -8, t("eigene Gefahr"), 16, INK, { ...print, fit: 112 })),
    // Magen
    P(line(STOMACH, true), "#ff9db0", 9), `<clipPath id="mg"><path d="${line(STOMACH, true)}"/></clipPath><g clip-path="url(#mg)">`, P("M300 610q30 -14 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0V820H300Z", ACID, 5), P("M300 660q30 -14 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0", "none", 5, "#a9cc2e"), times(22, () => C(370 + random() * 480, 680 + random() * 80, 3 + random() * 8, "#e4f59a", 3, "#8fb11e")), "</g>", P(line(STOMACH, true), "none", 9),
    P("M392 520q26 26 60 24M600 546q40 22 90 16M846 470q-4 40 -26 62", "none", 6, "#e0607f"),



    // Sodbrennen
    G(628, 480, 1, P("M-60 34Q-26 18 -18 -24H20Q28 18 62 34Z", "#8a2338", 5), P("M-18 -24Q-34 -52 -10 -66Q-14 -46 2 -44Q-2 -74 20 -84Q14 -58 28 -48Q36 -34 20 -24Z", ORANGE, 5), P("M-4 -26Q-10 -40 4 -46Q18 -40 10 -26Z", GOLD, 0)),

    // Leber als Klaerwerk
    G(712, 212, 1, P("M-104 -30Q-90 -78 0 -76Q104 -80 118 -34Q124 14 60 30Q0 40 -30 62Q-92 72 -104 -30Z", "#9c4a34", 6), P("M-70 -46Q-20 -62 40 -58", "none", 6, "#c4705a"), times(3, i => G(-56 + i * 52, -4, 1, C(0, 0, 19, STEEL, 5), P("M-13 -5H13M-13 5H13M-5 -13V13M5 -13V13", "none", 3))), P("M60 30Q84 60 130 50", "none", 14), P("M60 30Q84 60 130 50", "none", 6, GREEN)),
    // Galle
    G(764, 352, .95, P("M-10 -34Q-34 10 0 34Q38 34 34 2Q24 -34 4 -40Z", GREEN, 5), P("M-6 6Q-4 20 8 22", "none", 5, "#8fe0a0"), G(10, 4, .8, face(0))),
    // Duenndarm
    tube(B, 66, "#ffb52e", "#ffd98a"), folds(B, 66, 33, "#e08a12"),
    // Zottenwald
    G(1000, 330, 1, times(9, i => { const x = -48 + i % 5 * 24, y = 20 - (i > 4 ? 46 : 0) + i % 2 * 10; return P(`M${x - 8} ${y + 34}V${y}a8 8 0 0 1 16 0V${y + 34}Z`, i % 2 ? PINK : PALE, 4); }), letter(4, -52, .28, 14)),
    // Nieren
    G(1214, 250, 1, P("M-6 -44Q-52 -44 -50 4Q-48 50 -10 46Q12 40 -6 18Q-18 2 -2 -10Q14 -36 -6 -44Z", "#b8374f", 5), P("M30 -44Q76 -44 74 4Q72 50 34 46Q12 40 30 18Q42 2 26 -10Q10 -36 30 -44Z", "#b8374f", 5), G(-32, 0, .8, face()), G(56, 0, .8, face())),
    // Vitamin-Verkaeufer
    G(1418, 330, 1, R(-38, 4, 76, 40, WOOD, 5, 3), P("M-46 4L-38 -24H38L46 4Z", RED, 5), P("M-16 -24L-18 4M12 -24L14 4", "none", 10, "#fff"), P("M-46 4L-38 -24H38L46 4Z", "none", 5), C(-20, -36, 11, ORANGE, 4), C(4, -38, 11, GREEN, 4), C(26, -35, 10, GOLD, 4), T(0, 31, t("Vitamine"), 15, "#fff", { ...print, fit: 70 })),
    // Dickdarm
    bumps.map(([x, y]) => C(x, y, 55, "none", 12)).join(""), bumps.map(([x, y]) => C(x, y, 52, "#f27a93", 0)).join(""), P(line(E), "none", 62, "#ffb8c6"),
    // Blinddarm
    P("M1546 640Q1572 700 1540 742", "none", 40), P("M1546 640Q1572 700 1540 742", "none", 29, "#f27a93", 'stroke-linecap="round"'), G(1500, 800, 1, R(-64, -28, 128, 52, "#fff", 5, 6), T(0, -8, t("Sackgasse"), 17, RED, { ...print, fit: 116 }), T(0, 12, t("seit 2009"), 15, INK, { ...print, fit: 116 })), letter(1545, 726, .3, 12),
    // Bakterienstadt
    G(1270, 860, 1, times(5, i => G(-150 + i * 72, 0, 1, R(-28, -[70, 96, 60, 110, 74][i], 56, [70, 96, 60, 110, 74][i] + 44, [VIOLET, BLUE, ORANGE, GREEN, GOLD][i], 5, 26), times(3, k => R(-15 + k % 2 * 18, -[48, 72, 38, 84, 50][i] + Math.floor(k / 2) * 24, 12, 14, "#fff3c4", 3, 3)))), P("M-196 46H186", "none", 7)),

    // Linie 2
    G(872, 760, 1, R(-46, -30, 92, 58, "#fff", 5, 10), R(-46, -30, 92, 18, BLUE, 5, 8), R(-34, -6, 26, 18, GLASS, 4, 3), R(8, -6, 26, 18, GLASS, 4, 3), C(-22, 28, 9, INK, 0), C(22, 28, 9, INK, 0), P("M-10 -30L0 -46L10 -30", "none", 4)),
    // Ausgang
    P("M-10 760Q60 744 96 790Q124 846 98 910Q60 956 -10 944Z", "#7a1838", 7), P("M-10 790Q40 780 62 812Q80 850 60 890Q36 918 -10 912Z", INK, 0), letter(24, 832, .34, -20), letter(36, 878, .28, 24), G(110, 716, 1, R(-92, -26, 184, 50, GREEN, 5, 8), T(16, 8, t("Ausgang"), 25, "#fff", { ...bare, fit: 130 }), P("M-78 -2H-54M-64 -12L-76 -2L-64 8", "none", 6, "#fff")),
    P(track, "none", 7, "#fff", 'stroke-dasharray="1 17" opacity=".9"'),
    region(300, 66, t("Speisekammer"), 34, "#fff", { anchor: "start", ...night }), region(1204, 66, t("Achterbahn Dünndarm"), 34, "#fff", { fit: 460, ...night }), region(1270, 980, t("Bakterienstadt"), 26, "#fff", night),
    sign(560, 396, t("Herz (für Schinken)"), 19, "#fff", night), sign(712, 126, t("Leber, das Klärwerk"), 20, "#fff", night), sign(758, 410, t("Galle, übergelaufen"), 16, "#fff", { fit: 150, ...night }), sign(560, 824, t("Säuresee, Baden verboten"), 22, "#fff", night), sign(724, 470, t("Sodbrennen"), 17, "#fff", night), sign(1002, 400, t("Zottenwald"), 17, "#fff", night),
    sign(1226, 326, t("Nieren"), 19, "#fff", night), sign(1510, 854, t("Blinddarm"), 18, "#fff", night), sign(872, 812, t("Linie 2, zur vollen Stunde"), 16, "#fff", night), sign(250, 960, t("mündet im Spamordner"), 20, "#fff", { anchor: "start", ...night }),
    ].join("");
  },
};
