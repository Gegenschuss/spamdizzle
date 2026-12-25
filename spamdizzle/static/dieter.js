// Dieter, die Dose: das Gesicht des Filters. Seine Miene zeigt, wie es gerade steht, und er hat zu allem etwas zu sagen.
// Was der Filter wirklich getan hat, steht immer auch in schlichten Worten daneben. Im Serious Mode fehlt er auf der Seite,
// dann tut hier nichts etwas.

import { $, chosen, graft, isOpen, isWrong, kindOf, number, state, t } from "./core.js";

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
  const [mood, facts] = condition(), key = mood + facts.join();
  treat();
  if (key === before) return;
  before = key;
  const jokes = [...JOKES.slice(start), ...JOKES.slice(0, start)];
  lines = mood === "happy" || mood === "sniff" ? facts.flatMap((fact, i) => [fact, jokes[i]]).concat(jokes.slice(facts.length)) : facts;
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

function poke() {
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
  const newest = Math.max(0, ...state.dots.filter(dot => dot.label === "spam" && !dot.dry && !dot.learned).map(dot => dot.id));
  if (seen !== null && newest > seen) starve(600);
  seen = newest;
}

// --- Kleidung ---

let worn = "{}";
const festive = today.getMonth() === 11 && today.getDate() >= 24 && today.getDate() <= 26;
/** Die Weihnachtsmütze trägt er nur, wenn er nichts anderes auf dem Kopf hat und nicht gerade vor dem Spiegel oder auf dem Podest steht */
const festoon = () => dieter.classList.toggle("xmas", festive && !dieter.querySelector(".own-hat") && !dieter.closest("#mirror, #podium"));

/** look: ein Aussehen aus parts.js. Das ist erst nötig, wenn es vom Original in dieter.html abweicht. */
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
  if (where !== "poke") dieter.dataset.mood = "happy";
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

  if (festive) {
    JOKES.splice(start, 0, t("Frohe Weihnachten! Der Gewinnspiel-Weihnachtsmann war zäh, aber lecker."));
  }
}
