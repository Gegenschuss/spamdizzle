// Die Geschichte zu Dosenrausch: kurze Szenen zwischen den Leveln, höchstens sechs Sätze, jeder mit einem Klick weg.
// Jedes der drei Kapitel steht für sich und lässt sich zuerst spielen. Woher der ganze Spam kommt, zeigt sich erst am Ende des Pürees
// (die fehlende Ecke steht schon in Szene 1).

import { BOSS, INK, foe, foeName } from "./art.js";
import { scenery, world } from "./atlas.js";
import { chapter, place as stop } from "./chapters.js";
import { el, graft, number, svg, t } from "./core.js";
import { calm, hop, placeDieter } from "./dieter.js";
import * as noise from "./noise.js";
import { G } from "./pen.js";

// --- Wer mitspielt, gezeichnet auf 100 mal 100: [Pfad, Füllung, Linie, Breite] ---

const WHITE = "#fff", RED = "#e0304f", GOLD = "#ffd21f", BLUE = "#4b86f5", STEEL = "#c9d4da", BARE = "none";
const eyes = (x, y, far = 11, big = 15) => [[`M${x - far} ${y}h.1M${x + far} ${y}h.1`, "", INK, big + 5], [`M${x - far} ${y}h.1M${x + far} ${y}h.1`, "", WHITE, big], [`M${x - far + 1.5} ${y + 1.5}h.1M${x + far + 1.5} ${y + 1.5}h.1`, "", INK, big * .42]];
const thin = shapes => shapes.map(([d, fill, line = INK, wide = 6]) => [d, fill, line, wide * .7]);
const CAST = {
  dieter: { name: t("Dieter"), pitch: 210 },
  post: { name: t("Elfriede"), pitch: 330, art: [
    ["M44 80H56V99H44Z", "#8a5a44"], ["M84 60V34H95L91 40L95 46H86", RED], ["M80 56h6", ""],
    ["M20 44Q20 23 50 23Q80 23 80 44V84H20Z", "#5fb8a8"], ["M20 44Q20 23 50 23Q80 23 80 44Z", "#83d3c4"],
    ["M24 32Q16 24 26 19Q28 9 39 13Q43 4 53 9Q64 4 67 14Q80 13 77 24Q83 30 74 34Q62 27 50 29Q36 27 24 32Z", "#efe9f4"], ["M44 9a8 8 0 1 1 13 0", "#efe9f4"],
    ...eyes(50, 47, 12, 14), ["M50 47h.1M26 45L22 43M74 45L78 43M46 46q4-3 8 0", "", GOLD, 2.5], ["M38 36.500a10.500 10.500 0 1 1-.1 0ZM62 36.500a10.500 10.500 0 1 1-.1 0Z", "", GOLD, 2.5],
    ["M31 64H69V72H31Z", INK], ["M37 68L40 59H62L60 68Z", WHITE, INK, 2], ["M33 78Q50 84 67 78", "", INK, 2.5]] },
  prince: { name: t("Prinz Vorkasse"), pitch: 150, art: [
    ["M26 52Q6 72 10 97H90Q94 72 74 52Z", "#7a2fb0"], ["M40 66H60V97H40Z", "#ffd9a0"], ["M50 74h.1M50 84h.1", "", GOLD, 6],
    ["M22 50Q50 70 78 50L85 61Q50 82 15 61Z", WHITE], ["M28 60h.1M42 68h.1M58 68h.1M72 60h.1", "", INK, 4],
    ["M22 24H78V58H22Z", WHITE], ["M22 24L50 41L78 24Z", "#ffe9a8"], ["M30 24L25 6L40 15L50 2L60 15L75 6L70 24Z", GOLD], ["M50 17h.1M38 19h.1M62 19h.1", "", RED, 5],
    ...eyes(50, 44, 13, 11), ["M31 37L41 36M69 37L59 36", "", INK, 2.5], ["M50 52Q42 47 34 51Q30 55 25 50Q29 60 40 58Q47 58 50 54Q53 58 60 58Q71 60 75 50Q70 55 66 51Q58 47 50 52Z", INK, INK, 1]] },
  fish: { name: t("Angela Haken"), pitch: 390, art: [
    ["M50 84L26 98Q50 91 74 98Z", "#3f7fe0"], ["M27 58Q8 58 10 76Q24 78 32 68ZM73 58Q92 58 90 76Q76 78 68 68Z", "#3f7fe0"],
    ["M50 9Q78 20 77 54Q74 82 50 90Q26 82 23 54Q22 20 50 9Z", "#6aa9ff"], ["M50 62Q66 62 66 72Q60 86 50 89Q40 86 34 72Q34 62 50 62Z", "#cfe4ff", BARE], ["M40 76q5 4 10 0q5 4 10 0M44 82q3 3 6 0q3 3 6 0", "", "#6aa9ff", 2.5],
    ["M22 40Q20 5 50 5Q80 5 78 40", "", INK, 6], ["M22 40Q20 5 50 5Q80 5 78 40", "", "#c9d4da", 2.5], ["M16 34H26V50H16Z", RED], ["M21 50Q22 65 37 65", "", INK, 3], ["M37 65h.1", "", INK, 7],
    ...eyes(50, 37, 13, 17), ["M27 27L31 31M33 23L35 28M73 27L69 31M67 23L65 28", "", INK, 2.5], ["M39 56Q45 51 50 54Q55 51 61 56Q50 66 39 56Z", RED], ["M41 56.500Q50 59 59 56.500", "", INK, 2],
    ["M80 47v9q0 6-5 6t-4-6l3 2", "", INK, 5.5], ["M80 47v9q0 6-5 6t-4-6l3 2", "", GOLD, 2.5]] },
  jack: { name: t("Jack Pott"), pitch: 270, art: [
    ["M80 52H90V24", "", INK, 8], ["M80 52H90V24", "", "#c9d4da", 3.5], ["M90 15a7 7 0 1 1-.1 0Z", GOLD],
    ["M44 14a6 8 0 0 1 12 0Z", GOLD], ["M50 2v-1M39 5l-2-2M61 5l2-2", "", GOLD, 3], ["M17 30Q17 14 31 14H69Q83 14 83 30V97H17Z", RED], ["M23 34H77V60H23Z", WHITE], ["M41 34V60M59 34V60", "", INK, 2.5],
    ["M46 42H54L49 53", "", RED, 4.500], ["M32 47h.1M68 47h.1", "", INK, 18], ["M32 47h.1M68 47h.1", "", WHITE, 13], ["M34 48h.1M70 48h.1", "", INK, 6], ["M25 28Q31 22 38 27M62 27Q69 22 75 28", "", INK, 3],
    ["M31 73H69Q67 91 50 91Q33 91 31 73Z", INK], ["M34 73H66V78H34Z", WHITE, BARE], ["M41 87Q50 80 59 87Q50 91 41 87Z", "#ff8fa8", BARE], ["M50 66L37 61V71ZM50 66L63 61V71Z", GOLD, INK, 2]] },
  boss: { name: t("Noreply"), pitch: 85, art: thin(BOSS) }, engine: { name: foeName(108), pitch: 85, art: thin(foe(108)) },
  modem: { name: foeName(48), pitch: 700, art: thin(foe(48)) }, giant: { name: foeName(60), pitch: 65, art: thin(foe(60)) }, vikings: { name: foeName(72), pitch: 100, art: thin(foe(72)) },
  burn: { name: foeName(84), pitch: 90, art: thin(foe(84)) }, gas: { name: foeName(96), pitch: 60, art: thin(foe(96)) }, bounce: { name: foeName(112), pitch: 140, art: thin(foe(112)) }, calendar: { name: foeName(116), pitch: 260, art: thin(foe(116)) }, rear: { name: foeName(120), pitch: 55, art: thin(foe(120)) },
  support: { name: t("Technischer Support"), pitch: 240, art: [
    ["M80 84Q98 84 94 66", "", INK, 3], ["M16 50Q18 38 30 38H70Q82 38 84 50L92 97H8Z", BLUE], ["M8 34Q6 9 30 9H70Q94 9 92 34L73 38Q74 25 64 25H36Q26 25 27 38Z", "#4a4f66"], ["M36 82h.1M50 82h.1M64 82h.1M36 91h.1M50 91h.1M64 91h.1", "", WHITE, 6],
    ...eyes(50, 53, 13, 14), ["M34 43L43 45M66 43L57 45", "", INK, 2.5], ["M39 67Q50 77 61 67Z", INK], ["M43 68.500H57", "", WHITE, 2.5], ["M19 52Q14 70 34 72", "", INK, 3], ["M34 72h.1", "", RED, 7]] },
  cactus: { name: "Bella", pitch: 420, art: [
    ["M22 82H78L72 98H28Z", "#e0702f"], ["M31 62H20Q10 62 10 50V40Q10 33 16 33Q22 33 22 40V48Q22 51 26 51H31Z", "#5fbf7a"], ["M69 54H78Q90 54 90 42V32Q90 25 84 25Q78 25 78 32V40Q78 43 74 43H69Z", "#5fbf7a"], ["M30 83V34Q30 14 50 14Q70 14 70 34V83Z", "#7fd392"],
    ["M50 14Q38 14 38 5Q46 1 50 9Q54 1 62 5Q62 14 50 14Z", "#ff8fa8"], ["M36 74l-3 3M46 77v4M56 77l2 4M65 72l3 3M36 28l-3-3M64 28l3-3", "", INK, 2], ...eyes(50, 43, 10, 14), ["M31 34L36 37M35 30L39 34M69 34L64 37M65 30L61 34", "", INK, 2.5], ["M41 60Q46 56 50 59Q54 56 59 60Q50 70 41 60Z", RED]] },
  phone: { name: t("Unbekannte Nummer"), pitch: 480, art: [
    ["M26 6H74Q82 6 82 14V90Q82 98 74 98H26Q18 98 18 90V14Q18 6 26 6Z", "#4a4f66"], ["M25 17H75V79H25Z", "#bfe9ff"], ["M44 11.500H56", "", STEEL, 3], ["M50 88h.1", "", STEEL, 8], ["M60 17L52 28L63 34L55 46M63 34L75 30M52 28L42 22", "", INK, 2],
    ...eyes(50, 48, 11, 15), ["M33 37Q39 32 45 36M55 36Q61 32 67 37", "", INK, 3], ["M40 66Q50 58 60 66Q50 74 40 66Z", INK], ["M30 56Q26 63 30 65Q34 63 30 56Z", BLUE, INK, 2]] },
  pump: { name: t("Pumpen-Paul"), pitch: 170, art: [
    ["M22 88H78V98H22Z", STEEL], ["M50 26V10", "", INK, 9], ["M50 26V10", "", STEEL, 4], ["M26 9H74", "", INK, 13], ["M26 9H74", "", BLUE, 7], ["M68 78Q90 80 88 56Q87 46 92 40", "", INK, 8], ["M68 78Q90 80 88 56Q87 46 92 40", "", "#8a6f77", 3.500], ["M32 26H68V90H32Z", RED],
    ...eyes(50, 46, 9, 14), ["M37 35L46 38M63 35L54 38", "", INK, 3], ["M36 59Q43 54 50 58Q57 54 64 59Q58 64 50 61Q42 64 36 59Z", INK], ["M41 69Q50 77 59 69", "", INK, 3], ["M38 82H62", "", "#ff9aac", 3]] },
  doc: { name: t("Dr. Pille"), pitch: 300, art: [
    ["M28 84L20 98H80L72 84Z", WHITE], ["M24 40Q24 10 50 10Q76 10 76 40V52H24Z", RED], ["M24 52H76V64Q76 92 50 92Q24 92 24 64Z", WHITE], ["M50 6a10 10 0 1 1-.1 0Z", STEEL], ["M50 13a3 3 0 1 1-.1 0Z", INK], ["M27 22Q50 14 73 22", "", INK, 2.5],
    ...eyes(50, 44, 12, 14), ["M38 34a10 10 0 1 1-.1 0ZM62 34a10 10 0 1 1-.1 0Z", "", INK, 2.5], ["M40 62Q50 71 60 62Z", INK], ["M32 66Q30 86 46 84Q56 82 54 92", "", INK, 3], ["M54 94h.1", "", INK, 10], ["M54 94h.1", "", STEEL, 5]] },
  duck: { name: t("Gummiente"), pitch: 520, art: [
    ["M2 88q8-7 16 0t16 0t16 0t16 0t16 0t16 0V99H2Z", "#c6e84a"], ["M14 66Q8 46 26 54Q34 58 44 54Q32 42 36 26Q42 8 60 10Q82 14 78 36Q76 46 70 52Q84 60 80 76Q74 90 48 90Q18 90 14 66Z", GOLD], ["M74 28Q92 24 95 33Q92 42 75 41Z", "#f0913a"], ["M75 34H90", "", INK, 2],
    ["M58 28h.1", "", INK, 17], ["M58 28h.1", "", WHITE, 12], ["M60 29h.1", "", INK, 5.5], ["M36 68Q46 78 62 70", "", "#d9a800", 4]] },
  germ: { name: t("Bakterien"), pitch: 640, art: [
    ["M12 62L2 56M10 74L1 78M88 62L98 56M90 74L99 78M30 92L26 99M50 94V99M70 92L74 99M34 34L28 24M50 30V19M66 34L72 24", "", INK, 4], ["M10 64Q10 32 50 32Q90 32 90 64Q90 94 50 94Q10 94 10 64Z", "#a5e3c4"], ["M24 80h.1M78 78h.1M66 86h.1", "", "#6fc49a", 7],
    ...eyes(50, 56, 20, 15), ["M50 49h.1", "", INK, 23], ["M50 49h.1", "", WHITE, 18], ["M51 50h.1", "", INK, 7], ["M36 74Q50 86 64 74Z", INK]] },
  norbert: { name: t("Norbert"), pitch: 130, art: [
    ["M7 26H93V90H7Z", WHITE], ["M7 26L50 53L93 26Z", "#ffd9df"], ...eyes(50, 60, 15, 13), ["M27 50Q33 45 40 50M60 50Q67 45 73 50", "", INK, 3], ["M38 74Q50 86 62 74Z", INK],
    ["M27 69Q21 78 27 80Q33 78 27 69Z", "#8ccbf5", INK, 2], ["M17 26L14 14L31 26ZM83 26L86 14L69 26Z", RED]] },
  young: { name: t("Ein junger Mann"), pitch: 190, art: [["M7 26H93V90H7Z", WHITE], ["M7 26L50 53L93 26Z", "#ffd9df"], ...eyes(50, 62, 15, 13), ["M36 74Q50 90 64 74Z", INK], ["M30 28Q34 6 62 8Q50 12 54 18Q66 12 74 26Q52 34 30 28Z", "#8a4a24"], ["M64 74l5-4m0 9l-6-3", "", RED, 3]] },
};

