// Dieter, die Dose: das Gesicht des Filters. Seine Miene zeigt, wie es gerade steht, und er hat zu allem etwas zu sagen.
// Was der Filter wirklich getan hat, steht immer auch in schlichten Worten daneben. Im Serious Mode fehlt er auf der Seite,
// dann tut hier nichts etwas.

import { $, chosen, isOpen, isWrong, kindOf, number, state, t } from "./core.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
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
  if (!o.active) lines.unshift(...o.who ? [] : [t("Ich rieche nur. Stell mich oben auf „Fressen“, dann räume ich auf.")], t("Nur schnuppern? Das ist Folter."));
  if (wrong) lines.push(wrong === 1 ? t("Das eine Mal? Es sah aus wie Spam. Ehrlich.") : t("{0} Irrtümer. Ich habe mich geschämt und dazugelernt.", number.format(wrong)));
  return [!o.active ? "sniff" : "happy", lines];
}

let lines = [], at = 0, before = "";
const today = new Date();
const start = (today.getMonth() * 31 + today.getDate()) % JOKES.length;   // jeden Tag beginnt er mit einem anderen Spruch

function say(text, mood) {
  $("say").textContent = text;
  if (mood) dieter.dataset.mood = mood;
}

/** Nach jedem Abgleich. Er spricht nur, wenn sich etwas geändert hat. */
export function wakeDieter() {
  if (!dieter) return;
  const [mood, facts] = condition(), key = mood + facts.join();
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
function burp() {
  try {
    const audio = new AudioContext(), now = audio.currentTime, long = .32 + Math.random() * .3;
    const voice = audio.createOscillator(), wobble = audio.createOscillator(), depth = audio.createGain(),
      throat = audio.createBiquadFilter(), volume = audio.createGain();
    voice.type = "sawtooth";
    voice.frequency.setValueAtTime(95 + Math.random() * 30, now);
    voice.frequency.exponentialRampToValueAtTime(48, now + long);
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

function poke() {
  at = (at + 1) % lines.length;
  say(lines[at]);
  play("hop", 500);
  burp();
}
// --- Beim Anmelden ---

/** Er steht vor der Tür oder auf der Übersicht, nie an zwei Orten zugleich */
export function placeDieter(inside) {
  if (!dieter) return;
  $(inside ? "poke" : "door").append(dieter);
  if (!inside) dieter.dataset.mood = "happy";
  before = "";
}
export function refuse() {
  if (!dieter) return;
  dieter.dataset.mood = "happy";
  play("spit", 700);
}

if (dieter) {
  $("poke").addEventListener("click", poke);
  $("say").addEventListener("click", poke);

  // Er schaut dem Zeiger nach
  addEventListener("pointermove", event => {
    if (calm.matches || event.pointerType === "touch") return;
    const box = dieter.getBoundingClientRect();
    if (!box.width) return;
    const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height * .56, far = Math.hypot(x, y) || 1;
    const reach = Math.min(1, far / 160) * 7;
    dieter.style.setProperty("--x", x / far * reach + "px");
    dieter.style.setProperty("--y", y / far * reach + "px");
  }, { passive: true });

  $("password").addEventListener("input", () => { dieter.dataset.mood = $("password").value ? "shy" : "happy"; });

  if (today.getMonth() === 11 && today.getDate() >= 24 && today.getDate() <= 26) {
    dieter.classList.add("xmas");
    JOKES.splice(start, 0, t("Frohe Weihnachten! Der Gewinnspiel-Weihnachtsmann war zäh, aber lecker."));
  }
}
