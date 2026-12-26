// Klopskanone: Bild, Eingabe und Ablauf. Die Regeln stehen in cannon.js, den Rahmen (Karte, Sterne, Gala) liefert game.js.
// Jeder getroffene Spam wirft ein Stück Betreff ab. So schreibt jeder Schuss seine eigene Spammail.

import { ART, CREAM, HUNGER, INK, LETTER, foe, foeName, paint, picture as drawing } from "./art.js";
import { BALL, BODY, BURP, Board, CLASSICS, FIRST, HIGH, MOUTH, PEG, SLOTS, THICK, WIDE, YIELD, bars, dice, plan, special } from "./cannon.js";
import { el, locale, number, quip, sentences, t } from "./core.js";

const GOLD = "#ffd21f", GREEN = "#8dffb9", RED = "#e0304f", GAS = "#c9f26b", TURN = Math.PI * 2;

// --- Worte ---

/** Bruchstücke für die Betreffzeile, sechs je Sorte. Sie stehen einfach hintereinander, also muss jedes für sich allein stimmen, in jeder Sprache */
const WORDS = [[],
  [t("Wunderpille"), t("minus 87 %"), t("rezeptfrei"), t("Haarwuchs"), t("über Nacht"), t("Ärzte staunen")],
  [t("Prinz"), t("Erbschaft"), t("9.500.000 $"), t("streng vertraulich"), t("Gott segne Sie"), t("mein Anwalt")],
  [t("JACKPOT"), t("Freispiele"), t("Sie haben gewonnen"), t("GRATIS"), t("ohne Einzahlung"), t("nur heute")],
  [t("Konto gesperrt"), t("DRINGEND"), t("Passwort läuft ab"), t("hier klicken"), t("Ihre Bank"), t("letzte Warnung")],
  [t("Ihr Paket"), t("Zollgebühr"), t("Zustellversuch"), t("1,99 €"), t("beim Nachbarn"), t("Sendungsnummer")]];
/** Die Titel zu CLASSICS in cannon.js, in derselben Reihenfolge */
export const TITLES = [t("Der Prinz hängt im Zoll"), t("Wunderpillen per Nachnahme"), t("Erbprinz verzockt Erbe"), t("Ihre Apotheke hat Ihr Konto gesperrt"), t("Seine Hoheit braucht Ihr Passwort"), t("Ihr Jackpot liegt beim Nachbarn"), t("Freispiele auf Rezept"),
  t("Das Paket fragt nach Ihrer PIN"), t("Gewonnen! Jetzt nur noch alles eingeben"), t("Der Prinz schluckt auch nur Pillen"), t("Dreimal täglich, unzerkaut"), t("Drei Prinzen, ein Erbe"), t("Die Bank gewinnt immer. Meine."), t("Phischstäbchen"), t("Zustellversuch 3 von 3"),
  t("Casinopaket mit Beipackzettel"), t("Königliche Apotheke, bitte neu anmelden"), t("Prinz gewinnt Paket und Herzen"), t("Phisch und Chips, zum Mitnehmen"), t("Bingo im Junk-Ordner"), t("An alle. Wirklich alle.")];
/** Zweierlei mit einem Klops passiert von allein. Ins Album kommt nur, wofür man zielen muss */
const listed = i => i >= 0 && (CLASSICS[i].many || Object.values(CLASSICS[i]).reduce((a, b) => a + b, 0)) > 2;
const NAMES = ["", t("Blaue Pille"), t("Krone vom Prinzen"), t("Casinochip"), t("Phishing-Fisch"), t("Paket am Zoll")];
const EFFECTS = {
  EXPUNGE: [t("Kleiner Knall"), t("Ordentlicher Knall"), t("Großer Knall")], SEARCH: [t("Zwei Klopse mit Zielhilfe"), t("Drei Klopse mit Zielhilfe"), t("Fünf Klopse mit Zielhilfe")], COPY: [t("Ein Klops dazu"), t("Zwei Klopse dazu"), t("Drei Klopse dazu")],
  MOVE: [t("Zurück bis zur Mitte"), t("Einmal zurück nach oben"), t("Zweimal zurück nach oben")], FETCH: [t("Zieht ein bisschen"), t("Zieht ordentlich"), t("Zieht wie ein Staubsauger")],
};
const SAYINGS = {
  start: [t("Elfriede lädt. Du zielst. Schuld ist der Absender."), t("Hier liegt ja noch alles herum. Feuer frei."), t("Drei Gleiche mit einem Klops, dann knallt’s."), t("Das Rohr ist geputzt. Mit Soße."), t("Elfriede hat nachgewürzt. Bitte Abstand halten.")],
  many: [t("Das nenne ich Massenversand!"), t("So viele Empfänger. Alle in Kopie."), t("Das war kein Klops, das war ein Newsletter.")],
  none: [t("Knapp daneben ist auch zugestellt."), t("Der war für den Papierkorb."), t("Filter sagt: unauffällig.")],
  back: [t("Unzustellbar. Zurück an den Absender!"), t("Empfänger unbekannt. Klops kommt zurück.")],
  caught: [t("Der Mailer-Daemon schickt den Klops zurück."), t("Unzustellbar. Mein Lieblingswort."), t("Annahme verweigert. Klops kommt zurück.")],
  last: [t("Einer noch. Ich halte die Luft an."), t("Nur noch einer, dann geben sie auf. Niemand niesen.")],
  nearly: [t("Fast. Ich halte die Luft an.")],
  few: [t("Zwei Klopse. Elfriede schaut schon streng."), t("Noch zwei. Zielen wäre jetzt eine Idee."), t("Zwei Klopse noch. Der Topf ist fast leer.")],
  long: [t("Fernzustellung! Mit Sendungsverfolgung!")],
  triple: [t("Drei vom selben Absender. Serienbrief!"), t("Dreimal dieselbe Lüge. Bumm."), t("Kettenbrief unterbrochen!")],
  title: [t("Neue Masche! Wird notiert."), t("Frisch gelogen. Weiter."), t("Die kannte ich noch nicht. Leider.")],
  again: [t("Spam wiederholt sich. Du bitte nicht."), t("Schon wieder die. Denen fällt auch nichts Neues ein.")],
  quit: [t("Abbestellt! Bis morgen, dann kommt es wieder."), t("Der Knopf hat funktioniert? Das ist verdächtig.")],
  cast: [t("Der Server hat das wirklich geglaubt."), t("Das steht so in keinem Handbuch.")],
  alarm: [t("Falscher Alarm! Das war Omas Brief."), t("Oh. Oma schreibt so was von Hand.")],
  spread: [t("Kein Spam erwischt, also leitet sich einer weiter."), t("Schon wieder ein Newsletter. Den hat niemand bestellt.")],
  burnt: [t("Gut durch. Etwas zu gut."), t("Die Firewall hat ihn als Grillgut eingestuft.")],
  burp: [t("Zurück an den Absender. Also an mich."), t("Das war kein Rülpser, das war ein zweiter Zustellversuch."), t("Mahlzeit, Teil zwei.")],
  lost: [t("Klopse alle. Der Spam lacht."), t("Klopse alle. Elfriede sucht noch in der Tasche."), t("Der Spam bleibt liegen. Der hat Zeit.")],
  won: [t("Alles verdaut! Ich glänze von innen!"), t("Brett leer, Bauch ruhig. Kurz."), t("Zugestellt. An mich."), t("Kein einziger Rückläufer!"), t("So sauber war es hier seit dem Sommer nicht.")],
};
/** Was in einem Brett zum ersten Mal vorkommt */
const FRESH = {
  2: t("Neu: Textzeilen. Sie sind harmlos, stehen aber im Weg, bis ein Klops sie trifft."), 3: t("Neu: Dreier. Drei Gleiche mit einem Klops platzen und reißen alles ringsum mit."),
  4: t("Neu: Kettenbriefe. Der erste Treffer sprengt das Schloss, erst der zweite zählt."), 5: t("Neu: grüne Kugeln mit einem Zauber darin. {0} reißt alles ringsum mit. Wie viel, entscheidet ein Minispiel.", "EXPUNGE"),
  6: t("Neu: Bauchgrummeln. Ab jetzt bleibt nicht mehr alles an seinem Platz."), 7: t("Neu: Der rote Knopf „Abbestellen“ bringt viele Kalorien und steht nach jedem Klops woanders."), 8: t("Neu: der Bonus oben links. Wer all das mit einem einzigen Klops trifft, bekommt einen Klops dazu und eine Zeile fürs Album."), 9: t("Neu: harte Brocken. Die gehen nie kaputt."),
  10: t("Neu: {0} zeigt ein paar Klopse lang, wohin es geht.", "SEARCH"), 11: t("Neu: getarnter Spam. Er sieht aus wie Post, zuckt aber verdächtig. Ein Treffer in der Nähe entlarvt ihn."), 14: t("Neu: Rettungsringe. Sie schleudern den Klops mit Schwung zurück."),
  16: t("Neu: Den Spam schreibst du jetzt selbst."), 15: t("Neu: {0} macht aus einem Klops mehrere.", "COPY"), 19: t("Neu: Strudel. Sie ziehen den Klops zu sich."), 20: t("Neu: {0} hebt den Klops noch einmal nach oben.", "MOVE"), 22: t("Neu: Wackelkontakt. Was gerade blass ist, lässt den Klops durch."),
  23: t("Neu: doppelte Schlösser, also drei Treffer. Der Zoll war gründlich."), 25: t("Neu: {0} zieht den Klops zum Spam.", "FETCH"), 26: t("Neu: Omas Briefe. Wer direkt darauf zielt, verliert einen Klops. Abpraller zählen nicht."), 27: t("Neu: Newsletter. Trifft ein Klops keinen Spam, leitet sich einer weiter."),
  28: t("Neu: dicke Luft. Wo ein Klops fliegt, reißt sie kurz auf."), 29: t("Neu: Rohrpost. Hier hinein, dort wieder hinaus."), 30: t("Neu: die Firewall. Direkt hineingeschossen verkohlt der Klops, abgeprallt wird er nur heiß."),
};
const GUARD = { 12: t("Endgegner! Triff ihn und den Spam, beides kostet ihn Kraft. Nach jedem dritten Klops flackert er kurz weg, dann fliegt alles durch ihn hindurch."), 24: t("Endgegner! Triff ihn und den Spam, beides kostet ihn Kraft. Nach jedem dritten Klops versteckt er sich hinter Beipackzetteln."),
  36: t("Endgegner! Triff sie und den Spam, beides kostet sie Kraft. Sie kettet Spam an, versteckt sich hinter Beipackzetteln und stellt sich dann kurz tot.") };
