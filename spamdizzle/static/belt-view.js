// Fleischbeschau auf dem Bildschirm: Tresen, Band, Dieter und die Klappe. Die Regeln stehen in belt.js, was auf den Karten steht, in belt-mails.js.
// Alles hängt an der Uhr der Regeln: Wo eine Karte gerade liegt, folgt aus shift.wait, shift.pause und shift.age.

import { MAIL, foe, paint, picture as drawing } from "./art.js";
import { CHARGE, EAT, GOLD as GAIN, HOLD, LAST, NEWS, NOTES, PASS, SPAM, Shift, bars, grade, plan } from "./belt.js";
import { COAL, CREAM, DOOR, EATS, FACE, GOLD, GREEN, GREY, INK, MARKS, MOTIF, PINK, RED, SPOT, STEEL, TAIL, WEAR, WHITE, because, describe, dress, note, target } from "./belt-mails.js";
import { el, graft, number, quip, svg, t } from "./core.js";
import { FIRST, LETTERS, next as answer } from "./granny.js";
import { WORLD } from "./town.js";

const WIDE = 600, HIGH = 800, W = 416, H = 364, HOME = [300, 392], MOUTH = [122, 668], SLOT = [484, 652], BADGE = [300, 648], TRAY = [554, 316], MINT = "#8dffb9", TURN = Math.PI * 2;
/** Wo die Mails auf dem Band liegen: x, y, Größe. Ganz hinten kommen sie aus dem Haus */
const BELT = [[...HOME, 1], [300, 176, .33], [300, 136, .17], [300, 118, .06]];
/** Wo die Zettel hängen */
const PINS = [[92, 56], [508, 56], [92, 156]];
/** Welches Haus der Stadtkarte die Mails ausspuckt, siehe WORLD.places */
const PLACE = { box: 0, customs: 3, boss: 4, sale: 5, support: 1, today: 6, mine: 2, singles: 11, wheel: 20, grandson: 7, jackpot: 12, modem: 13, before: 19, pump: 16, copies: 18, pharmacy: 17, outlet: 5, exit: 9, bank: 8, palace: 15, clinic: 10, giant: 14, uncles: 21, ring: 25, pyramid: 26, cafe: 27, toll: 3, tree: 22, doctor: 23, ink: 24, vikings: 27 };
const LEVEL = 36;   // so viele Level liegen vor diesem Kapitel, danach richtet sich das Bild vom Endgegner
const SWIPE = 74, FLICK = .42, FAR = 132;   // so weit muss man wischen, so schnell reicht ein Schubs, und ab hier gilt es, ohne loszulassen

// --- Worte ---

const SAYINGS = {
  start: [t("Ich habe Hunger. Du hast das Band."), t("Mund auf, Klappe zu. Los geht’s."), t("Schicht ist Schicht. Mahlzeit."), t("Stempel nass, Magen leer. Es kann losgehen."), t("Heute wird geprüft, bis einer weint. Vermutlich Norbert.")],
  gain: [t("Läuft wie geschmiert. Mit Schmalz."), t("Nicht nachdenken! Weiter!"), t("Ich kaue auf beiden Seiten."), t("Der Stempel glüht schon."), t("So schnell war hier noch niemand. Hier war auch noch niemand."), t("Weiter so. Ich schlucke schon im Takt.")],
  oma: [t("Das war Omas Brief! Sie weint in Großbuchstaben."), t("Oma schreibt nie wieder. Bis Dienstag.")],
  letter: [t("Das war echte Post. Schmeckte auch so: nach nichts."), t("Hoppla. Da stand mein Name drauf.")],
  spam: [t("Mir ist schlecht. Wer hat das durchgelassen?"), t("Im Posteingang gärt was. Danke dafür.")],
  news: [t("Neue Vorschrift! Die alte war erst drei Minuten alt."), t("Eilmeldung vom Chef. Er ist im Urlaub.")],
  back: [t("Retour! Die hatten wir schon mal."), t("Der Brief will nicht aufgeben. Zweite Chance.")],
  few: [t("Gleich Feierabend. Nur noch die paar."), t("Nur noch eine Handvoll. Danach gibt es Kuchen von Elfriede."), t("Fast geschafft. Jetzt bloß nichts Falsches schlucken.")], late: [t("Schneller! Der Pförtner schließt ab."), t("Die Uhr tickt. Oder ist das mein Magen?")],
  won: [t("Feierabend! Ich rolle nach Hause."), t("Band leer, Bauch voll."), t("Schicht aus. Stempel trocken."), t("Alles geprüft. Das meiste sogar richtig."), t("Der Chef hat nichts gemerkt. Er merkt nie etwas.")], lost: [t("Die Schicht ist um. Der Spam macht Überstunden."), t("Das Amt schließt. Aus Gründen."), t("Zu langsam gestempelt. Der Spam hat schon Feierabend.")],
  SEARCH: [t("Jetzt sieht man, wo es stinkt. Sagt man. Ich nicht.")], EXPUNGE: [t("Einmal alles, bitte. Ich habe nicht gekaut.")], IDLE: [t("Psst. Die Uhr schläft.")],
  flip: [t("Ich sitze jetzt drüben. Die Aussicht ist dieselbe.")], coffee: [t("Kaffee! Danach kommt immer alles auf einmal.")], audit: [t("Der Prüfer schaut zu. Bitte schön kauen.")], park: [t("Leg hin. Das klärt sich oder schimmelt.")],
  unsure: [t("Unsicher? Leg es nach oben. Da ist noch Platz."), t("Wenn du so lange guckst, gehört es in die Ablage."), t("Im Zweifel: Ablage. So macht das der Chef auch.")],
};
const READ = .6;    // so lange steht eine Eilmeldung mindestens. Danach räumt sie jeder Wisch weg
const DOUBT = 2.6;   // so viele Sekunden darf man gucken, bevor sich die Ablage meldet
const HAPS = t("HAPS!"), FREE = t("DURCH!"), ASIDE = t("ABLAGE"), RETOUR = t("RETOUR"), HEATS = [t("Läuft!"), t("Akkord!"), t("Fließband!"), t("Dosenrausch!")];
/** Was in einem Level zum ersten Mal vorkommt */
const FRESH = {
  2: t("Neu: Oma. Sie klebt Briefmarken, schreibt mit der Hand und SCHREIT IMMER. Oma darf durch."), 3: t("Neu: Dienstanweisungen. Was auf dem Zettel steht, geht vor. Nur Oma steht über jedem Zettel."),
  4: t("Neu: die Briefmarke, oben rechts. Und Schlussverkauf: Gleiches kommt im Dutzend."), 5: t("Neu: Bekannte. Oben links siehst du, wer schreibt. Und wer keinen Brief von Oma frisst, bekommt Antwort."), 6: t("Neu: der Wecker neben dem Bild. Was drängelt, ist Spam. Und Akkord: Je mehr Richtige in Folge, desto mehr zählt jede."),
  7: t("Neu: {0} umkringelt, worauf es ankommt. Sieben Richtige laden den Zauber auf. Und Eilmeldungen: Zettel können sich ändern.", "SEARCH"), 8: t("Neu: zwei Zettel. Streiten sie sich, gilt die höhere Nummer."), 9: t("Neu: Anhänge. Ein Foto ist ein Foto. Ein Zahnrad ist keins."),
  10: t("Neu: das Bauchgefühl von Dieter. Es kennt den Spam, aber nicht die Zettel. Und bei Fremden rät es."), 11: t("Neu: Hausmarken. Auf der Briefmarke klebt, wer wirklich schreibt. Auch bei Oma."), 12: t("Endgegner! Jede richtige Mail trifft ihn. Die Post lädt zeilenweise: Wer früh entscheidet, trifft doppelt. Jeder Fehler heilt ihn, drei verzeiht er."),
  13: t("Neu: falsche Bärte. Wer einen trägt, ist nicht, wer er sagt. Auch Oma nicht."), 14: t("Neu: Wegweiser. Zeigt er auf etwas anderes als das Bild in der Mitte, ist es eine Falle."), 15: t("Neu: Siegel. Ein zerbrochenes ist Spam. Ein ganzes ändert nichts, heute jedenfalls."), 16: t("Neu: Pillen auf Rezept. Mit ganzem Siegel dürfen sie durch. Und mittags macht die Apotheke, was sie will."),
  17: t("Neu: {0} räumt die nächsten Mails richtig weg, Spam in den Bauch und Post ins Fach.", "EXPUNGE"), 18: t("Neu: Seitenwechsel. Nach der Durchsage sitzt Dieter auf der anderen Seite."), 19: t("Neu: die Ablage. Chefpost gehört nach oben. Und zwei Plätze sind frei für alles, bei dem du unsicher bist."), 20: t("Neu: drei Zettel auf einmal. Der Prinz schreibt heute ununterbrochen."),
  21: t("Neu: Fotos, hinter denen ein Zahnrad steckt. Genau hinschauen."), 22: t("Neu: {0} hält die Uhr an. Und das Fax schickt alles zweimal, einmal davon in Grau. Grau ist nie echt, auch Oma nicht.", "IDLE"), 23: t("Neu: Papierpost von 1978. Und ein Adressbuch, in dem jemand umblättert."), 24: t("Endgegner! Der Großrechner ändert die Vorschriften, während du arbeitest. Drei Fehler verzeiht er, jeder heilt ihn."),
  25: [t("Neu: das übergelaufene Adressfeld. Zwei Empfänger ändern nichts, eine Menschenmenge ist Spam."), t("Ab heute sind nur noch zwei Beschwerden frei.")], 26: t("Neu: ein Praktikant. Er stempelt schon mal vor. Er rät."), 27: t("Neu: Kettenbriefe. Nicht fressen, nicht weiterleiten: ab in die Ablage."), 28: t("Neu: Stromausfall. Du hast eine Lampe, und sie wandert."),
  29: t("Neu: ein Zettel, der einen anderen Zettel ungültig macht."), 30: t("Neu: die Speisekarte. Morgens, mittags und abends gilt etwas anderes."), 31: t("Neu: Betriebsprüfung. Solange der Prüfer schaut, zählt alles doppelt."), 32: t("Neu: Wind. Die Post hält nicht still."),
  33: t("Neu: Kaffeepause. Vier Sekunden geschenkt, danach kommt der ganze Bus auf einmal."), 34: t("Neu: Doktorhüte. Oma hat keinen. Und das Licht flackert, die Rechnung ist wohl auch von gestern."), 35: t("Neu: Zaubertinte. Nach zwei Sekunden ist sie weg."), 36: t("Endgegner! Der Wikingerchor übertönt alle Worte. Trau nur den Bildern. Zwei Fehler verzeiht er."),
};
const HOW = { 1: t("Links frisst Dieter den Spam, rechts geht die Post durch. Wischen, Pfeiltasten oder unten antippen. Bei beidem sind drei Fehler frei.") };

const aimsOf = ({ at, boss, goal }) => boss ? [[t("Endgegner"), foe(LEVEL + at), goal]] : [[t("Spammails"), MAIL, goal]];
/** Für die Karte vor dem Level. per: so viele Sekunden bringt eine Hilfe aus dem Vorrat */
export function brief(k) {
  const one = plan(k), rules = one.notes.length;   // die Zettel selbst stehen gleich auf der Dienstanweisung
  return { how: HOW[k] || `${rules && !one.boss ? "" : t("Spam fressen, Post durchlassen.")} ${one.boss ? "" : t("Höchstens {0} Spammails dürfen dir entwischen.", one.spam - one.goal)}`.trim(), count: one.time, label: t("Sekunden"), per: 15, aims: aimsOf(one), fresh: k === LAST + 1 ? t("Neu: Der Dienstplan wechselt jeden Tag, und in jeder fünften Runde wartet ein Endgegner.") : FRESH[k] };
}

