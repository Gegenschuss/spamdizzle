// Klickbetrug, die Regeln: eine Spam-Firma, eine Uhr und Helfer, die mitklicken. Ohne Bild und Ton, dieselbe Saat bringt dasselbe Spiel.

import { dice } from "./match.js";

export const WIDE = 600, HIGH = 800, HOME = [300, 332], BIG = 138;   // wo die Firma steht und wie groß sie ist
export const PACE = 7, LINK = 52;   // so oft je Sekunde klickt, wer hält. So nah muss man am wandernden Abmelde-Link sein, dann zählt es dreifach
const HASTE = .1, COAST = .4;   // so lang ist der Abstand zwischen zwei Klicks mindestens, und so lange klickt es nach dem Loslassen weiter
/** Was es zu kaufen gibt: die Gabel macht den eigenen Klick stärker, alle anderen klicken selbst */
export const HELP = ["fork", "oma", "intern", "shred", "bots", "call", "cloud", "hole"];
/** Ab welchem Level es was gibt. Neues kommt einzeln. crew: Die älteren Helfer arbeiten schon und stehen nicht mehr im Regal. */
export const SINCE = { fork: 1, oma: 2, gold: 3, intern: 4, cookie: 5, letter: 6, EXPUNGE: 7, shred: 8, crew: 8, fake: 9, captcha: 10, bots: 11, IDLE: 13, price: 14, call: 16, flee: 18, cloud: 20, decoy: 21, hole: 30 };
const AGAINST = { hand: ["cookie", "flee", "decoy"], work: ["captcha", "price"] }, TRICKS = [...AGAINST.hand, ...AGAINST.work];
const LOOK = 9, AGAIN = 14, WARN = 4.5, MOST = 3, LONG = { cookie: 6, captcha: 7, decoy: 6, flee: 7, price: 8 };   // Rundmails: die erste, der Abstand, die Vorwarnung, wie viele, und wie lange es dann dauert
const COST = 5, GAIN = 3.2, FIRST = [25, 70, 350, 1750], RATE = [1, 12, 69, 390];   // Regalplätze: Was der erste Kauf kostet und bringt. Jeder weitere kostet das COST-Fache und bringt das GAIN-Fache
const HEAP = .5;   // so viel mehr bringt alles, wenn der Trümmerhaufen voll ist. Er wächst mit jedem Klick auf den Link und wird langsam weggetragen.
const SLIP = 100, MAIL = 5, MAILS = 3;   // so viele Punkte kostet ein Ausrutscher, so viele Sekunden bringt eine echte Spammail, und so viele dürfen es je Runde sein

/** Die Level: Firma, Sekunden, Etagen, Zehnerpotenz der Kalorien darin (geeicht mit den Bots in test_clicker.mjs), Hausregel */
const LEVELS = [
  ["box", 40, 3, 3.35, "wait"], ["customs", 40, 4, 4.1], ["boss", 40, 4, 4.55], ["sale", 42, 5, 5.19], ["support", 46, 5, 4.99], ["today", 48, 5, 5.09],
  ["mine", 50, 5, 5.43], ["singles", 50, 5, 5.72], ["wheel", 52, 5, 5.58], ["grandson", 52, 5, 5.77], ["jackpot", 54, 6, 5.72], ["modem", 60, 6, 5.92, "ring"],
  ["before", 54, 5, 5.92], ["pump", 54, 6, 6.02], ["copies", 30, 7, 6.16, "refill"], ["pharmacy", 55, 6, 5.97], ["outlet", 55, 6, 6.07, "sale"], ["exit", 56, 6, 6.21],
  ["bank", 56, 6, 6.31, "course"], ["palace", 57, 6, 6.31], ["clinic", 57, 6, 6.26], ["fax", 58, 6, 6.41, "twins"], ["book", 50, 6, 5.82, "budget"], ["giant", 65, 7, 5.58, "memory"],
  ["first", 58, 6, 6.7, "caps"], ["uncles", 58, 6, 6.16, "uncles"], ["copier", 58, 6, 6.31, "regrow"], ["ring", 60, 6, 6.46, "orbit"], ["pyramid", 60, 6, 6.85, "pyramid"], ["cafe", 60, 7, 7.43],
  ["toll", 60, 6, 7.14, "fee"], ["tree", 60, 6, 7.24, "chain"], ["bus", 60, 6, 7.43, "coffee"], ["doctor", 60, 6, 6.41, "title"], ["ink", 60, 6, 6.46, "ink"], ["vikings", 70, 8, 8.12, "choir"],
];
/** Fürs Püree: bekannte Hausregeln, aber je zwei auf einmal */
const MIXED = [["bank", 60, 6, 7.53, "course", "orbit"], ["tree", 60, 6, 6.25, "chain", "memory"], ["uncles", 60, 6, 7.4, "uncles", "regrow"]];
/** Endlos: Firma, Hausregel und die Zehnerpotenz, bei der es für Geübte gerade noch geht */
const POOL = [["bank", "course", 7.2], ["ring", "orbit", 7.05], ["pyramid", "pyramid", 7.6], ["tree", "chain", 7.2], ["uncles", "uncles", 6.8], ["copier", "regrow", 7.05], ["ink", "ink", 6.3], ["toll", "fee", 7], ["bus", "coffee", 7.2], ["first", "caps", 7.45], ["fax", "twins", 7.3], ["outlet", "sale", 7.15]];

