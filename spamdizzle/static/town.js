// Karte 2, Level 37 bis 72: Bad Klischee, der Kurort aller alten Maschen. Vorn wohnen die neuen, hinten die von 1970.

import { INK } from "./art.js";
import { t } from "./core.js";
import { dice } from "./match.js";
import { BLUE, C, CREAM, D, G, GLASS, GOLD, GREEN, ORANGE, P, PINK, R, RED, STEEL, T, VIOLET, WOOD, blob, letter, palm, pill, region, route, sign, smooth, times } from "./pen.js";

const SAND = "#ffd79a", DUNE = "#ffc677", PARK = "#9bdcae", TAR = "#5a4a5e";
const A = smooth([[80, 246], [250, 252], [430, 226], [620, 244], [800, 262], [980, 238], [1160, 222], [1330, 236], [1470, 282], [1520, 390], [1450, 490]]);
const B = smooth([[1450, 490], [1290, 520], [1110, 498], [930, 522], [750, 540], [560, 512], [380, 502], [210, 516], [100, 590], [110, 710]]);
const E = smooth([[110, 710], [230, 786], [410, 796], [600, 772], [790, 790], [980, 806], [1160, 784], [1330, 760], [1490, 790]]);
const bare = { halo: "" }, print = { halo: "", plain: true };
const windows = (n, m, x, y, dx, dy, w = 16, h = 16, an = GLASS) => times(n * m, i => R(x + i % n * dx, y + Math.floor(i / n) * dy, w, h, i % 5 === 3 ? GOLD : an, 3, 2));
const cactus = (x, y, s = 1, more = "") => G(x, y, s, P("M-10 0V-44Q-10 -56 0 -56Q10 -56 10 -44V0ZM-10 -20H-22Q-28 -20 -28 -36M10 -28H20Q28 -28 28 -42", "#5fbf7a", 5), P("M-10 -18H-20Q-27 -18 -27 -36M10 -26H18Q27 -26 27 -42", "none", 9, INK), P("M-10 -18H-20Q-27 -18 -27 -35M10 -26H18Q27 -26 27 -41", "none", 4, "#5fbf7a"), more);
const car = (x, y, color, s = 1, g = 0) => G(x, y, s, D(g, P("M-26 4V-8H-14L-6 -20H12L20 -8H28V4Z", color, 4), R(-4, -17, 13, 8, GLASS, 0, 1), C(-14, 5, 6, INK, 0), C(16, 5, 6, INK, 0), C(-14, 5, 2.500, "#fff", 0), C(16, 5, 2.500, "#fff", 0)));
const bulbs = (x, y, w, h, n) => times(n, i => C(x - w / 2 + w * i / (n - 1), y - h / 2, 3.500, i % 2 ? "#fff" : GOLD, 2) + C(x - w / 2 + w * i / (n - 1), y + h / 2, 3.500, i % 2 ? GOLD : "#fff", 2));
const viking = [P("M-26 -14Q-47 -18 -43 -44Q-36 -27 -16 -29Z", CREAM), P("M26 -14Q47 -18 43 -44Q36 -27 16 -29Z", CREAM), P("M-30 -10Q-30 -40 0 -40Q30 -40 30 -10Z", STEEL), R(-28, -8, 56, 24, "#ffd9a0", 5, 2), P("M-32 0Q-34 45 0 45Q34 45 32 0Q25 11 13 10Q0 3 -13 10Q-25 11 -32 0Z", "#e0702f"), R(-33, -16, 66, 11, "#f7c232", 5, 2), C(-13, 2, 4, INK, 0), C(13, 2, 4, INK, 0)].join("");
const TRAIL = route(A, B, E), { track } = TRAIL;