// --- Bilder ---

const ease = part => 1 - (1 - part) ** 3, clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n)), rand = (a, b) => a + Math.random() * (b - a);
const HAND = '"Bradley Hand", "Segoe Print", "Dancing Script", cursive', SOLID = "Shrikhand, Barlow, sans-serif";
/** Eine Leinwand mit der Mitte als Nullpunkt */
function canvas2(wide, high, scale, draw) {
  const image = el("canvas", { width: Math.ceil(wide * 2 * scale), height: Math.ceil(high * 2 * scale) }), c = image.getContext("2d");
  c.scale(scale, scale); c.translate(wide, high); c.lineCap = c.lineJoin = "round";
  draw(c);
  return { image, wide, high };
}
const icon = (c, shapes, x, y, size, sticker = false, turn = 0) => { c.save(); c.translate(x, y); if (turn) c.rotate(turn); c.scale(size / 100, size / 100); c.translate(-50, -50); paint(c, shapes, sticker); c.restore(); };
/** Eine Zeile, die höchstens most breit wird */
function line(c, text, x, y, size, most, { font = "600 {0}px Barlow, sans-serif", fill = INK, least = 0, align = "center" } = {}) {
  c.font = font.replace("{0}", size);
  const wide = c.measureText(text).width, fit = Math.max(least, wide > most ? size * most / wide : size);
  c.font = font.replace("{0}", fit); c.textAlign = align; c.textBaseline = "middle"; c.fillStyle = fill; c.fillText(text, x, y, most);
}
/** Text auf bis zu rows Zeilen */
function wrap(c, text, most, size, rows = 2, font = "600 {0}px Barlow, sans-serif") {
  c.font = font.replace("{0}", size);
  const lines = [""];
  for (const word of text.split(" ")) { const next = (lines.at(-1) + " " + word).trim(); if (lines.at(-1) && c.measureText(next).width > most && lines.length < rows) lines.push(word); else lines[lines.length - 1] = next; }
  return lines;
}
/** Eine Briefmarke mit gezacktem Rand. face: wer darauf klebt */
function stamp(c, x, y, face, turn = .05) {
  c.save(); c.translate(x, y); c.rotate(turn);
  c.beginPath(); c.rect(-44, -50, 88, 100); c.strokeStyle = INK; c.lineWidth = 9; c.stroke();
  c.fillStyle = WHITE; c.fillRect(-44, -50, 88, 100); c.fillStyle = INK;
  for (let i = 0; i < 8; i++) for (const side of [-1, 1]) { c.beginPath(); c.arc(-38.500 + i * 11, side * 50, 3.2, 0, 7); c.arc(side * 44, -43.700 + i * 12.500, 3.2, 0, 7); c.fill(); }
  c.fillStyle = "#7fe0a8"; c.fillRect(-35, -41, 70, 82);
  icon(c, face, 0, 0, 66);
  c.restore();
}
/** Ein Gesicht mit allem, was darüber hängt */
const head = (c, mail, x, y, size) => { icon(c, FACE[mail.from], x, y, size); if (mail.wear) icon(c, WEAR[mail.wear], x, y, size); };
/** Eine Mail als Karte: oben links wer, oben rechts die Marke, in der Mitte was, rechts daneben das Anhängsel, unten der Betreff */
function card(c, mail, { marks, small, shift: { plan: { old, choir, look, boss } } }) {
  const { name, subject, hand } = dress(mail, { old, sing: Boolean(choir) }), x = -W / 2, y = -H / 2, tone = mail.gold ? ["#ffe98a", GOLD] : mail.from === "oma" ? ["#fffbe8", "#fdeec2"] : old ? ["#fdf3da", "#ecd7a6"] : [WHITE, "#ffe4e9"];
  const paper = grow => { c.beginPath(); if (mail.torn) { c.moveTo(x + 64, y - grow); c.arc(x + 46, y + 4, 19, 0, 2.2); c.arc(x + 22, y + 24, 21, -.3, 2.4); c.arc(x + 4, y + 50, 17, -.6, 1.7); } else c.moveTo(x + 18, y - grow); c.lineTo(-x - 18, y - grow); c.arcTo(-x + grow, y - grow, -x + grow, y + 18, 18); c.lineTo(-x + grow, -y - 18); c.arcTo(-x + grow, -y + grow, -x - 18, -y + grow, 18); c.lineTo(x + 18, -y + grow); c.arcTo(x - grow, -y + grow, x - grow, -y - 18, 18); if (!mail.torn) { c.lineTo(x - grow, y + 18); c.arcTo(x - grow, y - grow, x + 18, y - grow, 18); } c.closePath(); };
  paper(8); c.fillStyle = mail.gold ? "#fff3b0" : WHITE; c.fill();
  paper(2); c.fillStyle = INK; c.fill();
  paper(-3); c.fillStyle = tone[0]; c.fill(); c.save(); c.clip();
  c.fillStyle = tone[1]; c.fillRect(x, y, W, 100);
  if (hand) { c.strokeStyle = "#b9d0ee"; c.lineWidth = 2; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(x, y + 128 + i * 44); c.lineTo(-x, y + 128 + i * 44); c.stroke(); } }   // Omas Briefpapier
  if (old && boss && !choir) { c.fillStyle = "#5a3a22"; for (let i = 0; i < 14; i++) for (const side of [0, 1]) if ((mail.n >> (i + side * 3) % 17) & 1) c.fillRect(side ? -x - 20 : x + 8, y + 112 + i * 11, 11, 6); }   // Lochkarten
  c.restore();
  c.fillStyle = INK; c.fillRect(x + 3, y + 98, W - 6, 4);
  head(c, mail, x + 58, y + 51, 82);
  const room = mail.mark || marks ? 196 : 290, most = small ? 46 : 36, rows = wrap(c, name, room, most), wide = Math.max(...rows.map(row => c.measureText(row).width)), size = Math.max(28, Math.min(most, most * room / wide));
  rows.forEach((row, i) => line(c, row, x + 108, y + 52 + (i - (rows.length - 1) / 2) * size * 1.02, size, room, { align: "left" }));
  if (mail.mark) stamp(c, -x - 58, y + 60, FACE[mail.mark]);
  else if (marks && !mail.gold) { c.save(); c.translate(-x - 58, y + 58); c.setLineDash([9, 8]); c.strokeStyle = GREY; c.lineWidth = 4; c.strokeRect(-38, -42, 76, 84); c.restore(); }   // hier würde sie kleben
  const low = small ? 30 : 6, pull = mail.tail ? -46 : 0;
  c.fillStyle = mail.gold ? WHITE : old ? "#f5e3bd" : "#fff1dc"; c.beginPath(); c.arc(pull, low, small ? 100 : 86, 0, 7); c.fill();
  icon(c, MOTIF[mail.motif], pull, low, small ? 186 : 160, true);
  if (mail.tail) { c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(-x - 8, low - 66); c.quadraticCurveTo(-x - 30, low - 70, -x - 66, low - 44); c.stroke(); icon(c, TAIL[mail.tail], -x - 76, low + 8, 120, true, mail.tail === "to" ? 0 : .1); if (mail.tail === "to") icon(c, MOTIF[mail.link], -x - 86, low - 10, 62); }
  if (!small) write(c, subject, -y - 47, hand);
  if (mail.back) seal(c, "back", x + 58, 22, .62, -1.35);
  if (look === "stamps" && !mail.gold) seal(c, mail.hint, -10, -y - 50, .62, -.12);
  if (mail.copy) { c.save(); paper(-3); c.clip(); c.globalCompositeOperation = "saturation"; c.fillStyle = "#888"; c.fillRect(x, y, W, H); c.globalCompositeOperation = "source-over"; c.fillStyle = "#ffffff8c"; c.fillRect(x, y, W, H); c.fillStyle = "#9aa3a8"; for (let i = 0; i < 9; i++) { c.globalAlpha = .16 + (mail.n >> i & 1) * .16; c.fillRect(x, y + 16 + i * 40 + mail.n % (i + 7), W, 5); } c.restore(); }
}
/** Der Betreff: so groß es geht, notfalls auf zwei Zeilen */
function write(c, text, y, hand) {
  const font = hand ? "700 {0}px " + HAND : "600 {0}px Barlow, sans-serif", fill = hand ? "#1f4fc4" : INK, most = W - 30, rows = wrap(c, text, most, 44, 1, font), alone = most / c.measureText(rows[0]).width * 44;
  if (alone > 37) { line(c, text, 0, y, Math.min(46, alone), most, { font, fill }); return; }
  wrap(c, text, most, 37, 2, font).forEach((row, i) => line(c, row, 0, y + (i - .5) * 36, 37, most, { font, fill }));
}
/** Das Protokoll im Terminal nebenan, mit den Nummern, die auch echte Mailserver sagen: abgelehnt, angenommen, später noch mal */
const CODES = { [EAT]: "* 550 5.7.1", [PASS]: "* 250 2.0.0", [HOLD]: "* 451 4.7.1" };
/** Ein Stempel: gefressen, durchgelassen, abgelegt oder zurückgekommen */
function seal(c, to, x, y, size, turn) {
  const [color, text] = { [EAT]: ["#c41f3e", HAPS], [PASS]: ["#14803f", FREE], [HOLD]: ["#8a5200", ASIDE], back: ["#7a3fd0", RETOUR] }[to];
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(size, size); c.beginPath(); c.roundRect(-138, -44, 276, 88, 14); c.fillStyle = "#ffffffe8"; c.fill(); c.strokeStyle = color; c.lineWidth = 9; c.stroke(); line(c, text, 0, 3, 62, 250, { font: `{0}px ${SOLID}`, fill: color }); c.restore();
}
/** Was auf einem Zettel zu sehen ist: Motive, Marken und Schilder nebeneinander */
function parade(c, art, x, y, size, step) {
  for (const one of art) {
    if (one === "+") continue;
    if (one === "≠") { line(c, one, x - step / 2, y - 2, size * .75, 40, { fill: RED }); continue; }
    if (typeof one === "string") line(c, one, x, y, size, 60, { font: `{0}px ${SOLID}` });
    else { icon(c, one.on ? MARKS : one.sign ? TAIL.to : one, x, y, size); if (one.on) icon(c, one.on, x, y, size * .56); if (one.sign) icon(c, one.sign, x - size * .06, y - size * .15, size * .5); }
    x += step;
  }
}
/** Ein Zettel an der Wand: Nummer, Bild, Pfeil, Mund, Tür oder Ablage */
function pinned(c, name, i) {
  const { art, to } = note(name), many = art.filter(one => one !== "+" && one !== "≠").length, [size, step, x] = [[66, 0, -22], [48, 50, -52], [37, 34, -58]][many - 1];
  c.fillStyle = WHITE; c.beginPath(); c.roundRect(-80, -43, 160, 86, 8); c.lineWidth = 11; c.strokeStyle = WHITE; c.stroke(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); c.fill();
  if (to) { c.fillStyle = { [EAT]: "#ffd9df", [PASS]: "#d5f0e2", [HOLD]: "#ffeaa8" }[to]; c.beginPath(); c.roundRect(28, -40, 49, 80, 6); c.fill(); icon(c, target(to), 53, 2, 43); }
  parade(c, art, x, 4, size, step);
  c.beginPath(); c.arc(-72, -36, 18, 0, 7); c.fillStyle = GOLD; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); line(c, String(i + 1), -72, -35, 26, 30, { font: `{0}px ${SOLID}` });
}