/** Der Plan für Level k. Endlos zieht aus den Hausregeln, erst eine, ab Runde 6 zwei */
export function plan(k, hard = false) {
  const round = hard ? 0 : Math.max(0, k - LEVELS.length), random = dice(k * 977 + 5), one = POOL[Math.floor(random() * POOL.length)], two = POOL[Math.floor(random() * POOL.length)];
  const [name, time, floors, goal, ...rules] = hard ? MIXED[k - 1] : round ? [one[0], 60, 6, (round > 5 ? Math.min(one[2], two[2]) : one[2]) - .8 + round * .16, one[1], round > 5 ? two[1] : ""] : LEVELS[k - 1];
  const at = hard ? 34 : Math.min(k, 36), has = what => SINCE[what] <= at, known = HELP.filter(has);
  return { k, name, time, floors, goal, rules: new Set(rules), has, boss: !hard && !round && k % 12 === 0, unit: 10 ** (at < 8 ? 0 : Math.min(23, Math.round((k + (hard ? 30 : 0) - 6) * .75))), helpers: ["fork", ...known.slice(1).slice(-3)], crew: known.slice(1, -3), fresh: TRICKS.find(what => SINCE[what] === k) };
}

export class Firm {
  /** help: 0 bis 4, nach Niederlagen steckt weniger in der Firma. extra: Sekunden mehr. goal: eine andere Zehnerpotenz, zum Eichen. calm: Schlagzeilen fliegen langsamer */
  constructor(k, { seed = 1, hard = false, help = 0, extra = 0, goal, calm = false } = {}) {
    const p = this.plan = plan(k, hard), whole = 10 ** (goal ?? p.goal) * .5 ** help * p.unit, rich = p.has("crew"), first = Math.min((rich ? 250 : 60) * p.unit, whole / p.floors);
    // Jede Etage hält ein Vielfaches der vorigen aus. So fällt alle paar Sekunden eine, obwohl die Zahlen davonlaufen.
    const raw = Array.from({ length: p.floors }, (_, i) => first * (whole / first) ** (i / (p.floors - 1))), sum = raw.reduce((a, b) => a + b);
    Object.assign(this, { random: dice(seed), calm, floors: raw.map(one => one * whole / sum), floor: 0, time: 0, left: p.time + extra, state: "play", events: [], money: 0, got: 0, count: Object.fromEntries(HELP.map(name => [name, 0])), earned: {} });
    this.hp = this.floors[0];
    if (rich) this.money = FIRST[2] * p.unit;
    if (this.is("budget")) this.money = 1.2e5 * p.unit;
    Object.assign(this, { at: null, aim: [...HOME], held: false, coast: 0, wait: 0, spot: [...HOME], link: [...HOME], angle: this.random() * 6, things: [], ids: 0, nextGold: 6, nextLetter: 9 + this.random() * 5 });
    Object.assign(this, { block: null, memo: null, strikes: 0, nextMemo: LOOK, trick: "", again: Infinity, dull: null, fed: 0, heap: 0, turbo: 0, idle: 0, flee: 0, leak: 0, flat: 0, awake: 10, bought: 0, buys: 0, order: [], due: [], door: 0, paid: false, singers: this.is("choir") ? 4 : 0 });
    Object.assign(this, { bonus: 0, caught: 0, slips: 0, delivered: 0, waiting: null, spells: { EXPUNGE: Number(p.has("EXPUNGE")), IDLE: Number(p.has("IDLE")) }, full: p.boss ? 6200 : 5000, tally: { letter: 0, fake: 0, block: 0, lazy: 0, bites: 0, spots: 0 } });
  }
  tell(kind, more = {}) { this.events.push({ ...more, kind }); }   // kind zuletzt: Was fliegt, hat selbst eins
  is(rule) { return this.plan.rules.has(rule); }

