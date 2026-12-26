// Klickbetrug, die zwölf Firmen und alles, was darin gesagt und verkauft wird. Die Regeln stehen in clicker.js.

import { CREAM, INK, foe, foeName, paint } from "./art.js";
import { FIRMS, LAST } from "./clicker.js";
import { el, graft, number, svg, t } from "./core.js";
import { WORLD } from "./town.js";

export const RED = "#e0304f", GOLD = "#ffd21f", GREEN = "#2fb36a", BLUE = "#4b86f5", STEEL = "#c9d4da", GLASS = "#cdeaf6", WOOD = "#c98a4b", WHITE = "#fff", MINT = "#8dffb9";
const SKIN = "#ffd9a0", GREY = "#8fa3ad", COAL = "#4a4f66", WINE = "#8a2338";
const eyes = (x, y, far = 9, size = 7) => [`M${x - far} ${y}h.1M${x + far} ${y}h.1`, "", INK, size];
export const TIN = [["M20 20H80V84H20Z", "#fff3dd"], ["M16 12H84V27H16Z", STEEL], ["M16 78H84V92H16Z", STEEL], eyes(50, 46, 12, 10), ["M37 62Q50 74 63 62", "", INK, 6]];
/** Jede Firma: Kulisse (0 Neustadt, 1 Kurpark, 2 das Jahr 1978, 3 das Jahr 1970), Nummer des Orts auf der Stadtkarte (-1: eigene Zeichnung, Endgegner: Nummer des Bilds), worum es geht, dazu eigener Name und eigene Zeichnung */
const PLACES = {
  box: [0, -1, t("Achthundert Firmen in einem Briefkasten. Klein, aber hohl."), t("Briefkastenfirma"), [
    ["M43 62H57V98H43Z", WOOD], ["M10 26Q10 8 28 8H72Q90 8 90 26V66H10Z", RED], ["M22 20H66V29H22Z", INK], ["M18 38H46V46H18ZM18 51H46V59H18ZM52 38H82V46H52ZM52 51H82V59H52Z", WHITE, INK, 3], ["M23 42H40M23 55H36M57 42H76M57 55H71", "", GREY, 3], ["M84 22V4H98V13H84", GOLD]]],
  boss: [0, 4, t("Der Chef sitzt in einer Besprechung und braucht dringend Gutscheine. Der Chef ist ein Hochhaus.")],
  customs: [0, 3, t("1,99 € für ein Paket, das es nicht gibt. Verzoll du lieber den Zoll.")],
  return: [1, 112, t("Kommt immer wieder zurück. Empfänger unbekannt, Appetit bekannt."), t("Unzustellbar")],
  support: [1, 1, t("Die Technik hat Viren auf deinem Computer gefunden. Und Schinken.")],
  bank: [1, 8, t("Von vorn eine Bank, von der Seite Sperrholz. Schmeckt trotzdem nach Zinsen.")],
  pyramid: [2, 26, t("Es ist kein Schneeballsystem. Es ist eine Pyramide. Steht doch da.")],
  calendar: [2, 116, t("Hat dich zu sich selbst eingeladen. Jeden Montag, bis ans Ende der Zeit."), t("Terminkalender")],
  giant: [2, 14, t("Zwei Tonnen Rechner und weniger Speicher als deine Zahnbürste. Bitte Lochkarte einführen.")],
  copier: [3, -1, t("Hier wird alles kopiert. Auch jeder fünfte Helfer, den du einstellst."), t("Kopierstube"), [
    ["M8 40H92V94H8Z", "#e8eef6"], ["M28 24V8H76V24", WHITE], ["M38 16H66", "", GREY, 4], ["M4 24H96V42H4Z", "#5d7f91"], ["M14 47H86", "", MINT, 6], ["M58 58H99V70H58Z", WHITE], ["M64 64H90", "", GREY, 3], ["M18 56H44V68H18Z", GLASS, INK, 4], ["M22 80h.1M34 80h.1M46 80h.1", "", RED, 8]]],
  palace: [3, 15, t("Vorne Gold, hinten Garage. Dazwischen vierzig Millionen, die nur noch jemand überweisen muss.")],
  rear: [3, 120, t("Ganz oben sitzt immer einer. Diesmal ist es wörtlich gemeint."), t("Der Hintern")],
  court: [0, -1, t("Alle zwölf sind pleite. Das Gericht prüft noch, ob es selbst eins ist. Und wie es schmeckt."), t("Insolvenzgericht"), [
    ["M10 84H90V96H10Z", STEEL], ["M4 38L50 8L96 38Z", "#fff3dd"], ["M12 38H88V48H12Z", STEEL], ["M18 48H30V84H18ZM44 48H56V84H44ZM70 48H82V84H70Z", WHITE, INK, 4], ["M50 18V32M40 22H60", "", INK, 4], ["M36 30A5 5 0 0 0 44 30ZM56 30A5 5 0 0 0 64 30Z", GOLD, INK, 3]]],
};
/** Nach der ersten Insolvenz geht es unter neuem Namen weiter */
const AGAIN = [t("{0}, unter neuer Leitung"), t("{0} (gleicher Briefkasten)"), t("Garantiert nicht {0}"), t("{0} International"), t("{0}, jetzt mit Bohnen"), t("{0} (Lieferung aus Versehen)")];
/** Was im Regal steht: Name, was es kann, Zeichnung */
export const GEAR = {
  fork: ["", "", [["M44 46H56L58 94Q50 100 42 94Z", WOOD], ["M26 6V28Q26 44 44 46H56Q74 44 74 28V6", STEEL], ["M42 6V30M58 6V30", "", INK, 6]]],
  oma: [t("Oma"), t("Zwei Finger, dafür seit 1978. Lässt sich von keiner Schikane aufhalten."), [["M50 4A12 12 0 1 1 49.900 4Z", "#e9e3ee"], ["M16 52Q14 18 50 18Q86 18 84 52Q88 64 78 72H22Q12 64 16 52Z", "#e9e3ee"], ["M26 50Q26 32 50 34Q74 32 74 50Q74 82 50 82Q26 82 26 50Z", SKIN], ["M36 50A8 8 0 1 0 36.100 50ZM64 50A8 8 0 1 0 64.100 50ZM44 56H56", "", INK, 4], ["M36 58h.1M64 58h.1", "", INK, 6], ["M42 71Q50 77 58 71", "", INK, 4], ["M14 96Q18 82 50 84Q82 82 86 96Z", "#9a63f0"]]],
  intern: [t("Praktikant"), t("Unbezahlt und billig. Klettert gern, fragt selten warum."), [["M22 96Q22 72 50 72Q78 72 78 96Z", BLUE], ["M44 74L50 96L56 74Z", RED, INK, 4], ["M26 44Q26 20 50 20Q74 20 74 44Q74 74 50 74Q26 74 26 44Z", SKIN], ["M24 40Q18 10 46 12Q50 2 62 10Q82 12 76 42Q68 26 50 30Q34 26 24 40Z", "#8a5a2a"], eyes(50, 48), ["M44 62Q50 58 56 62", "", INK, 4], ["M30 42L42 45M70 42L58 45", "", INK, 4]]],
  shred: [t("Schredder"), t("Frisst Kleingedrucktes und jeden zweiten Reinfall."), [["M22 6H78V44H22Z", WHITE], ["M32 18H68M32 29H56", "", GREY, 5], ["M8 38H92V66H8Z", COAL], ["M18 52H82", "", RED, 6], ["M22 68V90M36 68V96M50 68V88M64 68V96M78 68V90", "", STEEL, 7]]],
  bots: [t("Bot-Farm"), t("Zehntausend Hühner an zehntausend Mäusen. Freilandhaltung."), [["M50 18V4", "", INK, 6], ["M50 4h.1", "", RED, 11], ["M16 20H84V62H16Z", STEEL], ["M34 40h.1M66 40h.1", "", INK, 22], ["M34 40h.1M66 40h.1", "", MINT, 13], ["M34 54H66", "", INK, 5], ["M28 62H72V92H28Z", GREY], ["M28 70L10 82M72 70L90 82", "", INK, 8], ["M40 77H60", "", GOLD, 7]]],
  call: [t("Callcenter"), t("Ruft zurück, auch nachts. Legt nie auf, die Firma irgendwann schon."), [["M14 58Q14 12 50 12Q86 12 86 58", "", INK, 13], ["M14 58Q14 12 50 12Q86 12 86 58", "", COAL, 5], ["M4 52H26V84H4ZM74 52H96V84H74Z", RED], ["M85 84Q84 96 62 95", "", INK, 6], ["M58 95h.1", "", INK, 13], ["M38 48h.1M50 48h.1M62 48h.1", "", INK, 8]]],
  cloud: [t("Klick-Wolke"), t("Fremde Rechner, die Klicks regnen. Einen Schirm gibt es nicht."), [["M24 66Q4 66 6 48Q8 34 24 36Q28 12 50 14Q70 14 74 32Q96 30 95 50Q94 66 76 66Z", GLASS], ["M44 52V84L50 76L56 92L64 89L58 74H68Z", WHITE, INK, 5]]],
  tube: [t("Rohrpost"), t("Schießt Pakete quer durchs Haus. Porto zahlt der Empfänger, mit der Fassade."), [["M36 96V44Q36 12 66 12H92V36H70Q60 36 60 46V96Z", STEEL], ["M28 84H68V97H28Z", COAL], ["M31 58H65M80 8V40", "", INK, 6], ["M44 66H52V78H44Z", GOLD, INK, 4]]],
  chain: [t("Kettenbrief"), t("Schick mich an zehn Leute, sonst klickt sieben Jahre lang niemand für dich."), [["M4 34Q4 20 18 20H30Q44 20 44 34Q44 48 30 48H18Q4 48 4 34ZM56 34Q56 20 70 20H82Q96 20 96 34Q96 48 82 48H70Q56 48 56 34Z", "", GOLD, 9], ["M32 34H68", "", INK, 9], ["M18 48H82V92H18Z", WHITE], ["M18 48L50 74L82 48Z", "#ffd9df"], ["M40 82h.1M60 82h.1", "", INK, 7]]],
  law: [t("Rechtsabteilung"), t("Mahnt alles ab, was sich nicht wehrt. Sich selbst auch, wegen der Gebühren."), [["M34 30V18H66V30", "", INK, 13], ["M34 30V18H66V30", "", WOOD, 5], ["M8 30H92V90H8Z", WINE], ["M8 52H92", "", INK, 5], ["M60 42Q50 34 42 42Q38 50 50 56Q62 62 56 70Q48 78 40 70", "", GOLD, 7]]],
  data: [t("Rechenzentrum"), t("Braucht so viel Strom wie eine Kleinstadt. Die Kleinstadt weiß Bescheid."), [["M16 4H84V96H16Z", COAL], ["M24 12H76V30H24ZM24 38H76V56H24ZM24 64H76V82H24Z", "#2b2f44", INK, 4], ["M32 21h.1M44 21h.1M32 47h.1M56 47h.1M44 73h.1M32 73h.1", "", MINT, 8], ["M66 21h.1M66 47h.1M66 73h.1", "", RED, 8]]],
  past: [t("Zeitmaschine"), t("Klickt gestern. Deshalb fehlte hier eben schon eine Etage."), [["M50 8A42 42 0 1 1 49.900 8Z", GOLD], ["M50 20A30 30 0 1 1 49.900 20Z", CREAM, INK, 4], ["M50 50V30M50 50L64 58", "", INK, 7], ["M50 2A48 48 0 0 0 8 28L2 14M8 28L22 24", "", BLUE, 7]]],
  hole: [t("Schwarzes Loch"), t("Bestellt alles ab, auch Licht."), [["M50 8A42 42 0 1 1 49.900 8Z", INK], ["M50 20Q78 22 78 50Q76 72 54 72Q36 70 36 52Q38 40 50 40Q58 42 58 50", "", "#9a63f0", 7], ["M18 30h.1M86 66h.1M30 82h.1", "", GOLD, 7]]],
  card: [t("Dieter aus Pappe"), t("Klickt nicht. Aber alle anderen glauben, der Chef schaut zu."), [["M50 78L30 98M50 78L70 98", "", INK, 8], ["M18 6H82V84H18Z", "#d9a86a"], ["M28 16H72V72H28Z", "#e9c08a", "#a8743a", 4], eyes(50, 38, 11, 9), ["M38 54Q50 66 62 54", "", INK, 5]]],
};
const STAMP = [["M66 62H98V74H66Z", WINE], ["M76 40H88V62H76Z", WOOD], ["M82 30A9 9 0 1 1 81.900 30Z", WOOD]];
/** Leihgaben, aus jedem Kapitel eine: Name, was sie tun, Zeichnung */
export const GIFT = {
  three: [t("Drei Gleiche"), t("Von hoher See. Sobald sie nebeneinander liegen, ist etwas weg."), [["M26 6A20 20 0 1 1 25.900 6Z", RED], ["M74 6A20 20 0 1 1 73.900 6Z", RED], ["M50 50A20 20 0 1 1 49.900 50Z", RED], eyes(26, 25, 7, 6), eyes(74, 25, 7, 6), eyes(50, 69, 7, 6)]],
  viking: [t("Wikinger vom Amt"), t("Aus Bad Klischee. Der Chor hat sich aufgelöst, einer stempelt jetzt in der Fleischbeschau."), [...foe(72), ...STAMP]],
  cannon: [t("Klopskanone"), t("Frisch aus dem Bauch. Zielt nicht, trifft aber immer."), [["M12 40L70 18L82 52L24 72Z", COAL], ["M4 38Q0 60 18 72L28 68L16 36Z", COAL], ["M66 14L80 9L94 50L79 56Z", GREY], ["M34 62A17 17 0 1 1 33.900 62ZM66 62A17 17 0 1 1 65.900 62Z", WOOD], ["M34 79h.1M66 79h.1", "", INK, 9]]],
};
/** So heißen die Ausbauten, in der Reihenfolge, in der es sie gibt */
export const BUILT = {
  oma: [t("Lesebrille"), t("Dritte Zähne"), t("Klickfinger aus Titan")], intern: [t("Kaffee"), t("Geschwärztes Arbeitszeugnis"), t("Echtes Gehalt")], shred: [t("Neue Messer"), t("Nachtisch"), t("Diplom in Aktenvernichtung")],
  bots: [t("Mehr Hühner"), t("Captcha-Nachhilfe"), t("Goldene Eier")], call: [t("Warteschleifenmusik"), t("Zweites Ohr"), t("Rückruf aus der Zukunft")], cloud: [t("Silberstreif"), t("Gewitter"), t("Fremder Strom")],
  tube: [t("Schmierseife"), t("Überdruck"), t("Direktleitung zum Mond")], chain: [t("Zehn neue Leute"), t("Sieben Jahre Pech"), t("Omas ganzes Adressbuch")], law: [t("Zweiter Paragraf"), t("Kleingedrucktes in Groß"), t("Eigener Richter")], data: [t("Ventilator"), t("Kühlung mit Bohnensuppe"), t("Zweiter Stecker")], past: [t("Vorgestern"), t("Sommerzeit"), t("Gleich ist jetzt schon vorbei")], hole: [t("Diätplan"), t("Ereignishorizont mit Ausblick"), t("Nachschlag")], card: [t("Wellpappe"), t("Pappkrone"), t("Rückseite, auch bedruckt")],
  fork: [t("Kuchengabel"), t("Heugabel"), t("Dreizack"), t("Gabelstapler")], self: [t("Zweites Frühstück"), t("Drittes Frühstück"), t("Kiefertraining")], gold: [t("Mehr Ausrufezeichen!!!"), t("ALLES IN GROSSBUCHSTABEN")],
  all: [t("Kantine"), t("Betriebsausflug"), t("Zweigstelle auf einer Insel"), t("Börsengang"), t("Eigene Währung"), t("Betriebsrat aus Hühnern"), t("Weltherrschaft (Testversion)"), t("Weltherrschaft (Vollversion)")],
};
/** Was ein Ausbau bringt */
export const ALL = t("Alle auf einmal"), EFFECT = { staff: t("{0}: doppelt so viel"), fork: t("Jeder Klick stärker"), self: t("Dieter beißt schneller"), gold: t("Goldene Schlagzeilen wirken länger"), all: t("Alles bringt ein Fünftel mehr") };
/** Sein Zeichen, wenn es nicht das eines Helfers ist */
export const SIGNS = { self: TIN, clerk: [["M14 98Q14 74 50 74Q86 74 86 98Z", COAL], ["M42 74L50 84L58 74Z", GOLD, INK, 4], ["M28 38H72V56Q70 76 50 76Q30 76 28 56Z", SKIN], ["M30 32V8H70V32Z", COAL], ["M14 34H86", "", INK, 11], ["M38 50h.1M62 50h.1", "", INK, 7], ["M36 62Q43 56 50 61Q57 56 64 62", "", INK, 6]], gold: [["M8 26H92V74H8Z", GOLD], ["M22 42H78M22 58H60", "", INK, 7]], all: [["M50 4L63 34L96 37L71 59L79 92L50 74L21 92L29 59L4 37L37 34Z", GOLD]] };
/** Hausregeln: was in dieser Firma anders ist. fear: Dieser Helfer schafft hier dreimal so viel. */
export const RULES = {
  fear: t("Hier wirkt „{0}“ dreifach"), toll: t("Zoll: Deine häufigste Sorte kostet hier doppelt"), course: t("Der Pfandkurs schwankt. Kauf ein, wenn er niedrig ist."), pyramid: t("Jede Sorte macht die nächstteurere stärker"), week: t("Terminplan: Reihum schafft eine Sorte viermal so viel"),
  memory: t("Speicher voll: Nur die vier stärksten Sorten arbeiten, dafür mehr"), copies: t("Kopierer an: Jeder fünfte Kauf kommt doppelt"), sale: t("Schlussverkauf: Die Preise fallen, bis du etwas kaufst"),
};
/** Was es ab dieser Firma gibt, siehe SINCE */
/** Die Vereinbarungen der Betriebsversammlung, siehe PACTS in clicker.js: Name, was sie bringt, Zeichen */
export const PACT = {
  grans: [t("Mehrgenerationenhaus"), t("Jede Oma feuert alle an: 0,3 % mehr Ertrag je Oma, bis hundert Omas."), GEAR.oma[2]],
  fresh: [t("Welpenschutz"), t("Die neueste Sorte im Regal schafft 40 % mehr. Bis die nächste kommt."), [["M50 4L62 34L95 37L70 58L78 91L50 73L22 91L30 58L5 37L38 34Z", GOLD], eyes(50, 50, 9, 8), ["M42 62Q50 68 58 62", "", INK, 5]]],
  bulk: [t("Sammelbestellung"), t("Alles im Regal kostet ein gutes Drittel weniger."), [["M8 48L48 8H90V50L50 92Z", RED], ["M74 26h.1", "", CREAM, 13], ["M34 60L62 42M40 42h.1M58 62h.1", "", WHITE, 9]]],
  hand: [t("Handarbeit"), t("Deine Klicks und jeder Biss von Dieter bringen 70 % mehr."), GEAR.fork[2]],
  front: [t("Titelseite"), t("Goldene Schlagzeilen kommen mehr als doppelt so oft."), [["M10 12H90V88H10Z", CREAM], ["M20 27H80", "", INK, 9], ["M20 46H46M20 60H46M20 74H46", "", GREY, 5], ["M56 44H80V74H56Z", GOLD]]],
  home: [t("Heimarbeit"), t("Bist du weg, läuft der Betrieb mit voller Kraft weiter statt mit halber. Und Zauber ruhen nicht einmal halb so lang."), [["M50 6L96 48H82V92H18V48H4Z", RED], ["M40 92V60H60V92Z", WOOD]]],
  messy: [t("Messie-Klausel"), t("Der Trümmerhaufen bleibt länger liegen und bringt dreimal so viel."), [["M4 90Q16 54 34 62Q46 28 62 54Q84 44 96 90Z", WOOD], ["M30 48L44 40L48 54L34 60Z", WHITE], ["M62 66H80V80H62Z", RED], ["M24 78h.1M48 74h.1", "", GOLD, 10]]],
  party: [t("Betriebsausflug"), t("Ereignisse und weggeräumte Schikanen bringen zweieinhalbmal so viel."), [["M50 12L82 88H18Z", BLUE], ["M34 62L62 46M28 80L70 62", "", GOLD, 7], ["M50 10h.1", "", RED, 18]]],
};
/** Die Auflagen des Insolvenzverwalters, siehe VOWS in clicker.js: Name, was verboten ist, was es dafür für immer gibt, Zeichen */
export const VOW = {
  hands: [t("Finger weg"), t("Nur Einkaufen ist erlaubt: keine eigenen Klicks, keine Zauber, keine goldenen Schlagzeilen."), t("Danach bringt jeder Klick für immer das Dreifache, und Zauber ruhen kürzer."), [["M30 94Q22 78 10 62Q6 52 16 52L28 62V20Q28 12 35 12Q42 12 42 20V44V12Q42 4 49 4Q56 4 56 12V44V16Q56 8 63 8Q70 8 70 16V48V28Q70 20 77 20Q84 20 84 28V66Q84 84 74 94Z", SKIN], ["M14 10L88 90", "", INK, 17], ["M14 10L88 90", "", RED, 9]]],
  power: [t("Stromausfall"), t("Keine Maschinen: Schredder, Bot-Farm, Klick-Wolke und Rechenzentrum bleiben aus."), t("Danach schaffen Maschinen für immer dreimal so viel."), [["M34 6V30M66 6V30", "", INK, 13], ["M34 8V30M66 8V30", "", STEEL, 5], ["M50 70V97", "", INK, 11], ["M20 28H80V48Q78 72 56 74H44Q22 72 20 48Z", COAL], ["M54 34L40 53H60L46 70", "", GOLD, 6]]],
  scarce: [t("Fachkräftemangel"), t("Jeder weitere Helfer einer Sorte wird viel schneller teurer."), t("Danach bringt jede neue Sorte für immer gleich zehn Leute mit."), [["M14 98Q14 72 50 72Q86 72 86 98Z", GREY], ["M26 40Q26 12 50 12Q74 12 74 40Q74 72 50 72Q26 72 26 40Z", WHITE], ["M41 36Q41 26 50 26Q59 26 59 35Q59 42 50 45V50", "", INK, 6], ["M50 60h.1", "", INK, 8]]],
  bare: [t("Grundausstattung"), t("Nur Helfer und deren Ausbauten, sonst nichts."), t("Danach kosten alle Ausbauten für immer die Hälfte."), [["M28 50L18 95M72 50L82 95M24 74H76", "", INK, 14], ["M28 50L18 95M72 50L82 95M24 74H76", "", WOOD, 6], ["M10 34H90V52H10Z", WOOD]]],
};
export const NEWS = {
  gold: t("Goldene Schlagzeilen antippen, dann zählt kurz alles dreifach. Der blaue Link macht deine Klicks dreifach."), letter: t("Omas Brief: Zieht er über die Firma, lass kurz los. Kommt er durch, legt Oma Geld bei."), IDLE: t("IDLE: Eine Weile schaffen alle doppelt so viel."),
  cookie: t("Die Firma wehrt sich. Eine Rundmail verrät, was sie vorhat. Wer nichts tut, sitzt es aus."), many: t("Ab jetzt gibt es Mengenrabatt ohne Rabatt: links im Regal auf ×10 oder „alles“ stellen."), EXPUNGE: t("EXPUNGE beißt ein großes Stück ab und räumt weg, was im Weg steht."), fake: t("Reinfälle: Sternchen, gezackter Rand und „Anzeige“ heißt Finger weg."),
  captcha: t("Das Captcha bremst deinen fleißigsten Helfer, bis du beide Dosen gefunden hast."), price: t("Die Preiserhöhung: Dein bester Helfer arbeitet eine Weile nur halb. Kauf solange andere."), SEARCH: t("SEARCH findet goldene Schlagzeilen, ganz ohne Sternchen."), soup: t("Oma kocht Buchstabensuppe. Die Buchstaben klauen Praktikanten oben aus dem Titel, und jeder macht alle ein wenig schneller. Wer einen Dieb erwischt, bekommt Finderlohn."), decoy: t("Falsche Knöpfe: Nur einer davon ist keine Werbung."),
};
/** Und was die Insolvenzen bringen */
export const PERK = { 1: t("Neu: der Prokurist. Kauft von allein ein, bis du es verbietest."), 2: t("Neu: Jede Firma hat jetzt zwei Hausregeln. Eine davon ist geklaut."), 3: t("Neu im Regal: Dieter aus Pappe."), 6: t("Neu: Die Firmen haben dazugelernt und halten ab jetzt jedes Mal mehr aus.") };
/** Was die Firma hochhält, je leerer, desto verzweifelter */
export const PLEAS = [[.12, t("Wir haben geöffnet!")], [.3, t("Bitte nicht füttern")], [.45, t("Wir sind umgezogen")], [.6, t("Das ist ein Missverständnis")], [.75, t("Praktikum zu vergeben")], [.88, t("Wir kündigen DIR")], [.95, t("Hilfe")]];
/** Die Großereignisse, siehe SHOWS: Titel, was zu tun ist, was am Ende gesagt wird, wenn alle erwischt sind, und was da herumfliegt */
export const PARTY = {
  support: [t("Rückruf-Lawine!"), t("Alle rufen gleichzeitig zurück. Drück die Anrufe weg."), t("Alle aufgelegt. Endlich hat jemand geholfen."), [["M8 44Q8 22 50 22Q92 22 92 44V56H70V44H30V56H8Z", RED], ["M24 88L34 52H66L76 88Z", STEEL], ["M42 62h.1M50 62h.1M58 62h.1M42 72h.1M50 72h.1M58 72h.1", "", INK, 6], ["M12 14L4 4M88 14L96 4M50 12V2", "", INK, 5]]],
  bank: [t("Razzia!"), t("Die Bank wirft Akten aus dem Fenster. Fang sie."), t("Beweise gesichert. Dieter hat sie gegessen."), [["M8 22H42L50 32H92V86H8Z", GOLD], ["M18 44H82V54H18Z", WHITE, INK, 3], ["M28 68L72 74M28 78L58 80", "", RED, 6]]],
  pyramid: [t("Alle wollen raus!"), t("Die Anleger flüchten. Schnapp dir die Koffer."), t("Alle Koffer erwischt. Darin: kleinere Koffer."), [["M36 24V12H64V24", "", INK, 8], ["M8 24H92V82H8Z", WOOD], ["M24 24V82M76 24V82", "", INK, 4], ["M42 46H58V60H42Z", GOLD, INK, 4], ["M18 92L30 84M82 92L70 84", "", INK, 6]]],
  calendar: [t("Der Kalender ist voll!"), t("Klick auf die Firma, so schnell du kannst. Jeder Klick reißt einen Montag ab."), t("Alle Montage weg. Es ist jetzt für immer Dienstag."), [["M12 18H88V90H12Z", WHITE], ["M12 18H88V38H12Z", RED], ["M30 8V26M70 8V26", "", INK, 7], ["M36 52H64L48 80", "", INK, 8]]],
  giant: [t("Totalabsturz!"), t("Fehlermeldungen! Klick sie alle weg, und lies auf keinen Fall eine."), t("Alles weggeklickt. Was da stand, wird nie jemand erfahren."), [["M4 16H96V86H4Z", STEEL], ["M4 16H96V34H4Z", BLUE], ["M80 21L90 30M90 21L80 30", "", WHITE, 4], ["M50 40L64 64H36Z", GOLD, INK, 4], ["M50 48V55M50 60h.1", "", INK, 4], ["M34 69H66V81H34Z", WHITE, INK, 3]]],
  copier: [t("Papierstau!"), t("Der Kopierer spuckt alles wieder aus. Fang die Knäuel."), t("Stau behoben. Einmal hat jemand sein Gesicht kopiert."), [["M50 8L72 16L90 36L92 62L76 86L48 92L22 82L8 58L14 30L32 14Z", WHITE], ["M32 14L46 38L14 30M46 38L72 16M46 38L58 62L92 62M58 62L48 92M46 38L26 60L8 58M26 60L22 82", "", GREY, 4]]],
  palace: [t("Ausverkauf!"), t("Die Schnäppchenjäger rennen los. Schnapp dir die Einkaufswagen."), t("Alle Wagen geschnappt. Bezahlt hat niemand etwas."), [["M4 14H20L34 64H82L94 28H24", "", INK, 12], ["M24 28H94L82 64H34Z", STEEL, INK, 5], ["M44 28L50 64M62 28V64M80 28L74 64M29 46H88", "", INK, 3], ["M38 10H62V28H38Z", RED], ["M64 16H82V28H64Z", GOLD], ["M42 80A7 7 0 1 1 41.900 80ZM76 80A7 7 0 1 1 75.900 80Z", WHITE, INK, 6]]],
  rear: [t("Gegenwind!"), t("Es kommt alles wieder heraus. Fang die Dosen auf."), t("Alle Dosen gefangen. Bitte nicht daran riechen."), TIN],
};
export const MISSED = t("{0} von {1} erwischt. Der Rest gilt als Schwund.");
/** Ab zehn Stück tut sich eine Sorte zu etwas Großem zusammen */
export const TROUPE = {
  oma: t("Omas Kegelgruppe ist da. Sie schunkelt."), intern: t("Die Praktikanten machen eine Räuberleiter."), shred: t("Die Schredder jagen jetzt im Rudel."), bots: t("Die Hühner stapeln sich zur Pyramide."), call: t("Das Callcenter ruft sich gegenseitig an."), cloud: t("Eine Gewitterfront zieht auf."), tube: t("Die Rohrpost spielt Orgel."),
  chain: t("Der Kettenbrief ist einmal rundum."), law: t("Die Rechtsabteilung verklagt den Haufen."), data: t("Das Rechenzentrum braucht ein Rechenzentrum."), past: t("Gestern wird heute noch fertig."), hole: t("Das Loch hat jetzt einen Mond. Er war mal Praktikant."), card: t("Lauter Dieter, alle aus Pappe."),
};
export const GOLDEN = [t("Diese Dose klickte einmal. Was dann geschah …"), t("Ärzte hassen diese Dose"), t("7 Bohnen sehen dich an. Nummer 4 blinzelt"), t("Oma klickt seit 1978. Aus Trotz"), t("Du glaubst nicht, was in Etage 3 gärt"), t("Dieser Rülpser ging um die Welt. Zweimal"), t("Schock: Abmelde-Knopf funktioniert (Einzelfall)"), t("Dose öffnet sich selbst. Fachwelt ratlos"), t("Reich mit Pfand: Teil 1 von 94"), t("Ballaststoffe: 9 Fakten. Der letzte entweicht")];
export const FAKES = [t("Alles gratis!*"), t("Du bist Besucher Nr. 1.000.000!*"), t("Hier klicken, um nicht zu klicken*"), t("Dein Paket wartet. Welches? Egal*"), t("Nur noch 0 Stück! Greif zu*")];
export const MEMO = {
  cookie: t("Betreff: Deine Privatsphäre. Wir fragen ab sofort vorher. Und danach. Und dazwischen."), captcha: t("Betreff: Ist „{0}“ ein Mensch? Wir fragen nur. Bitte alle Dosen antippen."),
  decoy: t("Betreff: Mehr Auswahl! Vier Knöpfe. Einer davon tut etwas."), price: t("Betreff: Gute Nachricht zu „{0}“. Der Preis bewegt sich. Nach oben ist auch eine Richtung."), last: t("Betreff: Jemand isst die Firma. Bitte nicht füttern. Gez. Geschäftsleitung, letzte Etage"),
};
export const LINES = {
  start: [t("Mein eigener Betrieb! Ich beiß schon mal an."), t("Klick, klick, haps. Du kaufst, ich kaue.")], back: [t("Da bist du ja. Ich hab schon mal ohne dich weitergegessen."), t("Der Betrieb lief. Ich auch, zweimal zum Kühlschrank.")],
  floor: [t("Eine Etage weniger. Schmeckte nach Teppich."), t("Mmh, Buchhaltung. Knusprig."), t("Der Aufzug hatte Gräten."), t("Die Personalabteilung war zäh. Wie immer.")], last: [t("Letzte Etage! Alle an die Gabeln!"), t("Gleich fällt sie um. Mund auf!")],
  rise: [t("Tausendmal so viel Pfand! Das Huhn kostet jetzt leider auch tausendmal so viel."), t("Ich bin reich. Alle anderen auch, das ist das Problem."), t("Schon wieder drei Nullen. Oma zählt nicht mehr mit, Oma wiegt."), t("Die Preise haben zugenommen. Ich sage nichts. Ich auch.")],
  sale: [t("Alles auf einmal? Endlich fragt mal jemand."), t("Mund auf, Augen zu. Das ist das Finale.")],
  gold: [t("Eine Schlagzeile! Die gehen direkt in die Hüfte."), t("Turbo! Mein Deckel klappert!")], fake: [t("Bäh, Werbung. Und jetzt läuft ein Abo."), t("Reingefallen. Da stand doch „Anzeige“ dran.")],
  soup: [t("Fehlt da oben nicht was?"), t("Oma, das war mein Name! Also, der vom Spiel."), t("Schmeckt nach Großbuchstaben.")], cooked: [t("Der ganze Titel ist aufgegessen. Er schmeckte nach Werbung.")],
  letter: [t("Halt, das war Omas Brief! Den isst man nicht."), t("Oma schreibt nie wieder. Bis Dienstag.")], post: [t("Post von Oma! Mit zehn Euro drin."), t("Der Brief ist durch. Oma hat Geld beigelegt.")],
  fall: [t("Leer. Nicht mal das Impressum ist übrig."), t("Firma geschlossen. Wegen Appetit."), t("Pleite. Und die nächste ist noch viel größer!")], won: [t("Alle zwölf! Ich glaube, ich brauche einen größeren Deckel.")], again: [t("Pleite, und zwar freiwillig! Jetzt aber richtig.")], oath: [t("Ein Leben mit Auflage. Mir liegt sonst nur Wurst auf."), t("Verzichten kann ich gut. Am liebsten aufs Verzichten.")], kept: [t("Verzichtet und trotzdem satt! Das kommt in mein Zeugnis.")], fed: [t("Echter Spam! Der schmeckt nach Zuhause.")],
};
/** Was geschah, während niemand da war */
export const AWAY = [t("Oma hat durchgeklickt. Schlafen kann sie auch 1978."), t("Der Praktikant hat gekündigt. Es hat niemand gemerkt, auch der Praktikant nicht."), t("Ein Huhn hat einen Newsletter abonniert. Es schämt sich."), t("Das Callcenter hat dich elfmal angerufen. Es wollte wissen, ob du da bist."), t("Jemand hat das Licht angelassen. Das Schwarze Loch hat sich gekümmert."), t("Die Firma hat dir eine Abwesenheitsnotiz geschickt. Dieter hat sie gegessen.")];
export const BROKEN = t("Alles weg, wie beim letzten Mal. Dafür bringt ab jetzt alles {0}-mal so viel."), BROKE = t("Alle Helfer, alles Pfand und alle Ausbauten sind weg. Dafür bringt ab jetzt alles {0}-mal so viel wie am ersten Tag. Deine Sterne und die drei Leihgaben bleiben, die sind auf Oma überschrieben.");

