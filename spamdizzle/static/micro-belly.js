// Zehn Minispiele aus Küche und Bauch. micro.js lädt sie, wenn eins davon an die Reihe kommt, und erklärt, wie sie gebaut sind.

import { ART, INK, MAIL } from "./art.js";
import { t } from "./core.js";
import { BLUE, BUG, GOLD, GREEN, LETTER, MEAT, PARCEL, PINK, RED, STEEL, TIN, TURN, WAYS, WHITE, clamp, mixed, pick, pressed, steer } from "./micro.js";
import * as noise from "./noise.js";

const DUCK = [["M20 60Q14 40 30 46Q42 52 52 44Q40 14 64 12Q88 14 80 38Q92 58 80 74Q66 90 42 86Q22 82 20 60Z", GOLD], ["M80 26L98 32L80 40Z", "#f0913a"], ["M66 28h.1", "", INK, 10], ["M40 62Q54 74 66 58", "", "#d49a00", 6]];
const PILLS = [[RED, WHITE], [BLUE, WHITE], [GOLD, "#ff8a3c"], [GREEN, WHITE]];

/** Eine Kapsel aus zwei Farben */
function pill(pen, x, y, turn, [one, two]) {
  const dx = Math.cos(turn) * 2.6, dy = Math.sin(turn) * 2.6;
  pen.box(x, y, 14, 7.4, two, { round: 4, turn });
  pen.box(x - dx * 1.2, y - dy * 1.2, 7.4, 7.4, one, { round: 3.7, turn });
  pen.line([[x + dx - dy * .5, y + dy + dx * -.5], [x + dx * 1.7 - dy * .5, y + dy * 1.7 + dx * -.5]], 1, "rgb(255 255 255 / .8)");
}

