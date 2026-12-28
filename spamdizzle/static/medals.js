// Medaillen und Siegesfeier. Was zählt und wie viel davon nötig ist, weiß der Filter (mascot.py). Zu jeder Medaille gehört
// ein fertiges Kostüm in der Umkleide. Geladen wird das erst, wenn es etwas anzusehen oder zu feiern gibt.

import { $, api, busy, complain, el, graft, grown, keepFocus, lang, locale, number, once, percent, playful, plural, state, svg, t } from "./core.js";
import { calm, dress, fanfare, hop, placeDieter } from "./dieter.js";
import { COSTUMES, INK, SOURCES, TINS, draw, sketch, split } from "./parts.js";

/** Der Name des Kostüms und der Medaille dazu */
export const NAMES = {
  original: [t("Dieter pur")], butcher: [t("Metzgerei"), t("Der erste Bissen")], rocker: [t("Rock ’n’ Roll"), t("Warmgespielt")], punk: [t("Punk"), t("Krawall im Magen")],
  street: [t("Straßenfest"), t("Quer durchs Buffet")], premiere: [t("Premiere"), t("Ausverkauftes Haus")], king: [t("Thronsaal"), t("Königsmahl")],
  uncle: [t("Familienfeier"), t("Volle Hütte")], angel: [t("Wolke sieben"), t("Schutzengel")], ballet: [t("Ballett"), t("Auf Zehenspitzen")],
  tourist: [t("Strandurlaub"), t("Sieben Tage Sonne")], farmer: [t("Bauernhof"), t("Monatsernte")], captain: [t("Hohe See"), t("Hundert Tage auf See")], boss: [t("Büro"), t("Betriebsjubiläum")],
  professor: [t("Hörsaal"), t("Ausgelernt")], lady: [t("Kaffeekränzchen"), t("Unter vier Augen")], hippie: [t("Flower-Power"), t("Wir verstehen uns")],
  olympus: [t("Olymp"), t("Unbegrenzt haltbar")], hero: [t("Weltrettung"), t("Maske runter")], vampire: [t("Mitternacht"), t("Mitternachtssnack")], viking: [t("Drachenboot"), t("Festgelage")],
};
const DEEDS = {
  eaten: n => plural(n, "Spammail gefressen", "Spammails gefressen"),
  kept: n => plural(n, "gute Mail durchgelassen", "gute Mails durchgelassen"),
  days: n => plural(n, "Arbeitstag", "Arbeitstage"),
  learned: () => t("Genug gelernt, um zu urteilen"),
  decided: n => plural(n, "Zweifelsfall gemeinsam geklärt", "Zweifelsfälle gemeinsam geklärt"),
  fakes: n => plural(n, "falscher Absender entlarvt", "falsche Absender entlarvt"),
  night: n => plural(n, "Spammail zwischen Mitternacht und fünf Uhr gefressen", "Spammails zwischen Mitternacht und fünf Uhr gefressen"),
  feast: n => plural(n, "Spammail an einem Tag gefressen", "Spammails an einem Tag gefressen"),
  all: n => t("Alle anderen Medaillen und {0} Arbeitstage", number.format(n)),
};
const SHELVES = [[t("Ganz oben"), "all"], [t("Appetit"), "eaten"], [t("An der Tür"), "kept"], [t("Dienstzeit"), "days"], [t("Köpfchen"), "learned", "decided"], [t("Besondere Fänge"), "fakes", "night", "feast"]];
const METAL = { butcher: "copper", rocker: "copper", punk: "silver", street: "silver", uncle: "copper", angel: "silver", tourist: "copper", farmer: "silver", captain: "silver", professor: "copper", lady: "copper", vampire: "silver", hippie: "silver" };
const SPEECHES = [t("Ich möchte meinem Magen danken."), t("Wo ist der rote Teppich? Und kann man den essen?"), t("Das kommt an die Dose, gleich neben den Strichcode."), t("Nicht weinen. Blech rostet."), t("Und jetzt alle: Rülps!")];
const longDate = new Intl.DateTimeFormat(locale, { dateStyle: "long" });

