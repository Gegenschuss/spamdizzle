// Die Kantine: Im Endlosmodus gibt es nach der ersten und dann nach jeder dritten Runde eine Beilage. Sie gilt bis zum Ende des Laufs, und dieselbe darf mehrmals auf den Teller.

import { BOWL, CREAM, INK, LETTER } from "./art.js";
import { t } from "./core.js";

const GOLD = "#ffd21f", RED = "#e0304f", STEEL = "#dfe8ec", BROWN = "#a8653a";
/** Was es zu jedem Spiel gibt: Name, was es bringt, Zeichen. Was es bewirkt, steht in game.js (Dreierlei), belt.js und cannon.js. */
export const SIDES = {
  match: {
    soup: [t("Kelle Suppe"), t("Sofort sechs Züge, danach in jeder Runde einer mehr."), BOWL],
    pad: [t("Zweites Stempelkissen"), t("FILTER geht in jeder Runde einmal öfter."), [["M10 60H90V86H10Z", BROWN], ["M18 52H82V66H18Z", RED], ["M36 34H64L68 52H32Z", STEEL], ["M50 6A13 13 0 1 1 49.900 6Z", BROWN]]],
    spice: [t("Gewürzregal"), t("Zwei Zauber mehr in diesem Lauf. Einen davon gibt es gleich dazu."), [["M28 30H72V90H28Z", CREAM], ["M24 12H76V32H24Z", RED], ["M38 21h.1M50 21h.1M62 21h.1", "", INK, 7], ["M50 44L55 56L68 57L58 65L61 78L50 71L39 78L42 65L32 57L45 56Z", GOLD, INK, 4]]],
    crust: [t("Knusperkruste"), t("Jede Runde beginnt mit zwei Sprengteilen auf dem Brett."), [["M46 34A30 30 0 1 1 45.900 34Z", "#5a4a5e"], ["M62 36L72 24Q80 16 88 24", "", INK, 6], ["M88 24h.1", "", GOLD, 14], ["M32 56Q36 48 44 46", "", CREAM, 6]]],
    bless: [t("Omas Segen"), t("Geht ihr Brief mit unter, kostet das keinen Zug mehr."), LETTER],
  },
  belt: {
    nap: [t("Lange Mittagspause"), t("Jede Schicht dauert sechs Sekunden länger."), [["M50 10A40 40 0 1 1 49.900 10Z", CREAM], ["M50 26V50L66 60", "", INK, 8], ["M50 14V20M50 80V86M14 50H20M80 50H86", "", RED, 6]]],
    polite: [t("Kulanz"), t("In jeder Schicht eine Beschwerde mehr, bevor Schluss ist."), LETTER],
    tea: [t("Kräutertee"), t("In jeder Schicht drei knifflige Mails weniger."), [["M14 40H72V66Q72 88 43 88Q14 88 14 66Z", CREAM], ["M72 46Q92 44 90 58Q88 72 70 70", "", INK, 13], ["M72 46Q92 44 90 58Q88 72 70 70", "", CREAM, 5], ["M34 30Q28 22 34 12M52 30Q46 22 52 12", "", INK, 5], ["M30 40V58H46V40", "#2fb36a", INK, 5]]],
    flask: [t("Thermoskanne"), t("Der Zauberspruch ist zu Beginn jeder Schicht schon geladen."), [["M32 30H68V92H32Z", "#4b86f5"], ["M36 10H64V30H36Z", STEEL], ["M54 42L42 62H50L46 80L60 56H52Z", GOLD, INK, 4]]],
  },
  cannon: {
    ball: [t("Extraklops"), t("In jeder Runde ein Klops mehr."), [["M50 16A34 34 0 1 1 49.900 16Z", BROWN], ["M36 42h.1M58 36h.1M50 58h.1M66 58h.1M34 62h.1", "", "#7a4322", 9], ["M34 34Q40 28 48 27", "", CREAM, 6]]],
    pick: [t("Büroklammer"), t("Knackt vor jeder Runde die Hälfte der Ketten und Masken."), [["M34 84V28Q34 10 50 10Q66 10 66 28V68Q66 80 54 80Q44 80 44 68V34", "", INK, 14], ["M34 84V28Q34 10 50 10Q66 10 66 28V68Q66 80 54 80Q44 80 44 68V34", "", STEEL, 6]]],
    onion: [t("Zwiebelring"), t("In jeder Runde ein Rülpser mehr."), [["M50 10A40 40 0 1 1 49.900 10ZM50 30A20 20 0 1 0 50.100 30Z", GOLD], ["M50 20A30 30 0 1 1 49.900 20Z", "", BROWN, 4]]],
    kids: [t("Kinderteller"), t("Jedes Ziel fällt etwas kleiner aus."), [["M50 14A36 36 0 1 1 49.900 14Z", CREAM], ["M50 28A22 22 0 1 1 49.900 28Z", STEEL, INK, 4], ["M42 46h.1M58 46h.1", "", INK, 8], ["M42 56Q50 62 58 56", "", INK, 5]]],
  },
};
export const EVERY = 3;
/** Mehr Portionen davon bringen nichts */
export const MOST = { bless: 1, flask: 1, onion: 2, tea: 4, pick: 4 };
/** Zwei verschiedene Beilagen zur Wahl -> [Schlüssel, Schlüssel]. sides: wie oft welche schon auf dem Teller liegt */
export function menu(game, sides = {}, random = Math.random) {
  const left = Object.keys(SIDES[game]).filter(key => !(sides[key] >= MOST[key])), one = left.splice(Math.floor(random() * left.length), 1)[0];
  return [one, left[Math.floor(random() * left.length)]];
}
