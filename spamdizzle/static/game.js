// Dosenrausch, das Spiel für zwischendurch: drei Kapitel mit je einem eigenen Spiel, siehe chapters.js. Hier ist der Ablauf von der
// Karte bis zum Sieg und, was man von Dreierlei sieht. Dessen Regeln stehen in match.js, der Ton in noise.js, die beiden anderen Spiele lädt arcade.js.
// Geladen wird es erst, wenn jemand spielt. Mit dem Filter hat es nichts zu tun: Die Befehle im Terminal sind Theater, es
// geht keiner davon hinaus, und die Spammails sind erfunden, bis auf manchen Absender (siehe caught). Gemerkt wird nur der Spielstand.

import { ART, CREAM, INK, HUNGER, LETTER, MAIL, OFFER, STUFF, STUFF_NAMES, foe, foeName, paint, picture, sheet } from "./art.js";
import { $, api, complain, el, graft, kindOf, locale, number, plural, quip, shortDay, sentences, state, svg, t } from "./core.js";
import { calm, chomp, hop, placeDieter, spit, spitOut, welcome } from "./dieter.js";
import * as course from "./chapters.js";
import * as dish from "./dish.js";
import * as fair from "./fair.js";
import { badge, cabinet, earned, haul, title as honour } from "./feats.js";
import { CELLS, CONSENT, DEAR, HEAL, LEARNS, NEED, PRICE, REFILTERS, SINCE, SIZE, SLIP, SPELLS, SHAPED, START, SUSPECT, CASTS, THICK, Match, dice, known, level, near, supply } from "./match.js";
import * as noise from "./noise.js";

const COLORS = ["#ff8fa8", "#4b86f5", "#ffd21f", "#2fb36a", "#9a63f0", "#f0913a", "#23c4c0"];
const NAMES = [t("Frühstücksfleisch"), t("Blaue Pille"), t("Krone vom Prinzen"), t("Casinochip"), t("Phishing-Fisch"), t("Paket am Zoll"), t("Wunderpumpe")];
/** Die Speisekarte: warum gerade diese Teile. Jedes steht für eine Masche, die fast jeder schon im Postfach hatte. */
const MENU = [t("Der Namensgeber: In einem alten Sketch gibt es zu jedem Gericht Dosenfleisch, ob man will oder nicht."), t("Potenzmittel ohne Rezept, seit Jahrzehnten der Dauerbrenner."),
  t("Ein Prinz will Millionen mit dir teilen. Vorher kostet es nur eine kleine Gebühr."), t("Freispiele und Bonusgeld von Casinos, die es nächste Woche nicht mehr gibt."),
  t("Angelt nach Passwörtern: Die Mail tut so, als käme sie von deiner Bank."), t("Angeblich hängt deine Sendung fest, und zwei Euro lösen sie aus. Danach ist die Kartennummer weg."),
  t("Verspricht Wachstum, mal bei Aktien, mal ein Stück tiefer. Größer wird nur das Konto der Absender."), t("Leitet sich selbst weiter, solange du keine frisst."), t("„Nur noch heute“ steht da morgen auch noch. Wer es eilig hat, prüft nicht nach, darauf setzt die Masche."),
  t("Das Gegenteil von Spam: Post, auf die du wartest. Frisst ein Filter so etwas, heißt das falscher Alarm, und davor fürchten sich alle Filter.")];
const POWERS = { row: t("räumt die Zeile ab"), col: t("räumt die Spalte ab"), bomb: t("explodiert"), all: t("Allesfresser") };

/** Die Spammails: [Absender, Betreff]. Level n trägt den Betreff der n-ten, deshalb passen die 4., 10., 16. und 22. zu Ketten. */
const MAILS = [
  [t("Glücksfee (echt)"), t("Sie haben gewonnen!!!")], [t("Zoll, Abteilung Luft"), t("Ihr Paket hängt am Zoll")], [t("Prinz a. D."), t("Brauche kurz Kleingeld")],
  [t("Tante Trude"), t("Dieser Kettenbrief bringt Glück")], [t("Cousin von irgendwem"), t("AW: AW: Fwd: Re: AW:")], [t("Inkasso Müller-Möller"), t("Letzte Mahnung, diesmal wirklich")],
  [t("Dr. Wunder"), t("Abnehmen im Schlaf, nur heute")], [t("Heiße Dose, 0,3 l"), t("Einsame Dosen in deiner Nähe")], [t("Krypto-Kevin"), t("In drei Tagen Millionär")],
  [t("Dein Schutzengel"), t("Leite das an zehn Dosen weiter")], [t("Sicherheitsabteilung"), t("Ihr Passwort lautet Passwort")], [t("Buchhaltung"), t("Rechnung.pdf.exe.zip.bat")],
  [t("Apotheke im Keller"), t("Diese Pille hassen alle Ärzte")], [t("Ihr Postfach"), t("Ich bin fast voll")], [t("Casino Royal mit Käse"), t("500 Freispiele, 0 Gewinne")],
  [t("Schicksal"), t("Löschen bringt sieben Jahre Pech")], [t("Umfrage-Institut"), t("Wie gefällt Ihnen diese Umfrage?")], [t("Schlussverkauf"), t("Nur noch heute (seit 2009)")],
  [t("Notar aus dem Internet"), t("Sie haben eine Ölquelle geerbt")], [t("Suchmaschinen-Flüsterer"), t("Ihre Webseite steht auf Seite 47")], [t("Reich im Liegen"), t("Dieser Trick macht Banken nervös")],
  [t("Kettenreaktion"), t("Wer das liest, muss weiterleiten")], [t("Hallo Vorname"), t("Lieber Nachname, wie geht es Ort?")], [t("Wichtig"), t("Wichtiger! Am wichtigsten!")],
];

const SAYINGS = {
  inside: [t("Willkommen in meinem Bauch. Frag nicht, wie ich selbst hier hineinpasse."), t("Du schon wieder. Schuhe aus, bitte."), t("Pass auf, wo du hintrittst. Das da war mal ein Gewinnspiel."), t("Hier unten gibt es keinen Empfang. Nur Empfänger.")],
  real: [t("Die war echt. Das schmeckt man sofort."), t("Die lag wirklich in deiner Post."), t("Frisch aus deinem Postfach. Bio-Qualität.")],
  belly: [t("Kein Erdbeben. Nur Verdauung."), t("Das war mein Magen. Also das hier alles."), t("Da arbeitet noch ein Gewinnspiel von Dienstag.")],
  start: [t("Serviette um. Es geht los."), t("Ich habe extra nicht gefrühstückt."), t("Ziehen, kauen, schlucken. Mehr ist es nicht."), t("Drei gleiche in eine Reihe, den Rest macht mein Magen."), t("Das Postfach ist voll. Ich bin es noch nicht."), t("Erst die Vorspeise. Das ganze Brett."), t("Ich rieche Rabatt. Los."), t("Heute ohne Besteck.")],
  begin: [t("Serviette um. Es geht los."), t("Ich habe extra nicht gefrühstückt."), t("Ich rieche Rabatt. Los."), t("Heute ohne Besteck.")],
  big: [t("Vier auf einmal. Das ist kein Snack, das ist ein Menü."), t("Da ist Druck auf der Dose!"), t("Oh, das Gute hebe ich mir auf.")],
  huge: [t("Fünf! Ruf jemand die Kantine."), t("Fünf in einer Reihe. Mir ist ganz blechern vor Glück.")],
  chain: [t("Ich habe nichts gemacht. Das rutscht von allein."), t("Hör nicht auf, ich bin gerade im Fluss."), t("Das war kein Rülpser. Das war Applaus.")],
  boom: [t("Hoppla. War das die Speisekammer?"), t("Schön durch. So mag ich es."), t("Kann jemand das Postfach wieder gerade rücken?")],
  refuse: [t("Das passt nicht. Weder ins Feld noch in mich."), t("Nein. Auch nicht mit Gewalt."), t("Syntaxfehler im Bauch.")],
  locked: [t("Das hängt an der Kette. Räum daneben ab."), t("Spammails schiebt man nicht, man frisst sie. Räum daneben ab.")],
  forward: [t("Sie hat sich selbst weitergeleitet!"), t("Da kommt noch eine. Friss schneller!"), t("Spam macht Kinder. Tu was!")],
  mail: [t("Schmeckt nach Rabatt."), t("Außen Betreff, innen nichts."), t("Den Absender spucke ich aus.")],
  attack: [t("Autsch. Das war ein Newsletter ins Gesicht."), t("Der Gegner wirft mit Spam. Wie originell."), t("Volle Deckung, Werbung von oben!")],
  chains: [t("Jetzt verteilt der Gegner Kettenbriefe. Charmant."), t("Angekettet! Das zahlen wir mit Kalorien zurück.")],
  consent: [t("Einwilligungen! Bloß nichts unterschreiben."), t("Neunzig Seiten, und überall ein Häkchen."), t("Der will nur mein Bestes. Meine Daten.")],
  declined: [t("Nicht zugestimmt. Gefressen."), t("Abgelehnt, in dreifacher Ausfertigung."), t("Seite vier fehlte Salz.")],
  agreed: [t("Zugestimmt? Ich habe doch nur gekaut!"), t("Schweigen gilt als Zustimmung. Kauen anscheinend auch.")],
  reply: [t("Allen antworten! Wer macht denn so was?"), t("Jetzt antworten alle allen. Rette sich, wer kann!"), t("Bitte nehmt mich aus dem Verteiler!")],
  home: [t("Alle Briefe da. Oma zählt nach, das weißt du."), t("Omas Post ist komplett. Sogar der Brief mit den Krümeln.")],
  caught: [t("Angebot abgelehnt. Und gegessen."), t("Nur noch heute? Nur noch jetzt."), t("Kein Interesse, aber Hunger.")],
  late: [t("Angebot abgelaufen. Morgen gilt es wieder, aber die Züge sind weg."), t("Zu spät. Jetzt bin ich Stammkunde.")],
  exit: [t("Gute Reise! Und Grüße an die Kanalisation."), t("Das ging glatt durch. Ich sage nicht, wie es sich anfühlt."), t("Hinaus mit dir. Quietsch nicht so.")],
  tough: [t("Das hatte ich schon im Mund. Unverdaulich.")],
  almost: [t("Noch einmal davon, und ich kann es allein."), t("Das Muster kenne ich doch. Einmal noch!")],
  sure: [t("Du sagst Spam, ich sage Mahlzeit."), t("Ich bin mir zu 99 % sicher. Das restliche Prozent war Oma."), t("Absender unerheblich. Schmeckt.")],
  learned: [t("Gelernt ist gelernt. Alles meins."), t("Das kann ich jetzt mit geschlossenem Deckel."), t("Mein Filter sagt: Spam. Mein Bauch auch.")],
  slip: [t("Oh. Das war Omas Brief. Der lag so günstig."), t("Falscher Alarm! Omas Brief schmeckte nach Keksen."), t("Das war kein Spam, das war Oma. Bitte sag nichts.")],
  saved: [t("Omas Brief ist angekommen. Den fresse ich nicht."), t("Oma schreibt, ich soll mehr essen. Endlich jemand.")],
  weak: [t("Der Umschlag reißt schon ein. Nicht nachlassen!")],
  few: [t("Nur noch fünf Züge. Kein Druck. Doch, Druck."), t("Fünf Züge noch. Ich zähle mit, du auch?"), t("Fünf Züge. Das reicht für einen Nachtisch."), t("Noch fünf. Ich mache schon mal den Deckel locker."), t("Fünf Züge. Jetzt bitte nicht höflich sein.")],
  hint: [t("Psst. Da wackelt was."), t("Ich sage ja nichts. Aber schau mal da.")],
  shuffle: [t("Nichts ging mehr. Ich habe kurz geschüttelt.")],
  empty: [t("Davon ist nichts mehr da. Fünf in einer Reihe bringen Nachschub.")],
  easier: [t("Ich schiebe dir jetzt bessere Teile zu. Verrat mich nicht."), t("Du tust mir leid. Ab jetzt wird geschummelt, für dich."), t("Ich lege dir was hin. Du hast nichts gesehen."), t("Der Koch hat Mitleid. Der Koch bin ich.")],
  harder: [t("Du bist zu gut. Ab jetzt fällt nur noch Beilage."), t("Läuft bei dir. Das ändere ich gerade."), t("Zu glatt. Ich streue etwas Sand ins Getriebe."), t("Du brauchst keine Hilfe. Also bekommst du das Gegenteil.")],
  gift: [t("Ein Zauberbefehl! Heb ihn dir für später auf.")],
  record: [t("Rekord geknackt! Der Deckel ist ab."), t("So viel habe ich noch nie gegessen. Weiter!")],
  won: [t("Restlos verputzt! Nicht mal der Strichcode ist übrig."), t("Satt? Ich? Das war die Vorspeise."), t("Den Teller bitte noch mal zum Ablecken."), t("Postfach leer. Ich bin der neue Papierkorb."), t("Das war gut. Was genau das war, will ich nicht wissen."), t("Sauber! Also die Arbeit. Nicht ich.")],
  lost: [t("Daneben. Das lag am Besteck."), t("Nicht traurig sein. Blech verzeiht."), t("So knapp! Ich konnte es schon riechen."), t("Der Rest kommt in eine Dose. Ich kenne da jemanden.")],
};
const WORDS = [t("Lecker!"), t("Nachschlag!"), t("Fressflash!"), t("Dosentastisch!"), t("Dosenrausch!")];

/** Die Zauberbefehle. aim: Man zielt damit auf ein Feld. type: was im Terminal erscheint, answer: was der Server dazu meint */
const word = ["spam", "pills", "prince", "casino", "phishing", "parcel", "pump"], some = list => list[Math.floor(Math.random() * list.length)], rows = at => Math.floor(at / SIZE);
const MAGIC = {
  search: { aim: true, does: t("Frisst alle Teile einer Sorte"), type: (at, cell) => `UID SEARCH SUBJECT "${word[dishes[cell.kind]] || "?"}"`, echo: hit => [`SEARCH ${hit.slice(0, 7).join(" ")}`], answer: [t("Gefunden, gekaut, geschluckt."), t("Alle Treffer ungenießbar. Trotzdem gegessen.")],
    icon: '<circle cx="42" cy="42" r="24" fill="#8ccbf5"/><path d="M60 60L84 84" stroke-width="12"/><path d="M30 40q2-10 12-11" stroke="#fff"/>' },
  move: { aim: true, does: t("Schiebt eine ganze Zeile in den Spamordner"), type: at => `UID MOVE ${rows(at) * SIZE + 1}:${rows(at) * SIZE + SIZE} "Junk"`, echo: () => ["OK [COPYUID 1 1:8 1:8]"], answer: [t("Umzug fertig. Die Kartons wurden mitgegessen."), t("Zugestellt an: Magen.")],
    icon: '<path d="M10 34H54V18L90 50L54 82V66H10Z" fill="#ffd21f"/>' },
  expunge: { aim: true, does: t("Sprengt ein Loch ins Postfach"), type: () => "EXPUNGE", echo: hit => hit.slice(0, 3).map(at => `${at} EXPUNGE`), answer: [t("Weg ist weg. Frag nicht, wohin."), t("Endgültig gelöscht. Es roch kurz verbrannt.")],
    icon: '<circle cx="46" cy="58" r="28" fill="#7d4452"/><path d="M64 38L74 26q10-8 16 2" fill="none"/><path d="M34 50q4-10 14-10" stroke="#fff"/><path d="M88 14v14M81 21h14" stroke="#ffd21f"/>' },
  store: { does: t("Macht aus Teilen Sprengsätze"), type: () => "STORE 1:* +FLAGS (\\Boom)", echo: hit => hit.map(at => `${at} FETCH (FLAGS (\\Boom))`), answer: [t("Flagge hängt. Zündschnur auch."), t("Markiert. Bitte Abstand halten.")],
    icon: '<path d="M26 12V90"/><path d="M26 16Q48 4 62 16T90 18V56Q76 64 62 54T26 56Z" fill="#ff5d73"/>' },
  idle: { does: t("Schenkt dir Züge fürs Nichtstun"), type: () => "IDLE", echo: () => ["OK Still here"], answer: [t("Fünf Minuten nichts getan. Volle Punktzahl."), t("Leerlauf beendet. Das war anstrengend.")],
    icon: '<path d="M24 12H76V22Q76 38 56 50Q76 62 76 78V88H24V78Q24 62 44 50Q24 38 24 22Z" fill="#fff"/><path d="M34 80Q50 62 66 80Z" fill="#ffd21f"/>' },
  sort: { does: t("Rührt alles einmal um"), type: () => "SORT (REVERSE CHAOS) UTF-8 ALL", echo: () => ["SORT 64 1 63 2 62 3 61 4"], answer: [t("Sortiert nach Geschmack."), t("Ordnung ist das halbe Essen.")],
    icon: '<path d="M20 34H66L56 22M80 66H34L44 78" fill="none" stroke-width="12"/>' },
};
/** Der Hut hilft mit: In jedem Level ist damit einmal dieser Zauber gratis. Verdient werden Hüte mit den Medaillen. */
export const PERKS = { search: "flat cap headphones cat bunny", move: "post captain cowboy propeller", expunge: "viking horns pot chef", store: "party santa beret tiara",
  idle: "beanie straw sunhat headband halo flowers", sort: "crown topper ribbon laurel" };
const perk = () => { const hat = state.settings?.dieter?.on.hat?.split("#")[0] || $("dieter").classList.contains("xmas") && "santa"; return hat && Object.keys(PERKS).find(name => PERKS[name].split(" ").includes(hat)) || ""; };
const NOTHING = [t("Nichts getan, wie bestellt."), t("Immer noch nichts. Läuft super."), t("Du weißt, wofür NOOP steht?"), t("Ich spüre, da kommt gleich was."), t("Nein. Doch nicht."), t("Na gut. Von allem eins, aber verrat mich nicht.")];

/** Der Laden: [Name, Züge, Preis in Cent, Aufkleber]. Es gibt keine Kasse, bezahlt wird nie etwas. Mit jedem Kauf wird alles zehnmal so teuer. */
const SHOP = [[t("Hosentasche"), 5, 499, t("Nur heute (jeden Tag)")], [t("Familiendose"), 10, 4999, t("Beliebt bei unserem Chef")], [t("Wal-Paket"), 25, 999999, t("Bestes Angebot (für uns)")]];
const CHECKOUT = [t("Karte wird gesucht …"), t("Unterm Sofa nachgesehen …"), t("Bank angerufen. Sie lacht noch …")], money = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" });
const FULL = 99, SOLD_OUT = 3;   // mehr Züge passen nicht in den Vorrat, öfter verkauft der Laden in einem Level nichts

let micro = null, story = null, shell = null, shelf = null, arcade = null, chosen = false;   // die Minispiele, geladen beim ersten Zauber, die Geschichte, das Terminal, das Regal und die anderen Spiele. chosen: Welche Dose es sein soll, ist geklärt
/** So weit sind die Zauber freigeschaltet: Sie gehören zu Dreierlei */
const skill = () => saved.ways[0] + 1;
/** Für die Klopskanone und die Fleischbeschau gibt es eigene Ware statt Zauber. Je Level kommt höchstens ein Stück davon mit. */
const WARE = { cannon: "ball", belt: "shift" };
/** Was es zu gewinnen gibt: nur, was zu den angefangenen Kapiteln passt */
const goods = () => { const all = [...known(skill()), ...[1, 2].filter(c => saved.ways[c] || saved.chapter === c).map(c => WARE[course.CHAPTERS[c].game])]; return all.length ? all : ["moves"]; };
/** Wie viel wovon: Jedem Spiel geht etwas anderes aus */
const AMOUNT = { "": n => plural(n, "Zug", "Züge"), cannon: n => plural(n, "Klops", "Klopse"), belt: n => plural(n, "Sekunde", "Sekunden") }, amount = n => AMOUNT[run.other](n);
/** So viele Züge aus dem Vorrat kostet eine Hilfe. Bei Dreierlei sind es dieselben Züge, sonst run.per Klopse oder Sekunden. */
const CALM = 1800, BLOW = 450, HELPING = 5, exchange = moves => run.other ? Math.max(1, Math.round(moves / HELPING * run.per)) : moves;
let saved = null, match = null, run = null, generous = true, bored = 0;   // run: alles, was gerade zu sehen ist
const spare = { level: 1, chapter: -1, ways: [0, 0, 0, 0], told: [0, 0, 0, 0, 0], fails: [0, 0, 0, 0], endless: [0, 0, 0, 0], stars: "", mails: [], spells: { search: 0, move: 0, expunge: 0, store: 0, idle: 0, sort: 0 }, sound: true, music: true, moves: 0, counted: 0, spent: 0, day: 0, streak: 0, best: [], dish: [], open: false, plain: false,
  wins: 0, pig: 0, wheel: 0, season: 0, meat: 0, gold: false, lore: [], poems: [], firm: null, who: "", rev: 0, tin: 0 };   // von wins an gehört alles zum Jahrmarkt, siehe fair.js. lore: die Geheimnisse aus shell.js, poems: das Poesiealbum der Klopskanone, firm: der Betrieb aus dem Finale

// --- Bilder ---
//
// Jedes Teil ist einmal gezeichnet und wird danach nur noch kopiert. Alle Formen liegen in einem Kasten von 100 mal 100.

/** Sieben Teile stehen auf der Karte, höchstens sechs liegen auf dem Tisch: Für die Pumpe setzt reihum ein anderes aus. */
let dishes = [0, 1, 2, 3, 4, 5];
const serve = n => dishes.map((_, i) => i === [3, 4, 5, 1, 2][(n - 1) % 5] ? 6 : i);
const LID = [["M50 8A42 42 0 1 1 49.900 8Z", "#fff"]];

const ASPIC = [["M50 14Q84 10 84 40Q90 84 52 86Q12 90 16 48Q14 14 50 14Z", "#ffb52e"], ["M32 32q8-8 20-7", "", "#fff", 7]], CHAIN = [["M34 48V38A16 16 0 0 1 66 38V48", ""], ["M24 46H76V84H24Z", "#c9d4da"], ["M50 60V70", "", INK, 8]];

/** Wie groß ein Feld ist, hängt vom Fenster ab. Danach müssen alle Bilder neu gezeichnet werden. */
function measure() {
  if (!run) return;
  const { field, sky } = run, box = field.getBoundingClientRect(), sharp = Math.min(devicePixelRatio || 1, 2);
  run.sharp = sharp;
  sky.width = Math.round(innerWidth * sharp);
  sky.height = Math.round(innerHeight * sharp);
  if (!box.width) return;   // die anderen Spiele haben ihr eigenes Bild
  run.cell = box.width / SIZE;
  run.grain = pixel ? 17 / run.cell : sharp;   // im Pixelmodus sind es nur 17 Punkte je Feld
  field.width = field.height = Math.round(box.width * run.grain);
  run.tray.classList.toggle("pixel", pixel);
  const size = run.cell * run.grain;
  run.plate = sheet(size * SIZE, ctx => {
    ctx.scale(100 / SIZE, 100 / SIZE);
    for (let at = 0; at < CELLS; at++) {
      const x = at % SIZE, y = Math.floor(at / SIZE);
      ctx.fillStyle = (x + y) % 2 ? "#5b1a33" : "#66203b";
      ctx.beginPath();
      ctx.roundRect(x + .03, y + .03, .94, .94, .18);
      ctx.fill();
    }
  });
  run.art = ART.map(shapes => sheet(size, ctx => paint(ctx, shapes)));
  const today = fair.feast();
  run.mail = sheet(size, ctx => {
    if (today === "fools") { ctx.translate(100, 100); ctx.rotate(Math.PI); }
    paint(ctx, [...MAIL, ...fair.DRESS[today] || []]);
  });
  run.stuff = STUFF.map(shapes => sheet(size, ctx => paint(ctx, shapes)));
  run.dear = sheet(size, ctx => paint(ctx, LETTER));
  // Wie oft eine Sorte schon geübt wurde, steht als Punkte auf den Teilen. Fehlt nur noch eine Reihe, leuchten sie.
  run.pips = Array.from({ length: NEED }, (_, n) => sheet(size, ctx => { for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.arc(50 + (i - n / 2) * 17, 90, 6.5, 0, 7); ctx.fillStyle = "#ffd21f"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke(); } }));
  run.hole = sheet(size, ctx => {
    ctx.fillStyle = "#6d2a40";
    ctx.fillRect(-1, -1, 102, 102);
    ctx.strokeStyle = "#7b3349";
    ctx.lineWidth = 9;
    ctx.beginPath();
    for (let i = -100; i < 100; i += 33.34) { ctx.moveTo(i - 5, 105); ctx.lineTo(i + 105, -5); }
    ctx.stroke();
  });
  run.stamp = sheet(size, ctx => {
    ctx.translate(50, 15);
    ctx.rotate(-.1);
    ctx.beginPath();
    ctx.roundRect(-37, -13, 74, 26, 6);
    Object.assign(ctx, { fillStyle: "#fff", strokeStyle: "#d8405f", lineWidth: 5, font: "700 23px Barlow, sans-serif", textAlign: "center", textBaseline: "middle" });
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#b3122f";
    ctx.fillText(t("FILTER"), 0, 2, 66);
  });
  run.halo = sheet(size, ctx => { const glow = ctx.createRadialGradient(50, 50, 20, 50, 50, 50); glow.addColorStop(.55, "rgba(255, 210, 31, .95)"); glow.addColorStop(1, "rgba(255, 210, 31, 0)"); ctx.fillStyle = glow; ctx.fillRect(0, 0, 100, 100); });
  const label = (path, color) => [color, "#ff5d73"].map(now => sheet(size, ctx => { ctx.translate(48, 48); ctx.scale(.54, .54); paint(ctx, [[path, now, INK, 8]]); }));
  run.offers = label(OFFER[0][0], "#ffd21f");
  run.forms = label("M17 5H63L83 25V83H17Z", "#b9d2ff");   // Einwilligungen sind Papier
  run.lock = sheet(size, ctx => { ctx.translate(26, 26); ctx.scale(.48, .48); paint(ctx, CHAIN); });
  run.wake = true;
}