const rowOf = costume => state.overview.medals.find(([one]) => one === costume);
const isWon = ([, , goal, have, won]) => Boolean(won) || have >= goal;
/** Teile und Kostüme gibt es zur Medaille. Fehlt sie noch: was es dafür braucht und wie weit es ist */
export function missing(costume) {
  const row = rowOf(costume);
  if (!row || isWon(row)) return null;
  const [, what, goal, have] = row, of = (n, all) => t("{0} von {1}", number.format(n), number.format(all));
  let far = what === "learned" ? percent.format(have / goal) : goal > 1 ? of(have, goal) : "", part = have / goal;
  if (what === "all") {
    const others = state.overview.medals.filter(([one]) => one !== costume), got = others.filter(isWon).length, [, , , days] = rowOf("boss");
    far = t("Medaillen: {0}, Arbeitstage: {1}", of(got, others.length), of(Math.min(days, goal), goal));
    part = (got / others.length + Math.min(1, days / goal)) / 2;
  }
  return { title: NAMES[costume][1], deed: DEEDS[what](goal), far, part };
}
/** Dasselbe für ein Einzelteil. Führen mehrere Medaillen dorthin, zählt die, die am nächsten ist. */
export function lacking(slot, part) {
  const lacks = (SOURCES[slot + "." + part] || []).map(missing);
  return lacks.length && lacks.every(Boolean) ? lacks.reduce((best, one) => one.part > best.part ? one : best) : null;
}
/** Die Teile, die mit dieser Medaille dazukamen: [[Regal, Teil]] */
function loot(costume) {
  const when = rowOf(costume)[4], before = one => one !== costume && rowOf(one)?.[4] && rowOf(one)[4] < when;
  return Object.entries(SOURCES).filter(([, from]) => from.includes(costume) && !from.some(before)).map(([part]) => part.split("."));
}

// --- Die Medaille: ein Dosendeckel, durch dessen Lasche ein Band läuft ---

