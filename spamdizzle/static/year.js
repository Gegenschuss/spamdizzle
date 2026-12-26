// Das Dosenjahr: ein Rückblick zum Durchtippen, und am Ende ein Bild zum Mitnehmen.
//
// Gezählt hat der Filter, siehe _count_up() in store.py: nur Zahlen, nie Absender oder Betreff. Der Stammlieferant kommt aus dem
// Protokoll und steht deshalb nur im Rückblick, nicht auf dem Bild.

import { $, called, chosen, complain, el, graft, kindOf, locale, number, once, playful, plural, sentences, state, svg, t } from "./core.js";
import { calm, fanfare, hop } from "./dieter.js";
import { shred } from "./medals.js";
import { INK, picture } from "./parts.js";

const TIN = .08, WASTE = 5;   // so viele Meter ist eine Dose hoch, so viele Sekunden kostet eine Spammail von Hand
const HEIGHTS = [[8849, t("höher als der Mount Everest")], [1281, t("höher als der Vesuv")], [330, t("höher als der Eiffelturm")], [157, t("höher als der Kölner Dom")], [57, t("höher als der Schiefe Turm von Pisa")],
  [18, t("höher als ein Haus mit sechs Stockwerken")], [5.5, t("höher als eine Giraffe")], [2.6, t("höher als die meisten Zimmerdecken")], [1.2, t("höher als ein Briefkasten")], [0, t("höher als ein Dackel")]];
/** Der Titel des Jahres: Der erste, der passt, gilt. */
const TITLES = [
  [({ eaten, night = 0 }) => night >= 10 && night * 4 >= eaten, t("Nachtschicht"), t("Andere zählen Schafe.")],
  [({ feast = 0 }) => feast >= 30, t("Buffetfräse"), t("Einmal alles, bitte, und zwar heute.")],
  [({ eaten }) => eaten >= 1000, t("Großkantine"), t("Vierstellig! Die Spülmaschine hat gekündigt.")],
  [({ eaten, kept = 0 }) => eaten > kept, t("Spam-Magnet"), t("Mehr Müll als Post. Irgendwo hängt deine Adresse an einem Laternenpfahl.")],
  [({ eaten, kept = 0 }) => eaten * 10 < kept, t("Feinkost"), t("Wenig, aber erlesen. Nur Prinzen mit Abitur.")],
  [() => true, t("Volle Dose"), t("Solide gefressen, nichts übrig gelassen.")],
];

const span = seconds => seconds < 5400 ? plural(Math.max(1, Math.round(seconds / 60)), "Minute", "Minuten") : seconds < 172800 ? plural(Math.round(seconds / 3600), "Stunde", "Stunden") : plural(Math.round(seconds / 86400), "Tag", "Tage");
const award = facts => TITLES.find(([fits]) => fits(facts));

/** Die Karten der Reihe nach: Miene, Farbe, was groß dasteht, Überschrift, Text. regular: [Domain, wie oft] in den letzten 30 Tagen */
export function pages(year, facts, regular = null) {
  const { days, eaten, kept = 0, night = 0, feast = 0, feastday = 0 } = facts, tall = eaten * TIN, [, title, joke] = award(facts);
  const day = new Date(Math.floor(feastday / 1e4), Math.floor(feastday / 100) % 100 - 1, feastday % 100);
  return [
    { mood: "happy", wall: "#ffb1bd", big: String(year), title: t("Dein Dosenjahr"), text: t("Dieter war {0} im Dienst. Ohne Urlaub, ohne Serviette.", plural(days, "Tag", "Tage")) },
    { mood: "laugh", wall: "#ffd21f", big: eaten, title: t("Spammails verputzt"), text: t("Als Dosen gestapelt: {0} Meter, {1}.", number.format(tall < 10 ? Math.round(tall * 10) / 10 : Math.round(tall)), HEIGHTS.find(([least]) => tall >= least)[1]), stack: true },
    feast > 2 && feastday && { mood: "sick", wall: "#a5e3c4", big: feast, title: t("an einem einzigen Tag"), text: t("Das war am {0}. Am Tag danach gab es Zwieback.", new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }).format(day)) },
    night > 0 && { mood: "sniff", wall: "#2f4a80", dark: true, big: night, title: t("davon mitten in der Nacht"), text: t("Zwischen null und fünf Uhr. Wer verschickt so was? Und wer steht dafür auf?") },
    kept > 0 && { mood: "wink", wall: "#8ccbf5", big: kept, title: t("erwünschte Mails durchgewunken"), text: t("Nur beschnuppert. An keiner geleckt. Na gut, an einer.") },
    { mood: "learn", wall: "#c3a6ee", big: span(eaten * WASTE), title: t("Lebenszeit gerettet"), text: sentences(t("Fünf Sekunden je Spammail, knapp gerechnet."), playful ? t("Du hast sie im Spiel wieder ausgegeben.") : t("Gern geschehen.")) },
    regular && { mood: "hungry", wall: "#ff9c80", big: regular[0], long: true, title: t("Stammlieferant der letzten 30 Tage"), text: t("{0}-mal geliefert, kein einziges Mal Trinkgeld bekommen.", number.format(regular[1])) },
    { mood: "laugh", wall: "#fff0d2", big: title, title: t("Titel des Jahres"), text: joke, last: true },
  ].filter(Boolean);
}

