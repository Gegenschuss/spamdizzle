// Klickbetrug, die Firmen von Bad Klischee und alles, was darin gesagt und verkauft wird. Die Regeln stehen in clicker.js.

import { CREAM, INK, foe, foeName, paint } from "./art.js";
import { SINCE, plan } from "./clicker.js";
import { el, graft, number, svg, t } from "./core.js";
import { WORLD } from "./town.js";

export const RED = "#e0304f", GOLD = "#ffd21f", GREEN = "#2fb36a", BLUE = "#4b86f5", STEEL = "#c9d4da", GLASS = "#cdeaf6", WOOD = "#c98a4b", WHITE = "#fff", MINT = "#8dffb9";
const SKIN = "#ffd9a0", GREY = "#8fa3ad", COAL = "#4a4f66", WINE = "#8a2338";
const eyes = (x, y, far = 9, size = 7) => [`M${x - far} ${y}h.1M${x + far} ${y}h.1`, "", INK, size];
export const TIN = [["M20 20H80V84H20Z", "#fff3dd"], ["M16 12H84V27H16Z", STEEL], ["M16 78H84V92H16Z", STEEL], eyes(50, 46, 12, 10), ["M37 62Q50 74 63 62", "", INK, 6]];
/** Ein Haus für die Auftragsliste: So sieht jede Firma aus, wenn sie klein ist */
const HOUSE = [["M14 40H86V94H14Z", WHITE], ["M8 40L18 14H82L92 40Z", RED], ["M24 52H42V68H24ZM58 52H76V68H58Z", GLASS, INK, 5], ["M42 74H58V94H42Z", WINE], ["M30 28H70", "", GOLD, 7]];