const ACTS = { away: t("Weggeflackert!"), unplug: t("Stellt sich tot!"), shield: t("Beipackzettel!"), chain: t("Kettenbriefe!") };

/** Eine Mail in Arbeit: Betreffzeilen als Ziel */
const DRAFT = [["M12 12H88V88H12Z", CREAM, INK, 6], ["M12 12H88V36H12Z", "#ff8fa8", INK, 6], ["M26 52H74M26 70H56", "", INK, 6]];
/** Was weg muss, steht oben und auf der Karte so da, wie es auf dem Brett liegt: als Kugeln mit Bild */
const aimsOf = ({ need, triples, titles, points, boss, spam, sorts, k }) => boss ? [[foeName(FIRST_LEVEL + k) || t("Endgegner"), foe(FIRST_LEVEL + k), boss.hp]] : need ? Object.entries(need).map(([sort, n]) => [NAMES[sort], [SIGN[sort]], n]) :
  triples ? [[t("Dreier"), Array(3).fill(SIGN[sorts[0]]), triples]] : titles ? [[t("Betreffzeilen"), DRAFT, titles]] : points ? [[t("Fehlende Kalorien"), HUNGER, points]] : [[t("Spammails"), sorts.map(sort => SIGN[sort]), spam - YIELD]];
/** Die gesuchte Betreffzeile als Liste von Sorten: Wer sie mit einem Klops zusammenbekommt, bekommt einen Klops und den Eintrag ins Album */
const wishOf = ({ wish }) => Object.entries(CLASSICS[wish] || {}).flatMap(([sort, n]) => Array(n).fill(+sort));
const BASICS = t("Ziele und lass los. Triff die Kugeln mit den Spam-Bildern, die blauen Briefe zählen nicht."), LAST_TWO = t("Die letzten zwei ergeben sich."), SPICED = 2, LOW = HIGH - 110, SHOWN = 2.4, PONDER = 6;   // LOW: Zurufe nach dem Schuss, weit weg vom Rohr. SPICED: ab diesem Level steht die Würze dabei, vorher sagt sie niemandem etwas
/** Für die Karte vor dem Level. basics: was wissen muss, wer noch nie hier war. wish: Bilder der gesuchten Betreffzeile, kann leer sein. per: so viele Klopse bringt eine Hilfe aus dem Vorrat */
export function brief(k) {
  const one = plan(k), { need, triples, titles, points, boss } = one;
  return { count: one.balls, label: t("Klopse"), per: 2, aims: aimsOf(one), wish: need ? [] : wishOf(one).map(sort => SIGN[sort]), fresh: k === BURP ? [FRESH[k], t("Neu: der Rülpser, das ist der grüne Punkt neben Dieter. Tippe, während der Klops fällt, dann pustet Dieter dagegen. Ein Dreier bringt noch einen.")] : FRESH[k], basics: BASICS, keys: t("Tastatur: Pfeile zielen, Leertaste schießt."), how: boss ? GUARD[k] : k === 1 ? BASICS : need ? t("Nur Kugeln mit diesen Bildern zählen. Nach jedem Klops kommt etwas nach.") :
    triples ? t("Triff drei gleiche Spam-Kugeln mit einem einzigen Klops, so oft es oben steht.") : titles ? t("Schreib {0} verschiedene Betreffzeilen. Zwei Sorten oder drei Gleiche mit einem einzigen Klops ergeben eine. Doppelte zählen nicht.", titles) : points ? t("Sammle Kalorien. Spam-Kugeln bringen zehnmal so viel wie Briefe, und je mehr ein Klops erwischt, desto mehr zählt jeder Treffer.") : k === SPICED ? sentences(t("Würze: Je weniger Spam übrig ist, desto mehr zählt jeder Treffer."), LAST_TWO) : sentences(t("Triff die Spam-Kugeln, bevor dir die Klopse ausgehen."), LAST_TWO) };
}

// --- Bilder ---

/** Der Phisch von der Seite und groß, sonst erkennt ihn auf einem Stift niemand */
const FISH = [["M8 52Q32 18 62 40Q74 46 94 26Q86 52 94 78Q74 58 62 64Q32 86 8 52Z", "#9a63f0"], ["M30 46h.1", "", "#fff", 20], ["M29 47h.1", "", INK, 9], ["M50 40Q58 52 50 64", "", INK, 6]];
const SIGN = [...ART.slice(0, 4), FISH, ART[5]];
/** Wie weit verblasst, was gerade nicht dran ist: Zauber und roter Knopf sind ein Geschenk, Omas Brief kostet einen Klops, das alles muss man sehen */
const FAINT = { spell: .15, quit: .15, dear: .1 };
const LOOK = { mail: ["#557a96", "#e2f1fb"], spell: ["#3fce7c", "#d9ffe8"], quit: [RED, "#ffb1bd"], dear: ["#d5f0e2", "#7fe0a8"], rock: ["#94836f", "#cdbfac"], fire: ["#ff7a1a", GOLD], spring: ["#fff", RED],
  page: [CREAM, "#7d3f59"], 1: ["#cfe0ff", "#9cc0ff"], 2: ["#fff0ad", GOLD], 3: ["#c6f2d8", "#7fe0a8"], 4: ["#e8d9ff", "#d3b8ff"], 5: ["#ffdfbf", "#ffb27a"] };
const look = one => LOOK[one.kind === "spam" ? one.sort : one.page ? "page" : one.kind];
/** Die Orte der Verdauung, von oben nach unten: Farbe oben, Farbe unten, Farbe des Breis und ein großes blasses Bild (600 mal 800) */
const PLACES = [
  ["#6d2039", "#2b0a17", "#b8405f", "M60 330Q300 150 540 330Q560 640 300 700Q40 640 60 330ZM150 285V370H230V250M370 250V370H450V285M190 640Q300 520 410 640"],   // 0 Mund
  ["#7a2f4c", "#32101f", "#b8405f", "M190 150Q190 300 330 340T440 520T300 760M330 150Q330 220 420 250T560 500T430 760"],   // 1 Rutsche
  ["#6e1f2b", "#2a0a10", "#a8552e", "M250 160V300Q120 360 110 510Q110 700 300 700Q480 690 500 500Q520 380 440 340Q380 320 350 370Q340 300 340 160"],   // 2 Magen
  ["#46501a", "#191f07", "#7f962c", "M70 430q58 -50 115 0t115 0t115 0t115 0M70 540q58 -50 115 0t115 0t115 0t115 0M70 650q58 -50 115 0t115 0t115 0t115 0M180 270A34 34 0 1 1 179 270ZM390 220A50 50 0 1 1 389 220Z"],   // 3 Säuresee
  ["#1f5136", "#0a2014", "#3f9a5a", "M330 180Q330 260 250 340Q130 470 200 620Q280 740 400 640Q500 540 430 380Q400 300 400 180M250 560Q270 620 330 630"],   // 4 Galle
  ["#6e2a12", "#2a0d06", "#e0602a", "M300 720Q110 700 120 510Q130 410 210 370Q205 440 250 455Q235 300 360 200Q350 310 420 370Q455 340 450 290Q540 400 505 530Q490 710 300 720Z"],   // 5 Sodbrennen
  ["#6a2350", "#280b1f", "#d9637f", "M60 720V330A48 48 0 0 1 156 330V600A48 48 0 0 0 252 600V260A48 48 0 0 1 348 260V600A48 48 0 0 0 444 600V330A48 48 0 0 1 540 330V720"],   // 6 Zottenwald
  ["#644015", "#261604", "#e08a12", "M130 210H410A65 65 0 0 1 410 340H190A65 65 0 0 0 190 470H410A65 65 0 0 1 410 600H190A65 65 0 0 0 190 730H470"],   // 7 Dünndarm
  ["#5c1b3a", "#230914", "#b8374f", "M250 280Q110 250 100 430Q100 610 240 600Q310 570 250 490Q200 440 250 390Q310 320 250 280ZM350 280Q490 250 500 430Q500 610 360 600Q290 570 350 490Q400 440 350 390Q290 320 350 280Z"],   // 8 Nieren
  ["#59301f", "#21100a", "#9c4a34", "M80 330Q110 210 300 220Q500 210 530 320Q530 440 400 480Q290 510 240 590Q110 640 80 330ZM200 330A36 36 0 1 1 199 330ZM370 310A36 36 0 1 1 369 310Z"],   // 9 Leber
  ["#71381a", "#2a1208", "#d9772e", "M300 240A200 200 0 1 1 299 240ZM300 240V640M127 340L473 540M127 540L473 340"],   // 10 Vitaminstand
  ["#434f22", "#181e0a", "#6f8726", "M170 640Q60 620 70 500Q90 400 180 400Q170 250 300 230Q430 220 440 360Q550 370 540 500Q530 640 420 640ZM240 490h1M360 490h1M260 580Q300 550 340 580"],   // 11 Die Blähung
  ["#43285c", "#180d24", "#7d4a9a", "M110 260H490V560H110ZM110 260L300 430L490 260M300 560Q290 700 400 730"],   // 12 Blinddarm
  ["#1f4a4a", "#091e1f", "#4fae98", "M300 330A110 110 0 1 1 299 330ZM300 330V250M300 550V630M190 440H110M410 440H490M222 362L165 305M378 362L435 305M222 518L165 575M378 518L435 575M262 425h1M338 425h1"],   // 13 Bakterienstadt
  ["#2b3463", "#0e1128", "#4b5fae", "M140 240H460Q500 240 500 290V590H100V290Q100 240 140 240ZM100 440H500M300 240V440M190 650A26 26 0 1 1 189 650ZM410 650A26 26 0 1 1 409 650ZM240 240L300 160L360 240"],   // 14 Linie 2
  ["#4a1f33", "#170810", "#8a3f52", "M150 700Q70 650 130 590Q60 530 130 470Q60 410 130 350Q90 250 190 260Q240 180 300 250Q360 180 410 260Q510 250 470 350Q540 410 470 470Q540 530 470 590Q530 650 450 700"],   // 15 Dickdarm
  ["#2f2434", "#0b070e", "#5a4a5e", "M230 180V300M370 180V300M170 300H430V430Q430 540 300 540Q170 540 170 430ZM300 540V640Q300 720 400 720H600"]];   // 16 Ausgang, mit Stecker