/** Zahlwörter: Was als Zahl nicht mehr auszuhalten ist, bekommt einen Namen. Je drei Nullen eine Stufe. */
const WORDS = [t("Pfand"), t("Kilopfand"), t("Megapfand"), t("Gigapfand"), t("Terapfand"), t("Petapfand"), t("Exapfand"), t("Zettapfand"), t("Yottapfand"), t("Dosillionen Pfand"), t("Omillionen Pfand"), t("Rülpsillionen Pfand"), t("mal mehr Pfand, als es Dosen gibt")], LETTERS = ["", " k", " M", " G", " T", " P", " E", " Z", " Y", " Do", " Om", " Rü", " ∞"];
let rise = 1;
/** Inflation: Gerechnet wird wie immer, aber ab der neunten Firma steht überall tausendmal so viel, mit jeder Firma noch einmal. Nach einer Insolvenz eine Stufe mehr.
 * Sonst sähe die besten Zahlwörter nie jemand. -> ob es gerade teurer geworden ist */
export function inflate(firm, runs) {
  const now = 1000 ** (Math.max(0, Math.min(LAST + 1, firm) - 8) + Math.min(1, runs)), more = now > rise;
  rise = now;
  return more;
}
/** Stufe und gerundete Zahl davor. Aus 999.999 wird 1 M, aus Unsinn 0. */
function step(n) {
  if (!(n > 0)) return [0, 0];
  if (n < 9999.5) return [0, Math.floor(n + 1e-6)];
  const top = WORDS.length - 1, i = Math.min(top, Math.floor(Math.log10(n) / 3 + 1e-9)), m = Number((Math.min(n, 1e45) / 1000 ** i).toPrecision(3));
  return m >= 1000 && i < top ? [i + 1, m / 1000] : [i, m];
}
export const digits = n => number.format(step(n * rise)[1]), short = n => digits(n) + LETTERS[step(n * rise)[0]], unit = n => WORDS[step(n * rise)[0]], count = n => number.format(step(n)[1]) + LETTERS[step(n)[0]];   // count: für alles, was kein Geld ist