// --- Wo es spielt: meistens vor dem Ort auf der Weltkarte, an dem das Level liegt. Nur zwei Räume sind eigene: das Rechenzentrum von 1978 und ein Café von 1970. ---

const grid = (wide, high, draw) => Array.from({ length: wide * high }, (_, i) => draw(i % wide, Math.floor(i / wide), i)).join("");
const ROOMS = {
  past: ["#c9762f", grid(8, 5, (x, y) => `<circle cx="${x * 58}" cy="${y * 46}" r="25" fill="#e39a3c"/><circle cx="${x * 58}" cy="${y * 46}" r="13" fill="#8a4a24"/>`) + grid(3, 1, x => `<path d="M${x * 140 + 14} 46h92v154h-92z" fill="#d8cfb4" stroke="#5a3018" stroke-width="4"/><path d="M${x * 140 + 26} 118h68v62h-68z" fill="#b8ad8c"/>` +
    `<path d="M${x * 140 + 39} 82h.1m42 0h.1" stroke="#5a3018" stroke-width="34" stroke-linecap="round"/><path d="M${x * 140 + 39} 82h.1m42 0h.1" stroke="#d8cfb4" stroke-width="11" stroke-linecap="round"/><path d="M${x * 140 + 34} 132h52m-52 14h30m-30 14h44" stroke="#7d7357" stroke-width="5"/>`) + '<rect y="196" width="400" height="60" fill="#5a3018"/>'],
  cafe: ["#9ccfba", grid(20, 5, (x, y) => (x + y) % 2 ? `<rect x="${x * 20}" y="${y * 20 + 100}" width="20" height="20" fill="#f4fbf6"/>` : "") + '<path d="M22 20h150v64h-150z" fill="#cdeaf6" stroke="#3f7a66" stroke-width="6"/><path d="M97 20v64M22 42h150" stroke="#3f7a66" stroke-width="4"/><path d="M228 16h140v70h-140z" fill="#2f4a40" stroke="#6b4a2a" stroke-width="6"/>' +
    '<path d="M244 34h64m-64 16h84m-84 16h50" stroke="#f4fbf6" stroke-width="5" stroke-linecap="round"/><path d="M344 34h8m-8 16h8m-8 16h8" stroke="#ffd21f" stroke-width="5" stroke-linecap="round"/><rect y="180" width="400" height="16" fill="#e0304f"/><rect y="196" width="400" height="60" fill="#8a2338"/>'],
};