const FIRST_LEVEL = 72;   // so viele Level liegen vor diesem Kapitel, danach richtet sich das Bild vom Endgegner
const LIFT = 70, HOLD = 120, EARLY = 300, LEAST = 11;   // Finger: so viele Pixel darüber wird gezielt, so viele Millisekunden muss er liegen. EARLY: und so viele nach der Landung, wenn er schon vorher lag. LEAST: kleiner als so viele Pixel wird keine Schrift
const STREAM = ["#7fe3ff", GOLD];   // Rohrpost: Was dieselbe Farbe hat, gehört zusammen
const ease = part => 1 - (1 - part) ** 3, some = list => list[Math.floor(Math.random() * list.length)];

/** Eine Leinwand in Brettmaßen, mit der Mitte als Nullpunkt */
function picture(wide, high, scale, draw) {
  const image = el("canvas", { width: Math.ceil(wide * 2 * scale), height: Math.ceil(high * 2 * scale) }), c = image.getContext("2d");
  c.scale(scale, scale); c.translate(wide, high); c.lineCap = c.lineJoin = "round";
  draw(c);
  return { image, wide, high };
}
function meatball(ctx, x, y, turn, r, burn = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
  ctx.beginPath(); ctx.arc(0, 0, r + 1.8, 0, 7); ctx.fillStyle = burn ? GOLD : CREAM; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = burn ? "#5e2c18" : "#b5643a"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.min(2, r * .22); ctx.stroke();
  ctx.fillStyle = burn ? "#2c0f08" : "#7d3d20"; for (const [a, b, s] of [[-3.5, -2, 1.9], [3, 3, 2.2], [3, -4, 1.3], [-2, 5, 1.4]]) { ctx.beginPath(); ctx.arc(a * r / 9.5, b * r / 9.5, s * r / 9.5, 0, 7); ctx.fill(); }
  ctx.fillStyle = "#7ed957"; ctx.fillRect(-r * .1, 0, r * .36, r * .17);
  ctx.restore();
}
/** Jeder Stift wird einmal gezeichnet und dann gestempelt */
function drawPeg(c, { kind, half, sort = 0, lock, page }, hit) {
  const r = half ? THICK : PEG, [body, light] = LOOK[sort || page && "page" || kind], shape = grow => { c.beginPath(); if (half) c.roundRect(-half - r - grow, -r - grow, (half + r + grow) * 2, (r + grow) * 2, r + grow); else c.arc(0, 0, r + grow, 0, 7); };
  const line = (d, color, wide) => { c.strokeStyle = color; c.lineWidth = wide; c.stroke(new Path2D(d)); };
  shape(sort ? 3.4 : 2.4); c.fillStyle = hit ? "#fff" : INK; c.fill();
  shape(sort ? 1.6 : 0); c.fillStyle = hit ? light : sort ? "#fff" : body; c.fill();
  if (sort) { shape(-1); c.fillStyle = hit ? light : body; c.fill(); c.save(); c.translate(-13.5, -13.5); c.scale(.27, .27); paint(c, SIGN[sort], false); c.restore(); }
  const mark = hit ? INK : light;
  if (kind === "mail" && half) { c.globalAlpha = .75; line(`M${1 - half} -2.6H${half - 1}M${1 - half} 3.2H${half * .3}`, mark, 3); }
  if (kind === "mail" && !half) line("M-8.5 -6H8.5V6H-8.5ZM-8.5 -5.5L0 1.5L8.5 -5.5", mark, 2.2);
  if (kind === "spell") { line("M-7 -5L-1.5 0L-7 5M1.5 5.5H7.5", INK, 3.2); shape(-1.5); c.strokeStyle = light; c.lineWidth = 1.6; c.stroke(); }
  if (kind === "quit") line("M-6 -6L6 6M6 -6L-6 6", hit ? INK : "#fff", 5);
  if (kind === "dear") { c.save(); c.translate(-13, -13.5); c.scale(.26, .26); paint(c, LETTER, false); c.restore(); }
  if (kind === "rock") { c.globalAlpha = .7; line(`M${4 - half} -3H${half * .4}M${half * .6} 3H${half - 3}M${-half * .5} 3.5H${-half * .1}`, light, 2.6); }
  if (kind === "spring") { for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, PEG - 4.5, i * TURN / 4, i * TURN / 4 + TURN / 8); c.strokeStyle = RED; c.lineWidth = 9; c.lineCap = "butt"; c.stroke(); } c.lineCap = "round"; c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.fillStyle = INK; c.fill(); }
  if (lock) { line("M-14 -10L14 10M14 -10L-14 10", INK, 7); line("M-14 -10L14 10M14 -10L-14 10", "#c9d4da", 3.6); for (let i = 0; i < lock; i++) { const x = (i - (lock - 1) / 2) * 13; c.fillStyle = "#c9d4da"; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.roundRect(x - 5.5, -3, 11, 9, 2); c.fill(); c.stroke(); line(`M${x - 3} -3V-6a3 3 0 0 1 6 0V-3`, INK, 2.2); } }
}

/** Krümel und Schriftzüge, die aufspringen und verschwinden */
class Fluff {
  bits = []; words = []; least = 0;
  word(x, y, text, { size = 20, fill = CREAM, long = .9, rise = 34, flat = false } = {}) { this.words.push({ x, y, text, size, fill, long, rise, flat, age: 0 }); if (this.words.length > 24) this.words.shift(); }
  burst(x, y, color, many = 8, fast = 130) {
    many = Math.min(this.calm ? 3 : many, 260 - this.bits.length);
    for (let i = 0; i < many; i++) { const a = Math.random() * 7, v = fast * (.4 + Math.random()); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, size: 2 + Math.random() * 4, color, age: 0, long: .4 + Math.random() * .4 }); }
  }
  /** Wer schon wieder zielt, will die Schrift vom letzten Schuss nicht mehr sehen */
  hush() { for (const one of this.words) one.long = Math.min(one.long, one.age + .18); }
  /** flat: Diese Schrift macht eine Kamerafahrt nicht mit. least: kleiner wird keine */
  draw(ctx, dt, scale, top) {
    this.bits = this.bits.filter(one => (one.age += dt) < one.long);
    for (const one of this.bits) { one.vy += 420 * dt; one.x += one.vx * dt; one.y += one.vy * dt; ctx.globalAlpha = 1 - one.age / one.long; ctx.fillStyle = one.color; ctx.fillRect(one.x - one.size / 2, one.y - one.size / 2, one.size, one.size); }
    this.words = this.words.filter(one => (one.age += dt) < one.long);
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    for (const one of [...this.words].sort((a, b) => a.flat - b.flat)) {
      if (one.flat) ctx.setTransform(scale, 0, 0, scale, 0, top * scale);
      const part = one.age / one.long, y = one.y - one.rise * part;
      if (!one.wide) { ctx.font = "100px Shrikhand, Barlow, sans-serif"; one.wide = ctx.measureText(one.text).width / 100; one.size = Math.min(Math.max(one.size, this.least), (WIDE - 24) / one.wide); }
      const size = one.size * (.6 + .4 * Math.min(1, one.age * 9)), half = one.wide * size / 2 + 8, x = Math.max(half, Math.min(WIDE - half, one.x));
      ctx.globalAlpha = Math.min(1, (1 - part) * 3); ctx.font = `${size}px Shrikhand, Barlow, sans-serif`; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(5, one.size * .26); ctx.fillStyle = one.fill;
      ctx.strokeText(one.text, x, y); ctx.fillText(one.text, x, y);
    }
    ctx.globalAlpha = 1;
  }
}

// --- Eine Runde ---

export class Round {
  angle = .5; zoom = 1; focus = [WIDE / 2, HIGH / 2]; slow = 1; still = 0; point = 0; shake = 0; spat = 0; chew = 0; gulp = 0; glow = 0; clearing = 0; ending = 0; clock = 0; last = 0; scale = 1;
  top = 0; deep = 0; held = 0; aside = false; early = false; pointer = null; touch = matchMedia("(pointer: coarse)").matches; refind = 0; landed = 0;
  trail = []; eaten = []; rings = []; line = []; found = []; keys = new Set(); late = []; preview = null; keyed = false; down = false; drummed = false; mood = ""; told = ""; asked = false; undo = []; sprites = new Map();

