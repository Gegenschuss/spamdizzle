// Das Tagesgericht: jeden Tag ein Level außer der Reihe, für alle dasselbe und ohne Vorrat. Gewertet wird der erste Teller.
// Hier steht, wie es heißt, wie die Karten dazu aussehen und wie voll die Stempelkarte ist. Welches Level es ist, weiß chapters.js.

import { CHAPTERS, chapter, menu, total } from "./chapters.js";
import { el, number, sentences, t } from "./core.js";

export const SINCE = 12;   // ab so vielen geschafften Leveln hängt die Tafel in der Kapitelwahl
export const FULL = 10;   // so viele Stempel passen auf die Karte
/** Montag bis Sonntag, je drei zum Abwechseln. Freitags gibt es Fisch. */
const NAMES = [
  [t("Reste vom Wochenende, 847 ungelesen"), t("Newsletter-Eintopf, Abbestellen nicht möglich"), t("Kalter Kaffee, zwölfmal weitergeleitet")],
  [t("Pillenreis mit viel Reis"), t("Abgelaufene Angebote, frisch aufgewärmt"), t("Kettenbrief nach Art des Hauses")],
  [t("Vorkasse-Suppe: erst zahlen, dann löffeln"), t("Paketbällchen, Zustellung fehlgeschlagen"), t("Passwort-Püree mit einem Sonderzeichen")],
  [t("Casino-Auflauf, der Einsatz geht aufs Haus"), t("Toter Anhang, im eigenen Saft"), t("Klickköder im Teigmantel")],
  [t("Phish & Chips"), t("Phishstäbchen, bitte nicht anklicken"), t("Phishsuppe mit Haken")],
  [t("Dose mit Dose an Dose"), t("Leere Betreffzeile mit Brot"), t("Gewinnbenachrichtigung im Schlafrock")],
  [t("Sonntagsbraten aus der Dose"), t("Falscher Hase vom echten Prinzen"), t("Oma kocht. Widerrede ist aus")],
];
export const named = day => NAMES[(day + 3) % 7][Math.floor((day + 3) / 7) % 3];   // Tag 0 war ein Donnerstag
/** Appetit auf morgen: Gericht und Spiel stehen schon fest */
export const tomorrow = day => t("Morgen auf der Karte: {0} ({1})", named(day + 1), CHAPTERS[chapter(menu(day + 1))].play);
/** Das wievielte Tagesgericht das ist. Das erste gab es am 26. Dezember 2026. */
const count = day => Math.max(1, day - 20812);

/** Im Spielstand steht [Tag, Sterne, Kalorien, Stempel …]: wie das letzte ausging und was auf der Karte klebt. Leer heißt: noch nie bestellt */
export const eaten = (saved, day) => saved.dish[0] === day;
/** Trägt den ersten Teller des Tages ein -> die Stempel der Karte, wenn sie damit voll ist, sonst null. Wer nicht aufisst, bekommt keinen Stempel, behält aber die alten. */
export function serve(saved, day, stars, score) {
  const stamps = [...saved.dish.slice(3), ...stars ? [stars] : []], full = stamps.length >= FULL;
  saved.dish = [day, stars, Math.min(1e7, score), ...full ? [] : stamps];
  return full ? stamps : null;
}
/** Zwei Geräte: Es gilt der jüngere Tag, am selben Tag die vollere Karte. Aufgegessen und trotzdem ohne Stempel heißt: Sie wurde eben voll und ist abgegeben */
const inked = ([, stars, , ...stamps]) => stars && !stamps.length ? FULL : stamps.length;
export const fresher = (one, other) => ((one[0] ?? -1) - (other[0] ?? -1) || inked(one) - inked(other)) < 0 ? other : one;

const rating = n => "★".repeat(n) + "☆".repeat(3 - n);
/** Die Stempelkarte mit diesen Stempeln, jeder zeigt seine Sterne */
export function punched(stamps) {
  const many = stamps.length;
  return el("div", { className: "loyal", role: "img", "aria-label": t("Stempelkarte: {0} von {1}", number.format(many), FULL) }, ...Array.from({ length: FULL }, (_, i) => el("i", { className: i < many ? i === many - 1 ? "inked wet" : "inked" : "", textContent: i < many ? "★".repeat(stamps[i]) : i === FULL - 1 ? "!" : "" })));
}
/** Was man weiterschicken kann. Verraten wird nichts, nur angegeben. */
const boast = (day, stars, score) => `${t("Spamdizzle, Tagesgericht Nr. {0}", number.format(count(day)))}\n${named(day)}\n${CHAPTERS[chapter(menu(day))].play} ${rating(stars)} ${t("{0} Kalorien", number.format(score))}`;
export function brag(day, stars, score) {
  const area = el("textarea", { readOnly: true, rows: 3, "aria-label": t("Zum Weiterschicken"), value: boast(day, stars, score) }), copy = el("button", { type: "button", className: "plain", textContent: t("Kopieren und angeben"), on: { click: async () => {
    area.select();
    let done = false;
    try { await navigator.clipboard.writeText(area.value); done = true; } catch { try { done = document.execCommand("copy"); } catch { /* dann eben von Hand */ } }   // ohne https gibt es nur den alten Weg
    copy.textContent = done ? t("Kopiert. Einfügen musst du selbst") : t("Ging nicht. Der Text ist markiert");
  } } });
  return el("div", { className: "brag" }, area, copy);
}
/** Die Tafel in der Kapitelwahl. go: bestellen. null, solange noch niemand Hunger darauf haben kann */
export function board(saved, day, go) {
  if (total(saved) < SINCE) return null;
  const over = eaten(saved, day), [, stars, score] = saved.dish;
  return el("section", { className: "slate", "aria-labelledby": "slate-title" },
    el("div", {}, el("p", { className: "which", textContent: t("Tagesgericht Nr. {0}, {1}", number.format(count(day)), CHAPTERS[chapter(menu(day))].play) }), el("h3", { id: "slate-title", textContent: named(day) }),
      el("p", { textContent: over ? stars ? sentences(t("Heute schon verputzt: {0}, {1} Kalorien.", rating(stars), number.format(score)), tomorrow(day)) : sentences(t("Heute stehen gelassen."), tomorrow(day)) : t("Ein Teller am Tag, für alle derselbe. Montags leicht, sonntags zäh.") })),
    el("div", { className: "order" }, punched(saved.dish.slice(3)), el("button", { type: "button", className: over ? "solid pale" : "solid", textContent: over ? t("Nachschlag") : t("Bestellen"), on: { click: go } })));
}
