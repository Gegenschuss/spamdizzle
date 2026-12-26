// Post von Oma: Wer in der Fleischbeschau keinen ihrer Briefe frisst, bekommt Antwort. Die Briefe erzählen der Reihe nach eine Geschichte.

import { t } from "./core.js";

/** Im Spielstand stehen sie bei den Nummern des Poesiealbums, ab dieser */
export const FIRST = 40;
/** Der nächste kommt frühestens zwei Level nach dem vorigen */
const STEP = 2;
export const LETTERS = [
  t("Liebes Filteramt! Danke, dass mein Brief durchgekommen ist. Ich schreibe groß, damit man es auch hinten noch lesen kann. Ich lege etwas bei. Kauf dir was Vernünftiges, keine Pillen."),
  t("Heute rief mein Enkel an. Neue Nummer, altes Geldproblem. Ich habe gar keinen Enkel. Wir haben zwei Stunden telefoniert. Am Samstag mäht er mir den Rasen."),
  t("In der Mail stand, ich soll den Computer herunterfahren. Ich habe ihn in den Keller gefahren. Da ist es kühl, da hält sich das Internet länger."),
  t("Ein Prinz will mir vierzehn Millionen schenken. Ich habe geschrieben, dass man von fremden Leuten nichts annimmt. Er war gerührt. Mit dem redet wohl sonst niemand."),
  t("Mein Konto sei gesperrt, schreibt die Bank. Ich habe dort gar kein Konto. Also bin ich hin und habe mich beschwert. Jetzt habe ich eins."),
  t("Den Kettenbrief habe ich an zehn Leute weitergeschickt. Von Hand, mit einem Glas Marmelade. Alle zehn haben geantwortet. Das schafft das Internet im ganzen Jahr nicht."),
  t("Der Kundendienst rief an, mein Rechner habe Viren. Ich habe Zwiebelsaft empfohlen. Jetzt ruft er jeden Abend an. Dem Husten geht es besser."),
  t("Der Prinz war zum Kaffee da, mit dem Bus. Die Krone ist aus Pappe, der Appetit war echt. Zwei rechts, zwei links stricken kann er schon."),
  t("Ich habe im Lotto gewonnen, obwohl ich nie spiele. Dafür musste ich nur fünf Kugelschreiber bestellen. Einer schreibt sogar. Das ist er."),
  t("Der Enkel hat den Rasen gemäht und den Kundendienst mitgebracht. Die sitzen seit Jahren in derselben Halle und kannten sich nicht. So was gehört sich nicht. Sonntags gibt es jetzt Kuchen."),
  t("Bella aus meiner Nähe wollte mich kennenlernen. Sie war achthundert Kilometer weg und hieß Norbert. Norbert kommt jetzt auch sonntags."),
  t("Der Newsletter wollte mich nicht gehen lassen. Ich habe dort angerufen, wir haben uns ausgesprochen. Er schreibt nur noch zu Weihnachten. Mit Foto."),
  t("Sonntags sind wir jetzt elf. Der Prinz strickt, die Bank spült, und Norbert hat allen das Passwort für die Keksdose verraten. Es war Keksdose."),
  t("Das Finanzamt schreibt, ich bekomme Geld zurück. So was Plumpes. Habe ich sofort weggeworfen. Es war die einzige echte Post im ganzen Jahr."),
  t("Die Halle mit den Telefonen steht leer, es sitzen ja alle bei mir. Ich habe sie gemietet. Im Herbst machen wir da ein Strickcafé auf."),
  t("Du hast alle meine Briefe durchgelassen. So einen Filter muss man erst mal finden. Komm am Sonntag vorbei und bring Dieter mit. Es gibt Klopse. Spam auch, aber nur, wer will."),
];
/** Der nächste Brief nach einer Schicht auf Level k, oder -1. has: Welche Nummern sind schon da? */
export const next = (k, has) => { const i = LETTERS.findIndex((_, n) => !has(FIRST + n)); return i >= 0 && k >= STEP * (i + 1) ? i : -1; };
