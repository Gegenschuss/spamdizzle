// Dieter, die Dose: das Gesicht des Filters. Seine Miene zeigt, wie es gerade steht, und er hat zu allem etwas zu sagen.
// Was der Filter wirklich getan hat, steht immer auch in schlichten Worten daneben. Im Serious Mode fehlt er auf der Seite,
// dann tut hier nichts etwas.

import { feast } from "./feast.js";
import { $, chosen, el, graft, isOpen, isWrong, kindOf, number, playful, state, svg, t } from "./core.js";

export const calm = matchMedia("(prefers-reduced-motion: reduce)");
const dieter = $("dieter");

const JOKES = [
  t("Ein Prinz wollte dir Geld schenken. Ich habe ihn gegessen."),
  t("Du hast nichts gewonnen. Gar nichts. Gern geschehen."),
  t("Dein Paket hängt nicht beim Zoll. Ich habe nachgesehen."),
  t("Luxusuhren mit 95 % Rabatt. Hat schön geknirscht."),
  t("Heiße Singles in deiner Nähe? Das war der Toaster."),
  t("Nein, du erbst keine Ölquelle."),
  t("Ich ernähre mich ausgewogen: halb Krypto, halb Potenzmittel."),
  t("Dein Konto wird nicht gesperrt. Deine Bank kann Rechtschreibung."),
  t("Mindestens haltbar bis: immer."),
  t("Dringend! Sofort! Letzte Chance! So klingt mein Frühstück."),
  t("Ich war mal Ravioli. Dann habe ich umgeschult."),
  t("Noch ein SEO-Angebot, und ich platze aus der Naht."),
  t("Bitte nicht in die Mikrowelle. Danke."),
  t("Löschen kann ich nicht. Ich habe nur einen Magen, und der heißt Spamordner."),
];

/** Wie geht es ihm, und was liegt an? */
function condition() {
  const { overview: o } = state, dots = chosen(), open = dots.filter(isOpen).length, wrong = dots.filter(isWrong).length;
  if (o.accounts.some(a => a.problem)) return ["sick", [o.who ? t("Mir ist schlecht. Ich komme gerade nicht an dein Postfach.") : t("Mir ist schlecht. Schau mal bei deinen Postfächern nach.")]];
  if (!o.accounts.length) return ["hungry", [t("Hallo, ich bin Dieter. Ich esse deinen Spam. Sag mir nur, wo er wohnt."), t("Hunger.")]];
  if (Math.min(o.learned.spam, o.learned.ham) < o.need) {
    return ["learn", [t("Ich lerne noch. Zieh Spam in den Spamordner, ich schaue zu."), t("Gewinnspiel schreibt man mit drei G, oder?")]];
  }
  const lines = [], from = new Map();
  for (const dot of dots) if (kindOf(dot) === "spam" && dot.from) from.set(dot.from, (from.get(dot.from) || 0) + 1);
  const [best, n] = [...from].sort((a, b) => b[1] - a[1])[0] || [];
  if (open) lines.push(open === 1 ? t("Eine Mail riecht komisch. Koste du mal.") : t("{0} Mails riechen komisch. Koste du mal.", number.format(open)));
  if (o.belly) lines.push(o.belly === 1 ? t("Eine Spammail liegt mir quer. Da müsste mal jemand reingreifen.") : t("{0} Spammails liegen mir quer. Da müsste mal jemand reingreifen.", number.format(o.belly)));
  if (n > 4) lines.push(t("Stammlieferant des Monats: {0}. {1} Portionen!", best, number.format(n)));
  const [, , goal, eaten] = o.medals.find(([, what, goal, have, won]) => what === "eaten" && !won && goal - have > 1 && have >= goal * .9) || [];
  if (goal) lines.push(t("Noch {0} Spammails bis zur nächsten Medaille. Ich übe schon die Rede.", number.format(goal - eaten)));
  if (!o.active) lines.unshift(...o.who ? [] : [t("Ich rieche nur. Stell mich oben auf „Fressen“, dann räume ich auf.")], t("Nur schnuppern? Das ist Folter."));
  if (wrong) lines.push(wrong === 1 ? t("Das eine Mal? Es sah aus wie Spam. Ehrlich.") : t("{0} Irrtümer. Ich habe mich geschämt und dazugelernt.", number.format(wrong)));
  return [!o.active ? "sniff" : "happy", lines];
}

let lines = [], at = 0, before = "";
const today = new Date();
const start = (today.getMonth() * 31 + today.getDate()) % JOKES.length;   // jeden Tag beginnt er mit einem anderen Spruch

export function say(text, mood) {
  $("say").textContent = text;
  if (mood) dieter.dataset.mood = mood;
}

