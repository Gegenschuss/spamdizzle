// Gemeinsames aller Bereiche. Absender und Betreff stammen von Fremden: Sie kommen nur als textContent in die Seite.

export const $ = id => document.getElementById(id);

// --- Sprache ---
//
// Die Skripte sind auf Deutsch geschrieben, und jeder Text ist zugleich der Schlüssel für seine Übersetzung in en.json usw.
// Welche Sprache gilt, entscheidet der Server. Fehlt eine Übersetzung, steht dort der deutsche Text.

export const lang = document.documentElement.lang;
export const locale = { de: "de-DE", en: "en-GB", fr: "fr-FR", pt: "pt-BR" }[lang] || lang;
const words = lang === "de" ? {} : await fetch(`/${lang}.json`).then(response => response.json()).then(all => all.page).catch(() => ({}));
// Und in allen steht Dieter, gezeigt wird dafür der Name, den das Maskottchen hier wirklich trägt.
export const called = document.documentElement.dataset.name;
export const t = (text, ...values) => (words[text] || text).replace(/Dieter|\{(\d)\}/g, (all, at) => at ? values[at] ?? all : called || all);

const decimals = (least, most) => new Intl.NumberFormat(locale, { minimumFractionDigits: least, maximumFractionDigits: most });
export const number = new Intl.NumberFormat(locale);
export const score = decimals(2, 2);
export const short = decimals(0, 2);
export const precise = decimals(2, 4);
export const percent = new Intl.NumberFormat(locale, { style: "percent" });
export const clock = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
export const longDay = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" });
export const shortDay = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
const numerus = new Intl.PluralRules(locale);
export const plural = (n, one, many) => {
  const word = t(numerus.select(n) === "one" ? one : many);   // groß schreibt man Hauptwörter mitten im Satz nur auf Deutsch
  return `${number.format(n)} ${lang === "de" ? word : word[0].toLowerCase() + word.slice(1)}`;
};
export const sentences = (...parts) => parts.filter(Boolean).join(" ");

// Der Serious Mode zeigt dieselbe Oberfläche ohne Dieter und ohne Witze. Welche gilt, entscheidet der Server.
export const serious = document.documentElement.classList.contains("serious");
export const playful = !serious && !document.documentElement.classList.contains("gameless");   // ob es das Spiel gibt
export const tone = (funny, plain, ...values) => t(serious ? plain : funny, ...values);

export const state = {
  overview: null,   // Stand des Filters
  dots: [],         // die Mails der letzten 30 Tage, je nur Wert, Urteil, Zeit und Postfach
  settings: null,
  account: "",      // gewähltes Postfach, leer für alle
};

export const chosen = () => state.dots.filter(dot => !state.account || dot.account === state.account);
export const isOpen = dot => dot.label === "unsure" && !dot.truth && !dot.hidden;   // hidden: gehört jemand anderem
// Die Farbe sagt, was die Mail ist, der Ort, wofür der Filter sie hielt. Ein Ring heißt: Beides passt nicht zusammen.
export const isWrong = dot => dot.label !== "unsure" && Boolean(dot.truth) && dot.truth !== dot.label;
export const kindOf = mail => mail.fixed || mail.truth || mail.label;
export const grown = facts => facts?.eaten >= 10 && facts.days >= 7;   // ob ein Jahr schon genug hergibt für einen Rückblick, siehe year.js
export const NAMES = { spam: t("Spam"), unsure: t("unsicher"), ham: t("erwünscht") };

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (key === "on") for (const [name, handler] of Object.entries(value)) node.addEventListener(name, handler);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(child => child !== null && child !== undefined));
  return node;
}

const USABLE = "a[href], button, input, select, textarea, summary";

/** Zeichnet neu, ohne dass die Tastatur ihren Platz verliert. Ist die Zeile weg, rückt die nächste nach. -> false, wenn nichts mehr da ist */
export function keepFocus(box, draw) {
  const held = document.activeElement;
  if (!held || held === box || !box.contains(held)) { draw(); return true; }
  const rows = () => [...box.querySelectorAll("[data-id]:not([hidden])")], usable = node => [...node.querySelectorAll(USABLE)];
  const row = held.closest("[data-id]"), id = row?.dataset.id, place = rows().indexOf(row), nth = usable(row || box).indexOf(held);
  draw();
  const now = rows(), next = row ? now.find(one => one.dataset.id === id) || now[Math.min(place, now.length - 1)] : box;
  const target = next && (usable(next)[nth] || usable(next).at(-1));
  target?.focus({ preventScroll: true });
  return Boolean(target);
}

