// Das Gelernte fürs Auge: Jedes Wort ist eine Blase. Links sammeln sich die aus erwünschten Mails, rechts die aus Spam.

import { $, api, el, hideTip, locale, NAMES, number, sentences, svg, t, tip } from "./core.js";

const GAP = 2, FILLED = .56, LETTER = .57;   // Abstand, so viel der Fläche ist bedeckt, so breit ist ein Buchstabe im Verhältnis zur Schrift
const share = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
const still = matchMedia("(prefers-reduced-motion: reduce)");
let answer = null, bubbles = [], room = { width: 0, height: 0 }, running = false, held = null;

/** Holt die Wörter und zeichnet sie -> ob es etwas zu sehen gibt */
export async function serve() {
  answer = await api("words");
  if (!answer.words.length) return false;
  $("words-from").textContent = sentences(t("Gezählt sind die neuesten {0} Spam-Mails und {1} erwünschten.", number.format(answer.spam), number.format(answer.ham)),
    answer.others && t("Post aus Postfächern, die jemand anderem gehören, ist nicht dabei."));
  drawTable();
  new ResizeObserver(() => { if ($("words").clientWidth && $("words").clientWidth !== room.width) pour(); }).observe($("words"));
  pour();
  return true;
}

function drawTable() {
  $("words-table").replaceChildren(el("thead", {}, el("tr", {}, ...[t("Wort"), NAMES.spam, NAMES.ham].map(name => el("th", { textContent: name, scope: "col" })))),
    el("tbody", {}, ...answer.words.toReversed().map(([word, spam, ham]) => el("tr", {}, el("th", { textContent: word, scope: "row" }),
      el("td", { textContent: share.format(spam / answer.spam) }), el("td", { textContent: share.format(ham / answer.ham) })))));
}

/** Setzt alle Blasen unten hinein, von wo sie aufsteigen */
function pour() {
  const box = $("words"), width = Math.max(280, box.clientWidth), small = width < 620, height = small ? 430 : Math.min(520, width * .46), each = small ? 30 : 60;
  room = { width: box.clientWidth, height };
  const { words } = answer, shown = words.length > 2 * each ? [...words.slice(0, each), ...words.slice(-each)] : words;   // die deutlichsten stehen ganz außen
  bubbles = shown.map(([word, spam, ham]) => {
    const parts = [spam / answer.spam, ham / answer.ham], side = parts[0] / (parts[0] + parts[1]);
    return { word, parts, side, size: Math.sqrt(Math.max(...parts)) };
  });
  const scale = Math.sqrt(FILLED * width * height / Math.PI / bubbles.reduce((sum, one) => sum + one.size ** 2, 0)), most = Math.min(width, height) * .17;
  box.setAttribute("viewBox", `0 0 ${width} ${height}`);
  box.style.height = height + "px";
  bubbles.sort((a, b) => b.size - a.size).forEach((one, n) => {
    one.r = one.rest = Math.min(most, Math.max(small ? 9 : 7, one.size * scale));
    one.aim = width * (.2 + .6 * one.side);
    Object.assign(one, { x: width * (.08 + .84 * one.side) + (n % 7 - 3) * 9, y: height + one.r + n * height / 60, dx: 0, dy: 0 });
    const type = Math.min(24, 1.76 * one.r / one.word.length / LETTER);
    one.node = svg("g", { class: one.side > .5 ? "spam" : "ham", "data-word": n });
    one.node.append(svg("circle", { r: one.r, "fill-opacity": (.12 + .5 * Math.abs(one.side - .5)).toFixed(2) }));
    if (type >= 9) one.node.append(svg("text", { "text-anchor": "middle", dy: ".34em", "font-size": type.toFixed(1) }, one.word));
  });
  box.replaceChildren(...bubbles.map(one => one.node));
  if (still.matches) for (let n = 0; n < 500; n++) stir();
  place();
  wake();
}

/** Ein Schritt: Jede Blase will an ihren Platz, und keine steckt in einer anderen. -> wie viel sich noch bewegt */
function stir() {
  let moved = 0;
  for (const one of bubbles) {
    one.r += ((one === held ? Math.max(one.rest * 1.12, one.rest + 4) : one.rest) - one.r) * .2;
    one.dx = (one.dx + (one.aim - one.x) * .0022) * .88;
    one.dy = (one.dy + (room.height / 2 - one.y) * .0034) * .88;
    one.was = [one.x, one.y];
    one.x += one.dx;
    one.y += one.dy;
  }
  for (let turn = 0; turn < 3; turn++) for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) {
    const a = bubbles[i], b = bubbles[j], x = b.x - a.x || .01, y = b.y - a.y, least = a.r + b.r + GAP;
    if (x * x + y * y >= least * least) continue;
    const far = Math.hypot(x, y), push = (least - far) / far * .9, heavy = a.r * a.r / (a.r * a.r + b.r * b.r);
    a.x -= x * push * (1 - heavy); a.y -= y * push * (1 - heavy);
    b.x += x * push * heavy; b.y += y * push * heavy;
  }
  for (const one of bubbles) {
    one.x = Math.max(one.r + 1, Math.min(Math.max(280, room.width) - one.r - 1, one.x));
    one.y = Math.max(one.r + 1, one.dy < 0 && one.y > room.height - one.r ? one.y : Math.min(room.height - one.r - 1, one.y));
    moved = Math.max(moved, Math.abs(one.x - one.was[0]) + Math.abs(one.y - one.was[1]));
  }
  return moved;
}

function place() {
  for (const one of bubbles) {
    one.node.setAttribute("transform", `translate(${one.x.toFixed(1)} ${one.y.toFixed(1)}) scale(${(one.r / one.rest).toFixed(3)})`);
  }
}

/** Bewegt wird nur, solange sich etwas tut und jemand zusieht */
function wake() {
  if (running) return;
  running = true;
  let calm = 0;
  requestAnimationFrame(function step() {
    calm = stir() < .08 ? calm + 1 : 0;
    place();
    running = calm < 20 && $("words").clientWidth > 0;
    if (running) requestAnimationFrame(step);
  });
}

function hold(one) {
  if (held === one) return;
  held = one;
  hideTip();
  if (one) tip(one.node, el("b", { textContent: one.word }), ...[["spam", t("in {0} der Spam-Mails", share.format(one.parts[0]))], ["ham", t("in {0} der erwünschten Mails", share.format(one.parts[1]))]].map(([kind, text]) =>
    el("span", {}, el("i", { className: "dot " + kind }), text)));
  if (still.matches) return;
  wake();
}
$("words").addEventListener("pointerover", event => hold(bubbles[event.target.closest("g")?.dataset.word] || null));
$("words").addEventListener("pointerleave", () => hold(null));
