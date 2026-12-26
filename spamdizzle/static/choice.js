// Die Kapitelwahl: drei Plakate, jedes ein eigenes Spiel, und darunter das Püree, sobald es angerichtet ist.

import { scenery, world } from "./atlas.js";
import { CHAPTERS, MASH, done, first, heading, menu, next, record, unlocked } from "./chapters.js";
import { el, number, plural, t } from "./core.js";
import * as dish from "./dish.js";
import * as noise from "./noise.js";

const CROPS = [[90, 380, 560, 420], [40, 40, 700, 525], [330, 420, 640, 480], [380, 120, 900, 400]];   // welcher Ausschnitt der Karte auf dem Plakat zu sehen ist

/** pick(n): dort geht es weiter. Geht das Fenster ohne Auswahl zu, wird shut gerufen. -> das Fenster */
export async function choice(g, pick, shut = () => {}) {
  const { saved } = g, lands = await Promise.all(CHAPTERS.map((_, c) => world(c)));
  if (!g.playing()) return null;
  let taken = false;
  const box = el("dialog", { className: "confirm chapters", "aria-labelledby": "chapters-title" }), go = n => () => { taken = true; noise.open(); noise.pick(); box.close(); pick(n); };
  const poster = (land, c) => {
    if (c === MASH && !CHAPTERS.some((_, one) => done(saved, one))) return null;   // davon erfährt man erst, wenn das erste Kapitel geschafft ist
    const { size, play, about } = CHAPTERS[c], ways = saved.ways[c], open = unlocked(saved, c), over = done(saved, c), again = over && c !== MASH, latest = c === saved.chapter, best = saved.endless[c], stars = [...saved.stars.slice(first(c) - 1, first(c) - 1 + size)].reduce((sum, one) => sum + Number(one), 0);
    return el("li", { className: ["poster", c === MASH && "mash", !open && "shut", over && "over", latest && "latest"].filter(Boolean).join(" ") },
      el("div", { className: "view", "aria-hidden": "true" }, scenery(land.draw(), CROPS[c], { preserveAspectRatio: "xMidYMid slice" })),
      el("div", { className: "about" }, el("p", { className: "which", textContent: latest ? t("{0}, zuletzt gespielt", c === MASH ? t("Finale") : heading(c)) : c === MASH ? t("Finale") : heading(c) }), el("h3", { textContent: land.name }), el("p", {}, el("strong", { textContent: `${play}.` }), " ", about),
        open ? el("p", { className: "far" }, el("i", { "aria-hidden": "true", style: `--far: ${ways / size}` }), el("span", { textContent: [c === MASH ? t("{0} von {1} Firmen pleite", number.format(ways), number.format(size)) : t("{0} von {1} Leveln", number.format(ways), number.format(size)), stars && plural(stars, "Stern", "Sterne"), c === MASH && best && record(c, best)].filter(Boolean).join(", ") })) :
          el("p", { className: "far" }, el("span", { textContent: t("Erst wenn alle drei Kapitel geschafft sind.") })),
        open ? el("div", { className: "actions" }, el("button", { type: "button", className: again ? "solid pale" : "solid", textContent: again ? t("Noch mal ansehen") : ways || c === MASH && saved.firm ? t("Weiter") : t("Anfangen"), "aria-label": `${land.name}: ${again ? t("Noch mal ansehen") : ways ? t("Weiter") : t("Anfangen")}`, on: { click: go(next(saved, c)) } }),
          again ? el("button", { type: "button", className: "solid", textContent: best ? t("Endlosmodus, Rekord: {0}", record(c, best)) : t("Endlosmodus"), on: { click: go((c + 1) * 1000 + 1) } }) : null) : null));
  };
  const day = g.today(), slate = dish.board(saved, day, go(menu(day)));
  box.append(el("h2", { id: "chapters-title", textContent: t("Was darf es sein?") }), el("p", { textContent: t("Drei Kapitel, drei Spiele, jedes für sich. Fang an, womit du willst, wechseln geht jederzeit.") }), ...slate ? [slate] : [], el("ul", { className: "posters" }, ...lands.map(poster).filter(Boolean)),
    el("div", { className: "actions" }, el("button", { type: "button", className: "plain", textContent: t("Spielstände"), on: { click: () => { taken = true; box.close(); g.rack(); } } })));   // auch in einer leeren Dose, sonst käme man nicht zurück zur vollen
  box.addEventListener("close", () => { box.remove(); if (!taken) shut(); });
  document.body.append(box);
  box.showModal();
  const begin = box.querySelector(".mash.latest .solid") || box.querySelector(".latest:not(.over) .solid") || box.querySelector(".poster:not(.over):not(.shut) .solid") || box.querySelector(".solid");
  begin.focus({ preventScroll: true });
  if (saved.level > 1) begin.closest?.(".poster")?.scrollIntoView({ block: "nearest" });   // wer nur weiterspielen will, soll nicht erst drei Plakate weit rollen
  return box;
}