export const GAMES = {
  snake: { order: t("Schlange füttern!"), wall: "#b9d989", how: "cross", start: (random, pace) => {
    const cell = 10, bites = [{ x: 4, y: 4 }], way = random() < .5 ? "left" : "right";
    for (let i = 0; i < 3; i++) {   // jeder Bissen ein paar Schritte vom vorigen, nie geradeaus
      const { x, y } = bites.at(-1), free = [];
      for (let a = 1; a < 9; a++) for (let b = 1; b < 8; b++) { const far = Math.abs(a - x) + Math.abs(b - y); if (far > 3 && far < 6 && a !== x && b !== y) free.push({ x: a, y: b }); }
      bites.push(free[Math.floor(random() * free.length)]);
    }
    return {
      body: Array.from({ length: 4 }, (_, i) => ({ x: 4 - WAYS[way][0] * i, y: 4 })), bites: bites.slice(1), way, eaten: 0, wait: .3, clock: 0, turned: false,
      step(dt, hand, pen) {
        this.clock += dt;
        const [head] = this.body, x = hand.x - (head.x + .5) * cell, y = hand.y - (head.y + .5) * cell;
        const want = hand.mouse ? Math.hypot(x, y) < 7 || Math.hypot(hand.x - 50, hand.y - 50) < 1 ? "" : Math.abs(x) > Math.abs(y) ? x > 0 ? "right" : "left" : y > 0 ? "down" : "up" : hand.hits.at(-1);
        if (want && !this.turned && want !== this.way && (WAYS[want][0] + WAYS[this.way][0] || WAYS[want][1] + WAYS[this.way][1])) {   // umkehren geht nicht
          this.way = want; this.turned = true; }
        this.wait -= dt;
        if (this.wait > 0) return;
        this.wait += .125 / Math.sqrt(pace);
        this.turned = false;
        const [dx, dy] = WAYS[this.way], next = { x: (head.x + dx + 10) % 10, y: (head.y + dy + 9) % 9 }, bite = this.bites[this.eaten];
        this.body.unshift(next);
        if (bite && next.x === bite.x && next.y === bite.y) { this.eaten++; noise.crunch(1, 3); pen.burst((next.x + .5) * cell, (next.y + .5) * cell, PINK, 14); } else this.body.pop();
      },
      get over() { return this.eaten === 3; },
      get score() { return this.eaten / 3; },
      draw(pen) {
        for (let y = 0; y < 9; y++) for (let x = y % 2; x < 10; x += 2) pen.box((x + .5) * cell, (y + .5) * cell, cell, cell, "#aecf7c", { thick: 0, round: 0 });
        pen.box(50, 96, 104, 12, "#7f9c52", { thick: 0, round: 0 });
        const bite = this.bites[this.eaten];
        if (bite) pen.art(MEAT, (bite.x + .5) * cell, (bite.y + .5) * cell, 14 + Math.sin(this.clock * 10) * 1.2);
        for (const [size, color] of [[10.6, INK], [8, "#3f9e5a"]]) for (const { x, y } of this.body) pen.box((x + .5) * cell, (y + .5) * cell, size, size, color, { thick: 0, round: 3 });
        const [head] = this.body, [dx, dy] = WAYS[this.way], x = (head.x + .5) * cell, y = (head.y + .5) * cell;
        pen.box(x, y, 9.5, 9.5, "#7ed957", { round: 3 });
        for (const side of [-1, 1]) pen.dot(x + dx * 1.6 + dy * side * 2.4, y + dy * 1.6 + dx * side * 2.4, 1.5, WHITE, { thick: .8 });
        pen.line([[x + dx * 5, y + dy * 5], [x + dx * 8, y + dy * 8]], 1.1, RED);
      },
    };
  } },
  pills: { order: t("Pillen zählen!"), wall: "#c9f0ea", how: "sides pick", start: (random, pace) => {
    const many = 4 + Math.floor(random() * 5), first = many - Math.floor(random() * 4), places = mixed(random, Array.from({ length: 12 }, (_, i) => ({ x: 24 + i % 4 * 17.5, y: 19 + Math.floor(i / 4) * 14 }))).slice(0, many);
    return {
      many, pills: places.map(({ x, y }) => ({ x: x + random() * 5 - 2.5, y: y + random() * 3 - 1.5, turn: random() * TURN, look: PILLS[Math.floor(random() * 4)] })), clock: 0, shut: 1.5 / Math.sqrt(pace), took: -1,
      spots: [0, 1, 2, 3].map(i => ({ x: 17 + i * 22, y: 83, value: first + i })), on: (many - first + 1 + Math.floor(random() * 3)) % 4,
      step(dt, hand, pen) {
        const before = this.clock;
        this.clock += dt;
        if (before < this.shut && this.clock >= this.shut) noise.land();
        const at = pick(this, hand, 11, 12);
        if (at < 0) return;
        this.took = at;
        if (this.spots[at].value === many) { noise.star(2); pen.burst(this.spots[at].x, 83, GOLD, 24); } else noise.refuse();
      },
      get over() { return this.took >= 0; },
      get score() { return this.spots[this.took]?.value === many ? 1 : 0; },
      draw(pen, hand) {
        pen.box(50, 35, 88, 52, "#8fb3c4", { round: 6 });
        pen.box(50, 35, 80, 45, WHITE, { round: 4 });
        for (const { x, y, turn, look } of this.pills) pill(pen, x, y, turn, look);
        const shut = this.over ? 0 : clamp((this.clock - this.shut) / .15);
        if (shut) { pen.box(50, 35 - 23 * (1 - shut), 82, 47 * shut, "#5d7f91", { round: 4 }); if (shut === 1) pen.words("?", 50, 36, 30, { color: WHITE }); }
        this.spots.forEach(({ x, y, value }, i) => {
          if (!hand.mouse && i === this.on) pen.frame(x, y, 20);
          pen.box(x, y + 1.5, 18, 18, INK, { round: 5 });
          pen.box(x, y, 18, 18, i === this.took ? value === many ? "#a5e3c4" : PINK : WHITE, { round: 5 });
          pen.words(String(value), x, y + .5, 14);
        });
      },
    };
  } },
  pipes: { order: t("Rohre verbinden!"), wall: "#ffc2b8", how: "cross pick", start: random => {
    // Von links nach rechts durch die Mitte. Jedes Rohr kennt seine beiden Öffnungen, 0 oben, 1 rechts, 2 unten, 3 links.
    const [a, b] = mixed(random, [0, 1, 2]), down = b > a, path = [{ at: [0, a], ends: [3, 1] }, { at: [1, a], ends: [3, down ? 2 : 0] }, ...Math.abs(a - b) > 1 ? [{ at: [1, 1], ends: [0, 2] }] : [], { at: [1, b], ends: [down ? 0 : 2, 1] }, { at: [2, b], ends: [3, 1] }];
    const spots = path.map(({ at: [x, y], ends }) => ({ x: 26 + x * 24, y: 26 + y * 24, ends, straight: (ends[0] + ends[1]) % 2 === 0, turn: 0, shown: 0 })), bent = spots.filter(({ straight }) => !straight);
    for (const spot of bent) spot.turn = 2 + Math.floor(random() * 2);   // verdreht: ein oder zwei Handgriffe
    for (const spot of mixed(random, spots.filter(({ straight }) => straight)).slice(0, 2)) spot.turn = 1;
    for (const spot of spots) spot.shown = spot.turn;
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
      get score() { return this.done ? 1 : clamp(spots.filter(this.fits).length / spots.length - .5); },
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
  count: { order: t("Der Reihe nach!"), wall: "#ffe08a", how: "cross pick", start: random => {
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
  toss: { order: t("Halten, loslassen!"), wall: "#ffd1a8", how: "hold", start: (random, pace) => {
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
  half: { order: t("Genau halbieren!"), wall: "#b8f0ee", how: "sides pick", start: (random, pace) => {
    const meats = [0, 1].map(() => { let mid, long; do { long = 34 + random() * 30; mid = 12 + long / 2 + random() * (76 - long); } while (Math.abs(mid - 50) < 9); return { mid, long, cut: null }; });
    return {
      x: 50, meats, at: 0, rest: 0, chop: 0, drift: (pace - 1) * 14,
      step(dt, hand, pen) {
        this.x = steer(this.x, hand, dt, 72);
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
  tunnel: { order: t("Unterm Pfeil stoppen!"), wall: "#a9d8ff", how: "tap", start: (random, pace) => {
    const fast = (34 + random() * 16) * pace, goal = 62 + random() * 16;
    return {
      x: 6, goal, fast, stopped: false, clock: 0,
      step(dt, hand, pen) {
        this.clock += dt;
        this.x += fast * dt;
        if (Math.floor(this.clock / .15) > Math.floor((this.clock - dt) / .15)) noise.key();
        if (!pressed(hand)) return;
        this.stopped = true;
        noise.land();
        if (this.off < .13) { noise.star(2); pen.burst(this.x, 50, GOLD, 30); } else noise.refuse();
      },
      /** So viele Sekunden daneben */
      get off() { return Math.abs(this.x - goal) / fast; },
      get over() { return this.stopped || this.x > 106; },
      get score() { return !this.stopped ? 0 : this.off < .13 ? 1 : this.off < .27 ? .6 : .1; },
      draw(pen) {
        pen.box(50, 86, 110, 34, "#6f8f5a");
        pen.box(50, 71, 110, 5, "#5a4a52", { round: 0 });
        for (let i = 0; i < 13; i++) pen.line([[i * 8.5, 71], [i * 8.5, 76]], 1.6);
        pen.dot(this.x, 58, 11, STEEL);
        for (let i = 0; i < 3; i++) { const turn = this.x / 11 + i * TURN / 3; pen.dot(this.x + Math.cos(turn) * 5.6, 58 + Math.sin(turn) * 5.6, 1.8, RED, { thick: .8 }); }
        pen.dot(this.x, 58, 2.4, WHITE, { thick: 1.2 });
        const see = this.over ? .28 : 1;
        pen.ctx.globalAlpha = see;
        pen.shape([[37, 74], [37, 44], [48, 33], [104, 33], [104, 74]], "#a8623a");
        for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) pen.box(47 + x * 11 + y % 2 * 5, 42 + y * 9, 9, 6.5, "#c07a4e", { thick: .7, round: 1 });
        pen.ctx.globalAlpha = 1;
        const y = 21 + Math.sin(this.clock * 10) * 1.5;
        pen.shape([[goal - 4, 7], [goal + 4, 7], [goal + 4, y - 3], [goal + 9, y - 3], [goal, y + 9], [goal - 9, y - 3], [goal - 4, y - 3]], RED);
      },
    };
  } },
  pairs: { order: t("Paar merken!"), wall: "#d5c6ff", how: "cross pick", start: (random, pace) => {
    const kinds = mixed(random, [MEAT, TIN, MAIL, PARCEL, BUG, LETTER, ART[1], ART[2], ART[4]]).slice(0, 5), cards = mixed(random, [...kinds, kinds[0]]), twins = cards.flatMap((card, i) => card === kinds[0] ? [i] : []);
    return {
      spots: cards.map((art, i) => ({ x: 22 + i % 3 * 28, y: i < 3 ? 31 : 69, art, open: 1, found: false })), twins, on: cards.findIndex((_, i) => !twins.includes(i)), wrong: 0, clock: 0, shut: 1.15 / Math.sqrt(pace), miss: -1,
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
  lander: { order: t("Sanft landen!"), wall: "#2b2f55", how: "hold", start: (random, pace) => ({
    y: 12, fall: 0, landed: 0, clock: 0, burn: 0, stars: Array.from({ length: 18 }, () => [random() * 100, random() * 70, .4 + random() * .7]),
    step(dt, hand, pen) {
      this.clock += dt;
      this.burn = clamp(this.burn + (hand.down ? 10 : -10) * dt);
      this.fall += (hand.down ? -115 : 78 * pace) * dt;
      this.y += this.fall * dt;
      if (this.y < 9) { this.y = 9; this.fall = Math.max(0, this.fall); }
      if (Math.floor(this.clock / .1) > Math.floor((this.clock - dt) / .1) && hand.down) noise.key();
      if (this.y < 71) return;
      this.y = 71;
      this.landed = Math.max(.1, this.fall);
      if (this.landed < 32) { noise.land(); noise.star(2); pen.burst(50, 80, GOLD, 24); } else { noise.boom(.7); pen.burst(50, 76, RED, 40); }
    },
    get over() { return this.landed > 0; },
    get score() { return !this.landed ? 0 : this.landed < 32 ? 1 : this.landed < 52 ? .5 : .1; },
    draw(pen) {
      for (const [x, y, big] of this.stars) pen.dot(x, y, big, "#fff6c9", { thick: 0 });
      pen.dot(82, 20, 9, "#ffe9a8", { thick: 1.2 });
      pen.dot(79, 18, 1.8, "#e0c878", { thick: 0 });
      pen.box(50, 97, 110, 12, "#5a5f8a");
      pen.box(50, 88, 60, 6, WHITE, { round: 3 });
      pen.box(50, 85.5, 44, 3, "#c9d4da", { round: 2, thick: .8 });
      const smash = this.landed > 52, fast = clamp(this.fall / 80);
      if (this.burn > .05) for (const x of [42, 58]) { const long = 9 * this.burn + Math.sin(this.clock * 70 + x) * 2; pen.shape([[x - 3.5, this.y + 12], [x + 3.5, this.y + 12], [x, this.y + 14 + long]], GOLD, { thick: 1 }); }
      if (!smash) for (const side of [-1, 1]) pen.line([[50 + side * 9, this.y + 8], [50 + side * 14, this.y + 14]], 2.6);
      pen.art(TIN, 50, this.y + (smash ? 8 : 0), 27, { high: smash ? .45 : 1, wide: smash ? 1.3 : 1 });
      pen.box(9, 46, 7, 62, WHITE);
      pen.box(9, 46 + 31 - 62 * .2, 7, 62 * .4, "#a5e3c4", { thick: 0, round: 0 });
      pen.box(9, 46, 7, 62, "");
      pen.box(9, 76 - 60 * fast, 12, 3, fast < .4 ? GREEN : RED, { round: 1 });
    },
  }) },
  ducks: { order: t("Enten treffen!"), wall: "#8ccbf5", how: "sides pick", start: (random, pace) => ({
    x: 50, ammo: 4, cool: 0, clock: 0, peas: [], ducks: [0, 1, 2].map(i => { const way = (i % 2 ? -1 : 1) * (random() < .5 ? -1 : 1); return { y: 20 + i * 16, way, fast: (24 + random() * 12) * Math.sqrt(pace), x: 50 - way * (29 + random() * 12), hit: 0 }; }),
    step(dt, hand, pen) {
      this.clock += dt;
      this.cool = Math.max(0, this.cool - dt);
      this.x = steer(this.x, hand, dt, 100);
      if (hand.tap) this.x = clamp(hand.tap.x, 9, 91);
      if (pressed(hand) && this.ammo && !this.cool) { this.ammo--; this.cool = .1; this.peas.push({ x: this.x, y: 78, gone: false }); noise.land(); }
      for (const duck of this.ducks) { if (duck.hit) { duck.hit += dt; continue; } duck.x += duck.way * duck.fast * dt; if (duck.x < 11 || duck.x > 89) { duck.way *= -1; duck.x = clamp(duck.x, 11, 89); } }
      for (const pea of this.peas) {
        if (pea.gone) continue;
        pea.y -= 170 * dt;
        const duck = this.ducks.find(({ x, y, hit }) => !hit && Math.abs(x - pea.x) < 9 && Math.abs(y - pea.y) < 7);
        if (duck) { duck.hit = .01; pea.gone = true; noise.star(this.score * 3 - 1); pen.burst(duck.x, duck.y, GOLD, 18); } else if (pea.y < -4) { pea.gone = true; noise.tick(); }
      }
    },
    get over() { return this.ducks.every(({ hit }) => hit) || !this.ammo && this.peas.every(({ gone }) => gone); },
    get score() { return this.ducks.filter(({ hit }) => hit).length / 3; },
    draw(pen) {
      this.ducks.forEach(({ x, y, way, hit }, i) => {
        pen.art(DUCK, x, y + hit * hit * 160, 19, { wide: way, high: hit ? -1 : 1, turn: hit ? hit * 5 : Math.sin(this.clock * 7 + i) * .1 });
        for (let k = 0; k < 11; k++) pen.dot(k * 10 + Math.sin(this.clock * 2 + i) * 4, y + 11.5, 5.4, ["#6fb4ea", "#5aa2dd", "#4590cf"][i], { thick: 0, from: Math.PI, to: TURN });
        pen.box(50, y + 14, 104, 5.4, ["#6fb4ea", "#5aa2dd", "#4590cf"][i], { thick: 0, round: 0 });
      });
      pen.box(50, 92, 110, 30, "#c98a5e");
      for (const { x, y, gone } of this.peas) if (!gone) pen.dot(x, y, 3.4, "#7ed957");
      pen.box(this.x, 78 + this.cool * 25, 9, 20, STEEL, { round: 2 });
      pen.box(this.x, 88, 22, 12, RED, { round: 5 });
      for (let i = 0; i < this.ammo; i++) pen.dot(this.x - 6.6 + i * 4.4, 88, 1.7, "#7ed957", { thick: .7 });
    },
  }) },
};
