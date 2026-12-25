// Was Dieter frisst. Wird erst geladen, wenn er zum ersten Mal Hunger hat.

import { graft, svg, t } from "./core.js";

const INK = "#3b0a18", LINE = `stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const shape = (d, fill = "none", more = "") => `<path d="${d}" fill="${fill}" ${LINE}${more}/>`;
const ball = (x, y, r, fill = "none") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${LINE}/>`;

// Jedes liegt mit der Mitte auf 0/0 und ist etwa 44 breit
const SNACKS = [
  [shape("M-24-16H24V16H-24Z", "#fff") + shape("M-22-14L0 4L22-14") + `<path d="M0-8L3 0L11 0L5 5L7 13L0 8L-7 13L-5 5L-11 0L-3 0Z" fill="#f7c232" stroke="${INK}" stroke-width="2.500"/>`, t("Gewinnspiel, gut durch. Der Hauptgewinn war Fett.")],
  [shape("M-22 0Q-6-18 12 0L24-12V12L12 0Q-6 18-22 0Z", "#8ccbf5") + `<circle cx="-11" cy="-2" r="2.500" fill="${INK}"/>` + shape("M-2-6q5 6 0 12", "none"), t("Phishing. Frisch gefangen, zwei Gräten.")],
  [ball(0, 0, 21, "#f7c232") + ball(0, 0, 14, "#ffe08a") + shape("M-4-7V7M2-7V7M-7-5H4q4 0 4 3t-4 2H-4H5q4 0 4 3t-4 2H-7"), t("Krypto. Außen Gold, innen nichts.")],
  [shape("M-8-26H8L10-14H-10ZM-8 26H8L10 14H-10Z", "#8a5433") + ball(0, 0, 16, "#fff") + shape("M0-9V0L7 4"), t("Luxusuhr. Tickt noch im Bauch.")],
  [`<g transform="rotate(-32)">` + shape("M-12-10H12A10 10 0 0 1 12 10H-12A10 10 0 0 1-12-10Z", "#6fa8ff") + shape("M0-10V10M-12-4H-6") + "</g>", t("Blaue Pille. Macht nur Schluckauf.")],
  [shape("M-22-8L0-18L22-8V14L0 24L-22 14Z", "#d9a066") + shape("M-22-8L0 2L22-8M0 2V24M-11-13L11-3"), t("Paket vom Zoll. Da war nur Luft drin.")],
  [shape("M-26-13H26V13H-26Z", "#a5e3c4") + ball(0, 0, 8, "#fff") + shape("M-19-6V6M19-6V6"), t("Eine Million vom Prinzen. Schmeckt nach Papier.")],
  [shape("M-15-22H7L17-12V22H-15Z", "#fff") + shape("M7-22V-12H17M-8-4H9M-8 4H9") + `<path d="M-8 12H3" stroke="#d8342f" stroke-width="5"/>`, t("Rechnung.pdf.exe. Etwas scharf, aber gut.")],
  [shape("M-24-14H16V18H-18Q-24 18-24 12Z", "#fff") + shape("M16-6H24V12Q24 18 18 18H-18", "#e7eef1") + shape("M-17-6H9M-17 2H-6M-17 9H-6M1 2H9V9H1Z"), t("Ein Newsletter, den niemand bestellt hat. Fade.")],
  [`<g transform="rotate(-8)">` + shape("M-22-10Q-22-16-16-16H16Q22-16 22-10V10Q22 16 16 16H-16Q-22 16-22 10Z", "#ff9db0") + `<g fill="#d8405f"><circle cx="-9" cy="-5" r="2.500"/><circle cx="7" cy="4" r="2.500"/><circle cx="-4" cy="8" r="2"/><circle cx="12" cy="-7" r="2"/></g></g>`, t("Frühstücksfleisch. Bin ich jetzt Kannibale?")],
  [shape("M0 21C-38-3-20-26 0-10C20-26 38-3 0 21Z", "#ff6f9c") + shape("M-13-6q2-6 8-5").replace(INK, "#fff"), t("„Ich habe dein Profil gesehen.“ Sehr süß, fast klebrig.")],
  [shape("M-10-4V-10A10 10 0 0 1 10-10V-4", "none") + shape("M-17-4H17V20H-17Z", "#f7c232") + ball(0, 6, 3, INK) + shape("M0 8V13"), t("Passwort läuft ab. Meins läuft gerade runter.")],
];
const TEASED = [t("Riecht köstlich. Darf ich? Nein? Na gut."), t("Da fliegt es hin. Ich darf ja nur schnuppern."), t("Nur anschauen, nicht anfassen. Wie im Museum.")];

const pause = ms => new Promise(done => setTimeout(done, ms));
let last = -1;

/** Ein Happen: kommt von oben auf die Gabel, fliegt in den Mund, wird gekaut. teased: Im Probelauf fliegt er nur vorbei. -> der Spruch danach */
export async function serve(dieter, teased) {
  let at;
  do at = Math.floor(Math.random() * SNACKS.length); while (at === last);
  last = at;
  const food = graft(svg("g", {}), SNACKS[at][0]), look = (x, y) => { dieter.style.setProperty("--x", x + "px"); dieter.style.setProperty("--y", y + "px"); };
  dieter.append(food);
  const go = (ms, easing, ...frames) => food.animate(frames.map(([x, y, turn = 0, size = 1, opacity = 1, offset]) =>
    ({ transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${size})`, opacity, ...offset === undefined ? {} : { offset } })), { duration: ms, easing, fill: "forwards" }).finished;
  try {
    if (teased) {
      look(-7, 1);
      const passing = go(3400, "linear", [-20, 176, -8, .3, 0], [34, 172, 6, .8, 1, .2], [84, 190, -6, .8, 1, .4], [150, 172, 6, .8, 1, .65], [214, 150, 14, .8, 1, .88], [240, 110, 30, .3, 0]);
      await pause(1300);
      look(0, 5);
      await pause(900);
      look(7, 1);
      await passing;
      return TEASED[at % TEASED.length];
    }
    dieter.classList.add("eating");
    if (dieter.querySelector(".fork[data-plate]")) {
      look(-6, -5);
      await go(460, "cubic-bezier(.5, 0, .9, .6)", [23, -80, -30, .9, 0], [23, 20, 0, .9]);
      dieter.classList.add("toss");
      go(560, "ease-in-out", [23, 20, 0, .9], [23, 27, 4, .9, 1, .25], [2, 34, -14, .9, 1, .6], [106, 26, 30, .9]);
      await pause(520);
    } else {
      look(7, -5);
      await go(420, "ease-out", [262, 150, 60, .4, 0], [186, 0, 20, .9]);
    }
    look(0, -7);
    dieter.classList.add("open");
    await go(260, "ease-out", [dieter.classList.contains("toss") ? 106 : 186, dieter.classList.contains("toss") ? 26 : 0, 30, .9], [128, -26, 120, 1]);
    look(0, 7);
    await go(380, "cubic-bezier(.6, 0, 1, .7)", [128, -26, 120, 1], [120, 150, 260, .9, 1, .8], [120, 190, 320, .45]);
    food.remove();
    dieter.classList.remove("open", "toss");
    dieter.classList.add("chew");
    await pause(1500);
    dieter.classList.replace("chew", "gulp");
    look(0, 0);
    await pause(900);
    return SNACKS[at][1];
  } finally {
    food.remove();
    dieter.classList.remove("eating", "open", "toss", "chew", "gulp");
  }
}
