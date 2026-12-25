// Die Geschichte zu Dosenrausch: kurze Szenen zwischen den Leveln, höchstens sechs Sätze, jeder mit einem Klick weg.
// Nach Level 36 ist sie auserzählt, danach geht das Spiel als New Game+ weiter und Norbert kommt immer wieder.

import { BOSS, INK } from "./art.js";
import { el, graft, number, svg, t } from "./core.js";
import { calm, hop, placeDieter } from "./dieter.js";
import * as noise from "./noise.js";

// --- Wer mitspielt, gezeichnet auf 100 mal 100: [Pfad, Füllung, Linie, Breite] ---

const WHITE = "#fff", RED = "#e0304f", GOLD = "#ffd21f", BARE = "none";
const eyes = (x, y, far = 11, big = 15) => [[`M${x - far} ${y}h.1M${x + far} ${y}h.1`, "", INK, big + 5], [`M${x - far} ${y}h.1M${x + far} ${y}h.1`, "", WHITE, big], [`M${x - far + 1.5} ${y + 1.5}h.1M${x + far + 1.5} ${y + 1.5}h.1`, "", INK, big * .42]];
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
  boss: { name: t("Noreply"), pitch: 85, art: BOSS.map(([d, fill, line = INK, wide = 6]) => [d, fill, line, wide * .7]) },
  norbert: { name: t("Norbert"), pitch: 130, art: [
    ["M7 26H93V90H7Z", WHITE], ["M7 26L50 53L93 26Z", "#ffd9df"], ...eyes(50, 60, 15, 13), ["M27 50Q33 45 40 50M60 50Q67 45 73 50", "", INK, 3], ["M38 74Q50 86 62 74Z", INK],
    ["M27 69Q21 78 27 80Q33 78 27 69Z", "#8ccbf5", INK, 2], ["M17 26L14 14L31 26ZM83 26L86 14L69 26Z", RED]] },
};

// --- Wo es spielt: im Posteingang, im Serverraum und ganz oben bei den Absendern ---

const grid = (wide, high, draw) => Array.from({ length: wide * high }, (_, i) => draw(i % wide, Math.floor(i / wide), i)).join("");
const PLACES = {
  inbox: ["#ffc2cb", grid(9, 5, (x, y, i) => `<rect x="${x * 46 - 6}" y="${y * 40 - 4}" width="40" height="34" rx="4" fill="#f79aab"/>` + ((i * 7 + y) % 5 < 2 ? `<path d="M${x * 46} ${y * 40 + 12}h28v18h-28zl14 10 14-10" fill="#fff4f5" stroke="#e57f93" stroke-width="2"/>` : "")) + '<rect y="196" width="400" height="60" fill="#d9657c"/>'],
  servers: ["#2b3a6b", grid(5, 1, x => `<rect x="${x * 82 + 2}" y="-6" width="70" height="208" rx="5" fill="#1d2850"/>` + grid(1, 9, (_, y) => `<rect x="${x * 82 + 9}" y="${y * 22 + 4}" width="56" height="15" rx="3" fill="#35467f"/><path d="M${x * 82 + 16} ${y * 22 + 11.5}h.1m8 0h.1" stroke="${["#a5e3c4", "#ffd21f", "#ff5d73"][(x * 5 + y * 3) % 3]}" stroke-width="4" stroke-linecap="round"/><path d="M${x * 82 + 38} ${y * 22 + 11.5}h20" stroke="#1d2850" stroke-width="3"/>`)) + '<rect y="196" width="400" height="60" fill="#141c3b"/>'],
  tower: ["#3c1d5e", grid(11, 5, (x, y, i) => `<path d="M${(i * 53 + y * 17) % 400} ${(i * 31) % 150 + 6}h.1" stroke="#ffe9a8" stroke-width="${1 + i % 3}" stroke-linecap="round"/>`) + '<circle cx="200" cy="66" r="44" fill="#ffe9a8"/><text x="200" y="87" text-anchor="middle" font-family="Shrikhand" font-size="62" fill="#e3b94e">@</text>' +
    '<path d="M0 200V150h30v-20h24v34h20v-46h34v40h26v-16h20v30h30v-14h40v18h24v-44h30v30h22v-52h32v40h26v-14h42v64z" fill="#241038"/><rect y="196" width="400" height="60" fill="#170925"/>'],
};

