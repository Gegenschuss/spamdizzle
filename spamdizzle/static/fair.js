// Der Jahrmarkt: alles, was Handyspiele zwischen zwei Level packen. Karte, Glücksrad, Werbepause, Sparschwein, Fleischpass,
// Bewertung, Wartezeit und Feiertage. Hier ist es Theater und gibt das auch zu: Nichts kostet etwas, niemand muss
// warten, und hinaus geht gar nichts. g sind die Handgriffe aus game.js.

import { ART, INK, picture } from "./art.js";
import { unroll, world } from "./atlas.js";
export { world };
import { CHAPTERS, MASH, apart, chapter, done, heading as called, next, place, total, unlocked } from "./chapters.js";
import { $, el, graft, locale, number, svg, t } from "./core.js";
import { calm, placeDieter } from "./dieter.js";
import * as noise from "./noise.js";

const RED = "#e0304f", GOLD = "#ffd21f", some = list => list[Math.floor(Math.random() * list.length)];
/** Ein Geschenk ist ein Zauber, die Ware eines der anderen Spiele oder, solange es beides noch nicht gibt, „moves“: drei Züge für den Vorrat */
export const label = name => ({ moves: t("{0} Züge", number.format(3)), ball: t("Extraklops"), shift: t("Überstunde") })[name] || name.toUpperCase();
export const codes = names => { const moves = names.filter(name => name === "moves").length; return [...moves ? [el("code", { textContent: t("{0} Züge", number.format(3 * moves)) })] : [], ...names.filter(name => name !== "moves").map(name => el("code", { textContent: label(name) }))]; };

// --- Feiertage ---

const EASTER = year => {   // die Osterformel von Meeus und anderen
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15, h = (19 * a + d) % 30,
    l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, n % 31 + 1);
};
/** Welches Fest gerade ist, "" heißt: Alltag */
export function feast(now = new Date()) {
  const year = now.getFullYear(), month = now.getMonth() + 1, day = now.getDate(), from = start => Math.round((new Date(year, month - 1, day) - start) / 864e5), easter = from(EASTER(year));
  const black = from(new Date(year, 10, 23 + (11 - new Date(year, 10, 1).getDay()) % 7));   // der Freitag nach dem vierten Donnerstag
  return month === 12 && day < 27 ? "xmas" : month === 12 && day > 30 || month === 1 && day < 2 ? "party" : month === 10 && day > 24 ? "halloween" : month === 4 && day === 1 ? "fools" :
    easter >= -2 && easter <= 1 ? "easter" : black >= 0 && black < 4 ? "sale" : "";
}
export const FEASTS = { xmas: t("Weihnachten in der Dose"), party: t("Silvester: Spam mit Knalleffekt"), halloween: t("Gruselwoche: Untote Newsletter"), fools: t("April, April: Alles steht kopf"), easter: t("Ostern: Wer hat die Mails versteckt?"), sale: t("Black Friday: 0 % Rabatt auf alles") };
/** Was die Spammails dann anhaben */
export const DRESS = {
  xmas: [["M50 28V80", "", RED, 9], ["M50 28Q34 4 25 16Q22 30 50 28Q78 30 75 16Q66 4 50 28Z", "#2fb36a"]],
  party: [["M34 29L50 1L66 29Z", "#23c4c0"], ["M44 14L58 20", "", GOLD, 6], ["M50 3h.1", "", RED, 12]],
  halloween: [["M22 28H78L60 21L56 1L40 20Z", "#5b2a8c"], ["M42 19L59 20", "", "#f0913a", 6]],
  easter: [["M37 28Q24 4 34 1Q45 2 44 28Z", "#fff"], ["M63 28Q76 4 66 1Q55 2 56 28Z", "#fff"], ["M37 10Q40 14 40 22M63 10Q60 14 60 22", "", "#ff8fa8", 5]],
  sale: [["M58 4H92V34H72L58 20Z", GOLD], ["M70 26L82 12M69 13h.1M83 25h.1", "", INK, 6]],
};

// --- Die Karte mit ihren Buden. Wie sie aussieht und sich bedienen lässt, steht in atlas.js ---