// --- Bewegung ---

const smooth = x => x * x * (3 - 2 * x), over = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2, fallen = x => x < .72 ? (x / .72) ** 2 : 1 - .09 * Math.sin((x - .72) / .28 * Math.PI);
/** Ändert etwas über eine Zeit hinweg. Wer das Spiel verlässt, bricht damit alles ab, was noch wartet. */
function glide(long, step, wait = 0) {
  return new Promise(done => run?.glides.push({ long: Math.max(1, long), step, wait, done, at: 0 }));
}
const rest = long => glide(long, () => {});

/** Ein Fehler im Spiel beendet nur das Spiel */
function crash(error) {
  console.error(error);
  if (!run) return;
  leave();
  if (location.hash === "#spiel") location.hash = "uebersicht";
  complain(new Error(t("Das Spiel klemmt. Dem Filter ist das egal, der arbeitet weiter.")));
}
function frame(now) {
  if (!run) return;
  run.next = requestAnimationFrame(frame);
  try { advance(now); } catch (error) { crash(error); }
}
function advance(now) {
  const past = Math.min(50, now - run.now) * run.speed * (run.hurry ? 5 : 1);
  run.now = now;
  if (run.stop > 0) { run.stop -= past; if (!run.wake) return; }   // ein großer Knall hält die Zeit kurz an
  run.clock += past;
  for (const move of [...run.glides]) {
    move.at += past;
    if (move.at < move.wait) continue;
    const x = Math.min(1, (move.at - move.wait) / move.long);
    move.step(x);
    if (x === 1) { run.glides.splice(run.glides.indexOf(move), 1); move.done(); }
  }
  run.shake *= .9 ** (past / 16);
  const shaken = run.shake > .3 && !calm.matches;
  run.tray.style.transform = shaken ? `translate(${(Math.random() - .5) * run.shake}px, ${(Math.random() - .5) * run.shake}px) rotate(${(Math.random() - .5) * run.shake * .04}deg)` : "";
  // Steht alles still, wird nicht gezeichnet, und wenn nur etwas glimmt oder wabbelt, reicht jedes zweite Bild
  const moving = run.glides.length || run.shake > .3 || run.picked || run.aim || run.keyed || run.wake || run.stirred;
  run.odd = !run.odd;
  if (match && (moving || run.odd && !calm.matches && (run.aspic.some(Boolean) || [...run.pieces.values()].some(({ power, spam, timer }) => power || spam || timer && timer < 4)))) drawField();
  run.stirred = Boolean(run.glides.length || run.picked || run.aim);   // danach noch ein Bild, auf dem alles liegt, wo es hingehört
  drawSky(past);
  run.wake = false;
}

const place = at => [at % SIZE + .5, Math.floor(at / SIZE) + .5];
/** Mitte eines Feldes im Fenster */
function spot(at) {
  const [x, y] = place(at);
  return [run.left + x * run.cell, run.top + y * run.cell];
}

function drawField() {
  const { field, cell, grain: sharp, pieces, clock } = run, ctx = run.ctx ??= field.getContext("2d"), size = cell * sharp;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, field.width, field.height);
  ctx.drawImage(run.plate, 0, 0);
  for (let at = 0; at < CELLS; at++) {
    const x = at % SIZE, y = Math.floor(at / SIZE), thick = run.aspic[at];
    if (thick) {   // Sülze wabbelt
      const wobble = calm.matches ? 0 : Math.sin(clock / 260 + at * 1.7) * .025;
      ctx.save();
      ctx.translate((x + .5) * size, (y + .5) * size);
      ctx.scale(1 + wobble, 1 - wobble);
      ctx.fillStyle = thick > 1 ? "#f08c00" : "#ffb52e";
      ctx.beginPath();
      ctx.roundRect(-size * .47, -size * .47, size * .94, size * .94, size * .26);
      ctx.fill();
      ctx.strokeStyle = thick > 1 ? "#ffd27a" : "#ffe3a6";
      ctx.lineWidth = size * .05;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, size * .37, Math.PI * 1.08, Math.PI * 1.42);
      ctx.stroke();
      ctx.restore();
    }
  }
  if (match?.goal.solid) {   // unten ist der Ausgang
    ctx.fillStyle = "rgba(255, 210, 31, .3)";
    ctx.fillRect(0, (SIZE - 1) * size, SIZE * size, size);
    ctx.strokeStyle = "#ffd21f";
    ctx.lineWidth = size * .07;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    for (let x = 0; x < SIZE; x++) { ctx.moveTo((x + .36) * size, (SIZE - .16) * size); ctx.lineTo((x + .5) * size, (SIZE - .06) * size); ctx.lineTo((x + .64) * size, (SIZE - .16) * size); }
    ctx.stroke();
  }
  if (match?.goal.letters) for (let x = 0; x < SIZE; x++) {   // der Eingang für Omas Briefe
    const y = rows(match.open(x)[0]);
    ctx.fillStyle = "rgba(47, 179, 106, .45)";
    ctx.fillRect(x * size, y * size, size + .5, size);
    ctx.fillStyle = "#7fe0a8";
    ctx.fillRect(x * size, (y + .93) * size, size + .5, size * .07);
  }
  for (const { x, y, dear } of pieces.values()) if (dear) {   // hier geht es für Omas Brief in den Eingang
    const low = rows(match.open(Math.max(0, Math.min(SIZE - 1, Math.floor(x))))[0]) + 1;
    if (y >= low - 1) continue;
    ctx.strokeStyle = "#7fe0a8";
    ctx.globalAlpha = .55;
    ctx.lineWidth = size * .07;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo((x - .16) * size, (low - .16) * size); ctx.lineTo(x * size, (low - .05) * size); ctx.lineTo((x + .16) * size, (low - .16) * size);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (run.aim && run.over >= 0) {   // worauf der Zauber zielt
    ctx.fillStyle = "rgba(255, 210, 31, .38)";
    for (const at of target(run.aim, run.over)) { ctx.beginPath(); ctx.roundRect((at % SIZE) * size, Math.floor(at / SIZE) * size, size, size, size * .18); ctx.fill(); }
  }
  for (const piece of pieces.values()) {
    if (piece.wall) continue;
    const { x, y, scale, turn, squash, kind, power, spam, locked, timer, solid, dear, shown } = piece, taught = kind < 0 || locked ? 0 : run.taught[kind], ripe = taught && taught >= match.need(kind) - 1;
    if (scale <= 0 || shown <= 0) continue;
    ctx.save();
    ctx.globalAlpha = shown;
    ctx.translate(x * size, y * size);
    const alive = spam && !calm.matches ? Math.sin(clock / 170 + piece.id) * .05 : 0, picked = run.picked === piece.id ? 1.12 + Math.sin(clock / 110) * .04 : 1;
    ctx.rotate(turn + alive + (calm.matches ? 0 : dear && run.worried.has(piece.id) ? Math.sin(clock / 55) * .09 : ripe ? Math.sin(clock / 120 + piece.id) * .06 : 0));
    ctx.scale(scale * picked * (1 + squash), scale * picked * (1 - squash));
    if (power === "all") drawWild(ctx, size, clock);
    else {
      if (power) glow(ctx, size, power, clock);
      if (ripe) { ctx.globalAlpha = shown * (calm.matches ? .8 : .7 + Math.sin(clock / 190) * .3); ctx.drawImage(run.halo, -size * .62, -size * .62, size * 1.24, size * 1.24); ctx.globalAlpha = shown; }
      ctx.drawImage(spam ? run.mail : dear ? run.dear : solid ? run.stuff[piece.id % STUFF.length] : run.art[dishes[kind]], -size / 2, -size / 2, size, size);
      if (power) mark(ctx, size, power, clock);
      if (locked) { chains(ctx, size); ctx.drawImage(run.lock, -size / 2, -size / 2, size, size); }
      if (timer) tagged(ctx, size, timer, clock);
      if (kind >= 0 && kind === match.suspect && !locked) ctx.drawImage(run.stamp, -size / 2, -size / 2, size, size);
      if (taught) ctx.drawImage(run.pips[Math.min(taught, NEED) - 1], -size / 2, -size / 2, size, size);
    }
    ctx.restore();
  }
  // Zuletzt, was fehlt: Was fällt, verschwindet dahinter und kommt darunter wieder hervor
  for (const { x, y, wall } of pieces.values()) if (wall) ctx.drawImage(run.hole, (x - .5) * size, (y - .5) * size, size, size);
  if (run.keyed && document.activeElement === field) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = size * .07;
    ctx.beginPath();
    ctx.roundRect((run.cursor % SIZE + .04) * size, (Math.floor(run.cursor / SIZE) + .04) * size, size * .92, size * .92, size * .18);
    ctx.stroke();
  }
}