  constructor(stage, k, g) {
    Object.assign(this, { stage, k, g, calm: Boolean(g.calm?.matches), fluff: new Fluff() });
    this.board = new Board(k, { seed: g.seed ?? Math.floor(Math.random() * 1e9), help: g.help || 0, extra: g.extra || 0, sides: g.sides });
    this.bar = bars(k);
    this.fluff.calm = this.calm;
    this.moving = this.board.pegs.some(one => one.way || one.blink);
    this.fog = (this.board.plan.fog || []).map(([x, y, r]) => ({ x, y, r, thin: 0 }));
    this.canvas = el("canvas", { className: "cannon-board", tabIndex: 0, role: "application", "aria-label": t("Das Brett. Pfeiltasten zielen, Leertaste schießt.") });
    this.ctx = this.canvas.getContext("2d");
    this.subject = el("b"); this.stamp = el("i"); this.sum = el("em");
    this.mail = el("div", { className: "cannon-mail cannon-off", "aria-hidden": "true" }, el("span", { textContent: t("Betreff:") }), this.subject, this.sum, this.stamp);
    this.wish = wishOf(this.board.plan);
    this.slip = el("p", { className: "cannon-wish", hidden: !this.wish.length }, el("span", { textContent: t("Bonus:") }), ...this.wish.map(sort => { const one = drawing(SIGN[sort]); one.setAttribute("aria-label", NAMES[sort]); one.setAttribute("role", "img"); one.removeAttribute("aria-hidden"); return one; }));
    stage.append(this.canvas, this.slip); (g.pin || (node => stage.append(node)))(this.mail);
    this.done = new Promise(done => { this.finish = done; });
    g.fed?.(n => { const took = this.gone ? 0 : this.board.feed(n); if (took) { this.aimed(); this.show(); } return took; });
    this.listen();
    this.fit();
    this.show();
    this.aimed();
    this.say("start");
    this.canvas.focus({ preventScroll: true });
    document.fonts?.load("20px Shrikhand").then(() => this.sprites.clear(), () => {});   // was vorher gestempelt wurde, hat noch die Ersatzschrift
    this.frame = requestAnimationFrame(now => this.tick(now));
  }
  close() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.undo.forEach(off => off());
    clearTimeout(this.away);
    for (const one of [this.canvas, this.mail, this.slip]) one.remove();
    this.canvas.width = this.canvas.height = 0;   // gibt den Speicher sofort her
    this.sprites.clear();
    this.finish({ won: false, score: Math.round(this.board.score), stars: 0, spare: 0, found: this.found });
  }
  on(node, name, handler) { node.addEventListener(name, handler); this.undo.push(() => node.removeEventListener(name, handler)); }
  /** Ein Klang, wenn es ihn gibt */
  sound(name, ...rest) { this.g.noise?.[name]?.(...rest); }
  say(kind) { if (SAYINGS[kind]) this.g.say?.(quip(SAYINGS[kind])); }
  word(...all) { this.fluff.word(...all); }
  burst(...all) { this.fluff.burst(...all); }

  // --- Bedienung ---

  listen() {
    const { canvas } = this, finger = event => event.pointerType === "touch";
    // Mit dem Finger zielt man ein Stück darüber, sonst verdeckt er das Ziel. Nach unten läuft der Abstand aus, sonst käme niemand an die letzte Reihe.
    // Wer oben oder zur Seite hinauszieht, bricht ab.
    const target = this.target = event => {
      this.pointer = event; this.still = 0;
      if (this.board.state !== "aim") return;
      this.held ||= performance.now();
      const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top, rim = finger(event) ? 9 : 0, unit = WIDE / box.width;
      const lift = finger(event) ? Math.min(LIFT, box.height * .13) : 0, low = Math.min(innerHeight - 4, box.bottom + lift), rest = lift && Math.max(0, Math.min(1, (low - event.clientY) / lift));
      this.aside = x < rim || x > box.width - rim || y < 0;
      this.angle = this.board.aim(x * unit, (y - lift * rest) * unit - this.top);
      this.aimed();
      if (this.clock - this.landed > .45) this.fluff.hush();
    };
    this.on(canvas, "pointermove", event => { if (!finger(event) || this.down) target(event); });
    this.on(canvas, "pointerdown", event => { if (event.button) return; this.skipped = this.board.fever; this.down = true; this.pressed = performance.now(); this.held = 0; this.early = this.board.state !== "aim"; this.keyed = false; this.touch = finger(event); canvas.setPointerCapture?.(event.pointerId); canvas.focus({ preventScroll: true }); target(event); });
    this.on(canvas, "pointerup", event => {
      if (!this.down) return;
      if (this.early && performance.now() - this.pressed < 300 && this.board.state === "fly") {   // kurz getippt, während er noch fliegt
        const box = canvas.getBoundingClientRect();
        this.down = false;
        this.burp((event.clientX - box.left) * WIDE / box.width);
        return;
      }
      const long = this.held ? performance.now() - this.held : -1;   // -1: Es gab noch gar nichts zu zielen, der Klops war unterwegs
      target(event);
      this.down = false;
      if (!this.aside && long >= (this.early ? EARLY : this.touch ? HOLD : 0)) { this.fire(); return; }
      if (!this.aside && this.touch && long >= 0) this.word(WIDE / 2, 520, t("Halten, ziehen, loslassen"), { size: 34, long: 1.5 });   // ein bloßes Antippen zielt nur
      this.aside = false;
      this.aimed();
    });
    this.on(canvas, "pointercancel", () => { this.down = this.aside = false; });
    this.on(window, "keydown", event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target?.closest?.("input, textarea, select, button, a, dialog") || this.g.paused?.()) return;
      if (event.key === "Shift") this.keys.add("Shift");
      if (["ArrowLeft", "ArrowRight"].includes(event.key)) { event.preventDefault(); this.keys.add(event.key); }
      if (event.key === " " || event.key === "Enter") { event.preventDefault(); if (!event.repeat) { this.keyed = true; if (this.board.state === "fly") this.burp(); else this.fire(); } }
    });
    this.on(window, "keyup", event => this.keys.delete(event.key));
    this.on(window, "blur", () => this.keys.clear());
    if (this.g.signal) this.on(this.g.signal, "abort", () => this.close());
  }
  /** Der Rülpser. x: wohin er pustet, ohne Angabe entscheiden die Pfeiltasten */
  burp(x = WIDE / 2 + (this.keys.has("ArrowRight") - this.keys.has("ArrowLeft")) * WIDE) {
    const { board } = this;
    board.events = [];   // der nächste Schritt fängt mit einer leeren Liste an, also gleich zeigen
    if (!this.g.paused?.() && board.burp(x)) this.heard(board.events);
  }
  /** Muss dieser Stift weg? Getarnter Spam verrät sich nicht */
  wanted({ kind, sort, mask }) { const { need } = this.board.plan; return kind === "spam" && !mask && (!need || Boolean(need[sort])); }
  /** Solange niemand zielt, leuchtet, was weg muss, und der Rest wird blass: am Anfang immer, später nach einer Denkpause */
  pointing(dt) {
    const { board } = this;
    this.still += dt;
    const on = board.state === "aim" && !board.fever && (this.clock < SHOWN || !this.down && this.still > (board.shots ? PONDER : 1));
    this.point = this.calm ? Number(on) : this.point + (on - this.point) * Math.min(1, dt * 7);
  }
  aimed() { this.preview = this.board.state === "aim" && this.board.balls && !this.aside ? this.board.path(this.angle) : null; }
  fire() {
    if (this.g.paused?.() || !this.board.fire(this.angle)) return;
    this.sound("spat");
    Object.assign(this, { spat: 1, trail: [], preview: null, line: [] });
    this.fluff.hush();
    this.tick_off();
    this.burst(MOUTH.x + Math.sin(this.angle) * 26, MOUTH.y + Math.cos(this.angle) * 26, "#ffb27a", 7, 160);
    this.show();
  }

  // --- Was der Rahmen anzeigt ---

  show() {
    const { board } = this, left = board.left, said = [board.balls, board.score, left].join();
    if (said === this.told) return;
    this.told = said;
    this.g.show?.({ count: board.balls, score: Math.round(board.score), aims: aimsOf(board.plan).map(([name, shapes], i) => [name, board.boss && this.g.foe || shapes, left[i]]), bar: this.bar });
    const hurry = board.state !== "won" && (board.balls < 2 || board.share <= .15);
    if (hurry !== this.hurry) this.g.hurry?.(this.hurry = hurry);
  }
  /** Hakt auf dem Zettel ab, was der Klops von der gesuchten Zeile schon hat */
  tick_off() {
    const have = this.board.wished ? null : { ...this.board.shot?.sorts };
    this.wish.forEach((sort, i) => this.slip.children[i + 1].classList.toggle("cannon-got", !have || have[sort]-- > 0));
    this.slip.classList.toggle("cannon-done", this.board.wished);
  }
  add({ x, y, sort }) {
    const fresh = WORDS[sort].filter(one => !this.line.includes(one)), text = some(fresh.length ? fresh : WORDS[sort]);
    this.line.push(text);
    this.tick_off();
    this.word(x, y - 24, text, { size: 24, long: 1.2, fill: LOOK[sort][0] });
  }
  /** Der Klops ist unten, und die Spam-Mail, die er zusammengeschossen hat, ist fertig: vor der Sprechblase zeigen, Stempel drauf, vielleicht ist es ein Klassiker */
  judge({ worth, bonus, found, wished, again }) {
    const { length } = this.line;
    if (!length) return;
    this.subject.textContent = found < 0 ? "Re: Re: " + this.line.join(" ") + (length > 2 ? "!!!" : "") : TITLES[found];
    this.sum.textContent = "+" + number.format(worth + bonus);
    this.g.log?.(`* 550 5.7.1 "${this.subject.textContent}" ${this.sum.textContent}`, "good");   // so lehnen auch echte Mailserver ab
    this.stamp.textContent = `${t("Spam")} ${new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(1 - .58 / length ** 2.6)}`;
    this.mail.classList.remove("cannon-off");
    clearTimeout(this.away);
    this.away = setTimeout(() => this.mail.classList.add("cannon-off"), 2600);
    this.sound("thud");
    if (this.board.plan.titles && found >= 0 && !wished) { this.word(WIDE / 2, LOW, again ? t("Hatten wir schon!") : t("Neue Betreffzeile!"), { size: 34, fill: again ? CREAM : GREEN, long: 1.3 }); this.say(again ? "again" : "title"); if (!again) this.sound("star", 2); }
    if (!listed(found)) return;
    const isNew = !this.found.includes(found) && !this.g.album?.has?.(found);
    if (!this.found.includes(found)) this.found.push(found);
    if (isNew || wished) this.sound("star", 4);
    if (wished) this.word(WIDE / 2, LOW, t("Bonus geholt!"), { size: 38, fill: GREEN, long: 1.6 }); else if (isNew) this.word(WIDE / 2, this.board.plan.titles ? LOW - 40 : LOW, t("Neu im Poesiealbum!"), { size: 34, fill: GREEN, long: 1.3 });
  }

  // --- Was die Regeln melden ---

  heard(events) { for (const { kind, ...one } of events) this[`on_${kind}`]?.(one); }
  on_burp({ balls }) {
    this.g.log?.("* 421 4.4.2 RUELPS");
    this.sound("burp", .4);
    this.spat = 1;
    this.shake = Math.max(this.shake, .5);
    this.word(MOUTH.x, 210, t("RÜLPS!"), { size: 58, fill: GAS, long: 1 });
    for (const [x, y] of balls) { this.rings.push({ x, y: y + 14, age: 0, color: GAS, wide: 90 }); this.burst(x, y + 16, GAS, 12, 210); }
    this.say("burp");
  }
  on_hit({ peg, many, worth }) {
    peg.lit = this.clock;
    this.sound(peg.kind === "spam" ? "hot" : "ping", many);
    this.burst(peg.x, peg.y, look(peg)[1], 5);
    if (peg.kind === "spam") this.add(peg);
    if (peg.kind === "quit") { this.word(peg.x, peg.y - 24, t("Abbestellt! +{0}", number.format(worth)), { fill: GOLD, size: 22, long: 1.3 }); this.say("quit"); this.g.log?.("List-Unsubscribe: <mailto:null@localhost>"); }
    if (many === 10) this.say("many");
  }
  on_wall() { this.sound("thud"); }
  on_rim() { this.sound("thud"); }
  on_rock({ x, y }) { this.sound("thud"); this.burst(x, y, "#a9aec4", 3, 90); }
  on_spring({ peg }) { peg.pop = this.clock; this.sound("spat"); this.rings.push({ x: peg.x, y: peg.y, age: 0, color: RED, wide: 46 }); }
  on_clank({ peg, left }) { peg.pop = this.clock; this.sound("rattle"); this.burst(peg.x, peg.y, "#c9d4da", 9, 170); if (!left) this.word(peg.x, peg.y - 26, t("Schloss auf!"), { size: 19, fill: "#dfe8ec" }); }
  on_unmask({ peg }) { this.sound("letter", false); this.rings.push({ x: peg.x, y: peg.y, age: 0, color: look(peg)[1], wide: 40 }); }
  on_alarm({ peg, lost }) { this.word(peg.x, peg.y - 28, lost ? t("Falscher Alarm! −1 Klops") : t("Falscher Alarm!"), { size: lost ? 28 : 19, fill: "#ff8fa8", long: lost ? 1.6 : .8 }); if (lost) { this.sound("refuse"); this.shake = .5; this.say("alarm"); } }
  on_bull({ peg }) { this.word(peg.x, peg.y + 30, t("Volltreffer! +{0}", FIRST), { size: 19, fill: GOLD, long: .9, rise: -10 }); }
  on_singed({ x, y }) { this.sound("beam"); this.burst(x, y, GOLD, 12, 190); }
  on_burnt({ x, y }) { this.sound("boom", .4); this.burst(x, y, "#3b3030", 26, 210); this.word(x, y - 20, t("Verkohlt!"), { size: 28, fill: "#ff7a1a", long: 1.2 }); this.say("burnt"); }
  on_pipe({ from: [x, y], to: [a, b] }) { this.sound("swap"); this.rings.push({ x, y, age: 0, color: CREAM, wide: 60 }, { x: a, y: b, age: 0, color: CREAM, wide: 60 }); this.trail = []; }
  on_long({ peg, worth }) { this.word(peg.x, peg.y - 30, t("Fernzustellung! +{0}", number.format(worth)), { size: 25, fill: GOLD, long: 1.3 }); this.sound("star", 2); this.say("long"); }
  on_triple({ peg, triples }) {
    this.sound("boom", .6 + triples * .2); this.sound("star", triples);
    this.shake = .6;
    this.rings.push({ x: peg.x, y: peg.y, age: 0, color: look(peg)[1], wide: 108 });
    this.burst(peg.x, peg.y, look(peg)[1], 22, 300);
    this.word(peg.x, peg.y - 34, [t("Dreier!"), t("Doppeldreier!"), t("Dreierkette!")][Math.min(2, triples - 1)], { size: 34 + triples * 5, fill: look(peg)[1], long: 1.3 });
    this.say("triple");
  }
  on_gain({ gain }) { if (this.k >= SPICED) this.word(WIDE / 2, 400, t("Würze ×{0}", gain), { size: 46, fill: GOLD, long: 1.2, flat: true }); this.sound("star", Math.min(4, gain)); }
  on_spell({ peg, spell }) {
    if (!this.board.waiting?.spell || this.asked) return;   // der zweite Zauber im selben Schuss wirkt gleich
    this.word(peg.x, peg.y - 26, "> " + spell, { size: 28, fill: GREEN, long: 1.3 });
    this.sound("letter", true);
    this.ask(.2, () => this.g.spell(spell, EFFECTS[spell]), strength => this.board.release(strength));
  }
  on_cast({ peg, spell, strength }) {
    this.say("cast");
    if (spell !== "EXPUNGE") { this.sound("magic"); return; }
    this.sound("boom", .8 + strength * .3);
    this.shake = .6 + strength * .4;
    this.burst(peg.x, peg.y, "#ff7a3d", 20 + strength * 14, 330);
    this.rings.push({ x: peg.x, y: peg.y, age: 0, color: GREEN, wide: 64 + strength * 38 });
  }
  on_hurt({ much, x, y }) { this.sound("crunch", 1, 3); this.shake = .35; this.sore = this.clock; this.burst(x, y, CREAM, 12, 220); this.word(x, y - 14, "−" + number.format(much), { size: 24, fill: "#ff8fa8" }); }
  on_down() { this.sound("alarm"); this.ask(.25, () => this.g.finale({ sure: this.board.boss.risen }), strength => this.board.beaten(strength)); }
  on_up() { this.g.shout?.(t("Steht wieder auf!"), "#ff8fa8"); this.shake = 1; }
  on_act({ what }) { this.g.shout?.(ACTS[what === "away" && this.k > 12 ? "unplug" : what], "#ff8fa8"); this.sound("growl"); if (what === "chain") this.sound("rattle"); }
  on_born({ peg }) { peg.pop = this.clock; }
  on_spread({ peg }) { peg.pop = this.clock; this.sound("forward"); this.rings.push({ x: peg.x, y: peg.y, age: 0, color: look(peg)[1], wide: 50 }); this.say("spread"); }
  on_caught({ x }) { this.gulp = .4; this.sound("cash"); this.word(x, LOW - 126, t("Klops zurück!"), { size: 26, fill: GOLD, long: 1.2 }); this.say("caught"); }
  on_again({ x, y }) { this.sound("beam"); this.trail = []; this.word(x, Math.max(150, y - 40), "> MOVE", { size: 26, fill: GREEN }); }
  on_out({ x, y, air }) { if (air) { this.sound("plop", 1, 1); this.burst(x, y, CREAM, 14, 160); this.word(x, y - 20, t("Verdaut!"), { size: 26 }); } }   // zu lange unterwegs
  on_loose({ peg }) { this.sound("plop", 1, 1); this.burst(peg.x, peg.y, look(peg)[1], 4); }
  on_fever() {
    if (this.g.noise?.feast?.()) this.g.noise.music(false);   // ohne Ton spielt die Musik lieber weiter
    this.say("won");
    this.feverAt = this.clock; this.skipped = false;
    this.shake = .8; this.mood = "";
    this.word(WIDE / 2, 330, t("Sülzfieber!"), { size: 84, fill: GOLD, long: 3.2, rise: 20, flat: true });
    this.fire_works = this.calm ? 0 : 9;
    this.truce = !special(this.board.plan);
    if (this.truce) this.word(WIDE / 2, 392, t("Wir ergeben uns!"), { size: 34, fill: CREAM, long: 2.8, rise: 20, flat: true });
  }
  on_ransom({ peg, worth }) { this.word(peg.x, peg.y - 44, "+" + number.format(worth), { size: 26, fill: GOLD, long: 2.2, rise: 24, flat: true }); this.sound("cash"); this.burst(peg.x, peg.y, GOLD, 10, 160); }
  on_slot({ slot, worth }) { const x = (slot + .5) * WIDE / 5; this.sound("cash"); this.sound("cheer", 3); this.word(x, HIGH - 90, "+" + number.format(worth), { size: 32, fill: GOLD, long: 1.6 }); this.burst(x, HIGH - 50, GOLD, 30, 320); }
  on_landed({ extra, back, many, caught, ...shot }) {
    this.clearing = .1;
    this.landed = this.clock;
    this.judge(shot);
    this.tick_off();
    if (extra) { this.word(WIDE / 2, LOW - 84, extra > 1 ? t("+{0} Klopse!", extra) : t("+1 Klops!"), { size: 34, fill: GOLD, long: 1.6 }); this.sound("born"); }
    if (back || !many) this.g.log?.(`* ${back ? "551 5.1.6 Returned to sender" : caught ? "250 2.0.0 Queued again" : "550 5.1.1 User unknown"}`);
    if (back) { this.say("back"); this.sound("letter", true); this.word(WIDE / 2, LOW, t("Zurück an den Absender"), { size: 30, fill: GOLD, long: 1.5 }); }
    else if (!many && !caught) { this.say("none"); this.sound("refuse"); }
  }
  /** Fragt den Rahmen (Minispiel, letzter Schlag) und spielt mit der Antwort weiter. So lange hängt der Klops in der Luft */
  async ask(wait, question, answer) {
    const { waiting } = this.board;
    this.keys.clear();   // losgelassen wird vielleicht erst im Minispiel
    this.asked = true;
    await new Promise(done => setTimeout(done, wait * 1000));
    const strength = this.gone ? 0 : await question();
    this.asked = false;
    if (this.gone || this.board.waiting !== waiting) return;
    this.board.events = [];   // was vorher war, ist schon gemeldet
    answer(strength ?? 0);
    this.refind = .5;   // kurz langsam, damit man den Klops wiederfindet
    this.late.push(...this.board.events);
    this.canvas.focus({ preventScroll: true });
  }

  // --- Ablauf ---

  tick(now) {
    if (this.gone) return;
    this.frame = requestAnimationFrame(later => this.tick(later));
    const dt = Math.min(.05, (now - this.last) / 1000 || 0), { board } = this;
    this.last = now;
    if (this.stage.clientWidth !== this.wide || this.stage.clientHeight !== this.tall) this.fit();
    if (this.g.paused?.() && this.painted) return;
    this.painted = true;
    this.clock += dt;
    this.steer(dt);
    this.pointing(dt);
    const close = this.thrill();
    const goal = close || this.refind ? .22 : board.fever && this.glow < 1 ? .45 : board.fever && (this.skipped || this.clock - this.feverAt > (board.boss ? 1.5 : 2.5)) ? 3 : board.state === "fly" && board.aloft > 5 ? 2 : 1.2;   // wer lange unterwegs ist, bekommt Vorspulen, und nach dem Sieg jeder
    this.slow += (goal - this.slow) * Math.min(1, dt * 12);
    this.zoom += ((close && !this.calm ? 1.9 : 1) - this.zoom) * Math.min(1, dt * (close ? 7 : 4));
    this.heard(board.step(dt * this.slow));
    if (this.late.length) this.heard(this.late.splice(0));
    const [ball] = board.flying;
    if (ball) { this.trail.push([ball.x, ball.y]); if (this.trail.length > 16) this.trail.shift(); } else this.trail.shift();
    this.fade(dt);
    if (this.clearing && !board.waiting && (this.clearing -= dt) <= 0) this.tidy();
    if (this.ending && (this.ending -= dt) <= 0) { this.ending = 0; this.over(); }
    this.draw(dt);
    this.show();
  }
  steer(dt) {
    const turn = (this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("ArrowLeft") ? 1 : 0);
    if (this.board.state !== "aim") return;
    if (turn) this.still = 0;
    if (turn) this.angle = Math.max(-1.5, Math.min(1.5, this.angle + turn * dt * (this.keys.has("Shift") ? .22 : .9)));
    if (turn || this.moving) this.aimed();
  }
  /** Kurz vor dem letzten Spam hält alles die Luft an */
  thrill() {
    const { board } = this;
    if (board.state !== "fly" || board.fever || special(board.plan) || board.left[0] !== 1) return false;
    const one = board.pegs.find(peg => peg.kind === "spam" && !peg.hit && !peg.gone), close = one && !one.lock && board.flying.some(ball => { const dx = one.x - ball.x, dy = one.y - ball.y, far = Math.hypot(dx, dy); return far < 105 && (dx * ball.vx + dy * ball.vy) / far > 40; });
    if (close) this.focus = [one.x, one.y];
    if (close && !this.drummed) { this.sound("drum"); this.drummed = true; }
    if (!close && this.zoom < 1.05) this.drummed = false;
    return close;
  }
  fade(dt) {
    const less = (name, by) => { this[name] = Math.max(0, this[name] - dt * by); }, { board } = this;
    less("spat", 4.5); less("shake", 2.4); less("gulp", 1); less("refind", 1); less("chew", 5);
    if (board.fever) this.glow = Math.min(1, this.glow + dt * 1.4);
    if (this.fire_works && Math.random() < dt * 6) { this.fire_works--; this.burst(60 + Math.random() * 480, 140 + Math.random() * 400, some(["#ff5f86", GOLD, GREEN, "#9cc0ff"]), 22, 260); }
    for (const one of this.eaten) { one.age += dt; if (one.age >= .42 && one.spam) { this.chew = 1; this.sound("plop", one.i, one.many); } }
    this.eaten = this.eaten.filter(one => one.age < .42);
    for (const ring of this.rings) ring.age += dt;
    this.rings = this.rings.filter(ring => ring.age < .45);
    for (const bank of this.fog) { const near = board.flying.some(ball => Math.hypot(ball.x - bank.x, ball.y - bank.y) < bank.r); bank.thin = Math.max(board.guide ? 1 : 0, Math.min(1, bank.thin + (near ? dt * 5 : -dt * .28))); }
  }
  /** Räumt ab und lässt gleich weiterspielen, das Aufessen läuft nebenher */
  tidy() {
    const { board } = this, list = board.shot.hits.filter(peg => !peg.gone), pace = Math.min(.04, .5 / Math.max(1, list.length));
    this.clearing = 0;
    list.forEach((one, i) => {
      if (one.half || one.kind !== "spam" && one.kind !== "mail") { this.burst(one.x, one.y, look(one)[1], 5, 100); return; }
      this.eaten.push({ ...this.sprite(one, true), x: one.x, y: one.y, age: -i * pace, i, many: list.length, spam: one.kind === "spam" });
    });
    const state = board.clear();
    this.heard(board.events);
    this.moving = board.pegs.some(one => !one.gone && (one.way || one.blink)) || Boolean(board.boss);
    if (state !== "aim") { this.ending = state === "won" ? Math.max(.8, 2.2 - (this.clock - (this.feverAt ?? -9))) : .5;   // Zählt das Ziel erst bei der Landung, fällt kein Klops mehr. Gefeiert wird trotzdem
      this.mood = state === "won" ? "" : "sad"; return; }
    if (board.left.length === 1 && board.left[0] === 1) this.say(special(board.plan) ? "nearly" : "last"); else if (board.balls === 2) this.say("few");
    if (this.down && this.pointer) this.target(this.pointer); else this.aimed();   // Der Finger liegt schon wieder da
  }
  async over() {
    const { board } = this;
    if (board.state === "lost") {
      this.sound("lose");
      this.say("lost");
      const more = await (this.g.more?.(t("Klopse"), this.why()) ?? 0);
      if (this.gone) return;
      if (more > 0) { board.more(more); this.mood = ""; this.aimed(); this.canvas.focus({ preventScroll: true }); return; }
    }
    const won = board.state === "won", score = Math.round(board.score);
    this.finish({ won, score, stars: board.stars, spare: won ? board.spare : 0, found: this.found, ...!won && { why: this.why() } });
  }
  /** Woran es lag, und was man ändern kann. Das erste, was zutrifft */
  why() {
    const { board } = this, { need, triples, titles, points } = board.plan, open = number.format(board.left.reduce((a, b) => a + b, 0)), rest = board.pegs.filter(one => one.kind === "spam" && !one.gone);
    if (board.burnt > 1 && board.burnt >= board.missed) return t("{0} Klopse sind in der Firewall verkohlt. Direkt hinein geht nicht, abgeprallt schon.", board.burnt);
    if (board.missed > 1) return t("{0} Klopse gingen ganz daneben. Ziel auf Stifte, hinter denen noch mehr hängt.", board.missed);
    if (board.boss) return t("Kalorien, die gegen den Endgegner fehlten: {0}. Triff erst Spam und dann ihn, das tut doppelt weh.", open);
    if (triples) return t("Dreier, die noch fehlten: {0}. Ziel dorthin, wo Gleiches dicht beieinanderhängt.", open);
    if (titles) return t("Betreffzeilen, die noch fehlten: {0}. Zwei verschiedene oder drei Gleiche mit einem Klops ergeben eine.", open);
    if (points) return t("Kalorien, die noch fehlten: {0}. Ein Klops mit vielen Treffern bringt mehr als drei mit wenigen.", open);
    if (need) return t("Von der Bestellung fehlten noch {0}. Es helfen nur die gezeigten Sorten.", open);
    if (board.best < 3) return t("Kein Klops hat mehr als zwei Spammails erwischt. Such dir Grüppchen.");
    if (rest.every(one => one.lock)) return t("Übrig sind nur Kettenbriefe. Die brauchen zwei Treffer, fang früher mit ihnen an.");
    return board.left[0] === 1 ? t("Ein einziger Spam hat noch gefehlt. Er grinst. Das war knapp, nicht schlecht.") : t("Spam, der noch weg musste: {0}. Oben anfangen: Was oben weg ist, lässt unten mehr durch.", open);
  }

  // --- Zeichnen ---

  fit() {
    this.wide = this.stage.clientWidth;
    this.tall = this.stage.clientHeight;
    // Auf einem hohen Schirm wächst das Bild über und unter dem Brett: oben mehr Luft, unten tieferer Brei für den Daumen
    const { canvas } = this, sharp = Math.min(2.5, devicePixelRatio || 1), high = Math.max(HIGH, this.wide ? this.tall / this.wide * WIDE : 0), more = high - HIGH;
    this.top = Math.round(more * .35); this.deep = more - this.top;
    canvas.width = Math.max(1, Math.round(this.wide * sharp));
    this.scale = canvas.width / WIDE;
    this.fluff.least = LEAST * WIDE / Math.max(1, this.wide);
    this.slip.style.setProperty("--u", `${this.wide / WIDE}px`);   // für cannon.css: ein Sechshundertstel der Breite
    this.slip.classList.toggle("cannon-tiny", this.wide < 300);
    canvas.height = Math.round(high * this.scale);
    this.sprites.clear();
    this.backdrop = null;
    this.painted = false;
  }
  scenery() {
    const back = el("canvas", { width: this.canvas.width, height: this.canvas.height }), c = back.getContext("2d"), [top, low, , motif] = PLACES[this.board.plan.place], shade = c.createLinearGradient(0, 0, 0, HIGH), random = dice(this.k + 7);
    c.scale(this.scale, this.scale); c.translate(0, this.top); shade.addColorStop(0, top); shade.addColorStop(1, low); c.fillStyle = shade; c.fillRect(0, -this.top, WIDE, HIGH + this.top + this.deep);
    c.lineCap = c.lineJoin = "round"; c.strokeStyle = c.fillStyle = "#fff"; c.globalAlpha = .055; c.lineWidth = 34; c.stroke(new Path2D(motif));
    c.globalAlpha = .06; c.lineWidth = 5;
    for (let i = 0; i < 22; i++) { const x = random() * WIDE, y = 130 + random() * 600, r = 5 + random() * 13; c.beginPath(); c.arc(x, y, r, 0, i % 3 ? 7 : 4); if (i % 3) c.stroke(); else c.fill(); }   // Bläschen
    return back;
  }
  /** key -> einmal gemalt, dann gestempelt */
  drawn(key, wide, high, draw) { if (!this.sprites.has(key)) this.sprites.set(key, picture(wide, high, this.scale, draw)); return this.sprites.get(key); }
  sprite(one, hit = one.hit) {
    const kind = one.mask ? "mail" : one.kind, sort = kind === "spam" ? one.sort : 0, r = one.half ? THICK : PEG;
    return this.drawn([kind, one.half, hit, sort, one.lock, Boolean(one.page)].join(), one.half + r + 7, r + 7, c => drawPeg(c, { kind, half: one.half, sort, lock: one.lock, page: one.page }, hit));
  }
  put({ image, wide, high }, x, y, turn = 0, size = 1) { const { ctx } = this; ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn); if (size !== 1) ctx.scale(size, size); ctx.drawImage(image, -wide, -high, wide * 2, high * 2); ctx.restore(); }
  draw(dt) {
    const { ctx, board, scale, zoom } = this, jolt = this.calm ? 0 : this.shake * 7;
    this.backdrop ||= this.scenery();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.backdrop, 0, 0);
    ctx.setTransform(scale * zoom, 0, 0, scale * zoom, 0, 0);
    const halfW = WIDE / 2 / zoom, halfH = HIGH / 2 / zoom, cx = Math.max(halfW, Math.min(WIDE - halfW, this.focus[0])), cy = Math.max(halfH, Math.min(HIGH - halfH, this.focus[1])), up = this.top / zoom;
    ctx.translate(halfW - cx + (Math.random() - .5) * jolt, up + halfH - cy + (Math.random() - .5) * jolt);
    if (zoom > 1.01) { ctx.fillStyle = "#0006"; ctx.fillRect(0, -this.top, WIDE, HIGH + this.top + this.deep); }
    this.streams();
    for (const one of board.pegs) if (!one.gone) this.drawPeg(one);
    if (board.boss) this.drawBoss();
    if (this.preview) this.sight();
    for (const { x, y, age, color, wide } of this.rings) { const part = age / .45; ctx.globalAlpha = (1 - part) * .9; ctx.beginPath(); ctx.arc(x, y, 16 + ease(part) * (wide - 16), 0, 7); ctx.strokeStyle = color; ctx.lineWidth = 9 * (1 - part) + 1; ctx.stroke(); }
    this.mist();
    this.catcher();
    this.trail.forEach(([x, y], i) => { ctx.globalAlpha = i / this.trail.length * .35; ctx.fillStyle = board.fever ? GOLD : CREAM; ctx.beginPath(); ctx.arc(x, y, 2 + i / this.trail.length * 6, 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
    for (const one of this.eaten) {   // Spam fliegt in den Mund, Post wird zugestellt, Textzeilen sind schon zerplatzt
      if (one.age < 0) { this.put(one, one.x, one.y); continue; }
      const part = Math.min(1, one.age / .42), far = part * part, [tx, ty] = one.spam ? [MOUTH.x, 74] : [WIDE + 40, 40], side = one.x < MOUTH.x ? -1 : 1;
      this.put(one, one.x + (tx - one.x) * far + (one.spam ? Math.sin(part * Math.PI) * 40 * side : 0), one.y + (ty - one.y) * far, part * 4 * side, one.spam ? 1 - far * .45 : 1);
    }
    this.drawFace();
    for (let i = 0; i < board.burps; i++) {   // was Dieter noch auf dem Magen liegt
      const x = MOUTH.x + 86 + i * 34, y = 46 + (this.calm ? 0 : Math.sin(this.clock * 3 + i * 1.4) * 3), r = 13 + (board.state === "fly" && !board.fever && !this.calm ? Math.sin(this.clock * 14) * 2.5 : 0);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = GAS; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - 4, y - 4, 3.2, 0, 7); ctx.fillStyle = "#fff"; ctx.fill();
    }
    for (const ball of board.flying) {
      if (this.refind) { ctx.globalAlpha = this.refind * 2; ctx.beginPath(); ctx.arc(ball.x, ball.y, this.calm ? 26 : 20 + this.refind * 90, 0, 7); ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke(); ctx.globalAlpha = 1; }
      meatball(ctx, ball.x, ball.y, ball.turn, BALL, ball.burn);
    }
    this.fluff.draw(ctx, dt, scale, this.top);
  }
  /** Die Zielhilfe: Punkte bis zum Aufprall, ein Ring um den ersten Stift, ein Pfeil, wohin es abprallt, oder der Schatten der Fangdose */
  sight() {
    const { ctx, preview, board: { guide, wide } } = this, { peg, hop, tin } = preview, dear = peg?.kind === "dear", color = dear ? "#ff8fa8" : guide ? GREEN : CREAM;
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.globalAlpha = .85;
    preview.forEach(([x, y], i) => { if (i) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); } });
    ctx.lineWidth = 4; ctx.lineCap = "round";
    if (peg) {
      const { x, y, half = 0, turn = 0 } = peg, r = (half ? THICK : peg.kind ? PEG : BODY) + 7;
      if (peg.way) { ctx.globalAlpha = .6; this.put(this.sprite(peg), x, y, turn); }   // Bewegliches ist dann schon dort
      ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.beginPath(); ctx.roundRect(-half - r, -r, (half + r) * 2, r * 2, r); ctx.globalAlpha = .22; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); ctx.restore();
      if (hop && !guide) {
        const [a, b, dx, dy] = hop, tip = [a + dx * 46, b + dy * 46];
        ctx.beginPath(); ctx.moveTo(a + dx * 14, b + dy * 14); ctx.lineTo(...tip); ctx.moveTo(tip[0] - dx * 11 - dy * 8, tip[1] - dy * 11 + dx * 8); ctx.lineTo(...tip); ctx.lineTo(tip[0] - dx * 11 + dy * 8, tip[1] - dy * 11 - dx * 8); ctx.stroke();
      }
    }
    if (dear) {   // was der Schuss kostet, steht da, bevor man loslässt
      ctx.globalAlpha = 1; ctx.font = `${Math.max(28, this.fluff.least)}px Shrikhand, Barlow, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.strokeStyle = INK;
      const said = t("−1 Klops"), x = Math.max(80, Math.min(WIDE - 80, peg.x)); ctx.strokeText(said, x, peg.y + 46); ctx.fillText(said, x, peg.y + 46);
    }
    if (tin !== undefined) { ctx.globalAlpha = .5; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.roundRect(tin - wide, HIGH - 36, wide * 2, 34, 6); ctx.stroke(); ctx.setLineDash([]); }
    ctx.globalAlpha = 1;
  }
  drawPeg(one) {
    const { ctx, clock, board } = this, since = clock - (one.lit ?? clock), fresh = clock - (one.pop ?? -9), few = one.kind === "spam" && !one.lock && board.left[0] <= 3 && !board.boss, still = this.calm;
    let size = still ? 1 : one.hit ? 1 + Math.max(0, .35 - since * 1.6) : few ? 1 + Math.sin(clock * 9) * .09 : one.kind === "quit" || one.kind === "spell" ? 1 + Math.sin(clock * 4 + one.id) * .05 : 1;
    if (fresh < .35 && !still) size *= one.kind === "spring" ? 1.35 - fresh : .4 + ease(fresh / .35) * .6;
    let turn = one.half ? Math.cos(one.turn) < -.01 ? one.turn + Math.PI : one.turn : 0;
    if (one.mask && !still && (clock * 1.1 + one.id * .7) % 3 < .3) turn += Math.sin(clock * 50) * .22;   // getarnt, aber nervös
    if (still && (few || one.mask)) { ctx.beginPath(); ctx.arc(one.x, one.y, PEG + 7, 0, 7); ctx.setLineDash(one.mask ? [6, 7] : []); ctx.lineWidth = 3; ctx.strokeStyle = CREAM; ctx.stroke(); ctx.setLineDash([]); }   // ruhig: ein fester Rand statt Zucken
    if (one.hit) { ctx.globalAlpha = .28; ctx.fillStyle = look(one)[1]; ctx.beginPath(); ctx.arc(one.x, one.y, 27 + one.half * .6, 0, 7); ctx.fill(); }
    if (one.off) { ctx.setLineDash([5, 6]); ctx.lineWidth = 2.5; ctx.strokeStyle = look(one)[1]; ctx.globalAlpha = .75; ctx.beginPath(); ctx.arc(one.x, one.y, PEG - 1, 0, 7); ctx.stroke(); ctx.setLineDash([]); }   // gerade nicht da, aber man sieht, wo es gleich wieder ist
    const target = this.wanted(one) && !one.hit, faint = target ? 1 : 1 - this.point * (FAINT[one.kind] ?? .62);
    if (target && this.point > .02) { ctx.globalAlpha = this.point; ctx.beginPath(); ctx.arc(one.x, one.y, PEG + (still ? 6 : 6 + Math.sin(clock * 5) * 3), 0, 7); ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.stroke(); }
    ctx.globalAlpha = (one.off ? .22 : 1) * faint;
    if (one.kind === "fire") this.flames(one);
    this.put(this.sprite(one), one.x, one.y, turn, size);
    ctx.globalAlpha = 1;
    if (this.truce && one.kind === "spam" && !one.hit) this.flag(one);
  }
  /** Die letzten zwei hissen die weiße Fahne */
  flag({ x, y, id }) {
    const { ctx, clock } = this, by = this.calm ? 0 : Math.sin(clock * 7 + id) * 4, left = x + 9, top = y - 50;
    ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.strokeStyle = "#b98a5a";
    ctx.beginPath(); ctx.moveTo(x + 5, y - 6); ctx.lineTo(left, top); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(left, top); ctx.quadraticCurveTo(left + 12, top - 5 + by, left + 30, top + 2 + by); ctx.lineTo(left + 29, top + 21 + by); ctx.quadraticCurveTo(left + 12, top + 15 + by, left - 2, top + 20); ctx.closePath();
    ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#33202c"; ctx.stroke();
  }
  flames({ x, y, half, turn }) {
    const { ctx, clock } = this, c = Math.cos(turn), s = Math.sin(turn);
    for (let along = -half; along <= half; along += 13) {
      const high = 20 + (this.calm ? 0 : Math.sin(clock * 11 + along) * 7), px = x + c * along, py = y + s * along;
      ctx.beginPath(); ctx.moveTo(px - 9, py); ctx.quadraticCurveTo(px - 8, py - high * .6, px + Math.sin(clock * 7 + along) * 3, py - high - 6); ctx.quadraticCurveTo(px + 8, py - high * .6, px + 9, py); ctx.fillStyle = along % 2 ? GOLD : "#ff9a3d"; ctx.fill();
    }
  }
  /** Strudel ziehen, die Rohrpost schluckt und spuckt */
  streams() {
    const { ctx, clock, board: { plan: { magnets = [], pipes = [] } } } = this, spin = this.calm ? 0 : clock;
    const swirl = (x, y, r, turn, color, wide) => { ctx.strokeStyle = color; ctx.lineWidth = wide; ctx.lineCap = "round"; for (let i = 0; i < 3; i++) { ctx.beginPath(); for (let k = 0; k <= 14; k++) { const w = turn + i * TURN / 3 + k * .19, far = r * (1 - k / 17); ctx.lineTo(x + Math.cos(w) * far, y + Math.sin(w) * far); } ctx.stroke(); } };
    ctx.globalAlpha = .3;
    for (const [x, y, r] of magnets) swirl(x, y, r * .86, spin * 1.6, "#9adfff", 9);
    ctx.globalAlpha = 1;
    pipes.forEach((pair, i) => pair.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 25, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.strokeStyle = STREAM[i % 2]; ctx.lineWidth = 5; ctx.stroke(); swirl(x, y, 18, spin * 5, STREAM[i % 2], 3); }));
  }
  mist() {
    if (!this.fog.length) return;
    const { ctx, clock } = this, bank = this.drawn("fog", 100, 100, c => { for (const [x, y, r] of [[-38, 10, 56], [30, -22, 62], [36, 32, 54], [-20, -34, 52], [0, 10, 70]]) { const shade = c.createRadialGradient(x, y, 0, x, y, r); shade.addColorStop(0, "#e9ecd2d8"); shade.addColorStop(.6, "#e9ecd290"); shade.addColorStop(1, "#e9ecd200"); c.fillStyle = shade; c.fillRect(-100, -100, 200, 200); } });
    for (const one of this.fog) { ctx.globalAlpha = .84 - one.thin * .7; this.put(bank, one.x + (this.calm ? 0 : Math.sin(clock * .4 + one.y) * 16), one.y, 0, one.r / 78); }
    ctx.globalAlpha = 1;
  }
  drawBoss() {
    const { ctx, clock, board: { boss, shots, plan: { boss: { every } } } } = this, shapes = this.g.foe || foe(FIRST_LEVEL + this.k);
    const big = this.drawn("boss", BODY * 1.42, BODY * 1.42, c => { c.scale(BODY * 2.45 / 100, BODY * 2.45 / 100); c.translate(-50, -50); paint(c, shapes); }), sore = Math.max(0, 1 - (clock - (this.sore ?? -9)) * 4), part = boss.hp / boss.full, shown = this.seen = (this.seen ?? 1) + (part - (this.seen ?? 1)) * .12;
    ctx.globalAlpha = boss.away ? .22 : 1;
    this.put(big, boss.x + (this.calm ? 0 : Math.sin(clock * 60) * 6 * sore), boss.y, !boss.hp ? .5 : this.calm ? 0 : Math.sin(clock * 1.6) * .05, this.calm ? 1 : 1 + sore * .08);
    ctx.globalAlpha = 1;
    const y = boss.y - BODY - 56;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(boss.x - 66, y - 8, 132, 16, 8); ctx.fill();
    ctx.fillStyle = part < .3 ? RED : "#ff8fa8"; if (shown > .02) { ctx.beginPath(); ctx.roundRect(boss.x - 63, y - 5, 126 * shown, 10, 5); ctx.fill(); }
    for (let i = 0; i < every; i++) { ctx.beginPath(); ctx.arc(boss.x + (i - (every - 1) / 2) * 17, y - 18, 5.5, 0, 7); ctx.fillStyle = i < shots % every ? GOLD : "#ffffff44"; ctx.fill(); }   // Sind alle voll, wehrt er sich
  }
  drawFace() {
    const { ctx, board, angle } = this, [ball] = board.flying, aiming = board.state === "aim" && board.balls > 0, turn = ball ? Math.atan2(ball.x - MOUTH.x, ball.y - 40) : angle, squash = this.spat > 0 ? Math.sin(this.spat * Math.PI) : this.chew * .8;
    const mood = this.spat > 0 || this.eaten.some(one => one.spam && one.age > .1) || aiming ? "open" : this.mood === "sad" ? "sad" : board.fever ? "glad" : "calm", image = (this.faces ||= {})[mood] ||= this.g.face(mood);
    ctx.save(); ctx.translate(MOUTH.x, 50); ctx.rotate(-Math.max(-1.6, Math.min(1.6, turn)) * .22); ctx.scale(1 + squash * .13, 1 - squash * .16); ctx.drawImage(image, -52, -52, 104, 104); ctx.restore();
    if (aiming) meatball(ctx, MOUTH.x + Math.sin(angle) * 14, MOUTH.y - 4 + Math.cos(angle) * 14, angle, 9);
    for (let i = 0; i < Math.min(16, board.balls - (aiming ? 1 : 0)); i++) meatball(ctx, WIDE - 22 - i % 8 * 22, 24 - this.top + Math.floor(i / 8) * 23, i, 7.5);   // der Vorrat
    const { gain } = board;
    if (gain > 1 && !board.fever && this.k >= SPICED) { ctx.font = `${Math.max(22, this.fluff.least)}px Shrikhand, Barlow, sans-serif`; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.strokeStyle = INK; ctx.fillStyle = GOLD; const text = t("Würze ×{0}", gain); ctx.strokeText(text, WIDE - 14, 76 - this.top); ctx.fillText(text, WIDE - 14, 76 - this.top); }
  }
  /** Unten schwimmt die Fangdose im Brei, im Sülzfieber tauchen fünf Fächer auf */
  catcher() {
    const { ctx, board, glow, clock } = this, high = HIGH - 34, wide = board.wide, brew = PLACES[board.plan.place][2], slop = (y, color, late) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, HIGH + this.deep); for (let x = 0; x <= WIDE; x += 30) ctx.lineTo(x, y + Math.sin(x * .021 + (this.calm ? 0 : clock * 1.3) + late) * 5); ctx.lineTo(WIDE, HIGH + this.deep); ctx.fill(); };
    ctx.globalAlpha = .3; slop(HIGH - 26, brew, 0);
    if (glow < 1) {
      ctx.globalAlpha = 1 - glow;
      const tin = this.drawn("tin", wide + 16, 56, c => {
        c.beginPath(); c.moveTo(-wide, 0); c.lineTo(-wide + 6, 50); c.lineTo(wide - 6, 50); c.lineTo(wide, 0); c.closePath(); c.fillStyle = "#c9d4da"; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
        c.fillStyle = CREAM; c.fillRect(-wide + 4, 10, wide * 2 - 8, 17); c.fillStyle = INK; c.font = "13px Shrikhand, Barlow, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; if (this.wide > 460) c.fillText("Mailer-Daemon", 0, 19);   // auf dem Handy wäre das nicht zu lesen
        c.fillStyle = RED; c.lineWidth = 2.5; for (const side of [-1, 1]) { c.beginPath(); c.moveTo(side * (wide - 6), 1); c.quadraticCurveTo(side * (wide + 9), -4, side * (wide + 6), -20); c.quadraticCurveTo(side * (wide - 6), -12, side * (wide - 20), -3); c.closePath(); c.fill(); c.stroke(); }
        c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, wide, 6, 0, 0, 7); c.fillStyle = "#5a1228"; c.fill(); c.stroke();
      });
      this.put(tin, board.tin(), high);
      if (this.gulp > 0) { ctx.beginPath(); ctx.ellipse(board.tin(), high, wide - 2, 5, 0, 0, 7); ctx.fillStyle = GOLD; ctx.fill(); }
    }
    ctx.globalAlpha = .62; slop(HIGH - 13, brew, 2);
    if (this.touch && this.k < 3 && !board.shots) { ctx.globalAlpha = .9; ctx.font = "600 27px Barlow, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = CREAM; ctx.fillText(t("Hier ziehen, loslassen spuckt"), WIDE / 2, this.deep > 50 ? HIGH + this.deep / 2 : HIGH - 92, WIDE - 40); }
    ctx.globalAlpha = 1;
    if (glow > 0) SLOTS.forEach((worth, i) => {
      const w = WIDE / 5, small = this.wide < 420, color = [GOLD, "#ff7a3d", "#ff5f86", "#ff7a3d", GOLD][i], slot = this.drawn("slot" + i, w / 2, 40, c => {
        c.fillStyle = color; c.fillRect(-w / 2 + 3, -32, w - 6, 74); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(-w / 2 + 3, -32, w - 6, 74);
        c.fillStyle = INK; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `${small ? 34 : 23}px Shrikhand, Barlow, sans-serif`; c.fillText(number.format(worth), 0, small ? 0 : 12); if (small) return;
        c.font = "600 14px Barlow, sans-serif"; c.fillText([t("Papierkorb"), t("Quarantäne"), t("Nirwana"), t("Quarantäne"), t("Papierkorb")][i], 0, -14, w - 14);
      });
      this.put(slot, (i + .5) * w, HIGH - 30 + (1 - glow) * 80 * (1 + i % 2 * .5));
    });
  }
}

/** Eine Runde -> { won, score, stars, spare, found }. found: Nummern der Betreffzeilen fürs Poesiealbum, siehe TITLES */
export async function play(stage, k, g) {
  const round = new Round(stage, k, g);
  if (g.signal?.aborted) round.close();
  try { return await round.done; } finally { round.gone || round.close(); }
}
/** Fürs Poesiealbum: [[Nummer, Titel, Bilder der Sorten oder wie viele es sein müssen]] */
export const album = () => TITLES.flatMap((title, i) => listed(i) ? [[i, title, CLASSICS[i].many || wishOf({ wish: i }).map(sort => SIGN[sort])]] : []);
