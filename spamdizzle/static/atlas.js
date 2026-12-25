// Die Weltkarte: schieben, zoomen, herumlaufen. Drei Karten zu je 36 Leveln (sea.js, town.js, guts.js), danach geht es von
// vorn los. Geladen wird nur die, die gerade gebraucht wird, und nach dem Zuklappen bleibt nichts davon übrig.

import { foe, picture } from "./art.js";
import { el, graft, number, svg, t } from "./core.js";
import { calm, hop } from "./dieter.js";
import * as noise from "./noise.js";

export const ROUND = 36, WIDE = 1600, HIGH = 1000;
const LANDS = [() => import("./sea.js"), () => import("./town.js"), () => import("./guts.js")];
/** Die Karte, auf der Level n liegt */
export const world = async n => (await LANDS[Math.floor((n - 1) / ROUND) % LANDS.length]()).WORLD;
/** Eine Zeichnung als Bild, mit genau diesem Ausschnitt */
export const scenery = (drawing, frame, more = {}) => graft(svg("svg", { viewBox: frame.join(" "), "stroke-linejoin": "round", "stroke-linecap": "round", "aria-hidden": "true", ...more }), drawing);

const CLOSEST = 2, clamp = (n, low, high) => Math.max(low, Math.min(high, n)), ease = part => part * part * (3 - 2 * part);
const put = (node, x, y) => { node.style.setProperty("--x", x.toFixed(1)); node.style.setProperty("--y", y.toFixed(1)); return node; };

/** Rollt die Karte mit Level n aus. pick(n): dieses Level soll es sein. Ohne pick ist sie nur zum Ansehen da.
 * -> view: das Element, ready(): sobald es zu sehen ist, walk(n): Dieter geht dorthin, zoom(): näher heran oder weiter weg */