/** Ein Angebot trägt ein Preisschild mit der Zahl der Züge, die noch bleiben. Zum Schluss wird es rot und zappelt. */
function tagged(ctx, size, timer, clock) {
  const late = timer < 4, beat = late && !calm.matches ? 1 + Math.sin(clock / 90) * .07 : 1;
  ctx.save();
  ctx.translate(size * .25, size * .25);
  ctx.scale(beat, beat);
  ctx.drawImage((match.goal.trick ? run.forms : run.offers)[Number(late)], -size * .75, -size * .75, size, size);
  ctx.fillStyle = late ? "#fff" : INK;
  ctx.font = `${size * .34}px Shrikhand, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(timer, 0, size * .02);
  ctx.restore();
}
/** Der Allesfresser: ein buntes Rad mit dem Klammeraffen darauf */
function drawWild(ctx, size, clock) {
  const r = size * .4;
  ctx.save();
  ctx.rotate(clock / 700);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = COLORS[i];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, i * Math.PI / 3, (i + 1) * Math.PI / 3);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = size * .09;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * .045;
  ctx.stroke();
  letters(ctx, "@", 0, -size * .03, size * .5, "#fff", INK, size * .09);
}
function glow(ctx, size, power, clock) {
  const light = ctx.createRadialGradient(0, 0, size * .2, 0, 0, size * .62);
  light.addColorStop(0, "rgba(255, 255, 255, .95)");
  light.addColorStop(1, "rgba(255, 210, 31, 0)");
  ctx.save();
  ctx.globalAlpha *= .65 + Math.sin(clock / 180) * .25;
  ctx.fillStyle = light;
  ctx.fillRect(-size * .62, -size * .62, size * 1.24, size * 1.24);
  ctx.restore();
}
/** Woran man sieht, was ein Zauberteil tut: Pfeile in seine Richtung oder eine Lunte */
function mark(ctx, size, power, clock) {
  const beat = Math.sin(clock / 140) * size * .025;
  ctx.lineJoin = ctx.lineCap = "round";
  if (power === "bomb") {
    ctx.strokeStyle = INK;
    ctx.lineWidth = size * .08;
    ctx.beginPath();
    ctx.moveTo(size * .2, -size * .24);
    ctx.quadraticCurveTo(size * .28, -size * .42, size * .4, -size * .34);
    ctx.stroke();
    for (const [color, r] of [["#ff5d1f", .13], ["#ffd21f", .085], ["#fff", .04]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(size * .4, -size * .34, size * r + beat, 0, 7);
      ctx.fill();
    }
    return;
  }
  ctx.save();
  if (power === "col") ctx.rotate(Math.PI / 2);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * (size * .26 + beat), -size * .16);
    ctx.lineTo(side * (size * .46 + beat), 0);
    ctx.lineTo(side * (size * .26 + beat), size * .16);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = size * .1;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.fill();
  }
  ctx.restore();
}
function chains(ctx, size) {
  for (const turn of [Math.PI / 4, -Math.PI / 4]) for (const [color, wide] of [[INK, .15], ["#c9d4da", .085]]) {
    ctx.save();
    ctx.rotate(turn);
    ctx.strokeStyle = color;
    ctx.lineWidth = size * wide;
    ctx.setLineDash([size * .1, size * (wide === .15 ? .06 : .06)]);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-size * .5, 0);
    ctx.lineTo(size * .5, 0);
    ctx.stroke();
    ctx.restore();
  }
}
function letters(ctx, text, x, y, size, fill, line = INK, wide = size * .22) {
  ctx.font = `${size}px Shrikhand, Barlow, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = line;
  ctx.lineWidth = wide;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

// --- Funken ---

/** Alles, was über dem Feld fliegt: [{ draw(ctx, x), long, at, wait }], x läuft von 0 bis 1 */
function show(long, draw, wait = 0) {
  if (run.sparks.length < 420) run.sparks.push({ long, draw, wait, at: 0 });
}
function drawSky(past) {
  const { sky, sharp, sparks } = run;
  if (!sparks.length && !run.wake && run.clean) return;
  const ctx = run.air ??= sky.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, sky.width, sky.height);
  for (const spark of sparks) {
    spark.at += past;
    if (spark.at < spark.wait) continue;
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.save();
    spark.draw(ctx, Math.min(1, (spark.at - spark.wait) / spark.long));
    ctx.restore();
  }
  run.sparks = sparks.filter(({ at, wait, long }) => at < wait + long);
  run.clean = !run.sparks.length;
}
/** Brocken, die herunterfallen */
function crumbs(x, y, color, many, wild = 1, wait = 0) {
  if (calm.matches) many = Math.min(many, 2);
  for (let i = 0; i < many; i++) {
    const way = Math.random() * Math.PI * 2, fast = (60 + Math.random() * 190) * wild, big = run.cell * (.05 + Math.random() * .1), spin = Math.random() * 12 - 6, square = Math.random() < .5, long = 420 + Math.random() * 380;
    show(long, (ctx, z) => {
      const s = z * long / 1000;
      ctx.translate(x + Math.cos(way) * fast * s, y + Math.sin(way) * fast * s + 480 * s * s);
      ctx.rotate(spin * s);
      ctx.globalAlpha = 1 - z ** 3;
      ctx.fillStyle = color;
      ctx.beginPath();
      if (square) ctx.rect(-big, -big, big * 2, big * 2); else ctx.arc(0, 0, big, 0, 7);
      ctx.fill();
    }, wait);
  }
}
function ring(x, y, big, color = "#fff", long = 420, wide = .3, wait = 0) {
  show(long, (ctx, z) => {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 1 - z;
    ctx.lineWidth = run.cell * wide * (1 - z) + 1;
    ctx.beginPath();
    ctx.arc(x, y, big * (1 - (1 - z) ** 3), 0, 7);
    ctx.stroke();
  }, wait);
}
/** Der Strahl durch eine Zeile oder Spalte */
function ray(at, power, wide = 1, wait = 0) {
  const [x, y] = spot(at), far = run.cell * SIZE * 1.15;
  show(430, (ctx, z) => {
    ctx.beginPath();   // der Strahl bleibt auf dem Blech, nur die Deckel fliegen darüber hinaus
    ctx.roundRect(run.left - 12, run.top - 12, run.cell * SIZE + 24, run.cell * SIZE + 24, 30);
    ctx.clip();
    ctx.translate(x, y);
    if (power === "col") ctx.rotate(Math.PI / 2);
    const long = far * Math.min(1, z * 2.6), thin = run.cell * .5 * wide * (1 - z);
    ctx.globalCompositeOperation = "lighter";
    for (const [color, part] of [["rgba(255, 120, 60, .6)", 1], ["rgba(255, 220, 90, .85)", .6], ["#fff", .28]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, long, thin * part, 0, 0, 7);
      ctx.fill();
    }
  }, wait);
  for (const side of [-1, 1]) show(330, (ctx, z) => {   // je ein Dosendeckel saust voraus
    ctx.translate(x, y);
    if (power === "col") ctx.rotate(Math.PI / 2);
    ctx.translate(side * far * z, 0);
    ctx.rotate(z * 20);
    ctx.scale(run.cell * .0045, run.cell * .0045);
    ctx.translate(-50, -50);
    paint(ctx, LID, false);
  }, wait);
}
function bolt(from, to, wait) {
  const [x1, y1] = spot(from), [x2, y2] = spot(to);
  show(260, (ctx, z) => {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 1 - z;
    ctx.lineJoin = "round";
    for (const [color, wide] of [["#9a63f0", .16], ["#fff", .06]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = run.cell * wide;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let i = 1; i < 7; i++) ctx.lineTo(x1 + (x2 - x1) * i / 7 + (Math.random() - .5) * run.cell * .6, y1 + (y2 - y1) * i / 7 + (Math.random() - .5) * run.cell * .6);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }, wait);
}
function floating(text, x, y, size, color = "#fff", long = 900, wait = 0) {
  show(long, (ctx, z) => {
    ctx.globalAlpha = z > .7 ? (1 - z) / .3 : 1;
    ctx.translate(x, y - run.cell * .8 * z);
    const s = z < .2 ? over(z / .2) : 1;
    ctx.scale(s, s);
    letters(ctx, text, 0, 0, size, color);
  }, wait);
}
/** Zum Auftakt. Von drei Gleichen redet nur, wer sie auch sortiert. */
const opener = () => quip(run.other ? SAYINGS.begin : SAYINGS.start);
/** Ein Wort quer über das ganze Feld. aside: am oberen Rand und kleiner, weil darunter schon weitergespielt wird */
function shout(text, color = "#ffd21f", aside = false, long = 1050) {
  if (run.other) locate();   // deren Bild kommt erst nach dem Start und wächst mit
  const x = run.left + run.cell * SIZE / 2, y = run.top + run.cell * SIZE * (aside ? .08 : .42), ctx = run.air || run.sky.getContext("2d");
  ctx.font = "100px Shrikhand, Barlow, sans-serif";
  const size = Math.min(run.cell * (aside ? .95 : 1.35), run.cell * SIZE * .92 / ctx.measureText(text).width * 100);
  show(long, (ctx, z) => {
    ctx.translate(x, y);
    ctx.rotate(-.07);
    const s = z < .25 ? over(z / .25) : 1 + Math.max(0, z - .75) * .8;
    ctx.scale(s, s);
    ctx.globalAlpha = z > .75 ? (1 - z) * 4 : 1;
    letters(ctx, text, 0, size * .06, size, "#d8405f", INK, size * .24);
    letters(ctx, text, 0, 0, size, color, INK, size * .1);
  });
}
/** Wörter regnet es nur am Rand, sonst liegen sie quer über der Karte, die man gerade liest. Auf dem Handy ist neben der Karte kein Rand */
function rain(golden) {
  const colors = golden ? ["#f7c232", "#f8e3a4", "#fff"] : [...COLORS, "#fff"], bits = ["%", "!!!", "€", "@", "0,–", "WOW", "SALE", "VIP"];
  if (!calm.matches) for (let i = 0; i < 110; i++) {
    const edge = innerWidth > 720 && !(i % 3), x = (edge ? Math.random() * .16 + (i % 2 && .84) : Math.random()) * innerWidth, long = 1700 + Math.random() * 1700, drift = (Math.random() * 180 - 90) * (edge ? .2 : 1), spin = Math.random() * 14 - 7, color = some(colors), text = edge ? some(bits) : "", big = 6 + Math.random() * 7;
    show(long, (ctx, z) => {
      ctx.translate(x + drift * z, -30 + (innerHeight + 60) * z);
      ctx.rotate(spin * z);
      ctx.fillStyle = color;
      if (text) { ctx.font = `600 ${big * 2.4}px Barlow, sans-serif`; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.strokeText(text, 0, 0); ctx.fillText(text, 0, 0); }
      else ctx.fillRect(-big, -big * .6 * Math.cos(z * 20), big * 2, big * 1.2 * Math.cos(z * 20));
    }, Math.random() * 1300);
  }
}
/** Ein Teil fliegt im Bogen dorthin, wo es gezählt wird */
function fly(image, from, node, wait, landed) {
  const [x1, y1] = from, box = node?.getBoundingClientRect();
  if (!box?.width) return landed?.();
  const x2 = box.left + box.width / 2, y2 = box.top + box.height / 2, up = Math.min(y1, y2) - 60 - Math.random() * 60, size = run.cell * .9;
  let done = false;
  show(520, (ctx, z) => {
    const s = smooth(z), a = 1 - s;
    ctx.translate(a * a * x1 + 2 * a * s * (x1 + x2) / 2 + s * s * x2, a * a * y1 + 2 * a * s * up + s * s * y2);
    ctx.rotate(z * 5);
    ctx.scale(1 - z * .45, 1 - z * .45);
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
    if (z === 1 && !done) { done = true; landed?.(); }
  }, wait);
}
function shock(strong, stop = 0) {
  run.shake = Math.min(26, run.shake + strong);
  if (!calm.matches) run.stop = Math.max(run.stop, stop);
}

// --- Die Schritte aus match.js zeigen ---

const make = (id, at, cell) => ({ id, x: place(at)[0], y: place(at)[1], scale: 1, turn: 0, squash: 0, shown: 1, kind: cell.kind, power: cell.power || "", spam: Boolean(cell.spam), locked: Boolean(cell.locked), timer: cell.timer || 0, solid: Boolean(cell.solid), dear: Boolean(cell.dear), wall: Boolean(cell.wall) });
const move = (piece, at, long, wait = 0, ease = smooth) => {
  const { x, y } = piece, [x2, y2] = place(at);
  return glide(long, z => { piece.x = x + (x2 - x) * ease(z); piece.y = y + (y2 - y) * ease(z); }, wait);
};
const pop = (piece, long = 260, wait = 0) => glide(long, z => { piece.scale = over(z); }, wait);

/** Je länger eine Kette dauert, desto schneller läuft sie, und wer aufs Feld tippt, spult vor. Sonst sieht man nach manchem Zug zwanzig Runden lang nur zu. */
async function play(steps) {
  const { speed } = run;
  let round = 0;
  for (const step of steps) {
    if (step.what === "clear" && ++round > 2) run.speed = speed * Math.min(3, 1 + (round - 2) * .25);
    await SHOW[step.what](step);
  }
  run.speed = speed;
  if (!run.feast) run.hurry = false;
}
const SHOW = {
  async swap({ a, b }) {
    const { board, pieces } = run, one = pieces.get(board[a]), two = pieces.get(board[b]);
    noise.swap();
    [board[a], board[b]] = [two.id, one.id];
    await Promise.all([move(one, b, 150), move(two, a, 150)]);
  },
  async refuse({ a, b, locked }) {
    const { board, pieces } = run, one = pieces.get(board[a]), two = pieces.get(board[b]), [x, y] = place(a), [x2, y2] = place(b);
    if (locked) noise.rattle(); else noise.refuse();
    if (locked) say(some([pieces.get(board[a]), pieces.get(board[b])].some(({ spam }) => spam) ? SAYINGS.locked.slice(1) : SAYINGS.locked.slice(0, 1))); else if (Math.random() < .4) say(quip(SAYINGS.refuse));
    await glide(260, z => {
      const far = Math.sin(z * Math.PI) * (locked ? .1 : .45) * (locked ? Math.cos(z * 25) : 1);
      one.x = x + (x2 - x) * far; one.y = y + (y2 - y) * far;
      if (!locked) { two.x = x2 - (x2 - x) * far; two.y = y2 - (y2 - y) * far; }
    });
  },
  async clear({ chain, gone, opened, aspic, shots, made, points, groups, hurt }) {
    const { board, pieces } = run, beatTime = 42, wants = new Map(match.goal.eat.map(([kind], i) => [kind, i]));
    let last = 0;
    if (groups.length) noise.crunch(chain, Math.max(...groups.map(({ length }) => length)));
    for (const { power, at, cells, wait, wide = 1 } of shots) rest(wait * beatTime).then(() => blast(power, at, cells, wide));
    for (const { at, id, kind, power, spam, wait } of gone) {
      const piece = pieces.get(id), late = wait * beatTime, into = made.find(({ from }) => from?.includes(at)), [x, y] = spot(at);
      last = Math.max(last, late);
      board[at] = null;
      if (into && into.at !== at) move(piece, into.at, 130, late);   // fließt in das neue Zauberteil hinein
      glide(into ? 130 : 190, z => { piece.scale = into ? 1 - z * .5 : z < .3 ? 1 + z : 1.3 * (1 - (z - .3) / .7); piece.turn = into ? 0 : z * (id % 2 ? .8 : -.8); }, late).then(() => pieces.delete(id));
      crumbs(x, y, spam ? "#fff" : COLORS[dishes[kind]] || some(COLORS), power ? 14 : 6, power ? 1.5 : 1, late + 50);
      if (spam) eatMail(at, late);
      else if (wants.has(kind)) fly(run.art[dishes[kind]], [x, y], run.aims.children[wants.get(kind)], late + 60 + Math.random() * 90, () => count(wants.get(kind)));
    }
    for (const at of aspic) { run.aspic[at]--; const [x, y] = spot(at); crumbs(x, y, "#ffb52e", 7, .8); ring(x, y, run.cell * .6, "#ffe3a6", 300, .12); }
    for (const at of opened) { const piece = pieces.get(board[at]); piece.locked = false; noise.rattle(); const [x, y] = spot(at); crumbs(x, y, "#c9d4da", 12, 1.3); glide(240, z => { piece.turn = Math.sin(z * 18) * .25 * (1 - z); }); }
    if (!match.goal.boss && (aspic.length || opened.length || gone.some(({ timer }) => timer))) count();   // der Endgegner verliert seine Kalorien einzeln, siehe wound()
    for (const { at, timer } of gone) if (timer) { const [x, y] = spot(at); ring(x, y, run.cell * 1.1, "#ffd21f", 420, .25); noise.cash(); if (Math.random() < .5) say(quip(match.goal.trick ? SAYINGS.declined : SAYINGS.caught)); }
    if (hurt) wound(hurt);
    const middle = gone.length ? gone.map(({ at }) => spot(at)).reduce(([a, b], [x, y]) => [a + x / gone.length, b + y / gone.length], [0, 0]) : null;
    if (middle) floating(number.format(points), middle[0], middle[1], run.cell * Math.min(.95, .42 + points / 3000), chain > 1 ? "#ffd21f" : "#fff", 850, 80);
    gain(points);
    if (chain > 1) {
      const n = Math.min(WORDS.length, chain - 1) - 1;
      if (chain === 2 || chain <= WORDS.length + 1) shout(WORDS[n], COLORS[(chain + 1) % 6], true);
      noise.cheer(n);
      shock(chain * 1.6);
      if (chain > 3) { noise.burp(.4 + chain * .08, .1); chomp(); chat(SAYINGS.chain); }
    }
    await rest(last + 190);
    for (const { at, id, kind, power } of made) {
      const piece = make(id, at, { kind, power }), [x, y] = spot(at);
      pieces.set(id, piece);
      board[at] = id;
      ring(x, y, run.cell * 1.2, "#ffd21f", 420, .22);
      noise.born();
      pop(piece, 300);
      chat(power === "all" ? SAYINGS.huge : SAYINGS.big);
      if (power === "all") gift(at);
    }
    if (made.length) await rest(160);
  },
  async fall({ moved, fresh }) {
    const { board, pieces } = run, all = [];
    let landing = 0;
    for (const { id, from, to } of moved) { if (board[from] === id) board[from] = null; board[to] = id; all.push([pieces.get(id), to, Math.floor((to - from) / SIZE)]); }
    const deep = Array(SIZE).fill(0);
    for (const { to, high } of fresh) deep[to % SIZE] = Math.max(deep[to % SIZE], high);
    for (const { id, kind, spam, timer, solid, dear, to, high } of fresh) {
      const piece = make(id, to, { kind, spam, timer, solid, dear });
      piece.y = .5 - high;
      pieces.set(id, piece);
      board[to] = id;
      all.push([piece, to, deep[to % SIZE]]);
    }
    await Promise.all(all.map(([piece, to, far]) => {
      const wait = (to % SIZE) * 14, long = 150 + 95 * Math.sqrt(far);
      return move(piece, to, long, wait, fallen).then(() => {
        if (!run) return;
        if (run.clock - landing > 45) { landing = run.clock; noise.land(); }
        glide(130, z => { piece.squash = Math.sin(z * Math.PI) * .13; });
      });
    }));
  },
  async made({ from, made, spent, points }) {
    const { board, pieces } = run;
    noise.magic();
    if (spent) { run.spare = Math.max(0, run.spare - spent); drawMoves(run.spare); gain(points); }
    await Promise.all(made.map(({ at, power }, i) => rest(i * 70).then(() => {
      const piece = pieces.get(board[at]), [x, y] = spot(at);
      if (from >= 0) { bolt(from, at, 0); noise.zap(0); }
      piece.power = power;
      ring(x, y, run.cell, "#ffd21f", 380, .2);
      noise.pick();
      return pop(piece, 240);
    })));
    await rest(180);
  },
  async forward({ from, at, id }) {
    const { board, pieces } = run, old = pieces.get(board[at]), piece = make(id, from, { kind: -1, spam: true }), [x, y] = spot(at);
    noise.forward();
    say(quip(SAYINGS.forward));
    print(`* ${id % 90 + 10} EXISTS`);
    pieces.set(id, piece);
    board[at] = id;
    glide(200, z => { old.scale = 1 - z; }).then(() => pieces.delete(old.id));
    glide(260, z => { pieces.get(board[from]).squash = Math.sin(z * Math.PI) * .25; });
    await move(piece, at, 300);
    crumbs(x, y, "#fff", 8);
    ring(x, y, run.cell * .8, "#e0304f", 350);
  },
  /** Die Angebote zählen herunter. Was abgelaufen ist, kostet Züge. */
  async tick({ late, lost, healed, left }) {
    const { board, pieces } = run;
    for (const [id, timer] of left) { const piece = pieces.get(id); if (piece.timer === timer) continue; piece.timer = timer; if (timer < 4) pop(piece, 220); }
    if (left.some(([, timer]) => timer < 4)) noise.tick();
    if (!late.length) return;
    for (const { at } of late) {
      const piece = pieces.get(board[at]), [x, y] = spot(at);
      piece.timer = 0;
      pop(piece, 300);
      crumbs(x, y, "#ff5d73", 12, 1.4);
      if (!match.goal.trick) floating("−" + PRICE, x, y, run.cell * .8, "#ff5d73", 1200);
    }
    if (match.goal.trick === "consent") {   // der Datenschutz erholt sich, dafür bleiben die Züge
      const chip = run.aims.firstChild;
      noise.refuse();
      for (const { at } of late) fly(run.forms[0], spot(at), chip, 0);
      await rest(520);
      noise.magic();
      shock(10, 40);
      const box = chip.getBoundingClientRect();
      if (healed) { wound(-healed); floating("+" + number.format(healed), box.left + box.width / 2, box.bottom, Math.min(run.cell * .7, 40), "#8db4ff", 1500); }
      chip.classList.add("healed");
      setTimeout(() => chip.classList.remove("healed"), 1200);
      if (!calm.matches) chip.animate([{ transform: "none" }, { transform: "scale(1.4)" }, { transform: "none" }], { duration: 600 });
      print(`* OK [CONSENT] ${t("Zugestimmt. Der Gegner bekommt {0} Kalorien zurück.", number.format(healed))}`);
      say(quip(SAYINGS.agreed));
      return rest(700);
    }
    noise.refuse();
    noise.cash();
    shock(10, 40);
    drawMoves(match.moves);
    noise.rushed(match.moves <= 5);
    print(`* NO [EXPIRED] ${t("Angebot abgelaufen, {0} Züge abgebucht", number.format(lost))}`);
    say(quip(SAYINGS.late));
    await rest(420);
  },
  /** Unverdauliches ist unten angekommen und verlässt das Feld */
  async exit({ gone, points }) {
    const { board, pieces } = run;
    noise.burp(.35);
    noise.magic();
    if (Math.random() < .6) say(quip(SAYINGS.exit));
    gain(points);
    count();
    await Promise.all(gone.map(({ at, id }, i) => {
      const piece = pieces.get(id), { y } = piece, [x, top] = spot(at);
      board[at] = null;
      ring(x, top, run.cell * 1.3, "#ffd21f", 480, .3);
      floating(number.format(points / gone.length), x, top - run.cell * .6, run.cell * .6, "#ffd21f", 1100);
      return glide(420, z => { piece.y = y + z * z * 1.6; piece.turn = z * .6; piece.shown = 1 - z ** 4; }, i * 80).then(() => pieces.delete(id));
    }));
  },
  /** Dieter merkt sich, was es gab */
  taught({ taught }) {
    const near = taught.findIndex((n, kind) => n === match.need(kind) - 1 && run.taught[kind] < n);
    run.taught = taught;
    if (near < 0) return;
    noise.star(1);
    say(quip(SAYINGS.almost));
  },
  /** ... und kann es dann allein. Liegt Omas Brief daneben, ist der auch weg. */
  async learned({ kind, cells, slip, sure, id, lost, taught }) {
    const { board, pieces } = run, stand = $("stand");
    run.sparks = [];
    shout(t("Kenne ich!"));
    noise.magic();
    say(quip(sure ? SAYINGS.sure : SAYINGS.learned));
    print(`* LEARNED (${cells.length}) "${word[dishes[kind]]}"${sure ? " [CONFIDENCE 99%]" : ""}`, "good");
    const chosen = cells.map(at => pieces.get(board[at]));
    await Promise.all(chosen.map((piece, i) => glide(520, z => { piece.turn = Math.sin(z * 26 + i) * .2 * z; piece.scale = 1 + Math.sin(z * Math.PI) * .22; })));
    chomp();
    for (const at of cells) fly(run.art[dishes[kind]], spot(at), stand, Math.random() * 160);
    run.taught = taught;
    if (slip === undefined) return;
    const letter = pieces.get(id), [x, y] = spot(slip);
    board[slip] = null;
    pieces.delete(id);
    fly(run.dear, [x, y], stand, 60);
    crumbs(letter.x * run.cell + run.left, y, "#fff", 14, 1.4);
    ring(x, y, run.cell * 1.2, "#ff5d73", 480, .3);
    if (lost) floating("−" + number.format(lost), x, y, run.cell, "#ff5d73", 1300);
    noise.refuse();
    shock(14, 60);
    drawMoves(Number(run.tally.dataset.left) - lost);
    print(`* NO [FALSEPOSITIVE] ${t("Omas Brief gefressen, {0} Züge abgebucht", number.format(lost))}`);
    say(quip(SAYINGS.slip));
    await rest(520);
  },
  /** Omas Brief ist unten und damit im Eingang */
  async saved({ at, id, more, points }) {
    const { board, pieces } = run, piece = pieces.get(id), { y } = piece, [x, top] = spot(at);
    board[at] = null;
    noise.star(3);
    ring(x, top, run.cell * 1.3, "#7fe0a8", 520, .3);
    if (more) { floating("+" + number.format(more), x, top - run.cell * .5, run.cell * .9, "#a5e3c4", 1300); drawMoves(Number(run.tally.dataset.left) + more); }
    print("* OK [DELIVERED] oma.eml", "good");
    const chip = match.goal.letters ? run.aims.firstChild : null, rest = chip && Math.max(0, Number(chip.dataset.left) - 1);
    if (chip) { chalk(chip, rest); bump(chip); }
    say(quip(rest === 0 ? SAYINGS.home : SAYINGS.saved));
    gain(points);
    await glide(460, z => { piece.y = y + z * z * 1.5; piece.scale = 1 + Math.sin(z * Math.PI) * .25; piece.shown = 1 - z ** 4; });
    pieces.delete(id);
  },
  async attack({ how, hit, timer }) {
    const { board, pieces } = run, box = run.aims.firstChild.getBoundingClientRect(), near0 = (box.left + box.width / 2 - run.left) / run.cell, near1 = (box.top + box.height / 2 - run.top) / run.cell;
    say(quip(SAYINGS[how === "spam" ? "attack" : how]));
    print(`* BYE ${t("Der Gegner schlägt zurück.")}`);
    noise.growl();
    shout(how === "reply" ? t("Allen antworten!") : "GRRR!", "#ff5d73");
    if (!calm.matches) run.aims.firstChild.animate([{ transform: "none" }, { transform: "scale(1.5) rotate(-12deg)" }, { transform: "scale(1.5) rotate(12deg)" }, { transform: "none" }], { duration: 520 });
    await rest(380);
    await Promise.all(hit.map(async ({ at, id, from }, i) => {
      const old = pieces.get(board[at]), [left, top] = spot(at), thrown = make(id, at, { kind: -1, spam: true });
      if (how === "spam" || how === "reply") {
        const [x2, y2] = place(at), [x, y] = from === undefined ? [near0, near1] : place(from);   // „Allen antworten“ kommt aus den Spammails selbst
        Object.assign(thrown, { x, y });
        await glide(420, z => { thrown.x = x + (x2 - x) * z; thrown.y = y + (y2 - y) * z - Math.sin(z * Math.PI) * 1.6; thrown.turn = z * Math.PI * 4; if (z > .05 && !pieces.has(id)) pieces.set(id, thrown); }, i * 130);
        pieces.delete(old.id);
        board[at] = id;
        thrown.turn = 0;
      } else { await rest(i * 130); if (how === "chains") old.locked = true; else old.timer = timer; noise.rattle(); pop(old, 260); }
      ring(left, top, run.cell * .9, "#e0304f", 380);
      crumbs(left, top, { chains: "#c9d4da", consent: "#8db4ff" }[how] || "#fff", 9);
      noise.land();
      shock(9, 30);
    }));
    await rest(120);
  },
  async shuffle({ places }) {
    const { pieces } = run;
    noise.shuffle();
    if (!run.casting) say(quip(SAYINGS.shuffle));
    run.board = places.map(({ id }) => id);
    await Promise.all(places.map(({ id, kind }, at) => {
      const piece = pieces.get(id), { x, y } = piece, [x2, y2] = place(at), way = Math.atan2(y - 4, x - 4), far = Math.hypot(x - 4, y - 4);
      return glide(760, z => {   // einmal im Kreis umgerührt
        const s = smooth(z), whirl = Math.sin(s * Math.PI) * .75, spin = way + s * Math.PI * 2;
        piece.x = (x + (x2 - x) * s) * (1 - whirl) + (4 + Math.cos(spin) * far) * whirl;
        piece.y = (y + (y2 - y) * s) * (1 - whirl) + (4 + Math.sin(spin) * far) * whirl;
        piece.turn = s * Math.PI * 2;
        if (z > .5) piece.kind = kind;
      }, Math.random() * 60).then(() => { piece.turn = 0; });
    }));
  },
  async moves({ more }) {
    noise.magic();
    for (let i = 0; i < more; i++) { drawMoves(Number(run.tally.dataset.left) + 1); noise.tick(); await rest(90); }
  },
};

/** Was zu sehen und zu hören ist, wenn etwas zündet */
function blast(power, at, cells, wide) {
  const [x, y] = spot(at);
  if (power === "row" || power === "col") { ray(at, power); noise.beam(); shock(7); }
  if (power === "move") { ray(at, "row", 1.5); noise.beam(); shock(9, 40); }
  if (power === "cross") { ray(at, "row", wide * 1.3); ray(at, "col", wide * 1.3); noise.beam(); if (wide > 1) noise.boom(1.3); shock(wide > 1 ? 20 : 12, 60); }
  if (["bomb", "blast", "expunge"].includes(power)) {
    const big = power === "bomb" ? 1.9 : 3.3;
    ring(x, y, run.cell * big, "#fff", 380, .5);
    ring(x, y, run.cell * big * 1.15, "#ff8a3c", 520, .35, 50);
    crumbs(x, y, "#ffd21f", 18, 2);
    crumbs(x, y, "#ff5d1f", 14, 1.6);
    noise.boom(big / 2);
    shock(big * 6, 50);
    if (power !== "bomb" || Math.random() < .3) say(quip(SAYINGS.boom));
  }
  if (power === "all" || power === "search") {
    cells.forEach((to, i) => { bolt(at, to, i * 22); if (i < 14) noise.zap(i * .022); });
    ring(x, y, run.cell * 2, "#cdb0ff", 500);
    shock(9, 30);
  }
  if (power === "world") {
    for (let i = 0; i < 4; i++) ring(x, y, run.cell * SIZE * (.5 + i * .25), COLORS[i], 700, .6, i * 90);
    noise.boom(2);
    noise.burp(1.1, .25);
    shock(26, 120);
    say(quip(SAYINGS.boom));
  }
}

// --- Rundherum ---

const say = text => { if (run) { run.banter.textContent = text; run.spoke = performance.now(); } };
/** Beiläufiges: nur, wenn das Letzte schon zu lesen war. Lange Ketten ließen die Sprechblase sonst flackern */
const chat = lines => { if (!(performance.now() - run.spoke < CALM)) say(quip(lines)); };
function gain(points) {
  const from = run.score;
  run.score += points;
  const to = run.score, { stars } = match.goal, full = stars[1] * 1.08, { base } = run;
  glide(420, z => {
    const now = Math.round(from + (to - from) * z);
    run.figure.textContent = number.format(now);
    run.bar.style.width = Math.min(100, (now - base) / full * 100) + "%";
  });
  brag(from, to);
  if (match.goal.calories) { const chip = run.aims.firstChild; chalk(chip, Math.max(match.left().calories, Number(chip.dataset.left) - match.raw(points))); }
  stars.forEach((least, i) => { if (from - base < least && to - base >= least) { run.marks[i].classList.add("lit"); noise.star(i); } });
}
/** Mitten im Spiel am alten Rekord vorbei */
function brag(from, to) {
  const { record } = run;
  if (record && !run.bought && from <= record && to > record) { shout(t("Rekord!"), "#f7c232", true); say(quip(SAYINGS.record)); noise.star(3); run.trophy.classList.add("lit"); bump(run.trophy); }
}
function drawMoves(n) {
  run.tally.textContent = number.format(n);
  run.tally.dataset.left = n;
  run.lid.classList.toggle("few", n <= (run.few ?? 5) && !match?.won);
  bump(run.lid);
}
/** Eine Marke: was noch fehlt, oder ein Haken */
function chalk(chip, left) {
  chip.dataset.left = left;
  chip.lastChild.textContent = left ? number.format(left) : "✓";
  chip.classList.toggle("done", !left);
}
/** Der Endgegner verliert Kalorien */
function wound(points) {
  const chip = run.aims.firstChild, before = Number(chip.dataset.left), now = Math.max(0, Math.min(match.goal.boss, before - points)), least = match.goal.boss * .3;
  if (!before) return;
  chalk(chip, now);
  chip.style.setProperty("--life", now / match.goal.boss);
  if (!calm.matches) chip.animate([{ transform: "none" }, { transform: "translateX(-5px) rotate(-3deg)" }, { transform: "translateX(5px) rotate(3deg)" }, { transform: "none" }], { duration: 200 });
  if (now && now < least && before >= least) { say(SAYINGS.weak[0]); noise.growl(); }
}
const bump = node => { if (!calm.matches) node?.animate([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 220 }); };

/** Was noch zu tun ist, als Marken neben dem Feld. only: nur diese ist gerade angekommen */
function count(only) {
  const left = goals();
  left.forEach(({ left }, i) => {
    if (only !== undefined && only !== i) return;
    const chip = run.aims.children[i], now = only !== undefined && left ? Math.max(left, Number(chip.dataset.left) - 1) : left;
    if (Number(chip.dataset.left) === now) return;
    chalk(chip, now);
    if (match.goal.boss) chip.style.setProperty("--life", now / match.goal.boss);
    bump(chip);
  });
}
function goals(of = match) {
  const { eat, aspic, locks, spam, offers, solid, letters, calories, boss } = of.left(), { goal } = of;
  if (goal.boss) return [{ left: boss, name: t("Endgegner {0}", foeName(run.number) || MAILS[(run.number - 1) % MAILS.length][0]), shapes: foe(run.number), boss: true }];
  return [...eat.map(([kind, left]) => ({ left, name: NAMES[dishes[kind]], shapes: ART[dishes[kind]] })), ...goal.spam ? [{ left: spam, name: t("Spammails"), shapes: MAIL }] : [],
    ...goal.aspic ? [{ left: aspic, name: t("Sülze"), shapes: ASPIC }] : [], ...goal.locks ? [{ left: locks, name: t("Kettenbriefe"), shapes: CHAIN }] : [],
    ...goal.offers ? [{ left: offers, name: t("Angebote"), shapes: OFFER }] : [], ...goal.solid ? [{ left: solid, name: t("Unverdauliches"), shapes: STUFF[0] }] : [],
    ...goal.letters ? [{ left: letters, name: t("Omas Briefe"), shapes: LETTER }] : [], ...goal.calories ? [{ left: calories, name: t("Fehlende Kalorien"), shapes: HUNGER }] : []];
}
const brute = n => course.boss(n) && course.chapter(n) !== course.MASH;   // im Finale zählt die Marke Firmen, die hat keinen Lebensbalken
/** shapes: ein Bild oder eine Liste von Bildern. Die stehen dann als Kugeln da, wie auf dem Brett der Kanone */
const chips = list => list.map(({ left, name, shapes, boss, text, many = Array.isArray(shapes[0][0]) }) => el("li", { title: name, "data-left": left, className: boss ? "boss" : many ? "balls" : "" }, ...(many ? shapes : [shapes]).map(one => picture(one)), el("span", { className: "unseen", textContent: name + ": " }), el("b", { textContent: text ?? number.format(left) })));

// Das Terminal: Was hier läuft, läuft nur hier.
function print(text, kind = "") {
  const line = el("p", { className: kind, textContent: text });
  run.terminal.append(line);
  while (run.terminal.children.length > 40) run.terminal.firstChild.remove();
  run.terminal.scrollTop = run.terminal.scrollHeight;
  return line;
}
const tag = () => "a" + String(++run.tag).padStart(3, "0");
async function type(text) {
  const line = print("", "typed");
  for (let i = 1; i <= text.length; i++) {
    line.textContent = text.slice(0, i);
    if (i % 2) noise.key();
    if (i % 2 || i === text.length) await rest(calm.matches ? 1 : 22);
  }
  run.terminal.scrollTop = run.terminal.scrollHeight;
}

let pixel = false;
function blocky() {
  pixel = !pixel;
  noise.chip(pixel);
  measure();
  if (match) drawSpells();
  return pixel;
}
const tube = () => run.tray.classList.toggle("tube");
/** Jemand hat selbst etwas eingetippt. Was es alles versteht, steht in shell.js. */
async function command(event) {
  event.preventDefault();
  const here = run, { cli } = here, line = cli.value;
  if (!line.trim()) return;
  cli.value = "";
  noise.open();
  print("> " + line, "typed");
  try { shell ??= await import("./shell.js"); } catch { shell = null; print(t("Das Terminal ist gerade verstopft.")); return; }
  if (run !== here) return;
  const before = saved.lore.length;
  const lines = shell.answer(line, {
    lore: saved.lore, moves: match ? match.moves : Number(run.tally.dataset.left), place: Math.floor((course.place(run.number) - 1) / 12) % 3, level: course.total(saved) + 1, pixel: blocky, tube,
    cast(name) { if (name === "filter" ? !filing() : SINCE[name] > skill()) return "sealed"; if (name !== "noop" && (!run.started || run.busy)) return run.started ? "busy" : "no"; choose(name); return "yes"; },
    eat() { chomp(); noise.crunch(3, 4); }, boom() { shock(16); noise.boom(1); }, sparkle() { rain(); noise.magic(); }, cheer() { hop(); noise.cheer(2); },
  });
  for (const one of lines) print("* " + one, one === lines[0] ? "" : "good");
  run.cli.classList.toggle("root", saved.lore.length >= shell.SECRETS);
  run.spoken.textContent = lines.join(" ");
  if (saved.lore.length !== before) { dirty = true; keep(); }
  for (const one of honours()) { print(`* OK [MEDAL] ${t("Neue Medaille: {0}", honour(one))}`, "good"); noise.win(); rain(true); }
}
/** Welche Medaillen seit dem letzten Nachsehen dazukamen */
function honours() {
  const now = earned([haul(saved)]), fresh = now.filter(one => !run.earned.includes(one));
  run.earned = now;
  return fresh;
}

/** Manchmal ist es eine, die wirklich kam: Dann steht da der Absender, den der Filter in den letzten Wochen aussortiert hat. */
function caught() {
  const dots = state.dots.filter(dot => dot.from && kindOf(dot) === "spam");
  return dots.length && Math.random() < .25 ? some(dots) : null;
}

/** Eine Spammail ist gefressen: Ihr Umschlag geht kurz auf, und eine neue kommt ins Album */
function eatMail(at, wait) {
  const missing = [...MAILS.keys()].filter(i => !saved.mails.includes(i)), fresh = missing.length > 0 && Math.random() < .5, which = fresh ? some(missing) : some([...MAILS.keys()]), isNew = !saved.mails.includes(which), real = isNew ? null : caught();
  const mine = goals().findIndex(({ shapes }) => shapes === MAIL), [from, subject] = real ? [t("Echter Spam vom {0}, angeblich von", shortDay.format(real.ts * 1000)), real.from] : MAILS[which], special = isNew || Boolean(real);
  if (isNew) { saved.mails.push(which); dirty = true; }
  fly(run.mail, spot(at), run.aims.children[mine], wait + 60, () => count(mine));
  print(`* ${at + 1} FETCH (ENVELOPE (${real ? `"" "${real.from}"` : `"${subject}" "${from}"`}))`);
  glide(1, () => {}, wait).then(() => {
    if (!run) return;
    noise.letter(special);
    if (run.letter && !special) return;   // eine wird schon gezeigt, neue und echte gehen vor
    run.letter?.remove();
    const box = run.letter = el("div", { className: "letter" + (special ? " new" : ""), "aria-hidden": "true" }, el("span", {}, el("b", { textContent: from }), isNew ? el("em", { textContent: t("Neu im Album") }) : null), el("strong", { textContent: subject }), el("i", { textContent: t("Gefressen") }));
    run.desk.append(box);   // über dem Terminal stört sie weder das Feld noch die Zauber
    if (real) say(quip(SAYINGS.real)); else if (Math.random() < .3) say(quip(SAYINGS.mail));
    setTimeout(() => { box.remove(); if (run?.letter === box) run.letter = null; }, special ? 2300 : 1500);
  });
}

/** Zu sehen ist, was schon da ist, und als Vorgeschmack der nächste, versiegelt */
function drawSpells() {
  const next = SPELLS.find(name => SINCE[name] > skill());
  const spent = course.dish(run.number) || Boolean(match?.purse && run.casts >= casts());   // im Endloslauf sind nur ein paar Zauber erlaubt, beim Tagesgericht gar keine
  if (run.refile.hidden !== !filing()) run.refile.hidden = !filing();
  run.refile.setAttribute("aria-disabled", !match?.refilters);
  run.refile.classList.toggle("none", !match?.refilters);
  run.refile.querySelector("b").textContent = number.format(match?.refilters || 0);
  run.refile.setAttribute("aria-pressed", run.aim === "filter");
  for (const [name, button] of Object.entries(run.spells)) {
    const free = run.free === name, left = (saved.spells[name] || 0) + free, sealed = SINCE[name] > skill();
    if (button.classList.contains("sealed") !== sealed) {
      button.classList.toggle("sealed", sealed);
      button.querySelector("code").textContent = sealed ? "???" : name.toUpperCase();
      button.querySelector("small").textContent = button.title = sealed ? t("ab Level {0}", SINCE[name]) : MAGIC[name].does;
    }
    button.setAttribute("aria-disabled", sealed || spent);   // Antippen geht trotzdem, dann sagt choose(), warum nicht
    button.hidden = sealed && name !== next;
    button.classList.toggle("none", !left);
    button.classList.toggle("gratis", free);
    if (!free) button.classList.remove("beckons");
    button.querySelector("b").textContent = number.format(left);
    button.setAttribute("aria-pressed", run.aim === name);
  }
}
/** Fünf in einer Reihe bringen einen Zauberbefehl, ein gewonnenes Level auch */
function gift(at, name = some(known(skill()))) {
  if (!name) return;   // ganz am Anfang gibt es noch keine
  saved.spells[name] = Math.min(99, (saved.spells[name] || 0) + 1);
  dirty = true;
  const [x, y] = at === undefined ? [innerWidth / 2, innerHeight / 2] : spot(at);
  floating("+1 " + name.toUpperCase(), x, y - run.cell * .5, run.cell * .55, "#a5e3c4", 1300, 200);
  drawSpells();
  bump(run.spells[name]);
  if (at !== undefined && Math.random() < .5) say(quip(SAYINGS.gift));   // sonst bleibt stehen, was zum Fünfer gesagt wurde
}

// --- Spielen ---

const target = (spell, at) => spell === "search" || spell === "filter" ? match.cells.flatMap(({ kind }, i) => kind >= 0 && kind === match.cells[at].kind ? [i] : []) : spell === "move" ? Array.from({ length: SIZE }, (_, i) => rows(at) * SIZE + i) : match.around(at, 2, true);

/** Omas Brief zittert, solange daneben etwas liegt, das Dieter nach der nächsten Reihe allein holt */
function worry() {
  const ripe = i => { const { kind } = match.cells[i]; return kind >= 0 && match.taught[kind] === match.need(kind) - 1; };
  run.worried = new Set(match.cells.flatMap(({ dear, id }, at) => dear && match.beside(at).some(ripe) ? [id] : []));
}
/** Spielt Schritte ab und sieht danach nach, ob es vorbei ist. Solange ist das Feld gesperrt. */
async function act(steps) {
  run.busy = true;
  run.picked = 0;
  bored = 0;
  try { await play(steps); } catch (error) { return crash(error); }
  if (!run) return;
  count();
  confess();
  worry();
  if (match.won && match.goal.boss) await knockout();
  if (!run) return;
  if (match.won) return finish().catch(crash);
  if (!match.moves) return lose();
  run.busy = false;
  const { wish } = run;
  run.wish = null;
  if (wish) draw(...wish);
}
const CHEATS = 9;   // ab diesem Level steht der Zeiger da. Bis dahin bringt jedes schon etwas anderes Neues
/** Das Spiel schummelt (match.js, steer), und es gibt es zu: im Terminal, am Zeiger und mit einem Spruch. */
function confess() {
  const { luck } = match, now = luck > .35 ? "easier" : luck < -.35 ? "harder" : "";
  run.needle.style.left = 50 + luck * 48 + "%";
  if (course.step(run.number) < CHEATS) return;   // die ersten Level sollen niemanden fürs Gelingen tadeln
  if (now && now !== run.rigged && !match.won && match.moves) {
    print(`* FLAGS (\\Rigged \\${now === "easier" ? "Easier" : "Harder"})`);
    say(quip(SAYINGS[now]));
  }
  run.rigged = now;
}
function draw(a, b) {
  if (run.busy) { run.wish = [a, b]; return; }   // schon den nächsten Zug gemacht, während es noch kracht
  const before = match.moves, steps = match.swap(a, b);
  if (!steps.length) {   // ins Loch lässt sich nichts schieben
    if (match.cells[a].dear || match.cells[a].solid) { noise.refuse(); say(t("Da ist ein Loch. Räum darunter ab, dann rutscht es durch.")); }
    return;
  }
  if (steps[0].what !== "refuse") {
    const now = before - 1;   // was der Zug sonst noch kostet oder bringt, zeigen erst die Schritte
    drawMoves(now);
    noise.rushed(now <= 5);
    if (now === 5 && !match.won) { say(quip(SAYINGS.few)); noise.alarm(); }
  }
  act(steps).then(() => { speak(); beckon(); });
}
/** Nach dem dritten Zug winkt der neue Zauber, bis er einmal benutzt ist */
function beckon() {
  const name = run?.started && !run.busy && !run.wish && taste(run.number);
  if (!name || run.free !== name || ++run.tries < 3) return;
  run.spells[name].classList.add("beckons");
  if (run.tries === 3 || run.tries === 7) say(MAGIC[name].aim ? t("Tipp auf {0}, dann aufs Feld. Kostet nichts.", name.toUpperCase()) : t("Tipp auf {0}. Kostet nichts.", name.toUpperCase()));
}
async function cast(name, at) {
  const { type: words, echo, answer } = MAGIC[name], mine = tag(), before = match.moves, here = run;
  run.busy = run.casting = true;
  run.aim = "";
  run.sparks = [];   // der Name des vorigen Zaubers stünde sonst über der Ansage
  drawSpells();
  const strength = saved.plain ? 1 : await contest(here);
  if (run !== here || strength === null) return;
  weak = strength ? 0 : weak + 1;
  run.field.focus({ preventScroll: true });
  if (run.free === name) run.free = "";
  else saved.spells[name] = Math.max(0, saved.spells[name] - 1);   // vielleicht hat ihn derweil ein anderes Gerät verbraucht
  run.casts++;
  dirty = true;
  drawSpells();
  const line = `${mine} ${words(at, match.cells[at] || {})}`;
  if (saved.plain) await type(line); else print(line, "typed");   // nach dem Minispiel hat man genug gewartet
  const steps = match.cast(name, at, strength), hit = steps[0].gone?.map(one => one.at + 1) || steps[0].made?.map(one => one.at + 1) || [];
  print(`* OK [STRENGTH ${strength + 1}/3]`);
  for (const line of echo(hit)) print("* " + line);
  noise.magic();
  shout(name.toUpperCase(), "#a5e3c4");
  if (match.moves === before) drawMoves(before);
  await act(steps);
  if (!run) return;
  run.casting = false;
  print(`${mine} OK ${some(answer)}`, "good");
  if (weak === 3) say(t("Minispiele liegen dir nicht? In der Speisekarte gibt es einen Schalter: Zaubern ohne Minispiel."));
  speak();
}
let weak = 0;   // so oft ging das Minispiel gerade hintereinander daneben
/** Drei Sekunden Können vor jedem Zauber. Klemmt das Minispiel, wirkt der Zauber ganz normal. last: der letzte Schlag, siehe knockout */
async function contest(here, last, more = {}) {
  if (document.activeElement === here.cli) (here.other ? here.tray.querySelector(".arena") : here.field)?.focus({ preventScroll: true });   // sonst verdeckt am Handy die Tastatur das Minispiel
  try {
    micro ??= await import("./micro.js");
    if (run !== here) return null;
    const how = { pace: course.chapter(run.number) === course.MASH ? 1.25 : Math.min(1.45, 1 + course.step(run.number) * .01), keys: run.keyed, say: text => { here.spoken.textContent = text; } };
    return await (last ? micro.finale(here.tray, last.level || run.number, { ...how, ...last }) : micro.duel(here.tray, { ...how, ...more }));
  } catch (error) {
    console.error(error);
    return last ? -1 : 1;
  }
}
/** Kündigt das Minispiel zum Schluss an und ist weg, bevor dessen Ansage kommt */
const announce = () => { shout(t("Letzter Schlag!"), "#ff5d73", false, BLOW + 100); noise.growl(); };
/** Der letzte Schlag: Ist der Balken eines Endgegners leer, kommt vor der Feier sein eigenes Minispiel (micro-boss.js). Gelingt es, gibt
 * es Kalorien dazu. Misslingt es, rappelt er sich einmal mit einem kleinen Rest auf. Beim zweiten Mal, ohne Züge oder wenn etwas klemmt,
 * bleibt er so oder so liegen. Wer mittendrin geht, hat gewonnen, siehe leave. */
async function knockout() {
  if (saved.plain) return;
  const here = run, { boss } = match.goal, sure = Boolean(match.risen) || !match.moves;
  here.final = true;
  announce();
  await rest(BLOW);
  const how = run === here ? await contest(here, { sure }) : null;
  if (run !== here) return;
  here.final = false;
  here.field.focus({ preventScroll: true });
  if (how > 0) {
    const more = match.earn(how * 1000), [x, y] = spot(27);
    gain(more);
    floating("+" + number.format(more), x, y, here.cell, "#ffd21f", 1100, 80);
    shout(t("Knock-out!"), "#a5e3c4");
    say(how > 1 ? t("Das saß! Da steht so schnell nichts wieder auf.") : t("Umgefallen ist umgefallen."));
    print(`* BYE ${t("Der Gegner hat sich abgemeldet.")}`, "good");
    noise.boom(1.6);
    noise.cheer(3);
    shock(24, 90);
    if (!calm.matches) here.aims.firstChild.animate([{ transform: "none" }, { transform: "translateY(-60px) rotate(200deg) scale(1.3)" }, { transform: "translateY(0) rotate(360deg)" }], { duration: 900, easing: "ease-in-out" });
    await rest(900);
  } else if (!how && !sure && !here.booked) {
    match.risen = true;
    match.hurt = boss - Math.ceil(boss * .05);
    count();
    shout("GRRR!", "#ff5d73");
    say(t("Da zuckt noch etwas! Ein kleiner Rest ist noch übrig."));
    noise.growl();
    await rest(500);
  }
}
/** NOOP tut nichts. Wer trotzdem dranbleibt, wird belohnt, einmal. */
async function nothing() {
  if (run.busy || !run.started) return;
  run.busy = true;
  const mine = tag();
  await type(mine + " NOOP");
  if (!run) return;
  const text = generous || run.idle < NOTHING.length - 1 ? NOTHING[Math.min(run.idle, NOTHING.length - 1)] : NOTHING[1];
  print(`${mine} OK ${text}`, "good");
  say(text);
  if (++run.idle === NOTHING.length && generous) { generous = false; noise.win(); rain(true); for (const name of known(skill())) gift(undefined, name); }
  act([]);
}
/** So viele Zauber gehen in einem Endloslauf */
const casts = () => CASTS + 2 * (run.sides.spice || 0);
/** Gibt es in diesem Level einen Filter? */
const filing = () => Boolean(match && course.step(run.number) >= SUSPECT);
/** Eine andere Sorte auf den Filter, siehe REFILTERS */
async function refile(at) {
  const { kind } = match.cells[at], here = run;
  if (!match.refilter(kind)) { noise.refuse(); say(kind >= 0 ? t("Die steht schon auf dem Filter.") : t("Das ist keine Sorte. Zeig auf ein ganz normales Teil.")); return; }
  run.aim = "";
  run.busy = true;
  drawSpells();
  noise.stamp();
  if (!calm.matches) run.shake = Math.max(run.shake, 5);
  const { cell, stamp } = run;
  if (!calm.matches) target("filter", at).forEach((i, n) => { const [x, y] = spot(i); show(240, (ctx, z) => { const big = cell * (2.4 - 1.4 * z * z); ctx.globalAlpha = Math.min(1, z * 3); ctx.drawImage(stamp, x - big / 2, y - big / 2, big, big); }, n * 22); });
  say(some([t("Umgestempelt. Ich halte mich an die neue Dienstanweisung."), t("Ach, DIE Sorte ist Spam. Sag das doch gleich."), t("Neue Sorte, neuer Appetit.")]));
  const mine = tag();
  await type(`${mine} SETFILTER "${word[dishes[kind]]}"`);
  if (run !== here) return;
  print(`* FILTER ON "${word[dishes[kind]]}"`, "good");
  act([]);
}
/** Gezielt und getroffen, außer SEARCH soll etwas suchen, das zu keiner Sorte gehört */
function shoot(at) {
  if (run.busy) return;
  if (run.aim === "filter") { refile(at).catch(crash); return; }
  const { kind, solid } = match.cells[at];
  if (run.aim !== "search" || kind >= 0) { cast(run.aim, at); return; }
  noise.refuse();
  say(match.cells[at].dear ? t("Das ist Omas Brief. Den suchen wir nicht, den lesen wir.") : solid ? SAYINGS.tough[0] : t("SEARCH braucht eine Sorte. Zeig auf ein ganz normales Teil."));
}
function choose(name) {
  if (!match) return;   // gezaubert wird nur in Dreierlei
  if (name === "noop") return nothing();
  if (SINCE[name] > skill()) { noise.refuse(); say(t("Den Zauber kann ich noch nicht. Der kommt ab Level {0}.", SINCE[name])); return; }
  if (run.busy || !run.started) return;
  if (name === "filter") {
    if (!filing() || !match.refilters) { noise.refuse(); say(t("Mehr als zweimal umstempeln gibt der Dienstweg nicht her.")); return; }
    aimWith(name);
    return;
  }
  if (course.dish(run.number)) { noise.refuse(); say(t("Zum Tagesgericht gibt es keine Zauber. Alle bekommen denselben Teller.")); return; }
  if (match.purse && run.casts >= casts()) { noise.refuse(); say(run.sides.spice ? t("Das Gewürzregal ist leer.") : t("Drei Zauber je Lauf. Mehr gibt die Küche nicht her.")); return; }
  if (!saved.spells[name] && run.free !== name) { noise.refuse(); say(SAYINGS.empty[0]); return; }
  if (!MAGIC[name].aim) return cast(name, 0);
  aimWith(name);
}
function aimWith(name) {
  run.aim = run.aim === name ? "" : name;
  run.picked = 0;
  run.over = run.aim ? run.cursor : -1;
  noise.pick();
  drawSpells();
  say(run.aim === "filter" ? t("Welche Sorte ist ab jetzt Spam?") : run.aim ? t("Zeig mir, wohin damit.") : opener());
  if (run.aim) run.field.focus({ preventScroll: true });
}

// --- Finger, Maus und Tastatur ---

function under(event) {
  const x = Math.floor((event.clientX - run.left) / run.cell), y = Math.floor((event.clientY - run.top) / run.cell);
  return x >= 0 && y >= 0 && x < SIZE && y < SIZE ? y * SIZE + x : -1;
}
function press(event) {
  if (run.feast || match && run.busy && run.started) run.hurry = true;
  if (!run.started || event.button) return;
  locate();
  const at = under(event);
  if (at < 0) return;
  bored = 0;
  run.keyed = false;
  run.cursor = at;
  if (run.aim) { shoot(at); return; }
  const before = run.board.indexOf(run.picked);
  if (run.picked && near(before, at)) { run.picked = 0; draw(before, at); return; }
  run.picked = run.board[at];
  run.from = at;
  run.finger = event.pointerId;
  noise.pick();
  run.field.setPointerCapture?.(event.pointerId);
}
function letGo(event) { if (run && event.pointerId === run.finger) run.from = -1; }
function drag(event) {
  if (!run) return;
  if (run.aim) { run.over = under(event); return; }
  if (run.from < 0 || event.pointerId !== run.finger) return;   // ein zweiter Finger zählt nicht mit
  const [x, y] = spot(run.from), dx = event.clientX - x, dy = event.clientY - y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < run.cell * .55) return;
  const to = Math.abs(dx) > Math.abs(dy) ? run.from + Math.sign(dx) : run.from + Math.sign(dy) * SIZE, from = run.from;
  run.from = -1;
  run.picked = 0;
  if (to >= 0 && to < CELLS && near(from, to)) draw(from, to);
}
const SECRET = "ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a".split(" ");
let typed = 0;
function keys(event) {
  run.keyed = true;
  typed = event.key === SECRET[typed] ? typed + 1 : event.key !== SECRET[0] ? 0 : typed === 2 ? 2 : 1;   // dreimal hoch zählt wie zweimal
  if (typed === SECRET.length) { typed = 0; print("* " + (blocky() ? t("Ab jetzt hat alles Ecken.") : t("Und wieder rund.")), "good"); noise.magic(); }
  const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SIZE, ArrowDown: SIZE }[event.key], { cursor } = run;
  if (event.key === "Escape" && (run.aim || run.picked)) { run.aim = ""; run.picked = 0; drawSpells(); return; }
  if (run.feast && ["Enter", " "].includes(event.key)) { event.preventDefault(); run.hurry = true; }
  if (!run.started) return;
  if (by) {
    event.preventDefault();
    const to = cursor + by;
    if (to < 0 || to >= CELLS || !near(cursor, to)) return;
    const { picked } = run;
    run.cursor = to;
    if (picked) { run.picked = 0; draw(cursor, to); return; }
    if (run.aim) run.over = to;
    const { id, kind, power, locked, spam, timer, solid, dear, wall } = match.cells[to];
    run.spoken.textContent = [wall ? t("Lücke") : spam ? t("Spammail") : dear ? t("Omas Brief") : solid ? STUFF_NAMES[id % STUFF.length] : NAMES[dishes[kind]], power && POWERS[power], locked && t("Kettenbrief"), match.taught[kind] && t("{0} von {1} gelernt", match.taught[kind], match.need(kind)), timer && (match.goal.trick ? t("Einwilligung, gilt in {0} als erteilt", plural(timer, "Zug", "Zügen")) : t("Angebot, läuft in {0} ab", plural(timer, "Zug", "Zügen"))), run.aspic[to] && t("Sülze"), t("Zeile {0}, Spalte {1}", rows(to) + 1, to % SIZE + 1)].filter(Boolean).join(", ");
  } else if (event.key === " " || event.key === "Enter") {
    event.preventDefault();
    if (event.repeat) return;   // wer die Taste hält, greift nicht zehnmal zu
    if (match.cells[cursor].wall) { noise.refuse(); return; }
    if (run.aim) { shoot(cursor); return; }
    run.picked = run.picked ? 0 : run.board[cursor];
    noise.pick();
  }
}
/** Für Vorleseprogramme: wie es nach dem Zug steht */
function speak() {
  if (run?.started && match) run.spoken.textContent = [t("{0} Züge übrig", number.format(match.moves)), ...goals().map(({ left, name }) => `${name}: ${number.format(left)}`), t("{0} Kalorien", number.format(match.score))].join(", ");
}
/** Wer lange überlegt, bekommt einen Wink */
function nudge() {
  if (again && performance.now() > again) keep();
  if (run?.started ? !run.busy : run?.renew) { if (harvest() && !run.started) { run.renew(); say(sentences(t("Der Filter hat gerade echten Spam gefressen!"), t("Das kommt in den Vorrat."))); } }
  if (!match || !run?.started || run.busy || run.picked || document.hidden || ++bored < 7) return;
  bored = 0;
  const [best] = match.hints();
  if (!best) return;
  const dice = Math.random();
  if (dice < .2) { noise.rumble(); shock(7); say(quip(SAYINGS.belly)); } else if (dice < .6) say(quip(SAYINGS.hint));
  for (const at of best.slice(0, 2)) { const piece = run.pieces.get(run.board[at]); glide(900, z => { piece.turn = Math.sin(z * Math.PI * 6) * .2 * (1 - z); }); }
}