// --- Was gesagt wird ---

/** Vor welchem Level: [Wo, dann wer was sagt]. Wo ist die Mitte des Bildes auf der Karte dieses Levels, „“ heißt: da, wo das Level liegt. */
export const SCENES = {
  1: [[200, 740],
    ["post", t("Da ist ja die Dose! Ich bin Elfriede. Briefkasten seit 1974, Rücken seit 1975.")],
    ["dieter", t("Hallo! Ich bin Dieter. Ich bin leer.")],
    ["post", t("Das trifft sich. Ich bin voll. Jede Nacht spült das Spam-Meer neue Mails an. Alle von einem gewissen Noreply.")],
    ["dieter", t("Kann man das essen?")],
    ["post", t("Schätzchen, das ist Spam. Dafür sind Dosen gemacht! Aber immer nur drei Gleiche auf einmal, sonst gibt es Blähungen.")],
    ["post", t("Und jeder Mail hier am Strand fehlt dieselbe Ecke. Als hätte schon mal jemand probiert.")]],
  4: [[588, 745],
    ["post", t("Vorsicht, die Kettenbrief-Inseln! Schon neunmal um die Welt getrieben. Wer anlegt, muss an zehn weiterschicken.")],
    ["dieter", t("Und wenn nicht?")],
    ["post", t("Ein Mann hat die Kette einmal unterbrochen. Am nächsten Tag fiel ihm ein Brötchen runter.")],
    ["dieter", t("Auf die Butterseite?")],
    ["post", t("Auf die Butterseite! Und wer mitmacht, kriegt von einem Milliardär 245 Dollar pro Brief. Der erste wartet seit 1997.")],
    ["dieter", t("Ich nehme das Brötchen.")]],
  6: [[954, 404],
    ["dieter", t("Eine Flaschenpost! „Ich bin eine reiche Witwe und vermache alles einer ehrlichen Dose.“")],
    ["post", t("Ach, die Witwe. Die liegt seit zwanzig Jahren im Sterben. Jeden Dienstag.")],
    ["dieter", t("„PS: Schicken Sie mir Ihre Kontonummer, Ihren Ausweis und ein Foto von Ihrem Deckel.“")],
    ["post", t("Und? Was machst du jetzt?")],
    ["dieter", t("Auf der Flasche ist Pfand.")],
    ["post", t("Pfand, soso. Und pass auf, wo du hintrittst: Die Witwe schickt neuerdings Sülze mit.")]],
  8: [[204, 450],
    ["prince", t("STRENG VERTRAULICH! SEHR GEEHRTE LIEBE DOSE! Ich bin Prinz Vorkasse und habe vierzig Millionen, aber kein Konto.")],
    ["dieter", t("Ich auch nicht. Ich habe einen Deckel.")],
    ["prince", t("Welch ein Zufall! Mein verstorbener Onkel hieß genau wie du: Herbert Dose! Du erbst alles, für 4,19 Euro Gebühr.")],
    ["dieter", t("Warum nimmst du die nicht von den vierzig Millionen?")],
    ["prince", t("… Das hat in elf Jahren noch nie jemand gefragt.")],
    ["prince", t("Aber Finger weg von dem Brief da! Der ist von einer Oma. Bei echter Post hört selbst bei mir der Spaß auf.")]],
  11: [[572, 520],
    ["fish", t("Guten Tag, VORNAME NACHNAME. Hier ist die Sicherheitsabteilung Ihrer Bank. Ihr Deckel wurde gesperrt.")],
    ["dieter", t("Ich heiße Dieter.")],
    ["fish", t("Das hätte da eigentlich stehen sollen. Klicken Sie zur Bestätigung einfach auf diesen Haken.")],
    ["dieter", t("Da hängt ein Wurm dran.")],
    ["fish", t("Das ist unser neues Logo. … Ach, gehen Sie weiter. Noreply weiß längst, dass Sie kommen.")],
    ["dieter", t("Den Wurm nehme ich mit.")]],
  12: ["",
    ["boss", t("DIESE NACHRICHT WURDE AUTOMATISCH ERSTELLT.")],
    ["dieter", t("Hallo! Ich bin Dieter.")],
    ["boss", t("BITTE ANTWORTEN SIE NICHT AUF DIESE NACHRICHT.")],
    ["dieter", t("Ich antworte nicht. Ich esse.")],
    ["boss", t("IHR ANLIEGEN IST UNS WICHTIG. SIE SIND NUMMER {0} IN DER WARTESCHLANGE.", number.format(1024))]],
  13: ["",
    ["post", t("Du hast Noreply verputzt! Darauf eine Briefmarke. Die gute, mit Geschmack.")],
    ["dieter", t("Im Umschlag lag noch ein Zettel.")],
    ["post", t("Lies vor!")],
    ["dieter", t("„Ich bin bis zum 14. nicht im Büro. In dringenden Fällen wenden Sie sich bitte an niemanden.“")],
    ["post", t("Das war nur die Abwesenheitsnotiz! Der echte Noreply sitzt ganz am Ende des Meeres. Auf Kap Noreply.")]],
  15: [[640, 236],
    ["jack", t("HERZLICHEN GLÜCKWUNSCH! Du bist die millionste Dose auf dieser Seite!")],
    ["dieter", t("Und wer war vor mir dran?")],
    ["jack", t("Auch die millionste! Hier gewinnen ALLE! Ich brauche nur deine Adresse und deine Schuhgröße!")],
    ["dieter", t("Ich trage keine Schuhe.")],
    ["jack", t("Dann gewinnst du ZWEI Paar! Völlig GRATIS! Der Versand kostet 49,90 Euro. Pro Schuh.")]],
  18: [[786, 326],
    ["prince", t("Dose! Nimm mich mit! Im Palast glaubt mir auch keiner mehr.")],
    ["dieter", t("Hast du überhaupt einen Palast?")],
    ["prince", t("Eine Garage. Mit Krone.")],
    ["dieter", t("Du kannst die Reste tragen.")],
    ["prince", t("Endlich vertraut mir jemand etwas an! Ich bräuchte vorher nur eine kleine Geb… Verzeihung. Gewohnheit.")],
    ["dieter", t("Trag schneller. Da vorn steht „Nur noch heute!“, und die Zahl darauf wird kleiner.")]],
  21: [[750, 550],
    ["jack", t("SENSATION! Exklusiv für dich: Ich bin PLEITE!")],
    ["dieter", t("Was ist passiert?")],
    ["jack", t("Ich habe einmal bei mir selbst gespielt. Kein Gewinn, aber der Versand kostete trotzdem 49,90 Euro!")],
    ["jack", t("Jetzt gehöre ich Noreply. Wir ALLE! Wer keine tausend Mails am Tag liefert, muss auf die Serverfarm!")],
    ["dieter", t("Eine Farm! Was wächst da?")],
    ["jack", t("Nur die WARTESCHLANGE!")]],
  23: [[820, 800],
    ["fish", t("Geben Sie mir Ihr Passwort, dann zeige ich Ihnen den Weg.")],
    ["dieter", t("Mein Passwort ist „Hunger“.")],
    ["fish", t("Einfach so? … Ist das ein Trick?")],
    ["dieter", t("Nein. Es steht auch auf meinem Deckel.")],
    ["fish", t("Zu Noreply? Am Friedhof der Pakete vorbei. Alle an 1,99 Euro Zoll gestorben. Und ändern Sie Ihr Passwort!")]],
  24: ["",
    ["boss", t("WIR HABEN UNSERE DATENSCHUTZBESTIMMUNGEN AKTUALISIERT. BITTE DENKEN SIE VOR DEM AUSDRUCKEN AN DIE UMWELT.")],
    ["prince", t("Nicht lesen! Es sind neunzig Seiten!")],
    ["dieter", t("Neunzig Seiten? Mit Soße?")],
    ["boss", t("MIT DEM WEITERKAUEN STIMMEN SIE ALLEM ZU.")],
    ["dieter", t("Mahlzeit.")]],
  25: [[868, 880],
    ["dieter", t("Knusprig. Nur die Ecke fehlte wieder. Innen lag ein Zettel.")],
    ["post", t("Sag nicht, noch eine Abwesenheitsnotiz.")],
    ["dieter", t("Eine Lesebestätigung. „Gegessen: 12:03 Uhr. Gelesen: 12:04 Uhr. Noreply.“")],
    ["post", t("Und was treibt da im Wasser? Eine Gummiente, ein Löffel … Das frisst nicht einmal du. Das muss unten raus.")],
    ["post", t("Komisch. Du isst und isst, und das Meer wird nicht leerer. Es riecht nur jeden Tag strenger.")],
    ["dieter", t("Ich rieche nichts.")]],
  28: [[960, 712],
    ["fish", t("Halt dich an der Angelschnur fest, ich ziehe dich durch den Nebel. Und wer redet da die ganze Zeit hinter dir?")],
    ["dieter", t("Entschuldigung.")],
    ["fish", t("Ich habe übrigens gekündigt. Seitdem duze ich. Ich habe mir aus Versehen selbst eine Erpressermail geschickt.")],
    ["dieter", t("Und?")],
    ["fish", t("„Ich habe deine Kamera gehackt und weiß, was du getan hast. Zahl sofort!“ Ich habe bezahlt. Zweimal.")],
    ["fish", t("Seitdem frage ich mich, was ich getan habe.")]],
  30: [[1050, 530],
    ["prince", t("Haltet ein! Da vorn brennt es, und ich bin nicht versichert!")],
    ["post", t("Das ist die Firewall. Durch kommt nur, wer auf der Liste steht.")],
    ["prince", t("Ich stehe auf allen Listen! Auf sämtlichen Sperrlisten der Welt!")],
    ["dieter", t("Ich stehe nur auf der Einkaufsliste.")],
    ["post", t("Und wie willst du da durch?")],
    ["dieter", t("Ich bin aus Blech. Für mich ist das keine Mauer. Das ist Zubereitung.")]],
  32: [[1236, 460],
    ["jack", t("KEKSE! Alles voller KEKSE! Das GEHEIMREZEPT kostet nur 250 Dollar! Bitte an ALLE weiterleiten!")],
    ["fish", t("Das sind Cookies. Wer einen nimmt, den verfolgt drei Monate lang Werbung für Gartenstühle.")],
    ["dieter", t("Ich habe alle akzeptiert.")],
    ["fish", t("Alle? Auch die von den 340 Partnern?")],
    ["dieter", t("Das waren die besten.")]],
  34: [[1440, 340],
    ["post", t("Ich muss dir etwas sagen. Ich kenne Noreply. 1978 hieß er noch Norbert Reply.")],
    ["post", t("Da hat er einen einzigen Brief geschrieben. An alle. Von Hand, mit Herzchen. Und dann hat er gewartet.")],
    ["dieter", t("Und?")],
    ["post", t("Jeden Morgen stand er vor mir und hat nachgesehen. Jahrelang. Ich war jedes Mal leer.")],
    ["post", t("Da hat er eine Maschine gebaut, die für ihn schreibt. Und das Antworten verboten.")],
    ["dieter", t("Leer sein kenne ich. Das ist das Schlimmste.")]],
  36: [[1404, 210],
    ["boss", t("DIES IST KEIN SPAM. FALSCHER EMPFÄNGER? DANN VERNICHTEN SIE DIESE NACHRICHT BITTE SOFORT.")],
    ["dieter", t("Mache ich gleich. Hallo, Norbert.")],
    ["boss", t("DIESER NAME IST IM SYSTEM NICHT … Woher kennst du den?")],
    ["dieter", t("Von Elfriede. Ich würde dir gern antworten. Vorher muss ich aber aufessen.")],
    ["boss", t("DIESES POSTFACH WIRD NICHT GELESEN. … VERSUCH ES TROTZDEM.")]],
  201: [[1404, 210],
    ["dieter", t("„Lieber Norbert, danke für deine {0} Mails. Sie waren alle lecker. Viele Grüße, Dieter.“", number.format(4812))],
    ["norbert", t("Das ist … eine Antwort. Auf eine Mail! Das hat noch nie jemand gemacht!")],
    ["post", t("Siehst du, Norbert. Jetzt lass Jack und die anderen gehen und schreib zurück. Eine Mail. An eine Dose.")],
    ["norbert", t("Schon erledigt! Ich habe auf „Allen antworten“ gedrückt.")],
    ["post", t("Allen?! … Das Meer ist leer, bis auf die eine da. Die ist nicht von dir. Aber die Ecke fehlt auch. Und wie die riecht!")],
    ["dieter", t("Ich rieche nichts.")]],
  37: [[150, 170],
    ["jack", t("HERZLICHEN GLÜCKWUNSCH! Du hast eine TRAUMREISE gewonnen! Willkommen im Kurort BAD KLISCHEE!")],
    ["dieter", t("Danke! Ich bin Dieter, eine Dose. Ist das mit Frühstück?")],
    ["post", t("Und ich bin Elfriede, der Briefkasten. Einer muss ja aufpassen. Was kostet der Spaß?")],
    ["jack", t("GAR NICHTS! Völlig GRATIS! Nur die ABREISE kostet. Jede Stunde das DOPPELTE!")],
    ["post", t("Und wo meldet man sich hier wieder ab?")],
    ["jack", t("Am ABMELDEKNOPF! Noch nie gefunden! Und wer ihn sucht, bekommt DOPPELT so viel Post!")]],
  38: ["",
    ["post", t("Die Abreise arbeiten wir ab, in der Fleischbeschau: Spam frisst du, echte Post lässt du durch.")],
    ["dieter", t("Ist doch beides aus Papier.")],
    ["post", t("Die echte ist von Oma! Und wehe, du verwechselst das!")],
    ["dieter", t("Woran erkenne ich Oma?")],
    ["post", t("An der Briefmarke, an der schönen Schrift und daran, dass sie IMMER SCHREIT.")],
    ["dieter", t("Dann ist Jack auch eine Oma.")]],
  41: [[356, 134],
    ["support", t("Guten Tag, hier spricht die Technik. Ihr Computer hat siebenundvierzig Viren.")],
    ["dieter", t("Ich habe keinen Computer.")],
    ["support", t("Das ist dann das achtundvierzigste Problem. Löschen Sie die Datei mit dem Teddybären und öffnen Sie die Fernwartung.")],
    ["dieter", t("Der Deckel ist offen. Was siehst du?")],
    ["support", t("Schinken. … Einen Moment, ich verbinde Sie mit meinem Vorgesetzten.")]],
  43: [[652, 142],
    ["prince", t("Gestatten, Prinz Vorkasse! Vierzig Millionen, aber kein Konto. Und da steht eine Rakete! Die brauche ich!")],
    ["dieter", t("Komm lieber mit uns. Wir suchen den Abmeldeknopf.")],
    ["prince", t("Erst hole ich meinen Vetter! Der sitzt seit vierzehn Jahren im Weltraum fest. Er braucht nur drei Millionen.")],
    ["jack", t("Das ist eine KRYPTO-Rakete! Die steigt und STEIGT, und dann ist alles WEG!")],
    ["prince", t("Kenne ich. Bei mir heißt das Überweisung. … Ich komme mit.")]],
  44: [[958, 400],
    ["cactus", t("Hallo! Ich bin Bella, 29, Single aus deiner Nähe. Nur 800 Meter entfernt!")],
    ["dieter", t("Du stehst direkt vor mir. Weißt du, wo man sich hier abmeldet?")],
    ["cactus", t("Abmelden? Wir haben uns doch gerade erst kennengelernt! Magst du lange Spaziergänge?")],
    ["dieter", t("Sehr. Kommst du mit?")],
    ["cactus", t("Geht nicht, ich bin festgewachsen. Aber 800 Meter weiter stehe ich noch einmal!")]],
  46: [[100, 398],
    ["phone", t("Hallo Mama! Mein Handy ist kaputt. Das hier ist meine neue Nummer.")],
    ["dieter", t("Ich bin nicht deine Mama. Ich bin eine Dose.")],
    ["phone", t("Hallo Dose! Mein Handy ist kaputt. Ich brauche ganz schnell 2.000 Euro in Geschenkkarten.")],
    ["dieter", t("Wofür denn?")],
    ["phone", t("Für ein Handy. … Bitte ruf nicht zurück. Das Handy ist ja kaputt.")]],
  48: [[1352, 384],
    ["modem", t("PIIIEP. KRRRCH. BOING. BOING. KRRRCH.")],
    ["dieter", t("Hat das Husten?")],
    ["post", t("Das ist ein Modem. So klang früher das Internet. Dahinter liegt die Altstadt. Wenn es einen Knopf gibt, dann dort.")],
    ["modem", t("SIE HABEN GEWONNEN: 500 FREISTUNDEN AUF EINER CD. BITTE LEGEN SIE NICHT AUF.")],
    ["dieter", t("Kann ich gar nicht. Den Hörer habe ich gegessen.")]],
  50: [[706, 650],
    ["pump", t("Na, Döschen? RIESENGROSS in nur dreißig Tagen! Zehnmal pumpen, und du passt in kein Regal mehr!")],
    ["dieter", t("Da kommt doch nur Luft raus.")],
    ["pump", t("NUR Luft? Davon lebe ich seit 1996!")],
    ["dieter", t("Ich bin eine Dose. Wenn ich größer werde, gehe ich auf.")],
    ["pump", t("Keine Sorge! Erst aufpumpen, dann schnell verkaufen. Platzen tust du erst beim Käufer.")]],
  52: [[906, 652],
    ["doc", t("Willkommen! P1LLEN, V!TAMINE und garantiert echte falsche Uhren. Alles ohne Rezept.")],
    ["dieter", t("Warum sprichst du so komisch?")],
    ["doc", t("Pst! Wegen des Spamfilters.")],
    ["dieter", t("Der Spamfilter bin ich.")],
    ["doc", t("… Und ich bin Doktor. Seit fünf Minuten. Die Urkunde war im Angebot.")]],
  54: [[512, 384],
    ["post", t("Da ist er ja, der Abmeldeknopf! Ganz hinten. Hellgrau auf Weiß.")],
    ["dieter", t("„Wirklich abmelden?“ Ja. „Wirklich wirklich?“ Ja. „Auch nicht für eine Gratis-Heizdecke?“ … Ja.")],
    ["post", t("Und? Was steht da jetzt?")],
    ["dieter", t("„Abgemeldet! Sie erhalten ab sofort täglich unseren Abmelde-Newsletter. Zum Abbestellen mit STOPP antworten.“")],
    ["jack", t("ERWISCHT! Der ist nur AUFGEMALT! Den echten hat man 1978 bei der allerersten Spammail VERGESSEN!")],
    ["post", t("1978, soso. Dann muss ihn damals eben jemand nachrüsten.")]],
  56: [[480, 654],
    ["prince", t("Sie ist da! Die Überweisung! Vierzig Millionen!")],
    ["dieter", t("Echt? Dann zahlst du unsere Abreise.")],
    ["prince", t("Echte Rabattpunkte. Einlösbar bis gestern.")],
    ["jack", t("Die Abreise kostet schon EINUNDVIERZIG Millionen! SOFORTKREDIT gefällig? … Ach, gib die Punkte. Ich habe noch NIE gewonnen!")],
    ["prince", t("Nimm, mein Freund. Ganz ohne Gebühr.")]],
  58: [[262, 646],
    ["post", t("Darf ich vorstellen: unsere Zeitmaschine. Nach 1978, zur allerersten Spammail.")],
    ["dieter", t("Das ist ein Faxgerät.")],
    ["post", t("Eben. Jahrelang hat einer per Rundmail einen „Dimensions-Warp-Generator“ gesucht. Dabei steht in jedem Büro einer.")],
    ["prince", t("Ich komme mit! 1978 waren vierzig Millionen noch richtig viel Geld!")],
    ["fish", t("Ich auch. Angela Haken, falsche Bank. Ich suche jemanden, der mir noch vertraut.")],
    ["dieter", t("Alle einsteigen! Deckel zu. Es geht los.")]],
  59: ["past",
    ["dieter", t("Alles ist braun und orange. Ist das Soße?")],
    ["post", t("Das ist 1978. Das ganze Netz passt in ein gedrucktes Adressbuch.")],
    ["fish", t("Ich habe es gelesen. Kein einziges Passwort! Hier vertrauen sich alle.")],
    ["dieter", t("Ist doch schön.")],
    ["fish", t("Es ist entsetzlich. Ich bin arbeitslos, und ich bin noch nicht einmal geschlüpft.")]],
  60: ["past",
    ["giant", t("ICH BIN EIN GROSSRECHNER. ICH WIEGE ZWEI TONNEN UND KANN WENIGER ALS IHR TOASTER.")],
    ["dieter", t("Kannst du Toast?")],
    ["giant", t("NEIN. BITTE LOCHKARTE EINFÜHREN.")],
    ["prince", t("Nehmen Sie meine Kreditkarte. Die hat auch ein Loch.")],
    ["giant", t("KARTE GELESEN. GUTHABEN: EIN LOCH.")]],
  61: ["past",
    ["post", t("Da liegt sie. Die allererste Spammail. An 400 Leute. Das Adressfeld lief über, der Rest steht mitten im Text.")],
    ["fish", t("Jemand will Computer verkaufen. ALLES IN GROSSBUCHSTABEN. Und nicht einmal gelogen. Anfänger.")],
    ["post", t("Und wo meldet man sich ab?")],
    ["dieter", t("Nirgends. Unten rechts wäre noch Platz.")]],
  63: ["past",
    ["dieter", t("Wenn ich die erste Spammail ganz aufesse, gibt es nie wieder Spam.")],
    ["post", t("Dann wäre die Welt gerettet.")],
    ["dieter", t("Und ich wäre leer. Für immer.")],
    ["prince", t("Und ich wäre nur ein Mann mit einer Pappkrone.")],
    ["dieter", t("… Ich nasche nur eine Ecke. Oben links. Unten rechts kommt der Knopf hin.")],
    ["post", t("Ich habe den aufgemalten mitgebracht. Auf Papier ist aufgemalt echt. Drück ihn gut fest.")]],
  65: ["past",
    ["dieter", t("Der Nachtisch war auch gut. Der Umschlag von nebenan. Handgeschrieben, mit Herzchen.")],
    ["young", t("Entschuldigung, hat jemand einen Umschlag gesehen? Handgeschrieben? Mit Herzchen?")],
    ["dieter", t("… Nein.")],
    ["young", t("Dann ist er wohl schon unterwegs. Wie schön! Dann warte ich jetzt auf Antwort.")],
    ["post", t("Dieter. Du hast da Tinte am Mund.")]],
  66: ["cafe",
    ["post", t("Papierstau! Das Fax hat uns im falschen Jahr ausgespuckt. Wir haben 1970.")],
    ["dieter", t("Hier kennt man mich.")],
    ["fish", t("Es ist ein Café. Dose mit Ei, Dose mit Speck, Dose mit Dose. Gibt es hier auch etwas ohne Dose?")],
    ["dieter", t("Endlich ein Lokal mit Niveau.")],
    ["prince", t("Und warum sitzen da hinten Wikinger?")]],
  69: ["cafe",
    ["post", t("Das Fax bringt uns nach Hause. Es braucht nur eine ruhige Leitung.")],
    ["vikings", t("DOSE! DOSE! DOSE!")],
    ["post", t("Dann muss der Chor weg, sonst erfahren wir nie, ob der Knopf hält.")],
    ["dieter", t("Ich habe noch Platz.")],
    ["post", t("Und wer redet da dauernd hinter dir?")],
    ["dieter", t("Entschuldigung.")]],
  72: ["cafe",
    ["vikings", t("DOSE! DOSE! DOSE! DOSE!")],
    ["dieter", t("Ja? Ihr habt gerufen?")],
    ["post", t("Die singen vom Dosenfleisch, bis man nichts anderes mehr hört. Genau daher hat Spam seinen Namen.")],
    ["dieter", t("Der Spam heißt nach mir?")],
    ["post", t("Nach deiner Füllung, Schätzchen. Bild dir nichts ein.")],
    ["dieter", t("Zu spät. Ich fühle mich geehrt. … Und der Chor kommt als Beilage.")]],
  202: [[150, 170],
    ["post", t("Da sind wir wieder! Und da ist er, gleich am Ortseingang: groß, rot, „Hier abmelden“!")],
    ["dieter", t("Ich drücke. Einmal. … „Sie sind abgemeldet. Ohne Heizdecke.“")],
    ["support", t("Guten Tag, hier spricht die Technik. Wir möchten uns auch abmelden. Alle.")],
    ["jack", t("ICH AUCH! Zum ERSTEN MAL habe ich wirklich etwas gewonnen: FEIERABEND!")],
    ["post", t("Endlich Ruhe! … Nanu. Da kommt noch eine Mail. Ohne Ecke. Nach Erholung riecht die nicht.")],
    ["dieter", t("Das ist bestimmt die Kurluft.")]],
  73: ["",
    ["norbert", t("Dieter! Elfriede! Norbert hier, Rundschreiben aller Art. Meine Maschine ist weg. Grau, laut, schreibt Mails.")],
    ["dieter", t("Schmeckt die nach Toner?")],
    ["norbert", t("Woher weißt du …")],
    ["post", t("Still! Ein Briefkasten hört jeden Einwurf. Da tippt jemand! In deinem Bauch, Dieter!")],
    ["norbert", t("Sie ist noch AN? Dann schreibt sie da drin einfach weiter!")],
    ["dieter", t("Dann ziehen wir den Stecker. Deckel auf, alle rein! Elfriede, nimm die Klopskanone mit.")]],
  74: ["",
    ["post", t("Kinder, wie sieht es denn hier aus! Alles unverdaut. Und dahinten ein ganzer Berg Ecken!")],
    ["dieter", t("Die Ecke probiere ich immer zuerst. Kauen mag ich nicht so.")],
    ["post", t("Dann räumen wir weiter auf. Lad nach: Bei der Klopskanone kommt oben rein, was unten ankommen soll.")],
    ["dieter", t("Wozu hat ein Briefkasten überhaupt eine Kanone?")],
    ["post", t("Ein Briefkasten hat immer alles dabei. Nur nie einen Brief.")]],
  76: [[360, 300],
    ["jack", t("Jack Pott meldet: SCHOCK! Diese Dose hat sich SELBST verschluckt! Was dann geschah, macht Ärzte SPRACHLOS!")],
    ["dieter", t("Was geschah denn dann?")],
    ["jack", t("Das verrät Bild sieben! Von NEUNUNDNEUNZIG! Bitte WEITERKLICKEN!")],
    ["norbert", t("Wie passen wir hier eigentlich alle rein?")],
    ["dieter", t("Innen bin ich größer als außen. Das steht nur nicht auf dem Etikett.")]],
  80: [[540, 700],
    ["duck", t("Quak. Endlich Besuch! Ich schwimme hier seit drei Wochen.")],
    ["dieter", t("Tut mir leid. Du hast nach Seife geschmeckt.")],
    ["duck", t("Unverdaulich nennt man das. Wir sind viele: ein Schlüssel, ein Löffel, eine Fernbedienung.")],
    ["duck", t("Wir wollen nach unten, zum Ausgang. Schieß den Spam weg, der davor liegt. Aber ziel nicht auf mich!")],
    ["dieter", t("Die Fernbedienung! Die suche ich seit drei Wochen.")]],
  84: [[628, 480],
    ["burn", t("HEISS. HEISS. HEISS.")],
    ["dieter", t("Wer bist du denn? Wir müssen hier durch, einen Stecker ziehen.")],
    ["burn", t("DEIN SODBRENNEN. DU HAST EINE GANZE FIREWALL GEGESSEN.")],
    ["dieter", t("Die war gut durch.")],
    ["burn", t("DU GLEICH AUCH.")]],
  88: [[1214, 260],
    ["fish", t("Angela Haken, innere Sicherheit. Ab hier geht es sieben Meter weit im Kreis.")],
    ["norbert", t("Und das Tippen kommt natürlich von ganz unten.")],
    ["prince", t("Prinz Vorkasse. Zählt lieber eure Nieren nach! Ich kenne da eine Mail mit einer Badewanne voller Eis.")],
    ["dieter", t("Noch beide da. Eine ist die Sicherheitskopie.")],
    ["fish", t("Endlich jemand, der Sicherheitskopien macht. Ich weine gleich.")],
    ["dieter", t("Zurückgespielt habe ich sie noch nie.")]],
  92: ["",
    ["duck", t("Quak. Hier staut sich alles: der Schlüssel, der Löffel, ich.")],
    ["dieter", t("Was hält euch auf?")],
    ["duck", t("Da vorn sitzt etwas Großes quer. Es grummelt. Und es wird immer runder.")],
    ["post", t("Dieter. Immer nur drei Gleiche auf einmal, sonst gibt es Blähungen. Hast du dich daran gehalten?")],
    ["dieter", t("Manchmal vier. Einmal sieben.")]],
  96: ["",
    ["gas", t("PFFFFFFFFT.")],
    ["dieter", t("Entschuldigung.")],
    ["post", t("War das der Endgegner, oder warst du das?")],
    ["dieter", t("Beides.")],
    ["gas", t("PFFFT.")]],
  97: [[1500, 690],
    ["post", t("Der Stau ist weg, die Ente schwimmt! Das hier ist der Blinddarm, der Anhang. Hier landet, was nie jemand geöffnet hat.")],
    ["dieter", t("Da steckt ein Umschlag! Handgeschrieben. Mit Herzchen.")],
    ["fish", t("NICHT ÖFFNEN! Betreff „Ich liebe dich“? So fing der schlimmste Wurm aller Zeiten an!")],
    ["dieter", t("Würmer hatte ich schon. Die schreiben nicht.")],
    ["norbert", t("Moment mal. Das ist … meine Handschrift.")]],
  98: [[1500, 690],
    ["post", t("„An alle: Wie geht es euch? Über Antwort würde ich mich freuen. Norbert.“")],
    ["norbert", t("Mein allererster Brief. Von 1978. Auf den kam nie eine Antwort.")],
    ["dieter", t("Der war von dir? Sehr lecker. Vor allem das Herzchen.")],
    ["norbert", t("Dann hat mich gar niemand überhört. Der Brief war nur … aufgegessen.")],
    ["dieter", t("Tut mir leid. Mir geht es übrigens gut. Etwas voll.")],
    ["norbert", t("Eine Antwort auf meinen ersten Brief! … Darf ich die schriftlich haben?")]],
  100: [[1270, 840],
    ["germ", t("Hallo! Wir sind 38 Billionen Singles aus deiner Nähe. Und wir haben eine Beschwerde: immer nur Spam.")],
    ["dieter", t("Was hättet ihr denn gern?")],
    ["germ", t("Gemüse. Ein einziges Mal.")],
    ["dieter", t("Im Sommer war eine Erbse dabei.")],
    ["germ", t("Davon erzählen wir heute noch unseren Enkeln. Die sind zwanzig Minuten alt.")]],
  103: [[1270, 840],
    ["germ", t("Eure Maschine? Bergab, immer dem Tippen nach. Nicht dem Brummen, das ist nur der Nachbar ganz hinten.")],
    ["norbert", t("Und was sagt der so?")],
    ["germ", t("Keine Ahnung. Dem hört nie jemand zu. Aber Vorsicht, nebenan wohnt ein Virus!")],
    ["germ", t("Es bittet höflich, dass man es an alle weiterschickt und sich danach selbst löscht.")],
    ["dieter", t("Und, macht das jemand?")],
    ["germ", t("Wir sind 38 Billionen. Einer macht es immer.")]],
  106: [[872, 780],
    ["norbert", t("Weil damals keine Antwort kam, habe ich die Maschine gebaut. Die schreibt für mich. Jeden Tag. An alle.")],
    ["dieter", t("Und warum steht in jeder Mail „Regenschirm günstig Mittwoch Käse“?")],
    ["norbert", t("Zur Tarnung. Damit kein Filter etwas merkt.")],
    ["dieter", t("Ich habe es gemerkt. Der Käse war der beste Teil.")],
    ["norbert", t("Jetzt habe ich ja eine Antwort. Eine reicht mir völlig. Die Maschine kann aus.")],
    ["post", t("Leise! Da hinten tippt es.")]],
  108: ["",
    ["engine", t("DIESES SYSTEM LÄUFT AUCH OHNE NORBERT. BITTE BEWEISEN SIE, DASS SIE KEIN ROBOTER SIND.")],
    ["norbert", t("Meine Maschine! Sie erkennt mich nicht einmal!")],
    ["dieter", t("Und wo geht sie aus?")],
    ["norbert", t("Am Stecker. Der hängt ganz hinten.")],
    ["engine", t("BITTE SCHALTEN SIE DIESES SYSTEM NICHT AUS.")],
    ["dieter", t("Das klingt wie eine Einladung.")]],
  203: ["",
    ["norbert", t("Aus. So still war es seit Jahren nicht. Und ich? Heimarbeit, 5.000 Euro die Woche? Stand in einer Mail.")],
    ["dieter", t("Du schreibst selbst. Einen Brief. An jemanden, der Post mag.")],
    ["norbert", t("Wer mag denn heute noch Post?")],
    ["post", t("Du stehst direkt davor, Norbert.")],
    ["post", t("… Nanu? Die Maschine ist aus, und da kommt noch eine Mail. Der fehlt eine Ecke. Und sie riecht.")],
    ["dieter", t("Entschuldigung.")]],
  109: ["",
    ["post", t("Das Meer war leer. Bad Klischee hat sich abgemeldet. Die Maschine ist aus. Und wer ist heute früh wieder voll? Ich!")],
    ["dieter", t("Den Spam kenne ich. Das habe ich alles schon einmal gegessen.")],
    ["norbert", t("Und wieso liegt er dann wieder da?")],
    ["dieter", t("Aufgewärmt. Das ist jetzt Püree.")],
    ["post", t("Und jeder Mail fehlt dieselbe Ecke! Zwölf Firmen verschicken das, und eine steckt dahinter. Alle zusammen!")],
    ["jack", t("ZUSAMMEN! Zum Preis von EINEM! Und jeder KLICK kostet die GELD! Klickt sie PLEITE!")]],
  111: ["",
    ["prince", t("Dose! Da liegt meine eigene Mail! „STRENG VERTRAULICH“, und jeder hat schon reingebissen!")],
    ["fish", t("Meine auch. „Guten Tag, VORNAME NACHNAME.“ Wieder nicht ausgefüllt.")],
    ["dieter", t("Mir ist so komisch. Ich glaube, ich bin … Wie heißt das, wenn man nichts mehr essen will?")],
    ["post", t("Satt, Dieter.")],
    ["dieter", t("Das hatte ich noch nie. Dann klicke ich ab jetzt nur noch. Essen sollen die Helfer.")]],
  112: ["",
    ["bounce", t("UNZUSTELLBAR. ZURÜCK AN DEN ABSENDER.")],
    ["dieter", t("Warum kommt denn alles, was ich wegklicke, zu mir zurück?")],
    ["norbert", t("Du stehst bestimmt nur im Weg.")],
    ["dieter", t("Aber ich bin voll! Noch ein Löffel, und mein Deckel fliegt!")],
    ["post", t("Dann klick die Firma pleite, bevor sie alles zurückschickt! Alle Helfer an die Gabeln!")]],
  113: ["",
    ["norbert", t("Meine Maschine kann Absender nachschlagen. Ich stecke sie nur ganz kurz wieder ein.")],
    ["engine", t("GUTEN TAG. IST MEINE LETZTE MAIL ANGEKOMMEN?")],
    ["dieter", t("Alle {0}. Ich hatte nur den Mund voll.", number.format(4812))],
    ["engine", t("DANN SCHIEBE ICH SIE NOCH EINMAL GANZ NACH OBEN. HÖFLICH. STÜNDLICH.")],
    ["norbert", t("Den Absender, bitte!")],
    ["engine", t("WIRD GESUCHT. DAS KANN BIS ZU VIERZEHN WERKTAGE DAUERN.")]],
  115: ["",
    ["engine", t("ABSENDER GEFUNDEN. ER STEHT DIREKT VOR MIR.")],
    ["norbert", t("Hier ist doch niemand. Nur Dieter.")],
    ["dieter", t("Hallo.")],
    ["norbert", t("Sie war schon immer ungenau. Ich ziehe den Stecker wieder. In welcher Richtung ungefähr?")],
    ["engine", t("GANZ HINTEN. BITTE ANTWORTEN SIE NICHT AUF DIESE …")]],
  116: ["",
    ["calendar", t("TERMINEINLADUNG: ENDGEGNER. HEUTE, GANZTÄGIG. TEILNAHME ERFORDERLICH.")],
    ["dieter", t("Gibt es Häppchen?")],
    ["calendar", t("BITTE SELBST MITBRINGEN.")],
    ["post", t("Dieter! Du bist satt!")],
    ["dieter", t("Häppchen sind doch kein Essen. Wer lädt denn überhaupt ein?")],
    ["calendar", t("ORGANISATOR: DIETER. ORT: GANZ HINTEN.")]],
  117: ["",
    ["prince", t("Mein Vetter ist gelandet! Der Astronaut! In einem Karton. Beim Zoll.")],
    ["dieter", t("Und jetzt fehlen noch drei Millionen?")],
    ["prince", t("1,99 Euro.")],
    ["jack", t("ICH ZAHLE DAS! … Ich habe noch nie etwas FREIWILLIG bezahlt! Das fühlt sich FANTASTISCH an!")],
    ["prince", t("Angela, heb du die Quittung auf. Dir vertraue ich.")],
    ["fish", t("Mir? … Die fälsche ich nicht. Versprochen.")]],
  119: ["",
    ["fish", t("Da vorn wird es dunkel. Und es riecht genau wie die Mail am Strand.")],
    ["jack", t("Wie die KURLUFT in Bad Klischee! Nur ohne KURTAXE!")],
    ["norbert", t("Wie in deinem Bauch, Dieter.")],
    ["post", t("Und hört ihr das? Da hinten redet einer. Ohne Punkt und Komma.")],
    ["dieter", t("Warum schaut ihr mich alle so an?")]],
  120: ["",
    ["dieter", t("Hallo? Wer verschickt hier den ganzen Spam?")],
    ["rear", t("ICH, DIETER. ICH BIN DEIN HINTERN.")],
    ["dieter", t("NEEEEEEIIIIIN!")],
    ["post", t("Das erklärt den Geruch.")],
    ["rear", t("VORNE REIN, HINTEN RAUS. UND HEUTE ALLES AUF EINMAL.")]],
  204: [[200, 740],
    ["post", t("Jetzt verstehe ich! Du frisst den Spam, hinten kommt er raus, treibt ins Meer und liegt morgens bei mir.")],
    ["fish", t("Deshalb fehlt jeder Mail die Ecke. Das war nie neuer Spam. Das war immer DERSELBE!")],
    ["dieter", t("Die Ecke probiere ich immer zuerst. Seit 1978. … Und du da hinten, warum hast du nie etwas gesagt?")],
    ["rear", t("ICH REDE DEN GANZEN TAG. DU SAGST IMMER NUR „ENTSCHULDIGUNG“.")],
    ["dieter", t("Oh. Und … wie geht es dir so?")],
    ["rear", t("DANKE, GUT. ENDLICH FRAGT MAL JEMAND.")]],
  205: [[200, 740],
    ["norbert", t("Elfriede? Der Brief mit dem Herzchen. Der war gar nicht an alle.")],
    ["post", t("An wen denn dann?")],
    ["norbert", t("An dich. Mir fehlte nur der Mut. Da habe ich ihn eben an alle geschickt.")],
    ["post", t("Norbert. Ich bin ein BRIEFKASTEN. … Mir geht es übrigens gut. Danke der Nachfrage. Und dir?")],
    ["jack", t("HERZLICHEN GLÜCKWUNSCH! Ihr seid das MILLIONSTE Brautpaar!")],
    ["dieter", t("Gibt es Torte? Ich bin nämlich wieder leer.")]],
  206: ["",
    ["post", t("Guten Morgen! Das Postfach ist wieder voll.")],
    ["dieter", t("Schon wieder?")],
    ["post", t("Irgendwer hat „Allen antworten“ gedrückt. Jetzt bitten alle alle, sie aus dem Verteiler zu nehmen.")],
    ["dieter", t("Und wann hört das auf?")],
    ["post", t("Das ist ja das Schöne, Schätzchen: nie.")]],
};