let sheet = null;
/** Offen ist sie höchstens einmal. Dieter steht so lange darauf. */
export const close = () => sheet?.close();
function unfold(g, className, ...content) {
  close();
  const box = sheet = el("dialog", { className: "confirm chart " + className, "aria-labelledby": "chart-title" }, ...content);
  box.addEventListener("close", () => {
    if (sheet === box) sheet = null;
    if (g.playing() && box.querySelector("#map-dieter")?.firstChild) placeDieter("stand");
    box.remove();
    g.renew();   // Vorrat und Zauber können hier mehr geworden sein
  });
  document.body.append(box);
  box.showModal();
  return box;
}

/** Nach wie vielen Leveln welche Bude aufmacht, egal in welchem Kapitel */
export const SINCE = { pass: 5, pig: 8, wheel: 13 };
const open = (g, what) => total(g.saved) >= SINCE[what];
/** Eine Bude macht auf */
export function opening(g, n, on) {
  const what = Object.keys(SINCE).find(one => SINCE[one] === n), [name, shapes, text] = { pass: [t("Fleischpass"), PASS, t("Je fünf Sterne geht es eine Stufe weiter, jeden Monat von vorn. Die Goldstufe kostet nichts und bringt auch nichts.")],
    pig: [t("Sparschwein"), PIGGY, t("Züge, die am Ende übrig sind, wandern hinein. Ist es voll, darfst du es schlachten. Es weiß Bescheid.")], wheel: [t("Glücksrad"), WHEEL, t("Einmal am Tag gratis. Der Hauptgewinn ist wirklich drauf, mehr versprechen wir nicht.")] }[what];
  noise.win();
  g.card(el("h2", { textContent: t("Neu auf der Karte!") }), el("p", { className: "unsealed" }, picture(shapes), el("strong", { textContent: name })), el("p", { textContent: text }), g.button(t("Weiter fressen"), on));
}

/** Die Karte mit allen Buden. n: welches Level gerade dran ist, pick(n): ein anderes ist gewünscht */
export async function map(g, n, pick, first = "") {
  let c = chapter(n), land = await world(c), chart = null;
  if (!g.playing()) return;
  const inner = el("div", { className: "stall" }), heading = el("h2", { id: "chart-title" }), strip = el("div", { className: "strip" }), box = unfold(g, "atlas", el("div", { className: "pager" }, heading, strip, el("button", { type: "button", className: "round", "aria-label": t("Zuklappen"), title: t("Zuklappen"), textContent: "×", on: { click: () => box.close() } })), inner);
  const booth = (what, name, note, shapes, go, fresh) => !open(g, what) ? el("button", { type: "button", className: "tent shut", disabled: true }, picture(shapes), el("strong", { textContent: name }), el("small", { textContent: t("nach {0} Leveln", number.format(SINCE[what])) })) :
    el("button", { type: "button", className: fresh ? "tent fresh" : "tent", on: { click: () => { noise.open(); noise.pick(); go(); } } }, picture(shapes), el("strong", { textContent: name }), el("small", { textContent: note }));
  const back = () => el("button", { type: "button", className: "solid pale", textContent: t("Zurück zur Karte"), on: { click: () => { plan(); strip.querySelector(".tent:not([disabled])")?.focus({ preventScroll: true }); } } });
  const enter = view => { strip.replaceChildren(); if ($("map-dieter")?.firstChild) placeDieter("stand"); inner.replaceChildren(...view); inner.querySelector("button:not([disabled])")?.focus({ preventScroll: true }); };
  const plan = () => {
    const { saved } = g, today = feast(), here = c === chapter(n) && !apart(n) && place(n) <= CHAPTERS[c].size ? n : next(saved, c), best = saved.endless[c];
    const leaf = (by, name) => { const to = c + by; return el("button", { type: "button", className: "turn", "aria-label": name, title: name, textContent: by < 0 ? "‹" : "›", disabled: to < 0 || to >= CHAPTERS.length || !unlocked(saved, to), on: { click: () => {
      world(to).then(other => { if (!box.open) return; land = other; c = to; plan(); }).catch(error => { console.error(error); });
    } } }); };
    chart = unroll(g, land, here, at => { box.close(); pick(at); });
    heading.textContent = land.name;
    strip.replaceChildren(...[
      el("div", { className: "tents" }, booth("wheel", t("Glücksrad"), ready(g) ? t("heute gratis") : t("morgen wieder"), WHEEL, () => enter(wheel(g, back)), ready(g)),
        booth("pig", t("Sparschwein"), t("{0} von {1}", number.format(saved.pig), PIG), PIGGY, () => enter(pig(g, back)), saved.pig >= PIG),
        booth("pass", t("Fleischpass"), t("Stufe {0} von {1}", stage(g), STAGES), PASS, () => enter(pass(g, back)))),
      el("div", { className: "pager legs" }, leaf(-1, t("Voriges Kapitel")), el("p", { className: "where" }, el("strong", { textContent: c < 3 ? `${called(c)}: ${CHAPTERS[c].play}` : called(c) }),
        el("span", { textContent: c === MASH ? t("{0} von {1} Firmen pleite", number.format(saved.ways[c]), number.format(CHAPTERS[c].size)) : t("{0} von {1} Leveln", number.format(saved.ways[c]), number.format(CHAPTERS[c].size)) }), saved.wins ? el("span", { className: "won-row", textContent: t("Siegesserie: {0}", number.format(saved.wins)) }) : null), leaf(1, t("Nächstes Kapitel"))),
      done(saved, c) && c !== MASH ? el("button", { type: "button", className: "solid pale forever", textContent: best ? t("Endlosmodus, Rekord: Runde {0}", number.format(best)) : t("Endlosmodus"), on: { click: () => { noise.open(); noise.pick(); box.close(); pick((c + 1) * 1000 + 1); } } }) : null, today ? el("p", { className: "feast", textContent: FEASTS[today] }) : null].filter(Boolean));
    inner.replaceChildren(chart.view);
    placeDieter("map-dieter");
    chart.ready();
  };
  plan();
  if (first === "wheel") enter(wheel(g, back));
}

