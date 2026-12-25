// Zehn Minispiele rund um Post und Netz. micro.js lädt sie, wenn eins davon an die Reihe kommt, und erklärt, wie sie gebaut sind.

import { INK, MAIL } from "./art.js";
import { t } from "./core.js";
import { BLUE, BUG, GOLD, GREEN, LETTER, PARCEL, PINK, RED, ROUND, STEEL, TIN, TURN, WAYS, WHITE, clamp, mixed, pick, pressed, roam, steer, toward } from "./micro.js";
import * as noise from "./noise.js";

const some = (random, list) => list[Math.floor(random() * list.length)];

export const GAMES = {
  captcha: { order: t("Alle Dosen!"), wall: "#a9d8ff", how: "cross pick", start: random => {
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
  caps: { order: t("Bei Großen halten!"), wall: "#ffd86b", how: "hold", start: (random, pace) => {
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
  scan: { order: t("Dranbleiben!"), wall: "#23384a", how: "cross", start: (random, pace) => {
    let one, two;
    do { one = random() * TURN; two = random() * TURN; } while (Math.hypot(Math.cos(one) * 32, Math.sin(two) * 26) < 24);   // nicht gleich unter der Lupe
    const way = random() < .5 ? -1 : 1, place = clock => ({ x: 50 + Math.cos(one + way * 1.4 * pace * clock) * 32, y: 46 + Math.sin(two + 1.9 * pace * clock) * 26 });
    return {
      x: 50, y: 46, seen: 0, clock: 0, bug: place(0), hot: false,
      step(dt, hand, pen) {
        const before = this.seen;
        this.clock += dt;
        this.bug = place(this.clock);
        roam(this, hand, dt, 105);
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
  usb: { order: t("Stecker drehen!"), wall: "#d9c8ff", how: "tap", start: (random, pace) => {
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
  cables: { order: t("Welches Kabel?"), wall: "#ffc9a3", how: "cross pick", start: random => {
    const rows = [0, 1, 2, 3, 4], ways = [rows, mixed(random, rows), mixed(random, rows)], from = Math.floor(random() * 5), right = ways[2][from], high = row => 14 + row * 17;
    return {
      spots: rows.map(row => ({ x: 88, y: high(row) })), on: (right + 1 + Math.floor(random() * 4)) % 5, right, took: -1,
      step(dt, hand, pen) {
        const at = pick(this, hand, 14, 8.6);
        if (at < 0) return;
        this.took = at;
        if (at === right) { noise.star(2); pen.burst(88, high(at), GOLD, 24); } else noise.refuse();
      },
      get over() { return this.took >= 0; },
      get score() { return this.took === right ? 1 : 0; },
      draw(pen, hand) {
        const { ctx } = pen;
        for (const cable of [...rows].sort((a, b) => ways[1][a] - ways[1][b])) for (const [wide, color] of [[7, INK], [4, this.over && cable === from ? GOLD : BLUE], [1, "rgb(255 255 255 / .6)"]]) {
          ctx.beginPath();
          ctx.moveTo(12, high(cable));
          for (const i of [1, 2]) { const x = 12 + i * 37, last = high(ways[i - 1][cable]), next = high(ways[i][cable]); ctx.bezierCurveTo(x - 17, last, x - 20, next, x, next); }
          ctx.strokeStyle = color;
          ctx.lineWidth = wide;
          ctx.stroke();
        }
        for (const row of rows) { pen.box(9, high(row), 13, 13, row === from ? RED : "#c9d4da"); if (row === from) pen.dot(9, high(row), 3.4, GOLD, { thick: 1.2 }); }
        this.spots.forEach(({ x, y }, row) => {
          if (!hand.mouse && row === this.on) pen.frame(x, y, 16);
          pen.box(x, y, 14, 14, this.took === row ? row === right ? "#a5e3c4" : PINK : WHITE);
          pen.dot(x - 3, y, 1.6, INK, { thick: 0 });
          pen.dot(x + 3, y, 1.6, INK, { thick: 0 });
        });
      },
    };
  } },
  tear: { order: t("Aufreißen!"), wall: "#b8f0ee", how: "cross", start: (random, pace) => {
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
          this.off = Math.abs(this.y - line(this.p)) > 7;
          if (hand.keys.has("right") && !this.off) this.p += 47 * dt;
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
  mixer: { order: t("Regler einstellen!"), wall: "#8fb8ff", how: "cross", start: random => ({
    bars: [24, 50, 76].map(x => { const want = 28 + random() * 44; let y; do y = 26 + random() * 48; while (Math.abs(y - want) < 16); return { x, y, want }; }), on: 1, still: 0,
    step(dt, hand, pen) {
      const before = this.fine;
      for (const key of hand.hits) if (key === "left" || key === "right") { this.on = clamp(this.on + (key === "left" ? -1 : 1), 0, 2); noise.tick(); }
      if (hand.mouse) {
        const near = this.bars.findIndex(({ x }) => Math.abs(x - hand.x) < 13);
        if (hand.down && near >= 0) { this.on = near; const bar = this.bars[near]; bar.y = clamp(bar.y + clamp(hand.y - bar.y, -320 * dt, 320 * dt), 24, 76); }
      } else { const bar = this.bars[this.on]; bar.y = clamp(bar.y + ((hand.keys.has("down") ? 1 : 0) - (hand.keys.has("up") ? 1 : 0)) * 85 * dt, 24, 76); }
      if (this.fine > before) { noise.star(this.fine - 1); pen.burst(this.bars[this.on].x, this.bars[this.on].y, GREEN, 8); }
      this.still = this.fine === 3 ? this.still + dt : 0;
    },
    get fine() { return this.bars.filter(({ y, want }) => Math.abs(y - want) < 5).length; },
    get over() { return this.still > .15; },
    get score() { return this.fine / 3; },
    draw(pen, hand) {
      pen.box(50, 50, 90, 78, "#3a3f58", { round: 6 });
      this.bars.forEach(({ x, y, want }, i) => {
        const fine = Math.abs(y - want) < 5;
        if (!hand.mouse && i === this.on) pen.frame(x, 50, 23, 70);
        pen.box(x, 50, 5, 58, "#1e2233", { thick: 1 });
        pen.box(x, want, 19, 11, fine ? GREEN : "", { line: fine ? INK : "#7ed957", thick: 1.6 });
        pen.box(x, y, 15, 7.5, fine ? WHITE : [GOLD, PINK, "#8ccbf5"][i], { round: 2 });
        pen.line([[x - 5, y], [x + 5, y]], 1.2);
      });
    },
  }) },
  echo: { order: t("Nachmachen!"), wall: "#d5c6ff", how: "cross", start: (random, pace) => {
    const code = [], long = .36 / Math.sqrt(pace);
    while (code.length < 3) { const way = some(random, ROUND); if (way !== code.at(-1)) code.push(way); }
    return {
      code, clock: 0, done: 0, wrong: 0, flash: 0, last: "",
      get shown() { const at = Math.floor((this.clock - .2) / long); return this.clock < .2 ? -1 : at; },
      get ready() { return this.shown > 2; },
      step(dt, hand, pen) {
        const before = this.shown;
        this.clock += dt;
        this.flash = Math.max(0, this.flash - dt * 4);
        if (this.shown > before && this.shown < 3) noise.star(ROUND.indexOf(code[this.shown]));
        if (!this.ready || this.over) return;
        for (const way of hand.tap ? [toward(hand.tap.x, hand.tap.y)] : hand.hits) {
          this.last = way;
          this.flash = 1;
          if (way === code[this.done]) { this.done++; noise.star(ROUND.indexOf(way)); pen.burst(50 + WAYS[way][0] * 28, 48 + WAYS[way][1] * 28, WHITE, 8); } else { this.wrong++; noise.refuse(); }
          if (this.over) break;
        }
      },
      get over() { return this.done === 3 || this.wrong > 1; },
      get score() { return clamp(this.done / 3 - this.wrong * .4); },
      draw(pen) {
        ROUND.forEach((way, i) => {
          const lit = this.ready ? this.flash > .3 && this.last === way : code[this.shown] === way && (this.clock - .2) % long < long * .8, x = 50 + WAYS[way][0] * 28, y = 48 + WAYS[way][1] * 28, size = lit ? 30 : 25;
          pen.box(x, y + 1.5, size, size, INK, { round: 8 });
          pen.box(x, y, size, size, lit ? WHITE : [RED, BLUE, GREEN, GOLD][i], { round: 8, thick: lit ? 2.4 : 1.5 });
          pen.arrow(way, x, y, lit ? 19 : 14, lit ? [RED, BLUE, GREEN, "#d49a00"][i] : "rgb(59 10 24 / .55)");
        });
        for (let i = 0; i < 3; i++) pen.dot(43 + i * 7, 48, 2.6, i < this.done ? GREEN : this.ready ? WHITE : i <= this.shown ? GOLD : "#b7a6e6", { thick: 1.1 });
      },
    };
  } },
  pong: { order: t("Zurückschlagen!"), wall: "#2b3350", how: "sides", start: (random, pace) => {
    const fast = 82 * Math.sqrt(pace), fold = x => { const span = ((x - 6) % 176 + 176) % 176; return 6 + (span > 88 ? 176 - span : span); };
    let x, dx;
    do { x = 25 + random() * 50; dx = (random() < .5 ? -1 : 1) * (22 + random() * 26); } while (Math.abs(fold(x + dx * 62 / fast) - 50) < 21);   // wer nur dasteht, trifft nicht
    return {
      x: 50, ball: { x, y: 20, dx, dy: fast }, hits: 0, lost: false, clock: 0, shout: 0,
      step(dt, hand, pen) {
        const { ball } = this;
        this.clock += dt;
        this.shout = Math.max(0, this.shout - dt * 2);
        this.x = steer(this.x, hand, dt, 125);
        ball.x += ball.dx * dt;
        ball.y += ball.dy * dt;
        if (ball.x < 6 || ball.x > 94) { ball.dx *= -1; ball.x = clamp(ball.x, 6, 94); noise.tick(); }
        if (ball.y < 13) { ball.dy = fast; ball.y = 13; noise.land(); this.shout = 1; }
        if (ball.dy > 0 && ball.y > 82 && ball.y < 88 && Math.abs(ball.x - this.x) < 15) {
          this.hits++;
          this.shout = 1;
          ball.dy = -fast;
          ball.dx = clamp((ball.x - this.x) * 2.5 + ball.dx * .4, -46, 46);
          noise.star(this.hits - 1);
          pen.burst(ball.x, 82, GOLD, 14);
        }
        if (ball.y > 98) { this.lost = true; noise.refuse(); }
      },
      get over() { return this.lost || this.hits === 2; },
      get score() { return this.hits / 2; },
      draw(pen) {
        const { ball } = this;
        for (let i = 0; i < 9; i++) pen.box(8 + i * 10.5, 47, 5, 1.6, "#5b678f", { thick: 0, round: 0 });
        if (this.shout) pen.words(ball.dy < 0 ? "PING" : "PONG", 50, 36, 20, { color: `rgb(255 255 255 / ${this.shout * .5})` });
        pen.box(50, 7, 100, 5, STEEL, { round: 0 });
        pen.box(this.x, 87, 27, 6, WHITE, { round: 2 });
        for (let i = 3; i; i--) pen.box(ball.x - ball.dx * i * .02, ball.y - ball.dy * i * .02, 6, 6, `rgb(255 210 31 / ${.4 - i * .1})`, { thick: 0, round: 1 });
        pen.box(ball.x, ball.y, 8, 8, GOLD, { round: 1.5 });
      },
    };
  } },
  bits: { order: t("Bits kippen!"), wall: "#a5e3c4", how: "sides pick", start: random => {
    const want = 1 + Math.floor(random() * 7), wrong = some(random, [3, 5, 6, 7]);   // mindestens zwei sind zu kippen
    return {
      want, spots: [4, 2, 1].map((worth, i) => ({ x: 24 + i * 26, y: 62, worth, one: Boolean((want ^ wrong) & worth), flip: 0 })), on: 1, still: 0,
      step(dt, hand, pen) {
        for (const spot of this.spots) spot.flip = Math.max(0, spot.flip - dt * 6);
        const spot = this.spots[pick(this, hand, 13, 22)];
        if (spot) { spot.one = !spot.one; spot.flip = 1; noise.key(); if (this.sum === want) { noise.star(1); pen.burst(50, 20, GOLD, 16); } }
        this.still = this.sum === want ? this.still + dt : 0;
      },
      get sum() { return this.spots.reduce((sum, { worth, one }) => sum + (one ? worth : 0), 0); },
      get over() { return this.still > .45; },
      get score() { return this.sum === want ? 1 : 0; },
      draw(pen, hand) {
        const fine = this.sum === want;
        pen.box(50, 20, 72, 22, WHITE, { round: 6 });
        pen.words(String(this.sum), 28, 20.5, 16, { color: fine ? GREEN : "#8fa3ad" });
        pen.words(fine ? "=" : "≠", 50, 20, 14, { loud: false });
        pen.words(String(want), 72, 20.5, 18, { color: RED });
        this.spots.forEach(({ x, y, worth, one, flip }, i) => {
          if (!hand.mouse && i === this.on) pen.frame(x, y, 24, 36);
          pen.words(String(worth), x, 39, 8, { loud: false });
          pen.box(x, y + 1.5, 22, 34, INK, { round: 5 });
          pen.box(x, y, 22, 34 * (1 - flip * .5), one ? GOLD : "#5d7f91", { round: 5 });
          pen.words(one ? "1" : "0", x, y + .5, 22 * (1 - flip * .5), { color: one ? INK : WHITE });
        });
      },
    };
  } },
};