export function unroll(g, land, n, pick) {
  const { saved } = g, base = Math.floor((n - 1) / ROUND) * ROUND, { stops, legs } = land;
  let unit = 1, here = n - base - 1, way = null, frame = 0;

  const nodes = stops.map(([x, y], i) => {
    const at = base + i + 1, boss = at % 12 === 0, got = g.stars(at), open = at <= saved.level;
    const label = [t("Level {0}", number.format(at)), boss && t("Endgegner"), got ? t("{0} von {1} Sternen", got, 3) : open ? t("noch offen") : t("noch verschlossen")].filter(Boolean).join(", ");
    return put(el("button", { type: "button", tabIndex: pick && i === here ? 0 : -1, className: ["stop", boss && "foe", got && "done", at === saved.level && "now", g.scene(at) && "told"].filter(Boolean).join(" "), disabled: !open, "aria-label": label, title: label, on: { click: event => choose(at, event) } },
      boss ? picture(foe(at === 108 && saved.level <= at ? 0 : at)) : null, el("b", { textContent: number.format(at) }), got ? el("span", { className: "rating", "aria-hidden": "true" }, ...[1, 2, 3].map(one => el("i", { className: one <= got ? "lit" : "" }))) : null), x, y);
  });
  const token = put(el("div", { id: "map-dieter", "aria-hidden": "true" }), ...stops[here]);
  const beings = land.beings().map(([x, y, wide, high, how, drawing]) => { const one = put(scenery(drawing, [-wide / 2, -high / 2, wide, high], { class: "being " + how }), x, y); one.style.setProperty("--w", wide); return one; });
  const words = el("p", { className: "placard", role: "status" });
  const tell = (name, text, x, y, r) => { put(words, x, y < 300 ? y + r : y - r); words.className = y < 300 ? "placard below" : "placard"; words.replaceChildren(el("strong", { textContent: name }), " ", text); };
  const spots = !pick ? [] : land.places.map(([name, text, x, y, r]) => { const one = put(el("button", { type: "button", className: "spot", "aria-label": name, on: { click: () => { noise.open(); noise.pick(); tell(name, text, x, y, r); } } }), x, y); one.style.setProperty("--r", r); return one; });
  const ground = el("div", { className: "land" }, scenery(land.draw(), [0, 0, WIDE, HIGH]), ...beings, ...spots, ...nodes, token, words);
  const roll = el("div", { className: "roll", tabIndex: pick ? 0 : -1, role: "region", "aria-label": land.name }, ground);
  roll.style.background = land.ground;

  // --- Ausschnitt ---
  const whole = () => Math.min((roll.clientWidth || WIDE) / WIDE, (roll.clientHeight || HIGH) / HIGH);   // die ganze Karte passt hinein
  const near = () => Math.max(whole(), clamp((roll.clientWidth || WIDE) / 1150, .8, 1.15));
  /** Setzt die Vergrößerung. Was unter (x, y) liegt, bleibt dort. */
  function scale(to, x = roll.clientWidth / 2, y = roll.clientHeight / 2) {
    const next = clamp(to, whole(), CLOSEST), left = (roll.scrollLeft + x - ground.offsetLeft) / unit, top = (roll.scrollTop + y - ground.offsetTop) / unit;
    unit = next;
    ground.style.setProperty("--u", next.toFixed(4) + "px");
    ground.classList.toggle("far", next < .5);
    roll.scrollLeft = left * next + ground.offsetLeft - x;
    roll.scrollTop = top * next + ground.offsetTop - y;
  }
  const center = (x, y) => { roll.scrollLeft = x * unit + ground.offsetLeft - roll.clientWidth / 2; roll.scrollTop = y * unit + ground.offsetTop - roll.clientHeight / 2; };
  /** Bewegt etwas über ms hinweg, step bekommt 0 bis 1 */
  function glide(ms, step, done = () => {}) {
    cancelAnimationFrame(frame);
    if (calm.matches || !ms) { step(1); return done(); }
    const since = performance.now(), move = now => { const part = clamp((now - since) / ms, 0, 1); step(part); if (part < 1) frame = requestAnimationFrame(move); else done(); };
    frame = requestAnimationFrame(move);
  }
  const zoom = (by, x, y) => { const from = unit, to = clamp(by ? unit * by : 0, whole(), CLOSEST); glide(180, part => scale(from * (to / from) ** ease(part), x, y)); };
  const home = () => { const from = unit, to = near(); glide(260, part => { scale(from * (to / from) ** ease(part)); center(...stops[here]); }); };

  // --- Dieter läuft ---
  /** Rückt den Ausschnitt nach, wenn Dieter an den Rand kommt */
  function follow(x, y) {
    const wide = roll.clientWidth, high = roll.clientHeight, left = x * unit + ground.offsetLeft - roll.scrollLeft, top = y * unit + ground.offsetTop - roll.scrollTop;
    roll.scrollLeft += left - clamp(left, wide * .25, wide * .75);
    roll.scrollTop += top - clamp(top, high * .3, high * .7);
  }
  function walk(at, ms) {
    const to = at - base - 1, from = here, back = to < from;
    if (to === from) return Promise.resolve();
    way?.();   // noch unterwegs: erst dort ankommen
    const path = legs.slice(Math.min(from, to), Math.max(from, to)).flat();
    if (back) path.reverse();
    here = to;
    nodes.forEach((node, i) => { if (pick) node.tabIndex = i === to ? 0 : -1; });
    words.className = "placard";
    words.replaceChildren();
    token.classList.add("walks");
    return new Promise(done => {
      const there = () => { cancelAnimationFrame(frame); way = null; token.classList.remove("walks"); put(token, ...stops[to]); follow(...stops[to]); done(); };
      way = there;
      glide(ms || Math.min(900, 260 + Math.abs(to - from) * 90), part => { const point = path[Math.round(ease(part) * (path.length - 1))]; put(token, ...point); follow(...point); }, there);
    });
  }
  /** Ein Level wurde angetippt: Dieter geht hin, dann geht es los. Von ganz weit weg heißt der Finger erst einmal: dorthin. */
  function choose(at, event) {
    if (!pick) return;   // Dieter ist nur auf dem Weg, da kürzt ein Klick ab, siehe travel in fair.js
    if (event?.detail && unit < .5) { const [x, y] = stops[at - base - 1], box = roll.getBoundingClientRect(); return zoom(near() / unit, x * unit + ground.offsetLeft - roll.scrollLeft, clamp(y * unit + ground.offsetTop - roll.scrollTop, 0, box.height)); }
    noise.open();
    noise.pick();
    if (at - base - 1 === here) return way ? way() : pick(at);
    walk(at).then(() => { if (roll.isConnected && here === at - base - 1) pick(at); });
  }

  // --- Maus, Finger, Tasten ---
  if (pick) {
    let held = null, pinch = null, wheel = { at: 0, mouse: false };
    roll.addEventListener("pointerdown", event => { if (event.pointerType === "mouse" && !event.button) held = { x: event.clientX, y: event.clientY, left: roll.scrollLeft, top: roll.scrollTop, moved: false }; });
    roll.addEventListener("pointermove", event => {
      if (!held) return;
      const x = event.clientX - held.x, y = event.clientY - held.y;
      if (!held.moved && Math.hypot(x, y) < 5) return;
      if (!held.moved) { held.moved = true; way?.(); cancelAnimationFrame(frame); roll.setPointerCapture(event.pointerId); roll.classList.add("held"); }
      roll.scrollLeft = held.left - x;
      roll.scrollTop = held.top - y;
    });
    const drop = () => { if (held?.moved) setTimeout(() => roll.classList.remove("held")); held = null; };   // der Klick danach gehört noch zum Schieben
    for (const name of ["pointerup", "pointercancel"]) roll.addEventListener(name, drop);
    roll.addEventListener("click", event => {
      if (roll.classList.contains("held")) { event.stopPropagation(); event.preventDefault(); } else if (!event.target.closest(".spot")) { words.className = "placard"; words.replaceChildren(); }
    }, true);
    // Mausrad heißt Zoom, auf dem Trackpad schieben zwei Finger. Zu unterscheiden sind sie nur am ersten Ruck: Das Rad springt gleich weit.
    roll.addEventListener("wheel", event => {
      if (event.timeStamp - wheel.at > 160) wheel.mouse = event.deltaMode > 0 || !event.deltaX && Math.abs(event.deltaY) >= 40;
      wheel.at = event.timeStamp;
      if (!event.ctrlKey && !wheel.mouse) return;
      event.preventDefault();
      way?.();
      const { left, top } = roll.getBoundingClientRect(), far = event.deltaY * (event.deltaMode ? 30 : 1);
      scale(unit * Math.exp(-clamp(far, -60, 60) * (event.ctrlKey ? .012 : .004)), event.clientX - left, event.clientY - top);
    }, { passive: false });
    const spread = ({ touches: [one, two] }) => { const { left, top } = roll.getBoundingClientRect(); return { far: Math.hypot(one.clientX - two.clientX, one.clientY - two.clientY) || 1, x: (one.clientX + two.clientX) / 2 - left, y: (one.clientY + two.clientY) / 2 - top }; };
    roll.addEventListener("touchstart", event => { if (event.touches.length === 2) { way?.(); cancelAnimationFrame(frame); pinch = { ...spread(event), unit }; } }, { passive: true });
    roll.addEventListener("touchmove", event => {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const now = spread(event);
      roll.scrollLeft -= now.x - pinch.x;
      roll.scrollTop -= now.y - pinch.y;
      scale(pinch.unit * now.far / pinch.far, now.x, now.y);
      Object.assign(pinch, { x: now.x, y: now.y });
    }, { passive: false });
    for (const name of ["touchend", "touchcancel"]) roll.addEventListener(name, () => { pinch = null; });
    const WAYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    roll.addEventListener("keydown", event => {
      const { key } = event, turn = WAYS[key];
      if (key === "+" || key === "=") zoom(1.35); else if (key === "-") zoom(1 / 1.35); else if (key === "0") zoom(0);
      else if (turn && event.target.classList.contains("stop")) {   // zur Nachbarin, die am ehesten in dieser Richtung liegt
        const [x, y] = stops[here], next = [here - 1, here + 1].filter(i => nodes[i] && !nodes[i].disabled).map(i => { const a = stops[i][0] - x, b = stops[i][1] - y; return [(a * turn[0] + b * turn[1]) / Math.hypot(a, b), i]; }).sort((a, b) => b[0] - a[0])[0];
        if (next && next[0] > .2) { noise.pick(); walk(base + next[1] + 1); nodes[next[1]].focus({ preventScroll: true }); }
      } else return;
      event.preventDefault();
    });
  }
  const knob = (label, sign, go) => el("button", { type: "button", className: "round", "aria-label": label, title: label, on: { click: go } }, graft(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }), sign));
  const view = el("div", { className: "lookout" }, roll, pick ? el("div", { className: "zooms" }, knob(t("Näher heran"), '<path d="M12 5v14M5 12h14"/>', () => zoom(1.5)), knob(t("Weiter weg"), '<path d="M5 12h14"/>', () => zoom(1 / 1.5)),
    knob(t("Ganze Karte"), '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', () => zoom(0)), knob(t("Zurück zum Level"), '<path d="M12 21s-7-6-7-11.500a7 7 0 0 1 14 0C19 15 12 21 12 21zM12 9.500h.1"/>', home)) : null);
  return { view, nodes, walk, ready() { scale(near()); center(...stops[here]); if (pick) nodes[here].focus({ preventScroll: true }); }, reached: at => { nodes[at - base - 1].classList.add("reached"); hop(); } };
}