// --- Züge nachlegen ---

/** Für jede echte Spammail, die der Filter gefressen hat, gibt es einen Zug: mitten im Spiel sofort, sonst in den Vorrat. */
function harvest() {
  const { eaten } = state.overview.total, fresh = eaten - saved.counted;
  if (fresh >= 0) run.less = null;
  if (!fresh) return 0;
  if (fresh < 0 && (run.less ||= state.overview) === state.overview) return 0;   // vielleicht ist nur die Übersicht älter als der Spielstand. Das weiß die nächste
  saved.counted = eaten;
  dirty = true;
  if (fresh < 0) return 0;   // das Gelernte wurde gelöscht, die Zählung fängt von vorn an
  // Mitten im Level hilft es sofort, in jedem Spiel mit dem, was dort knapp ist. Was zu viel ist, kommt in den Vorrat.
  const used = !run.started ? 0 : match ? Math.min(fresh, 5) : run.fed?.(fresh) || 0, room = Math.min(fresh - used, FULL - saved.moves);
  saved.moves += room;
  stowed += room;
  run.brought = (run.brought || 0) + fresh;
  if (!run.started) return room;
  const extra = used * (run.other === "belt" ? 5 : 1);
  say(run.other === "clicker" ? sentences(t("Der Filter hat gerade echten Spam gefressen!"), t("Das gibt Geld in die Kasse.")) : used ? sentences(t("Der Filter hat gerade echten Spam gefressen!"), t("Dafür gibt es {0} extra.", amount(extra))) : sentences(t("Der Filter hat gerade echten Spam gefressen!"), t("Das kommt in den Vorrat.")));
  print(`* ${eaten} EXISTS`);
  noise.letter(true);
  for (let i = 0; i < Math.min(5, fresh); i++) fly(run.mail, [innerWidth - 50, 30], run.lid, i * 120);
  if (used) shout("+" + number.format(extra), "#a5e3c4");
  if (match) { match.moves += used; act([{ what: "moves", more: used }]); }
  return used + room;
}
/** Zu jedem Abschnitt der Karte gehört ein Stück, und die Endgegner haben ihr eigenes */
const TUNES = [["shanty", "calypso", "fog", "noreply"], ["spa", "lift", "seventies", "modem"], ["polka", "waltz", "cha", "gall"]];
/** Im Finale hat jede Firma ihr eigenes. Der Marsch kommt dreimal, jedes Mal mit mehr Blech, siehe stage in noise.js. */
const PARADE = ["march", "shanty", "calypso", "noreply", "lift", "march", "spa", "modem", "seventies", "polka", "march", "mash"];
function song() {
  const n = run.number, c = course.chapter(n), k = course.place(n), part = Math.floor((k - 1) / 12);
  if (c === course.MASH) return PARADE[k - 1];
  return n === 24 ? "consent" : n === 72 ? "vikings" : n === 108 ? "tango" : TUNES[c][course.boss(n) ? 3 : course.endless(n) ? k % 3 : part];
}
/** Weiter im Level, mit mehr Zügen */
async function resume(more = 0) {
  run.card.hidden = true;
  run.renew = null;
  run.started = run.going = true;
  run.fared = "left";
  noise.music(saved.music, song());
  if (run.other) { run.tray.querySelector(".arena")?.focus({ preventScroll: true }); run.extra?.(more); run.extra = null; return; }
  run.field.focus({ preventScroll: true });
  if (!more) { run.busy = false; return; }
  match.moves += more;
  noise.rushed(match.moves <= 5);
  await act([{ what: "moves", more }]);
  speak();
}
/** Womit es weitergeht, wenn etwas ausgeht: Vorrat, Zauberbefehl, Laden, Reklame */
function supplies() {
  const { moves, spells } = saved, out = [], little = run.other ? Math.ceil(run.per / 3) : 3, least = run.other ? HELPING : 1;
  if (moves >= least) out.push(button(run.other ? t("{0} aus dem Vorrat (kostet {1} Züge)", amount(run.per), HELPING) : t("{0} aus dem Vorrat", amount(Math.min(HELPING, moves))), () => { const more = Math.min(HELPING, saved.moves); if (more < least) return run.renew(); saved.moves -= more; dirty = true; resume(exchange(more)); }));
  if (match && (spells.idle || run.free === "idle")) out.push(button(t("IDLE einsetzen"), () => { resume(); cast("idle", 0); }));
  out.push(button(t("Zum Laden"), shop));
  if (!run.watched) out.push(button(t("Reklame ansehen: {0}", amount(little)), () => { run.watched = true; fair.advert(g, () => resume(little), el("p", { className: "gifts" }, el("code", { textContent: amount(little) }))).catch(crash); }));
  out.slice(1).forEach(one => { one.className = "solid pale"; });
  return el("div", { className: "actions supplies" }, ...out);
}
const larder = () => el("p", { className: "help", textContent: saved.moves ? t("Im Vorrat: {0}. Für jede echte Spammail, die der Filter frisst, kommt ein Zug dazu.", number.format(saved.moves)) : t("Der Vorrat ist leer. Für jede echte Spammail, die der Filter frisst, kommt ein Zug hinein.") });
function reload() {
  if (!run.started || run.busy || run.other === "clicker") return;   // der Betrieb verdient selbst
  if (course.apart(run.number)) return say(course.dish(run.number) ? t("Zum Tagesgericht gibt es keinen Vorrat. Alle bekommen denselben Teller.") : t("Endlos heißt: ohne Nachschlag."));
  if (run.extra) return scrape();   // die Frage steht noch, und wer hier „Weiterspielen“ drückt, meint nicht „Aufgeben“
  if (!match) {   // die anderen Spiele fragen selbst, wenn etwas fehlt. Hier steht nur, wie es um den Vorrat bestellt ist.
    noise.pick();
    return card(el("h2", { textContent: t("Vorrat") }), larder(), el("p", { textContent: t("Geht dir etwas aus, hilft der Vorrat: {0} Züge sind hier {1}.", HELPING, amount(run.per)) }), button(t("Weiterspielen"), () => resume()));
  }
  run.started = false;
  run.aim = "";
  drawSpells();
  noise.pick();
  refill();
}
function refill() {
  card(el("h2", { textContent: t("Züge nachlegen") }), larder(), supplies(), button(t("Weiterspielen"), () => resume(), "plain"));
  run.renew = refill;
}
function shop() {
  noise.cash();
  const dear = 10 ** run.bought, sale = fair.feast() === "sale", back = button(t("Lieber selber spielen"), () => { if (!match) scrape(); else if (match.moves) resume(); else lose(true); }, "plain");
  if (run.bought >= SOLD_OUT) return card(el("h2", { textContent: t("Ausverkauft") }), el("p", { textContent: t("Drei Einkäufe in einem Level. Auch Unsinn hat Grenzen.") }), back);
  card(el("h2", { textContent: match ? t("Zügeladen") : t("Tante-Dieter-Laden") }), el("p", { textContent: sale ? fair.FEASTS.sale : t("Weil Können völlig überschätzt wird.") }),
    el("div", { className: "shop" }, ...SHOP.map(([name, moves, price, sticker], i) => el("button", { type: "button", className: i === 2 ? "deal best" : "deal", on: { click: () => buy(exchange(moves), price * dear) } },
      el("em", { textContent: sticker }), el("strong", { textContent: name }), el("span", { textContent: amount(exchange(moves)) }), el("s", { textContent: money.format(sale ? price * dear / 100 : price * dear / 10 + 90) }), el("b", { textContent: money.format(price * dear / 100) })))),
    el("p", { className: "help", textContent: t("Alles Quatsch: Es gibt keine Kasse, und niemand will Geld oder eine Karte sehen.") }), back);
}
/** Den anderen Spielen geht am Ende etwas aus. Dann lässt sich etwas nachlegen, höchstens zweimal je Level. run.reason: woran es lag. run.hope: was das Nachlegen daran ändert */
function scrape() {
  card(el("h2", { textContent: t("Fast!") }), run.reason ? el("p", { className: "why", textContent: run.reason }) : null, run.hope ? el("p", { className: "help", textContent: run.hope }) : null, larder(), supplies(), button(t("Aufgeben"), () => resume(), "plain"));
  run.renew = scrape;
}
/** Der Einkauf: viel Getue, dann ist es geschenkt */
async function buy(more, price) {
  const mine = tag(), lines = el("div", { className: "checkout", role: "status" });
  run.bought++;
  run.tied = true;
  saved.spent = Math.min(1e15, saved.spent + price);
  dirty = true;
  card(el("h2", { textContent: t("Kasse") }), lines);
  print(mine + " AUTHENTICATE CREDITCARD", "typed");
  // Das ganze Theater nur beim ersten Mal im Level, danach kennt man die Pointe
  for (const text of run.bought > 1 ? CHECKOUT.slice(2) : CHECKOUT) { lines.append(el("p", { textContent: text })); noise.key(); noise.tick(); await rest(run.bought > 1 ? 450 : 650); if (!run) return; }
  print(`${mine} NO ${t("Karte abgelehnt. Wir nehmen nur Pfanddosen.")}`);
  noise.refuse();
  await rest(run.bought > 1 ? 150 : 400);
  if (!run) return;
  noise.cash();
  run.tied = false;
  const line = (text, sum, className = "") => el("tr", { className }, el("th", { scope: "row", textContent: text }), el("td", { textContent: money.format(sum / 100) }));
  card(el("h2", { textContent: t("Na gut, geschenkt") }),
    el("table", { className: "receipt" }, el("tbody", {}, line(amount(more), price), line(t("Mitleidsrabatt"), -price), line(t("Zu zahlen"), 0, "sum"))),
    el("p", { textContent: t("Bisher nicht ausgegeben: {0}", money.format(saved.spent / 100)) }), button(t("Quittung aufessen"), () => { noise.crunch(3, 4); chomp(); resume(more); }),
    el("p", { className: "help", textContent: t("Ein gekaufter Sieg bringt nur einen Stern. Etwas Würde muss sein.") }));
}