/** Papierfetzen und Schriftzüge, die aufspringen und verschwinden */
class Fluff {
  bits = []; words = [];
  word(x, y, text, { size = 30, fill = CREAM, long = .8, rise = 46 } = {}) { this.words.push({ x, y, text, size, fill, long, rise, age: 0 }); if (this.words.length > 14) this.words.shift(); }
  burst(x, y, colors, many, fast = 260, up = 120) {
    many = Math.min(this.calm ? 4 : many, 240 - this.bits.length);
    for (let i = 0; i < many; i++) { const a = Math.random() * TURN, v = fast * (.3 + Math.random()); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, w: rand(5, 17), h: rand(4, 11), turn: a, spin: rand(-12, 12), color: colors[i % colors.length], age: 0, long: rand(.4, .9) }); }
  }
  draw(c, dt) {
    this.bits = this.bits.filter(one => (one.age += dt) < one.long);
    for (const one of this.bits) {
      one.vy += 900 * dt; one.x += one.vx * dt; one.y += one.vy * dt; one.turn += one.spin * dt;
      c.save(); c.translate(one.x, one.y); c.rotate(one.turn); c.globalAlpha = Math.min(1, (one.long - one.age) * 5); c.fillStyle = one.color; c.fillRect(-one.w / 2, -one.h / 2, one.w, one.h); c.restore();
    }
    this.words = this.words.filter(one => (one.age += dt) < one.long);
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    for (const one of this.words) {
      const part = one.age / one.long, pop = Math.min(1, one.age * 11), size = one.size * (1.5 - .5 * pop);
      if (!one.wide) { c.font = `100px ${SOLID}`; one.wide = c.measureText(one.text).width / 100; one.size = Math.min(one.size, (WIDE - 30) / one.wide); }
      const half = one.wide * one.size / 2 + 8, x = clamp(one.x, half, WIDE - half), y = one.y - one.rise * ease(part);
      c.globalAlpha = Math.min(1, (1 - part) * 4); c.font = `${size}px ${SOLID}`; c.strokeStyle = INK; c.lineWidth = Math.max(6, one.size * .24); c.fillStyle = one.fill; c.strokeText(one.text, x, y); c.fillText(one.text, x, y);
    }
    c.globalAlpha = 1;
  }
}

// --- Eine Schicht ---

export class Round {
  pull = [0, 0]; hold = null; flies = []; oops = null; balls = []; bulletin = null; keys = new Set(); undo = []; sprites = new Map(); cards = new Map(); faces = {};
  clock = 0; last = 0; shake = 0; punch = 0; lunge = 0; bite = 0; door = 0; spit = 0; heat = 0; spin = 0; belt = 0; sick = 0; glad = 0; bump = 0; badge = 0; sore = 0; ending = 0; share = 0; tick_at = 0; chatter = -9; shelf = 0; choir = 0; told = ""; slip = ""; hurry = false;

