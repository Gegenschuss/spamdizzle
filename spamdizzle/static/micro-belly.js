// Zehn Minispiele aus Küche und Bauch. micro.js lädt sie, wenn eins davon an die Reihe kommt, und erklärt, wie sie gebaut sind.

import { ART, INK, MAIL } from "./art.js";
import { t } from "./core.js";
import { BLUE, BUG, GOLD, GREEN, LETTER, MEAT, PARCEL, PINK, RED, STEEL, TIN, TURN, WAYS, WHITE, clamp, mixed, pick, pressed, steer } from "./micro.js";
import * as noise from "./noise.js";

const SLY = [...LETTER, ["M17 44L40 56M83 44L60 56", "", INK, 8], ["M27 64h.1M73 64h.1", "", RED, 12]];   // Omas Brief, aber mit diesen Augenbrauen
const WINDOWS = [9, 26, 43], LOW = 64;   // Bullaugen im Darm; so weit unten ist ein Keks abgelehnt
const PILLS = [[RED, WHITE], [BLUE, WHITE], [GOLD, "#ff8a3c"], [GREEN, WHITE]];

/** Eine Kapsel aus zwei Farben */
function pill(pen, x, y, turn, [one, two]) {
  const dx = Math.cos(turn) * 2.6, dy = Math.sin(turn) * 2.6;
  pen.box(x, y, 14, 7.4, two, { round: 4, turn });
  pen.box(x - dx * 1.2, y - dy * 1.2, 7.4, 7.4, one, { round: 3.7, turn });
  pen.line([[x + dx - dy * .5, y + dy + dx * -.5], [x + dx * 1.7 - dy * .5, y + dy * 1.7 + dx * -.5]], 1, "rgb(255 255 255 / .8)");
}