  // --- Rechnen ---
  get done() { return Math.min(1, (this.floor + (this.floor < this.floors.length ? 1 - Math.max(0, this.hp) / this.floors[this.floor] : 0)) / this.floors.length); }
  get score() { return Math.max(0, Math.round((this.done * this.full + this.bonus) / 10) * 10); }
  get bar() { return [this.full * 1.12, this.full * 1.38]; }
  /** Wie Pfand gerade steht: 0,5 bis 2 */
  get course() { return this.is("course") ? 2 ** Math.sin(this.time * .9) : 1; }
  /** Klicks oder Helfer: Wer zählt gerade doppelt? */
  get loud() { return Math.floor(this.time / 8) % 2 === 0; }
  price(name) {
    const { unit, helpers } = this.plan, slot = helpers.indexOf(name), n = this.count[name] + this.due.filter(one => one.name === name).length;
    let price = FIRST[slot] * COST ** n * unit / this.course;
    if (name === "intern") price *= .7;
    if (this.dull?.name === name) price *= 3;
    if (this.is("sale")) price *= Math.max(.3, .97 ** (this.time - this.bought));
    if (this.is("ink")) price *= 1.1 ** this.buys;
    return Math.ceil(price);
  }
  /** Was ein Helfer je Sekunde schafft, ohne dass ihn etwas aufhält */
  strength(name) {
    const { unit, helpers } = this.plan, slot = helpers.indexOf(name), n = this.count[name];
    if (slot < 1 || !n) return 0;
    let rate = RATE[slot] * GAIN ** (n - 1) * unit;
    if (name === "hole") rate *= .5 * 1.6 ** this.floor;
    if (name === "cloud") rate *= this.held && !this.idle ? .8 : 1.6;
    if (this.is("pyramid") && slot > 1) rate *= 1 + .3 * this.count[helpers[slot - 1]];
    return rate;
  }
  /** Und was er gerade wirklich schafft. Oma lässt sich von keiner Schikane aufhalten. */
  rate(name) {
    if (name === "intern" && this.awake <= 0 || this.flat > 0 || this.ringing) return 0;
    if (this.block?.kind === "captcha" && this.block.name === name) return 0;
    return this.strength(name) * (this.dull?.name === name ? .4 : 1) * (this.is("caps") ? this.loud ? .7 : 2 : 1) * (1 - .15 * this.singers) * this.boost;
  }
  get boost() { return (this.turbo > 0 ? 3 : 1) * (this.leak > 0 ? .5 : 1) * (1 + HEAP * this.heap); }
  /** „Besetzt“: Beim Modem klingelt es alle 12 Sekunden, dann hält nur die Hand die Leitung */
  get ringing() { return this.is("ring") && this.time % 12 > 9.5; }
  get crew() { return this.plan.crew.length && !this.flat && !this.ringing ? 6 * this.plan.unit * this.boost : 0; }
  get work() { return this.crew + this.plan.helpers.reduce((sum, name) => sum + this.rate(name), 0); }
  /** Ein Klick */
  get hand() { return GAIN ** this.count.fork * this.plan.unit * (this.is("caps") ? this.loud ? 2 : .7 : 1) * this.boost + .03 * this.work; }
  get flow() { return this.work + this.hand * PACE; }

