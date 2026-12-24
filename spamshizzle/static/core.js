// Gemeinsames aller Bereiche. Absender und Betreff stammen von Fremden: Sie kommen nur als textContent in die Seite.

export const $ = id => document.getElementById(id);
export const number = new Intl.NumberFormat("de-DE");
export const score = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const clock = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
export const longDay = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" });
export const shortDay = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" });
export const plural = (n, one, many) => `${number.format(n)} ${n === 1 ? one : many}`;

// Der Serious Mode zeigt dieselbe Oberfläche ohne Dieter und ohne Witze. Welche gilt, entscheidet der Server.
export const serious = document.documentElement.classList.contains("serious");
export const tone = (funny, plain) => serious ? plain : funny;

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

/** Ersetzt den Inhalt nur, wenn sich etwas geändert hat: Sonst nähme jeder Abgleich der Tastatur den Fokus. */
export function fill(node, ...children) {
  const next = el("div", {}, ...children);
  if (next.innerHTML !== node.innerHTML) node.replaceChildren(...next.childNodes);
}

export function svg(tag, attributes, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function dayName(date) {
  const midnight = d => new Date(d).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(new Date()) - midnight(date)) / 864e5);
  return days === 0 ? "Heute" : days === 1 ? "Gestern" : longDay.format(date);
}

export function ago(seconds) {
  const minutes = Math.round((Date.now() / 1000 - seconds) / 60), date = new Date(seconds * 1000);
  if (minutes < 1) return "gerade eben";
  if (minutes < 60) return `vor ${minutes} min`;
  return dayName(date).replace(/^(Heute|Gestern)$/, word => word.toLowerCase()) + " um " + clock.format(date);
}

// --- Server ---

export async function api(path, body) {
  let response;
  try {
    response = await fetch("/api/" + path, body === undefined ? {} :
      body instanceof File ? { method: "POST", headers: { "Content-Type": "application/zip" }, body } :
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Der Filter antwortet nicht.");
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) dispatchEvent(new Event("signed-out"));
  if (!response.ok) throw Object.assign(new Error(data.error || "Unerwartete Antwort"), { status: response.status });
  return data;
}

export const refresh = () => new Promise((done, failed) =>
  dispatchEvent(new CustomEvent("refresh", { detail: { done, failed } })));

// --- Meldungen und Rückfragen ---

let toasting = 0;
export function toast(text, bad = false) {
  $("toast").textContent = text;
  $("toast").classList.toggle("bad", bad);
  $("toast").hidden = false;
  clearTimeout(toasting);
  toasting = setTimeout(() => { $("toast").hidden = true; }, bad ? 9000 : 4500);
}
export const complain = error => { if (error.status !== 401) toast(error.message, true); };

export function ask(title, text, yes) {
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-yes").textContent = yes;
  $("confirm").showModal();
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

/** Ein Knopf, der arbeitet: gesperrt, bis die Antwort da ist */
export async function busy(button, work) {
  const text = button.textContent;
  button.disabled = true;
  button.textContent = button.dataset.busy || text;
  try {
    return await work();
  } finally {
    button.disabled = false;
    button.textContent = text;
  }
}
