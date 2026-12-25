// Das Regal mit den drei Dosen: jede ein eigener Spielstand. Geladen wird es erst, wenn jemand davorsteht.

import { INK } from "./art.js";
import { CHAPTERS, MASH } from "./chapters.js";
import { api, ask, complain, el, graft, locale, number, plural, svg, t } from "./core.js";
import * as noise from "./noise.js";

const LABELS = ["#7fcfda", "#ffdf9e", "#ff9cab"], GOLD = "#ffd21f", PLACES = [t("Meer"), t("Stadt"), t("Verdauung"), t("Püree")];   // die Farben der drei Karten, danach die der Geschafften
const tin = paint => `<g stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path fill="#c9d3d9" d="M14 22v62q0 12 36 12t36-12V22"/><path fill="${paint}" d="M14 34q0 10 36 10t36-10v42q0 10-36 10T14 76z"/><ellipse fill="#eef2f4" cx="50" cy="20" rx="36" ry="12"/><ellipse fill="none" cx="50" cy="20" rx="26" ry="7" stroke-width="2.500"/></g>`;
const GAP = `<g fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="7 7" opacity=".5"><path d="M14 22v62q0 12 36 12t36-12V22"/><ellipse cx="50" cy="20" rx="36" ry="12"/></g>`;
const dated = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });

/** there: was der Server gerade geantwortet hat. go(n): dort weiterspielen, drop(n): wegwerfen. -> das Fenster. Geht es ohne Auswahl zu, bleibt alles, wie es war. */
export function pantry(there, { go, drop }) {
  const list = el("ul", { className: "cupboard" }), box = el("dialog", { className: "confirm pantry", "aria-labelledby": "pantry-title" },
    el("h2", { id: "pantry-title", textContent: t("Spielstände") }), el("p", { textContent: t("Drei Dosen im Regal, jede ein eigenes Spiel. Welche soll es sein?") }), list);
  const take = n => {
    noise.open();
    noise.pick();
    if (n !== there.tin) go(n);
    box.close();
  };
  const show = () => list.replaceChildren(...there.tins.map((kept, n) => {
    const name = t("Dose {0}", number.format(n + 1)), here = n === there.tin;
    const [level, sum, day, , , , , ways = []] = kept || [0, 0, 0], far = Math.max(...ways), front = ways.indexOf(far);
    const lines = kept ? [el("strong", { textContent: plural(level - 1, "geschafftes Level", "geschaffte Level") }), ...ways.map((one, c) => one ? el("span", { textContent: one >= CHAPTERS[c].size ? t("{0}: fertig", PLACES[c]) : `${PLACES[c]}: ${number.format(one)}` }) : null), el("span", { textContent: plural(sum, "Stern", "Sterne") }), day ? el("small", { textContent: t("zuletzt am {0}", dated.format(new Date(day * 864e5))) }) : null] :
      [el("strong", { textContent: t("Leer") }), el("span", { textContent: t("Neues Spiel") })];
    return el("li", { className: here ? "here" : "" }, el("button", { type: "button", className: "grab", "aria-current": here ? "true" : null, on: { click: () => take(n) } },
      el("span", { className: "tinplate" }, graft(svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }), kept ? tin(ways[MASH] >= CHAPTERS[MASH].size ? GOLD : LABELS[front] || GOLD) : GAP), kept ? el("b", { "aria-hidden": "true", textContent: number.format(level - 1) }) : null),
      el("span", { className: "unseen", textContent: name + ", " }), ...lines),
    kept ? el("button", { type: "button", className: "plain", "aria-label": t("{0} wegwerfen", name), textContent: t("Wegwerfen"), on: { click: async () => {
      if (!await ask(t("{0} wegwerfen?", name), t("{0} und alle Sterne darin sind dann weg.", plural(level - 1, "geschafftes Level", "geschaffte Level")), t("Wegwerfen"), true) || !box.open) return;
      if (here) { drop(n); return box.close(); }
      try {
        const next = await api("game", { drop: n, who: there.who });
        there = { ...there, tins: next.tins };
        noise.burp();
        show();
        list.children[n].querySelector(".grab").focus();
      } catch (error) { complain(error); }
    } } }) : null);
  }));
  show();
  document.body.append(box);
  box.showModal();
  list.children[there.tin].querySelector(".grab").focus();
  return box;
}
