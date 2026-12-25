// Karte 1, Level 1 bis 36: eine alte Seekarte mit allem, was in einem Posteingang angespült wird

import { INK } from "./art.js";
import { t } from "./core.js";
import { dice } from "./match.js";
import { C, CREAM, D, G, GOLD, ORANGE, P, PINK, R, RED, T, WOOD, blob, f, palm, region, route, sign, smooth, times } from "./pen.js";

const SAND = "#ffe3a3", GRASS = "#9bdcae", DEEP = "#3fa3b5", WATER = "#63bfc9", PALE = "#86d3d6", SHOAL = "#aee4dd";
const A = smooth([[118, 742], [205, 838], [330, 872], [452, 822], [486, 712], [392, 640], [262, 640], [150, 562], [140, 428], [236, 338], [352, 346], [452, 420]]);
const B = smooth([[452, 420], [548, 348], [548, 226], [640, 146], [768, 168], [828, 276], [760, 386], [688, 486], [700, 610], [806, 672], [820, 786], [740, 866]]);
const E = smooth([[740, 866], [868, 910], [1000, 868], [1106, 800], [1096, 676], [1010, 588], [1046, 470], [1170, 440], [1290, 510], [1408, 470], [1420, 340], [1330, 236]]);
const wave = (x, y, s = 1) => P(`M${x} ${y}q${8 * s} ${-9 * s} ${16 * s} 0t${16 * s} 0t${16 * s} 0`, "none", 4, "#fff", 'opacity=".55" stroke-linecap="round"');
const isle = (x, y, rx, ry, seed, gras = true) => { const d = blob(x, y, rx, ry, seed); return { deep: P(d, "none", 74, PALE), shoal: P(d, "none", 38, SHOAL), ground: P(d, SAND, 6) + (gras ? P(blob(x, y - 4, rx - 27, ry - 25, seed + 1), GRASS, 3, "#4f9f78") : "") }; };
const ISLES = [[215, 780, 150, 112, 3], [430, 730, 118, 128, 8], [214, 470, 142, 150, 12], [420, 372, 82, 74, 14], [642, 214, 158, 104, 21], [786, 336, 84, 92, 24], [742, 560, 112, 118, 27], [780, 804, 120, 96, 31], [1062, 838, 132, 84, 35], [1052, 604, 112, 132, 39], [1232, 474, 112, 86, 42], [1390, 330, 150, 168, 47]].map(a => isle(...a));
const hook = (x, y, s = 1) => G(x, y, s, P("M-14 6H14L9 22H-9Z", RED, 4), P("M-14 6Q-14 -14 0 -16Q14 -14 14 6Z", "#fff", 4), P("M0 -16V-28", "none", 4), P("M0 22v20q0 12 -11 12t-9 -12l8 4", "none", 4));
const house = (x, y, s, dach, wand = "#fff") => G(x, y, s, R(-16, -20, 32, 22, wand, 4, 2), P("M-22 -19L0 -40L22 -19Z", dach, 4), R(-5, -12, 10, 14, INK, 0, 2));
const TRAIL = route(A, B, E), { track } = TRAIL, night = { halo: INK }, cloud = [P("M-70 18Q-92 18 -88 -2Q-82 -20 -60 -14Q-52 -40 -22 -34Q0 -56 26 -34Q56 -42 62 -14Q88 -16 86 6Q84 20 66 18Z", "#fff", 4, "#7fa9b4"), P("M-40 -4H-4M-40 6H20M14 -8H44", "none", 4, "#b9cdd4")].join("");