/** Nach jedem Abgleich. Er spricht nur, wenn sich etwas geändert hat. */
export function wakeDieter() {
  if (!dieter) return;
  const [mood, facts] = condition(), key = mood + facts.join(), well = mood === "happy" || mood === "sniff";
  treat();
  $("beware").classList.toggle("urgent", state.overview.belly > 0);
  if (well) tempt();
  // Nach dem Spiel ändert sich gleich, was ihm quer liegt. Das soll den Abschied nicht übertönen, eine Störung schon.
  if (key === before || well && performance.now() < parted) return;
  before = key;
  const jokes = [...JOKES.slice(start), ...JOKES.slice(0, start)];
  lines = well ? facts.flatMap((fact, i) => [fact, jokes[i]]).concat(jokes.slice(facts.length)) : facts;
  if (parting) { lines = [parting, ...lines]; parted = performance.now() + 8000; play("spit", 700); iris(); }
  parting = "";
  at = 0;
  say(lines[0], mood);
}

function play(name, ms) {
  if (!dieter) return;
  dieter.classList.remove("chomp", "spit", "hop");
  void dieter.getBoundingClientRect();   // sonst startet dieselbe Bewegung nicht noch einmal
  dieter.classList.add(name);
  setTimeout(() => dieter.classList.remove(name), ms);
}
export const chomp = () => play("chomp", 1300);
export const spit = () => play("spit", 700);

/** Rülpser, frisch gerechnet. Nur wenn ihn jemand anstupst, und nicht laut. */
function burp(pitch = 1, wait = 0, long = .32 + Math.random() * .3) {
  try {
    const audio = new AudioContext(), now = audio.currentTime + wait;
    const voice = audio.createOscillator(), wobble = audio.createOscillator(), depth = audio.createGain(),
      throat = audio.createBiquadFilter(), volume = audio.createGain();
    voice.type = "sawtooth";
    voice.frequency.setValueAtTime((pitch === 1 ? 95 + Math.random() * 30 : 100) * pitch, now);
    voice.frequency.exponentialRampToValueAtTime(48 * pitch ** 2, now + long);
    wobble.frequency.value = 27;
    depth.gain.value = 22;
    throat.type = "lowpass";
    throat.frequency.setValueAtTime(900, now);
    throat.frequency.exponentialRampToValueAtTime(260, now + long);
    volume.gain.setValueAtTime(.0001, now);
    volume.gain.exponentialRampToValueAtTime(.16, now + .04);
    volume.gain.exponentialRampToValueAtTime(.0001, now + long);
    wobble.connect(depth).connect(voice.frequency);
    voice.connect(throat).connect(volume).connect(audio.destination);
    for (const one of [voice, wobble]) { one.start(now); one.stop(now + long); }
    voice.onended = () => audio.close();
  } catch { /* ohne Ton ist er auch nett */ }
}

/** Ein Tusch, geblasen von dem, was gerade da ist */
export function fanfare() {
  [[1.500, .12], [1.500, .12], [1.500, .12], [2, .6]].forEach(([pitch, long], i) => burp(pitch, i * .17, long));
}

function poke(event) {
  if (playful && event.target.closest?.('[class^="mouth"], .lid, .hat, .own-hat')) return swallow();
  at = (at + 1) % lines.length;
  say(lines[at]);
  play("hop", 500);
  burp();
}

// --- Essen ---

let hunger = 0, meal = null, seen = null;

/** Frisst einen Happen, im Probelauf riecht er nur daran. -> sein Spruch dazu, oder "", wenn er gerade nicht kann */
export async function feed(teased = false) {
  if (!dieter || meal || calm.matches || !dieter.getBoundingClientRect().width) return "";
  meal = import("./snacks.js").then(snacks => snacks.serve(dieter, teased));
  try {
    return await meal;
  } catch {
    return "";   // mittendrin verschwunden, etwa weil der Bereich gewechselt hat
  } finally {
    meal = null;
  }
}

/** Ab und zu knurrt der Magen. Nur wenn jemand zusieht, und nie, solange ihm schlecht ist oder er noch lernt. */
function starve(wait = 45000 + Math.random() * 60000) {
  clearTimeout(hunger);
  hunger = setTimeout(async () => {
    const { mood } = dieter.dataset;
    if (!document.hidden && dieter.closest("#hero:not([hidden]) #poke") && ["happy", "sniff"].includes(mood) && !document.querySelector("dialog[open]")) {
      const line = await feed(mood === "sniff");
      if (line && dieter.dataset.mood === mood) say(line);
    }
    starve();
  }, wait);
}

/** Echter Spam ist gerade im Spamordner gelandet: Der wird sofort verputzt */
function treat() {
  const newest = Math.max(0, ...state.dots.filter(dot => dot.moved).map(dot => dot.id));
  if (seen !== null && newest > seen) starve(600);
  seen = newest;
}