// --- Level ---

const drawTrophy = () => { run.trophy.lastChild.textContent = saved.best.length ? number.format(saved.best[0][0]) : "–"; };
/** Wie oft es an diesem Level schon schiefging: Danach richtet sich, wie sehr geholfen wird */
const help = n => course.fresh(saved, n) ? saved.fails[course.chapter(n)] : 0;
function begin(n, on = false) {
  if (run.fared === "lost") giveUp();
  if (!on) run.sides = {};
  if (!on) Object.assign(run, { former: course.endless(n) ? saved.endless[course.chapter(n)] : 0, entry: course.place(n) });   // der Rekord, den es zu schlagen gilt, und wo es losging
  run.halt?.abort();   // die Runde davor, falls noch eine läuft
  run.gala?.close();
  run.gala = null;
  run.other = course.game(n) === "match" ? "" : course.game(n);
  document.documentElement.classList.toggle("arcade", Boolean(run.other));
  document.documentElement.classList.toggle("mash", course.chapter(n) === course.MASH);
  run.lid.children[1].textContent = t("Züge");
  dishes = serve(n);
  const forever = course.endless(n), rest = on && match ? match.moves : 0, base = on && match ? match.score : 0;
  match = run.other ? null : new Match(level(course.step(n)), course.dish(n) ? dice(course.dayOf(n)) : Math.random, help(n));
  if (match && forever) match.carry(on ? rest + supply(course.place(n)) : START, base);
  if (match && on) match.suspect = match.guess();   // ohne Karte dazwischen kreuzt Dieter selbst an
  if (match && forever) {
    const { soup = 0, pad = 0, crust = 0, bless = 0 } = run.sides;
    match.moves += soup;
    match.refilters += pad;
    match.mercy = bless > 0;
    if (crust) match.arm(crust * 2);
  }
  if (!on) match?.arm(bonus(n));
  run.pieces = new Map(match?.cells.map((cell, at) => [cell.id, make(cell.id, at, cell)]));
  run.board = match?.cells.map(({ id }) => id) || [];
  run.aspic = [...match?.aspic || []];
  run.glides = [];
  Object.assign(run, { score: 0, started: false, going: false, renew: null, busy: true, picked: 0, from: -1, cursor: [27, 28, 35, 36, 19, 20, 26, 29, 34, 37].find(at => !match?.cells[at].wall) ?? 27, over: -1, aim: "", taught: [...match?.taught || []], worried: new Set(), wish: null, booked: null, casting: false, speed: 1, feast: false, hurry: false, idle: 0, spare: 0, number: n, bought: 0, failed: false, rigged: "", free: match && !course.dish(n) && (taste(n) || known(skill()).includes(perk()) && perk()) || "", tries: 0, tied: false, watched: false, few: 5, refills: 0, halt: null, result: null, extra: null, reason: "", again: false, bust: false, spoke: -Infinity, fed: null, per: 1, pack: false, waved: false });
  run.tray.dataset.feast = fair.feast();
  run.needle.style.left = "50%";
  run.cheat.hidden = course.step(n) < CHEATS;
  run.aims.replaceChildren(...match ? chips(goals()) : []);
  run.figure.textContent = run.other === "clicker" ? lasted(saved.firm?.time || 0) : number.format(base);
  Object.assign(run, { score: base, base, casts: on ? run.casts : 0 });
  if (match && on) run.free = "";
  run.record = course.apart(n) ? 0 : saved.best[0]?.[0] || 0;   // die Bestenliste zählt nur Level
  drawTrophy();
  run.trophy.classList.remove("lit");
  run.bar.style.width = "0";
  run.marks.forEach((mark, i) => { mark.classList.remove("lit"); mark.style.left = match ? match.goal.stars[i] / (match.goal.stars[1] * 1.08) * 100 + "%" : i ? "92.600%" : "60%"; });
  headline();
  drawMoves(match ? match.moves : 0);
  drawSpells();
  noise.rushed(false);
  run.wake = true;
}
/** So lange läuft der Betrieb schon, mit Sekunden */
const lasted = time => [...time < 3600 ? [] : [Math.floor(time / 3600)], Math.floor(time / 60) % 60, Math.floor(time) % 60].map((part, i) => i ? String(part).padStart(2, "0") : part).join(":");
function headline() {
  const open = run.other === "clicker";   // der Betrieb rechnet in Pfand, und Sterne gibt es fürs Tempo: Da hilft kein Highscore aus einem anderen Spiel
  run.trophy.hidden = open;
  run.unit.textContent = open ? t("Spielzeit") : t("Kalorien");
  run.lid.classList.toggle("dry", run.other === "clicker" || course.apart(run.number));   // dort gibt es nichts nachzulegen
  run.title.replaceChildren(graft(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }), '<path d="M7 3v5q0 4 5 4t5 4v5"/>'), ...course.dish(run.number) ? [] : [el("span", { className: "gamename", textContent: `${course.playing(run.number)}: ` })], el("span", { textContent: course.called(run.number) }));   // „Tagesgericht“ braucht den ganzen Platz
}
/** Der Zauber, den dieses Level neu bringt: Der erste geht aufs Haus, sonst probiert ihn kaum jemand */
const taste = n => !course.apart(n) && course.fresh(saved, n) && SPELLS.find(name => SINCE[name] === course.step(n)) || "";
/** Für jeden Sieg in Folge liegt zu Beginn ein Sprengsatz auf dem Feld, höchstens drei. Aufgegeben ist erst, wer nach einer
 * Niederlage von vorn anfängt oder geht: Wer Züge nachlegt und doch noch gewinnt, behält die Serie. */
const bonus = (n = run.number) => skill() < SINCE.expunge || course.dish(n) ? 0 : Math.min(3, saved.wins);   // ganz am Anfang noch nicht
function giveUp() {
  if (!saved.wins || course.apart(run.number)) return;   // Endlos endet immer so, das kostet keine Siegesserie
  saved.wins = 0;
  dirty = true;
}
function give(names) {
  for (const name of names) if (name === "moves") saved.moves = Math.min(FULL, saved.moves + 3); else saved.spells[name] = Math.min(99, (saved.spells[name] || 0) + 1);
  dirty = true;
  drawSpells();
}
/** Was der Jahrmarkt in fair.js vom Spiel braucht */
const g = { FULL, card, left: () => run.spare, button: (...all) => button(...all), glide, rest: long => rest(long), today: () => daysNow(), stars: n => stars(n), scene: n => scene(n), goods, playing: () => Boolean(run), crash: error => crash(error),
  give: names => { give(names); keep(); }, rack: () => { rack(null, () => invite(run.number)).catch(crash); }, touch: () => { dirty = true; keep(); }, renew: () => run?.renew?.(), get saved() { return saved; } };

/** Die Tagesration: beim ersten Besuch am Tag ein Zauberbefehl, am siebten Tag in Folge von jedem einer */
const daysNow = () => { const now = new Date(); return Math.floor((now - now.getTimezoneOffset() * 6e4) / 864e5); };
function ration(n) {
  const today = daysNow(), { day, streak } = saved, reached = skill(), begun = course.total(saved);
  if (day === today || day === today + 1) return false;   // morgen war schon, wer nach Westen geflogen ist
  Object.assign(saved, { day: today, streak: day === today - 1 ? Math.min(9999, streak + 1) : 1 });
  dirty = true;
  if (!day && !begun) return false;   // wer noch nie gespielt hat, will erst einmal spielen
  const all = saved.streak % 7 === 0, magic = known(reached), holiday = all && magic.length ? "" : fair.feast(), more = magic.length ? 0 : holiday ? 6 : 3, gifts = magic.length ? Array.from({ length: holiday ? 2 : 1 }, () => all ? magic : some(magic)).flat() : [];
  saved.moves = Math.min(FULL, saved.moves + more);   // wer noch nicht zaubern kann, bekommt Züge
  give(gifts);
  card(el("h2", { textContent: t("Tagesration") }), el("p", {}, el("strong", { textContent: t("Tag {0} in Folge", number.format(saved.streak)) })), el("p", { className: "gifts" }, ...more ? [el("code", { textContent: t("{0} Züge", more) })] : gifts.map(name => el("code", { textContent: name.toUpperCase() }))),
    el("p", { textContent: all && !more ? t("Sieben Tage am Stück! Dafür gibt es von allem eins. Bitte auch mal lüften.") : saved.streak === 1 && day ? t("Gestern warst du nicht da. Ich habe trotzdem für zwei gedeckt.") : t("Wer jeden Tag kommt, bekommt jeden Tag etwas. Wer nicht kommt, hat vermutlich ein Leben.") }),
    holiday ? el("p", { className: "perk", textContent: fair.FEASTS[holiday] }) : null, holiday ? el("p", { className: "help", textContent: t("Feiertagszuschlag: Heute gibt es alles doppelt.") }) : null,
    run.brought ? el("p", { className: "perk", textContent: t("Der Filter war fleißig: {0} gefressen. Liegt alles im Vorrat.", plural(run.brought, "echte Spammail", "echte Spammails")) }) : null,
    button(t("Einpacken"), () => { noise.open(); noise.magic(); invite(n); }), begun < dish.SINCE || dish.eaten(saved, today) || course.dish(n) ? null : button(t("Zum Tagesgericht"), () => invite(course.menu(today)), "plain"), begun < fair.SINCE.wheel ? null : button(t("Zum Glücksrad"), () => chart("wheel"), "plain"));
  keep();
  return true;
}
const stars = n => Number(saved.stars[n - 1] || 0);
const rating = n => el("span", { className: "rating", role: "img", "aria-label": t("{0} von {1} Sternen", n, 3) }, ...[1, 2, 3].map(i => el("i", { className: i <= n ? "lit" : "" })));

function card(...content) {
  run.renew = null;   // Karten, auf denen der Vorrat steht, tragen sich danach selbst hier ein
  run.card.replaceChildren(...content.filter(Boolean));
  run.card.hidden = false;
  const name = run.card.querySelector("h2");
  if (name) name.id = "card-title";   // die Karte heißt für Vorleser wie ihre Überschrift
  (run.card.querySelector(".go") || [...run.card.querySelectorAll("button")].find(one => !one.disabled) || run.card).focus({ preventScroll: true });
}
const button = (text, click, className = "solid go") => el("button", { type: "button", className, textContent: text, on: { click } });

// --- Die Geschichte ---

export const SCENES = [1, 4, 6, 8, 11, 12, 13, 15, 18, 21, 23, 24, 25, 28, 30, 32, 34, 36, 37, 38, 41, 43, 44, 46, 48, 50, 52, 54, 56, 58, 59, 60, 61, 63, 65, 66, 69, 72, 73, 74, 76, 80, 84, 88, 92, 96, 97, 98, 100, 103, 106, 108, 109, 111, 112, 113, 115, 116, 117, 119, 120];
/** Welche Szene vor Level n kommt, 0 heißt: keine. Dazu 201 bis 206, siehe story.js */
const scene = n => course.dish(n) ? 0 : n === 1001 || n === 2001 || n === 3001 ? 206 : SCENES.includes(n) && n;
/** Zeigt, was vor Level n noch nicht erzählt ist, und danach dessen Karte. -> ob es etwas zu erzählen gibt */
function plot(n) {
  const c = course.endless(n) ? 4 : course.chapter(n), k = course.place(n), intro = !saved.told[c] && k > 1, key = intro ? course.first(c) : scene(n);   // wer schon vor der Geschichte gespielt hat, bekommt erst einmal den Anfang
  if (!key || saved.told[c] >= k || course.endless(n) && k > 1) return false;
  watch(key, course.endless(n) ? 1 : key).then(shown => {
    if (!shown) return;
    saved.told[c] = Math.max(saved.told[c], intro ? 1 : k);
    dirty = true;
    invite(n);
  }).catch(crash);
  return true;
}
/** Ist ein Kapitel geschafft, sein Ende aber noch nicht erzählt? Dann ist beim letzten Mal jemand mitten in der Schlussszene gegangen. */
const untold = c => course.done(saved, c) && saved.told[c] <= course.CHAPTERS[c].size;
/** Ein Kapitel ist geschafft: wie es ausgeht, und was es dafür gibt */
async function closed(c) {
  const here = run, mash = c === course.MASH, served = !mash && course.unlocked(saved, course.MASH), prize = goods().length > 2 ? goods() : [0, 1, 2].map(i => goods()[i % goods().length]);
  if (!await watch(201 + c, [36, 37, 108, 1][c]) || mash && !await credits()) return;
  const { name } = await fair.world(c).catch(() => ({ name: course.heading(c) }));
  if (run !== here) return;
  saved.told[c] = course.CHAPTERS[c].size + 1;
  give(prize);
  noise.win();
  rain(true);
  card(el("h2", { textContent: mash ? t("Geschichte geschafft!") : t("Kapitel geschafft!") }), el("p", {}, el("strong", { textContent: name })),
    mash ? el("p", { textContent: t("Mehr Geschichte gibt es nicht. Mehr Spam schon.") }) : null,
    el("p", { className: "perk", textContent: mash ? t("Der Betrieb gehört dir und läuft weiter. Wer noch nicht genug hat, meldet Insolvenz an: alles von vorn, aber mit doppeltem Ertrag.") : t("Neu: der Endlosmodus für {0}. Runde für Runde schwerer, bis nichts mehr geht.", course.CHAPTERS[c].play) }),
    served ? el("p", { className: "perk", textContent: t("Und das große Püree ist angerichtet: zwölf Firmen, ein einziges Level. Dein Betrieb läuft weiter, auch wenn du gehst.") }) : null,
    el("p", { className: "gifts" }, el("span", { textContent: t("Dazu gibt es:") }), ...fair.codes(prize)), button(t("Weiter fressen"), () => pickChapter()));
  keep();
}
/** Womit es nach einem Umweg weitergeht. Endlos fängt immer vorn an, oder da, wo man einsteigen darf */
const anew = n => { const c = course.chapter(n); return course.endless(n) && !(course.place(n) === SKIP && saved.endless[c] >= SKIP + 3) ? (c + 1) * 1000 + 1 : n; };
/** Die Kapitelwahl. shut: was geschieht, wenn sie ohne Auswahl zugeht */
async function pickChapter(shut = () => { if (run) invite(anew(run.number)); }) {
  const here = run;
  try {
    const { choice } = await import("./choice.js");
    if (run === here) await choice(g, n => { if (run === here) invite(n); }, () => { if (run === here) shut(); });
  } catch (error) { stuck(error); if (run === here) shut(); }
}
/** Ganz am Schluss: was aus allen wurde, und noch eine Szene. -> ob es weitergeht */
async function credits() {
  const here = run;
  noise.music(saved.music, "credits");
  await new Promise(done => card(el("h2", { textContent: t("Abspann") }),
    ...[t("Angela Haken bewacht jetzt Passwörter. Beruflich."), t("Jack Pott hat endlich gewonnen: zwei Paar Schuhe. Der Versand läuft noch."), t("Prinz Vorkasse wartet auf 4,19 Euro. Sein Vetter im Weltraum wartet auf Prinz Vorkasse."), t("Bella ist jetzt 29."), t("Die Gummiente ist wieder in der Wanne. Über den Rückweg spricht sie nicht."), t("Die Bakterien haben der Erbse ein Denkmal gebaut."), t("„Allen antworten“ läuft noch. Zuletzt schrieb jemand: „Bitte nicht allen antworten.“ An alle."), t("Norbert möchte die Nachricht „An alle“ zurückrufen. Seit Dienstag. Sie ist schon gelesen."), t("Bei den Dreharbeiten kam keine Dose zu Schaden. Eine wurde geöffnet.")].map(textContent => el("p", { textContent })),
    button(t("Weiter"), done)));
  return run === here && watch(205, 1);
}
/** -> ob sie bis zum Ende lief. Klemmt die Geschichte, geht es ohne sie weiter. */
async function watch(key, n = key) {
  const here = run;
  run.card.hidden = true;
  try {
    story ??= await import("./story.js");
    if (run === here) await story.tell(key, $("view-spiel"), n, () => run === here);
  } catch (error) {
    console.error(error);
  }
  return run === here;
}

/** Die Karte vor dem Level: worum es geht. Schon geschaffte lassen sich noch einmal spielen, nur im Finale nicht: Da geht es immer weiter, wo der Betrieb steht. */
/** again: Dasselbe noch einmal. Dann geht es ohne Karte los, wenn es nichts zu entscheiden gibt */
function invite(n, again = false) {
  if (course.chapter(n) === course.MASH) n = course.next(saved, course.MASH);
  begin(n);
  const c = course.chapter(n), here = run;
  if (saved.chapter !== c && !course.dish(n)) { saved.chapter = c; dirty = true; }
  if (untold(c) && !course.dish(n)) return closed(c).catch(crash);
  if (ration(n) || (course.fresh(saved, n) || course.endless(n)) && plot(n)) return;
  if (!run.other) return offer(n, { ...recipe(n), again });
  card(el("p", { className: "help", textContent: t("Es wird angerichtet …") }));
  import("./arcade.js").then(async module => {
    arcade = module;
    const { brief } = await arcade.load(here.other);
    if (run === here && run.number === n && !run.started) (c === course.MASH ? premises : offer)(n, { basics: brief(1).how, ...brief(course.step(n)), ...old(n) && { fresh: [] }, again });
  }).catch(error => { stuck(error); if (run === here) card(el("p", { textContent: t("Das Spiel kommt gerade nicht durch die Leitung.") }), button(t("Noch einmal versuchen"), () => invite(n, again)), button(t("Zur Karte"), () => chart(), "plain")); });
}
/** Beim Tagesgericht steht kein „Neu“ für etwas, das man längst kennt */
const old = n => course.dish(n) && course.step(n) <= saved.ways[course.chapter(n)];
/** Worum es in einem Level Dreierlei geht -> [wie es geht, wie viel man hat, was man davon hat, was oben steht, was neu ist] */
const BASICS = t("Zieh ein Teil neben zwei gleiche.");
function recipe(n) {
  const { goal } = match, k = course.step(n), news = !course.apart(n) && SPELLS.find(name => SINCE[name] === k), { offers, solid, aspic, locks, letters, calories, trick } = goal;
  const how = k === 1 ? BASICS :
    trick === "consent" ? t("Endgegner! Der Datenschutz legt dir Einwilligungen hin. Bleibt eine {0} Züge liegen, hast du zugestimmt, und der Gegner bekommt {1} Kalorien zurück.", CONSENT, number.format(HEAL)) :
    trick === "reply" ? t("Endgegner! Noreply drückt „Allen antworten“, und jede Spammail auf dem Feld leitet sich weiter. Friss sie vorher.") :
    letters ? t("Omas Post ist in den Bauch gerutscht. Bring {0} Briefe nach unten in den Eingang. Räum darunter ab, oder schieb sie, das kostet einen Zug.", letters) :
    calories ? t("Heute zählt nur der Hunger: {0} Kalorien. Was du frisst, ist egal. Große Fänge zählen am meisten.", number.format(calories)) :
    goal.boss ? t("Endgegner! Jede Kalorie tut ihm weh, gefressene Spammails am meisten. Alle drei Züge schlägt er zurück.") :
    k === 2 ? t("Spammails lassen sich nicht schieben. Räum daneben ab, dann werden sie gefressen. Frisst du in einem Zug keine, leitet sich eine weiter.") :
    solid && offers ? t("Unverdauliches, Angebote und Sülze. Der Koch hat gekündigt.") : solid ? t("Unverdauliches, etwa Ente und Schlüssel, muss nach unten hinaus. Räum darunter ab, oder schieb es: Das geht immer und kostet einen Zug.") :
    offers ? t("Nur noch heute! Angebote sind Teile mit gelbem Siegel. Friss sie, bevor ihre Zahl abläuft. Jedes verpasste kostet {0} Züge.", PRICE) :
    locks && aspic ? t("Alles auf einmal: Sülze, Ketten und Spam. Der Koch hatte schlechte Laune.") : aspic ? k < THICK ? t("Unter den Teilen klebt Sülze. Räum darüber ab, dann ist sie weg.") : t("Unter den Teilen klebt Sülze. Räum darüber ab, dann ist sie weg. Die dunkle ist doppelt so dick, da musst du zweimal ran.") : locks ? t("Kettenbriefe hängen fest. Räum daneben ab, dann springt das Schloss auf.") : t("Friss, was oben steht, bevor dir die Züge ausgehen.");
  const now = old(n) ? 0 : k, fresh = [now === 2 && t("Vier in einer Reihe geben ein Zauberteil. Probier es aus."), now === LEARNS && t("Neu: Dieter lernt mit! Nach {0} Reihen derselben Sorte holt sich Dieter alle davon allein. Die Punkte auf den Teilen zählen mit.", NEED), now === DEAR && t("Neu: Omas Brief. Holt sich Dieter Teile direkt daneben, ist der Brief weg und kostet {0} Züge, bei der Filtersorte {1}. Ganz unten bringt der Brief einen Zug.", SLIP, SLIP + 1),
    match.goal.shape >= 0 && t("{0}: Dieses Postfach ist zu {1} % voll mit nichts.", FORMS[match.goal.shape], Math.round(match.goal.holes.length / CELLS * 100)) + (now === SHAPED ? " " + t("Was fällt, rutscht hinter den Lücken durch.") : ""),
    now === SUSPECT && t("Neu: der Filter. Kreuz eine Sorte an. Von ihr reichen {0} Reihen, dann holt sich Dieter alle, und dieser Fang zählt doppelt.", NEED - 1), now === CHEATS && t("Neu: der Zeiger oben. Wer vorn liegt, bekommt schlechteren Nachschub, wer hinten liegt, besseren. Ja, das Spiel schummelt, in beide Richtungen."),
    news && course.fresh(saved, n) && t("Neu: {0}", news.toUpperCase()) + ". " + MAGIC[news].does + ". " + t("Der erste geht aufs Haus.")];
  const streak = !bonus() ? "" : k === SINCE.expunge ? t("Siegesserie: Für jeden Sieg in Folge liegt ein Sprengteil bereit, höchstens drei.") : t("Siegesserie: {0}. Dafür liegt schon etwas bereit: {1}.", number.format(saved.wins), plural(bonus(), "Sprengteil", "Sprengteile"));
  return { how, keys: t("Tastatur: Pfeile wählen, Leertaste greift, ein Pfeil tauscht."), count: match.moves, aims: null, fresh, streak, basics: BASICS };
}
/** Wie die Felder mit Lücken heißen, siehe SHAPED */
const FORMS = [t("Offener Umschlag"), t("Sanduhr"), t("Zwei Fächer"), t("Dosenrand"), t("Anhang"), t("Warteschlange")];
/** Welche Sorte heute auf den Filter kommt, siehe SUSPECT. Etwas ist immer schon angekreuzt. */
function suspects(n) {
  if (!match || course.step(n) < SUSPECT) return null;
  match.suspect = match.guess();
  return el("fieldset", { className: "suspects", title: t("Von der Sorte auf dem Filter reichen {0} Reihen, dann kommt der Rest von allein. Mit FILTER stempelst du unterwegs um, {1}-mal je Level.", NEED - 1, REFILTERS) }, el("legend", { textContent: t("Auf den Filter setzen:") }), ...Array.from({ length: match.goal.kinds }, (_, kind) =>
    el("label", { title: NAMES[dishes[kind]] }, el("input", { type: "radio", name: "suspect", checked: kind === match.suspect, "aria-label": NAMES[dishes[kind]], on: { change: () => { match.suspect = kind; noise.pick(); } } }), picture(ART[dishes[kind]]))));
}
/** Was die Endgegner so schreiben */
const THREATS = { 12: t("(kein Betreff)"), 24: t("Wir haben die Bestimmungen geändert. Wieder."), 36: t("Bitte antworten Sie nicht auf diese Nachricht"), 48: t("Verbindung wird aufgebaut …"), 60: t("Bitte Karte 1 von 40.000 einlegen"), 72: t("DOSE DOSE DOSE DOSE und Ei"),
  84: t("Es brennt. Dringend."), 96: t("Entschuldigung im Voraus"), 108: t("Mir ist kein Fehler bekannt") };