  constructor(stage, k, g) {
    Object.assign(this, { stage, k, g, calm: Boolean(g.calm?.matches), fluff: new Fluff() });
    this.fluff.calm = this.calm;
    this.shift = new Shift(k, { seed: g.seed ?? Math.floor(Math.random() * 1e9), help: g.help || 0, extra: Number(g.extra) || 0, sides: g.sides });
    const { plan: one } = this.shift;
    this.bar = bars(k);
    this.marks = [...one.plain, ...one.lure].some(text => text.includes("#"));   // Gibt es hier Marken, sieht man auch, wo eine fehlt
    this.canvas = el("canvas", { className: "belt-field", tabIndex: 0, role: "application", "aria-label": one.seats ? t("Das Band. Pfeil links und rechts: fressen oder durchlassen. Pfeil hoch: zur Seite legen. Leertaste: Zauber.") : t("Das Band. Pfeil links frisst, Pfeil rechts lässt durch. Leertaste: Zauber.") });
    this.ctx = this.canvas.getContext("2d");
    this.voice = el("p", { className: "belt-voice", role: "status" });
    const act = work => ({ click: event => { if (event.detail === 0) work(); } });   // für Bildschirmleser. Maus und Finger nimmt die Leinwand entgegen
    this.buttons = el("div", { className: "belt-voice" }, el("button", { type: "button", textContent: t("Fressen"), tabIndex: -1, on: act(() => this.decide(EAT)) }), el("button", { type: "button", textContent: t("Durchlassen"), tabIndex: -1, on: act(() => this.decide(PASS)) }), one.seats ? el("button", { type: "button", textContent: t("Zur Seite legen"), tabIndex: -1, on: act(() => this.decide(HOLD)) }) : null, one.spell ? el("button", { type: "button", textContent: one.spell, tabIndex: -1, on: act(() => this.cast()) }) : null);
    this.orders = this.pin_up();
    stage.append(this.canvas, this.voice, this.buttons, this.orders);
    this.done = new Promise(done => { this.finish = done; });
    g.fed?.(n => { const took = this.gone ? 0 : this.shift.feed(n); if (took) { this.sound("star", 3); this.loud(`+${took * GAIN} ${t("Sekunden")}`, { size: 44, fill: MINT, long: 1.3 }); } return took; });
    this.listen();
    this.fit();
    this.show();
    this.say("start");
    this.scenery();
    document.fonts?.load(`20px ${SOLID}`).then(() => document.fonts.load("600 20px Barlow")).then(() => { this.sprites.clear(); this.cards.clear(); this.snug(); }, () => {});   // was vorher gemalt wurde, hat noch die Ersatzschrift
    this.frame = requestAnimationFrame(now => this.tick(now));
  }
  close() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.undo.forEach(off => off());
    for (const one of [this.canvas, this.voice, this.buttons, this.orders]) one.remove();
    this.canvas.width = this.canvas.height = 0;   // gibt den Speicher sofort her
    this.sprites.clear(); this.cards.clear();
    this.finish({ won: false, score: this.shift.score, stars: 0, spare: 0 });
  }
  on(node, name, handler) { node.addEventListener(name, handler); this.undo.push(() => node.removeEventListener(name, handler)); }
  /** Ein Klang, wenn es ihn gibt */
  sound(name, ...rest) { this.g.noise?.[name]?.(...rest); }
  say(kind, sure = false) { if (!sure && this.clock - this.chatter < 5) return; this.chatter = this.clock; this.g.say?.(quip(SAYINGS[kind])); }
  word(...all) { this.fluff.word(...all); }
  /** Alles Laute steht in einer Zeile über dem Betreff, denn der entscheidet nie. Gesicht, Marke und Motiv bleiben frei. */
  loud(text, { size = 44, fill = GOLD, long = 1 } = {}) { const { words } = this.fluff; this.fluff.words = words.filter(one => !one.lane); this.word(300, this.bulletin ? 568 : 536, text, { size, fill, long, rise: 8 }); this.fluff.words.at(-1).lane = true; }

  /** Der Aushang vor der Schicht: Was heute gilt. Das Band läuft erst, wenn jemand auf den Knopf drückt. */
  pin_up() {
    const { shift: { plan: one } } = this, pic = (shapes, label) => { const node = drawing(shapes.on ? MARKS : shapes.sign ? TAIL.to : shapes), inner = shapes.on || shapes.sign; if (inner) { const face = drawing(inner); for (const [name, value] of Object.entries(shapes.on ? { x: 23, y: 22, width: 54, height: 56 } : { x: 18, y: 8, width: 54, height: 54 })) face.setAttribute(name, value); node.append(face); } if (label) { node.setAttribute("role", "img"); node.setAttribute("aria-label", label); node.removeAttribute("aria-hidden"); } return node; };
    const seen = [...new Set([...one.first, ...one.plain, ...one.lure].map(text => text.match(/^\w+/)[0]))].filter(motif => !one.notes.some(name => NOTES[name][2] === "motif" && NOTES[name][1]({ motif }))), goal = to => pic(target(to), { [EAT]: t("fressen"), [PASS]: t("durchlassen"), [HOLD]: t("zur Seite legen") }[to]);
    const row = (to, list) => el("p", { className: `belt-row belt-${to}` }, ...list.slice(0, 5).map(shapes => pic(shapes)), el("span", { "aria-hidden": "true", textContent: "→" }), goal(to));
    const base = [row(EAT, seen.filter(motif => SPAM.includes(motif)).map(motif => MOTIF[motif])), row(PASS, [...this.k > 1 ? [FACE.oma] : [], ...seen.filter(motif => !SPAM.includes(motif) && (motif !== "sock" || this.k < 2)).map(motif => MOTIF[motif])])];
    const go = el("button", { type: "button", className: "belt-go", textContent: t("Schicht beginnt"), on: { click: () => this.begin() } });
    return el("section", { className: "belt-orders", "aria-label": t("Dienstanweisung") }, el("div", { className: "belt-sheet" }, el("h3", { textContent: t("Dienstanweisung") }), el("div", { className: "belt-base" }, ...base),
      one.notes.length ? el("ol", {}, ...one.notes.map((name, i) => { const { text, joke, art, to } = note(name); return el("li", { className: `belt-${to}` }, el("i", { textContent: i + 1 }), el("span", { className: "belt-art" }, ...art.map(shapes => typeof shapes === "string" ? el("em", { textContent: shapes }) : pic(shapes)), el("em", { textContent: "→" }), goal(to)), el("b", { textContent: text }), el("small", { textContent: joke })); })) : null,
      one.notes.length > 1 ? el("p", { className: "belt-rule", textContent: t("Streiten sich zwei, gilt die höhere Nummer.") }) : null,
      one.round === 10 ? el("p", { className: "belt-rule", textContent: t("Ab heute sind nur noch zwei Beschwerden frei.") }) : null,
      one.seats ? el("p", { className: "belt-rule", textContent: t("Unsicher? Nach oben in die Ablage.") }) : null, go));
  }
  begin() {
    if (this.shift.state !== "ready" || this.g.paused?.()) return;
    this.shift.begin();
    this.orders.classList.add("belt-off");
    setTimeout(() => { this.orders.hidden = true; }, 220);
    this.sound("slam"); this.sound("alarm");
    this.canvas.focus({ preventScroll: true });
    this.speak();
  }

  // --- Bedienung ---

  listen() {
    const { canvas } = this, spot = event => { const box = canvas.getBoundingClientRect(); return [((event.clientX - box.left) * canvas.width / box.width / this.scale) - this.left, ((event.clientY - box.top) * canvas.height / box.height / this.scale) - this.up]; };
    this.on(canvas, "pointerdown", event => {
      if (event.button || this.hold || this.g.paused?.()) return;   // ein zweiter Finger verstellt nichts
      const [x, y] = spot(event);
      canvas.setPointerCapture?.(event.pointerId); canvas.focus({ preventScroll: true });
      this.hold = { id: event.pointerId, x, y, at: event.timeStamp, now: [x, y], trail: [[event.timeStamp, x]], far: 0, spent: false };
    });
    this.on(canvas, "pointermove", event => {
      const { hold } = this;
      if (!hold || hold.id !== event.pointerId) return;
      hold.now = spot(event); hold.trail.push([event.timeStamp, hold.now[0]]);
      if (hold.trail.length > 6) hold.trail.shift();
      const dx = hold.now[0] - hold.x;
      hold.far = Math.max(hold.far, Math.abs(dx), Math.abs(hold.now[1] - hold.y));
      const to = this.aim(dx, hold.now[1] - hold.y, FAR);
      if (!hold.spent && to) { hold.spent = true; this.decide(to); }
    });
    this.on(canvas, "pointerup", event => {
      const { hold } = this;
      if (!hold || hold.id !== event.pointerId) return;
      this.hold = null;
      if (hold.spent) return;
      const [x, y] = spot(event), dx = x - hold.x, [since, from] = hold.trail[0], speed = (x - from) / Math.max(8, event.timeStamp - since);
      if (hold.far < 14) return this.tap(x, y);
      const to = this.aim(dx, y - hold.y, Math.abs(speed) > FLICK && Math.sign(speed) === Math.sign(dx) ? 18 : SWIPE);
      if (to) this.decide(to);
    });
    this.on(canvas, "pointercancel", event => { if (this.hold?.id === event.pointerId) this.hold = null; });
    const born = performance.now();
    this.on(globalThis, "keydown", event => {
      const { key } = event, held = event.repeat || this.keys.has(key);
      if (event.ctrlKey || event.metaKey || event.altKey || event.target?.closest?.("input, textarea, select, a, dialog") || this.g.paused?.()) return;
      const go = this.shift.state === "ready", act = go ? [" ", "Enter"].includes(key) && (() => this.begin()) : { ArrowLeft: () => this.decide(this.side(-1)), ArrowRight: () => this.decide(this.side(1)), ArrowUp: () => this.decide(HOLD), " ": () => this.cast(), Enter: () => this.cast() }[key];
      if (!act) return;
      event.preventDefault();
      this.keys.add(key);
      if (!held && performance.now() - born > 260) act();   // die Taste, die eben noch die Karte geschlossen hat, zählt nicht
    });
    this.on(globalThis, "keyup", event => this.keys.delete(event.key));
    this.on(globalThis, "blur", () => { this.keys.clear(); this.hold = null; this.away = true; });
    for (const kind of ["focus", "pointerdown", "keydown"]) this.on(globalThis, kind, () => this.back(), true);
    if (this.g.signal) this.on(this.g.signal, "abort", () => this.close());
  }
  /** Was auf dieser Seite sitzt. Nach einem Seitenwechsel ist es andersherum. */
  side(dx) { return dx < 0 === !this.shift.flipped ? EAT : PASS; }
  /** Wohin ein Wisch zeigt, wenn er weit genug ist */
  aim(dx, dy, least) { return this.shift.plan.seats && -dy > Math.max(SWIPE, Math.abs(dx) * 1.2) ? HOLD : Math.abs(dx) > least ? this.side(dx) : ""; }
  /** Wo Mund, Klappe und Ablage gerade sind */
  spot(to) { const [x, y] = { [EAT]: MOUTH, [PASS]: SLOT, [HOLD]: TRAY }[to]; return [this.shift.flipped && to !== HOLD ? WIDE - x : x, y]; }
  tap(x, y) {
    if (Math.hypot(x - BADGE[0], y - BADGE[1]) < 66 && this.shift.plan.spell) this.cast();
    else if (y > 560) this.decide(this.side(x - WIDE / 2));
    else if (this.shift.plan.seats && x > 508 && y > 210 && y < 430) this.decide(HOLD);
  }
  /** Das Fenster hat wieder die Aufmerksamkeit */
  back() { this.away = false; }
  get foe() { const { at, round } = this.shift.plan; return !round && this.g.foe || foe(LEVEL + at); }
  decide(to) {
    const { bulletin, shift } = this;
    if (shift.state !== "play" || this.g.paused?.()) return;
    if (bulletin && shift.pause > 0) { if (bulletin.age > READ) { shift.skip(); bulletin.age = Math.max(bulletin.age, NEWS - .15); } return; }
    if (shift.decide(to)) this.heard(shift.step(0));
  }
  cast() {
    if (this.g.paused?.() || !this.shift.cast()) return;
    this.sound("letter", true);
    const { spell } = this.shift.plan, effect = { SEARCH: [t("Vier Mails umkringelt"), t("Sechs Mails umkringelt"), t("Acht Mails umkringelt")], EXPUNGE: [t("Drei Mails weggeräumt"), t("Vier Mails weggeräumt"), t("Fünf Mails weggeräumt")], IDLE: [t("Uhr steht sechs Sekunden"), t("Uhr steht neun Sekunden"), t("Uhr steht zwölf Sekunden")] }[spell];
    this.ask(this.g.spell(spell, effect), strength => this.shift.release(strength));
  }
  /** Fragt den Rahmen (Minispiel, letzter Schlag) und spielt mit der Antwort weiter */
  async ask(question, answer) {
    const strength = await question;
    if (this.gone || !this.shift.waiting) return;
    answer(strength ?? 0);
    this.canvas.focus({ preventScroll: true });
  }

  // --- Was der Rahmen anzeigt ---

  show() {
    const { shift } = this, count = Math.ceil(shift.time * (1 - this.share)), paid = Math.round(shift.rest * this.share), said = [count, shift.score + paid, shift.left].join();
    if (said === this.told) return;
    this.told = said;
    const [[name, shapes]] = aimsOf(shift.plan);
    this.g.show?.({ count, score: shift.score + paid, aims: [[name, shift.plan.boss ? this.foe : shapes, shift.left]], bar: this.bar });
    const hurry = shift.state === "play" && (shift.time < 9 || shift.gain > 3);
    if (hurry !== this.hurry) this.g.hurry?.(this.hurry = hurry);
    if (hurry && !this.late && shift.time < 9) { this.late = true; this.say("late", true); }
    this.g.mood?.(shift.heat);
  }
  speak() {
    const { shift } = this, { front } = shift;
    if (!front || shift.state !== "play") return;
    this.voice.textContent = this.slip + (front.back ? `${RETOUR}. ` : "") + describe(front, this.marks) + (shift.plan.choir || shift.plan.look ? "" : `. ${dress(front, shift.plan).subject}`);
    this.slip = "";
  }

  // --- Was die Regeln melden ---

  heard(events) { for (const { kind, ...one } of events) this[`on_${kind}`]?.(one); }
  /** Die Karte fliegt los. Was gerade am Finger hängt, fliegt von dort */
  launch(mail, to, good) {
    const [x, y] = this.pull, { heat } = this.shift;
    this.flies.push({ mail, to, good, x: HOME[0] + x, y: HOME[1] + y, turn: x * .0011, age: 0, long: (this.calm ? .1 : .17) - heat * .05, streak: this.shift.streak });
    this.pull = [0, 0];
    if (this.hold) this.hold.spent = true;
    if (to === EAT) this.lunge = 1; else if (to === PASS) this.door = 1; else this.shelf = 1;
    this.sound("whoosh");
    this.speak();
  }
  on_right({ mail, to, points, early, times }) {
    this.launch(mail, to, true);
    const [x, y] = to === HOLD ? [520, 250] : [this.spot(to)[0], 690];   // über Mund und Klappe, nicht über der nächsten Mail
    this.word(x, y, `+${number.format(points)}`, { size: 30 + this.shift.gain * 5, fill: times > 1 || to === HOLD ? GOLD : to === EAT ? "#ffd0d8" : MINT, long: .7 });
    this.badge = 1;
    if (mail.gold) { this.loud(t("Echter Spam!"), { size: 44, long: 1.3 }); this.sound("cash"); this.fluff.burst(...HOME, [GOLD, WHITE], 40, 420); }
    if (this.shift.plan.boss) this.balls.push({ x, y: 600, age: 0, big: early });
  }
  on_gain({ gain }) {
    const text = HEATS[gain - 2];
    this.loud(`${text} ×${gain}`, { size: 46 + gain * 5, fill: [GOLD, "#ff9a5a", PINK, MINT][gain - 2], long: 1.1 });
    this.sound("star", gain); if (gain > 3) this.sound("cheer", gain);
    this.shake = .5 + gain * .1; this.punch = 1; this.glad = 1;
    this.fluff.burst(...BADGE, [GOLD, PINK, MINT, WHITE], 12 + gain * 8, 460, 240);
    this.say("gain");
  }
  on_back() { this.sound("letter"); this.say("back"); }
  on_mercy() { this.word(HOME[0], HOME[1] - 40, t("Fehler vergeben!"), { size: 48, fill: MINT, long: 1.4, rise: 50 }); this.sound("star", 2); this.glad = 1; this.fluff.burst(...HOME, [MINT, WHITE], 30, 380); }
  on_wrong({ mail, to }) { this.launch(mail, to, false); }
  on_ready() { this.sound("born"); if (!this.fluff.words.some(one => one.lane)) this.loud(t("Zauber bereit!"), { size: 36, fill: MINT, long: 1.2 }); }
  on_spurt() { this.loud(t("Schlussspurt! Alles ×2"), { size: 46, fill: PINK, long: 1.4 }); this.sound("star", 2); }
  on_cast({ spell, swept }) {
    this.sound("magic"); this.say(spell, true); this.glad = .6;
    if (spell === "IDLE") this.loud(t("Die Uhr steht!"), { size: 46, fill: "#9cd8ff" });
    swept.forEach((mail, i) => this.flies.push({ mail, to: mail.way, good: true, x: HOME[0] + i * 5, y: HOME[1] - i * 7, turn: rand(-.12, .12), age: this.calm ? 0 : -.1 - i * .13, long: .2, streak: this.shift.streak + i }));
    if (swept.length) { this.loud(t("Aufgeräumt! {0} Mails", swept.length), { size: 46, fill: MINT }); this.shake = .8; }
  }
  /** Zur Seite gelegt, weil man nicht sicher war */
  on_park({ mail }) { this.launch(mail, HOLD, true); this.say("park"); }
  on_full() { this.shelf = 1; this.shake = .4; this.sound("refuse"); this.loud(t("Ablage voll!"), { size: 42, fill: PINK, long: .8 }); }
  /** Der Chor setzt ein: Überall steht dasselbe Wort */
  on_choir() { this.sound("chant"); this.choir = this.calm ? .9 : 1.7; }
  on_news({ slot, note: name }) {
    this.bulletin = { slot, name, age: 0 }; this.sound("gong"); this.fluff.words = this.fluff.words.filter(one => !one.lane); this.say(slot < 0 ? name : "news", slot < 0);
    if (name === "flip") { this.backdrop = null; this.hold = null; }
    this.voice.textContent = `${slot < 0 ? t("Durchsage") : t("Eilmeldung")}: ${note(name).text}`;
  }
  on_redial() { this.sound("dial"); this.loud(t("Besetzt! Noch mal von vorn"), { size: 34, fill: PINK }); }
  on_down() { this.sound("alarm"); this.shake = 1; this.ask(new Promise(done => setTimeout(done, 250)).then(() => this.gone ? 0 : this.g.finale({ sure: Boolean(this.shift.risen), level: LEVEL + this.shift.plan.at })), strength => this.shift.finish(strength)); }
  on_up() { this.g.shout?.(t("Steht wieder auf!"), PINK); this.shake = 1; }
  on_won() {
    this.ending = 1.5; this.say("won", true); this.glad = 9;
    this.sound("cheer", 4); this.sound("star", 4);
    this.word(300, 330, t("Feierabend!"), { size: 78, fill: GOLD, long: 1.6, rise: 30 });
    this.rain = this.calm ? 0 : 7;
  }
  on_lost({ by }) { this.ending = 1.1; this.sick = 9; this.say("lost", true); this.word(300, 330, by === "time" ? t("Schicht vorbei!") : by === "letters" ? t("Zu viele Beschwerden!") : t("Zu viel Spam durch!"), { size: 46, fill: PINK, long: 1.3, rise: 10 }); }
  /** Die Karte ist angekommen: im Mund, in der Klappe, oder sie hätte da nie hingedurft */
  landed({ mail, to, good, streak }) {
    const at = this.spot(to), colors = [WHITE, ...MOTIF[mail.motif].map(([, fill]) => fill).filter(Boolean)], { heat, gain } = this.shift;
    this.punch = Math.max(this.punch, .3 + heat * .4);
    this.g.log?.(`${CODES[to]} "${dress(mail, this.shift.plan).subject}"${good ? "" : " [OOPS]"}`, good ? "good" : "");
    if (to === EAT) {
      this.sound("chomp", streak, heat);
      this.bite = 1; this.shake = Math.max(this.shake, .22 + heat * .4);
      this.fluff.burst(at[0] + 18, at[1] - 18, colors, 9 + gain * 5, 300 + heat * 200);
    } else if (to === HOLD) {
      this.sound("slam", .5); this.shelf = 1; this.fluff.burst(at[0], at[1] - 20, [WHITE, GOLD], 6, 160);
    } else {
      this.sound("flap", streak);
      this.shake = Math.max(this.shake, .12 + heat * .2);
      this.fluff.burst(at[0], at[1] - 40, [MINT, WHITE], 4 + gain * 2, 200);
    }
    if (good) return;
    this.oops = { mail, to, age: 0 }; this.slip = `${because(mail)} `;   // liest der Bildschirmleser vor der nächsten Mail
    this.shake = .9;
    const { shift } = this;
    if (shift.plan.boss) { this.sound(to === EAT ? "sob" : "queasy"); this.sound("growl"); this.sick = .8; this.loud(t("Er lacht! Fehler {0}/{1}", shift.complaints, shift.letters), { size: 40, fill: PINK }); }
    else if (to === EAT || mail.way === HOLD) { this.sound("sob"); this.sick = .8; this.loud(t("Beschwerde {0}/{1}", shift.complaints, shift.letters), { size: 40, fill: PINK }); this.say(mail.from === "oma" ? "oma" : "letter", true); }
    else { this.sound("queasy"); this.sick = 1; this.loud(t("Durchgerutscht! −2,5 s"), { size: 38, fill: "#c6e84a" }); this.say("spam", true); }
  }

  // --- Ablauf ---

  tick(now) {
    if (this.gone) return;
    this.frame = requestAnimationFrame(later => this.tick(later));
    const dt = Math.min(.05, (now - this.last) / 1000 || 0), { shift } = this;
    this.last = now;
    if (this.stage.clientWidth !== this.wide || this.stage.clientHeight !== this.tall) this.fit();
    if ((this.g.paused?.() || this.away) && this.painted) { this.held = true; return; }
    if (this.held) { this.held = false; shift.pause = Math.max(shift.pause, .5); }   // eine Atempause, bis man wieder im Bild ist
    this.painted = true;
    this.clock += dt;
    const row = shift.row;
    this.heard(shift.step(dt));
    if (row !== shift.row) this.speak();
    this.fade(dt);
    if (this.ending && (this.ending -= dt) <= 0) { this.ending = 0; this.over(); }
    this.draw(dt);
    this.show();
  }
  fade(dt) {
    const { shift, hold } = this, less = (name, by) => { this[name] = Math.max(0, this[name] - dt * by); };
    less("shake", 3.4); less("punch", 6); less("lunge", 4.5); less("bite", 4.2); less("door", 4); less("spit", 4); less("sick", 1); less("glad", 1); less("bump", 6); less("badge", 5); less("sore", 4); less("shelf", 4); less("choir", 1);
    this.heat += (shift.heat - this.heat) * Math.min(1, dt * 5);
    this.spin += dt * (.1 + this.heat * .7);
    const moving = shift.state === "play" && !shift.waiting && shift.pause <= 0;
    this.belt += dt * (moving ? shift.wait > 0 ? 5 : .35 + this.heat : 0);
    if (hold && !hold.spent) this.pull = [clamp(hold.now[0] - hold.x, -190, 190), clamp(hold.now[1] - hold.y, shift.plan.seats ? -190 : -70, 70) * .5]; else this.pull = this.pull.map(n => n * Math.max(0, 1 - dt * 16));
    for (const one of this.flies) if ((one.age += dt) >= one.long) this.landed(one);
    this.flies = this.flies.filter(one => one.age < one.long);
    if (this.oops && (this.oops.age += dt) > .95) this.oops = null;
    for (const one of this.balls) if ((one.age += dt) >= .24) { this.sore = 1; this.sound("boom", one.big ? .5 : .3); this.word(300 + rand(-40, 40), 100, one.big ? t("Früh! −{0}", 2) : "−1", { size: one.big ? 44 : 32, fill: one.big ? GOLD : CREAM, long: .7 }); this.fluff.burst(300, 90, [CREAM, GOLD], one.big ? 20 : 8, 300); }
    this.balls = this.balls.filter(one => one.age < .24);
    if (this.bulletin && (this.bulletin.age += dt) > NEWS + .1) this.bulletin = null;
    if (this.rain && Math.random() < dt * 9) { this.rain--; this.fluff.burst(rand(60, 540), rand(120, 480), [GOLD, PINK, MINT, "#9cc0ff"], 22, 380); this.sound("ping", 12 - this.rain); }
    if (shift.state === "play" && shift.time < 5.5 && Math.ceil(shift.time) !== this.tick_at) { this.tick_at = Math.ceil(shift.time); this.sound("tick"); this.bump = 1; }
    if (shift.plan.seats && shift.seats && shift.state === "play" && shift.age > DOUBT && shift.front && this.nudged !== shift.front.id) {   // wer lange zögert, vergisst gern, dass es die Ablage gibt
      this.nudged = shift.front.id;
      this.shelf = 1;
      if (!this.hinted && shift.front.way !== HOLD) { this.hinted = true; this.say("unsure", true); }
    }
    if (shift.state === "play" && shift.open === 6 && !this.few) { this.few = true; this.say("few"); }
    if (shift.state === "won" && this.ending) this.share = clamp(1.35 - this.ending);   // die übrigen Sekunden werden zu Kalorien
  }
  async over() {
    const { shift } = this;
    if (shift.state === "lost") {
      this.sound("lose");
      const more = await (this.g.more?.(t("Sekunden"), this.why(), this.hope()) ?? 0);
      if (this.gone) return;
      if (more > 0 && shift.more(more)) { this.sick = 0; this.keys.clear(); this.canvas.focus({ preventScroll: true }); return; }
    }
    const won = shift.state === "won", score = shift.score + (won ? shift.rest : 0), [two, three] = this.bar;
    this.finish({ won, score, stars: won ? score >= three ? 3 : score >= two ? 2 : 1 : 0, spare: won ? Math.min(9, Math.floor(shift.time / 3)) : 0, ...won ? { paper: paper(shift), ...this.reply() } : { why: this.why() } });
  }
  /** Oma schreibt zurück. Beim Tagesgericht nicht, das ist für alle gleich */
  reply() {
    const { g, k, shift } = this, i = shift.dear && (g.seed ?? null) === null ? answer(k, n => g.album?.has?.(n)) : -1;
    return i < 0 ? {} : { found: [FIRST + i], post: { i, text: LETTERS[i], face: FACE.oma } };
  }
  /** Was ein Nachschlag ändert, siehe Shift.more() */
  hope() {
    const { shift } = this;
    return shift.complaints > shift.letters ? t("Wer nachlegt, lässt eine Beschwerde im Schredder verschwinden.") : shift.missed > shift.spare ? t("Wer nachlegt, holt eine Spammail zurück.") : "";
  }
  /** Woran es lag, und was man ändern kann */
  why() {
    const { shift } = this, [worst, often = 0] = Object.entries(shift.why).sort((a, b) => b[1] - a[1])[0] || [], rule = shift.notes.find(name => name === worst);
    if (shift.time <= 0) return t("Die Zeit war um. Nicht lesen, nur schauen: Das Bild in der Mitte sagt fast alles.");
    if (rule && often > 1) return t("Meistens lag es an diesem Zettel: „{0}“.", note(rule).text);
    if (worst === "oma") return often > 1 ? t("Oma wurde gefressen. Mehrmals. Sie klebt Marken, schreibt mit der Hand und schreit.") : t("Oma wurde gefressen. Sie klebt Marken, schreibt mit der Hand und schreit.");
    if (shift.complaints > shift.letters) return t("Zu viel echte Post gefressen. Im Zweifel erst schauen, wer schreibt.");
    return t("Zu viel Spam ist durchgerutscht. Höchstens {0} dürfen es sein.", shift.spare);
  }

  // --- Zeichnen ---

  fit() {
    this.wide = this.stage.clientWidth; this.tall = this.stage.clientHeight;
    const { canvas, wide, tall } = this, sharp = Math.min(2.5, devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(wide * sharp)); canvas.height = Math.max(1, Math.round(tall * sharp));
    this.scale = Math.min(canvas.width / WIDE, canvas.height / HIGH) || 1;
    this.left = (canvas.width / this.scale - WIDE) / 2; this.up = (canvas.height / this.scale - HIGH) / 2;
    this.small = wide > 0 && wide < 290;   // quer am Handy: ohne Betreff, dafür alles andere größer
    this.sprites.clear(); this.cards.clear();
    this.backdrop = null; this.painted = false;
    this.snug();
  }
  /** Der Aushang muss auf jede Bühne passen, in jeder Sprache: Erst fallen die Witze weg, dann Überschrift und Kleingedrucktes */
  snug() {
    const sheet = this.orders.firstChild, steps = ["belt-tight", "belt-tighter"];
    sheet.classList.remove(...steps);
    for (const step of steps) if (sheet.scrollHeight > sheet.clientHeight + 1) sheet.classList.add(step);
  }
  /** Das Haus auf der Stadtkarte, vor dem das Level liegt */
  async scenery() {
    const { name } = this.shift.plan;
    if (SPOT[name]) return;   // steht nicht auf der Stadtkarte, siehe room()
    const [, , x, y] = WORLD.places[PLACE[name] ?? 0], frame = graft(svg("svg", { width: 1200, height: 430, viewBox: `${x - 230} ${y - 74} 460 165`, "stroke-linejoin": "round", "stroke-linecap": "round", "font-family": "Arial Rounded MT Bold, Arial, sans-serif", "font-weight": 700 }), WORLD.draw());
    for (const name of frame.querySelectorAll(".fine, .region")) name.remove();   // Ortsnamen gehören auf die Karte, hier schneidet der Tisch sie durch
    const url = URL.createObjectURL(new Blob([new globalThis.XMLSerializer().serializeToString(frame)], { type: "image/svg+xml" })), image = new Image();
    try { image.src = url; await image.decode(); this.view = image; this.backdrop = null; } catch (error) { console.error(error); } finally { URL.revokeObjectURL(url); }   // ohne Bild geht es auch
  }
  /** key -> einmal gemalt, dann gestempelt */
  drawn(key, wide, high, draw) { if (!this.sprites.has(key)) this.sprites.set(key, canvas2(wide, high, this.scale, draw)); return this.sprites.get(key); }
  face(mail) {
    if (!this.cards.has(mail.id)) { if (this.cards.size > 11) this.cards.delete(this.cards.keys().next().value); this.cards.set(mail.id, canvas2(W / 2 + 14, H / 2 + 14, this.scale, c => card(c, mail, this))); }
    return this.cards.get(mail.id);
  }
  put({ image, wide, high }, x, y, turn = 0, sx = 1, sy = sx) { const { ctx } = this; ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn); if (sx !== 1 || sy !== 1) ctx.scale(sx, sy); ctx.drawImage(image, -wide, -high, wide * 2, high * 2); ctx.restore(); }
  /** Alles, was sich nicht bewegt */
  room() {
    const back = el("canvas", { width: this.canvas.width, height: this.canvas.height }), c = back.getContext("2d"), { left, up } = this;
    c.scale(this.scale, this.scale); c.translate(left, up); c.lineJoin = c.lineCap = "round";
    c.fillStyle = "#ffd79a"; c.fillRect(-left, -up, WIDE + left * 2, HIGH + up * 2);
    const { plan: { name, old }, flipped } = this.shift;
    if (this.view) c.drawImage(this.view, 0, 0, WIDE, 215);
    else if (SPOT[name]) {
      c.fillStyle = "#f3d9a4"; c.fillRect(-left, -up, WIDE + left * 2, 215 + up); c.fillStyle = "#ecca8c"; for (let i = -1; i < 9; i++) c.fillRect(i * 80, -up, 40, 215 + up);   // Tapete
      icon(c, SPOT[name], 300, 100, 190, true);
    }
    if (old) { c.globalAlpha = .2; c.fillStyle = "#b8772a"; c.fillRect(-left, -up, WIDE + left * 2, 215 + up); c.globalAlpha = 1; }   // vergilbt
    const wood = c.createLinearGradient(0, 200, 0, 590); wood.addColorStop(0, "#d99a55"); wood.addColorStop(1, "#efbd7c"); c.fillStyle = wood; c.fillRect(-left, 200, WIDE + left * 2, 400);
    c.strokeStyle = "#b87a3c"; c.lineWidth = 3; for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(300 + (i - 3) * 86, 202); c.lineTo(300 + (i - 3) * 116, 600); c.stroke(); }
    c.fillStyle = INK; c.fillRect(-left, 197, WIDE + left * 2, 6);
    c.fillStyle = "#f7dcae"; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.roundRect(62, 222, 476, 346, 30); c.fill(); c.stroke();   // das Schneidebrett
    c.strokeStyle = "#e0b87c"; c.lineWidth = 4; c.beginPath(); for (const [a, b, d, e] of [[90, 300, 150, 270], [84, 480, 120, 530], [500, 280, 520, 340], [470, 540, 516, 500], [96, 400, 84, 440]]) { c.moveTo(a, b); c.lineTo(d, e); } c.stroke();
    for (const [x, w, color] of [[-left, 300 + left, flipped ? "#8fd9ae" : "#ff9db0"], [300, 300 + left, flipped ? "#ff9db0" : "#8fd9ae"]]) { c.fillStyle = color; c.fillRect(x, 596, w, HIGH - 596 + up); }
    c.fillStyle = INK; c.fillRect(-left, 590, WIDE + left * 2, 6); c.fillRect(297, 596, 6, HIGH + up - 596);
    c.globalAlpha = .16; c.strokeStyle = WHITE; c.lineWidth = 12; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(20 + i * 58, 800 + up); c.lineTo(110 + i * 58, 598); c.moveTo(580 - i * 58, 800 + up); c.lineTo(490 - i * 58, 598); c.stroke(); } c.globalAlpha = 1;
    return back;
  }
  draw(dt) {
    const { ctx: c, scale, shift, calm, heat } = this, jolt = calm ? 0 : this.shake * 13, zoom = 1 + (calm ? 0 : this.punch * .018);
    this.backdrop ||= this.room();
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    c.drawImage(this.backdrop, 0, 0);
    c.setTransform(scale * zoom, 0, 0, scale * zoom, this.left * scale - WIDE * scale * (zoom - 1) / 2 + rand(-.5, .5) * jolt * scale, this.up * scale - HIGH * scale * (zoom - 1) / 2 + rand(-.5, .5) * jolt * scale);
    if (heat > .1) this.rays();
    this.conveyor();
    if (shift.plan.boss) this.boss();
    shift.notes.forEach((name, i) => {
      if (this.bulletin?.slot === i) return;
      if (this.oops?.mail.note === name) { const [x, y] = PINS[i]; c.save(); c.translate(x, y); c.rotate(i % 2 ? .035 : -.035); c.beginPath(); c.roundRect(-98, -61, 196, 122, 22); c.fillStyle = GOLD; c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke(); c.restore(); }   // nach einem Fehler leuchtet der Zettel, der gegolten hätte
      this.put(this.drawn("note" + name + i, 104, 66, x => pinned(x, name, i)), ...PINS[i], i % 2 ? .035 : -.035);
    });
    if (shift.notes.includes("void")) this.put(this.drawn("struck", 104, 66, x => { x.strokeStyle = WHITE; x.lineWidth = 19; x.beginPath(); x.moveTo(-74, -34); x.lineTo(74, 34); x.moveTo(74, -34); x.lineTo(-74, 34); x.stroke(); x.strokeStyle = RED; x.lineWidth = 11; x.stroke(); }), ...PINS[0], -.035);
    this.pile();
    if (shift.plan.seats) this.tray();
    for (let i = Math.min(3, shift.belt.length - 1); i >= 0; i--) this.lie(shift.belt[i], i);
    this.panels();
    this.clockwork();
    for (const one of this.flies) this.fly(one);
    if (this.oops) this.blame();
    for (const { x, y, age, big } of this.balls) { const part = age / .24; c.beginPath(); c.arc(x + (300 - x) * part, y + (90 - y) * part - Math.sin(part * 3.1) * 60, big ? 26 : 17, 0, 7); c.fillStyle = big ? GOLD : CREAM; c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke(); }
    if (this.choir > 0) this.sing();
    if (this.bulletin) this.headline();
    this.fluff.draw(c, dt);
  }
  /** Im Akkord strahlt es hinter dem Brett */
  rays() {
    const { ctx: c, heat, spin } = this, sun = this.drawn("rays", 420, 420, x => { for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 418, i * TURN / 16, (i + .5) * TURN / 16); x.fillStyle = i % 2 ? "#fff6c4" : GOLD; x.fill(); } });
    c.save(); c.beginPath(); c.rect(-this.left, 203, WIDE + this.left * 2, 387); c.clip(); c.globalAlpha = Math.min(.85, heat * 1.1);
    this.put(sun, HOME[0], HOME[1], this.calm ? 0 : spin);
    c.restore(); c.globalAlpha = 1;
  }
  conveyor() {
    const { ctx: c } = this, top = 118, low = 224, half = y => 26 + (y - top) / (low - top) * 74;
    c.beginPath(); c.moveTo(300 - half(top) - 9, top); c.lineTo(300 + half(top) + 9, top); c.lineTo(300 + half(low) + 16, low); c.lineTo(300 - half(low) - 16, low); c.closePath(); c.fillStyle = STEEL; c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
    c.beginPath(); c.moveTo(300 - half(top), top + 2); c.lineTo(300 + half(top), top + 2); c.lineTo(300 + half(low), low); c.lineTo(300 - half(low), low); c.closePath(); c.fillStyle = COAL; c.fill();
    c.strokeStyle = "#7d8399"; c.lineCap = "butt";
    for (let i = 0; i < 7; i++) { const part = ((i + this.belt * 2) % 7 / 7) ** 1.7, y = top + 3 + part * (low - top - 4); c.lineWidth = 2 + part * 6; c.beginPath(); c.moveTo(300 - half(y), y); c.lineTo(300 + half(y), y); c.stroke(); }
    c.lineCap = "round";
  }
  /** Rechts am Band: wie viele Mails noch kommen */
  pile() {
    const { ctx: c, shift } = this;
    if (shift.plan.boss) return;
    c.save(); c.translate(514, shift.notes.length > 1 ? 150 : 56);
    for (let i = 2; i >= 0; i--) { c.beginPath(); c.roundRect(-52 + i * 4, -30 - i * 5, 100, 62, 7); c.fillStyle = WHITE; c.fill(); c.lineWidth = 4.5; c.strokeStyle = INK; c.stroke(); }
    c.beginPath(); c.moveTo(-50, -27); c.lineTo(-2, 4); c.lineTo(46, -27); c.stroke();
    line(c, number.format(shift.open), -2, 9, 46, 90, { font: `{0}px ${SOLID}`, fill: shift.twice ? RED : INK });
    if (shift.twice) { c.beginPath(); c.arc(48, -30, 23, 0, 7); c.fillStyle = RED; c.fill(); c.lineWidth = 4; c.stroke(); line(c, "×2", 48, -28, 29, 40, { font: `{0}px ${SOLID}`, fill: WHITE }); }
    c.restore();
  }
  /** Rechts neben dem Brett: die Ablage mit den freien Plätzen */
  tray() {
    const { ctx: c, shift, shelf, pull, calm } = this, near = clamp((-pull[1] - 14) / 50), [x, y] = TRAY, one = this.drawn("tray" + shift.seats, 50, 116, p => {
      p.fillStyle = WHITE; p.beginPath(); p.roundRect(-40, -104, 80, 206, 14); p.lineWidth = 11; p.strokeStyle = WHITE; p.stroke(); p.fillStyle = "#c98a4b"; p.fill(); p.lineWidth = 5; p.strokeStyle = INK; p.stroke();
      p.fillStyle = GOLD; p.beginPath(); p.moveTo(0, -94); p.lineTo(26, -66); p.lineTo(10, -66); p.lineTo(10, -48); p.lineTo(-10, -48); p.lineTo(-10, -66); p.lineTo(-26, -66); p.closePath(); p.fill(); p.lineWidth = 4; p.stroke();
      for (let i = 0; i < shift.plan.seats; i++) { const free = i < shift.seats, top = -36 + i * 66; p.fillStyle = free ? "#f7dcae" : "#7a4a20"; p.beginPath(); p.roundRect(-31, top, 62, 56, 8); p.fill(); p.stroke(); if (!free) icon(p, [["M8 22H92V82H8Z", WHITE, INK, 8], ["M8 22L50 56L92 22", "", INK, 8]], 0, top + 30, 46); }
    });
    this.put(one, x + (calm ? 0 : Math.sin(shelf * 26) * shelf * 5), y, 0, 1 + near * .14 + shelf * .06);
    c.globalAlpha = 1;
  }
  /** Eine Mail auf dem Band. Die vorderste liegt groß auf dem Brett und folgt dem Finger */
  lie(mail, i) {
    const { ctx: c, shift, pull, calm } = this, part = shift.pause > 0 || shift.state === "ready" ? 0 : shift.wait > 0 ? clamp(1 - shift.wait / shift.span) : 1, late = shift.span > .4 ? clamp((part - .5) * 2) : part, far = late * late;
    if (shift.state === "ready" && !i) return;
    const from = BELT[Math.min(3, i + 1)], to = BELT[i], at = [0, 1, 2].map(n => from[n] + (to[n] - from[n]) * far), here = !i && part >= 1;
    let [x, y, size] = at, turn = (mail.n % 9 - 4) * .006, sy = 1;
    if (here) {
      if (shift.plan.look === "wind" && !calm) { const gust = Math.sin(this.clock * 1.7) + Math.sin(this.clock * 3.1) * .4; x += gust * 26; turn += gust * .05; }
      x += pull[0]; y += pull[1]; turn += pull[0] * .0011;
      const hit = Math.max(0, 1 - shift.age * 7); if (!calm) { size *= 1 + hit * .05; sy = 1 - hit * .06; }
      if (!this.thumped) { this.thumped = true; this.sound("slam", .35); }
    } else if (!i) { this.thumped = false; size *= 1 + Math.sin(late * Math.PI) * .05; }
    if (!i) {
      c.globalAlpha = .24 * far; c.fillStyle = INK; c.beginPath(); c.roundRect(x - W / 2 * size + 6, y - H / 2 * size + 18, W * size, H * size, 20); c.fill(); c.globalAlpha = 1;
      if (here && this.heat > .5 && !calm) { c.globalAlpha = (this.heat - .4) * (.6 + Math.sin(this.clock * 12) * .3); c.strokeStyle = GOLD; c.lineWidth = 22; c.beginPath(); c.roundRect(x - W / 2, y - H / 2, W, H, 22); c.stroke(); c.globalAlpha = 1; }
    }
    const image = this.face(mail);
    if (here && shift.plan.load) this.loading(mail, image, x, y, turn, size); else this.put(image, x, y, turn, size, size * sy);
    if (here) { this.veil(x, y, turn); const to = this.aim(pull[0], pull[1] * 2, 16); if (to) this.verdict(x, y, turn, to, clamp((Math.max(Math.abs(pull[0]), to === HOLD ? -pull[1] * 1.6 : 0) - 16) / 60)); if (shift.beam > 0 || shift.help > 3) this.ring(mail, x, y, turn, 1); }
    if (i && shift.beam > i && size > .2) this.ring(mail, x, y, turn, 1, size);
  }
  /** Stromausfall mit Lampe, flackerndes Licht, Zaubertinte. Wer es ruhig mag, bekommt keine Bewegung und kein Flackern, nur etwas Dämmerung */
  veil(x, y, turn) {
    const { ctx: c, shift: { plan: { look }, age, help }, calm, clock } = this;
    if (!["lamp", "flicker", "fade"].includes(look)) return;
    c.save(); c.translate(x, y); c.rotate(turn); c.beginPath(); c.roundRect(-W / 2, -H / 2, W, H, 18); c.fillStyle = "#1d0a16";
    if (look === "fade") { c.fillStyle = "#fdf3da"; c.globalAlpha = clamp((age - (help > 1 ? 2.6 : 1.6)) / .6) * .96; c.fill(); }
    else if (calm) { c.globalAlpha = .28; c.fill(); }
    else if (look === "flicker") { const beat = clock % 2.6; c.globalAlpha = beat < .8 ? Math.sin(beat / .8 * Math.PI) * .93 : 0; c.fill(); }
    else {   // die Lampe wandert in einer liegenden Acht über die Karte
      const w = age * 2.3 + .6, lx = Math.cos(w) * -128, ly = Math.sin(w * 2) * 74 - 22, light = c.createRadialGradient(lx, ly, 60, lx, ly, 128);
      light.addColorStop(0, "#1d0a1600"); light.addColorStop(1, "#1d0a16f2"); c.fillStyle = light; c.fill();
    }
    c.restore();
  }
  /** Das Modem schickt die Mail zeilenweise, mal von oben, mal von unten */
  loading(mail, image, x, y, turn, size) {
    const { ctx: c, shift } = this, part = Math.floor(shift.loaded * 14) / 14, high = H * part, top = mail.scan > 0 ? -H / 2 : H / 2 - high;
    c.save(); c.translate(x, y); c.rotate(turn); c.scale(size, size);
    c.fillStyle = "#dfe6ea"; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.roundRect(-W / 2, -H / 2, W, H, 18); c.fill(); c.stroke();
    if (part < 1) { c.fillStyle = "#b9c4cb"; for (let n = 0; n < 26; n++) c.fillRect(rand(-W / 2 + 8, W / 2 - 60), rand(-H / 2 + 8, H / 2 - 14), rand(14, 52), 5); }
    c.save(); c.beginPath(); c.rect(-W / 2 - 14, part < 1 ? top : -H / 2 - 14, W + 28, part < 1 ? high : H + 28); c.clip(); c.drawImage(image.image, -image.wide, -image.high, image.wide * 2, image.high * 2); c.restore();
    if (part < 1) { c.fillStyle = MINT; c.fillRect(-W / 2 + 3, (mail.scan > 0 ? top + high : top) - 4, W - 6, 8); line(c, `${Math.round(part * 100)} %`, W / 2 - 60, mail.scan > 0 ? H / 2 - 30 : -H / 2 + 30, 34, 100, { font: `{0}px ${SOLID}` }); }
    c.restore();
  }
  /** Der Stempel, der beim Ziehen erscheint */
  verdict(x, y, turn, to, much = 1) {
    const { ctx: c } = this, lean = to === HOLD ? 0 : this.side(-1) === to ? -1 : 1;
    c.globalAlpha = much; this.put(this.drawn("seal" + to, 150, 56, p => seal(p, to, 0, 0, 1, 0)), x - lean * 40, y - 40, turn + lean * .2, 1.5 - much * .5); c.globalAlpha = 1;
  }
  /** Ein roter Kringel um das Feld, auf das es ankommt */
  ring(mail, x, y, turn, part, size = 1) {
    const { ctx: c } = this, [cx, cy, rx, ry] = { from: [-W / 2 + 60, -H / 2 + 50, 62, 54], mark: [W / 2 - 58, -H / 2 + 60, 64, 66], motif: [mail.tail ? -46 : 0, this.small ? 30 : 8, 104, 98], tail: [W / 2 - 76, this.small ? 38 : 14, 74, 78] }[mail.field];
    c.save(); c.translate(x, y); c.rotate(turn); c.scale(size, size); c.beginPath();
    for (let i = 0; i <= 30 * part; i++) { const a = -2 + i / 30 * 6.9, wide = 1 + i * .0035; c.lineTo(cx + Math.cos(a) * rx * wide, cy + Math.sin(a) * ry * wide); }
    c.strokeStyle = WHITE; c.lineWidth = 17; c.stroke(); c.strokeStyle = RED; c.lineWidth = 9; c.stroke(); c.restore();
  }
  fly({ mail, to, x, y, turn, age, long }) {
    const part = clamp(age / long), far = part * part, [tx, ty] = this.spot(to), lean = to === HOLD ? .3 : this.side(-1) === to ? -1 : 1, mouth = to === EAT;
    this.put(this.face(mail), x + (tx - lean * (mouth ? 26 : 0) - x) * far, y + (ty - (mouth ? 44 : 0) - y) * far, turn + lean * far * .7, 1 - far * (mouth ? .74 : to === HOLD ? .86 : .66));
    if (part < .5) this.verdict(x + (tx - x) * far, y + (ty - y) * far, turn, to);
  }
  /** Der Fehler liegt noch kurz da, wo er passiert ist, mit Kringel und einem Satz. Gespielt werden darf schon weiter */
  blame() {
    const { ctx: c, oops: { mail, to, age } } = this, out = clamp((age - .8) / .15), pop = ease(clamp(age / .16)), left = this.side(-1) === to, x = left ? 130 : 470, y = 688 - pop * 6, turn = left ? -.07 : .07;
    c.globalAlpha = 1 - out; this.put(this.face(mail), x, y, turn, .2 + pop * .36); if (age > .1) this.ring(mail, x, y, turn, clamp((age - .1) / .2), .56);
    c.fillStyle = INK; c.beginPath(); c.roundRect(x - 121, y + 66, 242, 42, 12); c.fill(); line(c, because(mail), x, y + 88, 30, 228, { fill: WHITE });
    c.globalAlpha = 1;
  }
  /** Eilmeldung: erst groß, dann hängt der Zettel an seinem Platz */
  headline() {
    const { ctx: c, bulletin: { slot, name, age } } = this, pop = ease(clamp(age / .16)), off = clamp((age - NEWS + .15) / .22), far = off * off, [px, py] = PINS[slot] || [300, 60], { text, art, to } = note(name);
    const big = this.drawn("news" + name, 280, 170, p => {
      p.fillStyle = WHITE; p.beginPath(); p.roundRect(-262, -150, 524, 300, 16); p.lineWidth = 16; p.strokeStyle = WHITE; p.stroke(); p.lineWidth = 7; p.strokeStyle = INK; p.stroke(); p.fill();
      p.fillStyle = slot < 0 ? GREEN : RED; p.fillRect(-258, -146, 516, 62); line(p, slot < 0 ? t("Durchsage") : `${t("Eilmeldung")} · ${t("Zettel {0}", slot + 1)}`, 0, -113, 40, 480, { font: `{0}px ${SOLID}`, fill: WHITE });
      const many = art.filter(one => one !== "+" && one !== "≠").length, step = many > 2 ? 92 : 124, size = many > 1 ? step - 12 : 130, wide = (many - 1) * step + (to ? 210 : 0);
      parade(p, art, -wide / 2, 0, size, step);
      if (to) { line(p, "→", wide / 2 - 108, 0, 64, 90); icon(p, target(to), wide / 2, 0, 114); }
      line(p, text, 0, 114, 40, 490);
    });
    c.globalAlpha = .45 * (1 - off) * pop; c.fillStyle = INK; c.fillRect(-this.left, 236, WIDE + this.left * 2, 288); c.globalAlpha = 1;
    this.put(big, 300 + (px - 300) * far, 380 + (py - 380) * far, this.calm ? 0 : Math.sin(age * 9) * .02 * (1 - off), (1.2 - pop * .4) * (1 - far * .62));
  }
  /** Der Wikingerchor singt quer durchs Bild. Das Motiv in der Mitte bleibt dabei immer zu sehen */
  sing() {
    const { ctx: c, choir, clock, calm } = this, word = this.drawn("spam", 130, 46, p => { p.font = `66px ${SOLID}`; p.textAlign = "center"; p.textBaseline = "middle"; p.strokeStyle = INK; p.lineWidth = 15; p.strokeText("SPAM", 0, 0); p.fillStyle = PINK; p.fillText("SPAM", 0, 0); });
    c.globalAlpha = Math.min(1, choir * 3);
    for (let i = 0; i < 6; i++) { const row = i % 3, x = calm ? 120 + i % 2 * 360 : ((clock * (150 + row * 40) + i * 370) % 900) - 150; this.put(word, row % 2 ? WIDE - x : x, [226, 540, 160][row], calm ? 0 : Math.sin(clock * 11 + i) * .1, 1 + (calm ? 0 : Math.sin(clock * 11 + i) * .1)); }
    c.globalAlpha = 1;
  }
  /** Zeit, Beschwerden, Akkord */
  clockwork() {
    const { ctx: c, shift, clock } = this, part = clamp(shift.time / shift.whole), hot = shift.time < 9, high = 14 + (hot ? this.bump * 8 : 0);
    c.fillStyle = INK; c.beginPath(); c.roundRect(16, 592 - high / 2 - 3, 568, high + 6, 10); c.fill();
    c.fillStyle = shift.still > 0 ? "#9cd8ff" : hot ? Math.sin(clock * 14) > 0 ? "#ff5d73" : RED : GOLD; if (part > .012) { c.beginPath(); c.roundRect(19, 592 - high / 2, 562 * part, high, 8); c.fill(); }
    const [x, y] = BADGE, { gain, streak, plan: { spell }, ready } = shift, beat = 1 + this.badge * .16 + (ready && !this.calm ? Math.sin(clock * 9) * .05 : 0);
    c.save(); c.translate(x, y + 6); c.scale(beat, beat);
    c.beginPath(); c.arc(0, 0, 56, 0, 7); c.fillStyle = INK; c.fill();
    if (spell) for (let i = 0; i < CHARGE; i++) { c.beginPath(); c.arc(0, 0, 48, -1.57 + i * TURN / CHARGE + .07, -1.57 + (i + 1) * TURN / CHARGE - .07); c.strokeStyle = i < shift.charge ? MINT : "#6d4a55"; c.lineWidth = 9; c.lineCap = "butt"; c.stroke(); }
    c.beginPath(); c.arc(0, 0, spell ? 39 : 47, 0, 7); c.fillStyle = ready ? MINT : [CREAM, GOLD, "#ffb35a", PINK, "#ff5d73"][gain - 1]; c.fill(); c.lineCap = "round";
    if (ready) line(c, spell, 0, 1, 23, 74, { font: "700 {0}px ui-monospace, Menlo, monospace" }); else { line(c, "×" + gain, 0, streak ? -5 : 0, 42, 70, { font: `{0}px ${SOLID}` }); if (streak) line(c, String(streak), 0, 22, 20, 60); }
    c.restore();
    if (shift.plan.boss) { this.pips(shift.complaints, shift.letters, 742, "letter"); return; }
    this.pips(shift.complaints, shift.letters, 734, "letter"); this.pips(shift.missed, shift.spare, 776, "spam");
  }
  /** Was noch schiefgehen darf: Briefe für Beschwerden, grüne Tropfen für entwischten Spam */
  pips(used, all, y, what) {
    for (let i = 0; i < all; i++) {
      const lost = i < used, one = this.drawn(what + lost, 22, 22, c => {
        if (what === "letter") icon(c, [["M8 22H92V82H8Z", lost ? RED : WHITE, INK, 9], ["M8 22L50 56L92 22", "", INK, 9], ...lost ? [["M30 40L42 46M70 40L58 46", "", WHITE, 8]] : []], 0, 0, 38);
        else icon(c, [["M50 6Q82 46 82 64A32 32 0 0 1 18 64Q18 46 50 6Z", lost ? "#8fc41e" : WHITE, INK, 9], ...lost ? [["M36 60h.1M64 60h.1", "", INK, 12]] : []], 0, 0, 38);
      });
      this.put(one, 300 + (i - (all - 1) / 2) * 38, y);
    }
  }
  panels() {
    const { ctx: c, calm, shift } = this, { flipped } = shift, toward = this.pull[0] * (flipped ? -1 : 1), left = clamp(-toward / 90), right = clamp(toward / 90), at = x => flipped ? WIDE - x : x, lean = flipped ? -1 : 1;   // left: zum Mund, right: zur Klappe
    if (left) { c.globalAlpha = left * .4; c.fillStyle = "#ff4d6d"; c.fillRect(flipped ? 303 : -this.left, 596, 297 + this.left, HIGH + this.up - 596); }
    if (right) { c.globalAlpha = right * .4; c.fillStyle = "#1fa85a"; c.fillRect(flipped ? -this.left : 303, 596, 297 + this.left, HIGH + this.up - 596); }
    c.globalAlpha = 1;
    // Dieter springt der Karte entgegen und wird im Lauf der Schicht runder
    const flying = this.flies.some(one => one.to === EAT), jump = calm ? 0 : Math.sin(this.lunge * Math.PI) * (this.lunge > 0 ? 1 : 0), chew = calm ? 0 : Math.sin(this.bite * 16) * .07 * this.bite, full = shift.plan.boss ? 0 : shift.eaten / Math.max(1, shift.plan.spam) * .12;
    const mood = this.sick > 0 ? "sad" : flying || left > .15 ? "open" : this.glad > 0 || this.bite > .2 ? "glad" : "calm", image = this.faces[mood] ||= this.g.face(mood), size = 236 * (1 + left * .1 + jump * .16);
    c.save(); c.translate(at(118) + lean * jump * 34, 816 - jump * 34); c.scale(1 + chew + full, 1 - chew + full * .3); c.rotate(calm ? 0 : Math.sin(this.clock * 2.2) * .02 + lean * left * .07);
    if (this.sick > 0 && !calm) c.translate(Math.sin(this.clock * 40) * 3, 0);
    c.drawImage(image, -size / 2, -size, size, size); c.restore();
    this.gut();
    // Die Klappe: Deckel auf, Karte rein, Deckel zu
    const box = this.drawn("box", 104, 92, p => {
      p.fillStyle = WHITE; p.beginPath(); p.roundRect(-94, -66, 188, 150, 20); p.lineWidth = 15; p.strokeStyle = WHITE; p.stroke(); p.fillStyle = GREEN; p.fill(); p.lineWidth = 6; p.strokeStyle = INK; p.stroke();
      p.fillStyle = INK; p.beginPath(); p.roundRect(-72, -46, 144, 48, 8); p.fill(); icon(p, [["M10 24H90V82H10Z", WHITE, INK, 8], ["M10 24L50 58L90 24", "", INK, 8]], 0, 42, 62);
    }), swing = clamp(Math.max(right, this.door * 1.6)), hop = calm ? 0 : Math.sin(this.door * 18) * this.door * .05;
    this.put(box, at(SLOT[0]), 712, 0, 1 + hop, 1 - hop);
    c.save(); c.translate(at(SLOT[0]), 666); c.scale(1, 1 - swing * 1.7); c.fillStyle = "#56cf8b"; c.beginPath(); c.roundRect(-74, 0, 148, 50, 8); c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke(); c.restore();
    if (this.k < 3 && shift.state !== "ready" && shift.right < 4) for (const [x, text] of [[120, `← ${t("Fressen")}`], [SLOT[0], `${t("Durchlassen")} →`]]) { c.fillStyle = INK; c.beginPath(); c.roundRect(x - 112, 606, 224, 38, 19); c.fill(); line(c, text, x, 626, 29, 204, { fill: WHITE }); }
  }
  /** Das Bauchgefühl: drei Lämpchen auf Dieters Bauch. Fehlt einer Mail die Ecke, bleibt es stumm */
  gut() {
    const { ctx: c, shift } = this, { front } = shift;
    if (!shift.plan.gut || shift.state !== "play" || !front) return;
    const seen = shift.wait <= 0 && shift.age > .06, state = seen ? shift.feel(front) : undefined;
    c.save(); c.translate(shift.flipped ? WIDE - 120 : 120, 622); c.fillStyle = WHITE; c.beginPath(); c.roundRect(-104, -30, 208, 60, 30); c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
    [DOOR, null, EATS].forEach((shapes, i) => { const on = state === i; c.globalAlpha = on ? 1 : .22; if (on) { c.beginPath(); c.arc((i - 1) * 64, 0, 27, 0, 7); c.fillStyle = [MINT, GOLD, "#ff9db0"][i]; c.fill(); c.lineWidth = 4; c.stroke(); } if (shapes) icon(c, shapes, (i - 1) * 64, 0, on ? 40 : 32); else line(c, "?", 0, 2, 38, 40, { font: `{0}px ${SOLID}` }); });
    c.restore(); c.globalAlpha = 1;
  }
  boss() {
    const { ctx: c, shift, clock, calm } = this, shapes = this.foe, big = this.drawn("boss", 92, 92, p => icon(p, shapes, 0, 0, 152, true)), part = shift.hp / shift.plan.goal, shown = this.seen = (this.seen ?? 1) + (part - (this.seen ?? 1)) * .14;
    this.put(big, 300 + (calm ? 0 : Math.sin(clock * 60) * 8 * this.sore), 74 + (calm ? 0 : Math.sin(clock * 2) * 3), shift.hp > 0 ? 0 : .4, 1 + this.sore * .1);
    c.fillStyle = INK; c.beginPath(); c.roundRect(206, 2, 188, 20, 10); c.fill(); if (shown > .02) { c.fillStyle = part < .3 ? RED : PINK; c.beginPath(); c.roundRect(210, 6, 180 * shown, 12, 6); c.fill(); }
  }
}