// --- Was gesagt wird ---

export const SCENES = {
  1: ["inbox",
    ["post", t("Ah, die neue Dose! Ich bin Elfriede. Briefkasten seit 1974, Rücken seit 1975.")],
    ["dieter", t("Hallo! Ich bin Dieter. Ich bin leer.")],
    ["post", t("Das trifft sich. Das Postfach ist voll. Jede Nacht kommt mehr, und niemand weiß, woher.")],
    ["dieter", t("Kann man das essen?")],
    ["post", t("Schätzchen, das ist Spam. Dafür sind Dosen gemacht! Immer drei auf einmal, sonst gibt es Blähungen.")]],
  3: ["inbox",
    ["prince", t("Halt! Vor euch steht Prinz Vorkasse. Ich besitze vierzig Millionen und suche nur jemanden mit einem Konto.")],
    ["dieter", t("Ich habe kein Konto. Ich habe einen Deckel.")],
    ["prince", t("Ein Deckel! Wie sicher! Ich überweise sofort. Vorher bräuchte ich eine winzige Gebühr von neun Euro.")],
    ["dieter", t("Warum nimmst du die nicht von den vierzig Millionen?")],
    ["prince", t("… Das hat in elf Jahren noch nie jemand gefragt.")]],
  6: ["inbox",
    ["jack", t("HERZLICHEN GLÜCKWUNSCH! Du bist die millionste Dose auf dieser Seite!")],
    ["dieter", t("Und wer war vor mir dran?")],
    ["jack", t("Auch die millionste! Hier gewinnen ALLE! Ich brauche nur deine Adresse und deine Schuhgröße!")],
    ["dieter", t("Ich habe keine Füße.")],
    ["jack", t("Dann gewinnst du ZWEI Paar Socken!")]],
  9: ["inbox",
    ["fish", t("Guten Tag, hier ist die Sicherheitsabteilung Ihrer Bank. Ihr Deckel wurde gesperrt.")],
    ["dieter", t("Du bist ein Fisch.")],
    ["fish", t("Das sagen viele. Klicken Sie zur Bestätigung einfach auf diesen Haken.")],
    ["dieter", t("Da hängt ein Wurm dran.")],
    ["fish", t("Das ist unser neues Logo. Na schön, geh nur weiter. Noreply weiß längst, dass du kommst.")]],
  12: ["inbox",
    ["boss", t("DIESE NACHRICHT WURDE AUTOMATISCH ERSTELLT.")],
    ["dieter", t("Hallo! Ich bin Dieter.")],
    ["boss", t("BITTE ANTWORTEN SIE NICHT AUF DIESE NACHRICHT.")],
    ["dieter", t("Ich antworte nicht. Ich esse.")],
    ["boss", t("IHR ANLIEGEN IST UNS WICHTIG. SIE SIND NUMMER {0} IN DER WARTESCHLANGE.", number.format(4812))]],
  13: ["servers",
    ["post", t("Du hast Noreply verputzt! Darauf eine Briefmarke. Die gute, mit Geschmack.")],
    ["dieter", t("Im Umschlag lag noch ein Zettel.")],
    ["post", t("Lies vor!")],
    ["dieter", t("„Ich bin bis zum 14. nicht im Büro. In dringenden Fällen wenden Sie sich bitte an niemanden.“")],
    ["post", t("Das war nur die Abwesenheitsnotiz! Der echte Noreply sitzt tiefer. Im Serverraum.")]],
  16: ["servers",
    ["prince", t("Dose! Nimm mich mit! Im Palast glaubt mir auch keiner mehr.")],
    ["dieter", t("Hast du überhaupt einen Palast?")],
    ["prince", t("Eine Garage. Mit Krone.")],
    ["dieter", t("Du kannst die Reste tragen.")],
    ["prince", t("Endlich vertraut mir jemand etwas an! Ich bräuchte vorher nur eine kleine Geb… Verzeihung. Gewohnheit.")]],
  19: ["servers",
    ["jack", t("SENSATION! Exklusiv für dich: Ich bin KAPUTT!")],
    ["dieter", t("Was ist passiert?")],
    ["jack", t("Ich habe mal selbst gespielt. Jetzt gehöre ich mir nicht mehr!")],
    ["dieter", t("Wem gehörst du dann?")],
    ["jack", t("Noreply! Wir ALLE! Wer nicht jeden Tag tausend Mails schickt, landet im Papierkorb!")]],
  22: ["servers",
    ["fish", t("Geben Sie mir Ihr Passwort, dann zeige ich Ihnen den Weg nach unten.")],
    ["dieter", t("Mein Passwort ist „Hunger“.")],
    ["fish", t("Das … hat mir noch nie jemand einfach so gesagt. Ist das ein Trick?")],
    ["dieter", t("Nein. Es steht auch auf meinem Deckel.")],
    ["fish", t("Zweite Tür links. Und ändern Sie um Himmels willen Ihr Passwort.")]],
  24: ["servers",
    ["boss", t("WIR HABEN UNSERE DATENSCHUTZBESTIMMUNGEN AKTUALISIERT.")],
    ["prince", t("Nicht lesen! Es sind neunzig Seiten!")],
    ["dieter", t("Neunzig Seiten? Mit Soße?")],
    ["boss", t("MIT DEM WEITERKAUEN STIMMEN SIE ALLEM ZU.")],
    ["dieter", t("Mahlzeit.")]],
  25: ["tower",
    ["dieter", t("Knusprig. Innen lag wieder ein Zettel.")],
    ["post", t("Sag nicht, noch eine Abwesenheitsnotiz.")],
    ["dieter", t("Eine Lesebestätigung. „Noreply hat gesehen, was du getan hast.“")],
    ["post", t("Dann wissen die da oben jetzt, wo wir sind. Und wir wissen, wo sie sind. Auf zum Turm der Absender!")]],
  28: ["tower",
    ["fish", t("Ich habe gekündigt.")],
    ["dieter", t("Warum das denn?")],
    ["fish", t("Ich habe mir aus Versehen selbst eine Phishing-Mail geschickt. Und geklickt. Zweimal.")],
    ["dieter", t("Was ist weg?")],
    ["fish", t("Nur mein Stolz. Halt dich an der Angelschnur fest, daran kommen wir hoch.")]],
  31: ["tower",
    ["prince", t("Sie ist da! Die Überweisung! Vierzig Millionen!")],
    ["dieter", t("Echt?")],
    ["prince", t("Echte Rabattpunkte. Einlösbar bis gestern.")],
    ["jack", t("Darf ICH sie haben? Ich habe noch nie etwas gewonnen!")],
    ["prince", t("Nimm, mein Freund. Ganz ohne Gebühr.")]],
  34: ["tower",
    ["post", t("Ich muss dir etwas sagen. Ich kenne Noreply von früher.")],
    ["dieter", t("Von wann?")],
    ["post", t("Damals hieß er noch Norbert Reply und schrieb jeden Tag Briefe. An alle. Von Hand.")],
    ["dieter", t("Und dann?")],
    ["post", t("Dann hat niemand geantwortet. Kein einziges Mal. Irgendwann hat er das Antworten verboten.")]],
  36: ["tower",
    ["boss", t("DIESES POSTFACH WIRD NICHT GELESEN.")],
    ["dieter", t("Hallo, Norbert.")],
    ["boss", t("DIESER NAME IST IM SYSTEM NICHT … Woher kennst du den?")],
    ["dieter", t("Von Elfriede. Ich würde dir gern antworten. Vorher muss ich aber aufessen.")],
    ["boss", t("DANN ANTWORTE. FALLS DU DURCHKOMMST.")]],
  37: ["tower",
    ["dieter", t("„Lieber Norbert, danke für deine {0} Mails. Sie waren alle lecker. Viele Grüße, Dieter.“", number.format(4812))],
    ["norbert", t("Das ist … eine Antwort. Meine erste. Darf ich die ausdrucken?")],
    ["post", t("Siehst du, Norbert. Jetzt schreib zurück. Eine Mail. An eine Dose.")],
    ["norbert", t("Schon erledigt! Ich habe auf „Allen antworten“ gedrückt.")],
    ["dieter", t("Allen? Wie viele sind das?")],
    ["norbert", t("Alle.")]],
  // Ab hier New Game+: 48, 60 und 72 kommen reihum vor jedem Endgegner, 73 am Anfang jeder weiteren Runde
  48: ["inbox",
    ["norbert", t("Guten Tag! Ich wollte nur fragen, ob meine Mail angekommen ist.")],
    ["dieter", t("Alle {0}.", number.format(9624))],
    ["norbert", t("Und? Hast du schon geantwortet?")],
    ["dieter", t("Ich hatte den Mund voll.")],
    ["boss", t("DANN FRAGE ICH NOCH EINMAL NACH. HÖFLICH. MIT HÖRNERN.")]],
  60: ["servers",
    ["fish", t("Kleine Warnung unter Freunden: Norbert hat den Kalender entdeckt.")],
    ["dieter", t("Ist das schlimm?")],
    ["boss", t("TERMINEINLADUNG: ENDGEGNER. HEUTE, GANZTÄGIG. TEILNAHME ERFORDERLICH.")],
    ["dieter", t("Gibt es Häppchen?")],
    ["boss", t("BITTE SELBST MITBRINGEN.")]],
  72: ["tower",
    ["prince", t("Norbert dichtet jetzt! Ich habe ihm vierzig Millionen dafür geboten.")],
    ["dieter", t("Rabattpunkte?")],
    ["prince", t("Rabattpunkte.")],
    ["boss", t("ROSEN SIND ROT, DIE BETREFFZEILE AUCH. HIER IST MEIN NEWSLETTER, DIREKT IN DEN BAUCH.")],
    ["dieter", t("Reimt sich. Mahlzeit.")]],
  73: ["inbox",
    ["post", t("Guten Morgen! Das Postfach ist wieder voll.")],
    ["dieter", t("Schon wieder?")],
    ["post", t("So ist das mit der Post. Gestern kam sie, heute kommt sie auch.")],
    ["dieter", t("Gut. Ich bin nämlich wieder leer.")]],
};