  // --- Zeit ---
  step(seconds) {
    this.events = [];
    for (let rest = Math.min(seconds, .5); rest > 1e-9 && this.state === "play" && !this.waiting; rest -= 1 / 60) this.tick(Math.min(rest, 1 / 60));
    return this.events;
  }
  tick(dt) {
    const busy = this.turbo > 0, rang = this.ringing, { loud, tally, plan: { helpers } } = this;
    this.time += dt;
    for (const name of ["turbo", "idle", "flee", "leak", "flat", "coast"]) this[name] = Math.max(0, this[name] - dt);
    if (busy && !this.turbo && this.is("coffee")) { this.flat = 3; this.tell("flat"); }
    if (rang !== this.ringing) this.tell(rang ? "line" : "ring");
    if (this.is("caps") && loud !== this.loud) this.tell("caps", { loud: this.loud });
    if (this.count.intern && this.awake > 0 && (this.awake -= dt) <= 0) this.tell("sleep");
    for (const one of this.due.filter(({ at }) => this.time >= at)) { this.due.splice(this.due.indexOf(one), 1); this.arrive(one.name); }
    if (this.block) tally.block += dt;
    if (helpers.some(name => this.price(name) < this.money)) tally.lazy += dt;
    this.move(dt);
    this.fly(dt);
    this.learn();
    this.earn(this.crew * dt, "crew");
    for (const name of helpers) this.earn(this.rate(name) * dt, name);
    this.heap = Math.max(0, this.heap - .035 * dt);
    this.wait -= dt;
    const alone = this.idle > 0;
    if (this.state === "play" && (this.held || this.coast > 0 || alone) && this.wait <= 0) { this.press(true); this.wait = 1 / PACE; }
    if (this.is("regrow") && !this.held && !this.coast && !alone && this.hp > 0) this.hp = Math.min(this.floors[this.floor], this.hp + this.floors[this.floor] * .05 * dt);
    if (this.state !== "play" || this.is("wait") && !this.buys) return;
    this.left -= dt;
    if (this.left <= 0) { this.left = 0; this.state = "lost"; this.tell("lost"); }
  }
  /** Was abgebissen ist, ist zugleich Pfand */
  earn(much, from) {
    if (!much || this.state !== "play" || this.waiting) return;
    if (!this.is("budget")) this.money += much;
    this.got += much;
    this.earned[from] = (this.earned[from] || 0) + much;
    this.hp -= much;
    while (this.hp <= 0 && this.state === "play") {
      if (this.is("fee") && this.floor < this.floors.length - 1 && !this.paid) { if (!this.door) { this.door = this.floors[this.floor] * .35; this.tell("door", { price: this.door }); } this.hp = 0; return; }
      this.floor++;
      this.paid = false;
      if (this.is("refill") && this.floor < this.floors.length) this.left += 5;
      if (this.singers && this.floor % 2 === 0) { this.singers--; this.tell("singer"); }
      if (this.floor < this.floors.length) { this.hp += this.floors[this.floor]; this.tell("floor", { floor: this.floor, last: this.floor === this.floors.length - 1 }); continue; }
      this.hp = 0;
      if (this.plan.boss && !this.beaten) { this.waiting = "finale"; this.floor--; this.hp = 1; this.tell("finale"); return; }
      this.win();
    }
  }
  /** Die winzige Gebühr für die nächste Etage */
  pay() {
    if (!this.door || this.money < this.door || this.state !== "play") return false;
    this.money -= this.door;
    this.door = 0;
    this.paid = true;
    this.tell("paid");
    this.earn(1e-9, "crew");
    return true;
  }
  win() { this.state = "won"; this.bonus += Math.round(Math.min(25, this.left) * this.full * .018); this.tell("won"); }
  /** Der letzte Schlag: 0 heißt, der Rest steht noch einmal auf */
  finish(strength) {
    this.waiting = null;
    if (strength) { this.beaten = true; this.hp = 0; this.floor = this.floors.length; this.win(); } else this.hp = this.floors.at(-1) * .05;
  }
  /** Sekunden aus dem Vorrat */
  rescue(seconds) { this.left += seconds; this.state = "play"; this.held = false; }
  /** Der echte Filter hat n Spammails gefressen: Das gibt Zeit -> so viele wurden genommen */
  feed(n) {
    const took = this.state === "play" ? Math.max(0, Math.min(n, MAILS - this.fed)) : 0;
    this.fed += took;
    this.left += took * MAIL;
    return took;
  }
  get spare() { return this.state === "won" ? Math.min(9, Math.floor(this.left)) : 0; }
  get stars() { const [two, three] = this.bar; return this.state !== "won" ? 0 : this.score >= three ? 3 : this.score >= two ? 2 : 1; }
  slip(kind) { this.slips++; this.bonus -= SLIP; if (kind) this.tally[kind]++; }
  /** Woran lag es? Das Auffälligste zuerst */
  get why() {
    const { letter, fake, block, lazy, bites, spots } = this.tally, { time } = this;
    if (this.done > .88) return "close";
    if (this.door) return "door";
    if (lazy > time * .4) return "lazy";
    if (letter > 1) return "letter";
    if (fake > 1) return "fake";
    if (block > 8) return "block";
    if (bites < time * PACE * .5) return "hold";
    return spots < bites * .4 ? "link" : "plan";
  }