/** Die Karte selbst. brief: siehe recipe, die anderen Spiele schreiben ihre eigene */
function offer(n, { how, keys, count: many, label = t("Züge"), aims, fresh = [], streak, per = 1, wish = [], basics, again = false }) {
  const c = course.chapter(n), [from, subject] = course.boss(n) && THREATS[n] ? [foeName(n), THREATS[n]] : MAILS[(n - 1) % MAILS.length], turn = (by, name) => { const to = n + by; return el("button", { type: "button", className: "turn", "aria-label": name, title: name, disabled: course.apart(n) || course.chapter(to) !== c || !course.open(saved, to), textContent: by < 0 ? "‹" : "›", on: { click: () => { noise.open(); noise.pick(); invite(to); } } }); };
  const green = course.dish(n) && !saved.ways[c] && !dish.eaten(saved, course.dayOf(n));   // steht vor dem ersten Teller eines Spiels, das noch nie dran war
  noise.music(saved.music, "map");   // im Vorraum spielt eine Spieluhr
  lay(n, { count: many, label, aims, per });
  if (again && !course.apart(n)) {
    const pack = packed(n), filter = suspects(n);
    run.again = true;
    run.word = match?.patience ? patience() : !match && help(n) ? t("Hier ging es schon schief, also wird jetzt für dich geschummelt.") : "";
    if (!pack && !filter) return start();
    return card(el("h2", { textContent: course.called(n) }), el("ul", { className: "aims" }, ...aims ? chips(aims.map(([name, shapes, left]) => ({ left, name, shapes, boss: brute(n) }))) : chips(goals())), pack, filter, button(t("Los geht’s"), start), el("div", { className: "actions" }, button(t("Zur Karte"), () => chart(), "plain")));
  }
  card(course.dish(n) ? el("h2", { textContent: course.called(n) }) : el("div", { className: "pager" }, turn(-1, t("Voriges Level")), el("h2", { textContent: course.called(n) }), turn(1, t("Nächstes Level"))), stars(n) ? rating(stars(n)) : null,
    course.dish(n) ? el("p", {}, el("strong", { textContent: dish.named(course.dayOf(n)) })) : null, course.dish(n) ? el("p", { className: "help", textContent: dish.eaten(saved, course.dayOf(n)) ? t("Nachschlag. Gewertet ist der erste Teller.") : t("Ein Teller am Tag, für alle derselbe. Kein Vorrat, keine Zauber, und nur der erste zählt.") }) : null,
    el("p", { className: "subject" }, el("span", { textContent: t("Von: {0}", from) }), el("strong", { textContent: subject })), el("ul", { className: "aims" }, ...aims ? chips(aims.map(([name, shapes, left]) => ({ left, name, shapes, boss: brute(n) }))) : chips(goals())), el("p", { textContent: how }), keys && course.step(n) === 1 && !matchMedia("(pointer: coarse)").matches ? el("p", { className: "help", textContent: keys }) : null, wish.length ? el("p", { className: "wanted" }, el("span", { textContent: t("Bonus:") }), ...wish.map(shapes => picture(shapes))) : null,
    green ? el("p", { className: "perk", textContent: sentences(t("Zum ersten Mal hier? {0}", basics), t("Der Teller wird bis Mitternacht nicht kalt, also probier ruhig erst Level 1.")) }) : null, suspects(n),
    match?.purse ? el("p", { textContent: t("{0} Züge für alles. Jede Runde legt etwas nach, und was übrig bleibt, nimmst du mit. Dazu höchstens {1} Zauber.", START, CASTS) }) : course.endless(n) ? el("p", { textContent: t("Runde für Runde schwerer, ohne Pause und ohne Vorrat, bis nichts mehr geht.") }) : null, course.endless(n) && saved.endless[c] ? el("p", { className: "perk", textContent: t("Dein Rekord: Runde {0}", number.format(saved.endless[c])) }) : null,
    many && !match?.purse ? el("p", { textContent: t("Dafür hast du {0}.", amount(many)) }) : null, packed(n), course.dish(n) ? null : taste(n) ? null : match && run.free ? el("p", { className: "perk", textContent: t("Der Hut hilft mit: Ein {0} ist gratis.", run.free.toUpperCase()) }) : !match || perk() || !known(skill()).length ? null : !bonus() ? el("p", { className: "help" }, t("Mit Hut gäbe es hier einen Zauber gratis."), " ", el("a", { href: "#umkleide", textContent: t("Zur Umkleide") })) : null,
    ...[fresh, course.fresh(saved, n) && course.total(saved) === 41 && t("Das ist dein 42. Level, also die Antwort. Die Frage ist noch offen.")].flat().filter(Boolean).map(textContent => el("p", { className: "perk", textContent })), streak ? el("p", { className: "help", textContent: streak }) : null,
    match?.patience ? el("p", { className: "help", textContent: patience() }) : !match && help(n) ? el("p", { className: "help", textContent: t("Hier ging es schon schief, also wird jetzt für dich geschummelt.") }) : null,
    green ? button(t("Erst Level 1 probieren"), () => invite(course.first(c))) : null, button(t("Los geht’s"), start, green ? "solid pale" : undefined), course.endless(n) && course.place(n) === 1 && saved.endless[c] >= SKIP + 3 ? button(t("Gleich bei Runde {0} einsteigen", SKIP), () => invite(n + SKIP - 1), "solid pale") : null,
    el("div", { className: "actions" }, button(t("Zur Karte"), () => chart(), "plain"), button(t("Andere Spiele"), () => pickChapter(), "plain"), scene(n) && !course.endless(n) && saved.told[c] >= course.place(n) ? button(t("Szene noch mal ansehen"), () => watch(scene(n)).then(shown => { if (shown) invite(n); }).catch(crash), "plain") : null));
}
const patience = () => t("Hier ging es schon schief, also wird jetzt für dich geschummelt. Dafür zählen die Kalorien nur zu {0} %.", number.format(Math.round(100 / (1 + match.patience * .1))));
/** Was über dem Feld steht: worum es geht und wie viel man hat */
function lay(n, { count: many, label, aims, per = 1 }) {
  run.per = per;
  run.lid.children[1].textContent = label;
  if (aims) { run.aims.replaceChildren(...chips(aims.map(([name, shapes, left, text]) => ({ left, name, shapes, text, boss: brute(n) })))); drawMoves(many); }
}
/** Die Karte vor dem Finale. Gerechnet und gekauft wird im Spiel, hier steht nur, wie weit der Betrieb ist. */
function premises(n, { how, aims, again }) {
  const c = course.MASH, { firm } = saved, over = course.done(saved, c), left = course.FIRMS - saved.ways[c], old = scene(n) && saved.told[c] >= course.place(n);
  run.few = 0;
  noise.music(saved.music, "map");
  lay(n, { count: left, label: t("Firmen"), aims: aims.map(([name, shapes]) => [name, shapes, left, left ? undefined : "✓"]) });
  if (!firm && !over) return start();   // alles Nötige steht gleich auf der ersten Karte im Betrieb
  if (again && over) { run.bust = true; return start(); }
  card(el("h2", { textContent: over ? t("Dein Betrieb") : t("Firma {0} von {1}", number.format(course.place(n)), number.format(course.FIRMS)) }), over ? rating(stars(n)) : null, firm ? null : el("p", { textContent: how }), saved.endless[c] ? el("p", { className: "perk", textContent: t("Dein Rekord: {0}", course.record(c, saved.endless[c])) }) : null,
    button(firm ? t("An die Arbeit") : t("Los geht’s"), start), el("div", { className: "actions" }, button(t("Zur Karte"), () => chart(), "plain"), button(t("Andere Spiele"), () => pickChapter(), "plain"),
      old ? button(t("Szene noch mal ansehen"), () => watch(scene(n)).then(shown => { if (shown) invite(n); }).catch(crash), "plain") : null));
}
const SKIP = 5;   // wer im Endlosmodus schon weiter war, muss nicht jedes Mal ganz vorn anfangen
/** Die Ware für dieses Spiel: ein Stück darf mit. Angeboten wird es, sobald eins da ist, und vorgeschlagen, wenn es hier schon schiefging. */
function packed(n) {
  const name = WARE[run.other], left = saved.spells[name];
  if (!(left > 0) || course.apart(n)) return null;
  run.pack = help(n) > 0;
  return el("label", { className: "join pack" }, el("input", { type: "checkbox", checked: run.pack, on: { change: event => { run.pack = event.target.checked; noise.pick(); } } }), el("span", {}, { ball: t("Extraklops mitnehmen"), shift: t("Überstunde mitnehmen") }[name],
    el("small", { textContent: { ball: t("Ein Klops mehr. Im Gepäck: {0}", number.format(left)), shift: t("Zehn Sekunden mehr. Im Gepäck: {0}", number.format(left)) }[name] })));
}
/** Die Weltkarte. Mitten im Level wird erst gefragt, ob es wirklich weg soll. first: "wheel" öffnet gleich das Glücksrad */
function chart(first) {
  if (run.tied || run.lunch || (run.started ? run.busy : run.card.hidden)) return;
  noise.open();
  noise.pick();
  fair.map(g, run.number, n => {
    if (!run || run.going && (n === run.number || run.other === "clicker" && course.chapter(n) === course.MASH)) return;
    if (run.other === "clicker") return invite(n);   // der Betrieb bleibt, wie er ist
    if (!run.going) return invite(n);
    const open = run.started && !run.extra ? null : [...run.card.children], { renew } = run;   // eine Karte mitten im Level, vielleicht mit gekauften Zügen darauf
    run.started = false;
    card(el("h2", { textContent: t("Mitten im Essen aufstehen?") }), el("p", { textContent: course.dish(run.number) ? t("Dann wird das Tagesgericht kalt. Bestellen kannst du es heute noch einmal.") : course.endless(run.number) ? t("Dann ist dieser Endloslauf zu Ende. Die geschafften Runden zählen trotzdem.") : t("Dieses Level fängt dann von vorn an, und eine Siegesserie wäre auch weg.") }), button(t("Weiterspielen"), () => { if (open) { card(...open); run.renew = renew; run.started = Boolean(run.extra); } else resume(); }), button(t("Trotzdem gehen"), () => { giveUp(); invite(n); }, "plain"));
  }, first).catch(stuck);
}
/** Kommt die Karte nicht an, geht es ohne sie weiter */
function stuck(error) {
  console.error(error);
  if (run) say(t("Die Karte klemmt gerade. Versuch es gleich noch einmal."));
}
/** Nach dem Sieg. Handyspiele zeigen jetzt alles auf einmal, hier kommt höchstens eine Nummer, und die nur alle paar Level. */
function onwards(n, first) {
  const c = course.chapter(n), last = course.place(n) === course.CHAPTERS[c].size, next = last ? n : n + 1, here = run, walk = () => { run.card.hidden = true; return fair.travel(g, n, next).catch(stuck).then(() => { if (run === here) invite(next); }).catch(crash); }, all = course.total(saved);
  if (!first) return last ? pickChapter() : invite(next);
  if (last) return closed(c).catch(crash);
  const spell = c === 0 && SPELLS.find(name => SINCE[name] === skill());
  if (spell) return unseal(spell, walk);
  if (Object.values(fair.SINCE).includes(all)) return fair.opening(g, all, walk);
  if (all % 30 === 19) return fair.rate(g, walk);
  if (all % 10 !== 5) return walk();
  const gift = [some(goods())];
  g.give(gift);
  fair.advert(g, walk, el("p", { className: "gifts" }, el("span", { textContent: t("Dazu gibt es:") }), ...fair.codes(gift))).catch(crash);
}
const rune = icon => graft(svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }), `<g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" fill="none">${icon}</g>`);
/** Ein neuer Zauber: Mit ihm kommen auch die Minispiele */
function unseal(name, on) {
  noise.win();
  rain(true);
  bump(run.spells[name]);
  card(el("h2", { textContent: t("Neuer Zauber!") }), el("p", { className: "unsealed" }, rune(MAGIC[name].icon), el("strong", { textContent: name.toUpperCase() })), el("p", { textContent: MAGIC[name].does + "." }),
    el("p", { className: "help", textContent: name === "expunge" ? t("Vor jedem Zauber kommt ein Minispiel, drei Sekunden lang. Je besser es läuft, desto stärker wird er.") : t("Drei Stück liegen schon bereit.") }), button(t("Einpacken"), on));
}
/** Endlos: Kurz vor dem eigenen Rekord wird es feierlich. -> was dazu zu sagen ist, sonst nichts */
function landmark() {
  const n = run.number, past = run.former && course.endless(n) && course.chapter(n) !== course.MASH ? course.place(n) - run.former : 9;
  if (past === 1) { shout(t("Rekordrunde!"), "#a5e3c4"); noise.star(3); }
  return [t("Noch eine Runde bis zum Rekord. Ich sage nichts. Ich schwitze nur."), t("Genau hier war beim Rekord Schluss. Die Stelle riecht noch nach dir."), t("So weit warst du noch nie. Ich schon, ich wohne hier."), t("Alter Rekord verdaut. Ab jetzt ist alles Zugabe.")][past];
}
/** Die Musik zum Level. Der Marsch im Finale legt von Mal zu Mal zu. */
function tune() {
  const k = course.place(run.number);
  noise.stage(Math.ceil(k / 4));
  noise.music(saved.music, song(), k - 1);
}
async function start() {
  noise.open();
  noise.mood(0);
  tune();
  noise.pick();
  run.card.hidden = true;
  run.fared = "left";
  const near = landmark(), first = near || run.word;
  run.word = "";
  if (first || !run.other) say(first || opener());   // die anderen Spiele begrüßen selbst
  run.hush = first ? performance.now() + 2500 : 0;   // die anderen Spiele melden sich gleich selbst zu Wort
  hop();
  if (run.other) return (run.other === "clicker" ? business() : shift()).catch(crash);
  print(`* ${match.cells.filter(({ wall }) => !wall).length} EXISTS`);
  if (match.suspect >= 0) print(`* FILTER ON "${word[dishes[match.suspect]]}"`, "good");
  const all = [...run.pieces.values()];
  for (const piece of all) piece.y -= 9;
  await Promise.all(all.map((piece, i) => { const at = run.board.indexOf(piece.id); return move(piece, at, 420, ((SIZE - rows(at)) * 34 + (i % SIZE) * 12) * (run.again ? .3 : 1), fallen); }));
  if (!run) return;
  noise.land();
  Object.assign(run, { started: true, going: true, busy: false });
  run.field.focus({ preventScroll: true });
}

// --- Die anderen Spiele ---

/** Was alle anderen Spiele vom Rahmen brauchen. gone: Ist die Runde vorbei? */
function lend(gone) {
  const here = run;
  return {
    /** Hängt etwas vor die Sprechblase. Dort liest man es, ohne dass es im Spiel im Weg ist. */
    pin: node => here.banter.parentElement.append(node),
    say: text => { if (performance.now() >= here.hush) say(text); }, shout, log: (text, kind) => { if (!gone()) print(text, kind); }, paused: () => document.hidden || !here.card.hidden || Boolean(document.querySelector("dialog[open]")), hurry: on => { if (!gone()) noise.rushed(on); }, show: news => { if (!gone()) report(news); },
    spell: async (name, effect) => {
      const strength = saved.plain ? 1 : await contest(here, null, { effect });
      if (gone() || strength === null) return 0;
      print(`${tag()} ${name}`, "typed");
      print(`* OK [STRENGTH ${strength + 1}/3]`);
      noise.magic();
      return strength;
    },
  };
}
const GRAN = 40, ENCLOSED = 3;   // ab dieser Nummer sind es in saved.poems Briefe von Oma, siehe granny.js, und so viele Züge legt sie jedem bei
/** Ein Brief von Oma, siehe granny.js: liniertes Papier, Briefmarke, alles groß */
const letter = ({ i, text, face }, foot) => el("article", { className: "gran" }, el("i", {}, picture(face)), el("h3", { textContent: t("Post von Oma, Brief {0}", number.format(i + 1)) }), el("p", { textContent: text }), foot ? el("small", { textContent: foot }) : null);
/** Eine Runde Klopskanone oder Fleischbeschau, siehe arcade.js. Was sie anzeigen wollen, landet an denselben Stellen wie bei Dreierlei. */
async function shift() {
  let most = 0;
  const ware = WARE[run.other];
  run.pack &&= saved.spells[ware] > 0;   // das letzte Stück kann inzwischen ein anderes Gerät verbraucht haben
  if (run.pack) { saved.spells[ware]--; dirty = true; }
  const here = run, n = run.number, gone = () => run !== here || here.number !== n, lent = lend(gone), own = {
    ...lent, help: Math.min(4, help(n)), foe: foe(n), extra: Number(run.pack), sides: run.sides, seed: course.dish(n) ? course.dayOf(n) : null, album: { has: i => saved.poems.includes(i) }, fed: take => { here.fed = take; },
    show: news => {
      if (gone()) return;
      if (run.other === "belt" && news.count > 0) noise.mood(1 - news.count / (most = Math.max(most, news.count)));   // je knapper die Zeit, desto wilder die Kapelle
      report(news);
    },
    /** sure: Diesmal bleibt der Endgegner auf jeden Fall liegen */
    finale: async ({ sure = false, level } = {}) => {
      if (saved.plain) return 1;   // ohne Minispiele gibt es auch nichts anzukündigen
      announce();
      Object.assign(here, { final: true, result: { won: true, stars: 1, spare: 0 } });   // Fenster zu heißt gewonnen, siehe book()
      await rest(BLOW);
      const how = gone() ? 1 : await contest(here, { sure, level });
      Object.assign(here, { final: false, result: null });
      return how === null ? 1 : Math.abs(how);
    },
    /** Es hat nicht gereicht: Will jemand etwas nachlegen? -> wie viel */
    more: (unit, reason = "", hope = "") => gone() || course.apart(n) || run.refills++ > 1 ? 0 : new Promise(done => { here.extra = done; Object.assign(here, { reason, hope }); here.halt.signal.addEventListener("abort", () => { here.extra = null; done(0); }); scrape(); }),
  };
  Object.assign(run, { started: true, going: true, busy: false, halt: new AbortController() });
  const out = await arcade.round(run.tray, run.other, course.step(n), own, run.halt.signal);
  if (gone() || !out) return;
  const found = [...new Set(out.found)].filter(i => !saved.poems.includes(i));   // auch wer verliert, behält, was im Album gelandet ist
  if (found.length) {
    saved.poems.push(...found);
    if (out.post) saved.moves = Math.min(FULL, saved.moves + ENCLOSED);
    dirty = true;
    keep();
  }
  run.result = out;
  run.score = out.score;
  return out.won ? finish() : lose();
}
/** Das Finale: ein einziges Level, das bleibt. Der Betrieb kommt aus dem Spielstand und geht laufend dorthin zurück, gespeichert wird alle Viertelminute,
 * bei jeder Pleite und beim Gehen. Verlieren kann hier niemand. */
