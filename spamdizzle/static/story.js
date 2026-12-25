// Die Geschichte zu Dosenrausch: kurze Szenen zwischen den Leveln, höchstens sechs Sätze, jeder mit einem Klick weg.
// Sie führt über alle drei Weltkarten bis Level 108, wo sich herausstellt, woher der ganze Spam kommt (die fehlende Ecke steht schon in Szene 1). Danach kommt Norbert immer wieder.

import { BOSS, INK, foe, foeName } from "./art.js";
import { ROUND, scenery, world } from "./atlas.js";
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
  boss: { name: t("Noreply"), pitch: 85, art: thin(BOSS) }, engine: { name: t("Die Maschine"), pitch: 85, art: thin(BOSS) },
  modem: { name: foeName(48), pitch: 700, art: thin(foe(48)) }, giant: { name: foeName(60), pitch: 65, art: thin(foe(60)) }, vikings: { name: foeName(72), pitch: 100, art: thin(foe(72)) },
  burn: { name: foeName(84), pitch: 90, art: thin(foe(84)) }, gas: { name: foeName(96), pitch: 60, art: thin(foe(96)) }, rear: { name: foeName(108), pitch: 55, art: thin(foe(108)) },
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
  // Karte 1: das Spam-Meer
  1: [[200, 740],
    ["post", t("Ah, die neue Dose! Ich bin Elfriede. Briefkasten seit 1974, Rücken seit 1975.")],
    ["dieter", t("Hallo! Ich bin Dieter. Ich bin leer.")],
    ["post", t("Das trifft sich. Das Postfach ist voll. Jede Nacht spült das Spam-Meer neue Mails an.")],
    ["dieter", t("Kann man das essen?")],
    ["post", t("Schätzchen, das ist Spam. Dafür sind Dosen gemacht! Immer drei auf einmal, sonst gibt es Blähungen.")],
    ["post", t("Komisch nur: Jeder Mail hier am Strand fehlt dieselbe Ecke. Als hätte schon mal jemand probiert.")]],
  4: [[588, 745],
    ["post", t("Vorsicht, die Kettenbrief-Inseln! Wer hier anlegt, muss an zehn andere weitersegeln.")],
    ["dieter", t("Und wenn nicht?")],
    ["post", t("Ein Mann hat die Kette einmal unterbrochen. Am nächsten Tag fiel ihm ein Brötchen herunter.")],
    ["dieter", t("Auf die Butterseite?")],
    ["post", t("Auf die Butterseite! Und wer mitmacht, bekommt von einem Milliardär 245 Euro pro Brief. Seit 1997.")],
    ["dieter", t("Ich nehme das Brötchen.")]],
  6: [[954, 404],
    ["dieter", t("Eine Flaschenpost! „Ich bin eine reiche Witwe und vermache alles einer ehrlichen Dose.“")],
    ["post", t("Ach, die Witwe. Die liegt seit zwanzig Jahren im Sterben. Jeden Dienstag.")],
    ["dieter", t("„PS: Schicken Sie mir Ihre Kontonummer, Ihren Ausweis und ein Foto von Ihrem Deckel.“")],
    ["post", t("Und? Was machst du jetzt?")],
    ["dieter", t("Auf der Flasche ist Pfand.")]],
  8: [[204, 450],
    ["prince", t("STRENG VERTRAULICH! SEHR GEEHRTE LIEBE DOSE! Ich bin Prinz Vorkasse und habe vierzig Millionen, aber kein Konto.")],
    ["dieter", t("Ich auch nicht. Ich habe einen Deckel.")],
    ["prince", t("Welch ein Zufall! Mein verstorbener Onkel hieß genau wie du: Herbert Dose! Du erbst alles, für 4,19 Euro Gebühr.")],
    ["dieter", t("Warum nimmst du die nicht von den vierzig Millionen?")],
    ["prince", t("… Das hat in elf Jahren noch nie jemand gefragt.")]],
  11: [[572, 520],
    ["fish", t("Guten Tag, VORNAME NACHNAME. Hier ist die Sicherheitsabteilung Ihrer Bank. Ihr Deckel wurde gesperrt.")],
    ["dieter", t("Ich heiße Dieter.")],
    ["fish", t("Das hätte da eigentlich stehen sollen. Klicken Sie zur Bestätigung einfach auf diesen Haken.")],
    ["dieter", t("Da hängt ein Wurm dran.")],
    ["fish", t("Das ist unser neues Logo. … Ach, gehen Sie weiter. Noreply weiß längst, dass Sie kommen.")]],
  12: ["",
    ["boss", t("DIESE NACHRICHT WURDE AUTOMATISCH ERSTELLT.")],
    ["dieter", t("Hallo! Ich bin Dieter.")],
    ["boss", t("BITTE ANTWORTEN SIE NICHT AUF DIESE NACHRICHT.")],
    ["dieter", t("Ich antworte nicht. Ich esse.")],
    ["boss", t("IHR ANLIEGEN IST UNS WICHTIG. SIE SIND NUMMER {0} IN DER WARTESCHLANGE.", number.format(4812))]],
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
    ["prince", t("Endlich vertraut mir jemand etwas an! Ich bräuchte vorher nur eine kleine Geb… Verzeihung. Gewohnheit.")]],
  21: [[750, 550],
    ["jack", t("SENSATION! Exklusiv für dich: Ich bin PLEITE!")],
    ["dieter", t("Was ist passiert?")],
    ["jack", t("Ich habe einmal bei mir selbst gespielt. Kein Gewinn, aber der Versand kostete trotzdem 49,90 Euro!")],
    ["dieter", t("Und jetzt?")],
    ["jack", t("Jetzt gehöre ich Noreply. Wir ALLE! Wer nicht täglich tausend Mails liefert, schuftet auf der Serverfarm!")]],
  23: [[820, 800],
    ["fish", t("Geben Sie mir Ihr Passwort, dann zeige ich Ihnen den Weg.")],
    ["dieter", t("Mein Passwort ist „Hunger“.")],
    ["fish", t("Einfach so? … Ist das ein Trick?")],
    ["dieter", t("Nein. Es steht auch auf meinem Deckel.")],
    ["fish", t("Am Friedhof der Pakete vorbei. Alle an 1,99 Euro Zoll gestorben. Und ändern Sie bloß Ihr Passwort!")]],
  24: ["",
    ["boss", t("WIR HABEN UNSERE DATENSCHUTZBESTIMMUNGEN AKTUALISIERT.")],
    ["prince", t("Nicht lesen! Es sind neunzig Seiten!")],
    ["dieter", t("Neunzig Seiten? Mit Soße?")],
    ["boss", t("MIT DEM WEITERKAUEN STIMMEN SIE ALLEM ZU.")],
    ["dieter", t("Mahlzeit.")]],
  25: [[868, 880],
    ["dieter", t("Knusprig. Innen lag wieder ein Zettel.")],
    ["post", t("Sag nicht, noch eine Abwesenheitsnotiz.")],
    ["dieter", t("Eine Lesebestätigung. „Noreply hat gesehen, was du getan hast.“")],
    ["post", t("Komisch. Du isst und isst, und das Meer wird nicht leerer. Es riecht nur jeden Tag strenger.")],
    ["dieter", t("Ich rieche nichts.")]],
  28: [[960, 712],
    ["fish", t("Halt dich an der Angelschnur fest, ich ziehe dich durch den Nebel. Ich habe gekündigt. Seitdem duze ich.")],
    ["dieter", t("Warum hast du gekündigt?")],
    ["fish", t("Ich habe mir aus Versehen selbst eine Erpressermail geschickt. „Ich weiß, was du getan hast. Zahl sofort!“")],
    ["dieter", t("Und?")],
    ["fish", t("Ich habe bezahlt. Zweimal. Seitdem frage ich mich, was ich getan habe.")]],
  30: [[1050, 530],
    ["prince", t("Haltet ein! Da vorn brennt es, und ich bin nicht versichert!")],
    ["post", t("Das ist die Firewall. Durch kommt nur, wer auf der Liste steht.")],
    ["prince", t("Ich stehe auf ALLEN Listen! Auf sämtlichen Sperrlisten der Welt!")],
    ["dieter", t("Ich stehe nur auf der Einkaufsliste.")],
    ["post", t("Und wie willst du da hindurch?")],
    ["dieter", t("Ich bin aus Blech. Ich gehe kalt hinein und komme warm wieder heraus.")]],
  32: [[1236, 460],
    ["jack", t("KEKSE! Alles voller KEKSE! Das GEHEIMREZEPT kostet nur 250 Dollar! Bitte an ALLE weiterleiten!")],
    ["fish", t("Das sind Cookies. Wer einen nimmt, den verfolgt drei Monate lang Werbung für Gartenstühle.")],
    ["dieter", t("Ich habe alle akzeptiert.")],
    ["fish", t("Alle? Auch die von den 340 Partnern?")],
    ["dieter", t("Das waren die besten.")]],
  34: [[1440, 340],
    ["post", t("Ich muss dir etwas sagen. Ich kenne Noreply von früher.")],
    ["dieter", t("Von wann?")],
    ["post", t("Damals hieß er noch Norbert Reply und schrieb einen einzigen Brief. An alle. Von Hand.")],
    ["dieter", t("Und dann?")],
    ["post", t("Dann hat er gewartet. Jahrelang. Niemand hat geantwortet. Kein einziges Mal.")],
    ["post", t("Da hat er eine Maschine gebaut, die für ihn schreibt. Und das Antworten verboten.")]],
  36: [[1404, 210],
    ["boss", t("DIES IST KEIN SPAM. WENN SIE DAS NICHT LESEN KÖNNEN, KLICKEN SIE BITTE HIER.")],
    ["dieter", t("Hallo, Norbert.")],
    ["boss", t("DIESER NAME IST IM SYSTEM NICHT … Woher kennst du den?")],
    ["dieter", t("Von Elfriede. Ich würde dir gern antworten. Vorher muss ich aber aufessen.")],
    ["boss", t("DANN ANTWORTE. FALLS DU DURCHKOMMST.")]],
  // Karte 2: Bad Klischee, rückwärts durch die Zeit. Das Jahr 1978, die rund 400 Empfänger, die Großbuchstaben, die Adressen im Text und der Computer als Ware stimmen, und den Dimensions-Warp-Generator hat wirklich jemand gesucht. Das Faxgerät stimmt eher nicht.
  37: [[1404, 210],
    ["dieter", t("„Lieber Norbert, danke für deine {0} Mails. Sie waren alle lecker. Viele Grüße, Dieter.“", number.format(4812))],
    ["norbert", t("Das ist … eine Antwort. Meine erste! Ich würde sie ausdrucken, aber du hast meine Maschine gegessen.")],
    ["post", t("Siehst du, Norbert. Jetzt schreib zurück. Eine Mail. An eine Dose.")],
    ["norbert", t("Schon erledigt! Ich habe auf „Allen antworten“ gedrückt.")],
    ["dieter", t("Allen? Wie viele sind das?")],
    ["norbert", t("Alle.")]],
  39: [[150, 170],
    ["norbert", t("Alle haben geantwortet! „Bitte nehmen Sie mich aus dem Verteiler.“ An alle! Und alle antworten wieder allen!")],
    ["dieter", t("Das klingt nach sehr viel Essen.")],
    ["norbert", t("Eine Antwort kommt sogar von 1978. „Hören Sie sofort damit auf.“")],
    ["post", t("1978! Da ging die allererste Spammail herum. Wer die auffrisst, bevor sie jemand liest, rettet uns alle.")],
    ["dieter", t("Schon unterwegs. Wie kommt man da hin?")],
    ["post", t("Durch Bad Klischee. Vorn wohnen die neuen Maschen, hinten die alten. Immer der Nase nach.")]],
  41: [[356, 134],
    ["support", t("Guten Tag, hier spricht die Technik. Ihr Computer hat siebenundvierzig Viren.")],
    ["dieter", t("Ich habe keinen Computer.")],
    ["support", t("Das ist dann das achtundvierzigste Problem. Bitte öffnen Sie jetzt die Fernwartung.")],
    ["dieter", t("Der Deckel ist offen. Was siehst du?")],
    ["support", t("Schinken. … Einen Moment, ich verbinde Sie mit meinem Vorgesetzten.")]],
  43: [[652, 142],
    ["prince", t("Da steht eine Rakete! Endlich kann ich meinen Vetter abholen!")],
    ["dieter", t("Wo ist der denn?")],
    ["prince", t("Im Weltraum! Seit vierzehn Jahren! Sein Platz auf dem Rückflug ging an eine Kiste. Er braucht nur drei Millionen.")],
    ["jack", t("Das ist eine KRYPTO-Rakete! Die steigt und STEIGT, und dann ist alles WEG!")],
    ["prince", t("Kenne ich. Bei mir heißt das Überweisung.")]],
  44: [[958, 400],
    ["cactus", t("Hallo! Ich bin Bella, 29, Single aus deiner Nähe. Nur 800 Meter entfernt!")],
    ["dieter", t("Du stehst direkt vor mir. Geht es hier nach 1978?")],
    ["cactus", t("1978! Da war ich auch schon 29. Magst du lange Spaziergänge?")],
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
    ["post", t("Das ist ein Modem. So klang früher das Internet. Gut so: Wir kommen 1978 näher.")],
    ["modem", t("SIE HABEN GEWONNEN: 500 FREISTUNDEN AUF EINER CD. BITTE LEGEN SIE NICHT AUF.")],
    ["dieter", t("Ich lege nicht auf. Ich kaue nur etwas lauter.")]],
  50: [[706, 650],
    ["pump", t("Na, Döschen? RIESENGROSS in nur dreißig Tagen! Zehnmal pumpen, und du passt in kein Regal mehr!")],
    ["dieter", t("Da kommt doch nur Luft heraus.")],
    ["pump", t("NUR Luft? Davon lebe ich seit 1996!")],
    ["dieter", t("Ich bin eine Dose. Wenn ich größer werde, gehe ich auf.")],
    ["pump", t("Vom Umtausch ausgeschlossen: alles, was schon aufgegangen ist!")]],
  52: [[906, 652],
    ["doc", t("Willkommen! Wir haben P1LLEN, P-I-L-L-E-N und V!tamine. Alles ohne Rezept.")],
    ["dieter", t("Warum sprichst du so komisch?")],
    ["doc", t("Pst! Wegen des Spamfilters.")],
    ["dieter", t("Der Spamfilter bin ich.")],
    ["doc", t("… Und ich bin Doktor. Seit fünf Minuten. Die Urkunde war im Angebot.")]],
  54: [[512, 384],
    ["post", t("Hier kann man sich übrigens abmelden.")],
    ["dieter", t("Wo?")],
    ["post", t("Ganz hinten. Hellgrau auf Weiß. Nach zwölf Fragen, und jede heißt: Wirklich?")],
    ["dieter", t("Und dann ist Ruhe?")],
    ["post", t("Dann kommt jeden Tag eine Mail, dass keine Mails mehr kommen.")]],
  56: [[480, 654],
    ["prince", t("Sie ist da! Die Überweisung! Vierzig Millionen!")],
    ["dieter", t("Echt?")],
    ["prince", t("Echte Rabattpunkte. Einlösbar bis gestern.")],
    ["jack", t("Darf ICH sie haben? Ich habe noch nie etwas gewonnen!")],
    ["prince", t("Nimm, mein Freund. Ganz ohne Gebühr.")]],
  58: [[262, 646],
    ["post", t("Darf ich vorstellen: unsere Zeitmaschine.")],
    ["dieter", t("Das ist ein Faxgerät.")],
    ["post", t("Eben. Jahrelang suchte jemand per Rundmail einen „Dimensions-Warp-Generator“. Dabei stand in jedem Büro einer.")],
    ["prince", t("Ich komme mit! 1978 waren vierzig Millionen noch richtig viel Geld!")],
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
    ["prince", t("Nehmen Sie meine Kreditkarte. Da klafft auch ein Loch.")],
    ["giant", t("KARTE GELESEN. GUTHABEN: EIN LOCH.")]],
  61: ["past",
    ["norbert", t("Da ist sie. Die allererste. An 400 Leute. Die passten nicht ins Adressfeld und stehen jetzt mitten im Text.")],
    ["dieter", t("Und was steht drin?")],
    ["norbert", t("Jemand will Computer verkaufen. ALLES IN GROSSBUCHSTABEN.")],
    ["dieter", t("Riecht noch ganz frisch.")],
    ["norbert", t("Sie ist wunderschön.")]],
  63: ["past",
    ["dieter", t("Wenn ich die hier esse, gibt es nie wieder Spam.")],
    ["post", t("Dann wäre die Welt gerettet.")],
    ["dieter", t("Und ich wäre leer. Für immer.")],
    ["norbert", t("Und ich wäre nur ein Mann mit einem Brief.")],
    ["dieter", t("… Ich beiße nur eine Ecke ab. Wegen des Geschmacks.")],
    ["post", t("Komisch. Genau diese Ecke fehlt allen Mails bei mir am Strand.")]],
  65: ["past",
    ["dieter", t("Der Nachtisch war auch gut. Der Umschlag von nebenan.")],
    ["post", t("Welcher Umschlag?")],
    ["dieter", t("Handgeschrieben. Mit einem Herzchen auf der Klappe.")],
    ["post", t("So etwas isst man doch nicht! Von wem war der denn?")],
    ["dieter", t("Stand nicht drauf. Stand bestimmt drin.")]],
  66: ["cafe",
    ["post", t("Papierstau! Das Fax hat uns im falschen Jahr ausgespuckt. Wir haben 1970.")],
    ["dieter", t("Hier riecht es nach mir.")],
    ["jack", t("Ein CAFÉ! Es gibt Dose mit Ei, Dose mit Speck und Dose mit DOSE!")],
    ["dieter", t("Endlich ein Lokal mit Niveau.")],
    ["prince", t("Und warum sitzen da hinten Wikinger?")]],
  69: ["cafe",
    ["post", t("Das Fax bringt uns zurück. Es braucht nur eine ruhige Leitung.")],
    ["vikings", t("DOSE! DOSE! DOSE!")],
    ["dieter", t("Die Leitung ist nicht ruhig.")],
    ["post", t("Dann muss der Chor weg.")],
    ["dieter", t("Ich habe noch Platz.")]],
  72: ["cafe",
    ["vikings", t("DOSE! DOSE! DOSE! DOSE!")],
    ["dieter", t("Ja? Ihr habt gerufen?")],
    ["post", t("Die singen immer dasselbe, bis man nichts anderes mehr hört. Genau daher hat Spam seinen Namen.")],
    ["vikings", t("WIR SINGEN, BIS DER NACHTISCH KOMMT!")],
    ["dieter", t("Der Nachtisch seid ihr.")]],
  // Karte 3: Dieter von innen. 110 kommt gleich nach dem Abspann.
  73: [[170, 180],
    ["norbert", t("Sind wir … zurück? Was ist jetzt anders?")],
    ["post", t("Fast nichts. Der ersten Spammail fehlt eine Ecke. Wie allen Mails in meiner Bucht.")],
    ["dieter", t("Mein Bauch tut weh. Da drin klopft etwas.")],
    ["post", t("Der Umschlag von 1978! Post, die nie zugestellt wurde, liegt einem ewig im Magen.")],
    ["norbert", t("Ein Brief, der nie ankam? Den … sollte wirklich jemand holen.")],
    ["dieter", t("Ich hole ihn. Hinein habe ich bisher noch alles bekommen.")]],
  76: [[360, 300],
    ["jack", t("SCHOCK! Diese Dose hat sich SELBST verschluckt! Was dann geschah, macht Ärzte SPRACHLOS!")],
    ["dieter", t("Was geschah denn dann?")],
    ["jack", t("Das steht auf Seite zwei! Von NEUNUNDNEUNZIG!")],
    ["post", t("Kinder, ist das geräumig hier. Wir passen ja alle hinein.")],
    ["dieter", t("Innen bin ich größer als außen. Das steht nur nicht auf dem Etikett.")]],
  80: [[540, 700],
    ["duck", t("Quak. Endlich Besuch! Ich schwimme hier seit drei Wochen.")],
    ["dieter", t("Tut mir leid. Du hast nach Seife geschmeckt.")],
    ["duck", t("Unverdaulich nennt man das. Wir sind viele: ein Schlüssel, ein Löffel, eine Fernbedienung.")],
    ["duck", t("Wir wollen nach unten, zum Ausgang. Räumst du uns den Weg frei?")],
    ["dieter", t("Die Fernbedienung! Die suche ich seit drei Wochen.")]],
  84: [[628, 480],
    ["burn", t("HEISS. HEISS. HEISS.")],
    ["dieter", t("Wer bist du denn?")],
    ["burn", t("DEIN SODBRENNEN. DU WARST IN DER FIREWALL.")],
    ["dieter", t("Die war gut durch.")],
    ["burn", t("DU GLEICH AUCH.")]],
  88: [[1214, 260],
    ["fish", t("Kleine Warnung unter Freunden: Ab hier geht es sieben Meter weit im Kreis.")],
    ["prince", t("Die Nieren! Zählt lieber nach. Ich kenne da eine Mail mit einer Badewanne voller Eis.")],
    ["dieter", t("Noch beide da. Eine ist die Sicherheitskopie.")],
    ["fish", t("Endlich jemand, der Backups macht.")],
    ["dieter", t("Zurückgespielt habe ich sie noch nie.")]],
  92: ["",
    ["duck", t("Quak. Hier staut sich alles: der Schlüssel, der Löffel, ich.")],
    ["dieter", t("Was hält euch auf?")],
    ["duck", t("Da vorn sitzt etwas Großes quer. Es grummelt. Und es wird immer runder.")],
    ["post", t("Dieter. Hast du wirklich immer nur drei auf einmal gegessen?")],
    ["dieter", t("Manchmal vier. Einmal sieben.")]],
  96: ["",
    ["gas", t("PFFFFFFFFT.")],
    ["dieter", t("Entschuldigung.")],
    ["post", t("War das der Endgegner, oder warst du das?")],
    ["dieter", t("Beides.")],
    ["gas", t("PFFFT.")]],
  97: [[1500, 690],
    ["post", t("Der Blinddarm. Hier landet alles, worum sich nie jemand gekümmert hat.")],
    ["dieter", t("Da steckt der Umschlag! Der mit dem Herzchen.")],
    ["fish", t("NICHT ÖFFNEN! Mit „Ich liebe dich“ im Betreff fing der schlimmste Wurm aller Zeiten an!")],
    ["dieter", t("Ein Wurm? Hier drin?")],
    ["norbert", t("Moment mal. Das ist … meine Handschrift.")]],
  98: [[1500, 690],
    ["post", t("„An alle: Wie geht es euch? Über Antwort würde ich mich freuen. Norbert.“ Dein Brief!")],
    ["norbert", t("Dann hat den damals nie jemand bekommen.")],
    ["dieter", t("Doch. Ich. Sehr lecker.")],
    ["norbert", t("Also mochten mich am Ende vielleicht alle. Und der Brief war nur … aufgegessen.")],
    ["dieter", t("Tut mir leid. Mit Herzchen schmeckt alles besser.")]],
  100: [[1270, 840],
    ["germ", t("Hallo! Wir sind 38 Billionen Singles aus deiner Nähe. Und wir haben eine Beschwerde: immer nur Spam.")],
    ["dieter", t("Was hättet ihr denn gern?")],
    ["germ", t("Gemüse. Ein einziges Mal.")],
    ["dieter", t("Im Sommer war eine Erbse dabei.")],
    ["germ", t("Davon erzählen wir heute noch unseren Enkeln. Die sind zwanzig Minuten alt.")]],
  102: [[1270, 840],
    ["germ", t("Zum Ausgang? Bergab, immer dem Geruch nach. Dort wohnt jemand, der den ganzen Tag redet. Keiner hört hin.")],
    ["germ", t("Aber Vorsicht, gleich nebenan wohnt ein Virus.")],
    ["dieter", t("Ist es gefährlich?")],
    ["germ", t("Es kann nichts. Es bittet nur höflich, dass man sich selbst löscht und es an alle weiterschickt.")],
    ["dieter", t("Und, macht das jemand?")],
    ["germ", t("Wir sind 38 Billionen. Einer macht es immer.")]],
  104: [[872, 780],
    ["norbert", t("Weil nie eine Antwort kam, habe ich damals die Maschine gebaut. Die schreibt für mich. Jeden Tag. An alle.")],
    ["dieter", t("Der graue Kasten am Kap? Der nach Toner geschmeckt hat?")],
    ["norbert", t("Genau der! Mit Tarnung: „Regenschirm günstig Mittwoch Käse.“ Damit kein Filter etwas merkt.")],
    ["dieter", t("Ich habe es gemerkt. Der Käse war der beste Teil.")],
    ["post", t("Und trotzdem kommt noch Spam? Dann läuft sie hier drin weiter! Da muss jemand den Stecker ziehen!")]],
  108: [[150, 850],
    ["boss", t("DIESES SYSTEM LÄUFT AUCH OHNE NORBERT.")],
    ["norbert", t("Meine Maschine! … Moment. Die liegt ja da drüben. Der Stecker war nie drin.")],
    ["dieter", t("Und wer verschickt dann den ganzen Spam?")],
    ["rear", t("ICH, DIETER. ICH BIN DEIN HINTERN.")],
    ["dieter", t("NEEEEEEIIIIIN!")],
    ["post", t("Das erklärt den Geruch.")]],
  109: [[200, 740],
    ["dieter", t("Draußen! … Das ist ja die Bucht vom Anfang.")],
    ["post", t("Und jeder Mail fehlt die Ecke von 1978. Deine Ecke! Das waren nie viele Mails. Das war immer DIESELBE!")],
    ["rear", t("VORN HINEIN, HINTEN HERAUS. WAS DACHTET IHR DENN, WOHER DAS SPAM-MEER KOMMT?")],
    ["dieter", t("Warum hast du denn nie etwas gesagt?")],
    ["rear", t("ICH REDE DEN GANZEN TAG. DU SAGST IMMER NUR „ENTSCHULDIGUNG“.")],
    ["dieter", t("Oh. Und … wie geht es dir so?")]],
  110: [[200, 740],
    ["rear", t("DANKE, GUT. ENDLICH FRAGT MAL JEMAND.")],
    ["post", t("Eine Frage noch, Norbert. Der Brief mit dem Herzchen. Der ging wirklich „an alle“?")],
    ["norbert", t("Nein. Nur an dich, Elfriede. Mir fehlte bloß deine Adresse. Da habe ich ihn eben an alle geschickt.")],
    ["post", t("Norbert. Ich bin ein BRIEFKASTEN.")],
    ["jack", t("HERZLICHEN GLÜCKWUNSCH! Ihr seid das MILLIONSTE Brautpaar!")],
    ["dieter", t("Gibt es Torte? Ich bin nämlich wieder leer.")]],
  // Danach geht es als New Game+ weiter: 120 bis 156 kommen reihum vor jedem Endgegner, 168 am Anfang jeder Karte
  120: ["",
    ["norbert", t("Gute Nachricht! Ich habe den Stecker gefunden. Die Maschine läuft jetzt wirklich.")],
    ["dieter", t("Und was schreibt sie?")],
    ["engine", t("GUTEN TAG. IST MEINE LETZTE MAIL ANGEKOMMEN?")],
    ["dieter", t("Alle {0}. Ich hatte nur den Mund voll.", number.format(9624))],
    ["engine", t("DANN SCHIEBE ICH SIE NOCH EINMAL GANZ NACH OBEN. HÖFLICH. STÜNDLICH.")]],
  132: ["",
    ["fish", t("Kleine Warnung unter Freunden: Die Maschine hat den Kalender entdeckt.")],
    ["dieter", t("Ist das schlimm?")],
    ["engine", t("TERMINEINLADUNG: ENDGEGNER. HEUTE, GANZTÄGIG. TEILNAHME ERFORDERLICH.")],
    ["dieter", t("Gibt es Häppchen?")],
    ["engine", t("BITTE SELBST MITBRINGEN.")]],
  144: ["",
    ["prince", t("Die Maschine dichtet jetzt! Ich habe ihr vierzig Millionen dafür geboten.")],
    ["dieter", t("Rabattpunkte?")],
    ["prince", t("Rabattpunkte.")],
    ["engine", t("ROSEN SIND ROT, DIE BETREFFZEILE AUCH. HIER IST MEIN NEWSLETTER, DIREKT IN DEN BAUCH.")],
    ["dieter", t("Reimt sich. Mahlzeit.")]],
  156: ["",
    ["prince", t("Mein Vetter ist gelandet! Der Astronaut!")],
    ["dieter", t("Echt? Wo denn?")],
    ["prince", t("In einem Karton. Beim Zoll. Es fehlen nur noch 1,99 Euro.")],
    ["engine", t("LETZTE MAHNUNG. IHR ASTRONAUT GEHT SONST ZURÜCK AN DEN ABSENDER.")],
    ["dieter", t("Moment. Ich esse kurz die Mahnung.")]],
  168: ["",
    ["post", t("Guten Morgen! Das Postfach ist wieder voll.")],
    ["dieter", t("Schon wieder?")],
    ["post", t("So ist das mit der Post. Gestern kam sie, heute kommt sie auch.")],
    ["dieter", t("Ich weiß. Ich habe sie ja selbst abgeschickt.")]],
};

let away = null;
/** Bricht ab, wenn jemand geht */
export const close = () => away?.();

/** Der Hintergrund -> [Farbe, Bild] */
async function backdrop(where, n) {
  if (ROOMS[where]) return [ROOMS[where][0], scenery(ROOMS[where][1], [0, 0, 400, 230], { preserveAspectRatio: "xMidYMax slice", class: "place" })];
  const land = await world(n), [x, y] = where || land.stops[(n - 1) % ROUND];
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
    const next = () => {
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
      const type = now => {
        if (!shown) aloud.textContent = `${called}: ${text}`;   // erst jetzt, sonst überhören manche Vorleseprogramme den ersten Satz
        const many = calm.matches ? text.length : Math.min(text.length, Math.ceil((now - since) * .09));
        if (many > shown) { if (many >> 2 > shown >> 2) noise.voice(pitch); shown = many; said.textContent = text.slice(0, many); rest.textContent = text.slice(many); }
        if (many < text.length) frame = requestAnimationFrame(type);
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
    // Wer als Erstes schweigt, steht trotzdem schon da
    const first = lines.find(([who]) => who !== "dieter")[0];
    there = first;
    guest.append(drawn(CAST[first].art));
    next();
  });
}
