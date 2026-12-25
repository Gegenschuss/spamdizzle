// Das Gewimmel bei Klickbetrug: Trümmer mit Schwerkraft, der Haufen am Boden und alle, die mitklopfen und wegtragen. Rein fürs Auge, gerechnet wird in clicker.js.

import { ART, INK, LETTER, MAIL, paint } from "./art.js";
import { HOME, WIDE } from "./clicker.js";
import { BLUE, GEAR, GIFT, GLASS, GOLD, GREEN, MINT, RED, STEEL, TIN, WHITE, WOOD } from "./clicker-firms.js";
import { el } from "./core.js";

export const FLOOR = 500, MOUTH = [118, 450];   // hier unten läuft alles herum, und da wird gegessen
const PULL = 900, CELL = 36, TURNS = 12, STRIP = 8, TALL = 250, ROWS = WIDE / STRIP;   // Schwerkraft, Bilderbogen (Kästchen, Drehungen), der Haufen in schmalen Streifen
/** Alles, was herumfliegt. Jedes gibt es fertig gemalt in zwölf Drehungen. */
const BITS = {
  meat: ART[0], letter: LETTER, tin: [["M20 20H80V84H20Z", GOLD], ...TIN.slice(1)], para: [["M64 26Q50 10 38 24Q32 38 50 46Q70 54 62 68Q50 82 36 66M36 44Q26 58 46 66M64 56Q74 42 54 34", "", INK, 15], ["M64 26Q50 10 38 24Q32 38 50 46Q70 54 62 68Q50 82 36 66M36 44Q26 58 46 66M64 56Q74 42 54 34", "", GOLD, 7]],
  mail: MAIL, pill: ART[1], packet: ART[5], coin: [["M50 8A42 42 0 1 1 49.900 8Z", GOLD, INK, 9], ["M50 28V72M38 38H58M38 60H58", "", INK, 8]], token: [["M50 8A42 42 0 1 1 49.900 8Z", GREEN, INK, 9], ["M34 56A18 18 0 0 1 60 34M66 44A18 18 0 0 1 40 66", "", WHITE, 9]],
  stamp: [["M14 10H86V90H14Z", WHITE, INK, 8], ["M30 28H70V72H30Z", RED, INK, 0]], window: [["M10 10H90V90H10Z", GLASS, INK, 11], ["M50 10V90M10 50H90", "", INK, 8]], brick: [["M6 26H94V74H6Z", "#d4624a", INK, 9]], plank: [["M4 38H96V62H4Z", WOOD, INK, 9]],
  balcony: [["M6 34H94V50H6Z", STEEL, INK, 8], ["M14 50V86M32 50V86M50 50V86M68 50V86M86 50V86M8 88H92", "", INK, 8]], paper: [["M22 10H78V90H22Z", WHITE, INK, 8], ["M34 32H66M34 50H66M34 68H52", "", "#8fa3ad", 7]],
  candy: [["M30 30H70V70H30ZM30 40L8 26V74L30 60M70 40L92 26V74L70 60", "#7fcf5a", INK, 9]], arrow: [["M24 6L78 58L54 60L68 90L54 96L40 66L24 82Z", WHITE, INK, 9]], ear: [["M10 40Q10 18 30 22L40 38H60L70 22Q90 18 90 40Q50 74 10 40Z", RED, INK, 9]], fork: GEAR.fork[2],
  rocket: [["M50 4Q74 26 68 70H32Q26 26 50 4Z", RED, INK, 8], ["M32 52L14 80L34 74M68 52L86 80L66 74", GOLD, INK, 7], ["M50 36h.1", "", GLASS, 20], ["M40 74Q50 100 60 74Z", "#ff9a5a", INK, 5]],
  red: [["M20 34H80V66H20Z", RED, INK, 0]], gold: [["M20 34H80V66H20Z", GOLD, INK, 0]], mint: [["M20 34H80V66H20Z", MINT, INK, 0]], blue: [["M20 34H80V66H20Z", BLUE, INK, 0]], smoke: [["M50 14A36 36 0 1 1 49.900 14Z", "#fff6f2cc", INK, 0]],
  shard0: [["M10 20L90 8L80 90L22 84Z", STEEL, INK, 9]], shard1: [["M10 40L60 8L92 60L40 92Z", STEEL, INK, 9]], shard2: [["M8 12H92L70 88H30Z", STEEL, INK, 9]], shard3: [["M20 8L88 30L74 92L8 70Z", STEEL, INK, 9]],
};
const NAMES = Object.keys(BITS), RUBBLE = ["letter", "mail", "token", "coin", "stamp", "window", "brick", "plank", "paper", "pill", "packet", "balcony", "shard0", "shard1", "shard2", "shard3", "shard0", "shard2"].map(name => NAMES.indexOf(name)), PAPER = ["red", "gold", "mint", "blue"].map(name => NAMES.indexOf(name)), at = name => NAMES.indexOf(name);
const OFF = 0, DROP = 1, AIM = 2, GLIT = 3, SINK = 4;   // nichts, Trümmer (landet im Haufen), Geschoss (trifft), Glitzer (verschwindet), im Sog des Lochs
/** Höchstens so viele stehen da, so viele Sekunden braucht jeder von einem Wurf zum nächsten, so groß ist jeder, und von dort kommen neue ins Bild */
const MOST = { oma: 14, intern: 27, shred: 5, bots: 32, call: 8, cloud: 6, tube: 6, chain: 18, law: 6, data: 9, past: 7, hole: 1, card: 12 }, EVERY = { oma: 1.5, intern: .7, shred: .22, bots: .85, call: 1.7, cloud: .3, tube: .6, chain: 2.6, law: 1.6, data: 1.3, past: 1.1, card: 9 };
const SIZE = { cloud: 74, intern: 32, bots: 34, call: 42, tube: 58, chain: 30, law: 46, data: 62, past: 46, card: 56 }, ENTRY = { oma: [560, 0], bots: [0, -560], cloud: [-640, 0], chain: [0, -420], shred: [-520, 0], intern: [420, 0], past: [0, -300], card: [0, 260], law: [520, 0] }, BIG = 10;
const troop = (n, most) => n < 3 ? n : Math.min(most, Math.round(2 + (most - 2) * Math.log(n / 2) / Math.log(35)));   // die ersten kommen einzeln, bei siebzig ist es voll
const HOLE = [520, 178], PLACES = { cannon: [566, 74], viking: [508, 66], three: [458, 44] };   // das Loch, und wo die drei Leihgaben stehen (x, Größe)
const rand = (a, b) => a + Math.random() * (b - a), any = list => list[Math.floor(Math.random() * list.length)];