let away = null;
/** Bricht ab, wenn jemand geht */
export const close = () => away?.();

/** Zeigt Szene key in home. Ein Klick irgendwohin zeigt den nächsten Satz, Escape überspringt alles. Fertig, wenn sie vorbei ist. */
export function tell(key, home) {
  const [place, ...lines] = SCENES[key], [sky, view] = PLACES[place];
  const drawn = shapes => graft(svg("svg", { viewBox: "0 -6 100 106", "aria-hidden": "true" }), shapes.map(([d, fill, line = INK, wide = 3.2]) =>
    `<path d="${d}" fill="${fill || "none"}" stroke="${line}" stroke-width="${line === BARE ? 0 : wide}" stroke-linejoin="round" stroke-linecap="round"/>`).join(""));
  const hero = el("div", { id: "scene-dieter", className: "actor" }), guest = el("div", { className: "actor guest" }), name = el("strong", { className: "speaker" }), said = el("span"), rest = el("span", { className: "rest" }), aloud = el("p", { className: "unseen", role: "status" }), dots = lines.map(() => el("i"));
  const go = el("button", { type: "button", className: "go", textContent: t("Weiter") }), skip = el("button", { type: "button", className: "hurry", textContent: t("Überspringen") });
  const box = el("section", { className: "tale", role: "dialog", "aria-modal": "true", "aria-label": t("Geschichte") }, graft(svg("svg", { viewBox: "0 0 400 230", preserveAspectRatio: "xMidYMax slice", "aria-hidden": "true", class: "place" }), view), skip,
    el("div", { className: "actors" }, hero, guest), el("div", { className: "speech" }, name, el("p", { "aria-hidden": "true" }, said, rest), aloud, el("div", { className: "nav" }, el("span", { className: "dots", "aria-hidden": "true" }, ...dots), go)));
  box.style.background = sky;
  const behind = [...home.children].filter(node => !node.inert), opened = performance.now();
  let at = -1, frame = 0, there = "";
  return new Promise(done => {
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