export const GAMES = {
  pills: { order: t("Pillen zählen!"), wall: "#c9f0ea", how: "sides pick", miss: t("Verzählt."), start: (random, pace) => {
    const many = 4 + Math.floor(random() * 5), first = many - Math.floor(random() * 4), places = mixed(random, Array.from({ length: 12 }, (_, i) => ({ x: 24 + i % 4 * 17.5, y: 19 + Math.floor(i / 4) * 14 }))).slice(0, many);
    return {
      many, pills: places.map(({ x, y }) => ({ x: x + random() * 5 - 2.5, y: y + random() * 3 - 1.5, turn: random() * TURN, look: PILLS[Math.floor(random() * 4)] })), clock: 0, shut: 1.5 / Math.sqrt(pace), took: -1,
      spots: [0, 1, 2, 3].map(i => ({ x: 17 + i * 22, y: 83, value: first + i, gone: false })), on: (many - first + 1 + Math.floor(random() * 3)) % 4, tries: 0,
      step(dt, hand, pen) {
        const before = this.clock;
        this.clock += dt;
        if (before < this.shut && this.clock >= this.shut) noise.land();
        const at = pick(this, hand, 11, 12);
        if (at < 0) return;
        this.tries++;
        if (this.spots[at].value === many) { this.took = at; noise.star(2); pen.burst(this.spots[at].x, 83, GOLD, 24); } else { this.spots[at].gone = true; noise.refuse(); }
      },
      get over() { return this.took >= 0 || this.tries > 1; },
      get score() { return this.took < 0 ? 0 : this.tries > 1 ? .6 : 1; },
      draw(pen, hand) {
        pen.box(50, 35, 88, 52, "#8fb3c4", { round: 6 });
        pen.box(50, 35, 80, 45, WHITE, { round: 4 });
        for (const { x, y, turn, look } of this.pills) pill(pen, x, y, turn, look);
        const shut = this.over ? 0 : clamp((this.clock - this.shut) / .15);
        if (shut) { pen.box(50, 35 - 23 * (1 - shut), 82, 47 * shut, "#5d7f91", { round: 4 }); if (shut === 1) pen.words("?", 50, 36, 30, { color: WHITE }); }
        this.spots.forEach(({ x, y, value, gone }, i) => {
          if (!hand.mouse && i === this.on) pen.frame(x, y, 20);
          pen.box(x, y + 1.5, 18, 18, INK, { round: 5 });
          pen.box(x, y, 18, 18, gone ? PINK : i === this.took ? "#a5e3c4" : WHITE, { round: 5 });
          pen.words(String(value), x, y + .5, 14);
        });
      },
    };
  } },
  pipes: { order: t("Rohre verbinden!"), wall: "#ffc2b8", how: "cross pick", miss: t("Da tropft es noch."), start: random => {
    // Von links nach rechts durch die Mitte. Jedes Rohr kennt seine beiden Öffnungen, 0 oben, 1 rechts, 2 unten, 3 links.
    const [a, b] = mixed(random, [0, 1, 2]), down = b > a, path = [{ at: [0, a], ends: [3, 1] }, { at: [1, a], ends: [3, down ? 2 : 0] }, ...Math.abs(a - b) > 1 ? [{ at: [1, 1], ends: [0, 2] }] : [], { at: [1, b], ends: [down ? 0 : 2, 1] }, { at: [2, b], ends: [3, 1] }];
    const spots = path.map(({ at: [x, y], ends }) => ({ x: 26 + x * 24, y: 26 + y * 24, ends, straight: (ends[0] + ends[1]) % 2 === 0, turn: 0, shown: 0 })), bent = spots.filter(({ straight }) => !straight);
    for (const spot of bent) spot.shown = spot.turn = 2 + Math.floor(random() * 2);   // nur die Bögen sind verdreht: je ein oder zwei Handgriffe
    return {
      spots, a, b, on: 0, flow: 0, clock: 0, rests: Array.from({ length: 9 }, (_, i) => i).filter(i => !path.some(({ at: [x, y] }) => x + y * 3 === i)),
      fits: spot => spot.straight ? spot.turn % 2 === 0 : spot.turn % 4 === 0,
      step(dt, hand, pen) {
        this.clock += dt;
        for (const one of spots) one.shown += clamp(one.turn - one.shown, -10 * dt, 10 * dt);
        if (this.done) { if (!this.flow) { noise.rumble(); noise.star(2); } this.flow += dt * 4; pen.burst(26 + this.flow * 48, 50, "#7ed957", 1); return; }
        const spot = spots[pick(this, hand, 12)];
        if (!spot) return;
        spot.turn++;
        noise.land();
      },
      get done() { return spots.every(this.fits); },
      get over() { return this.flow > 1; },
      get score() { const loose = spots.filter(spot => !this.fits(spot)).length; return clamp(1 - loose / 2); },   // ein Bogen von zweien ist die halbe Miete
      draw(pen, hand) {
        const { ctx } = pen, tube = (points, wet) => { for (const [wide, color] of [[13, INK], [9.6, "#ffe1da"], [6, wet ? "#7ed957" : "#e88f86"]]) pen.line(points, wide, color); };
        for (const i of this.rests) pen.box(26 + i % 3 * 24, 26 + Math.floor(i / 3) * 24, 22, 22, "#f7a99d", { thick: 0, round: 4 });
        tube([[-4, 26 + a * 24], [12, 26 + a * 24]], this.done);
        tube([[88, 26 + b * 24], [104, 26 + b * 24]], this.done);
        spots.forEach((spot, i) => {
          if (!hand.mouse && i === this.on) pen.frame(spot.x, spot.y, 23);
          pen.box(spot.x, spot.y, 22.5, 22.5, this.fits(spot) ? "#fff0ec" : "#ffd0c8", { round: 4, thick: 1 });
          ctx.save();
          ctx.translate(spot.x, spot.y);
          ctx.rotate(spot.shown * TURN / 4);
          const out = spot.ends.map(end => [[0, -10], [10, 0], [0, 10], [-10, 0]][end]);
          for (const [wide, color] of [[11, INK], [8, "#ffe1da"], [5, this.done ? "#7ed957" : "#e88f86"]]) { ctx.beginPath(); ctx.moveTo(...out[0]); ctx.quadraticCurveTo(0, 0, ...out[1]); ctx.lineCap = "butt"; ctx.strokeStyle = color; ctx.lineWidth = wide; ctx.stroke(); }
          ctx.restore();
        });
        ctx.lineCap = "round";
        pen.arrow("right", 7, 26 + a * 24 - 11, 8, RED);
        pen.arrow("right", 93, 26 + b * 24 - 11, 8, RED);
      },
    };
  } },
  count: { order: t("Der Reihe nach!"), wall: "#ffe08a", how: "cross pick", miss: t("Falsche Reihenfolge."), start: random => {
    const places = mixed(random, [0, 1, 2, 3, 4, 5]).slice(0, 4);
    return {
      spots: places.map((at, i) => ({ x: 22 + at % 3 * 28 + random() * 4 - 2, y: (at < 3 ? 33 : 68) + random() * 6 - 3, digit: i + 1, eaten: false })), on: 0, next: 1, wrong: 0, sore: 0, clock: 0, first: Math.floor(random() * 3),
      step(dt, hand, pen) {
        if (!this.clock) this.on = 1 + this.first;   // der Rahmen steht nie gleich auf der Eins
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 4);
        const spot = this.spots[pick(this, hand, 14, 16)];
        if (!spot || spot.eaten) return;
        if (spot.digit === this.next) { spot.eaten = true; this.next++; noise.crunch(1, 2); noise.star(spot.digit - 1); pen.burst(spot.x, spot.y, PINK, 14); } else { this.wrong++; this.sore = 1; noise.refuse(); }
      },
      get over() { return this.next === 5; },
      get score() { return clamp((this.next - 1) / 4 - this.wrong * .25); },
      draw(pen, hand) {
        const shy = Math.sin(this.sore * 25) * this.sore * 2;
        pen.box(50, 50, 92, 80, "#c98a5e", { round: 8 });
        for (let i = 0; i < 5; i++) pen.line([[10, 22 + i * 14], [90, 24 + i * 14]], .8, "#b0744a");
        this.spots.forEach(({ x, y, digit, eaten }, i) => {
          if (!hand.mouse && i === this.on) pen.frame(x + shy, y, 27);
          if (eaten) { pen.dot(x, y + 3, 1, "#7a4a2a", { thick: 0 }); pen.dot(x - 5, y - 2, .8, "#7a4a2a", { thick: 0 }); pen.dot(x + 5, y - 1, .9, "#7a4a2a", { thick: 0 }); return; }
          const tint = [RED, BLUE, GREEN, "#9a63f0"][digit * 7 % 4];
          pen.box(x + shy, y + 2, 21, 21, tint, { round: 4 });
          pen.box(x + shy, y - 9.5, 23, 6, STEEL, { round: 2 });
          pen.box(x + shy, y + 3, 20, 13, WHITE, { round: 0, thick: 1 });
          pen.words("E" + digit, x + shy, y + 3.6, 12, { most: 18 });
        });
      },
    };
  } },
  toss: { order: t("In die Pfanne!"), wall: "#ffd1a8", how: "hold", miss: t("Neben die Pfanne."), start: (random, pace) => {
    const goal = 46 + random() * 38, land = power => 24 + power * 70;
    return {
      goal, land, power: 0, way: 1, fly: 0, thrown: 0, hit: false, close: false, tries: 0, clock: 0, charge: false,
      step(dt, hand, pen) {
        this.clock += dt;
        if (this.fly) {
          this.fly += dt / .42;
          if (this.fly < 1) return;
          const off = Math.abs(land(this.thrown) - goal);
          this.fly = 0;
          if (off < 9) { this.hit = true; noise.boom(.3); noise.star(2); pen.burst(goal, 72, GOLD, 30); } else { this.close ||= off < 16; noise.refuse(); pen.burst(land(this.thrown), 82, PINK, 16); }
          return;
        }
        if (hand.down) {
          if (!this.charge) { this.charge = true; this.power = 0; this.way = 1; }
          this.power += this.way * 1.05 * pace * dt;
          if (this.power > 1 || this.power < 0) { this.way *= -1; this.power = clamp(this.power); }
          return;
        }
        if (!this.charge) return;
        this.charge = false;
        this.thrown = this.power;
        this.tries++;
        this.fly = .001;
        noise.swap();
      },
      get over() { return this.hit || this.tries > 2 && !this.fly; },
      get score() { return this.hit ? 1 : this.close ? .5 : 0; },
      draw(pen) {
        pen.box(50, 94, 110, 18, "#a8623a");
        const arc = (to, z) => [16 + (to - 16) * z, 66 - Math.sin(z * Math.PI) * (22 + (to - 16) * .35) + z * 7];
        pen.line([[goal + 12, 79], [goal + 24, 74]], 6);
        pen.line([[goal + 12, 79], [goal + 24, 74]], 3, "#7d4452");
        pen.box(goal, 80, 27, 10, "#4a4f66", { round: 5 });
        pen.box(goal, 76.5, 27, 4, "#6a7090", { round: 2 });
        pen.shape([[goal - 4, 58], [goal + 4, 58], [goal, 66]], RED);
        if (this.charge) for (let i = 1; i < 10; i++) { const [x, y] = arc(land(this.power), i / 10); pen.dot(x, y, 1.5, WHITE, { thick: .8 }); }
        pen.line([[12, 82], [16, 70 + this.power * (this.charge ? 6 : 0)]], 6);
        pen.line([[12, 82], [16, 70 + this.power * (this.charge ? 6 : 0)]], 3, STEEL);
        if (this.fly) { const [x, y] = arc(land(this.thrown), this.fly); pen.art(MEAT, x, y, 18, { turn: this.fly * 7 }); } else if (this.hit) pen.art(MEAT, goal, 71, 18); else pen.art(MEAT, 16, 65 + (this.charge ? this.power * 6 : 0), 18, { high: this.charge ? 1 - this.power * .25 : 1 });
        pen.box(50, 13, 74, 10, WHITE, { round: 5 });
        pen.box(13 + 74 * (goal - 24) / 70, 13, 74 * 18 / 70, 10, "#a5e3c4", { round: 1, thick: 0 });
        pen.box(50, 13, 74, 10, "", { round: 5 });
        pen.box(13 + 74 * clamp(this.charge ? this.power : 0), 13, 3.4, 15, RED, { round: 1.5 });
      },
    };
  } },
  half: { order: t("Genau halbieren!"), wall: "#b8f0ee", how: "sides pick", miss: t("Nicht halb und halb."), start: (random, pace) => {
    const meats = [0, 1].map(() => { let mid, long; do { long = 34 + random() * 30; mid = 12 + long / 2 + random() * (76 - long); } while (Math.abs(mid - 50) < 9); return { mid, long, cut: null }; });
    return {
      x: 50, meats, at: 0, rest: 0, chop: 0, drift: (pace - 1) * 14,
      step(dt, hand, pen) {
        this.x = steer(this.x, hand, dt, 110);
        this.chop = Math.max(0, this.chop - dt * 5);
        if (this.rest > 0) { this.rest -= dt; if (this.rest <= 0) this.at++; return; }
        const meat = meats[this.at];
        if (!meat) return;
        meat.mid += (meat.mid < 50 ? 1 : -1) * this.drift * dt * .5;
        if (hand.tap) this.x = clamp(hand.tap.x, 9, 91);
        if (!pressed(hand)) return;
        meat.cut = this.x;
        this.chop = 1;
        this.rest = .28;
        const off = Math.abs(meat.cut - meat.mid);
        noise.land();
        if (off < 4.2) { noise.star(this.at); pen.burst(this.x, 58, GOLD, 18); } else noise.refuse();
      },
      worth: ({ mid, cut }) => cut === null ? 0 : Math.abs(cut - mid) < 4.2 ? 1 : Math.abs(cut - mid) < 9 ? .5 : 0,
      get over() { return this.at === 2; },
      get score() { return (this.worth(meats[0]) + this.worth(meats[1])) / 2; },
      draw(pen) {
        const { mid, long, cut } = meats[Math.min(this.at, 1)];
        pen.box(50, 70, 94, 38, "#e0a968", { round: 6 });
        pen.dot(88, 60, 2.4, "#8a5a30", { thick: 1 });
        const part = (from, to, shift) => {
          pen.box((from + to) / 2 + shift, 68, to - from, 19, "#d8405f", { round: 7 });
          pen.line([[from + 7 + shift, 63], [to - 7 + shift, 63]], 2.4, "#ffb0c0");
          for (let x = Math.ceil((from + 8) / 10) * 10; x < to - 5; x += 10) pen.line([[x + shift, 70], [x + 2.5 + shift, 74]], 1.6, "#8f1f3a");
        };
        if (cut === null || cut < mid - long / 2 + 3 || cut > mid + long / 2 - 3) part(mid - long / 2, mid + long / 2, 0); else { part(mid - long / 2, cut, -3); part(cut, mid + long / 2, 3); pen.words(Math.round((cut - mid + long / 2) / long * 100) + " %", 50, 83.5, 7, { loud: false }); }
        const y = 28 + this.chop * 22;
        pen.shape([[this.x - 1, y + 24], [this.x - 9, y + 16], [this.x - 9, y - 6], [this.x + 1, y - 6], [this.x + 1, y + 24]], STEEL);
        pen.box(this.x - 4, y - 14, 10, 17, "#7d4452", { round: 3 });
        for (let i = 0; !this.chop && i < 3; i++) pen.line([[this.x, y + 28 + i * 4], [this.x, y + 29.5 + i * 4]], .9, RED);
      },
    };
  } },
  pairs: { order: t("Paar merken!"), wall: "#d5c6ff", how: "cross pick", miss: t("Kein Paar gefunden."), start: (random, pace) => {
    const kinds = mixed(random, [MEAT, TIN, MAIL, PARCEL, BUG, LETTER, ART[1], ART[2], ART[4]]).slice(0, 5), cards = mixed(random, [...kinds, kinds[0]]), twins = cards.flatMap((card, i) => card === kinds[0] ? [i] : []);
    return {
      spots: cards.map((art, i) => ({ x: 22 + i % 3 * 28, y: i < 3 ? 31 : 69, art, open: 1, found: false })), twins, on: cards.findIndex((_, i) => !twins.includes(i)), wrong: 0, clock: 0, shut: .25 + 1.15 / Math.sqrt(pace), miss: -1,
      step(dt, hand, pen) {
        const before = this.clock;
        this.clock += dt;
        if (before < this.shut && this.clock >= this.shut) noise.shuffle();
        this.spots.forEach((spot, i) => { spot.open = clamp(spot.open + (this.clock < this.shut || spot.found || i === this.miss ? 8 : -8) * dt); });
        if (this.clock < this.shut) { hand = { ...hand, tap: null, act: false }; }
        const at = pick(this, hand, 14, 18), spot = this.spots[at];
        if (!spot || spot.found) return;
        if (twins.includes(at)) { spot.found = true; noise.star(this.found - 1); pen.burst(spot.x, spot.y, GOLD, 16); } else { this.wrong++; this.miss = at; noise.refuse(); }
      },
      get found() { return this.spots.filter(({ found }) => found).length; },
      get over() { return this.found === 2 || this.wrong > 1; },
      get score() { return clamp(this.found / 2 - this.wrong * .4); },
      draw(pen, hand) {
        this.spots.forEach(({ x, y, art, open, found }, i) => {
          const wide = 24 * Math.max(.08, Math.abs(open * 2 - 1));
          if (!hand.mouse && i === this.on) pen.frame(x, y, 27, 35);
          pen.box(x, y + 1.5, wide, 32, INK, { round: 4 });
          pen.box(x, y, wide, 32, open > .5 ? found ? "#e2fbe9" : i === this.miss ? "#ffd9df" : WHITE : RED, { round: 4 });
          if (open > .5) pen.art(art, x, y, 21, { wide: wide / 24 }); else { pen.box(x, y, wide * .72, 24, "", { line: "#ffb0c0", thick: 1.1, round: 2 }); pen.words("?", x, y + .5, 15 * wide / 24, { color: WHITE }); }
        });
      },
    };
  } },
  hatch: { order: t("Klappe auf!"), wall: "#ffd9c2", how: "tap", miss: t("Klappe zu."), start: (random, pace) => {
    const fast = (36 + random() * 14) * pace, goal = 63 + random() * 11, late = random() * clamp(2.15 * fast - goal - 4, 0, 40);
    return {
      roll: -4 - late, goal, fast, off: null, opened: 0, fall: 0, rung: 0, clock: 0,
      /** Um so viele Sekunden daneben: 1 fällt glatt hinein, .6 streift den Rand */
      get worth() { return this.off === null ? 0 : this.off < .13 ? 1 : this.off < .2 ? .6 : 0; },
      step(dt, hand, pen) {
        this.clock += dt;
        this.opened = Math.max(0, this.opened - dt * (this.worth ? 1 : 4));
        if (this.rung) { this.rung += dt; return; }
        if (this.fall) {
          const before = this.fall;
          this.fall += dt * 3.2;
          this.roll += clamp(goal - this.roll, -60 * dt, 60 * dt);
          if (before < 1 && this.fall >= 1) { noise.land(); noise.burp(.25); if (this.worth === 1) noise.star(2); pen.burst(goal, 82, PINK, 26); }
          return;
        }
        this.roll += (this.off === null ? fast : 130) * dt;
        if (Math.floor(this.clock / .16) > Math.floor((this.clock - dt) / .16)) noise.key();
        if (pressed(hand) && this.off === null) {
          this.off = Math.abs(this.roll - goal) / fast;
          this.opened = 1;
          noise.rattle();
          if (this.worth) this.fall = .001;
        }
        if (this.roll > 94) { this.rung = .001; noise.alarm(); noise.refuse(); }
      },
      get over() { return this.fall > 2.6 || this.rung > .55; },
      get score() { return this.worth; },
      draw(pen) {
        const { ctx } = pen, { roll, clock } = this;
        // Der Nachbar rechts, der Darm davor
        pen.box(94, 42, 22, 58, "#a8623a", { round: 2 });
        pen.dot(96, 63, 2.2, GOLD, { thick: 1 });
        pen.dot(96, 26, 3, GOLD, { thick: 1.2 });
        for (let x = -4; x < 86; x += 11) for (const y of [27, 53]) pen.dot(x, y + Math.sin(clock * 5 + x) * .5, 7.6, "#f2899a");
        pen.box(38, 40, 92, 27, "#f2899a", { thick: 0, round: 4 });
        const y = 42 + (this.fall ? Math.min(1, this.fall) ** 2 * 38 : 0), shut = clamp(this.opened * 1.6);
        ctx.save();
        ctx.beginPath();
        for (const x of WINDOWS) { ctx.moveTo(x + 9, 40); ctx.arc(x, 40, 9, 0, TURN); }
        ctx.fillStyle = "#6d2138";
        ctx.fill();
        ctx.clip();
        if (!this.fall) pen.art(MEAT, roll, y, 19, { turn: roll / 8 });
        ctx.restore();
        for (const x of WINDOWS) { pen.dot(x, 40, 9, "", { thick: 4 }); pen.dot(x, 40, 9, "", { line: STEEL, thick: 2 }); }
        // Die Klappe im Boden, darunter die Schüssel
        pen.box(goal, 40, 19, 27, "#e06a80", { thick: 1.2, round: 2 });
        pen.box(goal, 57, 21, 6, INK, { round: 1 });
        if (this.fall) pen.art(MEAT, roll, y, 19, { turn: roll / 8 + this.fall });
        pen.box(goal, 87, 34, 13, "#8ccbf5", { round: 6 });
        pen.box(goal, 82, 38, 4.5, WHITE, { round: 2 });
        const swing = shut * 1.35, end = [goal - 10 + Math.cos(swing) * 20, 57 + Math.sin(swing) * 20];
        pen.line([[goal - 10, 57], end], 6.4);
        pen.line([[goal - 10, 57], end], 3.6, GOLD);
        pen.dot(goal - 10, 57, 2.2, RED, { thick: 1 });
        if (this.off === null) { pen.arrow("down", goal, 38 + Math.sin(clock * 10) * 1.4, 17); pen.arrow("down", goal, 38 + Math.sin(clock * 10) * 1.4, 12.5, WHITE); }
        if (this.fall > 1) pen.words(t("PLOPP!"), clamp(goal - 34, 26, 74), 73, 14, { color: RED, edge: WHITE, turn: -.1, most: 44 });
        if (this.rung) { pen.box(38, 79, 66, 15, WHITE, { round: 7 }); pen.words(t("Beim Nachbarn klingelt’s."), 38, 79.4, 7.5, { most: 58, loud: false }); for (let i = 1; i < 4; i++) pen.dot(96, 26, i * 5 + clock * 30 % 5, "", { line: RED, thick: 1.6, from: 2.3, to: 5.2 }); }
      },
    };
  } },
  cloth: { order: t("Tischdecke wegziehen!"), wall: "#ffe3a6", how: "sides", touch: "drag", miss: t("Zu lasch gezogen."), start: (random, pace) => {
    const way = random() < .5 ? "left" : "right", [dx] = WAYS[way], lands = [.2, .34, .46 + random() * .3].map(at => at / Math.sqrt(pace));
    return {
      way, dx, off: dx, clock: 0, wound: 0, shy: 0, from: null, back: 0, moved: 0, at: 50, need: 32, pulled: 0, worth: 0,   // off: wohin die Decke rutscht
      /** Erst wenn alles gedeckt ist, darf man ziehen */
      get laid() { return this.clock > lands[2]; },
      pull(worth, pen) {
        this.worth = this.laid ? worth : 0;
        this.pulled = .001;
        noise.swap();
        if (this.worth === 1) { noise.star(2); pen.burst(50 + dx * 40, 74, WHITE, 24); } else { noise.rattle(); if (!this.worth) { noise.boom(.5); pen.burst(50, 66, STEEL, 30); } }
      },
      step(dt, hand, pen) {
        const before = this.clock;
        this.clock += dt;
        this.shy = Math.max(0, this.shy - dt * 4);
        if (lands.some(at => before < at && this.clock >= at)) noise.land();
        if (this.pulled) { this.pulled += dt; return; }
        // Tasten: zweimal schnell in die gezeigte Richtung, einmal anfassen und einmal reißen. Alles andere wackelt nur.
        for (const key of hand.hits) {
          const since = this.clock - this.wound;
          if (key === way && this.wound && since < .42) { this.pull(since < .26 ? 1 : .6, pen); return; }
          this.wound = key === way ? this.clock : 0;
          this.shy = 1;
          noise.tick();
        }
        if (hand.act) this.wound = 0;
        if (!hand.mouse) return;
        // Maus und Finger: anfassen und reißen. Es zählt, wie weit man in zwei Zehntelsekunden kommt. Wer nah am Rand anfasst, hat es kürzer.
        const grab = x => { this.from = x; this.moved = 0; this.need = clamp((dx > 0 ? 100 - x : x) * .8, 7, 32); };
        if (hand.tap) { grab(hand.tap.x); this.back = hand.tap.x; }
        this.at = hand.x;
        if (this.from === null) return;
        if ((hand.x - this.from) * dx < 0) grab(hand.x);   // ausholen darf man, aber nicht in die falsche Richtung reißen
        if ((this.back - hand.x) * dx > 34) { this.off = -dx; this.pull(0, pen); return; }
        const far = (hand.x - this.from) * dx, { need } = this;
        if (far > 4) this.moved += dt;
        if (far > need) this.pull(1, pen); else if (this.moved > .2 || !hand.down && far > need * .25) this.pull(far > need * .35 ? .6 : 0, pen); else if (!hand.down) { this.from = null; this.shy = 1; }
      },
      get over() { return this.pulled > .75; },
      get score() { return this.worth; },
      draw(pen, hand) {
        const { ctx } = pen, { clock, pulled, worth } = this, z = clamp(pulled / .2), slip = pulled ? this.off * z * z * 120 : (this.from === null ? this.wound && clock - this.wound < .42 ? dx * 3 : 0 : clamp((hand.x - this.from) * .3, -8, 8)), bare = pulled > 0;
        const cover = (off, color, edge) => {
          pen.shape([[8 + off, 66], [92 + off, 66], [95 + off, 84], ...Array.from({ length: 9 }, (_, i) => [95 + off - (i + .5) * 10, i % 2 ? 84 : 89]), [5 + off, 84]], color);
          for (let x = 14; x < 92; x += 12) pen.line([[x + off, 68.5], [x + off + (x - 50) * .04, 82]], 3, edge);
        };
        pen.box(50, 90, 84, 6, "#a8623a", { round: 1 });
        for (const x of [14, 86]) pen.box(x, 96, 7, 14, "#a8623a", { round: 1 });
        cover(0, "#d5f0e2", "#c0e4d2");   // darunter liegt noch eine
        if (bare) pen.words(t("Unzustellbar"), 50, 77, 11, { color: "#1d7a47", most: 72 });
        if (z < 1) cover(slip, RED, "#ff8fa8");
        const tip = !pulled || worth === 1 ? 0 : clamp((pulled - .05) * 4), hop = worth === 1 ? Math.sin(z * Math.PI) * 2.5 : 0;
        const stand = (i, x, draw) => {
          const drop = clamp((lands[i] - clock) / .16), fall = worth === .6 && i !== 1 ? 0 : tip * tip;
          ctx.save();
          ctx.translate(x + this.off * fall * 14, 68 - hop - drop * 70 + fall * 14);
          ctx.rotate(this.off * fall * (1.5 + i * .3) + (this.shy ? Math.sin(clock * 50 + i) * this.shy * .06 : 0));
          draw();
          ctx.restore();
        };
        stand(0, 50, () => { pen.box(0, -2, 40, 5, WHITE, { round: 2.5 }); pen.art(MEAT, 0, -12, 25); });
        stand(1, 20, () => { pen.line([[0, -1], [0, -13]], 3); pen.box(0, -1, 12, 2.6, STEEL, { thick: 1.1 }); pen.shape([[-7, -30], [7, -30], [4, -14], [-4, -14]], "#e9f6fb"); pen.shape([[-6, -25], [6, -25], [4, -14], [-4, -14]], "#d8405f", { thick: 0 }); });
        stand(2, 80, () => { pen.box(0, -2, 15, 4, GOLD, { round: 2, thick: 1.2 }); pen.box(0, -15, 6, 22, WHITE, { round: 1 }); pen.shape([[-2.6, -28], [0, -36 - Math.sin(clock * 20)], [2.6, -28], [0, -26]], "#ff8a3c", { thick: 1 }); });
        if (pulled || !this.laid) return;
        // Der Pfeil steht dort, wo man gut anfasst. Mit den Tasten sind es zwei, weil man zweimal drückt.
        for (const back of hand.mouse ? [14] : [24, 4]) { const x = 50 - dx * (back + Math.sin(clock * 14) * 4); pen.arrow(way, x, 78.5, 25); pen.arrow(way, x, 78.5, 18.5, GOLD); }
      },
    };
  } },
  disguise: { order: t("Wer ist getarnt?"), wall: "#d5c6ff", how: "sides pick", miss: t("Gut getarnt."), start: (random, pace) => {
    const k = Math.sqrt(pace), first = (.55 + random() * .3) / k, shows = [first, first + (.7 + random() * .25) / k, first + 1.6 / k], long = .32 / k, shakes = [0, 1, 2].map(() => .4 + random() * .5);
    return {
      spots: [19, 50, 81].map(x => ({ x, y: 45, gone: false })), on: Math.floor(random() * 3), who: -1, tries: 0, found: 0, shown: 0, clock: 0, wet: 0,
      /** Für einen Augenblick sieht man die bösen Augenbrauen */
      get sly() { return this.who >= 0 && shows.some(at => this.clock >= at && this.clock < at + long); },
      step(dt, hand, pen) {
        const before = this.clock;
        this.clock += dt;
        this.wet = Math.max(0, this.wet - dt * 1.4);
        if (before < .3 && this.clock >= .3) noise.shuffle();
        if (this.who < 0 && this.clock >= first) this.who = mixed(random, [0, 1, 2].filter(i => !this.spots[i].gone))[0];   // vorher ist es keiner: Wer rät, erwischt Oma
        if (shows.some(at => before < at && this.clock >= at)) noise.voice(420);
        if (this.shown || this.clock < .35) return;
        const at = pick(this, hand, 15, 24);
        if (at < 0) return;
        this.tries++;
        if (at === this.who) { this.found = this.tries; this.shown = this.clock; noise.growl(); noise.star(2); pen.burst(this.spots[at].x, 45, RED, 30); return; }
        this.spots[at].gone = true;
        this.wet = 1;
        noise.refuse();
        pen.burst(this.spots[at].x, 34, "#9bb84a", 26);
        if (this.tries > 1) this.shown = this.clock;
      },
      get over() { return this.shown > 0 && this.clock > this.shown + .55; },
      get score() { return [0, 1, .4][this.found]; },
      draw(pen, hand) {
        const { clock, sly, found } = this;
        pen.box(50, 88, 110, 40, "#9a7fd6");
        this.spots.forEach(({ x, y, gone }, i) => {
          const come = clamp((clock + .2 - i * .07) / .4), soft = 1 - (1 - come) ** 3, caught = found && i === this.who, wag = sly && i === this.who ? Math.sin(clock * 45) * .13 : Math.sin(clock * 24) * .05 * clamp(Math.sin((clock + shakes[i] * 3) * 5) * 3 - 1.6), at = x - (1 - soft) * 130;
          if (!hand.mouse && i === this.on && !this.shown) pen.frame(x, y + 3, 30, 44);
          pen.art(caught ? MAIL : sly && i === this.who ? SLY : LETTER, at, y + (gone ? 3 : 0), caught ? 36 : 31, { turn: wag - (1 - soft) * 7 });
          pen.box(at, 66, 25, 10, caught ? RED : WHITE, { round: 2, thick: 1.2 });
          pen.words(caught ? "SPAM" : t("Oma"), at, 66.4, 7, { most: 21, color: caught ? WHITE : INK, loud: false });
          if (!gone) return;   // Kräutertee über den Umschlag
          for (const [a, long] of [[-8, 9], [-2, 15], [5, 11], [10, 6]]) pen.line([[at + a, 37], [at + a, 37 + long]], 3.2, "#9bb84a");
          pen.box(at + 5, 19, 17, 13, WHITE, { round: 3, turn: -2.2 });
          pen.dot(at + 13, 13, 4, "", { thick: 2 });
          pen.line([[at - 1, 24], [at - 2, 37]], 5, "#9bb84a");
        });
        if (found) pen.words(t("Ertappt!"), 50, 14, 15, { color: RED, edge: WHITE, most: 80, turn: -.04 });
        else if (this.tries) pen.words(t("Kräutertee!"), 50, 84, 11, { color: WHITE, edge: INK, most: 80 });
      },
    };
  } },
  cookies: { order: t("Cookies ablehnen!"), wall: "#8fb8ff", how: "cross", touch: "pull", miss: t("Ein Keks ist noch da."), start: (random, pace) => ({
    // Alle Kekse ganz nach unten. Einer hat ein berechtigtes Interesse und klettert wieder hoch.
    bars: mixed(random, [[t("Marketing")], [t("Statistik")], [t("Berechtigtes Interesse"), true]]).map(([text, sly = false], i) => ({ x: 18.5 + i * 31.5, y: 24, text, sly })), on: 1, held: -1, still: 0, said: 0, clock: 0,
    step(dt, hand, pen) {
      const before = this.fine;
      this.clock += dt;
      this.said = Math.max(0, this.said - dt);
      for (const key of hand.hits) if (key === "left" || key === "right") { this.on = clamp(this.on + (key === "left" ? -1 : 1), 0, 2); noise.tick(); }
      if (hand.mouse) {
        if (hand.tap) { this.held = this.bars.findIndex(({ x, y }) => Math.abs(x - hand.tap.x) < 15 && Math.abs(y - hand.tap.y) < 16); if (this.held >= 0) { this.on = this.held; noise.tick(); } }
        if (!hand.down) this.held = -1;
      } else this.held = hand.keys.has("down") || hand.keys.has("up") ? this.on : -1;
      const bar = this.bars[this.held];
      if (bar) bar.y = clamp(bar.y + (hand.mouse ? clamp(hand.y - bar.y, -320 * dt, 320 * dt) : (hand.keys.has("down") ? 150 : -150) * dt), 24, LOW);
      this.bars.forEach((one, i) => { if (one.sly && i !== this.held && one.y > 24) { one.y -= 26 * pace * dt; this.said = .5; } });
      if (this.fine > before) { noise.crunch(1, 2); noise.star(this.fine - 1); pen.burst(this.bars[this.on].x, LOW, "#d9a066", 12); }
      this.still = this.fine === 3 ? this.still + dt : 0;
    },
    get fine() { return this.bars.filter(({ y }) => y > LOW - 4).length; },
    get over() { return this.still > .14; },
    get score() { return this.fine / 3; },
    draw(pen, hand) {
      this.bars.forEach(({ x, y, text, sly }, i) => {
        const off = y > LOW - 4, lines = text.split(" ");
        if (!hand.mouse && i === this.on) pen.frame(x, 50, 31, 88);
        pen.box(x, 50, 29, 86, off ? "#d5f0e2" : WHITE, { round: 5 });
        pen.box(x, 45, 6, 46, "#c9d4da", { thick: 1.2 });
        pen.box(x, LOW, 21, 17, off ? "#7ed957" : "#e3f1fb", { round: 5, thick: 1.4, line: off ? INK : "#5d7f91" });
        if (!off) pen.arrow("down", x, (y + LOW) / 2 + 4 + Math.sin(this.clock * 12) * 1.5, 12, RED);
        const shy = sly && i !== this.held && y > 24 ? Math.sin(this.clock * 40) * .7 : 0;
        pen.dot(x + shy, y, 8.6, "#d9a066");
        for (const [a, b] of [[-4, -4.6], [3, -5.6], [5.4, 1], [-5.6, 1.6], [1, 5.6]]) pen.dot(x + a + shy, y + b, 1.3, "#6b3a1e", { thick: 0 });
        if (sly) { for (const side of [-1, 1]) { pen.line([[x + side * 4.4 + shy, y - 2.6], [x + side * 1.2 + shy, y - 1]], 1.2); pen.dot(x + side * 2.6 + shy, y + 1, 1, INK, { thick: 0 }); } pen.line([[x - 2.4 + shy, y + 4], [x + 2.4 + shy, y + 4]], 1.1); }
        lines.forEach((line, k) => pen.words(line, x, (lines.length > 1 ? 82.4 : 85.4) + k * 6, 6.4, { most: 26, loud: false }));
      });
      const sly = this.bars.find(one => one.sly);
      if (!this.said) return;
      const x = clamp(sly.x, 24, 76), y = clamp(sly.y - 17, 8, 60);
      pen.shape([[sly.x - 3, y + 5], [sly.x + 3, y + 5], [sly.x, y + 10]], INK, { thick: 1 });
      pen.box(x, y, 46, 11, WHITE, { round: 5 });
      pen.words(t("Berechtigt."), x, y + .4, 8, { most: 40, color: RED });
    },
  }) },
};