/** Die i-te Firma (1 bis 13), nach so vielen Insolvenzen: Kulisse, Name, worum es geht, Bild */
export function firmOf(i, runs = 0) {
  const [look, place, how, title, art] = PLACES[FIRMS[i - 1][0]], boss = place > 100, plain = boss && foeName(place) || title || WORLD.places[place][0];
  return { look, place: boss ? -1 : place, how, name: runs && i <= LAST ? AGAIN[(runs + i) % AGAIN.length].replace("{0}", plain) : plain, art: boss ? foe(place) : art };
}
export const ruleOf = rule => GEAR[rule] ? RULES.fear.replace("{0}", GEAR[rule][0]) : RULES[rule];
export function brief() {
  return { how: t("Ein Betrieb, der dir gehört und bleibt. Dieter klickt, du kaufst Helfer, und zwölf Firmen gehen pleite. Selbst klicken hilft, ist aber kein Muss."), aims: [[t("Pleiten"), SIGNS.all, LAST]] };
}

/** Malt die Firma auf 300 mal 300 Punkte, mit hellem Rand. Häuser der Stadtkarte werden dort ausgeschnitten, so sehen sie hier genauso aus. -> Leinwand und wo darauf das Haus steht */
export async function portrait({ art, place }, root, scale) {
  const size = Math.ceil(300 * scale), one = el("canvas", { width: size, height: size }), ctx = one.getContext("2d");
  ctx.scale(size / 300, size / 300);
  if (art) { ctx.translate(18, 18); ctx.scale(2.64, 2.64); paint(ctx, art); return { one, box: [18, 18, 264, 264] }; }
  const [, , x, y] = WORLD.places[place], frame = svg("svg", { "stroke-linejoin": "round", "stroke-linecap": "round", "font-family": "Arial Rounded MT Bold, Arial, sans-serif", "font-weight": 700 });
  frame.append(...[...graft(svg("g", {}), WORLD.draw()).children].filter(one => { const at = /translate\((\S+) (\S+)\)/.exec(one.getAttribute("transform") || ""); return at && Math.hypot(at[1] - x, at[2] - y) < 40; }));
  frame.classList.add("clicker-measure");
  root.append(frame);
  const box = frame.getBBox(), wide = box.width + 8, high = box.height + 8, fit = Math.min(284 / wide, 270 / high), w = wide * fit, h = high * fit, left = 150 - w / 2, top = 290 - h;
  frame.remove();
  for (const [key, value] of Object.entries({ viewBox: [box.x - 4, box.y - 4, wide, high].join(" "), width: w * scale, height: h * scale })) frame.setAttribute(key, value);
  const url = URL.createObjectURL(new Blob([new globalThis.XMLSerializer().serializeToString(frame)], { type: "image/svg+xml" })), picture = new Image();
  try { picture.src = url; await picture.decode(); } finally { URL.revokeObjectURL(url); }
  const shade = el("canvas", { width: size, height: size }), dark = shade.getContext("2d");
  dark.scale(size / 300, size / 300); dark.drawImage(picture, left, top, w, h); dark.globalCompositeOperation = "source-in"; dark.fillStyle = CREAM; dark.fillRect(0, 0, 300, 300);
  for (let i = 0; i < 16; i++) ctx.drawImage(shade, Math.cos(i / 8 * Math.PI) * 6, Math.sin(i / 8 * Math.PI) * 6, 300, 300);
  ctx.drawImage(picture, left, top, w, h);
  return { one, box: [left, top, w, h] };
}