/** Das Arbeitszeugnis: was darin steht und was es heißt, erst nach Sorgfalt, dann nach Tempo, siehe grade(), zum Schluss irgendetwas Freundliches */
const CARE = [
  [[t("Die Post wurde stets zu unserer vollsten Zufriedenheit geprüft."), t("Kein einziger Fehler. Wir haben nachgezählt, weil wir es nicht glauben wollten.")], [t("Die Sorgfalt war jederzeit vorbildlich."), t("Null Fehler. Das macht uns nervös.")]],
  [[t("Die Post wurde zu unserer vollen Zufriedenheit geprüft."), t("Fast fehlerfrei. Das „fast“ liegt jetzt beim Chef auf dem Tisch.")], [t("Mit Rückschlägen wurde souverän umgegangen."), t("Hat danebengegriffen und so getan, als gehöre das so.")]],
  [[t("Für die Belange der Kundschaft bestand stets großer Appetit."), t("Hat Post gefressen, die keine Beute war.")], [t("Persönliche Briefe wurden mit besonderer Hingabe behandelt."), t("Oma hat angerufen. Zweimal.")]],
  [[t("Neuen Kontakten gegenüber herrschte stets Aufgeschlossenheit."), t("Hat Spam durchgelassen. Der Spam lässt grüßen.")], [t("Vielen Absendern wurde eine Chance gegeben."), t("Zu vielen. Einer davon leitet jetzt unsere Buchhaltung.")]],
], PACE = [
  [[t("Das Arbeitstempo lag deutlich über dem Durchschnitt."), t("Das Band hat um eine Pause gebeten.")], [t("Auch unter Druck blieb der Überblick erhalten."), t("Der Chef hat mitgezählt und dabei gekündigt.")]],
  [[t("Die Einarbeitung gelang zügig."), t("Hat die Dienstanweisung gelesen. Hinterher.")], [t("Hervorzuheben ist die Pünktlichkeit."), t("War schon da, als das Band losfuhr.")]],
  [[t("Die Bemühungen waren stets erkennbar."), t("Mehr dürfen wir dazu nicht sagen.")], [t("Alle Aufgaben wurden im Rahmen der Möglichkeiten erledigt."), t("Der Rahmen war klein. Und hing schief.")]],
], WISHES = [[t("Für den weiteren Weg wünschen wir alles Gute."), t("Die nächste Schicht beginnt sofort.")], [t("Wir bedauern das Ausscheiden sehr."), t("Hier scheidet niemand aus. Die Tür ist Deko.")],
  [t("Die Geselligkeit im Kollegium wurde sehr geschätzt."), t("Hat mit Dieter die Kantine leer gefressen.")], [t("Dieses Zeugnis wurde maschinell erstellt und ist ohne Unterschrift gültig."), t("Norbert war in der Mittagspause.")]];
/** -> [[was darin steht, was es heißt], …] */
export const paper = shift => { const [care, pace] = grade(shift), odd = Math.round(shift.score / 10); return [CARE[care][odd % 2], PACE[pace][(odd >> 1) % 2], WISHES[(odd >> 2) % 4]]; };

/** Alle Briefe für das Sammelalbum: [Nummer im Spielstand, Text] */
export const album = () => ({ face: FACE.oma, letters: LETTERS.map((text, i) => [FIRST + i, text]) });

/** Eine Schicht -> { won, score, stars, spare }, bei einer Niederlage dazu why, sonst paper und vielleicht post */
export async function play(stage, k, g) {
  const round = new Round(stage, k, g);
  if (g.signal?.aborted) round.close();
  try { return await round.done; } finally { round.gone || round.close(); }
}