export class Crowd {
  /** cap: so viele Teile höchstens. hit(x, y, big): Es hat eingeschlagen. calm: ein Zehntel davon und kein Wackeln */
  constructor({ cap = 900, calm = false, hit = () => {}, ate = () => {} }) {
    Object.assign(this, { cap, calm, hit, ate, quality: 1, wild: 0, goal: 0, clock: 0, rockets: 0, big: {}, gold: 0, flashes: [], rings: [], spot: HOME, alive: 0, folk: [], runners: [], still: false, asleep: false, scale: 1, hole: 0, wide: 280 });
    for (const name of ["x", "y", "vx", "vy", "turn", "spin", "size", "age", "long"]) this[name] = new Float32Array(cap);
    this.kind = new Uint8Array(cap); this.mode = new Uint8Array(cap); this.next = 0;
    this.high = new Float32Array(ROWS);
    this.heap = el("canvas"); this.sheet = el("canvas");
  }
  /** Bilderbogen und Haufen in der neuen Größe */
  fit(scale) {
    const cell = this.cell = Math.ceil(CELL * scale), c = this.sheet.getContext("2d");
    this.scale = scale;
    this.sheet.width = cell * TURNS; this.sheet.height = cell * NAMES.length;
    NAMES.forEach((name, row) => this.cut(row, () => paint(c, BITS[name], false)));
    this.heap.width = Math.ceil(WIDE * scale); this.heap.height = Math.ceil(TALL * scale);
    this.ground = this.heap.getContext("2d");
    this.high.fill(0);
    this.people = {};
    for (const name of Object.keys(MOST)) this.people[name] = this.figure(GEAR[name][2], SIZE[name] || 44);
    for (const [name, [, size]] of Object.entries(PLACES)) this.people[name] = this.figure(GIFT[name][2], size);
    this.people.gold = this.figure([["M34 82V98M66 82V98", "", INK, 9], ...BITS.tin], 34);
    this.people.tin = this.figure([["M34 82V98M66 82V98", "", INK, 9], ...TIN], 34);
  }
  /** Malt eine Zeile des Bogens: dasselbe Teil in jeder Drehung */
  cut(row, draw) { const { cell } = this, c = this.sheet.getContext("2d"); for (let i = 0; i < TURNS; i++) { c.setTransform(1, 0, 0, 1, (i + .5) * cell, (row + .5) * cell); c.rotate(i / TURNS * Math.PI * 2); c.scale(cell / 142, cell / 142); c.translate(-50, -50); draw(); } }
  /** Die Scherben sind aus der Firma selbst: vier Stücke aus ihrem Bild */
  tear(picture, [left, top, w, h]) {
    const c = this.sheet.getContext("2d"), one = picture.width / 300;
    for (let n = 0; n < 4; n++) {
      const row = at("shard" + n), x = (left + w * rand(.1, .6)) * one, y = (top + h * rand(.15, .6)) * one, path = new Path2D(BITS["shard" + n][0][0]);
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, row * this.cell, this.sheet.width, this.cell);
      this.cut(row, () => { c.save(); c.fillStyle = STEEL; c.fill(path); c.clip(path); c.drawImage(picture, x, y, 70 * one, 70 * one, 0, 0, 100, 100); c.restore(); c.strokeStyle = INK; c.lineWidth = 8; c.lineJoin = "round"; c.stroke(path); });
    }
  }
  figure(shapes, size) { const one = el("canvas", { width: Math.ceil(size * this.scale), height: Math.ceil(size * this.scale) }), c = one.getContext("2d"); c.scale(one.width / 100, one.height / 100); c.translate(7, 5); c.scale(.86, .86); paint(c, shapes); return one; }
  get room() { return this.cap * this.quality * (this.calm ? .1 : .3 + .7 * this.wild); }

  // --- Teile ---
  put(kind, mode, x, y, vx, vy, size, long, spin = 0) {
    if (this.alive >= this.room) return -1;
    let i = this.next;
    while (this.mode[i] !== OFF) i = (i + 1) % this.cap;
    this.next = (i + 1) % this.cap;
    this.alive++;
    this.kind[i] = kind; this.mode[i] = mode; this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy; this.size[i] = size; this.long[i] = long; this.age[i] = 0; this.spin[i] = spin; this.turn[i] = Math.random() * TURNS;
    return i;
  }
  /** Trümmer brechen heraus */
  chip(x, y, many, power = 1, list = RUBBLE) { for (let i = 0; i < many; i++) { const a = rand(-2.7, -.44), v = rand(90, 330) * power; this.put(any(list), DROP, x, y, Math.cos(a) * v, Math.sin(a) * v, rand(15, 27), 6, rand(-16, 16)); } }
  glitter(x, y, many, power = 1) { for (let i = 0; i < many; i++) { const a = rand(0, 6.3), v = rand(60, 300) * power; this.put(any(PAPER), GLIT, x, y, Math.cos(a) * v, Math.sin(a) * v - 80, rand(10, 18), rand(.5, 1.1), rand(-20, 20)); } }
  /** Ein Geschoss, das nach long Sekunden genau dort ankommt */
  shoot(name, x, y, [tx, ty], long, size, spin = 0) { return this.put(at(name), AIM, x, y, (tx - x) / long, (ty - y) / long - .5 * PULL * long, size, long, spin); }
  aim(spread = 1) { const [x, y] = this.spot; return [x + rand(-.42, .42) * this.wide * spread, y + rand(-90, 90) * spread]; }

  // --- Haufen ---
  /** So hoch darf er an dieser Stelle werden: in der Mitte am höchsten, vor dem Maul bleibt es frei */
  limit(col) { const x = (col * STRIP - 330) / 135; return Math.min(TALL - 30, this.goal * 165 * Math.exp(-x * x)); }
  top(x) { return this.high[Math.max(0, Math.min(ROWS - 1, Math.floor(x / STRIP)))]; }
  land(i) {
    let col = Math.max(0, Math.min(ROWS - 1, Math.floor(this.x[i] / STRIP)));
    const { high } = this, size = this.size[i];
    for (let n = 0; n < 6; n++) { const l = col > 0 ? high[col - 1] : 1e9, r = col < ROWS - 1 ? high[col + 1] : 1e9; if (high[col] <= Math.min(l, r) + 7) break; col += l < r ? -1 : 1; }   // rutscht den Hang hinunter
    if (high[col] < this.limit(col)) {
      this.stamp(i, col * STRIP + STRIP / 2, FLOOR - high[col] - size * .22);
      for (let c = Math.max(0, col - 1); c <= Math.min(ROWS - 1, col + 1); c++) high[c] += size * (c === col ? .2 : .1);
    }
    this.kill(i);
  }
  stamp(i, x, y) { const { cell, scale } = this, w = this.size[i] * 1.4 * scale; this.ground.drawImage(this.sheet, (Math.floor(this.turn[i]) % TURNS + TURNS) % TURNS * cell, this.kind[i] * cell, cell, cell, x * scale - w / 2, (y - FLOOR + TALL) * scale - w / 2, w, w); }
  /** Jemand nimmt etwas weg: Der Streifen sackt ab */
  dig(x, much) {
    const from = Math.max(0, Math.floor(x / STRIP) - 1), { high, scale } = this;
    for (let col = from; col < Math.min(ROWS, from + 3); col++) { high[col] = Math.max(0, high[col] - much); this.ground.clearRect(Math.floor(col * STRIP * scale), 0, Math.ceil(STRIP * scale), Math.max(0, (TALL - high[col] - (high[col] ? 13 : 0)) * scale)); }
  }
  /** Es schlägt in den Haufen ein, und er spritzt auf */
  splash(x, many) { for (let i = 0; i < many; i++) { const px = x + rand(-50, 50), top = this.top(px); if (top < 6) continue; this.dig(px, 5); this.put(any(RUBBLE), DROP, px, FLOOR - top, rand(-190, 190), rand(-520, -220), rand(13, 24), 6, rand(-16, 16)); } for (const one of this.runners) if (Math.abs(one.x - x) < 130) one.joy = .7; }

  // --- Leute ---
  /** n: so oft gekauft */
  hire(name, n) {
    this.big[name] = n >= BIG;   // ab zehn wird aus einer Sorte etwas Großes
    if (name === "hole") { this.hole = n && Math.min(8, 1 + Math.log2(n)); return; }
    if (!MOST[name]) return;
    const want = Math.min(this.calm ? 3 : 99, troop(n, MOST[name])), here = this.folk.filter(one => one.name === name).length;
    for (let i = here; i < want; i++) this.folk.push({ ...this.place(name, i), come: this.calm ? 0 : 1 + i % 3 * .12, from: ENTRY[name] || [300, 0] });
    if (want < here) { let gone = here - want; this.folk = this.folk.filter(one => one.name !== name || gone-- <= 0); }
  }
  place(name, i) {
    const one = { name, i, wait: rand(.1, 1), act: 0, phase: rand(0, 6), flip: i % 2 ? -1 : 1, born: 0, x: 0, y: 0 };
    const half = i >> 1, side = i % 2, row = [0, 8, 15, 21, 26, 30].findLastIndex(from => i >= from);
    Object.assign(one, {
      oma: { x: side ? 452 + half * 21 : 214 - half * 7, y: FLOOR - 4 - half % 3 * 13 }, bots: { x: 236 + i % 8 * 30, y: FLOOR - 96 + Math.floor(i / 8) * 16, px: 330 + (i - [0, 8, 15, 21, 26, 30][row] - (7 - row) / 2) * 31, py: FLOOR - 8 - row * 25, flip: 1 }, call: { x: 574 - side * 40, y: 250 + half * 38, flip: -1 },
      cloud: { x: 150 + i * 66, y: 172 + side * 22, px: 50 + i * 100, py: 160 + side * 14, flip: 1 }, shred: { x: 260 + i * 60, y: FLOOR - 18 }, tube: { x: 176 + i * 58, y: FLOOR - 56 - side * 10, px: 214 + i * 38, py: FLOOR - 40 - i * 9, flip: i < 3 ? 1 : -1 },
      law: { x: 226 + i * 50, y: FLOOR - 26, flip: i < 3 ? 1 : -1 }, data: { x: 474 + i % 3 * 46, y: FLOOR - 50 - Math.floor(i / 3) * 54, flip: 1 }, past: { x: 150 + i * 50, y: 146 + i % 3 * 12, flip: 1 }, card: { x: 168 + i * 36, y: FLOOR - 34 - side * 8, flip: 1 }, chain: { flip: 1 }, intern: { u: rand(0, 1), o: rand(-.42, .42) },
    }[name]);
    return one;
  }
  /** Träger rennen zwischen Haufen und Maul hin und her */
  carriers(want) {
    while (this.runners.length < want) this.runners.push({ x: rand(200, 460), y: rand(-14, 6), to: 0, load: -1, up: 0, fast: rand(110, 230), phase: rand(0, 6), trip: 0, joy: 0 });
    if (this.runners.length > want) this.runners.length = want;
  }
  live(dt) {
    const [sx, sy] = this.spot, lazy = this.still;
    for (const one of this.folk) {
      one.born = Math.min(1, one.born + dt * 4); if (one.come > 0) one.come = Math.max(0, one.come - dt * 1.5); one.act = Math.max(0, one.act - dt * 4); one.phase += dt * 7;
      if (one.name === "intern") { if (!this.asleep && !lazy) one.u = (one.u + dt * .1) % 1; if (this.big.intern) { one.x = sx + (Math.floor(one.i / 9) - 1) * 66; one.y = sy + 150 - one.i % 9 * 27; } else { one.x = sx + one.o * this.wide; one.y = sy + 140 - one.u * 230; } }
      if (one.px && this.big[one.name]) { const go = Math.min(1, dt * 4); one.x += (one.px - one.x) * go; one.y += (one.py - one.y) * go; } else if (one.name === "cloud") one.x += Math.sin(one.phase * .1 + one.i) * 14 * dt;
      if (one.name === "chain") { const a = this.clock * (this.calm ? .1 : .8) + one.i * .349; one.x = sx + Math.cos(a) * 196; one.y = sy + 20 + Math.sin(a) * 74; one.far = Math.sin(a) < 0; }   // der Kettenbrief kreist um die Firma
      if (one.name === "shred" && !lazy) { one.x += one.flip * (this.big.shred ? 190 : 95) * dt; if (one.x > 520 || one.x < 190) one.flip = one.x > 520 ? -1 : 1; }
      if (lazy || one.name === "intern" && this.asleep) continue;
      one.wait -= dt * (.7 + this.wild * .8);
      if (one.wait > 0) continue;
      one.wait = EVERY[one.name] * rand(.7, 1.3); one.act = 1;
      if (one.name === "oma") this.shoot("candy", one.x, one.y - 20 - (one.up || 0), this.aim(.8), rand(.6, .9), 17, 14);
      if (one.name === "bots") this.shoot("arrow", one.x, one.y - 18, this.aim(.9), .32, 17);
      if (one.name === "cloud") this.shoot("mail", one.x + rand(-24, 24), one.y + 12, [one.x + (sx - one.x) * .5 + rand(-40, 40), sy + rand(-90, 60)], .42, 19, 6);
      if (one.name === "intern") { this.chip(one.x, one.y - 12, 1 + Math.round(this.wild), .6); this.hit(one.x, one.y, .2); }
      if (one.name === "shred") { this.dig(one.x, 1.5); this.glitter(one.x, FLOOR - 40, 3 + Math.round(this.wild * 4), .9); }
      if (one.name === "tube") this.shoot(any(["packet", "mail", "pill"]), one.x, one.y - 50, this.aim(.9), rand(.45, .7), 22, 9);
      if (one.name === "law") this.shoot("para", one.x, one.y - 30, this.big.law && Math.random() < .5 ? [rand(260, 440), FLOOR - 40] : this.aim(.8), rand(.5, .8), 30, 6);
      if (one.name === "past") { const [gx, gy] = this.aim(.7); this.rings.push({ x: gx, y: gy, age: 0, back: true }); this.chip(gx, gy, 2, .7); this.hit(gx, gy, .3); }
      if (one.name === "cloud" && this.big.cloud && !this.calm && Math.random() < .05 && this.flashes.length < 3) { const [gx, gy] = this.aim(.8); this.flashes.push({ age: 0, way: Array.from({ length: 6 }, (_, i) => [one.x + (gx - one.x) * i / 5 + (i % 5 ? rand(-20, 20) : 0), one.y + (gy - one.y) * i / 5]) }); this.hit(gx, gy, .6); }
      if (one.name === "chain") this.shoot("letter", one.x, one.y, this.aim(.5), .4, 20, 8);
      if (one.name === "data" && this.flashes.length < 3) { const [gx, gy] = this.aim(.8), n = 5; this.flashes.push({ age: 0, thin: true, way: Array.from({ length: n + 1 }, (_, i) => [one.x + (gx - one.x) * i / n + (i % n ? rand(-16, 16) : 0), one.y - 34 + (gy - one.y + 34) * i / n + (i % n ? rand(-16, 16) : 0)]) }); this.chip(gx, gy, 2, .8); this.hit(gx, gy, .3); }
      if (one.name === "call") { one.goal = this.aim(.8); one.act = 1.6; }
    }
    for (const one of this.folk) if (one.name === "call" && one.goal && one.act < .8) { this.chip(...one.goal, 2 + Math.round(this.wild * 2), .8); this.hit(...one.goal, .4); one.goal = null; }
    for (const one of this.folk) if (one.name === "oma") one.up = this.top(one.x) * .8;   // Oma steht auf dem Haufen, nicht darin
    for (const one of this.runners) {
      one.up += (this.top(one.x) * .8 - one.up) * Math.min(1, dt * 12);
      one.phase += dt * one.fast * .09; one.joy = Math.max(0, one.joy - dt);
      if (one.trip > 0) { one.trip -= dt; one.x += (one.load < 0 ? 1 : -1) * 60 * dt; continue; }
      const home = one.load >= 0, goal = home ? MOUTH[0] + 46 : one.to || (one.to = rand(230, 470)), way = Math.sign(goal - one.x);
      one.x += way * one.fast * (1 + this.wild * .7) * dt * (home ? .85 : 1);
      if (Math.random() < dt * .05) { one.trip = .55; if (home) { this.put(one.load, DROP, one.x, FLOOR - 44, rand(-90, 90), -260, 19, 6, 9); one.load = -1; } }
      if (Math.abs(goal - one.x) > 8) continue;
      if (home) { this.put(one.load, GLIT, one.x, FLOOR - 44 - one.up, -190, -170, 18, .32, 12); one.load = -1; this.ate(); } else { if (this.top(one.x) > 5) { one.load = any(RUBBLE); this.dig(one.x, 2.2); } one.to = 0; }
    }
  }

  /** Eine Leihgabe aus den Kapiteln ist dran */
  gift(name) {
    const [x] = PLACES[name], { spot } = this;
    this.cheer = { name, age: 0 };
    if (name === "cannon") { this.shoot("meat", x - 20, FLOOR - 54, spot, .5, 46, 5); this.glitter(x - 24, FLOOR - 56, 6, .6); }
    if (name === "viking") { this.rings.push({ x, y: FLOOR - 40, age: 0 }, { x: spot[0], y: spot[1], age: -.15 }); this.chip(...spot, 10, 1.2); this.hit(...spot, .6); }
    if (name === "three") for (let i = -1; i < 2; i++) this.shoot("pill", x + i * 16, FLOOR - 40, [spot[0] + i * 52, spot[1]], .5, 38);
  }
  /** Echter Spam fliegt als goldene Dose herein, geradewegs in den Mund */
  treat(many) { for (let i = 0; i < many; i++) this.shoot("tin", 300 + i * 40, -20 - i * 30, [MOUTH[0] - 20, MOUTH[1] - 10], .7 + i * .12, 54, 7); }
  // --- Ein Schritt ---
  /** state: {spot, wild: 0 bis 1, heap: 0 bis 1 wie voll der Haufen sein soll, still: alle stehen, asleep: der Praktikant schläft, last: letzte Etage} */
  step(dt, { spot, wild, heap, still, asleep, last, gold = 0 }) {
    this.clock += dt;
    if (this.cheer) this.cheer.age += dt;
    Object.assign(this, { spot, wild, goal: heap, still, asleep, gold });
    this.live(dt);
    this.carriers(Math.max(this.calm ? Math.min(2, gold) : gold, Math.round((2 + wild * 34) * (this.calm ? .2 : Math.max(.4, this.quality)))));
    if (last && !this.calm) {   // auf der letzten Etage ist Silvester
      this.rockets += dt * wild * 7.5;
      while (this.rockets > 1) { this.rockets--; const heapward = Math.random() < .3, x = rand(170, 560); this.shoot("rocket", x, FLOOR - 10, heapward ? [rand(240, 420), FLOOR - 60] : this.aim(1), heapward ? .9 : rand(.45, .75), 30); }
      if (wild > .4 && Math.random() < dt * (.4 + wild) && this.flashes.length < 2) { const [x, y] = this.aim(.6); this.flashes.push({ age: 0, way: Array.from({ length: 7 }, (_, i) => [x + rand(-26, 26) * (6 - i) / 3, 60 + (y - 60) * i / 6]) }); this.chip(x, y, 6, 1.2); this.hit(x, y, .7); }
    }
    this.flashes = this.flashes.filter(one => (one.age += dt) < .16);
    this.rings = this.rings.filter(one => (one.age += dt) < .35);
    const { x, y, vx, vy, mode, age, long, turn, spin } = this, [hx, hy] = HOLE, pull = this.hole ? 60 + this.hole * 26 : 0;
    for (let i = 0; i < this.cap; i++) {
      const m = mode[i];
      if (m === OFF) continue;
      age[i] += dt; turn[i] += spin[i] * dt;
      if (m === SINK) {   // in Spiralen ins Loch
        const dx = hx - x[i], dy = hy - y[i], d = Math.hypot(dx, dy) || 1;
        if (d < 14 || age[i] > 3) { this.kill(i); continue; }
        vx[i] += (dx / d * 900 - dy / d * 420) * dt; vy[i] += (dy / d * 900 + dx / d * 420) * dt; vx[i] *= .975; vy[i] *= .975;
        x[i] += vx[i] * dt; y[i] += vy[i] * dt;
        continue;
      }
      vy[i] += PULL * dt; x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      if (m === AIM) { if (age[i] >= long[i]) this.strike(i); else if (NAMES[this.kind[i]] === "rocket") { turn[i] = (Math.atan2(vy[i], vx[i]) / Math.PI / 2 + .25) * TURNS; if (Math.random() < .5) this.put(at("smoke"), GLIT, x[i], y[i] + 8, rand(-20, 20), -PULL * .15, rand(9, 16), .4); } continue; }
      if (m === GLIT) { vx[i] *= .97; if (age[i] >= long[i]) this.kill(i); continue; }
      if (pull && age[i] > .15 && Math.hypot(hx - x[i], hy - y[i]) < pull) { mode[i] = SINK; age[i] = 0; continue; }
      if (x[i] < 8 || x[i] > WIDE - 8) { vx[i] *= -.6; x[i] = Math.max(8, Math.min(WIDE - 8, x[i])); }
      const top = FLOOR - this.top(x[i]) - 5;
      if (y[i] > top && vy[i] > 0) { if (vy[i] > 260) { y[i] = top; vy[i] *= -rand(.2, .42); vx[i] = vx[i] * .7 + rand(-40, 40); } else this.land(i); }
    }
  }
  kill(i) { if (this.mode[i] !== OFF) { this.mode[i] = OFF; this.alive--; } }
  /** Ein Geschoss ist da */
  strike(i) {
    const name = NAMES[this.kind[i]], x = this.x[i], y = this.y[i], big = 1 + Math.round(this.wild * 2);
    this.kill(i);
    if (name === "rocket") { this.rings.push({ x, y, age: 0 }); if (y > FLOOR - 90) this.splash(x, 26); else { this.chip(x, y, 14, 1.3); this.glitter(x, y, 10, 1.4); } this.hit(x, y, 1); return; }
    if (name === "tin") { this.glitter(x, y, 14, .8); this.ate(); return; }
    if (name === "meat") { this.rings.push({ x, y, age: 0 }); this.chip(x, y, 16, 1.4); this.hit(x, y, 1); return; }
    if (name === "candy" || name === "mail" || name === "letter" || name === "packet") this.put(this.kind[i], DROP, x, y, rand(-150, 150), rand(-260, -80), 17, 6, 10);
    this.chip(x, y, name === "fork" ? big + 1 : big, .8);
    this.hit(x, y, name === "fork" ? .5 : .25);
  }
  /** Der eigene Klick: So viele Gabeln fliegen mit */
  stab([x, y], many, strong) { this.chip(x, y, (strong ? 3 : 1) + Math.round(this.wild * 2), strong ? 1.1 : .8); for (let i = 1; i < Math.min(9, many); i++) { const a = rand(.3, 2.8), far = rand(150, 230); this.shoot("fork", x + Math.cos(a) * far, Math.min(FLOOR - 20, y + Math.sin(a) * far), [x + rand(-26, 26), y + rand(-20, 20)], rand(.16, .28), 30, rand(-6, 6)); } }
  /** Eine Etage fällt */
  crash(many) { const [x, y] = this.spot; for (let i = 0; i < many; i++) this.put(any(RUBBLE), DROP, x + rand(-.45, .45) * this.wide, y + rand(-110, 110), rand(-300, 300), rand(-460, -40), rand(16, 34), 6, rand(-14, 14)); this.glitter(x, y, many / 2, 1.5); for (const one of this.runners) one.joy = 1; }
  /** Die Firma ist pleite: alles fliegt, auch der Haufen */
  blast(much = 1) {
    const [x, y] = this.spot, { mode, vx, vy, age, long } = this;
    this.rings.push({ x, y, age: 0, big: 1 }, { x, y, age: -.12, big: 1 });
    // Was schon herumliegt, fliegt mit, sonst wäre der Knall im vollen Bild am kleinsten
    for (let i = 0; i < this.cap; i++) if (mode[i] === DROP || mode[i] === SINK) { mode[i] = GLIT; age[i] = 0; long[i] = rand(1.2, 2.2); vx[i] = rand(-420, 420); vy[i] = rand(-1150, -300); }
    for (let i = 0; i < this.room * .3 * much; i++) { const px = rand(150, 520), top = this.top(px); this.put(any(RUBBLE), GLIT, px, FLOOR - rand(0, top), rand(-260, 260), rand(-1250, -350), rand(14, 26), rand(1.4, 2.4), rand(-18, 18)); }
    for (let i = 0; i < this.room * .45 * much; i++) { const a = rand(0, 6.3), v = rand(80, 780); this.put(i % 3 ? any(RUBBLE) : any(PAPER), GLIT, x + rand(-100, 100), y + rand(-110, 110), Math.cos(a) * v, Math.sin(a) * v - 320, rand(14, 34), rand(1.2, 2.4), rand(-18, 18)); }
    this.high.fill(0); this.ground.clearRect(0, 0, this.heap.width, this.heap.height); this.goal = 0;
    for (const one of this.runners) { one.joy = 3; one.load = -1; }
  }

  // --- Malen ---
  person(ctx, picture, x, y, size, { flip = 1, turn = 0, tall = 1 } = {}) { ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn); ctx.scale(flip, tall); ctx.drawImage(picture, -size / 2, -size, size, size); ctx.restore(); }
  folks(ctx, names, far) {
    for (const one of this.folk) {
      if (!names.includes(one.name) || one.name === "chain" && one.far !== far) continue;
      const { x, y, act, born, phase, flip, name } = one, nap = this.still || name === "intern" && this.asleep, hop = this.calm || nap ? 0 : name === "cloud" ? Math.sin(phase * .3) * 5 : Math.abs(Math.sin(phase * .5)) * 4;
      if (name === "call" && one.goal) {   // der Hörer schnellt am Kringelkabel hervor
        const part = Math.sin(Math.min(1, (1.6 - act) / .8) * Math.PI / 2), [gx, gy] = one.goal, tx = x + (gx - x) * part, ty = y - 20 + (gy - y + 20) * part, n = 26;
        ctx.beginPath(); ctx.moveTo(x, y - 20);
        for (let i = 1; i <= n; i++) ctx.lineTo(x + (tx - x) * i / n + Math.cos(i * 1.6) * 6, y - 20 + (ty - y + 20) * i / n + Math.sin(i * 1.6) * 6);
        ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke(); this.bit(ctx, at("ear"), 0, tx, ty, 30);
      }
      const large = this.big[name], size = (SIZE[name] || 44) * born * (large && name === "cloud" ? 1.6 : 1), late = Math.min(1, one.come) ** 2, dx = late * one.from[0], dy = late * one.from[1], beat = Math.sin(this.clock * 5);
      const turn = nap ? (one.i % 2 ? 1.3 : -1.3) : large && !this.calm && (name === "oma" || name === "card") ? beat * .2 : name === "past" && !this.calm ? -this.clock * .8 % 6.3 * (large ? 1 : 0) : name === "intern" || name === "oma" ? act * .5 * flip : 0;
      this.person(ctx, this.people[name], x + dx, y + dy - (large && name === "oma" ? 0 : hop) - (one.up || 0), size, { flip, turn, tall: 1 - act * .14 });
    }
  }
  bit(ctx, kind, turn, x, y, size) { const { cell } = this, w = size * 1.4; ctx.drawImage(this.sheet, turn * cell, kind * cell, cell, cell, x - w / 2, y - w / 2, w, w); }
  /** Von dem, was vor der Firma herunterfällt, fliegen zwei Drittel dahinter, sonst sähe man sie am Ende nicht mehr */
  bits(ctx, back) {
    const { mode, x, y, kind, size, turn } = this, low = this.spot[1] + 130;
    for (let i = 0; i < this.cap; i++) if (mode[i] !== OFF && back === (mode[i] === DROP && i % 3 > 0 && y[i] < low)) this.bit(ctx, kind[i], (Math.floor(turn[i]) % TURNS + TURNS) % TURNS, x[i], y[i], size[i]);
  }
  /** Hinter der Firma */
  back(ctx) {
    this.bits(ctx, true);
    this.folks(ctx, ["cloud", "card", "data", "call", "chain"], true);
    if (!this.hole) return;
    const r = 26 + this.hole * 5, spin = this.calm ? 0 : this.clock * 3;
    ctx.save(); ctx.translate(...HOLE); ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.strokeStyle = "#9a63f0"; ctx.lineWidth = 4; ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) { ctx.rotate(spin / 3 + 2.1); ctx.beginPath(); for (let a = 0; a < 4; a += .3) ctx.lineTo(Math.cos(a) * r * (1.5 - a * .32), Math.sin(a) * r * (1.5 - a * .32)); ctx.stroke(); }
    ctx.restore();
    if (this.big.hole) { const a = this.calm ? 0 : this.clock * 1.6; this.person(ctx, this.people.intern, HOLE[0] + Math.cos(a) * r * 1.5, HOLE[1] + Math.sin(a) * r * .8 + 14, 30, { turn: this.calm ? 0 : a * 2 }); }
  }
  /** Vor der Firma: erst wer klettert, dann Haufen, Leute, Teile */
  front(ctx) {
    const { scale } = this;
    this.folks(ctx, ["intern", "chain", "past", "tube", "bots"], false);
    ctx.drawImage(this.heap, 0, FLOOR - TALL, this.heap.width / scale, this.heap.height / scale);
    for (const [name, [px, wide]] of Object.entries(PLACES)) { const act = this.cheer?.name === name ? Math.max(0, 1 - this.cheer.age * 2.5) : 0; this.person(ctx, this.people[name], px, FLOOR + 4 - (this.calm ? 0 : act * (name === "viking" ? 26 : 5)), wide, { tall: 1 - act * .18 }); }
    this.folks(ctx, ["shred", "law", "oma"]);
    for (const [i, one] of this.runners.entries()) {
      const run = this.calm ? 0 : Math.abs(Math.sin(one.phase)) * 7 + (one.joy > 0 ? Math.abs(Math.sin(one.joy * 9)) * 22 : 0), py = FLOOR + one.y - run - one.up;
      this.person(ctx, i < this.gold ? this.people.gold : this.people.tin, one.x, py, i < this.gold ? 36 : 30, { turn: one.trip > 0 ? one.trip * 11 : 0, flip: one.load >= 0 ? -1 : 1 });
      if (one.load >= 0 && one.trip <= 0) this.bit(ctx, one.load, 0, one.x, py - 36, 21);
    }
    this.bits(ctx, false);
    for (const one of this.rings) { if (one.age < 0) continue; const z = one.back ? 1 - one.age / .35 : one.age / .35; ctx.globalAlpha = one.back ? z : 1 - z; ctx.beginPath(); ctx.arc(one.x, one.y, (one.big ? 60 + z * 380 : 14 + z * 62), 0, 7); ctx.strokeStyle = one.back ? BLUE : GOLD; ctx.lineWidth = one.big ? 22 : 9; ctx.stroke(); ctx.globalAlpha = 1; }
    for (const { way, thin } of this.flashes) for (const [color, wide] of thin ? [[INK, 7], [MINT, 4]] : [[INK, 13], [GOLD, 8], [WHITE, 3]]) { ctx.beginPath(); for (const [px, py] of way) ctx.lineTo(px, py); ctx.strokeStyle = color; ctx.lineWidth = wide; ctx.lineJoin = "miter"; ctx.stroke(); }
  }
}
