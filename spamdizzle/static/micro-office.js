// Zehn Minispiele aus Büro und Callcenter, mit allem, was einem dort angedreht wird. micro.js lädt sie, wenn eins davon an die Reihe
// kommt, und erklärt, wie sie gebaut sind.

import { INK, MAIL } from "./art.js";
import { t } from "./core.js";
import { BLUE, BUG, GOLD, GREEN, LETTER, MEAT, PINK, RED, STEEL, TIN, TURN, WHITE, clamp, mixed, pick, pressed, roam } from "./micro.js";
import * as noise from "./noise.js";

const PHONE = [["M16 92L27 46H73L84 92Z", "#7d4452"], ["M50 52A15 15 0 1 1 49.9 52Z", WHITE, INK, 5], ["M50 58h.1M58 63h.1M58 72h.1M50 76h.1M42 72h.1M42 63h.1", "", INK, 5], ["M31 46V34M69 46V34", "", INK, 9]];
const RECEIVER = [["M8 66Q4 34 28 32H72Q96 34 92 66H70V52H30V66Z", RED], ["M24 41Q50 37 72 41", "", PINK, 4]];
const CROWN = [["M18 84L10 30L32 50L50 16L68 50L90 30L82 84Z", GOLD], ["M50 62h.1M30 68h.1M70 68h.1", "", RED, 11]];
const ROCKET = [["M34 58L14 84L38 76ZM66 58L86 84L62 76Z", RED], ["M50 4Q78 32 68 74H32Q22 32 50 4Z", WHITE], ["M50 30A10 10 0 1 1 49.9 30Z", BLUE, INK, 5]];
const CASE = [["M36 30V18H64V30", "", INK, 8], ["M8 30H92V84H8Z", "#a8623a"], ["M8 52H92", "", INK, 5], ["M44 46H56V60H44Z", GOLD, INK, 4]];

/** Womit einen der Knopf beim Kündigen zum Loslassen bringen will, und ab wann */
const BAITS = [[.2, t("Loslassen lohnt sich!")], [.52, t("Wirklich ganz sicher?")], [.86, t("SCHADE!")]];

/** Ein Kaktus im Topf, der von y an nach unten wächst; high kleiner als null: hängt von der Decke */
function cactus(pen, x, y, high) {
  const way = Math.sign(high), long = Math.abs(high);
  for (const [side, up] of [[-1, 15], [1, 24]]) if (long > up + 4) for (const [wide, color] of [[7, INK], [4.4, GREEN]]) pen.line([[x, y + way * up], [x + side * 10, y + way * up], [x + side * 10, y + way * (up - 9)]], wide, color);
  pen.box(x, y + way * (long / 2 + 4), 12, long + 8, GREEN, { round: 6 });
  for (let i = 6; i < long - 4; i += 9) for (const side of [-1, 1]) pen.line([[x + side * 2.5, y + way * i], [x + side * 4.6, y + way * (i - 1.6)]], .9, "#d9ffe6");
  pen.dot(x, y, 2.6, PINK, { thick: 1 });
}