  // --- Klicken ---
  /** Wo hingeklickt wird: der Finger, oder mit den Tasten ein Fadenkreuz, das dem Link ein wenig nachläuft */
  get point() { return this.at || this.aim; }
  /** Wer loslässt, um einzukaufen, verliert nichts: Es klickt noch einen Augenblick weiter */
  hold(on) { if (on) this.held = true; else if (this.held) { this.held = false; this.coast = COAST; } }
  over([x, y], [a, b], far) { return Math.hypot(x - a, y - b) < far; }
  /** Ein eigener Klick. auto: von selbst, weil gehalten wird oder IDLE läuft */
  press(auto = false) {
    if (this.state !== "play" || this.waiting || !auto && this.time - (this.last ?? -1) < HASTE) return false;
    const free = auto && this.idle > 0, point = free ? this.link : this.point, [x, y] = point;
    if (!auto) {
      this.wait = 1 / PACE;
      const one = this.things.findLast(one => !one.gone && Math.abs(one.x - x) < one.wide && Math.abs(one.y - y) < one.high);
      if (one) { this.grab(one); return true; }
    }
    this.last = this.time;
    if (this.block && this.block.kind !== "captcha" && !free || !this.over(point, this.spot, BIG + 12)) return false;
    const spot = this.linked && this.over(point, this.link, LINK), much = this.hand * (spot ? 3 : 1);
    this.tally.bites++;
    this.tally.spots += Number(spot);
    if (spot) this.pile(.022);
    this.tell("bite", { x, y, much, spot });
    this.earn(much, "fork");
    return true;
  }
  pile(more) { this.heap = Math.max(0, Math.min(1, this.heap + more)); }
  /** Im allerersten Level taucht der Link erst mit der zweiten Etage auf */
  get linked() { return this.plan.k > 1 || this.floor > 0; }
  /** Etwas, das durchs Bild fliegt */
  grab(one) {
    one.gone = true;
    if (one.kind === "gold") { this.caught++; this.turbo = this.is("coffee") ? 9 : 5; this.bonus += this.full * .02; }
    if (one.kind === "fake") { this.slip("fake"); this.leak = 4; }
    if (one.kind === "letter") { this.slip("letter"); this.left = Math.max(1, this.left - 3); this.pile(-.4); }
    this.tell(one.kind, one);
    if (this.is("chain") && one.kind !== "letter" && this.things.length < 6) for (const lane of [100, 144]) this.bait(lane, this.random() < .4, .4);
  }
  /** Mit der Taste S: das Älteste, das vorbeifliegt, außer der Post */
  snatch() { const one = this.things.find(({ kind, gone }) => !gone && kind !== "letter"); if (one) this.grab(one); return Boolean(one); }
  buy(name) {
    if (this.state !== "play" || this.waiting || !this.plan.helpers.includes(name)) return false;
    const woke = name === "intern" && this.count.intern > 0 && this.awake <= 0, price = this.price(name);
    if (woke) { this.awake = 10; this.tell("wake"); }
    if (this.money < price || this.titled(name)) return woke;
    this.money -= price;
    this.bought = this.time;
    this.buys++;
    if (this.is("memory")) this.due.push({ name, at: this.time + 1.5 }); else this.arrive(name);
    this.tell("buy", { name });
    return true;
  }
  /** Doktor in 5 Minuten: Jeder Helfer höchstens dreimal, der Titel reicht */
  titled(name) { return this.is("title") && name !== "fork" && this.count[name] >= 3; }
  /** Beim Großrechner passen nur zwei Sorten Helfer in den Speicher, die dritte wirft die älteste hinaus */
  arrive(name) {
    this.count[name]++;
    if (!this.is("memory") || name === "fork" || this.order.includes(name)) return;
    this.order.push(name);
    if (this.order.length > 2) { const old = this.order.shift(); this.count[old] = 0; this.tell("evict", { name: old }); }
  }
  cast(spell) {
    if (this.state !== "play" || this.waiting || !this.spells[spell]) return false;
    this.spells[spell]--;
    this.waiting = spell;
    return true;
  }
  /** strength 0 bis 2, aus dem Minispiel. EXPUNGE räumt auch weg, was gerade im Weg steht. */
  release(strength) {
    const spell = this.waiting;
    this.waiting = null;
    this.tell("cast", { spell, strength });
    if (spell === "EXPUNGE") { this.block = this.dull = null; this.flee = this.leak = 0; this.again = Infinity; this.earn(this.floors[this.floor] * [.25, .45, .7][strength], "spell"); this.pile(.3); }
    if (spell === "IDLE") this.idle = [6, 9, 13][strength];
  }

