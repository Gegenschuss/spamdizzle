// Die letzte Karte: Was in drei Kapiteln gefressen wurde, liegt hier noch einmal auf einem Teller. Zwölf Level, vom Tellerrand bis auf den Gipfel.

import { INK } from "./art.js";
import { t } from "./core.js";
import { dice } from "./match.js";
import { C, CREAM, G, GOLD, GREEN, O, P, PINK, R, RED, STEEL, T, WOOD, blob, box, cut, letter, line, pill, region, sign, smooth, times } from "./pen.js";

const PUREE = "#ffe08a", BRIGHT = "#fff0ba", SHADE = "#eec25f", GRAVY = "#8a4a24", SHINE = "#b5683a", PEA = "#7ed957";
const WAY = smooth([[250, 640], [400, 760], [620, 810], [860, 806], [1080, 750], [1220, 640], [1150, 540], [960, 560], [740, 590], [560, 540], [600, 430], [760, 400], [950, 410], [1010, 330], [900, 270], [790, 250]]);
const legs = cut(WAY, 11), stops = [legs[0][0], ...legs.map(leg => leg.at(-1))], track = line(WAY);
const pea = (x, y, size = 1) => G(x, y, size, C(0, 0, 22, PEA, 5), P("M-9 -8q4 -7 11 -7", "none", 5, "#d8ffc4"));
const sprig = (x, y, size = 1) => G(x, y, size, P("M0 0V-40", "none", 9), P("M0 0V-40", "none", 4, GREEN), C(-16, -46, 16, GREEN, 5), C(16, -46, 16, GREEN, 5), C(0, -64, 18, "#4fc96f", 5));