const BITTEN = "M83 135.800A46 46 0 1 1 105.300 104Q92 101 91 111Q80 110 83 121Q75 126 83 135.800Z";   // der erste Bissen
const EMBLEMS = {
  lady: [[44, 90], [56, 90], [66, 104], [78, 104]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#fff" stroke="${INK}" stroke-width="2.500"/><circle cx="${x + 1}" cy="${y + 1}" r="2.500" fill="${INK}"/>`).join(""),
  hero: `<path d="M32 88Q48 78 60 87Q72 78 88 88Q88 108 73 110Q65 110 60 102Q55 110 47 110Q32 108 32 88Z" fill="#d8342f" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="48" cy="95" rx="6" ry="4.500" fill="#fff"/><ellipse cx="72" cy="95" rx="6" ry="4.500" fill="#fff"/>`,
};
const endless = color => `<path d="M60 97C54 87 48 83 41 83A14 14 0 0 0 41 111C48 111 54 107 60 97C66 87 72 83 79 83A14 14 0 0 1 79 111C72 111 66 107 60 97Z" fill="none" stroke="${color}" stroke-width="8" stroke-linejoin="round"/>`;
EMBLEMS.olympus = endless(INK);
/** Lorbeer links und rechts um den Deckel, nur für die schwerste */
const LAUREL = [100, 124, 148, 172, 196, 220].flatMap(at => [at, 180 - at]).map(at => {
  const x = 60 + 49 * Math.cos(at * Math.PI / 180), y = 96 + 49 * Math.sin(at * Math.PI / 180), left = Math.cos(at * Math.PI / 180) < 0;
  return `<path transform="translate(${x} ${y}) rotate(${left ? at + 62 : at - 62})" d="M-11 0Q0-10 15 0Q0 10-11 0Z" fill="#f7c232" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
}).join("");
const label = (text, more) => `<text x="60" y="${text.length > 4 ? 103 : 106}" text-anchor="middle" font-size="${text.length > 5 ? 19 : text.length > 4 ? 22 : text.length > 2 ? 28 : 36}" ${more}>${text}</text>`;

const BEST = { de: "1+", en: "A+", fr: "20" }[lang] || "10";   // die beste Note, die es in der Schule gibt

function lid(costume, goal, won) {
  const text = costume === "professor" ? BEST : number.format(goal), box = svg("svg", { class: "medal", viewBox: "0 0 120 146", "aria-hidden": "true" });
  if (!won) return graft(box, `<circle cx="60" cy="96" r="45" fill="none" stroke="currentColor" stroke-width="2.500" stroke-dasharray="7 6"/>` + (costume === "olympus" ? endless("currentColor") : label(text, `fill="currentColor"`)));
  const [wall, rim, top, groove] = TINS[METAL[costume] || "gold"], { can, back, hat, top: cloth } = COSTUMES[costume], second = split(back || hat || cloth)[1] || "#ffffff";
  const ring = (r, color, width) => `<circle cx="60" cy="96" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"/>`, outline = costume === "butcher" ? `<path d="${BITTEN}"` : `<circle cx="60" cy="96" r="46"`;
  const strip = (d, color) => `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  return graft(box, (costume === "olympus" ? LAUREL : "") + strip("M22-4H46L68 48H52Z", second) + strip("M98-4H74L52 48H68Z", can) +
    `<clipPath id="lid-${costume}">${outline}/></clipPath>${outline} fill="${rim}"/><g clip-path="url(#lid-${costume})">` + ring(43, wall, 5) + ring(36, groove, 2) + `<circle cx="60" cy="96" r="34" fill="${top}"/><path d="M34 76Q42 64 56 62" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/></g>` +
    `${outline} fill="none" stroke="${INK}" stroke-width="3.500" stroke-linejoin="round"/>` + `<ellipse cx="60" cy="49" rx="13" ry="10" fill="none" stroke="${INK}" stroke-width="9"/><ellipse cx="60" cy="49" rx="13" ry="10" fill="none" stroke="${rim}" stroke-width="3.500"/>` +
    (EMBLEMS[costume] || label(text, `fill="${INK}"`)));
}

// --- Die Vitrine ---

function card(row, next) {
  const [costume, what, goal, , won] = row, [dressed, title] = NAMES[costume], text = [el("strong", { textContent: title }), el("span", { textContent: DEEDS[what](goal) })];
  if (isWon(row)) {
    return el("li", { "data-id": costume }, el("button", { type: "button", on: { click: () => party([costume], true).catch(complain) } }, lid(costume, goal, true), ...text,
      el("small", { textContent: won ? longDate.format(won * 1000) : "" }), el("small", { textContent: t("Kostüm: {0}", dressed) })));
  }
  const { far, part } = missing(costume), bar = el("i");
  bar.style.width = Math.max(3, part * 100) + "%";
  return el("li", { className: "missing", "data-id": costume }, lid(costume, goal, false), ...text, ...next && far ? [el("span", { className: "meter", "aria-hidden": "true" }, bar), el("small", { textContent: far })] : []);
}

let drawn = "";
const review = async year => (await import("./year.js")).open(year);
export function drawMedals() {
  const rows = state.overview.medals, years = Object.keys(state.overview.years).filter(year => grown(state.overview.years[year])).sort().reverse(), key = JSON.stringify([rows, years]);
  if (key === drawn && $("view-medaillen").firstChild) return;
  drawn = key;
  keepFocus($("view-medaillen"), () => $("view-medaillen").replaceChildren(
    el("h1", { textContent: t("Medaillen") }),
    el("p", { className: "intro", textContent: t("{0} von {1}. Jede bringt ein Kostüm und neue Einzelteile.", number.format(rows.filter(isWon).length), number.format(rows.length)) }),
    el("a", { className: "dress", href: "#umkleide", textContent: t("Zur Umkleide") }),
    ...SHELVES.map(([title, ...whats]) => {
      const here = rows.filter(([, what]) => whats.includes(what)), open = here.filter(row => !isWon(row));
      return el("section", {}, el("h2", {}, title, whats.length === 1 && whats[0] !== "all" ? el("span", { textContent: DEEDS[whats[0]](here[0][3]) }) : null),
        el("ul", { className: whats[0] === "all" ? "medals summit" : "medals" }, ...here.map(row => card(row, whats.length > 1 || row === open[0]))));
    }),
    el("p", { className: "help", textContent: t("Gezählt wird nur, was der Filter auf dieser Maschine wirklich tut. Beim Schnuppern zählt nur das Lernen.") }),
    el("section", { id: "from-game", hidden: true }), ...years.length ? [el("section", {}, el("h2", {}, t("Rückblick"), el("span", { textContent: t("Das ganze Jahr in einer Dose") })),
      el("p", { className: "years" }, ...years.map(year => el("button", { type: "button", className: "dress", textContent: t("Dosenjahr {0}", year), on: { click: event => once(event.currentTarget, () => review(year).catch(complain)) } }))))] : []));
  if (playful) played().catch(complain);
}
/** Dazu die Medaillen aus dem Spiel, falls hier jemand spielt. Es zählt der beste der drei Spielstände. */
async function played() {
  const [{ cabinet }, { tins }] = await Promise.all([import("./feats.js"), api("game")]), rows = tins.filter(Boolean), place = $("from-game");
  if (!place || !rows.length) return;
  place.hidden = false;
  place.replaceChildren(el("h2", {}, t("Aus dem Spiel"), el("span", { textContent: t("Die zählen nur im Bauch, für die anderen braucht sie niemand.") })), cabinet(rows));
}
export const clearMedals = () => { $("view-medaillen").replaceChildren(); };

// --- Die Siegesfeier ---

const cheered = new Set();   // auf dieser Seite schon gefeiert, falls der Filter es noch nicht weiß

/** Neue Medaillen, ein einziges Mal gefeiert, auch auf mehreren Geräten */
export async function celebrate() {
  const fresh = state.overview.medals.filter(row => isWon(row) && !row[4] && !cheered.has(row[0])).map(([costume]) => costume);
  if (!fresh.length) return;
  for (const one of fresh) cheered.add(one);
  await api("dieter", { cheered: fresh });
  for (const one of fresh) rowOf(one)[4] = Date.now() / 1000;
  if (!$("view-medaillen").hidden) drawMedals();
  return party(fresh);
}

async function party(costumes, again = false) {
  const { sample, save } = await import("./wardrobe.js");
  if (document.querySelector("dialog[open]")) return;
  const one = costumes.length === 1, last = costumes.at(-1), [, what, goal] = rowOf(last), [dressed, title] = NAMES[last];
  const leave = el("button", { type: "button", className: "plain", autofocus: one, textContent: t("Weiter"), on: { click: () => box.close() } });
  const main = el("button", { type: "button", className: "solid", autofocus: !one, textContent: one ? t("Anziehen") : t("Medaillen ansehen"), on: { click: async () => {
    if (one) {
      try {
        await busy(main, () => save(COSTUMES[last]));
      } catch (error) {
        complain(error);
      }
    } else location.hash = "medaillen";
    box.close();
  } } });
  const box = el("dialog", { id: "party", className: "confirm party", "aria-labelledby": "party-title" },
    el("div", { className: "scene" },
      el("button", { id: "podium", type: "button", "aria-label": t("Tusch!"), title: t("Tusch!"), on: { click: () => { hop(); fanfare(); } } }),
      el("div", { className: one ? "hung" : "hung many" }, ...costumes.map(costume => lid(costume, rowOf(costume)[2], true)))),
    el("h2", { id: "party-title", textContent: one ? title : t("{0} Medaillen auf einmal", number.format(costumes.length)) }),
    el("p", { textContent: one ? t("{0}. Dafür gibt es das Kostüm „{1}“ und neue Einzelteile:", DEEDS[what](goal), dressed) : t("Da hat sich einiges angesammelt. Die Kostüme und Einzelteile dazu hängen schon in der Umkleide.") }),
    one ? el("ul", { className: "loot" }, el("li", { className: "whole", title: dressed }, graft(svg("svg", { viewBox: "-30 -44 300 300", role: "img", "aria-label": dressed }), draw(COSTUMES[last], "happy"))), ...loot(last).map(([slot, part]) => {
      const { name, value } = sample(slot, part), [view, drawing] = sketch(slot, value, {});
      return el("li", { title: name }, graft(svg("svg", { viewBox: view, role: "img", "aria-label": name }), drawing));
    })) : null,
    el("p", { className: "speech" }, el("q", { textContent: SPEECHES[Math.floor(Math.random() * SPEECHES.length)] })),
    el("div", { className: "actions" }, main, leave));
  document.body.append(box);
  box.showModal();
  const home = placeDieter("podium");
  hop();
  if (!again) shred(box, costumes.includes("olympus"));
  box.addEventListener("close", () => {
    placeDieter(home);
    dress(state.settings.dieter.on);   // hat nur etwas Neues an, wenn es gerade jemand angezogen hat
    box.remove();
  });
}

/** Konfetti aus geschredderten Spammails */
export function shred(box, golden) {
  if (calm.matches) return;
  const words = ["%", "!!!", "€€€", "GRATIS", "SALE", "WOW", "VIP", "0,–", "@", "$$$", "100 %", "www"], colors = golden ? ["#f7c232", "#f8e3a4", "#e2b64c", "#fff"] : ["#fff", "#ffd21f", "#ff9db0", "#8ccbf5", "#a5e3c4"], any = list => list[Math.floor(Math.random() * list.length)];
  const rain = el("div", { className: "scraps", "aria-hidden": "true" }, ...Array.from({ length: golden ? 140 : 44 }, () => {
    const scrap = el("i", { textContent: any(words) }), x = Math.random() * innerWidth, turn = Math.random() * 720 - 360;
    scrap.style.background = any(colors);
    scrap.animate([{ transform: `translate(${x}px, -40px) rotate(${turn / 3}deg)` }, { transform: `translate(${x + Math.random() * 160 - 80}px, ${innerHeight + 40}px) rotate(${turn}deg)` }],
      { duration: 2200 + Math.random() * 2200, delay: Math.random() * (golden ? 3500 : 900), easing: "cubic-bezier(.3, .1, .7, .8)", fill: "both" });
    return scrap;
  }));
  box.append(rain);
  setTimeout(() => rain.remove(), golden ? 8000 : 5500);
}