  // --- Was sich bewegt ---
  move(dt) {
    const turn = this.time * .8, goal = this.is("orbit") ? [HOME[0] + Math.cos(turn) * 74, HOME[1] + Math.sin(turn) * 34] : HOME, near = Math.min(1, dt * 6);
    this.spot = this.spot.map((x, i) => x + (goal[i] - x) * near);
    this.angle += dt * (.32 + Math.min(36, this.plan.k) * .009) * (this.flee > 0 ? 3.6 : 1);
    this.link = [this.spot[0] + Math.cos(this.angle) * 74, this.spot[1] + Math.sin(this.angle * 1.7) * 66];
    const next = this.linked ? this.link : this.spot, dx = next[0] - this.aim[0], dy = next[1] - this.aim[1], go = Math.min(1, 62 * dt / (Math.hypot(dx, dy) || 1));
    this.aim = [this.aim[0] + dx * go, this.aim[1] + dy * go];
  }
  spawn(kind, more) { const one = { id: ++this.ids, kind, age: 0, gone: false, n: Math.floor(this.random() * 1e6), ...more }; this.things.push(one); this.tell("spawn", { ...one, what: kind }); return one; }
  bait(lane, fake, ahead = 0) { const way = this.random() < .5 ? 1 : -1, fast = this.calm ? 100 : 150 + this.random() * 40; this.spawn(fake ? "fake" : "gold", { x: way > 0 ? -130 - ahead * 200 : WIDE + 130 + ahead * 200, y: lane, vx: way * fast, wide: 126, high: 36 }); }
  fly(dt) {
    const { plan } = this;
    if (plan.has("gold") && this.time > this.nextGold && !this.memo && !this.block) {
      const fake = plan.has("fake") && this.random() < .4;
      if (this.is("twins")) { const up = this.random() < .5; this.bait(100, up); this.bait(152, !up); } else this.bait(104 + this.random() * 36, fake);
      this.nextGold = this.time + 8.5 + this.random() * 4;
    }
    if (plan.has("letter") && this.time > this.nextLetter) {
      const way = this.random() < .5 ? 1 : -1, many = this.is("uncles") ? 3 : 1;
      for (let i = 0; i < many; i++) this.spawn("letter", { x: way > 0 ? -50 - i * 74 : WIDE + 50 + i * 74, y: HOME[1] - 40 + this.random() * 90, vx: way * 160, wide: 40, high: 36 });
      this.nextLetter = this.time + (many > 1 ? 9 : 13) + this.random() * 6;
    }
    for (const one of this.things) {
      one.age += dt;
      one.x += one.vx * dt;
      if (one.kind === "letter" && !one.gone && this.held && Math.abs(one.x - this.point[0]) < one.wide && this.over(this.point, this.spot, BIG + 12)) this.grab(one);   // nur die Breite zählt: loslassen, wenn der Brief über die Firma zieht
      if (one.kind === "fake" && !one.gone && one.n % 2 && this.count.shred && one.age > 1) { one.gone = true; this.tell("shred", one); }   // der Schredder frisst jeden zweiten Reinfall
      if (!one.gone && (one.vx > 0 ? one.x > WIDE + 140 : one.x < -140)) { one.gone = true; if (one.kind === "letter") { this.delivered++; this.bonus += this.full * .02; if (!this.is("budget")) this.money += this.flow * (this.is("uncles") ? 5 : 3); this.tell("post", one); } }
    }
    this.things = this.things.filter(one => !one.gone);
  }