// --- Verschluckt: So geht es ins Spiel hinein und wieder heraus ---

let gulping = false, dark = null, rescue = 0, greeting = "", parting = "", parted = 0;

/** Der Mund geht auf, das Bild fliegt hinein. Dunkel bleibt es, bis das Spiel so weit ist. words: was er drinnen als Erstes sagt */
export async function swallow(words = "") {
  if (gulping) return;
  greeting = words;
  shoo();
  import("./game.js").catch(() => {});   // lädt schon, während er noch schluckt. Klappt es nicht, meldet das app.js.
  if (calm.matches || !dieter.getBoundingClientRect().width) { location.hash = "spiel"; return; }
  gulping = true;   // auch mitten im Essen, sonst täte sich sekundenlang nichts
  const from = location.hash;
  document.documentElement.classList.add("gulp");
  dieter.style.setProperty("--x", "0px");
  dieter.style.setProperty("--y", "7px");
  dieter.classList.add("eating", "open");
  burp(.8, .5, .7);
  await pause(260);
  if (location.hash !== from) {   // schon wieder woanders
    gulping = false;
    dieter.classList.remove("eating", "open");
    document.documentElement.classList.remove("gulp");
    return;
  }
  const app = $("app"), frame = app.getBoundingClientRect(), [x, y] = throat();
  app.style.transformOrigin = `${x - frame.left}px ${y - frame.top}px`;
  // Erst rückt der Mund in die Mitte, dann geht es hinein. Beides zugleich sähe bis kurz vor Schluss danebengezielt aus.
  const aim = app.animate({ translate: ["0 0", `${innerWidth / 2 - x}px ${innerHeight / 2 - y}px`] }, { duration: 400, easing: "cubic-bezier(.3, 0, .2, 1)", fill: "forwards" });
  const flight = dark = app.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: .7 }, { transform: "scale(26)", opacity: 0 }],
    { duration: 640, easing: "cubic-bezier(.6, 0, .9, .5)", fill: "forwards" });
  rescue = setTimeout(surface, 4000);   // falls das Spiel nicht kommt
  await flight.finished.catch(() => {});
  dieter.classList.remove("eating", "open");
  aim.cancel();
  if (dark !== flight) return;   // inzwischen ist es wieder hell
  // Dunkel bleiben, aber in echter Größe: Das Spiel misst gleich sein Feld aus
  dark = app.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: "forwards" });
  flight.cancel();
  if (location.hash === from) location.hash = "spiel"; else surface();
}
/** Mitten in den Mund, knapp über dem Zahn. Gemessen, nicht gerechnet: Bei 26-facher Vergrößerung sieht man jeden Fehler. */
function throat() {
  const { left, top, width, height } = dieter.querySelector(".mouth-happy path").getBoundingClientRect();
  return [left + width / 2, top + height * .22];
}
const pause = ms => new Promise(done => setTimeout(done, ms));

/** Es wird wieder hell, wenn es dunkel war. Vorher darf das Spiel sein erstes Bild malen, sonst ruckelt die Blende. */
export function surface() {
  if (dark) requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!dark) return;
    clearTimeout(rescue);
    dark.cancel();
    dark = null;
    gulping = false;
    $("app").style.transformOrigin = "";
    iris();
  }));
}

/** Das Bild geht aus einem Loch heraus auf, dort, wo er steht */
function iris() {
  if (calm.matches) return;
  const app = $("app"), frame = app.getBoundingClientRect(), box = dieter.getBoundingClientRect(), root = document.documentElement;
  const at = `${box.left + box.width / 2 - frame.left}px ${box.top + box.height * .72 - frame.top}px`;   // der Mund, welchen er auch gerade macht
  root.classList.add("gulp");
  app.animate({ clipPath: [`circle(0px at ${at})`, `circle(${Math.hypot(innerWidth, innerHeight)}px at ${at})`] }, { duration: 460, easing: "cubic-bezier(.4, 0, .8, .6)" })
    .finished.catch(() => {}).then(() => { if (!gulping) root.classList.remove("gulp"); });
}

/** Was er beim Hineinkommen sagen soll, wenn es dazu etwas gibt */
export function welcome() {
  const words = greeting;
  greeting = "";
  return words;
}
/** Er spuckt jemanden wieder aus, sobald die Übersicht zu sehen ist */
export function spitOut(words) { parting = words; }