export const GAMES = {
  hangup: { order: t("Auflegen!"), wall: "#bfe8c9", how: "cross pick", touch: "drag", miss: t("Immer noch dran."), start: (random, pace) => {
    const side = random() < .5 ? -1 : 1, homes = [side, -side].map(way => ({ x: 50 + way * (28 + random() * 6), y: 32 + random() * 10 }));
    return {
      ...homes[0], homes, hung: 0, held: false, up: false, clock: 0, base: 50, rest: 0,
      get there() { return Math.abs(this.x - this.base) < 14 && Math.abs(this.y - 59) < 15; },
      step(dt, hand, pen) {
        this.clock += dt;
        this.base = 50 + Math.sin(this.clock * 2.2) * 14 * (pace - 1);
        if (this.rest > 0) { this.rest -= dt; Object.assign(this, { x: this.base, y: 59 }); if (this.rest <= 0 && this.hung < 2) { Object.assign(this, homes[this.hung], { held: false }); noise.alarm(); } return; }
        const home = homes[this.hung];
        let drop = false;
        if (hand.mouse) {   // greifen, hinziehen, loslassen
          // Oder nur tippen: erst auf den Hörer, dann aufs Telefon
          if (hand.tap && this.up && Math.abs(hand.tap.x - this.base) < 22 && hand.tap.y > 48) { Object.assign(this, { x: this.base, y: 59 }); drop = true; }
          else if (hand.tap && Math.hypot(hand.tap.x - this.x, hand.tap.y - this.y) < 18) { this.held = true; noise.tick(); }
          if (this.held && hand.down) roam(this, hand, dt); else if (this.held && Math.hypot(this.x - home.x, this.y - home.y) < 7) { this.held = false; this.up = true; Object.assign(this, { x: home.x, y: home.y - 5 }); } else if (this.held) drop = true;
        } else { roam(this, hand, dt, 100); drop = hand.act; }
        if (!drop) return;
        this.held = this.up = false;
        if (this.there) { this.hung++; this.rest = .22; noise.boom(.3); noise.star(this.hung - 1); pen.burst(this.base, 56, GOLD, 16); } else { Object.assign(this, home); noise.refuse(); }
      },
      get over() { return this.hung === 2 && this.rest <= 0; },
      get score() { return this.hung / 2; },
      draw(pen) {
        const calling = this.rest <= 0 && this.hung < 2, shake = calling && !this.held ? Math.sin(this.clock * 45) * 1.2 : 0;
        pen.box(50, 96, 110, 14, "#a8623a");
        pen.art(PHONE, this.base, 72, 44);
        if (calling) {
          const x = 50 - Math.sign(homes[this.hung].x - 50) * 6;
          pen.box(x, 13, 78, 15, WHITE, { round: 7 });
          pen.shape([[homes[this.hung].x > 50 ? x + 24 : x - 24, 20], [homes[this.hung].x > 50 ? x + 32 : x - 32, 20], [homes[this.hung].x, 28]], WHITE, { thick: 1.2 });
          pen.box(homes[this.hung].x > 50 ? x + 28 : x - 28, 19, 9.5, 2.4, WHITE, { thick: 0 });
          pen.words(this.hung ? t("Rate mal, wer dran ist!") : t("Hallo, ich bin’s!"), x, 13.5, 8, { most: 70, loud: false });
        }
        const { ctx } = pen;
        for (const [wide, color] of [[3.4, INK], [1.6, "#b98a94"]]) { ctx.beginPath(); ctx.moveTo(this.base + 15, 86); ctx.quadraticCurveTo(this.x > 50 ? 98 : 74, 98, this.x + 9, this.y + 5); ctx.strokeStyle = color; ctx.lineWidth = wide; ctx.stroke(); }
        pen.art(RECEIVER, this.x + shake, this.y, 32, { turn: this.held || !calling ? 0 : shake * .06 });
      },
    };
  } },
  queue: { order: t("Deine Nummer!"), wall: "#ffe3a6", how: "tap", miss: t("Nummer verpasst."), start: (random, pace) => {
    const a = 1 + Math.floor(random() * 9), b = (a + 1 + Math.floor(random() * 7)) % 9 + 1, mine = a * 10 + b, near = mixed(random, [b * 10 + a, mine + 1, mine - 1, a * 10 + b % 9 + 1, (a % 9 + 1) * 10 + b]).filter((one, i, all) => one !== mine && one > 9 && one < 100 && all.indexOf(one) === i), at = 1 + Math.floor(random() * 4) + (pace > 1.2 ? 1 : 0);
    const calls = [...near, 11, 88, 23].filter(one => one !== mine).slice(0, 6);
    calls.splice(at, 0, mine);
    return {
      mine, calls, clock: 0, long: .52 / Math.sqrt(pace), hit: false, wrong: 0, sore: 0,
      get now() { return calls[Math.floor(this.clock / this.long)] ?? 0; },
      step(dt, hand, pen) {
        const before = this.now;
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 4);
        if (this.now !== before) noise.tick();
        if (!pressed(hand)) return;
        if (this.now === mine) { this.hit = true; noise.cash(); pen.burst(50, 28, GOLD, 26); } else { this.wrong++; this.sore = 1; noise.refuse(); }
      },
      get over() { return this.hit; },
      get score() { return this.hit ? clamp(1 - this.wrong * .55) : 0; },   // wer sich vordrängelt, steht wieder hinten
      draw(pen) {
        const shy = Math.sin(this.sore * 25) * this.sore * 3;
        pen.box(50, 90, 110, 24, "#c98a5e");
        pen.box(50 + shy, 28, 58, 38, "#3a3f58", { round: 5 });
        pen.box(50 + shy, 28, 50, 29, "#1e2233", { round: 3, thick: 1 });
        pen.words(String(this.now), 50 + shy, 29, 27, { color: this.hit ? "#7ed957" : "#ff5d73" });
        for (const [i, x] of [14, 86].entries()) pen.art(TIN, x, 74 + Math.sin(this.clock * 5 + i * 2) * .8, 24, { turn: i ? .08 : -.08 });
        pen.box(50, 72, 34, 32, WHITE, { round: 1, turn: -.05 });
        for (let i = 0; i < 7; i++) pen.dot(35.5 + i * 4.8, 57 - i * .25, 1.3, "#c98a5e", { thick: 0 });
        pen.words(t("Du bist"), 50, 63, 6, { most: 28, turn: -.05, loud: false });
        pen.words(String(mine), 50, 76, 20, { color: RED, turn: -.05 });
      },
    };
  } },
  lens: { order: t("Wo steht der Preis?"), wall: "#d8cfc2", how: "cross pick", touch: "drag", miss: t("Preis übersehen."), start: random => {
    const marks = [];   // drei rosa Stellen, der Haken steckt in der ersten
    while (marks.length < 3) { const x = 17 + random() * 66, y = 18 + Math.floor(random() * 13) * 5; if (Math.hypot(x - 50, y - 50) > 22 && marks.every(one => Math.hypot(one.x - x, one.y - y) > 27)) marks.push({ x, y }); }
    const [{ x, y }] = marks;
    const rows = Array.from({ length: 16 }, () => { const out = []; for (let at = 14; at < 82;) { const long = 3 + random() * 9; out.push([at, Math.min(86, at + long)]); at += long + 1.8; } return out; });
    return {
      x: 50, y: 50, spot: { x, y }, rows, found: false, wrong: 0, sore: 0, clock: 0, from: null, far: 0, stay: 0,
      step(dt, hand, pen) {
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 4);
        roam(this, hand, dt, 125, 14);
        // Mit dem Finger sucht man, indem man die Lupe herumzieht. Falsch ist nur, wer danebentippt, nicht wer beim Suchen loslässt.
        if (hand.tap) { this.from = hand.tap; this.far = this.stay = 0; this.x = clamp(hand.tap.x, 3, 97); this.y = clamp(hand.tap.y - (hand.touch ? 14 : 0), 3, 97); }
        const here = Math.hypot(this.x - x, this.y - y) < 12 || hand.touch && this.from && this.far < 6 && Math.hypot(this.from.x - x, this.from.y - y) < 9;   // der Finger selbst zählt auch
        if (this.from) { this.far = Math.max(this.far, Math.hypot(hand.x - this.from.x, hand.y - this.from.y)); this.stay = here ? this.stay + dt : 0; }
        if (!hand.act && !(this.from && (!hand.down || this.stay > .3))) return;
        const { from } = this;
        this.from = null;
        if (here) { this.found = true; this.x = x; this.y = y; noise.star(2); pen.burst(x, y, RED, 30); } else if (hand.act || from && this.far < 6) { this.wrong++; this.sore = 1; noise.refuse(); }
      },
      get over() { return this.found; },
      get score() { return this.found ? clamp(1 - this.wrong * .3) : 0; },
      draw(pen) {
        const { ctx } = pen, shy = Math.sin(this.sore * 25) * this.sore * 2, page = big => {
          pen.box(50, 50, 82, 92, "#fffdf6", { round: 1, thick: big ? 0 : 1.5 });
          rows.forEach((row, i) => { for (const [from, to] of row) if (marks.every(one => Math.abs(13 + i * 5 - one.y) > 2 || to < one.x - 6 || from > one.x + 6)) pen.line([[from, 13 + i * 5], [to, 13 + i * 5]], big ? 1.1 : 1.3, "#b9b2a8"); });
          marks.forEach((one, i) => { if (!big) pen.line([[one.x - 5, one.y], [one.x + 5, one.y]], 1.3, "#d98b98"); else if (i) pen.words(t("Danke!"), one.x, one.y, 3.6, { color: GREEN, most: 11 }); });
          if (big) { pen.words("*99 €", x, y - .6, 4.4, { color: RED }); pen.words(t("im Monat"), x, y + 2.6, 2.1, { color: RED, loud: false }); }
        };
        page(false);
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.x + shy, this.y, 17, 0, TURN);
        ctx.clip();
        ctx.translate(this.x + shy, this.y);
        ctx.scale(2.6, 2.6);
        ctx.translate(-this.x, -this.y);
        page(true);
        ctx.restore();
        pen.line([[this.x + shy + 12, this.y + 12], [this.x + 24, this.y + 24]], 6.4);
        pen.line([[this.x + shy + 13, this.y + 13], [this.x + 24, this.y + 24]], 3.4, "#c98a5e");
        pen.dot(this.x + shy, this.y, 17, "", { thick: 4.8 });
        pen.dot(this.x + shy, this.y, 17, "", { line: STEEL, thick: 2.2 });
      },
    };
  } },
  flap: { order: t("Flattern!"), wall: "#8ccbf5", how: "tap", miss: t("Abgestürzt."), start: (random, pace, fresh) => {
    // Oben, Mitte oder unten: Wer nur gleichmäßig flattert, trifft davon eins. Hinunter dauert es länger.
    const edge = () => random() < .5 ? 0 : 2, first = random() < .28 ? 1 : edge(), second = first === 1 ? edge() : random() < .5 ? 1 : first;
    const [one, two] = [first, second].map(at => [25, 49, 72][at] + random() * 2 - 1), sink = second > first ? 14 + (pace - 1) * 34 : 0;
    return {
      y: 48 + random() * 6, fall: -34, walls: [{ x: fresh && !sink ? 90 : 80, gap: one }, { x: (fresh ? 137 : 134) + sink, gap: two }], passed: 0, crashed: false, clock: 0, flap: 0,
      step(dt, hand, pen) {
        this.clock += dt;
        this.flap = Math.max(0, this.flap - dt * 5);
        if (pressed(hand)) { this.fall = -66; this.flap = 1; noise.swap(); }
        const slow = fresh ? .7 : 1;   // die ersten beiden Male fällt er langsamer
        this.fall += 185 * slow * dt;
        this.y += this.fall * slow * dt;
        if (this.y < 8) { this.y = 8; this.fall = 0; }
        for (const wall of this.walls) {
          const before = wall.x;
          wall.x -= 46 * Math.sqrt(pace) * dt;
          if (Math.abs(wall.x - 27) < 11 && Math.abs(this.y - wall.gap) > 16) this.crashed = true;
          if (before > 15 && wall.x <= 15 && !this.crashed) { this.passed++; noise.star(this.passed - 1); }
        }
        if (this.y > 88) this.crashed = true;
        if (this.crashed) { noise.boom(.4); noise.refuse(); pen.burst(27, this.y, WHITE, 26); }
      },
      get over() { return this.crashed || this.passed === 2; },
      get score() { return this.passed / 2; },
      draw(pen) {
        for (let i = 0; i < 3; i++) { const x = (i * 48 + 130 - this.clock * 14) % 144 - 20; for (const [a, b, r] of [[0, 0, 7], [8, 2, 5], [-8, 2, 5]]) pen.dot(x + a, 16 + i * 17 + b, r, "rgb(255 255 255 / .65)", { thick: 0 }); }
        for (const { x, gap } of this.walls) if (x > -20 && x < 120) { cactus(pen, x, gap + 22, 78 - gap); cactus(pen, x, gap - 22, 22 - gap - 6); }
        pen.box(50, 97, 110, 11, "#e6b36a");
        const beat = this.flap * 15 - 3, turn = clamp(this.fall / 260, -.35, .5), c = Math.cos(turn), s = Math.sin(turn);
        for (const side of [-1, 1]) pen.shape([[6, 0], [12, -7], [20, -9], [18, -4], [21, -2], [16, 1], [17, 4], [7, 5]].map(([a, b], i) => { const x = side * a, y = b + (i && i < 7 ? beat * a / 20 : 0) - 3; return [27 + x * c - y * s, this.y + x * s + y * c]; }), WHITE);
        pen.art(MAIL, 27, this.y, 20, { turn });
      },
    };
  } },
  tug: { order: t("Bei Grün drücken!"), wall: "#f2c6e6", how: "tap", miss: t("Zu oft bei Rot gedrückt."), start: (random, pace) => {
    const ends = [.6, 1.05, 1.7, 2.15, 9].map((end, i) => i < 4 ? end + random() * .1 : end);
    return {
      pulled: 0, clock: 0, tug: 0, sore: 0, shown: 0, wrong: 0,
      get green() { return ends.findIndex(end => this.clock < end) % 2 === 0; },
      step(dt, hand, pen) {
        const before = this.green;
        this.clock += dt;
        this.tug = Math.max(0, this.tug - dt * 6);
        this.sore = Math.max(0, this.sore - dt * 3);
        this.shown += (this.pulled - this.shown) * Math.min(1, dt * 10);
        if (this.green !== before) if (this.green) noise.pick(); else noise.alarm();
        this.pulled = Math.max(0, this.pulled - .25 * pace * dt);
        if (!pressed(hand) || this.tug > .2) return;   // so schnell greift niemand nach
        if (this.green) { this.pulled++; this.tug = 1; noise.land(); if (this.over) { noise.cash(); pen.burst(30, 60, GOLD, 40); } } else { this.pulled = Math.max(0, this.pulled - 2); this.wrong++; this.sore = 1; noise.refuse(); }
      },
      get over() { return this.pulled >= 6; },
      get score() { return clamp(this.pulled / 6 - Math.max(0, this.wrong - 1) * .2); },   // einmal zu spät losgelassen ist noch kein Beinbruch
      draw(pen) {
        const x = 61 - this.shown * 5.2 + Math.sin(this.sore * 25) * this.sore * 2, { green } = this;
        pen.box(50, 94, 110, 22, "#b06a9b");
        pen.box(50, 16, 40, 18, "#3a3f58", { round: 9 });
        pen.dot(41, 16, 6, green ? "#55303d" : "#ff5d73");
        pen.dot(59, 16, 6, green ? "#7ed957" : "#2f4a3a");
        pen.line([[22, 65], [x - 10, 65 + (green ? this.tug : 3) * 1.5]], 4);
        pen.line([[22, 65], [x - 10, 65 + (green ? this.tug : 3) * 1.5]], 2, "#f3d9a4");
        pen.line([[31, 80], [31, 88]], 2, WHITE);
        pen.art(TIN, 14 - this.tug * 3, 66, 32, { turn: -.12 - this.tug * .15 });
        pen.art(TIN, x + 22, 66, 32, { turn: green ? .02 : .2 });
        pen.art(CROWN, x + 22 + (green ? 0 : 3), 46, 19, { turn: green ? 0 : .2 });
        pen.art(CASE, x, 68, 27, { turn: Math.sin(this.clock * 20) * .03 });
      },
    };
  } },
  scratch: { order: t("Freirubbeln!"), wall: "#a5e3c4", how: "cross", touch: "swipe", miss: t("Zu wenig freigerubbelt."), start: random => {
    const WIDE = 11, HIGH = 6, spots = Array.from({ length: WIDE * HIGH }, (_, i) => ({ x: 18 + i % WIDE * 6.4, y: 37 + Math.floor(i / WIDE) * 6.4 })), lucky = random() < .5;
    return {
      x: 50, y: 53, spots, clear: new Set(), prize: lucky ? [MEAT, MEAT, MEAT] : mixed(random, [MEAT, BUG, LETTER]), lucky,
      step(dt, hand, pen) {
        const { x, y } = this, before = this.clear.size;
        roam(this, hand, dt, 120, 10);
        for (let k = 1; k < 5; k++) spots.forEach((spot, i) => { if (Math.hypot(spot.x - x - (this.x - x) * k / 4, spot.y - y - (this.y - y) * k / 4) < 9) this.clear.add(i); });
        if (this.clear.size > before) { noise.key(); pen.burst(this.x, this.y, "#aebbc4", 2); }
        if (this.over) { if (lucky) noise.cash(); else noise.star(1); pen.burst(50, 53, GOLD, 30); }
      },
      get over() { return this.score === 1; },
      get score() { return clamp(this.clear.size / spots.length / .85); },
      draw(pen) {
        pen.box(50, 50, 88, 70, GOLD, { round: 5 });
        pen.words(t("MEGA-LOS"), 50, 24.5, 11, { color: RED, most: 70 });
        pen.box(50, 53, 74, 41, WHITE, { round: 3 });
        this.prize.forEach((art, i) => pen.art(art, 27 + i * 23, 50, 19));
        pen.words(lucky ? t("Gewinn: eine Niete") : t("Niete"), 50, 67, 7, { most: 66, loud: false });
        spots.forEach(({ x, y }, i) => { if (!this.clear.has(i)) pen.box(x, y, 7.2, 7.2, i % 2 ? "#b6c3cb" : "#c3cfd6", { thick: 0, round: 1.5 }); });
        pen.box(50, 53, 74, 41, "", { round: 3 });
        pen.words("0190-", 50, 80, 6, { loud: false });
        pen.dot(this.x, this.y, 8.5, "#ffe27a");
        pen.dot(this.x, this.y, 6, "", { line: "#c98a00", thick: 1 });
        pen.words("€", this.x, this.y + .4, 8, { color: "#a86a00" });
      },
    };
  } },
  rocket: { order: t("Rechtzeitig verkaufen!"), wall: "#1f3a4d", how: "tap", miss: game => game.fell ? t("Zu spät verkauft.") : t("Zu früh verkauft."), start: (random, pace) => {
    const end = 1.15 + random() * 1.65, hot = .5 / pace ** .3, high = clock => (Math.min(clock, end) / end) ** 1.5;
    return {
      end, clock: 0, sold: 0, fell: 0, high,
      get hot() { return this.clock > end - hot && !this.fell; },
      step(dt, hand, pen) {
        const before = this.clock;
        this.clock += dt;
        if (Math.floor(this.clock / .12) > Math.floor(before / .12)) (this.hot ? noise.alarm : noise.tick)();
        if (pressed(hand)) { this.sold = this.clock; noise.cash(); pen.burst(14 + this.clock * 26, 78 - high(this.clock) * 58, GOLD, 34); } else if (this.clock >= end) { this.fell = 1; noise.boom(.9); pen.burst(14 + end * 26, 20, RED, 40); }
      },
      get over() { return Boolean(this.sold || this.fell); },
      get score() { return this.fell || !this.sold ? 0 : this.sold > end - hot ? 1 : this.sold > end - hot - .15 ? .6 : .2; },
      draw(pen) {
        for (let i = 0; i < 5; i++) pen.line([[8, 20 + i * 14.5], [94, 20 + i * 14.5]], .5, "#3f6d86");
        const now = Math.min(this.sold || this.clock, end), curve = Array.from({ length: 25 }, (_, i) => { const at = now * i / 24; return [14 + at * 26, 78 - high(at) * 58]; }), [x, y] = curve.at(-1), shy = this.hot && !this.sold ? Math.sin(this.clock * 70) * 1.6 : 0;
        if (this.hot && !this.sold) pen.box(50, 50, 100, 100, "rgb(224 48 79 / .28)", { thick: 0 });
        pen.shape([...curve, [x, 78], [14, 78]], this.fell ? "rgb(224 48 79 / .35)" : "rgb(126 217 87 / .3)", { thick: 0 });
        pen.line(curve, 4.4);
        pen.line(this.fell ? [...curve, [x + 5, 78]] : curve, 2.2, this.fell ? RED : "#7ed957");
        if (!this.fell) { pen.line([[x - 4 + shy, y + 5], [x - 9 - Math.sin(this.clock * 60) * 2 + shy, y + 12]], 4, this.hot ? RED : GOLD); pen.art(ROCKET, x + shy, y, 23, { turn: .62 }); } else pen.art(ROCKET, x + 6, 74, 23, { turn: 2.9 });
        pen.box(50, 91, 58, 12, INK, { round: 6 });
        pen.box(50, 89.5, 58, 12, this.sold ? "#7ed957" : this.hot ? GOLD : RED, { round: 6 });
        pen.words(t("VERKAUFEN"), 50, 90, 8, { color: this.hot || this.sold ? INK : WHITE, most: 50 });
      },
    };
  } },
  jam: { order: t("Halten, nicht reißen!"), wall: "#c3d3f7", how: "hold", miss: game => game.torn ? t("Zerrissen.") : t("Steckt noch fest."), start: (random, pace) => ({
    out: 0, strain: 0, grip: 0, torn: false, clock: 0,
    step(dt, hand, pen) {
      const before = this.out;
      this.clock += dt;
      this.grip = hand.down ? this.grip + dt : 0;   // erst muss man es richtig zu fassen bekommen
      if (this.grip > .1) { this.out += .92 * dt; this.strain += 2.1 * pace * dt; } else this.strain = Math.max(0, this.strain - 3.6 * dt);
      if (Math.floor(this.out * 12) > Math.floor(before * 12)) noise.key();
      if (this.strain > 1) { this.torn = true; noise.rattle(); noise.refuse(); pen.burst(50, 50, WHITE, 40); }
      if (this.out >= 1 && !this.torn) { noise.star(2); pen.burst(50, 20, GOLD, 24); }
    },
    get over() { return this.torn || this.out >= 1; },
    get score() { return this.torn ? Math.min(.4, this.out * .5) : clamp(this.out); },
    draw(pen) {
      const top = 52 - this.out * 40, shy = this.strain > .6 ? Math.sin(this.clock * 60) * (this.strain - .5) * 2 : 0, x = 44 + shy, wave = clamp(1 - this.out) * 3;
      if (this.torn) pen.shape([[22, top - 8], [66, top - 8], [66, top + 9], [58, top + 4], [50, top + 11], [42, top + 5], [33, top + 11], [22, top + 6]], WHITE);
      pen.shape([[x - 22, this.torn ? 47 : top], ...this.torn ? [[x - 12, 43], [x - 2, 48], [x + 9, 42]] : [], [x + 22, this.torn ? 47 : top + wave], [x + 22 - wave, 62], [x - 22 + wave, 62]], WHITE);
      if (!this.torn) for (let y = top + 7; y < 56; y += 5) pen.line([[x - 15, y], [x + (y % 2 ? 14 : 8), y + wave * .5]], 1.3, "#b9c3d6");
      pen.box(44, 74, 74, 34, "#e9dfc8", { round: 5 });
      pen.box(44, 60, 56, 6, INK, { round: 2 });
      pen.box(44, 82, 50, 6, "#c9bda1", { round: 2, thick: 1 });
      pen.dot(70, 70, 2.4, Math.sin(this.clock * 14) > 0 ? RED : "#7a2030", { thick: 1 });
      if (this.grip > .1) { pen.dot(24 + shy, top + 6, 4.5, "#ffd9a0"); pen.dot(64 + shy, top + 6, 4.5, "#ffd9a0"); }
      pen.box(92, 50, 8, 72, WHITE);
      pen.box(92, 24, 8, 20, PINK, { round: 1, thick: 0 });
      const high = 71 * clamp(this.strain);
      if (high > 1) pen.box(92, 85.5 - high / 2, 6, high, this.strain > .72 ? RED : this.strain > .45 ? GOLD : GREEN, { thick: 0, round: 1 });
      pen.box(92, 50, 8, 72, "");
    },
  }) },
  bingo: { order: t("Reihe vollmachen!"), wall: "#ffb59e", how: "cross pick", miss: t("Keine volle Reihe."), start: random => {
    const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]], line = lines[Math.floor(random() * 8)], miss = line[Math.floor(random() * 3)], marked = new Set(line.filter(at => at !== miss));
    const wins = set => [...Array(9).keys()].filter(at => !set.has(at) && lines.some(one => one.includes(at) && one.every(other => other === at || set.has(other))));
    for (const more of mixed(random, [0, 1, 2, 3, 4, 5, 6, 7, 8])) if (marked.size < 4 && more !== miss && !marked.has(more) && wins(new Set([...marked, more])).length === 1) marked.add(more);
    const words = mixed(random, ["WOW", "VIP", "SALE", "-90 %", "GRATIS", "!!!", "€€€", "100 %", "TOP"]), free = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(at => at !== miss && !marked.has(at));
    return {
      spots: words.map((text, i) => ({ x: 26 + i % 3 * 24, y: 36 + Math.floor(i / 3) * 23, text })), on: free[Math.floor(random() * free.length)], line, miss, marked, wrong: 0, sore: 0, done: false,
      step(dt, hand, pen) {
        this.sore = Math.max(0, this.sore - dt * 4);
        const at = pick(this, hand, 12);
        if (at < 0 || marked.has(at)) return;
        if (at === miss) { this.done = true; noise.star(2); noise.cash(); pen.burst(this.spots[at].x, this.spots[at].y, GOLD, 30); } else { this.wrong++; this.sore = 1; noise.refuse(); }
      },
      get over() { return this.done || this.wrong > 1; },
      get score() { return this.done ? clamp(1 - this.wrong * .4) : 0; },
      draw(pen, hand) {
        const shy = Math.sin(this.sore * 25) * this.sore * 2;
        pen.box(50 + shy, 51, 82, 86, WHITE);
        pen.words("BINGO", 50 + shy, 16, 14, { color: RED });
        this.spots.forEach(({ x, y, text }, i) => {
          if (!hand.mouse && i === this.on) pen.frame(x + shy, y, 23, 22);
          pen.box(x + shy, y, 22, 21, "#fff3dd", { round: 2, thick: 1 });
          pen.words(text, x + shy, y + .5, 7.5, { most: 18, loud: false });
          if (marked.has(i) || this.done && i === miss) { pen.dot(x + shy, y, 8.4, "rgb(224 48 79 / .72)", { thick: 1.2 }); pen.dot(x + shy, y, 5.6, "", { line: "#ffb0c0", thick: .9 }); }
        });
        if (this.done) pen.line([this.spots[line[0]], this.spots[line[2]]].map(({ x, y }) => [x, y]), 3.4, GOLD);
      },
    };
  } },
  quit: { order: t("Halten zum Kündigen!"), wall: "#c3d3f7", how: "hold", miss: t("Zu früh losgelassen."), start: random => ({
    // Erst steht das Falsche auf dem Knopf. Wer blind schon draufhält, muss noch einmal loslassen.
    clock: 0, flips: .35 + random() * .35, full: 0, was: false, held: false, sore: 0, fooled: "",
    get ready() { return this.clock > this.flips; },
    step(dt, hand, pen) {
      const before = this.full, was = this.ready, inside = !hand.mouse || Math.abs(hand.x - 50) < 42 && Math.abs(hand.y - 64) < 20;
      this.clock += dt;
      this.sore = Math.max(0, this.sore - dt * 2.5);
      if (this.ready && !was) noise.shuffle();
      if (hand.down && !this.was && inside) { if (this.ready) { this.held = true; this.fooled = ""; noise.land(); } else { this.fooled = t("Um 1 Jahr verlängert!"); this.sore = 1; noise.cash(); } }
      if (!hand.down && this.held) { this.held = false; this.full = 0; this.sore = 1; this.fooled = t("Schön, dass du bleibst!"); noise.refuse(); }
      this.was = hand.down;
      if (!this.held) return;
      this.full = Math.min(1, this.full + dt / (this.full > .86 ? 3 : 1.4));   // die letzten Prozent dauern natürlich am längsten
      if (Math.floor(this.full * 14) > Math.floor(before * 14)) noise.tick();
      for (const [at] of BAITS) if (before < at && this.full >= at) noise.alarm();
      if (this.over) { noise.boom(.5); noise.star(2); pen.burst(50, 64, GREEN, 40); }
    },
    get over() { return this.full === 1; },
    get score() { return this.over ? 1 : this.full > .55 ? .6 : 0; },
    draw(pen) {
      const { full, ready, sore } = this, shy = Math.sin(sore * 25) * sore * 2, turn = clamp((this.clock - this.flips) / .16), flat = ready ? Math.max(.08, Math.abs(turn * 2 - 1)) : 1, right = turn > .5, down = this.held || this.was ? 3 : 0, bait = BAITS.findLast(([at]) => full >= at);
      if (bait && !this.over) {
        const pop = 1 + clamp(1 - (full - bait[0]) * 9) * .25, late = bait[0] > .8;
        pen.box(50, 22, 88 * pop, 24 * pop, late ? RED : GOLD, { round: 4, turn: late ? -.05 : .03 });
        pen.words(bait[1], 50, 22.6, (late ? 19 : 10.5) * pop, { most: 80, color: late ? WHITE : INK, turn: late ? -.05 : .03 });
      } else {
        pen.box(50 + shy, 22, 84, 24, WHITE, { round: 3 });
        pen.words(this.over ? t("Gekündigt.") : this.fooled || t("Dein Abo: 1 Jahr"), 50 + shy, 22.5, 9.5, { most: 76, color: this.fooled ? RED : INK, loud: false });
      }
      pen.box(50, 69, 86, 34, right ? "#5d7f91" : "#a01530", { round: 9 });
      pen.box(50, 64 + down, 86, 34 * flat, right ? WHITE : RED, { round: 9 });
      if (right && full > .02) { pen.ctx.save(); pen.ctx.beginPath(); pen.ctx.roundRect(7, 47 + down, 86, 34, 9); pen.ctx.clip(); pen.box(7 + 43 * full, 64 + down, 86 * full, 34, this.over ? "#7ed957" : "#a5e3c4", { thick: 0, round: 0 }); pen.ctx.restore(); pen.box(50, 64 + down, 86, 34, "", { round: 9 }); }
      if (flat > .5) pen.words(right ? t("KÜNDIGEN") : t("VERLÄNGERN"), 50, 61 + down, 13, { most: 74, color: right ? INK : WHITE });
      if (right && flat > .5) pen.words(Math.floor(full * 100) + " %", 50, 73.5 + down, 8, { loud: false });
    },
  }) },
};