  // --- Die Firma lernt auch ---
  learn() {
    const { block } = this;
    if (block && this.time > block.until) { this.block = null; this.slip(); this.tell("over", { trick: block.kind }); }
    if (this.dull && this.time > this.dull.until) this.dull = null;
    if (this.time > this.again && !this.block) { this.again = Infinity; this.strike("cookie"); }
    if (this.memo && this.time > this.memo.at) { const { trick, name } = this.memo; this.memo = null; this.strike(trick, name); return; }
    if (this.memo || this.block || this.time < this.nextMemo || this.left < WARN + 3 || this.strikes >= (this.is("choir") ? TRICKS.length : MOST)) return;
    this.nextMemo = this.time + AGAIN;
    const ready = TRICKS.filter(one => this.plan.has(one));
    if (!ready.length) return;
    // Womit wurde seit der letzten Rundmail am meisten verdient? Dagegen kommt etwas, und zwar mit Namen. Oma ist unaufhaltsam.
    const { fresh, helpers } = this.plan, top = helpers.filter(name => name !== "oma" && this.earned[name]).sort((a, b) => this.earned[b] - this.earned[a]), side = top[0] === "fork" || !top.length ? "hand" : "work";
    const pick = list => list[Math.floor(this.random() * list.length)], other = ready.filter(one => one !== this.trick), fit = other.filter(one => AGAINST[side].includes(one));
    const trick = this.is("choir") ? TRICKS[this.strikes] : !this.strikes && fresh || pick(fit.length ? fit : other.length ? other : ready), name = AGAINST.hand.includes(trick) ? "fork" : top.find(name => name !== "fork");
    this.earned = {};
    if (!name) return;
    this.strikes++;
    this.trick = trick;
    this.memo = { trick, name, at: this.time + WARN + (this.count.call ? 3 : 0) };   // das Callcenter hält sie länger in der Leitung
    this.tell("memo", this.memo);
  }
  strike(trick, name) {
    const until = this.time + LONG[trick];
    if (trick === "price") this.dull = { name, until };
    if (trick === "flee") this.flee = LONG.flee;
    if (trick === "cookie") this.block = { kind: trick, until, flip: this.random() < .5 };
    if (trick === "decoy") this.block = { kind: trick, until, real: Math.floor(this.random() * 4), shut: 0, gone: [] };
    if (trick === "captcha") { const want = new Set(); while (want.size < 2) want.add(Math.floor(this.random() * 6)); this.block = { kind: trick, until, name, want, got: new Set(), shut: 0, n: Math.floor(this.random() * 1e6) }; }
    this.tell("strike", { trick, name });
  }
  /** Eine Antwort auf das, was gerade im Weg steht -> richtig? Falsch kostet Zeit und Punkte. */
  answer(i) {
    const { block } = this;
    if (!block || this.state !== "play" || block.shut > this.time) return false;
    let right = true;
    if (block.kind === "cookie") { right = i === 0; this.block = null; if (!right) this.again = this.time + 5; }   // 0: ablehnen. Wer annimmt, bekommt ihn noch einmal
    if (block.kind === "decoy") { right = i === block.real; if (right) this.block = null; else block.gone.push(i); }
    if (block.want) { right = block.want.has(i); if (right) block.got.add(i); if (block.got.size === block.want.size) this.block = null; }
    if (!right) { this.slip(); block.shut = this.time + 1.5; block.until += 1.5; }
    this.tell("answer", { trick: block.kind, right, i, open: Boolean(this.block) });
    return right;
  }
}
