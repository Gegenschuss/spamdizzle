// Zehn Minispiele rund um Post und Netz. micro.js lädt sie, wenn eins davon an die Reihe kommt, und erklärt, wie sie gebaut sind.

import { INK, MAIL } from "./art.js";
import { t } from "./core.js";
import { BLUE, BUG, GOLD, GREEN, LETTER, MEAT, PARCEL, PINK, RED, ROUND, STEEL, TIN, TURN, WAYS, WHITE, clamp, held, mixed, pick, pressed, roam } from "./micro.js";
import * as noise from "./noise.js";

const some = (random, list) => list[Math.floor(random() * list.length)];
const GULL = [["M14 50Q8 28 28 26Q42 26 48 40Q72 40 96 50Q82 74 52 74Q20 74 14 50Z", WHITE], ["M96 50L82 46L84 60Z", "#4a4f66", INK, 4], ["M16 42L-2 48L16 53Z", "#f0913a"], ["M27 41h.1", "", INK, 9]];
const SITTING = [...GULL, ["M44 48Q64 42 94 51Q78 68 54 65Q42 62 44 48Z", "#b4c2cc", INK, 5]];   // die Flügel sind angelegt

export const GAMES = {
  captcha: { order: t("Alle Dosen!"), wall: "#a9d8ff", how: "cross pick", miss: t("Dosen übersehen."), start: random => {
    const tins = mixed(random, [0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 3);
    return {
      spots: Array.from({ length: 9 }, (_, i) => ({ x: 26 + i % 3 * 24, y: 38 + Math.floor(i / 3) * 22, tin: tins.includes(i), done: false, art: tins.includes(i) ? TIN : some(random, [MAIL, LETTER, PARCEL, BUG]) })), on: 4, wrong: 0, sore: 0,
      step(dt, hand, pen) {
        this.sore = Math.max(0, this.sore - dt * 4);
        const spot = this.spots[pick(this, hand, 12, 11)];
        if (!spot || spot.done) return;
        if (spot.tin) { spot.done = true; noise.star(this.found - 1); pen.burst(spot.x, spot.y, GREEN); } else { this.wrong++; this.sore = 1; noise.refuse(); }
      },
      get found() { return this.spots.filter(({ done }) => done).length; },
      get over() { return this.found === 3; },
      get score() { return clamp(this.found / 3 - this.wrong * .2); },
      draw(pen, hand) {
        const shy = Math.sin(this.sore * 25) * this.sore * 2;
        pen.box(50 + shy, 51, 82, 84, WHITE);
        pen.box(50 + shy, 17, 82, 16, BLUE);
        pen.words(t("Beweise, dass du keine Dose bist"), 50 + shy, 17.5, 6.5, { color: WHITE, most: 74, loud: false });
        this.spots.forEach(({ x, y, art, done }, i) => {
          pen.box(x + shy, y, 22, 20, done ? "#c9f2d8" : "#e3f1fb", { round: 2, thick: .8 });
          pen.art(art, x + shy, y, done ? 13 : 17);
          if (done) pen.yes(x + 7 + shy, y - 6, 7);
          if (!hand.mouse && i === this.on) pen.frame(x + shy, y, 23, 21);
        });
      },
    };
  } },
  caps: { order: t("Großbuchstabe: halten!"), wall: "#ffd86b", how: "hold", miss: t("Großbuchstaben verpasst."), start: (random, pace) => {
    const fast = 58 * Math.sqrt(pace), size = mixed(random, [1, 1, 1, 0, 0, 0]);
    return {
      letters: [..."GRATIS"].map((letter, i) => ({ text: size[i] ? letter : letter.toLowerCase(), big: Boolean(size[i]), x: 50 + fast * .55 + i * 25, good: null })), fast, push: 0,
      step(dt, hand, pen) {
        this.push = clamp(this.push + (hand.down ? 12 : -12) * dt);
        for (const letter of this.letters) {
          const before = letter.x;
          letter.x -= fast * dt;
          if (before <= 50 || letter.x > 50) continue;   // nur im Augenblick unter dem Strich zählt es
          letter.good = Boolean(hand.down) === letter.big;
          if (letter.good) { noise.key(); if (letter.big) { noise.star(0); pen.burst(50, 40, GREEN); } } else noise.refuse();
        }
      },
      get over() { return this.letters.every(({ good }) => good !== null); },
      get score() { return clamp(this.letters.filter(({ big, good }) => big && good).length / 3 - this.letters.filter(({ big, good }) => !big && good === false).length * .34); },
      draw(pen) {
        pen.box(50, 38, 110, 36, WHITE, { round: 0 });
        for (let i = 0; i < 14; i++) for (const y of [23.5, 52.5]) pen.box((i * 9 + this.letters[0].x % 9 + 90) % 126 - 13, y, 4, 3, "#ffe9a8", { thick: .7, round: 1 });
        for (const { text, x, good, big } of this.letters) pen.words(text, x, big ? 38 : 40, big ? 27 : 20, { color: good === null ? INK : good ? GREEN : RED });
        pen.line([[50, 16], [50, 58]], 2.6);
        pen.line([[50, 16], [50, 58]], 1.2, RED);
        pen.shape([[45, 12], [55, 12], [50, 19]], RED);
        pen.box(50, 80, 52, 19, "#c9d4da", { round: 5 });
        pen.box(50, 76 + this.push * 3.5, 52, 18, this.push > .5 ? "#a5e3c4" : WHITE, { round: 5 });
        pen.arrow("up", 33, 76 + this.push * 3.5, 12);
        pen.words("SHIFT", 55, 76.5 + this.push * 3.5, 9, { most: 30, loud: false });
      },
    };
  } },
  scan: { order: t("Käfer verfolgen!"), wall: "#23384a", how: "cross", touch: "drag", miss: t("Käfer verloren."), start: (random, pace) => {
    let one, two;
    do { one = random() * TURN; two = random() * TURN; } while (Math.hypot(Math.cos(one) * 32, Math.sin(two) * 26) < 24);   // nicht gleich unter der Lupe
    const way = random() < .5 ? -1 : 1, place = clock => ({ x: 50 + Math.cos(one + way * 1.4 * pace * clock) * 32, y: 46 + Math.sin(two + 1.9 * pace * clock) * 26 });
    return {
      x: 50, y: 46, seen: 0, clock: 0, bug: place(0), hot: false,
      step(dt, hand, pen) {
        const before = this.seen;
        this.clock += dt;
        this.bug = place(this.clock);
        roam(this, hand, dt, 105, 14);
        this.hot = Math.hypot(this.bug.x - this.x, this.bug.y - this.y) < 13;
        if (this.hot) this.seen += dt;
        if (Math.floor(this.seen / .2) > Math.floor(before / .2)) noise.tick();
        if (this.over) { noise.boom(.5); pen.burst(this.bug.x, this.bug.y, "#7ed957", 30); }
      },
      get over() { return this.seen >= 1.4; },
      get score() { return clamp(this.seen / 1.4); },
      draw(pen) {
        for (let i = 0; i < 9; i++) pen.words([..."01101001110010110"].map((_, k, all) => all[(k * 3 + i * 5 + Math.floor(this.clock * 6)) % 17]).join(" "), 50, 10 + i * 9.5, 5.5, { color: "#3f6d86", most: 96, loud: false });
        const { x, y } = this.bug;
        if (!this.over) pen.art(BUG, x, y, 20, { turn: Math.sin(this.clock * 12) * .2 });
        pen.line([[this.x + 11, this.y + 11], [this.x + 21, this.y + 21]], 6);
        pen.line([[this.x + 12, this.y + 12], [this.x + 21, this.y + 21]], 3.2, "#c98a5e");
        pen.dot(this.x, this.y, 15.5, this.hot ? "rgb(126 217 87 / .25)" : "rgb(255 255 255 / .12)", { thick: 4.6 });
        pen.dot(this.x, this.y, 15.5, "", { line: this.hot ? "#7ed957" : STEEL, thick: 2.2 });
        pen.box(50, 88, 72, 7, WHITE);
        if (this.seen > .05) pen.box(14 + 36 * clamp(this.seen / 1.4), 88, 72 * clamp(this.seen / 1.4), 7, "#7ed957");
      },
    };
  } },
  usb: { order: t("Stecker drehen!"), wall: "#d9c8ff", how: "tap", miss: t("Passt nicht."), start: (random, pace) => {
    const long = 1.15 / Math.sqrt(pace);
    return {
      plugs: [0, 1].map(() => { const want = Math.floor(random() * 4); return { want, turn: want + 1 + Math.floor(random() * 3), fits: null }; }), at: 0, age: 0, shown: null,
      step(dt, hand, pen) {
        const plug = this.plugs[this.at];
        this.age += dt;
        if (!plug) return;
        if (pressed(hand) && plug.fits === null) { plug.turn++; noise.tick(); }
        this.shown = this.shown === null ? plug.turn : this.shown + clamp(plug.turn - this.shown, -14 * dt, 14 * dt);
        if (plug.fits === null && this.age >= long) {
          plug.fits = plug.turn % 4 === plug.want;
          if (plug.fits) { noise.land(); noise.star(this.at); pen.burst(50, 34, GOLD, 18); } else noise.refuse();
        }
        if (this.age >= long + .14) { this.at++; this.age = 0; this.shown = null; }
      },
      get over() { return this.at === 2; },
      get score() { return this.plugs.filter(({ fits }) => fits).length / 2; },
      draw(pen) {
        const plug = this.plugs[Math.min(this.at, 1)], done = this.at > 1, way = clamp(this.age / long), y = done ? 32 : plug.fits === false ? 47 : 84 - 52 * way ** 1.6;
        const five = (cx, cy, turn, k) => [[-9, -5], [0, -13], [9, -5], [9, 10], [-9, 10]].map(([a, b]) => { const c = Math.cos(turn * TURN / 4), s = Math.sin(turn * TURN / 4); return [cx + (a * c - b * s) * k, cy + (a * s + b * c) * k]; });
        pen.box(50, 25, 90, 44, "#5d7f91", { round: 6 });
        for (const x of [16, 24]) pen.dot(x, 14, 2.2, x < 20 ? GREEN : GOLD, { thick: 1 });
        for (const y of [30, 34, 38]) pen.line([[74, y], [88, y]], 1.4, "#3f5a69");
        pen.shape(five(50, 32, plug.want, 1.25), INK);
        pen.shape(five(50, 32, plug.want, 1.02), "#24333c", { thick: 0 });
        pen.line([[50, y + 6], [50 + Math.sin(this.age * 5) * 3, 108]], 7);
        pen.line([[50, y + 6], [50 + Math.sin(this.age * 5) * 3, 108]], 4, WHITE);
        pen.shape(five(50, y, this.shown ?? plug.turn, 1), done || plug.fits ? "#a5e3c4" : plug.fits === false ? PINK : GOLD);
        pen.dot(50, y, 2.6, WHITE, { thick: 1.2 });
      },
    };
  } },
  tear: { order: t("Aufreißen!"), wall: "#b8f0ee", how: "cross", touch: "drag", miss: t("Nicht ganz auf."), start: (random, pace) => {
    const one = random() * TURN, two = random() * TURN, high = Math.sqrt(pace), line = x => 46 + (Math.sin(x * .07 + one) * 9 + Math.sin(x * .13 + two) * 3.5) * high;
    return {
      p: 8, y: line(8), line, off: false,
      step(dt, hand, pen) {
        const before = this.p;
        if (hand.mouse) {   // dem Finger nach, solange er auf der Linie bleibt
          if (hand.x > this.p && hand.x < this.p + 32 && Math.abs(hand.y - line(hand.x)) < 10) this.p = Math.min(hand.x, this.p + 90 * dt);
          this.y = line(this.p);
        } else {
          this.y = clamp(this.y + ((hand.keys.has("down") ? 1 : 0) - (hand.keys.has("up") ? 1 : 0)) * 75 * dt, 15, 80);
          this.off = Math.abs(this.y - line(this.p)) > 9;
          if (hand.keys.has("right") && !this.off) this.p += 62 * dt;
        }
        this.p = Math.min(92, this.p);
        if (Math.floor(this.p / 5) > Math.floor(before / 5)) { noise.key(); pen.burst(this.p, this.y, WHITE, 3); }
        if (this.over) { noise.boom(.4); pen.burst(50, 30, GOLD, 30); }
      },
      get over() { return this.p >= 91; },
      get score() { return this.p >= 91 ? 1 : clamp((this.p - 8) / 84) * .95; },
      draw(pen) {
        const { p } = this, edge = (from, to, lift = 0) => { const out = []; for (let x = from; x < to; x += 2) out.push([x, line(x) + (Math.floor(x / 2) % 2 ? .9 : -.9) - lift * (1 - Math.abs(x - 50) / 90)]); return [...out, [to, line(to)]]; };
        pen.box(50, 53, 92, 74, "#f0c48a", { round: 4 });
        pen.box(74, 76, 26, 14, WHITE, { thick: 1 });
        pen.line([[66, 74], [82, 74]], 1);
        pen.line([[66, 78], [78, 78]], 1);
        pen.words(t("WICHTIG!"), 30, 78, 9, { color: RED, most: 36, turn: -.08 });
        for (let x = p + 2; x < 94; x += 5) pen.line([[x, line(x)], [Math.min(94, x + 2.4), line(Math.min(94, x + 2.4))]], 1.6);
        if (p > 10) {   // was schon offen ist
          pen.shape([...edge(5, p), ...edge(5, p, 13).reverse()], "#fff6dc");
          pen.shape([[4, 14], ...edge(5, p, 13), [p, 14]], "#e0a968");
        }
        pen.dot(p, this.y, 6.5, this.off ? PINK : GOLD);
        pen.arrow("right", p, this.y, 8);
      },
    };
  } },
  chain: { order: t("Zum @ lenken!"), wall: "#b9d989", how: "cross", touch: "swipe", miss: t("Kein @ erwischt."), start: (random, pace) => {
    const cell = 13, long = .2 / pace ** .35, start = random() < .5 ? "left" : "right", spot = ({ x, y }) => [11 + x * cell, 12 + y * cell], wall = ({ x, y }) => x < 0 || x > 6 || y < 0 || y > 5;
    const next = ({ x, y }, way) => ({ x: x + WAYS[way][0], y: y + WAYS[way][1] }), goals = [{ x: 3, y: 2 }];
    for (let i = 0; i < 2; i++) {   // jede Adresse ein paar Schritte von der vorigen, nie geradeaus und nie am Rand, die erste nicht gleich um die Ecke
      const { x, y } = goals.at(-1), free = [];
      for (let a = 1; a < 6; a++) for (let b = 1; b < 5; b++) { const far = Math.abs(a - x) + Math.abs(b - y); if (far > 2 && far < 4 + i && a !== x && b !== y && (i || Math.abs(a - x) > 1)) free.push({ x: a, y: b }); }
      goals.push(some(random, free));
    }
    return {
      body: Array.from({ length: 4 }, (_, i) => ({ x: 3 - WAYS[start][0] * i, y: 2 })), goals: goals.slice(1), way: start, ways: [], eaten: 0, grow: 0, wait: long, clock: 0, done: 0, seen: null, from: null,
      /** Abbiegen: mit der Maus dem Zeiger nach, mit dem Finger wischen oder auf die Seite tippen, zu der es gehen soll */
      steer(hand, dt) {
        const [head] = this.body, [hx, hy] = spot(head), flat = WAYS[this.way][0] !== 0, turns = (one, two) => WAYS[one][0] * WAYS[two][0] + WAYS[one][1] * WAYS[two][1] === 0;
        const side = (x, y) => Math.abs(x) > Math.abs(y) ? x > 0 ? "right" : "left" : y > 0 ? "down" : "up", across = (x, y) => flat ? y > 0 ? "down" : "up" : x > 0 ? "right" : "left";
        for (const key of hand.hits) if (this.ways.length < 2 && turns(key, this.ways.at(-1) || this.way)) this.ways.push(key);
        if (!hand.mouse) return;
        this.seen ??= [hand.x, hand.y];
        if (hand.touch) {
          if (hand.tap) this.from = { ...hand.tap, age: 0, used: false };
          const { from } = this;
          if (!from) return;
          from.age += dt;
          if (Math.hypot(hand.x - from.x, hand.y - from.y) > 7) { this.ways = [side(hand.x - from.x, hand.y - from.y)].filter(way => turns(way, this.way)); this.from = { x: hand.x, y: hand.y, age: 0, used: true }; } else if (!from.used && (!hand.down || from.age > .06)) { this.ways = [across(from.x - hx, from.y - hy)]; from.used = true; }   // ein Augenblick Bedenkzeit: Vielleicht wird es ein Wischen
          if (!hand.down) this.from = null;
          return;
        }
        const x = hand.x - hx, y = hand.y - hy;
        if (!hand.tap && hand.x === this.seen[0] && hand.y === this.seen[1] || Math.hypot(x, y) < 6) return;
        this.seen = [];
        const way = side(x, y);
        this.ways = turns(way, this.way) ? [way] : way !== this.way ? [across(x, y)] : [];   // liegt der Zeiger hinter ihm, wendet er
      },
      step(dt, hand, pen) {
        this.clock += dt;
        this.steer(hand, dt);
        this.wait -= dt;
        if (this.wait > 0 || this.done || this.from && !this.from.used) return;   // so lange ein Finger überlegt, wartet auch der Brief
        this.wait += long;
        const [head] = this.body, goal = this.goals[this.eaten], far = ({ x, y }) => Math.hypot(this.goals[Math.min(1, this.eaten)].x - x, this.goals[Math.min(1, this.eaten)].y - y);
        if (goal && head.x === goal.x && head.y === goal.y) { this.eaten++; this.grow = 1; noise.crunch(1, 3); noise.star(this.eaten - 1); pen.burst(...spot(goal), GOLD, 16); }
        if (this.eaten === 2) { this.done = this.clock; return; }
        this.way = this.ways.shift() || this.way;
        if (wall(next(head, this.way))) this.way = [1, 3].map(k => ROUND[(ROUND.indexOf(this.way) + k) % 4]).filter(way => !wall(next(head, way))).sort((a, b) => far(next(head, b)) - far(next(head, a)))[0];   // an der Wand biegt er von selbst ab, aber nicht zur Adresse hin
        this.body.unshift(next(head, this.way));
        if (this.grow) this.grow--; else this.body.pop();
      },
      get over() { return this.done > 0 && this.clock > this.done + .6; },
      get score() { return this.eaten / 2; },
      draw(pen) {
        for (let y = 0; y < 6; y++) for (let x = y % 2; x < 7; x += 2) pen.box(11 + x * cell, 12 + y * cell, cell, cell, "#aecf7c", { thick: 0, round: 0 });
        pen.box(50, 44.5, 91, 78, "", { round: 2, line: "#7f9c52", thick: 2.4 });
        const goal = this.goals[this.eaten], z = this.done ? 1 : 1 - clamp(this.wait / long), { body } = this;
        if (goal) { const [x, y] = spot(goal), big = 5.6 + Math.sin(this.clock * 10) * .5; pen.dot(x, y, big, GOLD); pen.words("@", x, y - .3, 9, { loud: false }); }
        const links = body.slice(0, -1).map((one, i) => { const [a, b] = spot(body[i + 1]), [c, d] = spot(one); return [a + (c - a) * z, b + (d - b) * z]; });
        pen.line(links, 4.6);
        pen.line(links, 2.2, STEEL);
        for (let i = links.length - 1; i >= 0; i--) pen.art(MAIL, ...links[i], i ? 13.5 : 19);
        for (let i = 0; i < 2; i++) { pen.dot(43 + i * 14, 89, 3.6, i < this.eaten ? GREEN : WHITE, { thick: 1.1 }); pen.words("@", 43 + i * 14, 88.8, 5.6, { loud: false, color: i < this.eaten ? WHITE : INK }); }
        if (!this.done) return;
        const [x] = links.at(-1);
        pen.shape([[x - 3, links.at(-1)[1] + 4], [clamp(x, 14, 82) - 4, 81], [clamp(x, 14, 82) + 6, 81]], WHITE, { thick: 1.2 });   // steht auf dem letzten Umschlag
        pen.box(50, 86, 90, 12, WHITE, { round: 2 });
        pen.words(t("Schicke dies an 10 Dosen."), 50, 86.4, 7.4, { most: 84, color: RED, loud: false });
      },
    };
  } },
  ticks: { order: t("Werbung abwählen!"), wall: "#a5e3c4", how: "cross pick", miss: t("Die Werbung bleibt an."), start: random => {
    // Alles ist schon angekreuzt, eins davon doppelt verneint. Nur wer in Ruhe gelassen werden will, bleibt stehen.
    const spam = mixed(random, [t("Newsletter"), t("Partnerangebote"), t("Werbeanrufe")]), twice = random() < .5, rows = mixed(random, twice ? [[spam[0]], [t("Nicht keine Post")], [t("Keine Werbung"), true]] : [[spam[0]], [spam[1]], [t("Nicht keine Ruhe"), true]]);
    return {
      spots: rows.map(([text, keep = false], i) => ({ x: 50, y: 32 + i * 16, text, keep, ticked: true, flip: 0 })), on: rows.findIndex(([, keep]) => keep), wrong: 0, sore: 0, clock: 0, fourth: 0, still: 0,
      step(dt, hand, pen) {
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 4);
        for (const spot of this.spots) spot.flip = Math.max(0, spot.flip - dt * 6);
        const spot = this.spots[pick(this, hand, 45, 8)];
        if (spot) {
          spot.ticked = !spot.ticked;
          spot.flip = 1;
          if (spot.ticked === spot.keep) { noise.key(); noise.star(0); pen.burst(17, spot.y, GREEN, 8); } else { this.wrong++; this.sore = 1; noise.refuse(); }
        }
        if (this.fine && !this.fourth) { this.fourth = this.clock; this.spots.push({ x: 50, y: 80, text: t("Doch lieber alles"), keep: false, ticked: true, flip: 1 }); noise.alarm(); pen.burst(50, 80, GOLD, 14); return; }
        this.still = this.fourth && this.fine ? this.still + dt : 0;
      },
      get fine() { return this.spots.every(({ ticked, keep }) => ticked === keep); },
      get over() { return this.still > .2; },
      get score() { return !this.fourth ? 0 : this.fine ? clamp(1 - this.wrong * .2) : .6; },
      draw(pen, hand) {
        const shy = Math.sin(this.sore * 25) * this.sore * 2;
        pen.box(50 + shy, 48, 92, 84, WHITE);
        pen.box(50 + shy, 14, 92, 16, BLUE);
        pen.words(t("Fast fertig!"), 50 + shy, 14.6, 9, { color: WHITE, most: 80 });
        this.spots.forEach(({ x, y, text, ticked, flip }, i) => {
          const late = i > 2, size = late ? 1 + clamp(1 - (this.clock - this.fourth) * 5) * .3 : 1;
          if (!hand.mouse && i === this.on) pen.frame(x + shy, y, 86, 14);
          pen.box(x + shy, y, 84 * size, 12.5 * size, late ? "#ffe9a8" : "#e3f1fb", { round: 2, thick: .9 });
          pen.box(17 + shy, y, 9, 9, WHITE, { round: 1.6 });
          if (ticked) pen.yes(17.4 + shy, y - .6 - flip * 2, 9 + flip * 3, late ? RED : BLUE);
          pen.words(text, 56 + shy, y + .4, 8, { most: 62, loud: false });
        });
      },
    };
  } },
  filter: { order: t("Filter scharf stellen!"), wall: "#ffd9df", how: "sides", touch: "drag", miss: t("Filter unscharf."), start: (random, pace) => {
    const want = (random() < .5 ? -1 : 1) * (30 + random() * 30), off = at => Math.abs(at - want), tip = (turn, long) => [50 + Math.sin(turn / 360 * TURN) * long, 66 - Math.cos(turn / 360 * TURN) * long];
    return {
      at: Math.sign(want) * -115, x: tip(Math.sign(want) * -115, 30)[0], y: tip(-115, 30)[1], want, off, still: 0, near: 0, clock: 0, sent: 0, mails: [36, 14].map((x, i) => ({ x, y: 11, spam: !i, state: "" })),
      step(dt, hand, pen) {
        const before = this.at, x = hand.x - 50, y = hand.y - 66, was = this.clock;
        this.clock += dt;
        if (hand.mouse) { if (Math.hypot(x, y) > 9) this.at += clamp(clamp(Math.atan2(x, -y) / TURN * 360, -120, 120) - this.at, -520 * dt, 520 * dt); } else this.at += held(hand) * 165 * dt;
        this.at = clamp(this.at, -120, 120);
        if (Math.floor(this.at / 15) !== Math.floor(before / 15)) noise.key();
        this.still = off(this.at) < 9 ? this.still + dt : 0;
        this.near = off(this.at) < 22 ? this.near + dt : 0;
        if (Math.floor(this.clock / .3) > Math.floor(was / .3)) this.mails.push({ x: -8, y: 11, spam: this.sent++ % 2 === 0, state: "" });
        for (const mail of this.mails) {
          if (mail.state === "out") { mail.y += 90 * dt; continue; }
          mail.x += 74 * dt;
          if (mail.state || mail.x < 44) continue;
          const fine = off(this.at) < 11;
          mail.state = fine ? mail.spam ? "out" : "in" : this.at < want ? "in" : "out";
          if (mail.state === "out") pen.burst(47, 12, mail.spam ? PINK : "#a5e3c4", mail.spam ? 5 : 12);
        }
        if (this.over) { noise.land(); noise.star(2); pen.burst(...tip(want, 27), GOLD, 26); }
      },
      get over() { return this.still > .55 - (pace - 1) * .2; },
      get score() { return this.still > .1 ? 1 : this.near > .12 ? .5 : 0; },
      draw(pen) {
        const arc = (from, to, wide, color) => pen.dot(50, 66, 27, "", { line: color, thick: wide, from: (from - 90) / 360 * TURN, to: (to - 90) / 360 * TURN }), fine = off(this.at) < 9;
        // Oben läuft die Post durch: links herum kommt alles an, rechts herum nicht einmal Omas Brief
        pen.box(50, 20.5, 110, 4, "#7d4452", { round: 0, thick: 1.2 });
        for (const { x, y, spam, state } of this.mails) if (x < 110 && y < 40) pen.art(spam ? MAIL : LETTER, x, y, 16, { turn: state === "out" ? (y - 11) * .08 : 0, see: state === "out" ? clamp(1 - (y - 11) / 26) : 1 });
        pen.box(50, 12, 7, 21, fine ? GREEN : STEEL, { round: 2 });
        for (let i = 0; i < 4; i++) pen.dot(50, 5.4 + i * 4.4, 1, INK, { thick: 0 });
        arc(-120, 120, 12.5, INK);
        arc(-120, want, 9.5, PINK);
        arc(want, 120, 9.5, "#a9b7c0");
        arc(want - 11, want + 11, 9.5, fine ? "#7ed957" : GREEN);
        pen.dot(50, 66, 17, fine ? "#e2fbe9" : WHITE, { thick: 2 });
        pen.line([[50, 66], tip(this.at, 24)], 5.6);
        pen.line([[50, 66], tip(this.at, 23.5)], 3, fine ? GREEN : RED);
        pen.dot(50, 66, 5, GOLD);
        const [x, y] = tip(want, 39);
        pen.box(clamp(x, 18, 82), y + 1, 32, 10, WHITE, { round: 5, thick: 1.2 });
        pen.words(t("nur Oma"), clamp(x, 18, 82), y + 1.4, 7, { most: 27, color: "#1d7a47", loud: false });
        pen.words(t("alles durch"), 21, 89, 7, { most: 36, loud: false });
        pen.words(t("alles weg"), 79, 89, 7, { most: 36, loud: false });
      },
    };
  } },
  ten: { order: t("Genau zehn Klicks!"), wall: "#ffd86b", how: "tap", miss: t("Das waren nicht zehn."), start: () => ({
    left: 10, push: 0, rest: 0, clock: 0,
    step(dt, hand, pen) {
      this.clock += dt;
      this.rest += dt;
      this.push = Math.max(0, this.push - dt * 7);
      if (!pressed(hand)) return;
      this.left--;
      this.push = 1;
      this.rest = 0;
      if (this.left > 0) { noise.key(); noise.tick(); } else if (this.left) { noise.cash(); noise.refuse(); pen.burst(50, 64, RED, 34); } else { noise.star(2); pen.burst(50, 24, GOLD, 24); }
    },
    get over() { return this.left < 0 || !this.left && this.rest > .5; },
    get score() { return this.left < 0 ? 0 : !this.left ? 1 : this.left < 4 ? .6 : 0; },
    draw(pen) {
      const { left } = this, last = left < 2, x = 50 + (left === 1 ? Math.sin(this.clock * 40) * 1.6 : 0), y = 65 + this.push * 4, big = left ? 1 : 1 + Math.sin(this.clock * 13) * .03;
      pen.words(t("Klicks bis zum Gewinn"), 50, 9, 7.5, { most: 88, loud: false });
      pen.box(50, 28, 46, 28, "#1e2233", { round: 4 });
      pen.words(String(Math.max(0, left)), 50, 29, 27, { color: left > 0 ? GOLD : left ? "#ff5d73" : "#7ed957" });
      pen.box(x, 71, 80, 36, "#24508f", { round: 9 });
      pen.box(x, y, 80 * big, 35 * big, left < 0 ? RED : last ? PINK : BLUE, { round: 9 });
      pen.box(x, y - 12, 68, 2.4, "rgb(255 255 255 / .35)", { thick: 0 });
      if (left > 1) { pen.words(t("KLICK!"), x, y + 1, 17, { color: WHITE, most: 66 }); return; }
      for (const side of [-1, 1]) { pen.dot(x + side * 9, y - 7, 5.4, WHITE, { thick: 1.2 }); pen.dot(x + side * 9 + Math.sin(this.clock * 5), y - 8, 2.4, INK, { thick: 0 }); }   // jetzt wird der Knopf persönlich
      pen.words(left < 0 ? t("Danke für dein Abo!") : left ? t("Nur noch einer!") : t("Einer geht noch!"), x, y + 7, 9.5, { color: left < 0 ? WHITE : INK, most: 70 });
    },
  }) },
  gull: { order: t("Möwe sitzt? Feuer!"), wall: "#a9d8ff", how: "tap", miss: t("Die Möwe ist weg."), start: (random, pace) => {
    const k = Math.sqrt(pace), some = (from, to) => from + random() * (to - from), seat = [50, 34.5], land = [.2 / k, ...seat], plan = [[some(.3, .45) / k, 72, 14]];
    for (let i = 1 + Math.floor(random() * 2); i; i--) plan.push([some(.2, .28) / k, some(50, 55), 25], [some(.24, .4) / k, some(66, 84), some(11, 18)]);   // sie tut nur so
    return {
      x: 104, y: 4, from: [104, 4], plan: [...plan, land], at: 0, age: 0, sat: 0, scared: 0, sore: 0, hit: 0, good: 0, clock: 0,
      get sits() { return this.at >= this.plan.length && !this.gone; },
      get gone() { return this.sat > .95 / k; },
      step(dt, hand, pen) {
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 2);
        if (this.hit) { this.hit += dt; return; }
        const goal = this.plan[this.at];
        if (goal) {
          const [long, x, y] = goal, [a, b] = this.from;
          this.age += dt;
          const z = clamp(this.age / long), soft = z * z * (3 - 2 * z);
          this.x = a + (x - a) * soft;
          this.y = b + (y - b) * soft;
          if (z === 1) { this.at++; this.age = 0; this.from = [x, y]; if (this.sits) noise.land(); }
        } else { this.sat += dt; if (this.gone) { this.x += 90 * dt; this.y -= 60 * dt; } }
        if (!pressed(hand)) return;
        if (this.sits) { this.good = this.sat < .5 / k ? 1 : .6; this.hit = .001; noise.boom(.8); pen.burst(62, 46, WHITE, 30); return; }
        this.scared++;   // im Anflug verscheucht man sie nur, und sie kommt noch einmal
        this.sore = 1;
        this.sat = this.at = this.age = 0;
        this.from = [this.x, this.y];
        this.plan = [[.32, 88, 10], [.34 / k, 64, 18], land];
        noise.swap();
        noise.refuse();
      },
      get over() { return this.hit > .75 || this.sat > 1.2 / k; },
      get score() { return this.hit ? clamp(this.good - this.scared * .4) : 0; },
      draw(pen) {
        const { hit, sits, clock } = this, z = hit / .75, x = hit ? 58 + z * 52 : this.x, y = hit ? 40 - z * 62 + z * z * 24 : this.y;
        pen.dot(16, 14, 8, "#ffe9a8", { thick: 1.2 });
        for (const [row, color] of [[0, "#6fb4ea"], [1, "#4590cf"]]) { for (let i = 0; i < 12; i++) pen.dot(i * 10 + Math.sin(clock * 2 + row * 2) * 4, 76 + row * 9, 5.4, color, { thick: 0, from: Math.PI, to: TURN }); pen.box(50, 86 + row * 9, 104, 20, color, { thick: 0, round: 0 }); }
        pen.box(18, 88, 50, 18, "#c98a5e", { round: 3 });
        const kick = hit ? clamp(1 - hit * 5) * 5 : 0, [bx, by] = [20 - kick, 72 + kick * .6];
        pen.line([[bx, by], [58 - kick, 47 + kick * .6]], 19);
        pen.line([[bx, by], [58 - kick, 47 + kick * .6]], 15.6, "#4a4f66");
        pen.line([[bx + 3, by - 6], [54 - kick, 39.6 + kick * .6]], 1.8, "#7d85a6");
        pen.dot(58 - kick, 47 + kick * .6, 7, INK, { thick: 0 });
        pen.dot(20, 78, 11, "#a8623a");
        for (let i = 0; i < 3; i++) pen.line([[20 + Math.cos(i * TURN / 6) * 8, 78 + Math.sin(i * TURN / 6) * 8], [20 - Math.cos(i * TURN / 6) * 8, 78 - Math.sin(i * TURN / 6) * 8]], 1.6);
        if (hit) pen.art(MEAT, x, y + 11, 20, { turn: hit * 9 });
        // Sitzt sie, sind die Flügel angelegt und die Füße auf dem Rohr
        const beat = Math.sin(clock * 26) * 9, wings = side => pen.shape([[x - 4 + side * 2, y + 1], [x - 7 + side * 11, y - 7 - beat * .7], [x - 14 + side * 32, y - 13 - beat * 1.5], [x + 2 + side * 15, y - 4 - beat * .6], [x + 6 + side * 3, y + 2]], side ? "#c3cfd6" : "#9fb0bc", { thick: 1.3 });   // die eine nach vorn, die andere nach hinten
        if (!sits || hit) wings(0);
        if (sits && !hit) for (const leg of [0, 5]) pen.line([[x + leg - 1, y + 7], [x + leg - 1, y + 12.5]], 2, "#f0913a");
        pen.art(sits && !hit ? SITTING : GULL, x, y, 30, { turn: hit ? -.2 : sits ? 0 : Math.sin(clock * 12) * .06 });
        if (!sits || hit) wings(1);
        if (this.sore) pen.words(t("Kreisch!"), clamp(x - 12, 22, 74), y + 21, 10, { color: RED, edge: WHITE, most: 38, turn: -.1 });
        if (!hit) { pen.box(x - 15, y + 4 + Math.sin(clock * 9) * .6, 8, 10, GOLD, { thick: 1.2, round: .6, turn: .15 }); pen.line([[x - 17, y + 3], [x - 13.4, y + 3.6]], 1, RED); pen.line([[x - 17.4, y + 6], [x - 14, y + 6.6]], 1, RED); return; }
        const big = clamp(.3 + z * 1.4);   // das Flugblatt segelt aufs Wasser
        pen.box(50 + z * 16, 34 + z * 46, 64 * big, 15 * big, GOLD, { round: 1.5, turn: Math.sin(z * 9) * .16 * (1.1 - z) });
        if (big > .6) pen.words(t("Sie haben gewonnen."), 50 + z * 16, 34.4 + z * 46, 8 * big, { color: RED, most: 58 * big, turn: Math.sin(z * 9) * .16 * (1.1 - z) });
      },
    };
  } },
};