/** Nach einem Sieg geht Dieter ein Feld weiter. Fertig, wenn das getan ist, ein Klick kürzt ab. */
export async function travel(g, from, to) {
  if (calm.matches || chapter(from) !== chapter(to)) return;
  const land = await world(chapter(from));
  if (!g.playing()) return;
  const { view, ready: show, walk, reached } = unroll(g, land, from), box = unfold(g, "journey", el("h2", { className: "unseen", id: "chart-title", textContent: land.name }), view);
  placeDieter("map-dieter");
  show();
  await new Promise(done => {
    box.addEventListener("close", done);
    box.addEventListener("click", () => box.close());
    g.rest(200).then(() => { noise.star(1); return walk(to, 620); }).then(() => { reached(to); noise.pick(); return g.rest(200); }).then(() => box.close());
  });
}

// --- Das Glücksrad: einmal am Tag, und es bleibt immer knapp vor dem Hauptgewinn stehen ---

const WHEEL = [["M50 10A40 40 0 1 1 49.900 10Z", GOLD], ["M50 10V90M10 50H90M22 22L78 78M78 22L22 78", "", INK, 5], ["M50 42A8 8 0 1 1 49.900 42Z", RED], ["M42 2H58L50 18Z", RED]];
const ready = g => { const gap = g.saved.wheel - g.today(); return gap !== 0 && gap !== 1; };   // wie bei der Tagesration: Wer nach Westen fliegt, dreht nicht zweimal
const SPAN = 45, STOP = 360 * 7 - SPAN * .5;
/** Es hält jeden Tag an derselben Stelle. Nur die Ausrede wechselt, sonntags fängt es an. */
const LAME = [t("Sonntag. Das Rad schämt sich und legt einen zweiten Trostpreis dazu."), t("Der Hauptgewinn hat montags Ruhetag."), t("Knapp daneben. Das Rad sagt, es lag an dir."), t("So nah war noch niemand. Seit gestern."), t("Der Zeiger hat gezuckt. Wir haben es alle gesehen."), t("Der Hauptgewinn ist schon im Wochenende."), t("Daneben. Das Feld daneben hätte auch nichts gebracht.")];
function wheel(g, back) {
  const slices = [GOLD, "#ff8fa8", "#cfe4ff", "#a5e3c4", "#ffd9df", "#cfe4ff", "#a5e3c4", "#ff8fa8"], point = (at, r) => [100 + r * Math.sin(at * Math.PI / 180), 100 - r * Math.cos(at * Math.PI / 180)].map(one => one.toFixed(1)).join(" ");
  const what = ["★", "?", ART[2], "0", ART[3], "0", ART[5], "?"];
  const disc = graft(svg("svg", { viewBox: "0 0 200 200", "aria-hidden": "true" }), slices.map((color, i) => `<path d="M100 100L${point(i * SPAN - 22.5, 94)}A94 94 0 0 1 ${point(i * SPAN + 22.5, 94)}Z" fill="${color}" stroke="${INK}" stroke-width="3"/>`).join("") +
    what.map((one, i) => `<g transform="rotate(${i * SPAN} 100 100)">` + (typeof one === "string" ? `<text x="100" y="${i ? 48 : 52}" text-anchor="middle" font-family="Shrikhand" font-size="${i ? 32 : 42}" fill="${INK}">${one}</text>` :
      `<g transform="translate(82 18) scale(.36)">${one.map(([d, fill, line = INK, wide = 6]) => `<path d="${d}" fill="${fill || "none"}" stroke="${line}" stroke-width="${wide}" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}</g>`) + "</g>").join("") + `<circle cx="100" cy="100" r="13" fill="${RED}" stroke="${INK}" stroke-width="3"/>`);
  const home = back(), said = el("div", { className: "outcome", role: "status" }, el("p", { textContent: ready(g) ? t("Hauptgewinn: 1.000.000 Züge. Das Feld ist wirklich da.") : t("Heute ist schon gedreht. Das Rad muss abkühlen.") }));
  const go = el("button", { type: "button", className: "solid go", textContent: t("Drehen"), disabled: !ready(g), on: { click: async () => {
    if (!ready(g)) return;
    go.disabled = true;
    // Erst eintragen, dann drehen: Wer mittendrin geht, hat seinen Trostpreis trotzdem
    const day = new Date().getDay(), novice = !g.saved.wheel, prizes = Array.from({ length: day || novice ? 1 : 2 }, () => some(g.goods()));
    g.saved.wheel = g.today();
    g.give(prizes);
    let last = 0;
    if (!calm.matches) await g.glide(novice ? 4600 : 2400, z => {
      const turn = z < .84 ? (STOP - .7) * (1 - (1 - z / .84) ** 3) : STOP - .7 - 9 * (1 - (1 - (z - .84) / .16) ** 2);
      disc.style.transform = `rotate(${turn}deg)`;
      if (Math.floor((turn + 22.5) / SPAN) !== last) { last = Math.floor((turn + 22.5) / SPAN); noise.tick(); }
    });
    disc.style.transform = `rotate(${STOP - 9.7}deg)`;
    noise.lose();
    await g.rest(calm.matches ? 0 : 500);
    noise.magic();
    said.replaceChildren(el("p", {}, el("strong", { textContent: t("Fast! Nur ein Haar daneben!") })), el("p", { textContent: novice ? t("Das war geschoben. Dieses Rad hält jeden Tag genau hier. Andere Glücksräder machen das auch, sie sagen es nur nicht.") : LAME[day] }),
      el("p", { className: "gifts" }, el("span", { textContent: t("Trostpreis:") }), ...codes(prizes)));
    home.focus({ preventScroll: true });
  } } });
  return [el("h3", { textContent: t("Glücksrad") }), el("div", { className: "wheel" }, disc), said, el("div", { className: "actions" }, go, home)];
}

// --- Das Sparschwein ---

export const PIG = 30;
const PIGGY = [["M26 78V90M66 78V90", "", INK, 11], ["M16 44Q16 26 34 26H62Q82 26 82 46V60Q82 80 62 80H34Q16 80 16 60Z", "#ff8fa8"], ["M56 27L64 10L74 30Z", "#f2708d"], ["M78 46H92V64H78Z", "#ffb0c0"], ["M85 51v8", "", INK, 4], ["M68 46h.1", "", INK, 8], ["M32 27H50", "", INK, 7], ["M16 50Q4 48 8 38Q14 34 13 44", "", INK, 5]];
/** Was am Ende übrig ist, wandert hinein. Erst ein volles lässt sich knacken, dann kommen die Züge in den Vorrat. */
function pig(g, back) {
  const { saved } = g, full = saved.pig >= PIG, fits = () => Math.max(0, Math.min(saved.pig, g.FULL - saved.moves)), room = fits(), sorry = t("Voll ist es, aber der Vorrat ist es auch. Erst ein paar Züge verbrauchen."), bar = el("i"), said = el("p", { role: "status" }), body = el("div", { className: full ? "piggy full" : "piggy" }, picture(PIGGY)), home = back();
  bar.style.width = saved.pig / PIG * 100 + "%";
  said.textContent = !full ? t("Jeder Zug, den du bei einem Sieg übrig hast, fällt auch hier hinein. Noch {0}, dann ist es schlachtreif.", number.format(PIG - saved.pig)) : room ? t("Es platzt gleich. Anderswo würde der Dosenöffner jetzt 9,99 € kosten.") : sorry;
  return [el("h3", { textContent: t("Sparschwein") }), body, el("div", { className: "gauge", role: "img", "aria-label": t("{0} von {1}", number.format(saved.pig), PIG) }, bar), said,
    el("div", { className: "actions" }, full && room ? el("button", { type: "button", className: "solid go", textContent: t("Mit dem Dosenöffner knacken"), on: { click: event => {
      const more = saved.pig >= PIG ? fits() : 0;   // seit dem Öffnen kann der Filter gefressen oder ein anderes Gerät gespielt haben
      event.target.disabled = true;
      home.focus({ preventScroll: true });
      if (!more) { said.textContent = sorry; return; }
      saved.pig -= more;
      saved.moves += more;
      g.touch();
      noise.boom();
      noise.cash();
      body.className = "piggy cracked";
      bar.style.width = saved.pig / PIG * 100 + "%";
      said.textContent = t("Umgefüllt in den Vorrat: {0}. Dem Schwein geht es gut, es war aus Blech.", number.format(more));
    } } }) : null, home)];
}

// --- Der Fleischpass: jeden Monat zehn Stufen, die Bezahlreihe ist dieselbe in Gold ---

export const STAGES = 10, NEED = 5;
const PASS = [["M14 22H86V78H14Z", GOLD], ["M14 36H86", "", INK, 6], ["M26 62H50", "", INK, 6], ["M70 48A9 9 0 1 1 69.900 48Z", RED]];
const month = () => { const now = new Date(); return now.getFullYear() * 12 + now.getMonth(); };
const stage = g => g.saved.season === month() ? Math.min(STAGES, Math.floor(g.saved.meat / NEED)) : 0;
/** Was es auf Stufe i gibt, aus den Zaubern, die schon bekannt sind */
const reward = (g, season, i) => {
  const all = g.goods(), pick = n => all[(season + n) % all.length];
  return i === STAGES ? all : i === STAGES / 2 ? [0, 2, 4].map(pick) : [pick(i)];
};
/** So viele Sterne kamen dazu -> was es dafür gibt. Eingetragen wird es in give(). */
export function earn(g, stars) {
  if (!open(g, "pass")) return [];
  const { saved } = g, season = month(), before = stage(g);
  if (saved.season !== season) Object.assign(saved, { season, meat: 0 });
  saved.meat = Math.min(9999, saved.meat + stars);
  return Array.from({ length: stage(g) - before }, (_, i) => reward(g, season, before + i + 1)).flat();
}
function pass(g, back) {
  const { saved } = g, now = stage(g), season = month(), left = (now + 1) * NEED - (saved.season === season ? saved.meat : 0), name = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date()), home = back();
  const rows = el("ol", { className: saved.gold ? "rungs gold" : "rungs" }, ...Array.from({ length: STAGES }, (_, i) => el("li", { className: i < now ? "done" : "" }, el("b", { textContent: number.format(i + 1) }), el("span", { className: "gifts" }, ...codes(reward(g, season, i + 1))), i < now ? el("em", { textContent: t("gegessen") }) : null)));
  const buy = saved.gold ? el("p", { className: "help", textContent: t("Du hast die Goldstufe. Es ist genau dasselbe drin, nur in Gold.") }) : el("button", { type: "button", className: "solid pale", textContent: t("Goldstufe: statt 99,99 € für nichts"), on: { click: () => {
    saved.gold = true;
    g.touch();
    noise.cash();
    noise.magic();
    rows.classList.add("gold");
    home.focus({ preventScroll: true });
    buy.replaceWith(el("p", { className: "help", role: "status", textContent: t("Bitte sehr. Es ist genau dasselbe drin, nur in Gold.") }));
  } } });
  return [el("h3", { textContent: t("Fleischpass, {0}", name) }), el("p", { textContent: now === STAGES ? t("Alles verputzt. Nächsten Monat gibt es frisches Fleisch.") : t("Jeder Stern aus einem Sieg zählt. Noch {0} bis zur nächsten Stufe.", number.format(left)) + " " + t("Und im Finale zählt jeder Stern noch einmal.") }), rows, el("div", { className: "actions" }, buy, home)];
}

/** Was ein Sieg eingebracht hat, für die Karte danach. Da steht nur, was sich gerade lohnt. up: Der Fleischpass ist gestiegen. */
export function takings(g, up) {
  const { saved } = g, news = [saved.chapter === 0 && saved.wins > 2 && [STREAK, t("Siegesserie: {0}", number.format(saved.wins))], open(g, "pig") && saved.pig >= PIG && saved.pig - g.left() < PIG && [PIGGY, t("Sparschwein voll. Auf der Karte wartet der Dosenöffner.")], up && [PASS, t("Fleischpass: Stufe {0} erreicht!", stage(g))]].filter(Boolean);
  return news.length ? el("ul", { className: "takings" }, ...news.map(([shapes, text]) => el("li", {}, picture(shapes), text))) : null;
}
const STREAK = [["M50 6Q58 26 74 38Q88 52 82 70Q74 92 50 92Q26 92 18 70Q14 54 26 42Q32 52 38 50Q34 26 50 6Z", "#ff8a3c"], ["M50 52Q64 62 62 74Q58 84 50 84Q40 84 38 74Q38 64 50 52Z", GOLD]];

// --- Die Überraschungsdose ---

/** Der Inhalt ist schon eingetragen, hier wird nur noch gestaunt */
export function tin(names) {
  const box = el("div", { className: "tin", role: "status" }), open = el("button", { type: "button", className: "solid pale", on: { click: () => {
    noise.boom();
    noise.magic();
    box.closest(".card")?.querySelector(".actions button")?.focus({ preventScroll: true });
    box.replaceChildren(el("p", { className: "gifts" }, ...codes(names)), el("p", { className: "help", textContent: t("Alles Fleisch, wie versprochen.") }));
  } } }, picture(LID), el("span", { textContent: t("Überraschungsdose öffnen") }));
  box.append(open, el("p", { className: "help", textContent: t("Inhalt laut Etikett: 100 % Fleisch, 0 % Einhorn.") }));
  return box;
}
const LID = [["M20 28V76Q20 88 50 88Q80 88 80 76V28Z", "#4b86f5"], ["M50 16Q80 16 80 28Q80 40 50 40Q20 40 20 28Q20 16 50 16Z", "#dfe8ec"], ["M50 22Q58 16 64 23Q62 31 50 28", "", INK, 5], ["M42 56Q42 48 50 48Q59 48 58 56Q57 62 50 64V68M50 77h.1", "", "#fff", 7]];

// --- Keine Leben mehr ---

export function lives(g, on) {
  let left = 24 * 3600 - 1;
  const two = n => String(n).padStart(2, "0"), shown = () => [left / 3600, left / 60 % 60, left % 60].map(one => two(Math.floor(one))).join(":"), clock = el("strong", { className: "countdown", textContent: shown() }), note = el("p", { role: "status", textContent: t("Oder du spielst einfach weiter. Das geht hier.") });
  const play = g.button(t("Einfach weiterspielen"), on), wait = g.button(t("Brav warten"), () => { noise.refuse(); play.focus({ preventScroll: true }); wait.remove(); note.textContent = t("Das war ein Test. Wer für ein Spiel einen Tag lang wartet, sollte in der Zeit lieber schlafen."); }, "plain");
  noise.alarm();
  g.card(el("h2", { textContent: t("Keine Leben mehr!") }), el("div", { className: "hearts", "aria-hidden": "true" }, ...Array.from({ length: 5 }, () => picture(ART[0]))), el("p", {}, t("Nächstes Leben in:"), " ", clock), note, play, wait);
  (async () => { while (clock.isConnected) { await g.rest(1000); left--; clock.textContent = shown(); } })();
}

// --- Bewerte uns ---

const EXCUSES = [t("Dieser Stern ist gerade zu Tisch."), t("Hoppla, abgerutscht. Weiter rechts ist es griffiger."), t("Der ist noch nicht freigeschaltet. Der ganz rechts schon."), t("Wackelkontakt. Der fünfte ist frisch geprüft.")];
export function rate(g, on) {
  let tries = 0;
  const note = el("p", { role: "status", textContent: t("Sei ehrlich. Wir haben da schon mal etwas vorbereitet.") });
  const row = el("div", { className: "poll", role: "group", "aria-label": t("Bewertung") }, ...[1, 2, 3, 4, 5].map(n => {
    const slip = () => { if (n < 5 && !calm.matches) star.style.transform = `translate(${(Math.random() - .5) * 26}px, ${(n % 2 ? -1 : 1) * (22 + Math.random() * 16)}px) rotate(${(Math.random() - .5) * 90}deg)`; };
    const star = el("button", { type: "button", "aria-label": t("{0} von {1} Sternen", n, 5), on: { pointerenter: slip, click: () => {
      if (n < 5) { slip(); noise.refuse(); note.textContent = EXCUSES[tries++ % EXCUSES.length]; return; }
      const [gift] = g.goods();
      g.give([gift]);
      [...row.children].forEach((one, i) => { one.style.transform = ""; one.disabled = true; one.className = "lit"; noise.star(i % 3 + 1); });
      note.replaceChildren(t("Fünf Sterne! Danke für deine völlig freie Meinung."), el("span", { className: "gifts" }, ...codes([gift])));
      later.textContent = t("Weiter");
      later.className = "solid go";
      later.focus();
    } } }, el("i"));
    return star;
  }));
  const later = g.button(t("Lieber nicht"), on, "plain");
  g.card(el("h2", { textContent: t("Gefällt dir der Spamfilter?") }), row, note, later, el("p", { className: "help", textContent: t("Die Bewertung geht an niemanden. Sie bleibt in der Dose.") }));
}

// --- Die Werbepause ---

const ADS = [
  [t("Nur 1 % schaffen das!"), t("Zieh den richtigen Stift! Wir ziehen dir so lange den falschen vor."), t("JETZT SPIELEN"), [["M24 6H76V94H24Z", "#cfe4ff"], ["M36 12H64V26H36Z", "#f2708d"], ["M12 36H78M22 62H90", "", RED, 8], ["M12 36h.1M90 62h.1", "", GOLD, 17], ["M26 94Q32 74 40 84Q50 68 58 84Q68 74 74 94Z", "#f0913a"], ["M42 48L58 54M58 48L42 54", "", INK, 6]]],
  [t("Ärzte hassen diese Dose!"), t("Mit einem einfachen Trick zum Traumblech. Links vorher, rechts nachher."), t("TRICK VERRATEN"), [["M6 34H40V78H6Z", "#dfe8ec"], ["M10 48L22 58L14 68M30 44L24 52", "", INK, 5], ["M60 34H94V78H60Z", "#dfe8ec"], ["M64 48L76 58L68 68M84 44L78 52", "", INK, 5], ["M45 56H55M51 50L56 56L51 62", "", RED, 6], ["M68 22L72 14L77 20L82 14L86 22Z", GOLD, INK, 4]]],
  [t("Dein Gerät hat 47 Viren!"), t("Drei davon haben Hunger. Nur diese Reklame kann dich jetzt noch retten."), t("SOFORT REINIGEN"), [["M28 4H72V96H28Z", "#3c1d5e"], ["M34 14H66V82H34Z", "#a5e3c4"], ["M50 34A14 14 0 1 1 49.900 34Z", "#2fb36a"], ["M50 34V26M50 62V70M36 48H29M64 48H71M40 38L34 32M60 38L66 32M40 58L34 64M60 58L66 64", "", INK, 5], ["M45 46h.1M55 46h.1", "", INK, 6], ["M45 54Q50 50 55 54", "", INK, 4]]],
  [t("Level 1: Pappkarton. Level 99: Palast!"), t("Gestern hat es hier noch hereingeregnet. Heute gibt es dafür eine App."), t("REICHTUM LADEN"), [["M8 60H40V94H8Z", "#c9a27e"], ["M14 60V46H34V60", "", INK, 5], ["M20 74h.1M30 74h.1M20 84Q25 80 30 84", "", INK, 5], ["M56 40H94V94H56Z", GOLD], ["M58 26L64 10L75 22L86 10L92 26Z", "#ffe9a8"], ["M68 58h.1M82 58h.1M66 72Q75 82 84 72", "", INK, 6]]],
];
const CORNERS = [[86, 82], [14, 82], [14, 14], [50, 48], [86, 14]];
/** Gezählt wird, wie in echt gezählt wird. Dann läuft das X weg, bis ihm die Puste ausgeht. Wer mit der Tastatur kommt, erwischt es sofort. */
export async function advert(g, on, reward) {
  const [headline, line, call, shapes] = some(ADS), count = el("span", { className: "skip" }), told = el("p", { className: "help", role: "status", textContent: t("Reklame. Alles erfunden, wie sonst auch, nur hier steht es dabei.") });
  let dodged = 0, fled = -Infinity, over = false;
  const place = ([x, y]) => { cross.style.left = x + "%"; cross.style.top = y + "%"; };
  const flee = () => {
    if (dodged >= 4 || calm.matches || performance.now() - fled < 250) return;
    fled = performance.now();
    place(CORNERS[dodged++]);
    noise.swap();
    if (dodged === 4) { cross.classList.add("tired"); told.textContent = t("Das X kann nicht mehr. Jetzt oder nie."); } else told.textContent = [t("Knapp daneben!"), t("Es hat Beine. Kleine, aber schnelle."), t("Fast! Nicht aufgeben!")][dodged - 1];
  };
  const cross = el("button", { type: "button", className: "flee", textContent: "×", hidden: true, "aria-label": t("Reklame schließen"), on: { pointerenter: flee, click: event => {
    if (over || event.detail && performance.now() - fled < 350) return;   // der Klick, vor dem es gerade weggelaufen ist
    over = true;
    noise.crunch(2, 3);
    g.card(el("h2", { textContent: t("Weggeklickt!") }), total(g.saved) > 15 ? null : el("p", { textContent: t("Genau so macht man das. Der große bunte Knopf wäre der falsche gewesen, auch im Postfach.") }), reward, g.button(t("Weiter"), on));
  } } });
  const lure = el("button", { type: "button", className: "solid", textContent: call, on: { click: () => { noise.refuse(); told.textContent = t("Netter Versuch, aber auf Reklame klickt man nicht. Gelernt ist gelernt."); } } });
  g.card(el("div", { className: "billboard" }, el("div", { className: "fine" }, el("small", { textContent: t("Reklame") }), count), el("h2", { textContent: headline }), picture(shapes), el("p", { textContent: line }), lure, cross), told);
  lure.focus({ preventScroll: true });
  const known = total(g.saved) > 15;   // beim ersten Mal in voller Länge
  if (known) { dodged = 3; told.textContent = t("Du kennst das ja schon. Wir machen es kurz, das ist mehr, als andere tun."); }
  for (const n of known ? [2, 1] : [5, 4, 3, 2, 3, 2, 1]) { count.textContent = t("Überspringen in {0}", n); noise.tick(); await g.rest(n === 3 ? 900 : 650); }
  count.textContent = "";
  cross.hidden = false;
  told.textContent = t("Jetzt gibt es ein X. Schnapp es dir!");
}