const loudest = () => {
  const count = new Map();
  for (const dot of chosen()) if (kindOf(dot) === "spam" && dot.from) count.set(dot.from, (count.get(dot.from) || 0) + 1);
  const [most] = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return most?.[1] > 1 ? most : null;
};

/** Zählt die große Zahl hoch */
function climb(node, to) {
  if (calm.matches || to < 5) return;
  const from = performance.now(), step = now => {
    const z = Math.min(1, (now - from) / 900);
    if (!node.isConnected) return;
    node.textContent = number.format(Math.round(to * (1 - (1 - z) ** 3)));
    if (z < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function open(year) {
  const facts = state.overview.years[year], all = pages(year, facts, loudest()), look = state.settings.dieter.on;
  let at = 0;
  const dashes = el("div", { className: "dashes", "aria-hidden": "true" }, ...all.map(() => el("i")));
  const sheet = el("div", { className: "recap", "aria-live": "polite", on: { click: () => { if (!all[at].last) turn(1); } } });
  const back = el("button", { type: "button", className: "plain", textContent: t("Eins zurück"), on: { click: () => turn(-1) } });
  const on = el("button", { type: "button", className: "solid", on: { click: () => { if (all[at].last) once(on, () => take(year, facts, look).catch(complain)); else turn(1); } } });
  const box = el("dialog", { id: "year-review", className: "confirm year", "aria-label": t("Dosenjahr {0}", String(year)) }, dashes,
    el("button", { type: "button", className: "away", "aria-label": t("Schließen"), title: t("Schließen"), textContent: "×", on: { click: () => box.close() } }), sheet, el("div", { className: "actions" }, back, on));
  function turn(by) {
    at = Math.max(0, Math.min(all.length - 1, at + by));
    const page = all[at], big = el("strong", { className: page.long || String(page.big).length > (/^[\d\W]+$/.test(page.big) ? 9 : 6) ? "huge long" : "huge", textContent: typeof page.big === "number" ? number.format(page.big) : page.big });
    [...dashes.children].forEach((dash, i) => dash.classList.toggle("on", i <= at));
    box.style.setProperty("--wall", page.wall);
    box.classList.toggle("night", Boolean(page.dark));
    sheet.replaceChildren(el("div", { className: page.stack ? "pose stack" : "pose", "aria-hidden": "true" }, ...graft(el("div"), picture(look, { mood: page.mood, size: 300 })).childNodes, page.stack ? pile() : null),
      ...page.last ? [el("h2", { textContent: page.title }), big] : [big, el("h2", { textContent: page.title })], el("p", { textContent: page.text }));
    if (typeof page.big === "number") climb(big, page.big);
    back.hidden = !at;
    on.textContent = page.last ? t("Als Bild mitnehmen") : t("Weiter");
    if (page.last && by) { hop(); fanfare(); shred(box, true); }
  }
  box.addEventListener("keydown", event => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (by) { event.preventDefault(); if (by < 0 || !all[at].last) turn(by); }
  });
  box.addEventListener("close", () => box.remove());
  document.body.append(box);
  turn(0);
  box.showModal();
  on.focus();
}
/** Der Dosenstapel, auf dem Dieter in die Höhe wächst */
function pile() {
  const node = svg("svg", { class: "pile", viewBox: "0 0 96 128" });
  for (const y of [0, 32, 64, 96]) node.append(svg("rect", { x: 3, y: y + 2, width: 90, height: 28, rx: 5, fill: y % 64 ? "#ff8a2b" : "#e2402f", stroke: INK, "stroke-width": 3 }), svg("path", { d: `M4 ${y + 9}h88M4 ${y + 23}h88`, stroke: "#fff", "stroke-opacity": .7, "stroke-width": 3 }));
  return node;
}

// --- Das Bild ---

const WIDE = 1080, HIGH = 1350;
/** Alles, was auf dem Bild steht: [was, Zahl] */
export const sums = ({ eaten, kept = 0, night = 0, feast = 0 }) => [[t("Spammails verputzt"), number.format(eaten)], [t("an einem einzigen Tag"), number.format(feast)], [t("davon mitten in der Nacht"), number.format(night)], [t("Lebenszeit gerettet"), span(eaten * WASTE)],
  [t("erwünschte Mails durchgewunken"), number.format(kept)]].filter(([, n]) => n !== "0").slice(0, 4);

async function take(year, facts, look) {
  const canvas = el("canvas", { width: WIDE, height: HIGH }), ctx = canvas.getContext("2d"), family = getComputedStyle($("year-review").querySelector(".huge")).fontFamily, body = getComputedStyle(document.body).fontFamily;
  const face = new Image(), url = URL.createObjectURL(new Blob([picture(look, { mood: "laugh", size: 620 })], { type: "image/svg+xml" }));
  const write = (text, x, y, size, room, { font = family, fill = INK, weight = 400 } = {}) => {
    for (ctx.font = `${weight} ${size}px ${font}`; ctx.measureText(text).width > room && size > 18; ctx.font = `${weight} ${size}px ${font}`) size -= 2;
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  };
  let made = "";
  try {
    face.src = url;
    await face.decode();
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffb1bd";
    ctx.fillRect(0, 0, WIDE, HIGH);
    ctx.fillStyle = "#ffc6cf";
    for (let i = 0; i < 90; i++) { ctx.beginPath(); ctx.ellipse((i * 397) % WIDE, (i * 211) % HIGH, 9 + i % 4 * 5, 6 + i % 3 * 4, i, 0, 7); ctx.fill(); }
    write(t("Dosenjahr {0}", String(year)), WIDE / 2, 150, 118, WIDE - 120);
    ctx.drawImage(face, WIDE / 2 - 310, 160, 620, 620);
    ctx.save();
    ctx.translate(WIDE / 2, 800);
    ctx.rotate(-.045);
    ctx.fillStyle = INK; ctx.fillRect(-410, -62, 820, 124);
    ctx.fillStyle = "#ffd21f"; ctx.fillRect(-402, -54, 804, 108);
    write(award(facts)[1], 0, 24, 74, 740);
    ctx.restore();
    ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = 7;
    sums(facts).forEach(([what, n], i) => {
      const x = i % 2 ? 556 : 64, y = i > 1 ? 1086 : 896;
      ctx.beginPath(); ctx.roundRect(x, y, 460, 172, 26); ctx.fillStyle = "#fff"; ctx.fill(); ctx.stroke();
      write(n, x + 230, y + 88, 78, 410);
      write(what, x + 230, y + 140, 31, 420, { font: body, weight: 500 });
    });
    write(t("Gefressen von {0}, gezählt von spamdizzle.", called), WIDE / 2, 1318, 34, WIDE - 160, { font: body, weight: 600 });
    made = URL.createObjectURL(await new Promise(done => canvas.toBlob(done, "image/png")));
    const link = el("a", { href: made, download: `${t("Dosenjahr {0}", String(year))}.png`.toLowerCase().replaceAll(" ", "-") });
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(url);
    if (made) setTimeout(() => URL.revokeObjectURL(made), 20000);
  }
}