/** Jede Firma: Kulisse (0 Neustadt, 1 Kurpark, 2 das Jahr 1978, 3 das Jahr 1970), Nummer des Orts auf der Stadtkarte, worum es geht, dazu eigener Name und eigene Zeichnung */
const FIRMS = {
  box: [0, -1, t("Klick die Firma leer, bevor die Zeit um ist. Halten klickt von selbst, und auf dem wandernden Link zählt jeder Klick dreifach."), t("Briefkastenfirma"), [
    ["M43 62H57V98H43Z", WOOD], ["M10 26Q10 8 28 8H72Q90 8 90 26V66H10Z", RED], ["M22 20H66V29H22Z", INK], ["M18 38H46V46H18ZM18 51H46V59H18ZM52 38H82V46H52ZM52 51H82V59H52Z", WHITE, INK, 3], ["M23 42H40M23 55H36M57 42H76M57 55H71", "", GREY, 3], ["M84 22V4H98V13H84", GOLD]]],
  customs: [0, 3, t("1,99 € für ein Paket, das es nicht gibt. Verzoll du lieber den Zoll.")],
  boss: [0, 4, t("Der Chef sitzt in einer Besprechung und braucht dringend Gutscheine. Der Chef ist ein Hochhaus.")],
  sale: [0, 5, t("97 % Rabatt, geliefert werden die übrigen drei. Klicken allein reicht ab jetzt nicht mehr.")],
  support: [0, 1, t("Die Technik hat Viren auf deinem Computer gefunden. Und Schinken.")],
  today: [0, -1, t("Das Angebot endet um Mitternacht. Jede Nacht. Seit elf Jahren."), t("Nur noch heute!"), [
    ["M27 78L16 97M73 78L84 97", "", INK, 10], ["M20 14A13 13 0 1 1 19.900 14ZM80 14A13 13 0 1 1 79.900 14Z", RED], ["M50 14A38 38 0 1 1 49.900 14Z", WHITE], ["M50 20V27M50 77V84M18 52H25M75 52H82", "", INK, 5], ["M50 52V30M50 52L63 45", "", RED, 7], ["M50 52h.1", "", INK, 11], ["M34 66H66", "", GOLD, 8]]],
  mine: [0, 2, t("Hier werden Anleger abgebaut. Zehn Prozent am Tag, bis keiner mehr da ist.")],
  singles: [0, 11, t("Drei Kakteen, alle 29, alle 800 Meter entfernt. Sie wollen nur reden. Sehr lange.")],
  wheel: [0, 20, t("Du hast nie gespielt und trotzdem gewonnen. Fehlt nur noch die Bearbeitungsgebühr.")],
  grandson: [0, 7, t("„Hallo Oma, neue Nummer!“ Die Zelle ruft seit Jahren an. Heute gehst du ran. Mit der Gabel.")],
  jackpot: [0, 12, t("Zwei Siebenen, eine Sechs. Ganz knapp daneben ist hier das Geschäftsmodell.")],
  modem: [0, 13, t("Piep, krrrch, boing. Friss dich durch die Leitung, bevor jemand telefonieren will.")],
  before: [1, 19, t("Links die Dose, rechts dieselbe Dose mit Perücke. Dazwischen liegen 89 € und viel Hoffnung.")],
  pump: [1, 16, t("Zu Ehren aller, die daran geglaubt haben. Es war immer nur Luft.")],
  copies: [1, 18, t("Luxusuhren für 49 €. Sie gehen zweimal am Tag ganz genau.")],
  pharmacy: [1, 17, t("P1LLEN, P-I-L-L-E-N und V!tamine. Der Doktor ist seit fünf Minuten einer.")],
  outlet: [1, 5, t("Räumungsverkauf wegen Räumungsverkauf. Alles muss raus, sogar der Boden."), t("Räumungsverkauf")],
  exit: [1, 9, t("Hinten links geht es zum Abmelden. Oder hinten rechts. Da stand er eben noch.")],
  bank: [1, 8, t("Von vorn eine Bank, von der Seite Sperrholz. Schmeckt trotzdem nach Zinsen.")],
  palace: [1, 15, t("Vorne Gold, hinten Garage. Dazwischen vierzig Millionen, die nur noch jemand überweisen muss.")],
  clinic: [1, 10, t("Kostenlose Diagnose in drei Sekunden: siebenundvierzig Viren. Bei jedem. Auch beim Arzt.")],
  fax: [1, -1, t("Es schickt alles zweimal: einmal echt und einmal mit Sternchen."), t("Faxgerät"), [
    ["M26 42V6H74V42", WHITE], ["M34 18H66M34 29H56", "", GREY, 5], ["M12 40H88L94 88H6Z", "#e9dfc8"], ["M10 46Q8 38 16 38H24Q28 38 28 46V76Q28 84 20 84H16Q8 84 9 76Z", COAL], ["M38 50H82V60H38Z", MINT, INK, 4], ["M42 70h.1M54 70h.1M66 70h.1M78 70h.1M42 80h.1M54 80h.1M66 80h.1M78 80h.1", "", INK, 7]]],
  book: [2, -1, t("Das ganze Netz passt in ein Buch. Und das Buch passt in dich."), t("Adressbuch von 1978"), [
    ["M18 92Q8 92 8 80V20Q8 8 20 8H88V78", "#c9762f"], ["M18 92Q9 91 9 84Q9 76 18 76H88V92Z", WHITE], ["M20 84H86", "", GREY, 3], ["M88 16H97V28H88ZM88 34H97V46H88ZM88 52H97V64H88Z", GOLD, INK, 4], ["M26 22H72V44H26Z", CREAM], ["M33 30H65M33 37H55", "", INK, 4], ["M48 54A8 8 0 1 1 47.900 54ZM34 74Q34 64 48 64Q62 64 62 74Z", CREAM, INK, 4]]],
  giant: [2, 14, t("Zwei Tonnen Rechner und weniger Speicher als deine Zahnbürste. Bitte Lochkarte einführen.")],
  first: [2, -1, t("1978, an 400 Leute. Der Absender drückt zum ersten Mal auf Senden. Es sollte nicht das letzte Mal sein."), t("Die allererste Spammail"), [
    ["M4 18H96V86H4Z", "#ffe9a8"], ["M4 18L50 58L96 18", CREAM], ["M4 86L38 50M96 86L62 50", "", INK, 5], ["M72 62H90V80H72Z", RED, INK, 4], ["M12 70H40M12 78H32", "", INK, 4], ["M50 44A11 11 0 1 1 49.900 44Z", RED]]],
  uncles: [2, 21, t("Sie haben dir alles vermacht, obwohl sie dich nie kannten. Oder gerade deswegen.")],
  copier: [2, -1, t("Was du abbeißt, kopiert sie einfach nach. In Schwarzweiß, aber es sättigt."), t("Kopierstube"), [
    ["M8 40H92V94H8Z", "#e8eef6"], ["M28 24V8H76V24", WHITE], ["M38 16H66", "", GREY, 4], ["M4 24H96V42H4Z", "#5d7f91"], ["M14 47H86", "", MINT, 6], ["M58 58H99V70H58Z", WHITE], ["M64 64H90", "", GREY, 3], ["M18 56H44V68H18Z", GLASS, INK, 4], ["M22 80h.1M34 80h.1M46 80h.1", "", RED, 8]]],
  ring: [2, 25, t("Einmal angemeldet, für immer unterwegs. Die Firma fährt mit.")],
  pyramid: [2, 26, t("Es ist kein Schneeballsystem. Es ist eine Pyramide. Steht doch da.")],
  cafe: [3, 27, t("Dose mit Ei, Dose mit Speck, Dose mit Dose. Bestell einfach alles ab.")],
  toll: [3, 3, t("Eintritt frei! Nur die Türen kosten eine winzige Gebühr. Jede."), t("Zoll am Fjord")],
  tree: [3, 22, t("Trägt zehnfach. Wer keinen Ableger pflanzt, hat sieben Jahre lang Laub.")],
  bus: [3, -1, t("Fahrt, Kuchen und Heizdecke gratis. Aussteigen kostet 400 €."), t("Kaffeefahrt"), [
    ["M36 4H60V14Q60 22 52 22H44Q36 22 36 14Z", WHITE, INK, 5], ["M60 8Q70 8 66 14Q64 17 60 16", "", INK, 4], ["M4 34Q4 24 14 24H86Q97 24 97 40V80H4Z", "#ff9a5a"], ["M12 34H34V52H12ZM40 34H62V52H40ZM68 34H90V52H68Z", GLASS, INK, 4], ["M4 62H97", "", CREAM, 6], ["M26 72A11 11 0 1 1 25.900 72ZM76 72A11 11 0 1 1 75.900 72Z", INK], ["M26 82h.1M76 82h.1", "", STEEL, 9]]],
  doctor: [3, 23, t("Doktor in fünf Minuten, Professor in acht. Die Prüfung ist eine Überweisung.")],
  ink: [3, 24, t("Teurer als Champagner. Versiegt immer mitten auf Seite zwei.")],
  vikings: [3, 27, t("DOSE! DOSE! DOSE! Sie singen, bis man nichts anderes mehr hört. Dann hör mit dem Magen.")],
};
/** Was im Regal steht: Name, was es kann, Zeichnung */
export const GEAR = {
  fork: [t("Gabel"), t("Sticht zu. Mehr kann sie nicht, mehr muss sie nicht. Macht deinen Klick stärker."), [["M44 46H56L58 94Q50 100 42 94Z", WOOD], ["M26 6V28Q26 44 44 46H56Q74 44 74 28V6", STEEL], ["M42 6V30M58 6V30", "", INK, 6]]],
  oma: [t("Oma"), t("Zwei Finger, dafür seit 1978. Lässt sich von keiner Schikane aufhalten."), [["M50 4A12 12 0 1 1 49.900 4Z", "#e9e3ee"], ["M16 52Q14 18 50 18Q86 18 84 52Q88 64 78 72H22Q12 64 16 52Z", "#e9e3ee"], ["M26 50Q26 32 50 34Q74 32 74 50Q74 82 50 82Q26 82 26 50Z", SKIN], ["M36 50A8 8 0 1 0 36.100 50ZM64 50A8 8 0 1 0 64.100 50ZM44 56H56", "", INK, 4], ["M36 58h.1M64 58h.1", "", INK, 6], ["M42 71Q50 77 58 71", "", INK, 4], ["M14 96Q18 82 50 84Q82 82 86 96Z", "#9a63f0"]]],
  intern: [t("Praktikant"), t("Unbezahlt und billig. Schläft nach zehn Sekunden ein, bis jemand die Kachel antippt."), [["M22 96Q22 72 50 72Q78 72 78 96Z", BLUE], ["M44 74L50 96L56 74Z", RED, INK, 4], ["M26 44Q26 20 50 20Q74 20 74 44Q74 74 50 74Q26 74 26 44Z", SKIN], ["M24 40Q18 10 46 12Q50 2 62 10Q82 12 76 42Q68 26 50 30Q34 26 24 40Z", "#8a5a2a"], eyes(50, 48), ["M44 62Q50 58 56 62", "", INK, 4], ["M30 42L42 45M70 42L58 45", "", INK, 4]]],
  shred: [t("Schredder"), t("Frisst Kleingedrucktes und jeden zweiten Reinfall. Verdaut nichts."), [["M22 6H78V44H22Z", WHITE], ["M32 18H68M32 29H56", "", GREY, 5], ["M8 38H92V66H8Z", COAL], ["M18 52H82", "", RED, 6], ["M22 68V90M36 68V96M50 68V88M64 68V96M78 68V90", "", STEEL, 7]]],
  bots: [t("Bot-Farm"), t("Zehntausend Hühner an zehntausend Mäusen. Freilandhaltung."), [["M50 18V4", "", INK, 6], ["M50 4h.1", "", RED, 11], ["M16 20H84V62H16Z", STEEL], ["M34 40h.1M66 40h.1", "", INK, 22], ["M34 40h.1M66 40h.1", "", MINT, 13], ["M34 54H66", "", INK, 5], ["M28 62H72V92H28Z", GREY], ["M28 70L10 82M72 70L90 82", "", INK, 8], ["M40 77H60", "", GOLD, 7]]],
  call: [t("Callcenter"), t("Ruft zurück, auch nachts. Hält die nächste Schikane drei Sekunden länger in der Leitung."), [["M14 58Q14 12 50 12Q86 12 86 58", "", INK, 13], ["M14 58Q14 12 50 12Q86 12 86 58", "", COAL, 5], ["M4 52H26V84H4ZM74 52H96V84H74Z", RED], ["M85 84Q84 96 62 95", "", INK, 6], ["M58 95h.1", "", INK, 13], ["M38 48h.1M50 48h.1M62 48h.1", "", INK, 8]]],
  cloud: [t("Klick-Wolke"), t("Fremde Rechner, die Klicks regnen. Doppelt so viele, solange du selbst nicht klickst."), [["M24 66Q4 66 6 48Q8 34 24 36Q28 12 50 14Q70 14 74 32Q96 30 95 50Q94 66 76 66Z", GLASS], ["M44 52V84L50 76L56 92L64 89L58 74H68Z", WHITE, INK, 5]]],
  hole: [t("Schwarzes Loch"), t("Bestellt alles ab, auch Licht. Wird mit jeder gefallenen Etage stärker."), [["M50 8A42 42 0 1 1 49.900 8Z", INK], ["M50 20Q78 22 78 50Q76 72 54 72Q36 70 36 52Q38 40 50 40Q58 42 58 50", "", "#9a63f0", 7], ["M18 30h.1M86 66h.1M30 82h.1", "", GOLD, 7]]],
};
/** Hausregeln: was in dieser Firma anders ist */
export const RULES = {
  wait: t("Die Uhr läuft erst, wenn du die erste Gabel kaufst."), ring: t("Es klingelt! Dann stehen alle Helfer still, und nur deine Klicks zählen."), refill: t("Nur dreißig Sekunden, aber jede leere Etage bringt fünf dazu."),
  sale: t("Die Preise fallen, solange du nichts kaufst. Danach springen sie zurück."), course: t("Der Pfandkurs schwankt. Kauf ein, wenn er oben ist."), twins: t("Schlagzeilen kommen im Doppelpack. Eine ist echt, die andere hat ein Sternchen."),
  budget: t("Viel Pfand am Anfang, danach kommt keins mehr. Teil es klug ein."), memory: t("In den Speicher passen nur zwei Sorten Helfer. Die dritte wirft die älteste hinaus."), caps: t("BEI GROSSSCHREIBUNG zählen Klicks doppelt, bei kleinschreibung die Helfer."),
  uncles: t("Drei Briefe auf einmal. Lass sie durch, jeder bringt ein Erbe mit."), regrow: t("Sobald niemand klickt, wächst die Firma nach."), orbit: t("Die Firma fährt im Kreis. Bleib mit dem Finger dran."),
  pyramid: t("Jeder Helfer macht den nächstteureren stärker. Breit einkaufen lohnt sich."), fee: t("Jede Etage fällt erst gegen eine winzige Gebühr. Heb Pfand dafür auf."), chain: t("Jede erwischte Schlagzeile lockt zwei neue an, Reinfälle auch."),
  coffee: t("Der Turbo hält fast doppelt so lang. Danach liegen die Helfer drei Sekunden flach."), title: t("Von jedem Helfer gibt es höchstens drei. Der Titel reicht."), ink: t("Jeder Kauf macht alles andere zehn Prozent teurer."), choir: t("Solange die Wikinger singen, hören die Helfer schlecht. Jede zweite Etage verstummt einer. Was als Nächstes kommt, verrät das Lied."),
};
/** Was es ab diesem Level gibt, siehe SINCE */
const NEWS = {
  oma: t("Neu: Oma klickt mit und arbeitet von allein weiter."), gold: t("Neu: goldene Schlagzeilen. Tipp sie an, dann zählt fünf Sekunden lang alles dreifach."), intern: t("Neu: der Praktikant. Billig, schläft aber gern ein. Tipp dann die Kachel an."),
  cookie: t("Neu: Die Firma lernt. Eine Rundmail verrät, was sie als Nächstes gegen dich tut."), letter: t("Neu: Omas Brief. Zieht er über die Firma, lass kurz los. Kommt er durch, legt Oma Geld bei."), EXPUNGE: t("Neu: EXPUNGE beißt ein großes Stück ab und räumt weg, was gerade im Weg steht."),
  shred: t("Neu: der Schredder. Und ab jetzt gibt es Startpfand."), fake: t("Neu: Reinfälle. Sternchen, gezackter Rand und „Anzeige“ heißt: Finger weg."), captcha: t("Neu: das Captcha. Es hält deinen fleißigsten Helfer auf, bis du alle Dosen gefunden hast."),
  bots: t("Neu: die Bot-Farm. Ältere Helfer arbeiten ab jetzt von Anfang an mit."), IDLE: t("Neu: IDLE klickt eine Weile für dich. Du kaufst solange ein."), price: t("Neu: die Preiserhöhung. Dein bester Helfer wird für eine Weile teuer und lahm."), call: t("Neu: das Callcenter. Mit ihm kommen Schikanen drei Sekunden später."),
  flee: t("Neu: Der Abmelden-Link rennt jetzt manchmal weg."), cloud: t("Neu: die Klick-Wolke. Sie regnet doppelt, solange du selbst nicht klickst."), decoy: t("Neu: falsche Knöpfe. Nur einer davon ist keine Werbung."), hole: t("Neu: das Schwarze Loch. Es wird mit jeder leeren Etage stärker."),
};
export const GOLDEN = [t("Diese Dose klickte einmal. Was dann geschah …"), t("Ärzte hassen diese Dose"), t("7 Bohnen sehen dich an. Nummer 4 blinzelt"), t("Oma klickt seit 1978. Aus Trotz"), t("Du glaubst nicht, was in Etage 3 gärt"), t("Dieser Rülpser ging um die Welt. Zweimal"), t("Schock: Abmelde-Knopf funktioniert (Einzelfall)"), t("Dose öffnet sich selbst. Fachwelt ratlos"), t("Reich mit Pfand: Teil 1 von 94"), t("Ballaststoffe: 9 Fakten. Der letzte entweicht")];
export const FAKES = [t("Alles gratis!*"), t("Du bist Besucher Nr. 1.000.000!*"), t("Hier klicken, um nicht zu klicken*"), t("Dein Paket wartet. Welches? Egal*"), t("Nur noch 0 Stück! Greif zu*")];
export const MEMO = {
  cookie: t("Betreff: Deine Privatsphäre. Wir fragen ab sofort vorher. Und danach. Und dazwischen."), flee: t("Betreff: Abmelden jetzt noch einfacher. Der Knopf ist neu. Er ist sportlich."), captcha: t("Betreff: Ist „{0}“ ein Mensch? Wir fragen nur. Bitte alle Dosen antippen."),
  decoy: t("Betreff: Mehr Auswahl! Vier Knöpfe. Einer davon tut etwas."), price: t("Betreff: Gute Nachricht zu „{0}“. Der Preis bewegt sich. Nach oben ist auch eine Richtung."), last: t("Betreff: Jemand isst die Firma. Bitte nicht füttern. Gez. Geschäftsleitung, letzte Etage"),
};
/** Der Chor singt, was kommt */
export const SONG = { cookie: t("♪ Dose, Dose, Keks und Dose! Nimmst du einen Keks zur Dose? ♪"), flee: t("♪ Lauf, du kleiner Knopf, lauf schneller, denn die Dose hat Appetit! ♪"), decoy: t("♪ Vier Türen hat das Dosenhaus, durch drei davon kommt keiner raus! ♪"), captcha: t("♪ Such die Dose, such die Dose, wer sie findet, ist ein Mensch! ♪"), price: t("♪ Dose, Dose, dreimal teurer, dafür schmeckt sie nur noch halb! ♪") };
export const LINES = {
  start: [t("Das riecht nach Rabatt. Mahlzeit!"), t("Klick, klick, haps."), t("Eine ganze Firma! Und ich hab noch gar nicht gefrühstückt.")],
  floor: [t("Eine Etage weniger. Schmeckte nach Teppich."), t("Mmh, Buchhaltung. Knusprig."), t("Der Aufzug hatte Gräten."), t("Die Personalabteilung war zäh. Wie immer.")],
  last: [t("Letzte Etage! Alle Mann an die Gabeln!"), t("Gleich fällt sie um. Mund auf!")],
  gold: [t("Eine Schlagzeile! Die gehen direkt in die Hüfte."), t("Turbo! Mein Deckel klappert!")], fake: [t("Bäh, Werbung. Und jetzt läuft ein Abo."), t("Reingefallen. Da stand doch „Anzeige“ dran.")],
  letter: [t("Halt, das war Omas Brief! Den isst man nicht."), t("Oma schreibt nie wieder. Bis Dienstag.")], post: [t("Post von Oma! Mit zehn Euro drin."), t("Der Brief ist durch. Oma hat Geld beigelegt.")],
  late: [t("Schneller! Der Pförtner schließt gleich ab."), t("Noch zehn Sekunden. Ich kaue schon mit beiden Backen.")], won: [t("Leer. Nicht mal das Impressum ist übrig."), t("Firma geschlossen. Wegen Appetit.")],
};
/** Woran es lag, siehe Firm.why */
export const WHY = {
  close: t("Da fehlte nur noch ein Bissen. Noch einmal, mit leerem Magen!"), door: t("An der Kasse ging nichts mehr. Leg rechtzeitig Pfand für die Gebühr zurück."), lazy: t("Pfand auf der hohen Kante klickt nicht. Kauf ein, sobald eine Kachel hell wird."), letter: t("Omas Briefe haben Zeit gekostet. Lass kurz los, wenn einer über die Firma zieht."),
  fake: t("Zu viele Reinfälle. Steht ein Sternchen dran, ist es Werbung."), block: t("Die Banner standen zu lange im Weg. Klick sie schnell weg, sie kosten sonst nur Zeit."), hold: t("Der Finger war oft in der Luft. Einfach halten, hämmern musst du nicht."), link: t("Halt den Finger auf den wandernden Abmelden-Link. Dort zählt jeder Klick dreifach."), plan: t("Das war knapp kalkuliert. Kauf die teuren Helfer früher, dann laufen die Zahlen davon."),
};