/** Ersetzt den Inhalt nur, wenn sich etwas geändert hat. */
export function fill(node, ...children) {
  const next = el("div", {}, ...children);
  if (next.innerHTML !== node.innerHTML) keepFocus(node, () => node.replaceChildren(...next.childNodes));
}

export function svg(tag, attributes, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Setzt eine Zeichnung ein, die als Text vorliegt. Nur für eigene, aus parts.js, snacks.js, story.js und game.js: Nichts Fremdes darf je hier ankommen. */
const bags = new WeakMap();
/** Ein Spruch aus der Liste. Erst wenn alle dran waren, geht es von vorn los, und derselbe kommt nie zweimal hintereinander. */
export function quip(list) {
  const bag = bags.get(list) || { left: [], last: null };
  if (!bag.left.length) {
    bag.left = [...list];
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag.left[i], bag.left[j]] = [bag.left[j], bag.left[i]]; }
    if (bag.left.length > 1 && bag.left.at(-1) === bag.last) bag.left.unshift(bag.left.pop());
  }
  bag.last = bag.left.pop();
  bags.set(list, bag);
  return bag.last;
}
export function graft(node, drawing) {
  const parsed = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${drawing}</svg>`, "image/svg+xml").documentElement;
  node.replaceChildren(...[...parsed.childNodes].map(child => document.importNode(child, true)));
  return node;
}

function daysAgo(date) {
  const midnight = d => new Date(d).setHours(0, 0, 0, 0);
  return Math.round((midnight(new Date()) - midnight(date)) / 864e5);
}
export const isToday = date => daysAgo(date) === 0;

/** within: mitten im Satz */
export function dayName(date, within = false) {
  const days = daysAgo(date);
  return days === 0 ? (within ? t("heute") : t("Heute")) : days === 1 ? (within ? t("gestern") : t("Gestern")) : longDay.format(date);
}

export function ago(seconds) {
  const minutes = Math.round((Date.now() / 1000 - seconds) / 60), date = new Date(seconds * 1000);
  if (minutes < 1) return t("gerade eben");
  if (minutes < 60) return t("vor {0} min", minutes);
  return t("{0} um {1}", dayName(date, true), clock.format(date));
}

// --- Server ---

export async function api(path, body) {
  let response, data;
  try {
    response = await fetch("/api/" + path, body === undefined ? { signal: AbortSignal.timeout?.(20000) } :   // sonst wartet der Browser minutenlang auf eine Maschine, die schläft
      body instanceof Blob ? { method: "POST", headers: { "Content-Type": path === "restore" ? "application/zip" : "message/rfc822" }, body } :
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: path === "game" || path.startsWith("mails/") });   // Spielstand und Korrekturen kommen auch an, wenn die Seite gerade zugeht
    data = await response.json().catch(error => {   // auch mitten in der Antwort kann die Zeit um sein, das ist dann keine leere
      if (error.name !== "SyntaxError") throw error;
      return {};
    });
  } catch {
    throw new Error(t("Der Filter antwortet nicht."));
  }
  if (response.status === 401) dispatchEvent(new Event("signed-out"));
  if (!response.ok) throw Object.assign(new Error(data.error || t("Unerwartete Antwort")), { status: response.status });
  return data;
}

// --- Zurück-Knopf auf dem Telefon ---

const area = () => location.hash.split("/")[0];
let sheet = null, left = null;   // das Blatt, das gerade über der Liste liegt, und eins, das in einem anderen Bereich offen blieb
/** Ein Blatt liegt über der Liste: Zurück schließt es mit shut, statt die Seite zu verlassen. home: Es gehört in diesen
 *  Bereich und bleibt dort offen, wenn jemand inzwischen in einem anderen ist */
export function cover(shut, home = "") {
  if (home && home !== area()) return;
  sheet = { shut, stay: Boolean(home), area: area(), noted: narrow() || Boolean(history.state?.sheet) };   // ist Platz für beides, liegt es daneben und braucht keinen Eintrag im Verlauf
  if (left?.area === sheet.area) left = null;
  if (sheet.noted && !history.state?.sheet) history.pushState({ ...history.state, sheet: true }, "");
}
/** Das Blatt ist anders zugegangen, etwa mit „Schließen“ */
export function uncover() {
  const gone = sheet;
  sheet = null;
  if (gone?.noted && gone.area === area() && history.state?.sheet) history.back();
}
/** Der Browser ist im Verlauf gesprungen. Das meldet er auch, wenn jemand oben einen anderen Bereich wählt. */
export function moved() {
  const noted = history.state?.sheet;
  if (sheet?.noted && (!noted || sheet.area !== area())) {
    const gone = sheet;
    sheet = null;
    if (gone.stay && gone.area !== area()) left = gone; else gone.shut();
  }
  if (!sheet && noted) {
    if (left?.area === area()) [sheet, left] = [left, null];
    else history.back();   // das Blatt zu diesem Eintrag ist längst zu
  }
  squeezed();   // vielleicht wurde es schmal, während jemand woanders war
}
/** Das Fenster ist schmaler geworden, etwa auf einem gedrehten Tablet: Aus daneben wird darüber. */
export function squeezed() {
  if (sheet && !sheet.noted && narrow() && sheet.area === area()) cover(sheet.shut, sheet.stay ? sheet.area : "");
}
/** Neu geladen, und das Blatt zu diesem Eintrag geht nicht wieder auf: Sonst täte das nächste Zurück nichts. */
export function bare() {
  if (!sheet && history.state?.sheet) history.back();
}
export const narrow = () => innerWidth <= 900;   // dort liegen Begründung und Formular über der Liste

export const refresh = () => new Promise((done, failed) =>
  dispatchEvent(new CustomEvent("refresh", { detail: { done, failed } })));

// --- Meldungen und Rückfragen ---

let toasting = 0;
/** offer: { label, run } hängt einen Knopf an die Meldung. Ohne Knopf räumt ein Tipp sie weg, mit Knopf nicht: Wer knapp daneben tippt, soll sein „Rückgängig“ nicht verlieren. */
export function toast(text, bad = false, offer = null) {
  $("toast").onclick = offer ? null : () => { $("toast").hidden = true; };
  $("toast").replaceChildren(text, ...offer ? [el("button", { type: "button", textContent: offer.label, on: { click: () => { $("toast").hidden = true; offer.run(); } } })] : []);
  $("toast").classList.toggle("bad", bad);
  $("toast").hidden = false;
  clearTimeout(toasting);
  toasting = setTimeout(() => { $("toast").hidden = true; }, bad ? 9000 : 4500);
}
export const complain = error => { if (error.status !== 401) toast(error.message, true); };

/** careful: Hier ginge etwas verloren, also steht die Tastatur zuerst auf „Abbrechen“ */
/** Ein Text zum Weitergeben, mit einem Knopf, der ihn kopiert */
export function handy(value, rows, label, name, fixed = true) {
  const area = el("textarea", { readOnly: fixed, rows, "aria-label": label, value }), copy = el("button", { type: "button", className: "plain", textContent: name, on: { click: async () => {
    area.select();
    let done = false;
    try { await navigator.clipboard.writeText(area.value); done = true; } catch { try { done = document.execCommand("copy"); } catch { /* dann eben von Hand */ } }   // ohne https gibt es nur den alten Weg
    copy.textContent = done ? t("Kopiert. Einfügen musst du selbst") : t("Ging nicht. Der Text ist markiert");
  } } });
  return [area, copy];
}

export function ask(title, text, yes, careful = false) {
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-yes").textContent = yes;
  $("confirm").showModal();
  if (careful) $("confirm-no").focus();
  return new Promise(resolve => {
    $("confirm-yes").onclick = () => { resolve(true); $("confirm").close(); };
    $("confirm-no").onclick = () => $("confirm").close();
    $("confirm").onclose = () => resolve(false);
  });
}

export function tip(target, ...content) {
  const box = $("tip"), at = target.getBoundingClientRect();
  box.replaceChildren(...content);
  box.hidden = false;
  box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, at.left + at.width / 2 - box.offsetWidth / 2)) + "px";
  box.style.top = (at.top - box.offsetHeight - 10 < 8 ? at.bottom + 10 : at.top - box.offsetHeight - 10) + "px";
}
export const hideTip = () => { $("tip").hidden = true; };

/** Gegen Doppelklicks, ohne den Knopf zu sperren und der Tastatur damit den Platz zu nehmen */
export async function once(button, work) {
  if (button.getAttribute("aria-busy")) return;
  button.setAttribute("aria-busy", "true");
  try {
    await work();
  } finally {
    button.removeAttribute("aria-busy");
  }
}

/** Ein Knopf, der arbeitet: gesperrt, bis die Antwort da ist */
export async function busy(button, work) {
  if (button.disabled) return work();
  const text = button.textContent, held = document.activeElement === button;
  button.disabled = true;
  button.textContent = button.dataset.busy || text;
  try {
    return await work();
  } finally {
    button.disabled = false;
    button.textContent = text;
    if (held && document.activeElement === document.body) button.focus({ preventScroll: true });   // gesperrt gibt ein Knopf ihn her
  }
}