/** Im Finale holt sich Oma den Titel in die Suppe: n von neun Portionen Buchstaben fehlen -> was zuletzt wegkam */
function nibble(n) {
  const word = t("Dosenrausch"), mixed = i => (i * 7 + 3) % 13, order = [...word].flatMap((one, i) => one === " " ? [] : i).sort((a, b) => mixed(a) - mixed(b)), many = order.length, till = Math.ceil(many * n / 9), gone = new Set(order.slice(0, till));
  $("view-spiel").querySelector("h1").replaceChildren(...[...word].map((one, i) => gone.has(i) ? el("span", { className: "nibbled", textContent: one }) : one));
  return order.slice(Math.ceil(many * Math.max(0, n - 1) / 9), till).map(i => word[i].toUpperCase()).join("");
}
async function business() {
  harvest();   // was inzwischen gefressen wurde, zählt gleich im Betrieb, nicht noch einmal mittendrin
  const c = course.MASH, here = run, mine = saved, halt = new AbortController(), eaten = () => state.overview.total.eaten, gone = () => run !== here || here.halt !== halt, waiting = Math.max(0, eaten() - (saved.firm?.eaten ?? eaten()));
  let kept = performance.now(), own = saved.firm;
  Object.assign(run, { started: true, going: true, busy: false, few: 0, halt });
  const out = await arcade.round(run.tray, run.other, 1, {
    ...lend(gone), firm: saved.firm, bust: here.bust, stars: [...saved.stars.slice(0, course.first(c) - 1)].reduce((sum, one) => sum + Number(one), 0),
    fed: take => { here.fed = many => { take(many); return 0; }; if (waiting) take(waiting); }, nibble,
    /** rated: Sind alle zwölf pleite, wie viele Sterne es dafür gibt */
    store: (firm, rated = 0) => {
      if (saved !== mine) return;
      // Ein anderes Gerät hat gespeichert, siehe adopt(), und sein Betrieb ist weiter: Dann geht es mit dem weiter, statt ihn zu überschreiben
      if (mine.firm !== own && ahead(firm, mine.firm) === mine.firm) {
        if (gone() || halt.signal.aborted) return;
        halt.abort();
        say(t("Du hast woanders weitergearbeitet. Ich hole die Akten."));
        business().catch(crash);
        return;
      }
      const far = rated ? course.FIRMS : Math.min(course.FIRMS - 1, firm.firm - 1), more = far > mine.ways[c], at = course.first(c) + Math.min(course.FIRMS, firm.firm) - 1;
      own = mine.firm = { ...pledged(firm, mine.firm), eaten: eaten() };
      if (more) { mine.ways[c] = far; mine.level = course.total(mine) + 1; }
      if (rated) mine.stars = mine.stars.padEnd(course.LAST, "0").slice(0, course.first(c) - 1) + String(Math.max(rated, stars(course.LAST))).repeat(course.FIRMS);
      if (course.done(mine, c)) mine.endless[c] = Math.max(mine.endless[c], Math.min(999, firm.runs || 0));
      dirty = true;
      if (more || performance.now() - kept > 15000) { kept = performance.now(); keep(); }
      if (!gone() && at !== here.number) { here.number = at; headline(); tune(); }
    },
    /** Vor manchen Firmen wird etwas erzählt, jede Szene einmal */
    scene: async i => {
      const key = scene(course.first(c) + i - 1);
      if (gone() || !key || mine.told[c] >= i || !await watch(key)) return;
      mine.told[c] = i;
      dirty = true;
      here.tray.querySelector(".arena")?.focus({ preventScroll: true });
    },
    finale: async () => {
      if (saved.plain) return 1;
      announce();
      await rest(BLOW);
      const how = gone() ? 1 : await contest(here, { sure: true });
      return how === null ? 1 : Math.abs(how);
    },
  }, halt.signal);
  if (gone() || !out) return;
  here.halt = null;   // die Runde ist zu Ende, da gibt es nichts mehr abzubrechen
  return triumph(out);
}
/** Alle zwölf Firmen sind pleite */
async function triumph({ stars: now, score = 0, lines = [] }) {
  const here = run, first = untold(course.MASH), gifts = first ? [some(goods()), some(goods()), some(goods())] : [], title = t("Alle zwölf pleite!");
  Object.assign(run, { started: false, going: false, fared: "won" });
  give(gifts);
  keep();
  noise.rushed(false);
  noise.music(false);
  noise.gala();
  say(quip(SAYINGS.won));
  await feast({ title, score, rockets: 9, stars: now, record: "", grand: true });
  if (run !== here || run.fared !== "won") return;
  rain(true);
  const lights = rating(now);
  lights.classList.add("big");
  card(el("h2", { textContent: title }), lights, ...lines.map(textContent => el("p", { textContent })), gifts.length ? el("p", { className: "gifts" }, el("span", { textContent: t("Dazu gibt es:") }), ...fair.codes(gifts)) : null, ...honours().map(badge),
    // Beim ersten Mal wird noch das Ende erzählt. Später weiß man, was kommt: Insolvenz anmelden und von vorn
    !first && saved.firm?.runs ? button(t("Insolvenz anmelden"), () => invite(course.LAST, true)) : null, button(t("Weiter"), () => invite(course.LAST), !first && saved.firm?.runs ? "plain" : undefined));
}
function report({ count: left, score, time, aims, bar }) {
  if (bar) run.limits = bar;
  if (left !== undefined && Number(run.tally.dataset.left) !== left) drawMoves(left);
  if (score !== undefined && score !== run.score) {
    const from = run.score, [two, three] = run.limits, full = three * 1.08;
    run.score = score;
    if (time === undefined) run.figure.textContent = number.format(score);
    run.bar.style.width = Math.min(100, score / full * 100) + "%";
    [two, three].forEach((least, i) => { run.marks[i].style.left = least / full * 100 + "%"; if (from < least && score >= least) { run.marks[i].classList.add("lit"); noise.star(i); } });
    brag(from, score);
  }
  if (time !== undefined) run.figure.textContent = lasted(time);   // im Finale zählt die Zeit, siehe headline()
  aims?.forEach(([name, shapes, left, text], i) => {
    const chip = run.aims.children[i], art = Array.isArray(shapes[0][0]) ? shapes.length : 1;   // im Finale sind es so viele Sterne, wie noch zu holen sind
    if (!chip || chip.title !== name || chip.querySelectorAll("svg").length !== art) { const [fresh] = chips([{ left, name, shapes, text, boss: brute(run.number) }]); if (chip) chip.replaceWith(fresh); else run.aims.append(fresh); return; }
    if (Number(chip.dataset.left) === left && (text ?? chip.lastChild.textContent) === chip.lastChild.textContent) return;
    if (chip.classList.contains("boss")) chip.style.setProperty("--life", left / (chip.dataset.most ||= chip.dataset.left));
    chip.dataset.left = left;
    chip.lastChild.textContent = text ?? (left ? number.format(left) : "✓");
    chip.classList.toggle("done", !left);
    if (text === undefined) bump(chip);
  });
}

/** Trägt den Sieg ein. Das kommt vor der Feier: Wer beim Nachtisch geht oder mitten im letzten Schlag das Fenster schließt, hat trotzdem gewonnen. */
function book() {
  const n = run.number, c = course.chapter(n), k = course.place(n), forever = course.endless(n), first = course.fresh(saved, n), boss = course.boss(n);
  const cheap = run.bought || run.waved;   // gekauft oder durchgewunken: Das zählt, aber nur gerade so
  run.spare = run.waved ? 0 : match ? match.moves : run.result.spare || 0;
  const steps = run.waved || match?.purse ? [] : match?.dessert() || [], score = match ? match.score : run.score, now = cheap ? 1 : match ? match.stars : Math.max(1, run.result.stars);
  if (course.dish(n)) return { steps, score, now, ...dine(n, now, score) };
  const better = first || now > stars(n);   // wer ein altes Level nur wiederholt, füllt sich damit nicht die Speisekammer
  const prime = now === 3 && !saved.stars.slice(course.first(c) - 1, course.first(c) - 1 + course.CHAPTERS[c].size).includes("3");   // die ersten drei Sterne in diesem Kapitel
  if (forever) saved.endless[c] = Math.max(saved.endless[c], k);
  else if (now > stars(n)) saved.stars = saved.stars.padEnd(n, "0").slice(0, n - 1) + now + saved.stars.slice(n);
  if (first) { saved.ways[c] = k; saved.fails[c] = 0; saved.level = course.total(saved) + 1; }
  const fresh = first && c === 0 && SPELLS.find(name => SINCE[name] === skill());   // was die nächste Karte erst erklärt, wird hier noch nicht verschenkt
  const gifts = Array.from({ length: first && !fresh ? (now === 3 ? 1 : 0) + (boss ? 2 : 0) : 0 }, () => some(goods())), hidden = boss ? gifts.splice(0) : [];
  let up = false;
  if (!cheap && !forever) {
    saved.wins = Math.min(999, saved.wins + 1);
    if (better) saved.pig = Math.min(fair.PIG, saved.pig + run.spare);
    if (better && saved.wins % 5 === 0) hidden.push(some(goods()), some(goods()));
    const meat = fair.earn(g, better ? now : 1);
    up = meat.length > 0;
    gifts.push(...meat);
  }
  give([...gifts, ...hidden, ...fresh ? [fresh, fresh, fresh] : []]);
  const mine = [score, n, daysNow()], old = run.record;
  if (!cheap && !forever) saved.best = [...saved.best, mine].sort((a, b) => b[0] - a[0]).slice(0, 10);
  const rank = saved.best.indexOf(mine) + 1;
  dirty = true;
  keep();
  return { steps, score, now, first, gifts, hidden, rank, old, prime, up };
}
const WAKERS = ["pointerdown", "keydown"], wake = () => noise.open();   // die Musik spielt, sobald irgendwer irgendetwas anfasst
const closing = () => { if (run?.final) run.booked ||= book(); };

async function finish() {
  run.started = false;
  run.fared = "won";
  run.going = false;
  noise.rushed(false);
  shout(match?.moves && !match.purse ? t("Nachtisch!") : t("Aufgegessen!"));
  noise.cheer(2);
  const n = run.number, boss = course.boss(n), { steps, score, now, first, gifts, hidden, rank, old, prime, up } = run.booked ||= book();
  await rest(match && (!boss || saved.plain) ? 800 : 200);   // die anderen Spiele hatten schon ihren eigenen Abspann, ein Endgegner seinen letzten Schlag
  if (!run) return;
  run.speed = 1.5;
  run.feast = true;
  if (steps.length > 20) say(t("Der Nachtisch kommt. Antippen spult vor."));
  await play(steps);
  if (!run) return;
  if (course.endless(n) && course.place(n) < 999) { shout(t("{0} geschafft!", course.called(n)), "#ffd21f"); return further(n + 1); }
  if (course.endless(n)) return terminus(1);   // Runde 999. Irgendwann ist auch gut.
  run.speed = 1;
  run.feast = run.hurry = false;
  run.sparks = [];   // ein Wort aus der letzten Kette stünde sonst quer über der Karte
  drawSpells();
  drawTrophy();
  say(quip(SAYINGS.won));
  hop();
  noise.music(false);
  if (course.dish(n)) return digest(n, true);
  const title = boss ? t("Endgegner verputzt!") : t("Restlos verputzt!"), record = rank === 1 && old > 0, grand = boss || record || prime;
  if (grand) noise.gala(); else noise.win();
  await feast({ title, score, rockets: run.spare, stars: now, record: record ? t("Highscore!") : "", grand });
  if (run?.number !== n || run.fared !== "won") return;
  rain(now === 3);
  const lights = rating(now);
  lights.classList.add("big");
  if (!run.gala) [...lights.children].forEach((star, i) => { star.classList.remove("lit"); if (i < now) setTimeout(() => { if (!run) return; star.classList.add("lit"); noise.star(i + 1); bump(star); }, 500 + i * 420); });
  card(el("h2", { textContent: title }), lights, el("p", { className: "score" }, el("strong", { textContent: t("{0} Kalorien", number.format(score)) })),
    run.bought ? el("p", { className: "help", textContent: t("Gekauft ist gekauft: ein Stern, kein Highscore, kaum Würde.") }) : null,
    rank ? el("p", { className: record ? "best-ever" : "", textContent: record ? t("Neuer Highscore! Bisher: {0}", number.format(old)) : t("Platz {0} in deiner Bestenliste", number.format(rank)) }) : null,
    run.result?.post ? letter(run.result.post, t("Beigelegt: {0} für den Vorrat. Das sind hier {1}.", plural(ENCLOSED, "Zug", "Züge"), amount(run.per * ENCLOSED / HELPING))) : null,
    run.result?.paper ? el("details", { className: "paper" }, ...run.result.paper.flatMap(([said, meant], i) => [i ? el("p", { textContent: said }) : el("summary", {}, el("strong", { textContent: t("Arbeitszeugnis") }), el("span", { textContent: said })), el("p", { className: "meant", textContent: t("Im Klartext: {0}", meant) })])) : null,
    gifts.length ? el("p", { className: "gifts" }, el("span", { textContent: t("Dazu gibt es:") }), ...fair.codes(gifts)) : null,
    ...honours().map(badge), hidden.length ? fair.tin(hidden) : null, prime ? el("p", { className: "perk", textContent: t("Drei Sterne! Jeder Stern bringt später im Finale mehr Ertrag. Für immer.") }) : null, run.bought ? null : fair.takings(g, up),
    el("div", { className: "actions" }, button(course.place(n) === course.CHAPTERS[course.chapter(n)].size ? t("Weiter") : t("Nächstes Level"), () => onwards(n, first)), button(t("Noch mal"), () => invite(n, true), "plain")));
  run.spoken.textContent = t("{0} von {1} Sternen", now, 3);
}
/** Trägt das Tagesgericht ein, wenn es der erste Teller des Tages ist -> { counts, full, gifts } */
function dine(n, now, score) {
  const day = course.dayOf(n), counts = !dish.eaten(saved, day), full = counts && dish.serve(saved, day, now, score), gifts = full ? [0, 1, 2].map(() => some(goods())) : [];
  if (full) give(gifts);
  dirty ||= counts;
  keep();
  return { counts, full, gifts };
}
/** Die Karte nach dem Tagesgericht */
async function digest(n, won) {
  const here = run, day = course.dayOf(n), { score, now, counts, full, gifts } = run.booked ||= { score: match ? match.score : run.score, now: 0, ...dine(n, 0, match ? match.score : run.score) };
  if (won) {
    if (now === 3 || full) noise.gala(); else noise.win();
    await feast({ title: t("Tagesgericht verputzt!"), score, rockets: run.spare, stars: now, record: full ? t("Karte voll!") : "", grand: now === 3 || full });
    if (run !== here || run.number !== n || run.fared !== "won") return;
    rain(now === 3);
  }
  card(el("h2", { textContent: won ? t("Tagesgericht verputzt!") : t("Teller nicht leer") }), el("p", {}, el("strong", { textContent: dish.named(day) })), rating(now), el("p", { className: "score" }, el("strong", { textContent: t("{0} Kalorien", number.format(score)) })),
    !won && fault() ? el("p", { className: "why", textContent: fault() }) : null, dish.punched(full || saved.dish.slice(3)),
    full ? el("p", { className: "perk", textContent: t("Die Stempelkarte ist voll. Das elfte Gericht ist umsonst, wie die zehn davor.") }) : null, gifts.length ? el("p", { className: "gifts" }, el("span", { textContent: t("Dazu gibt es:") }), ...fair.codes(gifts)) : null, ...honours().map(badge),
    counts ? dish.brag(day, now, score) : el("p", { className: "help", textContent: t("Das war Nachschlag. Gewertet ist der erste Teller.") }), el("p", { className: "help", textContent: dish.tomorrow(day) }),
    button(t("Weiter fressen"), () => invite(course.next(saved, Math.max(0, saved.chapter)))), el("div", { className: "actions" }, button(t("Nachschlag"), () => invite(n), "plain"), button(t("Andere Spiele"), () => pickChapter(), "plain")));
  run.spoken.textContent = t("{0} von {1} Sternen", now, 3);
}
/** Endlos macht nach der ersten und dann nach jeder dritten Runde die Kantine auf: zwei Beilagen, eine kommt für den Rest des Laufs auf den Teller */
async function canteen(n) {
  const here = run;
  let food;
  try { food = await import("./canteen.js"); } catch { return; }   // ohne Kantine geht es auch weiter
  const { EVERY, SIDES, menu } = food, game = run?.other || "match", all = SIDES[game];
  if (run !== here || (course.place(n) - run.entry) % EVERY !== 1) return;
  run.lunch = true;
  noise.star(3);
  noise.music(saved.music, "bossa");
  await new Promise(done => {
    const plate = Object.entries(run.sides).flatMap(([key, many]) => Array(many).fill(all[key]));
    const since = performance.now(), take = key => {
      if (performance.now() - since < 600) return;   // ein Tipper, der noch dem Spiel galt, wählt nicht für den ganzen Lauf
      run.lunch = false;
      run.sides[key] = (run.sides[key] || 0) + 1;
      if (key === "soup") match.moves += 5;   // dazu kommt der eine, den es ab jetzt in jeder Runde gibt
      if (key === "spice") gift();
      run.card.hidden = true;
      noise.crunch(3, 4);
      hop();
      tune();
      run.word = t("{0}? Immer her damit.", all[key][0]);
      done();
    };
    card(el("h2", { textContent: t("Die Kantine hat auf") }), el("p", { textContent: t("Eine Beilage geht aufs Haus. Sie gilt, bis der Lauf zu Ende ist.") }),
      el("div", { className: "sides" }, ...menu(game, run.sides).map(key => { const [name, what, shapes] = all[key], had = run.sides[key]; return el("button", { type: "button", className: "side", on: { click: () => take(key) } }, picture(shapes), el("strong", { textContent: had ? `${name} ×${had + 1}` : name }), el("span", { textContent: what })); })),
      plate.length ? el("p", { className: "eaten-sides" }, t("Schon auf dem Teller:"), ...plate.map(([name, , shapes]) => el("span", { title: name, role: "img", "aria-label": name }, picture(shapes)))) : null);
  });
}
/** Endlos hält nur an, wenn Oma geschrieben hat: Den Brief gibt es kein zweites Mal */
const read = post => new Promise(done => {
  const since = performance.now();
  card(letter(post, t("Beigelegt: {0} für den Vorrat.", plural(ENCLOSED, "Zug", "Züge"))), button(t("Weiter"), () => { if (performance.now() - since > 600) done(); }));   // ein Tipper, der noch dem Spiel galt, blättert nicht weg
});
/** Endlos geht es ohne Karte weiter */
async function further(n) {
  const here = run;
  await rest(900);
  if (run !== here) return;
  if (here.result?.post) await read(here.result.post);
  if (run !== here) return;
  await canteen(n);
  if (run !== here) return;
  begin(n, true);
  if (match) { const { left, top, width } = run.lid.getBoundingClientRect(); floating("+" + number.format(supply(course.place(n))), left + width / 2, top, run.cell * .9, "#a5e3c4", 1300); noise.star(2); }
  if (run.other) lay(n, (await arcade.load(run.other)).brief(course.step(n)));
  if (run === here) return start();
}
/** Die Feier, siehe gala.js. Klemmt sie oder soll sich nichts bewegen, kommt gleich die Karte. */
async function feast(what) {
  const here = run;
  if (calm.matches) return;
  try {
    const { celebrate } = await import("./gala.js"), show = await celebrate(here.tray, what);
    if (run !== here || here.fared !== "won") return show.close();
    here.gala = show;
    await show.done;
  } catch (error) { console.error(error); }
}
/** Woran es lag, mit einem Rat. Band und Kanone wissen es selbst */
const fault = () => match ? lacking() : run.result?.why || "";
/** Dreierlei: ein Rat zu dem, wovon im Verhältnis am meisten übrig ist */
function lacking() {
  const rest = match.left(), { goal } = match, share = Object.entries(rest).filter(([name, left]) => name !== "eat" && left && goal[name]).map(([name, left]) => [left / Math.max(left, Number(goal[name]) || 1), name]);
  for (const [i, [kind, left]] of rest.eat.entries()) if (left) share.push([left / goal.eat[i][1], "eat", NAMES[dishes[kind]]]);
  const [[, what, name] = []] = share.sort((a, b) => b[0] - a[0]);
  return {
    eat: filing() ? t("Es fehlte vor allem: {0}. Setz die Sorte auf den Filter, dann holt Dieter nach {1} Reihen alle.", name, NEED - 1) : t("Es fehlte vor allem: {0}. Nimm zuerst, was auf dem Teller steht.", name),
    spam: t("Spammails lassen sich nicht schieben. Räum direkt daneben etwas ab."), aspic: t("Sülze geht weg, wenn du genau auf ihr etwas abräumst. Dunkle braucht es zweimal."),
    locks: t("Kettenbriefe gehen auf, wenn du direkt daneben etwas abräumst."), offers: t("Angebote laufen ab. Friss zuerst das mit der kleinsten Zahl."),
    solid: t("Unverdauliches muss unten hinaus. Räum die Spalte darunter frei."), letters: t("Omas Briefe müssen nach ganz unten. Räum die Spalte darunter frei."),
    calories: t("Vier oder fünf auf einmal bringen viel mehr Kalorien als drei."), boss: goal.trick === "reply" ? t("Große Fänge und Ketten tun dem Endgegner am meisten weh.") : t("Spammails treffen den Endgegner am härtesten. Räum neben ihnen ab."),
  }[what] || "";
}
/** back: Die Karte war schon da, jemand kommt nur aus dem Laden zurück */
function lose(back = false) {
  const c = course.chapter(run.number);
  run.started = run.going = false;
  run.fared = "lost";
  run.wish = null;
  if (!back) {
    noise.music(false);
    noise.lose();
    run.sparks = [];
    spit();
    say(quip(SAYINGS.lost));
    if (!run.failed && course.fresh(saved, run.number)) { saved.fails[c] = Math.min(99, saved.fails[c] + 1); dirty = true; }
    run.failed = true;
  }
  if (course.endless(run.number)) return terminus();
  if (course.dish(run.number)) return digest(run.number, false);
  const fails = course.fresh(saved, run.number) ? saved.fails[c] : 0, left = match ? goals().filter(({ left }) => left) : [...run.aims.children].map(chip => ({ left: Number(chip.dataset.left), name: chip.title, chip })).filter(({ left }) => left);
  const told = !match && run.reason, why = fault(), again = () => invite(run.number, true);   // told: Nachlegen gab es eben schon
  card(el("h2", { textContent: t("Teller nicht leer") }), ...honours().map(badge), why ? el("p", { className: "why", textContent: why }) : null, left.length ? el("p", { className: "leftover", textContent: t("Das ist übrig geblieben:") }) : null, el("ul", { className: "aims" }, ...match ? chips(left) : left.map(({ chip }) => chip.cloneNode(true))),
    saved.wins ? el("p", { className: "perk", textContent: t("Deine Siegesserie ({0}) ist in Gefahr!", number.format(saved.wins)) }) : null,
    button(t("Noch mal von vorn"), () => { if (fails === 3) fair.lives(g, again); else again(); }), match ? supplies() : null, told ? null : larder(),
    fails >= TIRED ? el("p", { className: "help", textContent: t("{0} Versuche, dasselbe Level. Nebenan gibt es zwei andere Spiele, die dich noch nicht kennen.", number.format(fails)) }) : null,
    el("div", { className: "actions" }, button(t("Zur Karte"), () => chart(), "plain"), fails >= TIRED ? button(t("Andere Spiele"), () => pickChapter(), "plain") : null, fails >= WEARY ? button(t("Durchwinken lassen (ein Stern, kein Highscore)"), wave, "plain") : null));
  run.spoken.textContent = [t("Teller nicht leer"), ...left.map(({ left: rest, name }) => `${name}: ${number.format(rest)}`)].join(", ");
  run.renew = () => lose(true);
  keep();
}
const TIRED = 5, WEARY = 8;   // nach so vielen Niederlagen gibt es einen Rat, danach einen Ausweg
/** Wer an einem Level hängen bleibt, wird irgendwann durchgelassen. Das kostet nur Würde. */
function wave() {
  const n = run.number;
  run.waved = true;
  run.fared = "won";
  run.renew = null;
  const { first } = run.booked ||= book();
  noise.cash();
  card(el("h2", { textContent: t("Durchgewunken") }), rating(1), el("p", { textContent: t("Ein Stern, kein Highscore, und niemand hat etwas gesehen.") }), button(t("Weiter"), () => onwards(n, first)));
}
/** Endlos ist auch nur ein Wort: Hier ist Schluss. won: 1, wenn sogar die letzte Runde geschafft ist */
function terminus(won = 0) {
  const n = run.number, c = course.chapter(n), far = course.place(n) - run.entry + won, best = run.former, reached = far && course.place(n) - 1 + won;   // wer später einsteigt, hat die Runden davor schon einmal geschafft
  card(el("h2", { textContent: t("Endstation") }), ...honours().map(badge), el("p", { className: "score" }, el("strong", { textContent: far ? t("{0} geschafft", plural(far, "Runde", "Runden")) : t("Gleich in Runde {0}", run.entry) })),
    won ? el("p", { textContent: t("Runde 999. Mehr steht nicht auf der Karte.") }) : match ? el("p", { textContent: t("Verhungert vor vollem Teller. {0} Kalorien, und der Magen ist trotzdem leer.", number.format(match.score)) }) : null,
    !won && fault() ? el("p", { className: "why", textContent: fault() }) : null,
    reached > best ? el("p", { className: "best-ever", textContent: t("So weit bist du noch nie gekommen.") }) : reached && reached === best ? el("p", { textContent: t("Genau so weit wie dein Rekord. Die Dose ist beeindruckt, aber nur höflich.") }) : best ? el("p", { textContent: t("Dein Rekord: Runde {0}", number.format(best)) }) : null,
    button(t("Noch mal von vorn"), () => invite((c + 1) * 1000 + 1)), button(t("Andere Spiele"), () => pickChapter(), "plain"));
  keep();
}

/** Die zehn besten Spiele. Wer mag, vergleicht sich mit den anderen Zugängen hier. Gekaufte Siege zählen nicht. */
const dated = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
function highscore() {
  const row = (place, cells, mine) => el("tr", { className: mine ? "mine" : "" }, el("th", { scope: "row", textContent: number.format(place) }), ...cells.map(textContent => el("td", { textContent })));
  const others = el("div", { className: "others" }), box = el("dialog", { className: "confirm highscore", "aria-labelledby": "highscore-title" }, el("h2", { id: "highscore-title", textContent: t("Highscore") }),
    saved.best.length ? el("table", {}, el("tbody", {}, ...saved.best.map(([score, n, day], i) => row(i + 1, [t("{0} Kalorien", number.format(score)), `${course.playing(n)}, ${course.called(n)}`, dated.format(new Date(day * 864e5))])))) : el("p", { textContent: t("Noch leer. Ein gewonnenes Level reicht für Platz eins.") }),
    saved.endless.some(Boolean) ? el("ul", { className: "endless" }, el("li", {}, el("strong", { textContent: t("Endlosmodus") })), ...course.CHAPTERS.map(({ play }, c) => saved.endless[c] ? el("li", { textContent: `${play}: ${course.record(c, saved.endless[c])}` }) : null)) : null,
    el("label", { className: "join" }, el("input", { type: "checkbox", checked: saved.open, on: { change: async event => {
      const wish = event.target.checked;
      try {   // sofort und für alle drei Spielstände
        saved.open = (await api("game", { open: wish, who: saved.who })).open;
      } catch (error) { complain(error); }
      event.target.checked = saved.open;
      compare();
    } } }), el("span", {}, t("Mit den anderen Zugängen auf dieser Maschine vergleichen"),
      el("small", { textContent: t("Sie sehen dann Name, Rekord, Level und Sterne deines Maskottchens, und du ihre. Sonst nichts.") }))), others,
    el("div", { className: "actions" }, el("button", { type: "button", className: "solid", textContent: t("Zuklappen"), on: { click: () => box.close() } })));
  const compare = async () => {
    const table = saved.open ? (await api("game").catch(complain))?.table || [] : [];
    others.replaceChildren(...table.length > 1 ? [el("table", {}, el("tbody", {}, ...table.map(([name, score, n, sum, mine], i) => row(i + 1, [name, t("{0} Kalorien", number.format(score)), t("{0} Level", number.format(n - 1)), number.format(sum) + " ★"], mine))))] :
      table.length ? [el("p", { textContent: t("Bisher macht sonst niemand mit. Damit bist du ganz vorn und ganz hinten zugleich.") })] : []);
  };
  box.addEventListener("close", () => box.remove());
  document.body.append(box);
  box.showModal();
  compare();
}