export const WORLD = {
  name: t("Das Spam-Meer"), ground: WATER, ...TRAIL,
  /** Sehenswertes: [Name, was es dazu zu sagen gibt, Mitte, wie weit es reicht] */
  places: [
    ["127.0.0.1", t("Zu Hause ist es am schönsten. Elfriede hat Filzpantoffeln für alle."), 200, 706, 50],
    [t("Kettenbrief-Inseln"), t("Wer diese Inseln nicht an zehn Freunde weiterschickt, bekommt sie noch einmal."), 588, 745, 52],
    [t("Königreich Vorkasse"), t("Drei Meter breit, eine Krone, kein Auto. Die Miete übernimmt gern ein neuer Freund mit Konto."), 204, 440, 62],
    [t("Phishing-Gründe"), t("Hier beißt immer jemand an. Meistens am Montagmorgen."), 572, 555, 66],
    [t("Casino-Riff"), t("Die Bank gewinnt immer. Welche Bank, weiß keiner."), 640, 236, 46],
    [t("Pillen-Atoll"), t("Ohne Rezept, ohne Wirkung, ohne Rückgabe."), 966, 166, 78],
    [t("Serverfarm"), t("Glückliche Server aus Bodenhaltung. Gemolken wird um Mitternacht."), 764, 516, 48],
    [t("Friedhof der Pakete"), t("„Ihr Paket konnte nicht zugestellt werden.“ Hier liegt es. Seit Dienstag."), 830, 800, 50],
    [t("Newsletter-Nebel"), t("Abmelden dauert bis zu 14 Werktage. So lange sieht man hier nichts."), 950, 716, 74],
    [t("Firewall"), t("Bricht bei jedem Update aus. Vorher neu starten."), 1050, 516, 66],
    [t("Cookie-Klippen"), t("Alle akzeptieren? Dieter hat schon."), 1236, 452, 46],
    ["404", t("Insel nicht gefunden. Vielleicht wurde sie verschoben."), 1124, 320, 72],
    [t("Flaschenpost"), t("Zustellung in 3 bis 90 Jahren. Trotzdem schneller als jeder Rückruf."), 954, 404, 34],
    [t("Kap Noreply"), t("Das Licht brennt, aber es antwortet niemand."), 1404, 170, 62],
    [t("Hier sind Daemons"), t("Läuft im Hintergrund und braucht kaum Speicher. Bitte nicht wecken."), 1300, 690, 74],
    [t("Strudel der Abwesenheit"), t("Ich bin nicht da. Ich bin nicht da. Ich bin nicht da."), 1470, 650, 56],
    ["SMTP", t("Norden, Süden, Westen, Port 25."), 1494, 868, 62],
  ],
  /** Was sich bewegt: [Mitte, Breite, Höhe, wie, Zeichnung]. Eigene kleine Bilder, damit nicht die ganze Karte neu gemalt wird. */
  beings: () => [
    [66, 892, 90, 100, "bob", P("M-34 0H34L24 24H-24Z", WOOD, 5), P("M0 0V-52", "none", 5), P("M4 -50L34 -10H4Z", "#fff", 4), P("M12 -28L28 -14M12 -14L24 -14", "none", 3, RED), P("M-4 -44L-24 -10H-4Z", "#ffd9df", 4)],
    [660, 452, 90, 60, "swim", P("M-30 0Q-8 -20 18 0L34 -12V14L18 2Q-8 20 -30 0Z", ORANGE, 4), C(-14, -3, 3, INK, 0)],
    [1226, 712, 300, 190, "bob", G(0, 12, 1.25, P("M-96 26Q-84 -22 -62 26M-46 26Q-26 -44 -4 26", "none", 24), P("M-96 26Q-84 -22 -62 26M-46 26Q-26 -44 -4 26", "none", 14, "#7fce8a"), P("M22 30Q14 -48 56 -58Q96 -58 92 -26Q88 -10 62 -14Q48 -12 54 30Z", "#7fce8a", 5), P("M54 -58L46 -80L66 -64ZM78 -56L88 -76L90 -50Z", RED, 4), C(70, -40, 8, "#fff", 4), C(72, -39, 3, INK, 0), P("M74 -20Q84 -16 92 -26", "none", 4), P("M100 30H8M-20 30H-108", "none", 5, "#fff", 'opacity=".8"'))],
    [960, 712, 190, 90, "drift", cloud], [890, 684, 160, 80, "drift", G(0, 0, .8, cloud)], [1010, 752, 140, 70, "drift", G(0, 0, .7, cloud)],
  ],
  draw() {
    const random = dice(11);
    return [
    R(0, 0, 1600, 1000, WATER, 0, 0),
    P(blob(1210, 640, 420, 300, 77, 11, .2), DEEP, 0, "", 'opacity=".32"'), P(blob(560, 960, 330, 120, 71, 11, .2), DEEP, 0, "", 'opacity=".32"'), P(blob(960, 330, 120, 260, 73, 11, .2), DEEP, 0, "", 'opacity=".28"'),
    times(16, i => { const a = i * Math.PI / 8; return P(`M1494 868L${f(1494 + Math.cos(a) * 1800)} ${f(868 + Math.sin(a) * 1800)}`, "none", 2, CREAM, 'opacity=".34"'); }),
    ISLES.map(i => i.deep).join(""), ISLES.map(i => i.shoal).join(""), times(46, () => wave(40 + random() * 1480, 40 + random() * 900, .7 + random() * .5)), ISLES.map(i => i.ground).join(""),
    // Bucht des Posteingangs
    house(150, 712, 1, RED), house(196, 700, 1.15, "#4b86f5"), house(244, 716, .95, GOLD), palm(300, 780), palm(120, 806, .8),

    // Koenigreich Vorkasse
    G(196, 468, 1.25, R(-44, -34, 88, 54, "#d9b8f2", 5, 3), R(-30, -20, 60, 40, "#fff", 4, 2), P("M-30 -8H30M-30 4H30M-30 14H30", "none", 3), P("M-50 -34L-40 -68L-20 -50L0 -78L20 -50L40 -68L50 -34Z", GOLD, 5), C(0, -46, 5, RED, 0), C(-26, -44, 4, RED, 0), C(26, -44, 4, RED, 0)), palm(290, 520, .8), palm(108, 520, .9),
    // Phishing-Gruende
    hook(560, 560), hook(608, 520, .8), hook(588, 628, .85), hook(536, 478, .7),
    // Casino-Riff
    G(640, 236, 1.05, C(0, 0, 38, RED, 5), times(8, i => D(i * 45, P("M0 0L12 -36A38 38 0 0 0 -12 -36Z", i % 2 ? INK : "#fff", 0))), C(0, 0, 38, "none", 5), C(0, 0, 11, GOLD, 4), P("M0 -46V-58", "none", 5)), G(702, 262, .8, R(-16, -16, 32, 32, "#fff", 4, 6), C(-7, -7, 3.500, INK, 0), C(7, 7, 3.500, INK, 0), C(0, 0, 3.500, INK, 0)), G(588, 176, .8, D(-18, R(-14, -18, 28, 36, "#fff", 4, 4), P("M0 9Q-13 -2 -6 -9Q0 -11 0 -4Q0 -11 6 -9Q13 -2 0 9Z", RED, 0))),
    // Pillen-Atoll
    ...[[920, 150, -25], [968, 116, 30], [1012, 156, -60], [982, 200, 10], [928, 204, 60]].map(([x, y, g], i) => P(blob(x, y, 33, 24, 90 + i), SAND, 4) + G(x, y - 6, .62, D(g, P("M-34 0A17 17 0 0 1 -17 -17H0V17H-17A17 17 0 0 1 -34 0Z", ["#4b86f5", RED, "#2fb36a", "#9a63f0", GOLD][i], 6), P("M34 0A17 17 0 0 0 17 -17H0V17H17A17 17 0 0 0 34 0Z", "#fff", 6)))),
    // Serverfarm
    G(764, 528, 1, R(-38, -32, 76, 40, RED, 5, 2), P("M-48 -30L-26 -60H26L48 -30Z", "#a52038", 5), R(-13, -18, 26, 26, "#fff", 4, 1), P("M-13 -18L13 8M13 -18L-13 8", "none", 3)), G(690, 566, .8, R(-20, -20, 40, 30, "#fff", 4, 5), P("M-14 -12H14M-14 -4H14", "none", 3, "#8fb3c4"), C(12, 3, 3, "#2fb36a", 0), P("M-14 10V22M14 10V22", "none", 5), P("M20 -14L32 -24L34 -8Z", "#fff", 4)), G(806, 596, .7, R(-20, -20, 40, 30, "#fff", 4, 5), P("M-14 -12H14M-14 -4H14", "none", 3, "#8fb3c4"), C(12, 3, 3, RED, 0), P("M-14 10V22M14 10V22", "none", 5), P("M20 -14L32 -24L34 -8Z", "#fff", 4)),
    // Kettenbrief-Inseln
    ...[[566, 790], [606, 750], [560, 700]].map(([x, y], i) => P(blob(x, y, 24, 18, 60 + i), SAND, 4)), P("M578 782L596 760M592 742L572 712", "none", 12), P("M578 782L596 760M592 742L572 712", "none", 5, GOLD, 'stroke-dasharray="7 5"'), ...[[566, 786], [606, 746], [560, 696]].map(([x, y]) => G(x, y, .24, P("M-40 -28H40V28H-40ZL0 8L40 -28", "#fff", 14))),
    // Friedhof der Pakete
    ...[[800, 790, -9], [842, 822, 7], [764, 832, 4], [838, 764, 3]].map(([x, y, g]) => G(x, y, .8, D(g, R(-20, -26, 40, 40, "#e0a35c", 4, 3), P("M0 -26V14M-20 -8H20", "none", 5, "#a86f33"), P("M-9 -40H9M0 -48V-28", "none", 5)))),
    // Firewall
    G(1050, 552, 1.05, P("M-74 40L-26 -46H26L74 40Z", "#8a4a5a", 5), P("M-26 -46Q0 -30 26 -46L36 -26L16 -14L4 -30L-14 -8L-36 -26Z", "#ff7a3c", 4), P("M-10 -50Q-34 -78 -6 -104Q-8 -84 8 -88Q4 -106 18 -118Q40 -84 14 -50Z", GOLD, 5), P("M-1 -52Q-12 -68 4 -80Q18 -66 8 -52Z", RED, 0), times(3, y => times(5 + y, x => R(-58 + x * 24 - y * 11, 0 + y * 14, 22, 12, "#c9603a", 3, 1)))),
    // Cookie-Klippen
    ...[[1240, 440, 34], [1192, 500, 24], [1292, 452, 20]].map(([x, y, r], i) => C(x, y, r, "#d99a52", 5) + times(5, k => C(x + Math.cos(k * 1.9 + i) * r * .55, y + Math.sin(k * 1.9 + i) * r * .55, r * .13, INK, 0)) + C(x + r * .9, y - r * .75, r * .42, GRASS, 0)),
    // Insel 404
    P(blob(1120, 318, 84, 56, 101), "none", 5, CREAM, 'stroke-dasharray="4 13" stroke-linecap="round"'), T(1124, 330, "404", 46, CREAM, { halo: "" }),
    // Kap Noreply
    G(1404, 236, 1.2, P("M-24 60L-15 -52H15L24 60Z", "#fff", 5), P("M-21 34H21L19 8H-19ZM-17 -14H17L15 -36H-15Z", RED, 0), P("M-24 60L-15 -52H15L24 60Z", "none", 5), R(-18, -74, 36, 24, GOLD, 5, 3), P("M-22 -74L0 -96L22 -74Z", RED, 5), P("M18 -68L112 -96V-30Z", GOLD, 0, "", 'opacity=".45"'), P("M-18 -68L-150 -92V-32Z", GOLD, 0, "", 'opacity=".45"')), palm(1466, 390, .9), palm(1344, 420, .8), house(1450, 330, .9, "#9a63f0"),

    // Strudel
    G(1470, 650, 1, times(4, i => P(`M${-60 + i * 14} 0A${60 - i * 14} ${26 - i * 6} 0 1 1 ${50 - i * 12} ${14 - i * 3}`, "none", 5, i % 2 ? "#fff" : DEEP, 'stroke-linecap="round"'))),
    G(954, 420, 1, P("M-14 0H14L10 -26H-10Z", "#bfe8c8", 4), R(-5, -36, 10, 12, WOOD, 4, 2), P("M-7 -8H7M-7 -15H7", "none", 3, RED), P("M-26 4q8 -8 16 0t16 0t16 0", "none", 4, "#fff")),
    // Der Weg
    P(track, "none", 13, INK, 'stroke-dasharray="1 21"'), P(track, "none", 8, "#fff", 'stroke-dasharray="1 21"'),
    // Windrose
    G(1494, 868, 1, C(0, 0, 60, CREAM, 5), C(0, 0, 46, "none", 2), times(4, i => D(i * 90 + 45, P("M0 -38L8 -8L0 0L-8 -8Z", PINK, 3))), times(4, i => D(i * 90, P("M0 -54L11 -10L0 0Z", RED, 3) + P("M0 -54L-11 -10L0 0Z", "#fff", 3))), T(0, -66, "N", 26)),
    region(238, 952, t("Bucht des Posteingangs"), 34, INK, { turn: -3, fit: 420 }), region(700, 76, t("Server-Archipel"), 34, INK, { turn: 2 }), region(1290, 112, t("Kap Noreply"), 40, INK, { turn: -3 }),
    sign(214, 520, t("Königreich Vorkasse")), sign(622, 424, t("Phishing-Gründe"), 19, "#fff", { turn: -6, ...night }), sign(640, 310, t("Casino-Riff")), sign(966, 256, t("Pillen-Atoll")), sign(868, 470, t("Serverfarm")), sign(600, 832, t("Kettenbrief-Inseln")), sign(764, 730, t("Friedhof der Pakete")), sign(956, 798, t("Newsletter-Nebel")),
    sign(1046, 414, t("Firewall"), 21), sign(1258, 400, t("Cookie-Klippen")), sign(1124, 356, t("nicht gefunden"), 18, CREAM, { halo: "" }), T(1232, 790, t("Hier sind Daemons"), 26, "#fff", { turn: -3, ...night }), sign(1462, 706, t("Strudel der Abwesenheit"), 18), sign(954, 446, t("Flaschenpost"), 16), sign(218, 754, "127.0.0.1"), sign(1494, 958, "SMTP", 18),
    // Kartenrand
    R(9, 9, 1582, 982, "none", 18, 0, CREAM), P("M9 9H1591V991H9Z", "none", 12, INK, 'stroke-dasharray="40 40" stroke-linecap="butt"'), R(20, 20, 1560, 960, "none", 4, 0), R(2, 2, 1596, 996, "none", 4, 0),
    ].join("");
  },
};