/** Zahlwörter: Was als Zahl nicht mehr auszuhalten ist, bekommt einen Namen */
const WORDS = [t("Pfand"), t("Kilopfand"), t("Megapfand"), t("Gigapfand"), t("Terapfand"), t("Petapfand"), t("Exapfand"), t("Zettapfand"), t("Yottapfand"), t("Phantastillionen Pfand"), t("mehr Pfand, als es Dosen gibt")], LETTERS = ["", " k", " M", " G", " T", " P", " E", " Z", " Y", " Ph", " ∞"];
const step = n => Math.min(WORDS.length - 1, n < 1e4 ? 0 : Math.floor(Math.log10(n * 1.0000001) / 3));
export const digits = n => { const i = step(n), m = i ? n / 1000 ** i : Math.floor(n); return number.format(i ? Number(m.toPrecision(3)) : m); }, short = n => digits(n) + LETTERS[step(n)], unit = n => WORDS[step(n)];

export function firmOf(k, hard = false) {
  const { name, boss, rules } = plan(k, hard), [look, place, how, title = WORLD.places[place]?.[0], art] = FIRMS[name], known = hard || k > 36;
  if (boss) return { look, how, name: foeName(k + 36), art: foe(k + 36), icon: foe(k + 36), place: -1 };
  return { look, place, name: title, how: [how, ...known ? [...rules].map(rule => RULES[rule]) : []].filter(Boolean).join(" "), art, icon: art || HOUSE };
}
export function brief(k, hard = false) {
  const { time, floors, rules } = plan(k, hard), { name, how, icon } = firmOf(k, hard), what = Object.keys(NEWS).find(key => SINCE[key] === k);
  const fresh = hard || k > 36 ? "" : [NEWS[what], ...[...rules].map(rule => RULES[rule])].filter(Boolean).join(" ");
  return { how, count: time, label: t("Sekunden"), per: 15, aims: [[name, icon, floors]], ...fresh ? { fresh } : {} };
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