/** Was die Klopskanone zusammengereimt hat. Wo etwas fehlt, steht, was man dafür mit einem Klops treffen muss. */
async function poems(shelf) {
  const { album: all } = await (await import("./arcade.js")).load("cannon"), list = all();
  shelf.append(el("h3", { textContent: t("Poesiealbum") }), el("p", { textContent: t("{0} von {1} Betreffzeilen gedichtet, jede mit einem einzigen Klops.", number.format(list.filter(([i]) => saved.poems.includes(i)).length), number.format(list.length)) }),
    el("ol", {}, ...list.map(([i, title, need]) => saved.poems.includes(i) ? el("li", {}, el("strong", { textContent: title })) : el("li", { className: "missing" }, el("strong", {}, ...Array.isArray(need) ? need.map(shapes => picture(shapes)) : [t("{0} auf einen Schlag", number.format(need))])))));
}
/** Omas Briefe zum Nachlesen */
async function mailbag(shelf) {
  const { album } = await (await import("./arcade.js")).load("belt"), { face, letters } = album(), all = letters.flatMap(([n, text], i) => saved.poems.includes(n) ? [{ i, text, face }] : []);
  if (!all.length) return;
  shelf.append(el("h3", { textContent: t("Post von Oma") }), el("p", { textContent: t("{0} von {1} Briefen sind da. Oma schreibt nach einer Schicht, in der keiner von ihr gefressen wurde.", number.format(all.length), number.format(letters.length)) }),
    letter(all.at(-1)), ...all.length > 1 ? [el("details", {}, el("summary", { textContent: t("Von Anfang an lesen") }), ...all.slice(0, -1).map(one => letter(one)))] : []);
}
/** Das Sammelalbum: jede Spammail, die schon einmal gefressen wurde */
function album() {
  const verses = el("section", { className: "verses" }), post = el("section", { className: "verses" });
  if (saved.poems.some(n => n < GRAN)) poems(verses).catch(stuck);
  if (saved.poems.some(n => n >= GRAN)) mailbag(post).catch(stuck);
  const box = el("dialog", { className: "confirm album", "aria-labelledby": "album-title" }, el("h2", { id: "album-title", textContent: t("Speisekarte und Sammelalbum") }),
    el("div", { className: "pages", tabIndex: 0, role: "region", "aria-labelledby": "album-title" },
      el("ul", { className: "menu", "aria-label": t("Speisekarte") }, ...MENU.map((why, i) => el("li", {}, picture([...ART, MAIL, OFFER, LETTER][i]), el("div", {}, el("strong", { textContent: [...NAMES, t("Spammail"), t("Angebote"), t("Omas Brief")][i] }), el("span", { textContent: why }))))),
      el("p", { textContent: t("{0} von {1} Spammails gekostet.", number.format(saved.mails.length), number.format(MAILS.length)) }), el("ol", {}, ...MAILS.map(([from, subject], i) => saved.mails.includes(i) ? el("li", {}, el("span", { textContent: from }), el("strong", { textContent: subject })) : el("li", { className: "missing" }, el("span", { textContent: "???" }), el("strong", { textContent: t("Noch nicht gefressen") })))),
      verses, post, el("h3", { textContent: t("Medaillen aus dem Spiel") }), cabinet([haul(saved)])),
    el("label", { className: "join" }, el("input", { type: "checkbox", checked: saved.plain, on: { change: event => { decide("plain", event.target.checked); keep(); } } }), el("span", {}, t("Zaubern ohne Minispiel"),
      el("small", { textContent: t("Dann wirkt jeder Zauber normal stark, nie schwach und nie stark.") }))),
    el("div", { className: "actions" }, el("button", { type: "button", className: "solid", textContent: t("Zuklappen"), on: { click: () => box.close() } })));
  box.addEventListener("close", () => box.remove());
  document.body.append(box);
  box.showModal();
}

// --- Kommen und Gehen ---

const whole = stand => { const all = { ...spare, ...stand, spells: { ...spare.spells, ...stand.spells }, mails: [...stand.mails || []], lore: [...stand.lore || []], poems: [...stand.poems || []], dish: [...stand.dish || []], ...Object.fromEntries(["ways", "told", "fails", "endless"].map(what => [what, [...stand[what] || spare[what]]])) }; delete all.table; delete all.tins; return all; };   // die Rekorde der anderen und das Regal gehören nicht dazu
let stowed = 0;   // so viele Züge aus echtem Spam kamen auf diesem Gerät schon in den Vorrat
const stock = ({ spells, moves, pig, wins, spent, meat, season, counted }) => ({ spells: { ...spells }, moves, pig, wins, spent, meat, season, counted, stowed });
/** Zu jedem Spielstand: was im Vorrat lag, als Server und Browser sich zuletzt einig waren (was), und was ein Speichern mitnahm, dessen
 * Antwort noch aussteht (posted: Kennung -> Vorrat). Daran zeigt sich, was hier seitdem dazukam und was verbraucht wurde. */
const pacts = new WeakMap();
const agree = (one, was = stock(one)) => { pacts.set(one, { was, posted: new Map() }); return one; };
/** So viele dieser Züge hat das andere Gerät für denselben Spam auch schon verbucht */
const twice = (newer, mine, was) => Math.max(0, Math.min(stowed - was.stowed, Math.min(newer.counted, mine.counted) - was.counted));
/** Der Vorrat des neueren Stands, und dazu, was hier seitdem gewonnen und verbraucht wurde. Echter Spam, den beide verbucht haben, zählt nur einmal. */
function pooled(newer, mine, was) {
  const sum = (there = 0, here = 0, then = 0, most = 99) => Math.min(most, Math.max(0, there + here - then)), more = (what, most) => sum(newer[what], mine[what], was[what], most), old = was.season === mine.season ? was.meat : 0;
  return { moves: sum(newer.moves, mine.moves - twice(newer, mine, was), was.moves, FULL), pig: more("pig", fair.PIG), wins: more("wins", 999), spent: more("spent", 1e15), counted: Math.max(newer.counted, mine.counted), wheel: Math.max(newer.wheel, mine.wheel),
    spells: Object.fromEntries(Object.keys({ ...newer.spells, ...mine.spells }).map(name => [name, sum(newer.spells[name], mine.spells[name], was.spells[name])])),
    ...mine.season > newer.season ? { season: mine.season, meat: mine.meat } : { season: newer.season, meat: mine.season === newer.season ? Math.min(9999, newer.meat + Math.max(0, mine.meat - old)) : newer.meat } };
}
/** Welcher Betrieb weiter ist: mehr Insolvenzen, sonst mehr verdient. Zusammenlegen lassen sich zwei nicht. */
const ahead = (one, other) => !one || other && ((other.runs || 0) - (one.runs || 0) || other.sum - one.sum) > 0 ? other : one;
/** Nur die erfüllten Auflagen gelten aus beiden */
const pledged = (firm, other) => { const vows = (firm?.vows || 0) | (other?.vows || 0); return vows > (firm?.vows || 0) ? { ...firm, vows } : firm; };
const joint = (one, other) => { const best = ahead(one, other); return pledged(best, best === one ? other : one); };
/** Zwei Geräte haben gespielt: Der Fortschritt zählt von beiden, der Vorrat vom neueren Stand plus dem, was hier dazukam, und der Rest
 * vom neueren, außer was hier gerade umgestellt wurde. */
const unite = (newer, mine, was) => ({
  ...newer, ...pooled(newer, mine, was), day: Math.max(newer.day, mine.day), streak: mine.day > newer.day ? mine.streak : mine.day === newer.day ? Math.max(newer.streak, mine.streak) : newer.streak, ...Object.fromEntries([...decided].map(what => [what, mine[what]])), ...(([ways, told, endless]) => ({ ways, told, endless, level: ways.reduce((sum, one) => sum + one, 1), fails: newer.fails.map((one, c) => mine.ways[c] > newer.ways[c] ? mine.fails[c] : one) }))(["ways", "told", "endless"].map(what => newer[what].map((one, i) => Math.max(one, mine[what][i])))), mails: [...new Set([...newer.mails, ...mine.mails])], gold: newer.gold || mine.gold, lore: [...new Set([...newer.lore, ...mine.lore])], poems: [...new Set([...newer.poems, ...mine.poems])],
  firm: joint(newer.firm, mine.firm), dish: dish.fresher(newer.dish, mine.dish), stars: Array.from({ length: Math.max(newer.stars.length, mine.stars.length) }, (_, i) => Math.max(newer.stars[i] || 0, mine.stars[i] || 0)).join(""),
  best: [...newer.best, ...mine.best.filter(one => !newer.best.some(other => String(other) === String(one)))].sort((a, b) => b[0] - a[0]).slice(0, 10),
});
/** Der Stand vom Server kommt zu dem hier dazu. Danach gilt der vom Server als vereinbart, und was hier dazukam, ist noch zu speichern.
 * Kennt der Server die Kennung eines Speicherns von hier, dann kam es an, und nur die Antwort ging verloren. */
function blend(there, mine) {
  const { was: then, posted } = pacts.get(mine), was = (there.marks || []).reduce((last, mark) => posted.get(mark) || last, then), both = twice(there, mine, was);
  agree(Object.assign(mine, unite(there, mine, was)), { ...stock(there), stowed: was.stowed + both });
}
/** Wird eine Dose weggeworfen, zählt ihre Fassung ab der nächsten Million weiter, siehe LIFE in mascot.py. Dann ist es nicht mehr dieselbe. */
const thrown = (there, mine) => !there.rev && mine.rev > 0 || Math.floor(there.rev / 1e6) !== Math.floor(mine.rev / 1e6);
const decided = new Set();   // hier umgestellt und noch nicht gespeichert
function decide(what, value) { saved[what] = value; decided.add(what); dirty = true; }
let dirty = false, saving = Promise.resolve(), again = 0;   // again: wann ein gescheitertes Speichern wiederholt wird
function keep() {
  if (dirty) {
    dirty = false;
    saving = saving.then(send);
  }
  return saving;
}
/** Was der Server von dieser Dose weiß, auch wenn anderswo gerade aus einer anderen gespielt wird */
const recall = async mine => whole(await api("game", { pick: mine.tin, who: mine.who }));
/** Der Stand eines anderen Geräts kommt dazu. -> false: Hier hat sich inzwischen jemand anderes angemeldet */
function adopt(there, mine) {
  if (there.who !== mine.who) { location.reload(); return false; }
  if (thrown(there, mine)) { dirty = false; location.reload(); return false; }   // diese Dose wurde anderswo weggeworfen, und dabei bleibt es
  blend(there, mine);
  if (run) { drawSpells(); drawTrophy(); run.renew?.(); }
  return true;
}
/** Wieder da. Ist hier alles gespeichert, zählt, was inzwischen anderswo gespielt wurde. Sonst regelt es das nächste Speichern. */
async function catchUp() {
  const mine = saved;
  await saving;
  const there = dirty ? null : await recall(mine);
  if (there && run && saved === mine && !dirty && (there.who !== mine.who || there.rev > mine.rev || thrown(there, mine))) adopt(there, mine);   // eine kleinere Fassung ist nur eine Antwort, die sich verspätet hat
}
async function send() {
  const mine = saved;
  // Ein Wert außerhalb der Grenzen, und der Server nähme gar nichts mehr an
  Object.assign(mine, { moves: Math.min(FULL, Math.max(0, mine.moves)), pig: Math.max(0, mine.pig), spells: Object.fromEntries(Object.entries(mine.spells).map(([name, n]) => [name, Math.min(99, Math.max(0, n))])) });
  try {
    for (let tries = 1; ; tries++) {
      try {
        const sent = [...decided].map(what => [what, mine[what]]), now = stock(mine), mark = 1 + Math.floor(Math.random() * 999999999);
        pacts.get(mine).posted.set(mark, now);
        const { rev } = await api("game", { ...mine, mark });
        if (rev > mine.rev) { mine.rev = rev; agree(mine, now); }
        for (const [what, value] of sent) if (mine[what] === value) decided.delete(what);
        break;
      } catch (error) {
        if (error.status !== 409 || tries > 3) throw error;
      }
      if (!adopt(await recall(mine), mine)) return;
    }
    again = 0;
  } catch (error) {
    dirty = true;
    if (!again) complain(error);
    again = performance.now() + 10000;
  }
}
/** Wo das Feld im Fenster liegt. Beim Scrollen verschiebt es sich. In den anderen Spielen ist es das größte Quadrat mitten in deren Bild. */
function locate() {
  if (!run) return;
  const own = run.field.getBoundingClientRect(), box = own.width ? own : run.tray.getBoundingClientRect(), side = Math.min(box.width, box.height || box.width);
  if (!own.width && side) run.cell = side / SIZE;
  run.left = box.left + (own.width ? 0 : (box.width - side) / 2);
  run.top = box.top + (own.width ? 0 : (box.height - side) / 2);
}
function fit() { measure(); locate(); }
function hidden() {
  noise.pause(document.hidden);
  if (document.hidden) keep(); else catchUp().catch(() => {});   // nur eine Nachfrage: Misslingt sie, bleibt alles, wie es war
}
const styled = () => $("game-style") ? null : new Promise(done => { const link = el("link", { id: "game-style", rel: "stylesheet", href: "/game.css" }); link.addEventListener("load", done); link.addEventListener("error", done); document.head.append(link); });

function toggle(what, label, icon) {
  const node = el("button", { type: "button", className: "round", "aria-label": label, title: label, "aria-pressed": saved[what], on: { click: () => {
    decide(what, !saved[what]);
    node.setAttribute("aria-pressed", saved[what]);
    noise.open();
    if (what === "sound") noise.mute(!saved.sound); else noise.music(saved.music, run.lunch ? "bossa" : run.going ? song() : "map");
    noise.pick();
  } } }, graft(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }), icon));
  return node;
}

/** Das Regal mit den drei Spielständen. then: was passiert, wenn es bei dieser Dose bleibt */
async function rack(there, then = () => {}) {
  const here = run;
  try {
    shelf ??= await import("./pantry.js");
    there ??= await api("game");
  } catch (error) {
    complain(error);
    if (run === here) then();
    return;
  }
  if (run !== here) return;
  if (there.who !== saved.who) return location.reload();
  shelf.pantry({ ...there, tin: saved.tin }, { go: n => change(n, "pick"), drop: n => change(n, "drop") }).addEventListener("close", event => { event.target.remove(); if (run === here) then(); });
}
/** Eine andere Dose, oder dieselbe ganz von vorn. Ton und Musik gelten für den, der spielt, und wandern mit. */
async function change(n, how) {
  const here = run, { who } = saved, habits = ["sound", "music", "plain"].map(what => [what, saved[what]]);
  try {
    if (how === "pick") await keep();
    if (run !== here || how === "pick" && dirty) return;   // Das Speichern hat nicht geklappt und schon Bescheid gesagt: Dann bleibt es bei dieser Dose
    leave();
    document.documentElement.classList.add("playing");   // sonst blitzt die Seite dahinter auf
    await saving;
    if (how === "pick" && dirty) return await enter();   // erst beim Hinausgehen kam etwas dazu, und das ließ sich nicht speichern
    const there = whole(await api("game", { [how]: n, who }));
    if (there.who !== who) return location.reload();
    saved = agree(there);
    dirty = false;
    decided.clear();
    for (const [what, value] of habits) if (saved[what] !== value) decide(what, value);
    chosen = true;
    await enter();
  } catch (error) {
    leave();
    if (location.hash === "#spiel") location.hash = "uebersicht";
    complain(error);
  }
}
export async function enter() {
  if (run) return;
  await saving;   // sonst käme der Stand von vor dem letzten Speichern zurück
  const [fresh] = await Promise.all([api("game"), styled()]), there = dirty && saved.who === fresh.who && saved.tin !== fresh.tin ? await recall(saved) : whole(fresh);
  if (location.hash !== "#spiel" || run) return;
  if (!dirty || saved.who !== there.who || thrown(there, saved)) { saved = agree(there); dirty = false; }
  else if (saved.rev !== there.rev) blend(there, saved);   // das letzte Speichern ist gescheitert
  const spell = (name, does, icon) => el("button", { type: "button", className: "spell", title: does, on: { click: event => { run.keyed = !event.detail; choose(name); } } },
    rune(icon), el("code", { textContent: name.toUpperCase() }), el("small", { textContent: does }), name === "noop" ? null : el("b"));
  const refile = spell("filter", t("Stempelt eine andere Sorte. Kostet nichts."), '<path d="M14 20h72L60 52v30l-20-10V52z"/>');
  refile.classList.add("filter");
  refile.hidden = true;
  const spells = Object.fromEntries(SPELLS.map(name => [name, spell(name, MAGIC[name].does, MAGIC[name].icon)]));
  const field = el("canvas", { id: "field", tabIndex: 0, role: "application", "aria-label": t("Spielfeld. Mit den Pfeiltasten wählen, mit der Leertaste greifen, dann mit einer Pfeiltaste tauschen."), on: { pointerdown: press, pointermove: drag, pointerup: letGo, pointercancel: letGo, pointerleave: () => { if (run) run.over = -1; }, keydown: keys } });
  const part = (tagName, className, more = {}) => el(tagName, { className, ...more }), unit = el("span", { textContent: t("Kalorien") });
  const title = el("button", { type: "button", className: "level", title: t("Zur Karte"), "aria-haspopup": "dialog", on: { click: () => chart() } }), banter = part("p", "banter", { role: "status" }), aims = part("ul", "aims"), left = el("b"), lid = el("button", { type: "button", className: "canlid", title: t("Züge nachlegen"), on: { click: reload } }, left, el("span", { textContent: t("Züge") }), el("em", { textContent: "+", "aria-hidden": "true" })), needle = el("i"), cheat = el("div", { className: "cheat", "aria-hidden": "true" }, el("span", { textContent: t("gegen dich") }), el("div", {}, needle), el("span", { textContent: t("für dich") })), figure = el("strong", { textContent: "0" }), bar = el("i"),
    trophy = el("button", { type: "button", className: "trophy", title: t("Highscore"), on: { click: highscore } }, graft(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }), '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H3.500q0 5 4 5M17 6h3.500q0 5-4 5M12 15v4M8 20h8"/>'), el("span", { className: "unseen", textContent: t("Highscore") + ": " }), el("b", { textContent: "–" })),
    marks = [part("em", "mark"), part("em", "mark")], panel = part("div", "card", { hidden: true, tabIndex: -1, role: "group", "aria-labelledby": "card-title" }), tray = el("div", { className: "tray" }, field, panel), terminal = part("div", "terminal", { role: "log", "aria-live": "off", "aria-label": t("Terminal"), tabIndex: 0 }), sky = el("canvas", { id: "sky", "aria-hidden": "true" }),
    cli = el("input", { type: "text", maxLength: 60, placeholder: t("HELP eintippen"), "aria-label": t("Befehl ans Terminal"), autocomplete: "off", autocapitalize: "none", spellcheck: false, enterKeyHint: "send", on: { keydown: event => { if (event.key === "Escape") run.field.focus({ preventScroll: true }); } } }), spoken = part("p", "unseen", { role: "status" });
  const desk = el("div", { className: "shell" }, terminal, el("form", { className: "cli", autocomplete: "off", on: { submit: command } }, el("span", { "aria-hidden": "true", textContent: ">" }), cli), el("p", { className: "help", textContent: t("Alles nur Theater: Diese Befehle laufen nirgends, kein Postfach wird angefasst.") }),
    el("p", { className: "help", textContent: t("Und ja, das Spiel schummelt: Wer vorn liegt, bekommt schlechteren Nachschub, wer zurückliegt, besseren.") }));
  $("view-spiel").replaceChildren(
    el("header", { className: "top" }, el("a", { className: "round", href: "#uebersicht", "aria-label": t("Zurück zur Übersicht"), title: t("Zurück zur Übersicht") }, graft(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }), '<path d="M15 5l-7 7 7 7"/>')),
      el("div", { className: "name" }, el("h1", { textContent: t("Dosenrausch") }), title),
      el("button", { type: "button", className: "round", "aria-label": t("Speisekarte und Sammelalbum"), title: t("Speisekarte und Sammelalbum"), on: { click: album } }, graft(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }), '<path d="M4 6h16v12H4zM4 7l8 6 8-6"/>')),
      toggle("sound", t("Ton"), '<path d="M4 9.500v5h4l5 4v-13l-5 4zM16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>'), toggle("music", t("Musik"), '<path d="M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-2-2.400M19 16a2.500 2.500 0 1 1-2-2.400"/>')),
    el("div", { className: "table" },
      el("div", { className: "guest-box" }, el("button", { id: "stand", type: "button", "aria-label": t("Dieter anstupsen"), on: { click: () => { hop(); noise.open(); noise.burp(); say(opener()); } } }), banter),
      el("div", { className: "meters" }, lid, el("div", { className: "goal" }, aims, el("div", { className: "score" }, el("p", {}, el("span", {}, figure, " ", unit), trophy), el("div", { className: "stars", "aria-hidden": "true" }, bar, ...marks)),
        cheat)),
      tray,
      el("div", { className: "spells", role: "group", "aria-label": t("Zauberbefehle") }, ...Object.values(spells), refile, spell("noop", t("Tut nichts. Kostet auch nichts."), '<circle cx="50" cy="50" r="32" stroke-dasharray="10 14"/>')),
      desk),
    sky, spoken);
  document.documentElement.classList.add("playing");
  run = { refile, field, sky, tray, desk, title, banter, aims, tally: left, lid, figure, unit, trophy, bar, marks, needle, cheat, card: panel, terminal, cli, spells, spoken, tag: 0, pieces: new Map(), board: [], aspic: [], glides: [], sparks: [], shake: 0, stop: 0, speed: 1, clock: 0, now: performance.now(), left: 0, top: 0, cursor: 27, over: -1, aim: "", earned: earned([haul(saved)]) };
  noise.mute(!saved.sound);
  placeDieter("stand");
  print("* OK [CAPABILITY IMAP4rev1 IDLE MOVE RUELPS] " + t("Dosenserver bereit"));
  fit();
  const serve = () => {
    const more = harvest(), first = !saved.day;
    const c = course.unlocked(saved, saved.chapter) ? Math.max(0, saved.chapter) : 0, last = course.next(saved, c);
    if (saved.chapter >= 0 && untold(c)) invite(last);   // erst kommt das Ende, das noch niemand gesehen hat
    else { begin(last); pickChapter(saved.chapter < 0 ? () => { location.hash = "uebersicht"; } : () => invite(last)); }   // womit es weitergeht, wird jedes Mal gefragt
    keep();
    say(welcome() || (more && !first ? t("Echter Spam, frisch gefressen! Der Vorrat wächst um {0}.", number.format(more)) : first ? SAYINGS.inside[0] : quip(SAYINGS.inside)));
    run.next = requestAnimationFrame(frame);
  };
  if (chosen || fresh.tins.filter(Boolean).length < 2) serve(); else rack(fresh, serve).catch(crash);
  chosen = true;
  run.nudge = setInterval(nudge, 1000);
  addEventListener("resize", fit);
  addEventListener("scroll", locate, { passive: true });
  document.addEventListener("visibilitychange", hidden);
  addEventListener("pagehide", closing);
  for (const what of WAKERS) addEventListener(what, wake, { once: true });
}

export function leave() {
  document.documentElement.classList.remove("playing", "mash", "arcade");   // auch wenn beim Aufbauen etwas schiefging: Die Menüs müssen zurückkommen
  if (!run) return;
  run.halt?.abort();
  run.gala?.close();
  if (run.fared === "lost") giveUp();
  if (run.final) finish().catch(() => {});   // der Endgegner lag schon, es fehlte nur der letzte Schlag
  keep();
  fair.close();
  micro?.quit();
  story?.close();
  cancelAnimationFrame(run.next);
  clearInterval(run.nudge);
  removeEventListener("resize", fit);
  removeEventListener("scroll", locate);
  document.removeEventListener("visibilitychange", hidden);
  removeEventListener("pagehide", closing);
  for (const what of WAKERS) removeEventListener(what, wake);
  noise.close();
  document.querySelector("dialog.album, dialog.highscore, dialog.pantry, dialog.chapters")?.close();
  placeDieter("poke");
  if (["", "#uebersicht"].includes(location.hash)) spitOut(run.fared === "won" ? t("Ahh, viel leichter. Und dich habe ich auch gleich ausgespuckt.") : run.fared === "lost" ? t("Bäh. Da drin ist jetzt mehr Unordnung als vorher.") :
    run.fared && run.other === "clicker" ? t("Geh ruhig. Der Betrieb läuft auch ohne dich weiter, halb so schnell, aber ohne Fragen.") : run.fared ? t("Mitten im Essen aufstehen? Ich halte dir den Platz warm.") : t("Schon wieder draußen? Du hast da drin ja gar nichts angefasst."));
  run = match = null;
  $("view-spiel").replaceChildren();
}