let tempted = false;
const shoo = () => {
  const ad = document.querySelector(".advert");
  if (ad?.contains(document.activeElement)) $("say").focus({ preventScroll: true });
  ad?.remove();
};
/** Bei jedem vierten Besuch klebt nach einer Weile Reklame an der Dose. Sie geht von selbst wieder weg. */
function tempt() {
  if (tempted || !playful) return;
  tempted = true;
  if (Math.random() < .25) setTimeout(advertise, 15000 + Math.random() * 30000);
}
export function advertise() {
  if (!dieter.closest("#hero:not([hidden]) #poke") || document.hidden || gulping || document.querySelector("dialog[open]")) return;
  const ad = el("div", { className: "advert", role: "group", "aria-label": t("Reklame") },
    el("p", { className: "bait" }, t("GLÜCKWUNSCH!!!"), el("button", { type: "button", textContent: "×", "aria-label": t("Reklame schließen"), on: { click: () => { shoo(); say(t("Weggeklickt. Genau so macht man das mit solchen Knöpfen.")); } } })),
    el("p", { textContent: t("Sie sind der 1.000.000. Besucher dieser Dose!") }),
    el("button", { type: "button", className: "claim", textContent: t("Gewinn abholen"), on: { click: () => swallow(t("Das war der einzige Gewinnknopf, den du je drücken solltest.")) } }),
    el("small", { textContent: t("Reklame. Selbst geklebt von Dieter.") }));
  $("say").closest(".stage").append(ad);
  setTimeout(() => { if (ad.isConnected) shoo(); }, 25000);
}

// --- Kleidung ---

let worn = "{}";

/** An Festtagen kommt ein Hut obendrauf. Das Übrige bleibt, wie es ist, und gespeichert wird davon nichts. */
const CAPS = { xmas: ["santa", "#c01038"], party: ["party", "#23c4c0"], easter: ["bunny", "#ffffff"], fools: ["propeller", "#3f7be0"], halloween: ["horns", "#d8342f"] };
const early = { xmas: 24, halloween: 31 }[feast(today)] > today.getDate(), cap = early ? null : CAPS[feast(today)];   // im Spiel fängt das Fest früher an
/** Wer schon etwas auf dem Kopf hat, behält das. Vor dem Spiegel und auf dem Podest gibt es auch keinen. */
const bald = () => !dieter.querySelector(".own-hat") && !dieter.closest("#mirror, #podium");
async function festoon() {
  if (!cap) return;
  dieter.querySelector(".hat")?.remove();
  if (!bald()) { delete dieter.dataset.cap; return; }
  dieter.dataset.cap = cap[0];
  const { HATS } = await import("./parts.js");
  if (dieter.dataset.cap && !dieter.querySelector(".hat")) dieter.querySelector(".can > .hair")?.after(graft(svg("g", { class: "hat" }), HATS[cap[0]](cap[1])));
}

/** Sonst zieht es von selbst nie etwas an, auch nicht zur Medaille: Das entscheidet, wem die Dose gehört.
 * look: ein Aussehen aus parts.js. Das ist erst nötig, wenn es vom Original in dieter.html abweicht. */
export async function dress(look) {
  const next = JSON.stringify(look || {});
  if (!dieter || next === worn) return;
  worn = next;
  const { draw } = await import("./parts.js");
  if (next !== worn) return;   // inzwischen schon wieder umgezogen
  await meal?.catch(() => {});
  graft(dieter, draw(look));
  festoon();
}

/** where: "door", "poke", "mirror" oder "podium". Es gibt ihn nur einmal, also steht er nie an zwei Orten zugleich. -> wo er vorher stand */
export function placeDieter(where) {
  if (!dieter) return "";
  const { id } = dieter.parentNode;
  $(where).append(dieter);
  if (where !== "poke") { dieter.dataset.mood = "happy"; parting = ""; parted = 0; shoo(); }
  if (where === "poke") starve(9000 + Math.random() * 6000); else clearTimeout(hunger);
  before = "";
  festoon();
  return id;
}
export function refuse() {
  if (!dieter) return;
  dieter.dataset.mood = "happy";
  play("spit", 700);
}
export const hop = () => play("hop", 500);

if (dieter) {
  $("poke").addEventListener("click", poke);
  $("say").addEventListener("click", poke);
  $("beware").addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    swallow();
  });

  // Er schaut dem Zeiger nach
  addEventListener("pointermove", event => {
    if (calm.matches || meal || event.pointerType === "touch") return;
    const box = dieter.getBoundingClientRect();
    if (!box.width) return;
    const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height * .56, far = Math.hypot(x, y) || 1;
    const reach = Math.min(1, far / 160) * 7;
    dieter.style.setProperty("--x", x / far * reach + "px");
    dieter.style.setProperty("--y", y / far * reach + "px");
  }, { passive: true });

  $("password").addEventListener("input", () => { dieter.dataset.mood = $("password").value ? "shy" : "happy"; });

  if (cap?.[0] === "santa") {
    JOKES.splice(start, 0, t("Frohe Weihnachten! Der Gewinnspiel-Weihnachtsmann war zäh, aber lecker."));
  }
}