export const WORLD = {
  name: t("Bad Klischee"), ground: SAND, ...TRAIL,
  places: [
    [t("Bad Klischee"), t("Kurort seit 1978. Hier wird jeder Geldbeutel schlank."), 96, 150, 64],
    [t("Callcenter der falschen Techniker"), t("„Ihr Computer hat Viren!“ Welcher Computer, klären wir am Telefon."), 356, 130, 84],
    [t("Krypto-Mine"), t("Zehn Prozent Rendite am Tag. Abgebaut werden die Anleger."), 652, 142, 70],
    [t("Zoll für nichts"), t("1,99 € für ein Paket, das du nie bestellt hast. Der Zoll weiß auch von nichts."), 868, 140, 72],
    [t("Gutschein-Chef"), t("„Bin in einer Besprechung. Kauf schnell Guthabenkarten.“ Der echte Chef ist im Urlaub."), 1066, 118, 62],
    [t("Fast geschenkt"), t("97 % Rabatt. Geliefert werden die übrigen drei."), 1280, 130, 70],
    [t("Nur noch heute!"), t("Das Angebot endet um Mitternacht. Jede Nacht."), 1500, 130, 62],
    [t("Enkeltrick"), t("„Hallo Oma, neue Nummer!“ Oma hat gar keine Enkel. Oma hat Zeit."), 100, 398, 62],
    [t("Bank (nur vorne)"), t("Sieht aus wie deine Bank. Von der Seite sieht sie aus wie Sperrholz."), 290, 392, 70],
    [t("Hier abmelden"), t("Der Ausgang ist gleich da. Beim letzten Mal war er es auch."), 512, 384, 72],
    [t("Virenklinik"), t("Kostenlose Diagnose in drei Sekunden: siebenundvierzig Viren. Immer."), 742, 392, 78],
    [t("Singles aus deiner Nähe"), t("Drei Kakteen, alle 29. Sie beißen nicht, sie stechen nur."), 958, 400, 72],
    [t("Jack Pott"), t("Zwei Siebenen, eine Sechs. Seit elf Jahren ganz knapp."), 1160, 380, 68],
    [t("Modem, 1994"), t("Wenn es pfeift, ist es im Internet. Wenn jemand telefoniert, nicht mehr."), 1352, 380, 72],
    [t("Großrechner, 1978"), t("Zwei Tonnen, viele Lämpchen und weniger Speicher als deine Zahnbürste."), 262, 644, 74],
    [t("Prinzenpalast"), t("Vorne Gold, hinten Garage. Besichtigung gegen eine winzige Gebühr."), 480, 648, 78],
    [t("Pumpen-Denkmal"), t("Zu Ehren aller, die daran geglaubt haben. Es ist nur Luft."), 720, 640, 68],
    [t("Apotheke Ohne-Rezept"), t("Die blauen sind Pfefferminz. Die roten auch."), 906, 650, 74],
    [t("Original-Kopien"), t("Luxusuhren für 49 €. Gehen zweimal am Tag ganz genau."), 1086, 640, 66],
    [t("Vorher, nachher"), t("Links die Dose, rechts dieselbe Dose mit Perücke. Dazwischen liegen 89 €."), 1254, 640, 70],
    [t("Gewonnen, ohne Los"), t("Du hast nie gespielt. Trotzdem der Hauptpreis: eine Greencard. Verlost wird seit 1994."), 1440, 640, 62],
    [t("Reiche Onkel"), t("Hier ruhen Verwandte, von denen du nie gehört hast. Erben melden sich bitte mit Kontonummer."), 100, 900, 64],
    [t("Kettenbriefbaum"), t("Trägt zehnfach. Wer keinen Ableger pflanzt, hat sieben Jahre lang Laub."), 300, 896, 60],
    [t("Doktor in 5 Minuten"), t("Ohne Prüfung, ohne Anwesenheit. Das Mensaessen ist trotzdem schlecht."), 520, 906, 62],
    [t("Tintenquelle"), t("Teurer als Champagner. Versiegt immer mitten auf Seite zwei."), 742, 910, 60],
    [t("Kreisel ohne Ausfahrt"), t("Einmal angemeldet, für immer unterwegs."), 960, 914, 66],
    [t("Kein Schneeballsystem"), t("Es ist eine Pyramide. Steht doch da."), 1160, 916, 62],
    [t("Café am Fjord, 1970"), t("Dose mit Ei, Dose mit Speck, Dose mit Dose. Bitte nicht mitsingen."), 1420, 906, 74],
  ],
  beings: () => [
    [718, 110, 90, 130, "bob", G(0, -2, 1, D(24, P("M-13 26L-24 42L-6 36ZM13 26L24 42L6 36Z", RED, 4), P("M0 -44Q20 -28 17 30H-17Q-20 -28 0 -44Z", GOLD, 5), C(0, -6, 10, "#ffe98a", 4), P("M-9 36Q0 66 9 36Z", ORANGE, 4)))],
    [1500, 130, 150, 160, "shake", G(0, 8, 1.1, C(0, -10, 40, "#fff", 5), P("M0 -10V-34M0 -10L16 -2", "none", 5), P("M-20 26L-30 46M20 26L30 46", "none", 7), C(-26, -46, 13, RED, 5), C(26, -46, 13, RED, 5), P("M52 -30q12 14 2 34M-52 -30q-12 14 -2 34", "none", 5, RED))],
    [958, 370, 110, 90, "beat", G(0, 34, 1, P("M0 -36C-34 -66 -52 -28 0 -2C52 -28 34 -66 0 -36Z", RED), T(0, -24, "?", 26, "#fff", bare))],
    [222, 330, 40, 40, "flutter", letter(0, 0, .16, -20)], [830, 330, 40, 40, "flutter", letter(0, 0, .16, 14)], [1050, 316, 40, 40, "flutter", letter(0, 0, .16, -8)], [812, 594, 40, 40, "flutter", letter(0, 0, .16, 18)], [1290, 846, 40, 40, "flutter", letter(0, 0, .16, -14)],
  ],
  draw() {
    const random = dice(77);
    return [
    R(0, 0, 1600, 1000, SAND, 0, 0), times(16, i => P(blob(random() * 1600, random() * 1000, 60 + random() * 120, 30 + random() * 50, i + 3, 10, .2), DUNE, 0, "", 'opacity=".45"')),
    P(blob(700, 392, 760, 74, 5, 18, .08), "#ffe6bd", 0), P(blob(860, 650, 700, 78, 9, 18, .08), PARK, 0, "", 'opacity=".75"'), P(blob(760, 905, 760, 74, 6, 18, .08), "#ffe6bd", 0), P(blob(840, 118, 700, 80, 16, 18, .08), "#ffe6bd", 0),
    P(track, "none", 66), P(track, "none", 56, TAR), P(track, "none", 5, GOLD, 'stroke-dasharray="20 18" stroke-linecap="butt"'),
    // Ortsschild
    G(96, 150, 1, P("M-44 60V10M44 60V10", "none", 9), R(-74, -34, 148, 66, GOLD, 5, 8), T(0, -6, t("Bad Klischee"), 21, INK, { ...bare, fit: 134 }), T(0, 18, t("Partnerstadt: blockiert"), 13, INK, { ...print, fit: 134 })),
    // Callcenter
    G(356, 134, 1, R(-118, -52, 236, 104, "#e8eef6", 5, 5), R(-118, -52, 236, 24, BLUE, 5, 5), T(-58, -34, "SUPPORT 24/7", 16, "#fff", print), times(6, i => G(-93 + i * 37, 14, 1, R(-14, -30, 28, 30, GLASS, 3, 2), C(0, -14, 7, ["#ffd9a0", "#c98a5a", "#ffe3c4"][i % 3], 2.500), P("M-8 -14A8 8 0 0 1 8 -14", "none", 3), C(-8, -12, 3, RED, 0))), R(-16, 22, 32, 30, "#8a2338", 4, 2), G(62, 6, .8, P("M-46 -52A46 46 0 0 1 46 -52", "none", 16), P("M-46 -52A46 46 0 0 1 46 -52", "none", 8, RED), R(-60, -72, 24, 34, INK, 0, 8), R(36, -72, 24, 34, INK, 0, 8), P("M-48 -40Q-48 -20 -22 -20", "none", 6)), P("M132 -40q14 12 0 28M146 -50q24 22 0 48M-132 -40q-14 12 0 28M-146 -50q-24 22 0 48", "none", 5, RED)),
    // Krypto-Mine
    G(652, 150, 1, P("M-92 52Q-70 -20 -30 -30Q0 -60 34 -26Q74 -14 92 52Z", "#b58ad8", 5), P("M-26 52V20Q-26 -6 0 -6Q26 -6 26 20V52Z", INK, 0), P("M-34 52V16M34 52V16M-40 12H40", "none", 9, WOOD), P("M-18 52L-10 40H10L18 52", "none", 4, STEEL)),
    // Paketzoll
    G(868, 140, 1, R(-90, -34, 66, 86, "#fff", 5, 3), R(-90, -34, 66, 18, RED, 5, 3), R(-78, -8, 42, 26, GLASS, 4, 2), C(-10, 10, 8, INK, 0), P("M-10 46V6", "none", 9), D(-14, R(-14, 4, 110, 13, "#fff", 4, 5), times(4, i => P(`M${2 + i * 24} 6h11l-5 9h-11z`, RED, 0))), G(52, 44, 1, R(-30, -30, 34, 30, WOOD, 4, 2), R(2, -24, 30, 24, "#dba168", 4, 2), R(-16, -56, 32, 27, "#dba168", 4, 2), P("M-13 -30V0M17 -24V0M0 -56V-30", "none", 4, "#ffe6bd"))),
    // Chef
    G(1062, 116, 1, R(-46, -74, 92, 150, "#8fb3c4", 5, 4), windows(3, 4, -34, -40, 26, 25, 16, 15), R(-14, 54, 28, 22, INK, 0, 2), R(-38, -66, 76, 18, INK, 0, 3), T(0, -52, t("CHEF"), 15, GOLD, { ...print, fit: 68 }), G(76, 46, .9, R(-24, -16, 48, 32, PINK, 4, 5), P("M-24 -4H24M0 -16V16", "none", 4), P("M0 -16Q-16 -32 -14 -16ZM0 -16Q16 -32 14 -16Z", RED, 3))),
    // Fake-Shop
    G(1280, 134, 1, R(-74, -34, 148, 84, "#fff", 5, 4), P("M-84 -34L-72 -62H72L84 -34Z", VIOLET, 5), times(4, i => P(`M${-66 + i * 38} -34L${-58 + i * 34} -62h17l${-3 + i * 2} 28Z`, "#fff", 0)), P("M-84 -34L-72 -62H72L84 -34Z", "none", 5), R(-62, -20, 78, 48, GLASS, 4, 2), T(-23, 14, "-97 %", 21, RED, { halo: "#fff" }), R(28, -20, 34, 70, "#8a2338", 4, 2), G(-88, 40, .7, P("M-20 -14H20L24 26H-24Z", GOLD, 6), P("M-10 -14Q-10 -30 0 -30Q10 -30 10 -14", "none", 5))),

    // Enkeltrick
    G(84, 398, 1, R(-30, -62, 60, 118, RED, 5, 6), R(-20, -44, 40, 66, GLASS, 4, 3), P("M0 -44V22M-20 -11H20", "none", 3), R(-22, -58, 44, 10, "#fff", 0, 2), P("M-10 -26Q0 -36 10 -26", "none", 6), P("M36 -50h84q8 0 8 8v24q0 8 -8 8H60l-18 14v-14h-6Z", "#fff", 4), T(81, -30, t("Hallo Oma,"), 14, INK, { ...print, fit: 86 }), T(81, -15, t("neue Nummer!"), 14, INK, { ...print, fit: 86 })),
    // Bank, nur Fassade
    G(290, 392, 1, P("M86 -20L122 56M86 10L104 56", "none", 9, WOOD), P("M-78 -24L0 -66L78 -24Z", "#fff", 5), R(-78, -24, 156, 14, "#fff", 5, 2), times(4, i => R(-66 + i * 38, -10, 18, 54, "#fff", 4, 2)), R(-84, 44, 168, 14, "#fff", 5, 2), T(0, -32, t("BANK"), 17, INK, { ...print, fit: 74 }), R(-10, 6, 20, 38, "#8a2338", 0, 2)),
    // Abmelde-Labyrinth
    G(512, 384, 1, R(-80, -66, 160, 130, "#7fce8a", 5, 6), P("M-60 -46H20M40 -46H60V44H-60V-26H-20M-40 24V-6H0V-26H40V24H-20M20 4H0V24", "none", 13, "#3f9a58"), P("M-60 -46H20M40 -46H60V44H-60V-26H-20M-40 24V-6H0V-26H40V24H-20M20 4H0V24", "none", 4, "#8fe0a0"), C(29, 14, 5, RED, 0)),
    // Virenklinik
    G(742, 396, 1, R(-84, -62, 168, 104, "#e8eef6", 5, 8), R(-72, -50, 144, 76, "#1d3b8a", 4, 4), R(-52, -38, 104, 52, "#fff", 4, 3), R(-52, -38, 104, 14, RED, 4, 3), P("M44 -35l8 8m0 -8l-8 8", "none", 3, "#fff"), T(0, -8, t("{0} Viren", 47), 17, RED, { ...print, fit: 94 }), R(-22, -3, 44, 13, GREEN, 3, 3), P("M-20 42L-30 60H30L20 42Z", STEEL, 5), ...[[-104, -20, GREEN], [104, -46, VIOLET], [108, 26, ORANGE]].map(([x, y, c]) => G(x, y, .9, times(8, i => D(i * 45, P("M0 -13V-22", "none", 4))), C(0, 0, 14, c, 4), C(-5, -2, 2.500, INK, 0), C(5, -2, 2.500, INK, 0), P("M-5 6q5 -4 10 0", "none", 2.500)))),
    // Singles
    G(958, 398, 1, cactus(-60, 56, 1, C(0, -58, 6, PINK, 3)), cactus(0, 58, .95, P("M-9 -50L-16 -62L-2 -55L0 -57L2 -55L16 -62L9 -50Z", VIOLET, 3)), cactus(60, 56, 1, C(-4, -40, 2.500, INK, 0) + C(4, -40, 2.500, INK, 0) + P("M-4 -32Q0 -28 4 -32", "none", 3) + P("M-13 -54H13M-8 -54V-66H8V-54", INK, 5))),
    // Casino
    G(1160, 380, 1, R(-62, -46, 124, 112, RED, 5, 12), P("M-62 -30Q-62 -76 0 -76Q62 -76 62 -30Z", GOLD, 5), T(0, -44, "JACK POTT", 18, INK, bare), R(-48, -22, 96, 44, "#fff", 5, 4), P("M-16 -22V22M16 -22V22", "none", 4), T(-32, 9, "7", 28, RED, bare), T(0, 9, "7", 28, RED, bare), T(32, 11, "6", 28, BLUE, bare), R(-34, 36, 68, 14, INK, 0, 4), P("M62 10H78V-26", "none", 7), C(78, -32, 10, GOLD, 5), bulbs(0, 28, 104, 0, 9)),
    // Modem 1994
    G(1352, 384, .92, R(-78, -30, 156, 66, "#e9dfc8", 5, 8), P("M-58 -30Q-60 -66 -22 -66H22Q60 -66 58 -30L30 -26Q30 -44 14 -44H-14Q-30 -44 -30 -26Z", "#4a4f66", 5), times(5, i => C(-56 + i * 18, 16, 6, i % 2 ? GREEN : RED, 3)), P("M44 14h22", "none", 5), P("M-92 -44q-12 10 0 22M-106 -52q-20 18 0 38M92 -44q12 10 0 22M106 -52q20 18 0 38", "none", 5, VIOLET)),
    // Grossrechner 1978
    G(262, 646, .92, R(-88, -70, 74, 136, "#8fb3c4", 5, 5), R(-14, -70, 100, 136, "#a9c8d6", 5, 5), C(-51, -40, 18, "#fff", 4), C(-51, 4, 18, "#fff", 4), C(-51, -40, 6, RED, 0), C(-51, 4, 6, RED, 0), times(15, i => C(4 + i % 5 * 16, -48 + Math.floor(i / 5) * 16, 5, [GOLD, RED, GREEN, "#fff"][i * 7 % 4], 2)), R(-2, 4, 76, 14, INK, 0, 3), P("M8 18V52q10 6 20 0t20 0t16 0V18Z", "#fff", 4), P("M16 30H56M16 40H46", "none", 3, "#b9cdd4")),
    // Palast des Prinzen
    G(480, 654, 1, P("M-88 60V-4H-52V60M52 60V-4H88V60", "#ffe98a", 5), R(-88, -4, 36, 64, "#ffe98a", 5, 2), R(52, -4, 36, 64, "#ffe98a", 5, 2), R(-52, -20, 104, 80, "#fff3c4", 5, 2), P("M-94 -4Q-92 -34 -70 -48Q-48 -34 -46 -4ZM46 -4Q48 -34 70 -48Q92 -34 94 -4Z", VIOLET, 5), P("M-40 -20Q-44 -54 0 -84Q44 -54 40 -20Z", GOLD, 5), P("M0 -84V-98M-70 -48V-58M70 -48V-58", "none", 4), P("M0 -98l18 6l-18 7Z", RED, 3), times(4, i => P(`M-34 ${8 + i * 13}H34`, "none", 4, "#d9b8f2")), R(-34, 4, 68, 56, "none", 5, 2), times(3, i => P(`M-33 ${18 + i * 14}H33`, "none", 4)), G(112, 48, .8, P("M-24 14Q-26 -12 -8 -16L-12 -26H12L8 -16Q26 -12 24 14Z", WOOD, 5), T(0, 10, "€", 22, INK, print))),
    // Luftpumpe
    G(706, 650, 1, R(-46, 52, 92, 14, STEEL, 5, 3), R(-15, -28, 30, 82, RED, 5, 4), P("M-9 -18V44", "none", 5, "#ff9aac"), P("M0 -28V-66", "none", 10), P("M0 -28V-66", "none", 4, STEEL), P("M-30 -68H30", "none", 16), P("M-30 -68H30", "none", 7, "#3b86c5"), P("M15 40Q58 46 56 10", "none", 9), P("M15 40Q58 46 56 10", "none", 3, "#8a6f77"), P("M56 14Q24 -20 40 -56Q58 -84 82 -62Q104 -30 62 14Z", PINK, 5), P("M54 -56Q50 -46 52 -34", "none", 5, "#fff"), P("M52 14H66L62 22H56Z", RED, 3)),
    // Apotheke
    G(906, 652, 1, R(-70, -30, 140, 92, "#fff", 5, 5), P("M-78 -30H78V-46H-78Z", GREEN, 5), R(-14, 20, 28, 42, "#8a2338", 4, 2), R(-58, -14, 34, 30, GLASS, 4, 2), R(24, -14, 34, 30, GLASS, 4, 2), G(0, -66, 1, P("M-9 -20H9V-9H20V9H9V20H-9V9H-20V-9H-9Z", GREEN, 5)), pill(-92, 48, -30, BLUE), pill(96, 40, 40, BLUE), pill(-96, 14, 60, RED, .8), pill(102, 4, -20, GOLD, .8), pill(-41, 3, 20, BLUE, .55), pill(41, 3, -20, RED, .55)),
    // Uhren
    G(1086, 640, 1, R(-30, -36, 60, 112, "#e8c795", 5, 3), P("M-38 -36L0 -78L38 -36Z", "#8a2338", 5), C(0, -4, 23, "#fff", 5), P("M0 -4V-20M0 -4H12M0 -4L-10 6", "none", 4), P("M-14 40H14M-9 47H9", "none", 3), R(-14, 54, 28, 22, INK, 0, 2), ...[[-62, 34, GOLD], [64, 30, STEEL]].map(([x, y, c]) => G(x, y, 1, R(-8, -34, 16, 68, c === GOLD ? "#8a5a2a" : INK, 4, 4), C(0, 0, 17, c, 4), C(0, 0, 10, "#fff", 3), P("M0 0V-6M0 0H5", "none", 2.500)))),
    // Vorher, nachher
    G(1254, 636, 1, P("M-44 76V30M44 76V30", "none", 9), R(-84, -52, 168, 88, "#fff", 5, 4), P("M0 -52V36", "none", 4), G(-42, 6, 1, R(-22, -20, 44, 42, STEEL, 4, 6), P("M-9 -2h.1M9 -2h.1", "none", 6), P("M-8 11Q0 5 8 11", "none", 3)), G(42, 8, 1, R(-14, -22, 28, 42, STEEL, 4, 6), P("M-16 -18Q-22 -42 0 -40Q22 -42 16 -18Q6 -28 -16 -18Z", "#8a5a2a", 4), P("M-5 -2h.1M5 -2h.1", "none", 6), P("M-6 8Q0 15 6 8Z", INK, 3))),
    // Lotto
    G(1440, 640, 1, P("M-40 62L-20 26M40 62L20 26M-50 64H50", "none", 9), C(0, -12, 50, GLASS, 5), ...[[-20, 6, RED, 6], [10, 14, BLUE, 49], [26, -8, GOLD, 13], [-6, -16, GREEN, 7], [-28, -20, VIOLET, 3], [10, -38, PINK, 42]].map(([x, y, c, n]) => C(x, y, 13, c, 3) + T(x, y + 5, n, 13, c === GOLD ? INK : "#fff", print)), P("M50 -12H70V4", "none", 7), P("M-36 -34Q-26 -50 -8 -52", "none", 5, "#fff")),
    // Friedhof der Onkel
    G(100, 900, 1, ...[[-50, 10, .9], [0, 0, 1.1], [52, 12, .9]].map(([x, y, s], i) => G(x, y, s, P("M-20 38V-10Q-20 -32 0 -32Q20 -32 20 -10V38Z", ["#d8d4e6", "#e8e4f2", "#d8d4e6"][i], 5), T(0, -4, "RIP", 12, INK, print), T(0, 14, ["€€", "€€€", "€"][i], 12, INK, print))), P("M-84 50Q-40 34 0 44T84 46V56H-84Z", GREEN, 4)),
    // Kettenbrief-Baum
    G(300, 906, 1, P("M-9 56Q-2 20 -8 -6H10Q4 20 11 56Z", WOOD, 5), P(blob(0, -26, 62, 42, 12, 10, .1), "#5fbf7a", 5), letter(-32, -32, .24, -14), letter(2, -46, .24, 8), letter(32, -28, .24, 18), letter(-6, -14, .24, -6)),
    // Titel-Uni
    G(520, 906, 1, R(-70, -10, 140, 66, "#ffd9df", 5, 3), P("M-78 -10L0 -48L78 -10Z", "#c0506a", 5), R(-12, 20, 24, 36, INK, 0, 3), windows(2, 1, -56, 8, 94, 0, 22, 22), T(0, -18, "Dr.", 17, "#fff", bare), P("M-26 -54L0 -66L26 -54L0 -42ZM22 -52V-36", INK, 3)),
    // Tintenbrunnen
    G(742, 916, 1, `<ellipse cx="0" cy="30" rx="70" ry="20" fill="${STEEL}" stroke="${INK}" stroke-width="5"/><ellipse cx="0" cy="26" rx="58" ry="13" fill="#2c4fc4" stroke="${INK}" stroke-width="3"/>`, R(-9, -26, 18, 52, STEEL, 4, 3), P("M-8 -30Q-34 -56 -44 16M8 -30Q34 -56 44 16M0 -30V-54", "none", 9), P("M-8 -30Q-34 -56 -44 16M8 -30Q34 -56 44 16M0 -30V-54", "none", 4, "#5b86ff"), G(0, -30, .8, P("M-22 -8H22V8H-22Z", STEEL, 5))),
    // Kreisverkehr
    G(960, 914, 1, `<ellipse rx="92" ry="52" fill="${TAR}" stroke="${INK}" stroke-width="5"/><ellipse rx="68" ry="34" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="12 10"/><ellipse rx="42" ry="19" fill="${GREEN}" stroke="${INK}" stroke-width="5"/>`, letter(0, -10, .36, -6), car(-62, 24, RED, .72, 14), car(58, 28, GOLD, .72, -14), car(4, -38, BLUE, .72)),
    // Affiliate-Pyramide
    G(1160, 920, 1, P("M-74 46L0 -58L74 46Z", GOLD, 5), P("M-49 12H49M-25 -22H25", "none", 5), ...[[0, -32], [-14, 0], [14, 0], [-34, 34], [-11, 34], [11, 34], [34, 34]].map(([x, y], i) => C(x, y - 7, 5, i ? "#ffd9a0" : RED, 3) + P(`M${x - 7} ${y + 6}Q${x} ${y - 6} ${x + 7} ${y + 6}Z`, i ? "#fff" : RED, 3))),
    // Cafe am Fjord 1970
    G(1400, 910, 1.05, R(-70, -30, 140, 76, "#9ccfba", 5, 3), P("M-80 -30H80L66 -56H-66Z", RED, 5), times(4, i => P(`M${-46 + i * 31} -56L${-54 + i * 36} -30`, "none", 9, "#fff")), R(-56, -14, 58, 36, GLASS, 4, 2), R(18, -14, 32, 60, "#8a2338", 4, 2), G(-27, 12, .42, viking)), G(1514, 924, .85, R(-26, -34, 52, 60, STEEL, 5, 10), C(0, -30, 25, STEEL, 5), P("M-26 -6H26V14H-26Z", RED, 0), R(-26, -34, 52, 60, "none", 5, 10), P("M0 -2Q7 4 5 9Q0 13 -5 9Q-7 4 0 -2Z", "#fff", 0)),
    palm(196, 208, .7), palm(1562, 260, .8), palm(406, 452, .7), palm(1238, 470, .7), palm(626, 462, .6), palm(594, 724, .6), palm(1012, 730, .6), palm(1540, 716, .8), palm(34, 830, .8), palm(410, 960, .7), palm(630, 966, .6), palm(1068, 972, .6), cactus(500, 200, .5), cactus(760, 196, .5), cactus(1390, 196, .5), cactus(850, 980, .5), cactus(1260, 970, .5),
    ...[[1340, 560, 20], [360, 590, -14], [190, 876, 24], [420, 846, 12]].map(([x, y, g]) => letter(x, y, .16, g)),
    region(752, 318, t("Neustadt")), region(376, 574, t("Altstadt"), 32), region(1262, 850, t("Gründerviertel"), 30),
    sign(340, 64, t("Callcenter der falschen Techniker"), 18, INK, { fit: 330 }), sign(646, 68, t("Krypto-Mine")), sign(870, 74, t("Zoll für nichts")), sign(1062, 32, t("Gutschein-Chef"), 17), sign(1282, 60, t("Fast geschenkt"), 17), sign(1500, 216, t("Nur noch heute!"), 18),
    sign(110, 326, t("Enkeltrick"), 17), sign(284, 464, t("Bank (nur vorne)"), 18), sign(512, 306, t("Hier abmelden"), 18), sign(742, 474, t("Virenklinik")), sign(958, 474, t("Singles aus deiner Nähe"), 17), sign(1352, 446, t("Modem, 1994"), 18),
    sign(256, 730, t("Großrechner, 1978"), 17, INK, { fit: 180 }), sign(480, 738, t("Prinzenpalast"), 17), sign(706, 738, t("Pumpen-Denkmal"), 17, INK, { fit: 176 }), sign(902, 738, t("Apotheke Ohne-Rezept"), 17, INK, { fit: 196 }), sign(1088, 738, t("Original-Kopien"), 17, INK, { fit: 160 }), sign(1262, 738, t("Vorher, nachher"), 17), sign(1440, 722, t("Gewonnen, ohne Los"), 17),
    sign(100, 976, t("Reiche Onkel"), 17), sign(300, 982, t("Kettenbriefbaum"), 17), sign(520, 984, t("Doktor in 5 Minuten"), 17, INK, { fit: 200 }), sign(742, 976, t("Tintenquelle"), 17), sign(956, 988, t("Kreisel ohne Ausfahrt"), 16, INK, { fit: 190 }), sign(1160, 986, t("Kein Schneeballsystem"), 16, INK, { fit: 200 }), sign(1400, 976, t("Café am Fjord, 1970"), 18),
    ].join("");
  },
};