let away = null;
/** Bricht ab, wenn jemand geht */
export const close = () => away?.();

/** Der Hintergrund -> [Farbe, Bild] */
async function backdrop(where, n) {
  if (ROOMS[where]) return [ROOMS[where][0], scenery(ROOMS[where][1], [0, 0, 400, 230], { preserveAspectRatio: "xMidYMax slice", class: "place" })];
  const land = await world(chapter(n)), [x, y] = where || land.stops[(stop(n) - 1) % land.stops.length];
  return [land.ground, scenery(land.draw() + land.beings().map(([left, top, , , , drawing]) => G(left, top, 1, drawing)).join(""), [x - 240, y - 150, 480, 330], { preserveAspectRatio: "xMidYMid slice", class: "place outdoors" })];
}

/** Zeigt in home die Szene key vor Level n. Ein Klick irgendwohin zeigt den nächsten Satz, Escape überspringt alles. Fertig, wenn sie vorbei ist. wanted(): ob sie noch jemand sehen will */
export async function tell(key, home, n = key, wanted = () => true) {
  const [place, ...lines] = SCENES[key], [sky, view] = await backdrop(place, n);
  if (!wanted()) return;
  const drawn = shapes => graft(svg("svg", { viewBox: "0 -6 100 106", "aria-hidden": "true" }), shapes.map(([d, fill, line = INK, wide = 3.2]) =>
    `<path d="${d}" fill="${fill || "none"}" stroke="${line}" stroke-width="${line === BARE ? 0 : wide}" stroke-linejoin="round" stroke-linecap="round"/>`).join(""));
  const hero = el("div", { id: "scene-dieter", className: "actor" }), guest = el("div", { className: "actor guest" }), name = el("strong", { className: "speaker" }), said = el("span"), rest = el("span", { className: "rest" }), aloud = el("p", { className: "unseen", role: "status" }), dots = lines.map(() => el("i"));
  const go = el("button", { type: "button", className: "go", textContent: t("Weiter") }), skip = el("button", { type: "button", className: "hurry", textContent: t("Überspringen") });
  const box = el("section", { className: "tale", role: "dialog", "aria-modal": "true", "aria-label": t("Geschichte") }, view, skip,
    el("div", { className: "actors" }, hero, guest), el("div", { className: "talk" }, name, el("p", { "aria-hidden": "true" }, said, rest), aloud, el("div", { className: "nav" }, el("span", { className: "dots", "aria-hidden": "true" }, ...dots), go)));
  box.style.background = sky;
  const behind = [...home.children].filter(node => !node.inert), opened = performance.now();
  let at = -1, frame = 0, there = "";
  await new Promise(done => {
    const end = () => { cancelAnimationFrame(frame); away = null; for (const node of behind) node.inert = false; if (hero.firstChild) placeDieter("stand"); box.remove(); done(); };
    let typing = false;   // Der erste Tipper schreibt die Zeile zu Ende, erst der zweite blättert
    const next = () => {
      if (typing) { typing = false; cancelAnimationFrame(frame); said.textContent = lines[at][1]; rest.textContent = ""; aloud.textContent = `${CAST[lines[at][0]].name}: ${lines[at][1]}`; return; }
      if (++at === lines.length) return end();
      const [who, text] = lines[at], { name: called, pitch, art } = CAST[who], mine = who === "dieter", since = performance.now();
      box.dataset.who = mine ? "dieter" : "guest";
      if (!mine && who !== there) { there = who; guest.replaceChildren(drawn(art)); }
      hero.classList.toggle("talks", mine);
      guest.classList.toggle("talks", !mine);
      if (mine) hop();
      name.textContent = called;
      dots.forEach((dot, i) => dot.classList.toggle("lit", i <= at));
      said.textContent = "";
      rest.textContent = text;   // steht unsichtbar schon da, damit nichts springt
      let shown = 0;
      typing = true;
      const type = now => {
        if (!shown) aloud.textContent = `${called}: ${text}`;   // erst jetzt, sonst überhören manche Vorleseprogramme den ersten Satz
        const many = calm.matches ? text.length : Math.min(text.length, Math.ceil((now - since) * .18));
        if (many > shown) { if (many >> 3 > shown >> 3) noise.voice(pitch); shown = many; said.textContent = text.slice(0, many); rest.textContent = text.slice(many); }
        typing = many < text.length;
        if (typing) frame = requestAnimationFrame(type);
      };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(type);
      go.focus({ preventScroll: true });
    };
    away = end;
    box.addEventListener("click", event => {
      if (performance.now() - opened < 350) return;   // noch der Doppelklick auf den Knopf davor
      noise.open();
      if (event.target === skip) end(); else next();
    });
    box.addEventListener("keydown", event => {
      if (event.repeat) event.preventDefault();   // eine gehaltene Eingabetaste blätterte sonst durch alles hindurch
      else if (event.key === "Escape") { event.preventDefault(); end(); }
    });
    home.append(box);
    for (const node of behind) node.inert = true;
    placeDieter("scene-dieter");
    if (key !== 120) {   // Wer als Erstes schweigt, steht trotzdem schon da. Nur ganz am Ende nicht, da kommt die Antwort von hinten.
      there = lines.find(([who]) => who !== "dieter")[0];
      guest.append(drawn(CAST[there].art));
    }
    next();
  });
}