export const WORLD = {
  name: t("Das große Püree"), ground: "#f3d3da", legs, stops, track,
  places: [
    [t("Soßensee"), t("Schwimmen erlaubt, Tunken erwünscht."), 806, 196, 66],
    [t("Klumpen"), t("War einmal eine Betreffzeile. Rührt sich nicht mehr."), 1090, 440, 56],
    [t("Petersilienwald"), t("Nur Dekoration. Steht überall dabei und macht nie etwas."), 470, 640, 64],
    [t("Die Erbse"), t("Das erste Gemüse seit dem Sommer. Die Bakterien kommen in Reisebussen."), 1330, 760, 60],
    [t("Gabel"), t("Hier wollte schon einmal jemand aufräumen."), 1160, 250, 70],
  ],
  beings: () => [
    [806, 196, 90, 60, "bob", G(0, 8, .7, letter(0, 0, .8, -12))], [1330, 746, 110, 110, "bob", G(0, 10, 1.7, C(0, 0, 22, PEA, 4), P("M-9 -8q4 -7 11 -7", "none", 4, "#d8ffc4"), C(-7, 2, 2.6, INK, 0), C(7, 2, 2.600, INK, 0), P("M-5 8Q0 12 5 8", "none", 2.500))],
    [330, 470, 70, 60, "bob", pill(0, 0, 24, "#4b86f5", 1.1)], [690, 700, 60, 56, "bob", box(0, 0, .8, -10)],
  ],
  draw() {
    const random = dice(117), wisp = (x, y) => P(`M${x} ${y}q-22 -26 0 -52t0 -52`, "none", 10, "#fff", 'opacity=".75"');
    return [
      // Tischtuch
      R(0, 0, 1600, 1000, "#f3d3da", 0, 0), times(9, i => R(i * 200, 0, 100, 1000, "#e9a9b6", 0, 0)), times(5, i => `<rect x="0" y="${i * 200}" width="1600" height="100" fill="#d4566f" opacity=".32"/>`),
      // Teller
      O(790, 610, 742, 372, "#00000022", 0), O(790, 580, 740, 370, "#fff", 8), O(790, 580, 640, 306, "#f4f7fa", 5, "#c9d4da"), times(18, i => { const a = i / 18 * Math.PI * 2; return O(Math.round(790 + Math.cos(a) * 690), Math.round(580 + Math.sin(a) * 338), 13, 8, i % 2 ? "#4b86f5" : RED, 0); }),
      // Der Berg in drei Stufen
      P(blob(770, 640, 590, 232, 5, 17, .07), SHADE, 8), P(blob(770, 612, 574, 214, 5, 17, .07), PUREE, 0), P(blob(800, 480, 400, 170, 12, 15, .08), SHADE, 7), P(blob(800, 456, 388, 158, 12, 15, .08), BRIGHT, 0), P(blob(830, 320, 240, 130, 21, 13, .08), SHADE, 7), P(blob(830, 300, 230, 118, 21, 13, .08), "#fff7d6", 0),
      times(26, () => { const a = random() * 6.3, r = .45 + random() * .45, x = 770 + Math.cos(a) * 540 * r, y = 640 + Math.sin(a) * 180 * r; return P(`M${x.toFixed(0)} ${y.toFixed(0)}q22 -16 46 -2`, "none", 6, SHADE); }),
      // Soße: oben der See, dann läuft sie herunter
      P("M690 196Q700 144 806 142Q920 144 926 196Q930 232 880 240Q884 300 862 318Q842 322 840 284Q838 250 806 250Q776 252 770 300Q764 356 742 352Q722 344 730 292Q732 252 716 240Q688 226 690 196Z", GRAVY, 7), P("M722 184Q760 158 824 160", "none", 9, SHINE), P("M760 268V300M858 262V288", "none", 7, SHINE),
      P("M300 590Q250 600 236 650Q230 690 262 690Q300 684 330 640Q352 600 300 590Z", GRAVY, 6), P("M262 634Q276 612 300 612", "none", 7, SHINE),
      // Beilagen
      G(1360, 520, 1, P("M-90 40Q-120 -10 -70 -32L70 -78Q116 -88 124 -46Q126 -14 88 0L-46 58Q-76 66 -90 40Z", "#c2603a", 7), P("M-54 -12L-34 26M-6 -30L14 10M44 -48L62 -10", "none", 7, "#7d3416")),
      sprig(430, 640), sprig(480, 660, 1.2), sprig(524, 636, .9), pea(1262, 812), pea(1392, 820, .9), pea(1300, 850, .8), pea(206, 520, .9), pea(168, 560, .8), pea(236, 470, .7),
      G(1090, 440, 1, P(blob(0, 0, 58, 36, 9, 9, .16), SHADE, 6), T(0, 8, "RE: AW:", 18, INK, { plain: true, halo: "", fit: 84 })),
      G(1160, 270, 1, P("M0 60L22 -150", "none", 24), P("M0 60L22 -150", "none", 12, STEEL), P("M-6 -140Q-14 -190 -10 -226M22 -150V-232M50 -140Q62 -186 60 -224M-10 -156Q22 -120 54 -154", "none", 20), P("M-6 -140Q-14 -190 -10 -226M22 -150V-232M50 -140Q62 -186 60 -224M-10 -156Q22 -120 54 -154", "none", 9, STEEL)),
      G(150, 300, 1, P("M-60 -90H60L46 70H-46Z", "#ffffffaa", 6), P("M-52 -30H52L46 70H-46Z", "#ff8fa8aa", 0), P("M10 -30L40 -140", "none", 8, RED)), G(1486, 250, 1, R(-60, -40, 120, 80, WOOD, 6, 8), T(0, -4, t("Heute:"), 18, CREAM, { plain: true, halo: "", fit: 100 }), T(0, 20, t("Reste"), 24, GOLD, { plain: true, halo: "", fit: 104 })),
      letter(350, 800, .5, -18), letter(1010, 690, .45, 14), G(620, 660, .7, P("M-24 20V-14L-12 0L0 -24L12 0L24 -14V20Z", GOLD, 6)), G(900, 690, .8, P("M-26 14Q-40 -26 0 -28Q40 -26 26 14Z", PINK, 6)), wisp(700, 120), wisp(900, 110), wisp(806, 90),
      P(track, "none", 8, "#b5823a", 'stroke-dasharray="1 18" opacity=".95" stroke-linecap="round"'),
      region(806, 60, t("Das große Püree"), 40, INK, { fit: 560 }), sign(1090, 500, t("Klumpen"), 18), sign(476, 700, t("Petersilienwald"), 18), sign(1330, 890, t("Die Erbse"), 20),
    ].join("");
  },
};
