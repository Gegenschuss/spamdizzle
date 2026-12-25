// Dosenwall, die Regeln: Der ganze Spam kommt zurück an den Absender und rollt durch die Soße auf Dieter zu. Dagegen stehen
// Küchengeräte im Püree. Ohne Bild und Ton, damit sich alles durchrechnen lässt.

import { dice } from "./match.js";

/** Gerechnet wird auf 600 mal 800: oben Kasse und Zauber, darunter eine ovale Platte, und in deren Mitte sitzt Dieter */
export const WIDE = 600, HIGH = 800, MIDDLE = [300, 412], PLATE = 288, TALL = 1.12, BODY = 58, LAST = 3;
export const ROOM = 10, RATTLE = 2, PACE = 12, TEMPO = 1.15;   // Platz im Bauch, ab wie wenig der Deckel klappert, Sekunden zwischen den Wellen, Tempo gegenüber der Uhr
export const BACK = .7, LID = 4, TEA = 2, SPARE = 3, FEED = 3;   // Verkaufen gibt so viel zurück, so lange bleibt der Schredder zu, so viel Platz schaffen Omas Tee, eine Hilfe aus dem Vorrat und höchstens der echte Filter
const START = 80, FINE = 4, WALK = 35;   // Pfand am Anfang, Abstand der Punkte einer Bahn, und so viele Sekunden braucht ein Endgegner bis zu Dieter

/** Was angerollt kommt. armor: so viel schluckt der Panzer je Treffer, worth: Pfand, bites: so viel Platz nimmt es im Bauch weg */
export const MOBS = {
  pill: { hp: 40, speed: 66, worth: 3, size: 21 }, chip: { hp: 24, speed: 92, worth: 1, size: 17 }, crown: { hp: 170, speed: 40, worth: 9, armor: 8, size: 27, bites: 2 },
  parcel: { hp: 90, speed: 54, worth: 5, size: 24, bites: 2 }, fish: { hp: 70, speed: 62, worth: 5, size: 23 }, boss: { hp: 760, speed: 0, worth: 20, armor: 3, size: 40, bites: 4 },
  letter: { hp: 30, speed: 60, worth: 0, size: 21, good: true },
};
/** Die Geräte, jedes in drei Stufen: Klops gegen Einzelne, Sülze zum Bremsen, Schredder gegen Schwärme, Stempel gegen Dicke. cost: Kauf, dann zweimal Ausbau */
export const TOOLS = {
  klops: { cost: [25, 30, 50], range: [134, 146, 160], wait: [.62, .56, .48], hurt: [12, 18, 24] },
  jelly: { cost: [30, 25, 40], range: [104, 116, 130], wait: [.5, .5, .5], hurt: [2, 4, 7], slow: [.58, .46, .36] },
  shred: { cost: [35, 35, 55], range: [98, 110, 124], wait: [.9, .85, .75], hurt: [18, 28, 42] },
  stamp: { cost: [35, 35, 55], range: [98, 108, 120], wait: [1.3, 1.2, 1.05], hurt: [42, 72, 110], push: [44, 56, 70] },
};
export const NAMES = Object.keys(TOOLS);
/** Der Spammer lernt auch: Macht ein Gerät mehr als die Hälfte des Schadens, kommt die nächste Welle dagegen verkleidet. So viel wirkt dann noch */
export const DULL = { klops: .5, jelly: .45, shred: .5, stamp: .4 };
/** Der Rülpser hat drei Stufen, je so viele Erledigte. Wie weit er reicht, und wie weit er zurückschiebt. Der große reißt auch Verkleidungen ab. */
export const BURP = { step: 6, range: [150, 215, 400], push: [80, 120, 160], hurt: [4, 8, 14] };
export const BLAST = [35, 70, 120], STILL = [2.5, 4.5, 7];   // was EXPUNGE und IDLE bewirken, je nach Minispiel
export const WARN = 1.4, SHUT = 5;   // So lange kündigt ein Endgegner an, was er vorhat, und so lange ruht ein abgestempeltes Gerät
const TRICK = { bounce: 6, date: 7, rear: 5 };

// --- Bahnen und Plätze ---

const polar = (degrees, r) => [MIDDLE[0] + Math.cos(degrees / 180 * Math.PI) * r, MIDDLE[1] + Math.sin(degrees / 180 * Math.PI) * r * TALL], fall = (n, make) => Array.from({ length: n }, (_, i) => make(i / (n - 1)));
/** Von außen nach innen gewickelt: ab welchem Winkel, wie viele Umdrehungen (negativ: linksherum), von welchem Abstand bis zu welchem */
const coil = (from, turns, out = PLATE + 14, into = BODY) => lead(fall(121, u => polar(from + turns * 360 * u, out + (into - out) * u ** .92)));
/** Verlängert eine Bahn nach hinten, bis sie die Bühne verlässt: Niemand soll mitten auf dem Tischtuch entstehen */
function lead(points) {
  const [[x, y], , [u, v]] = points, unit = (a, b) => { const far = Math.hypot(a, b); return [a / far, b / far]; }, [a, b] = unit(x - u, y - v), [c, d] = unit(x - MIDDLE[0], y - MIDDLE[1]), [dx, dy] = unit(a + c * .2, b + d * .2), more = [];
  for (let i = 1, p = x, q = y; i < 30 && p > -26 && p < WIDE + 26 && q > 40 && q < HIGH + 26; i++) more.unshift([p = x + dx * i * 12, q = y + dy * i * 12]);
  return [...more, ...points];
}
/** Alle vier Schritte ein Punkt, damit überall gleich schnell gerollt wird */
function even(points) {
  const out = [points[0]];
  let left = FINE;
  for (let i = 1, from = points[0]; i < points.length;) {
    const far = Math.hypot(points[i][0] - from[0], points[i][1] - from[1]);
    if (far < left) { left -= far; from = points[i++]; continue; }
    from = [0, 1].map(k => from[k] + (points[i][k] - from[k]) * left / far);
    out.push(from);
    left = FINE;
  }
  return out;
}
/** Hinten aus Dieter heraus, einmal herum und vorn wieder hinein. Die beiden Arme von außen münden in denselben Kreis. */
const RING = 138, loop = [...fall(13, u => polar(-96 + u * 44, BODY - 14 + (RING - BODY + 14) * Math.sin(u * Math.PI / 2))), ...fall(80, u => polar(-52 + u * 212, RING)), ...fall(20, u => polar(160 + u * 40, RING + (BODY - RING) * (1 - Math.cos(u * Math.PI / 2))))];
/** Ein Arm von außen, der in eine andere Bahn mündet */
function arm(from, turns, into) {
  const outer = coil(from, turns, PLATE + 14, Math.hypot(into[0][0] - MIDDLE[0], (into[0][1] - MIDDLE[1]) / TALL)), [x, y] = outer.at(-1), join = into.reduce((best, [a, b], i) => Math.hypot(a - x, b - y) < Math.hypot(into[best][0] - x, into[best][1] - y) ? i : best, 0);
  return [...outer.slice(0, -1), ...into.slice(join)];
}
/** Eine Seite der Doppelbuchung: außen herunter, unten kehrt und innen wieder herauf, bis sich beide Seiten über Dieter treffen. side: -1 links, 1 rechts */
const half = side => { const at = (degrees, r) => { const [x, y] = polar(degrees, r); return [side < 0 ? x : 2 * MIDDLE[0] - x, y]; };
  return [...fall(50, u => at(-150 - u * 100, PLATE + 85 - 113 * Math.sin(Math.min(1, u * 3.2) * Math.PI / 2))), ...fall(16, u => at(-250 - Math.sin(u * Math.PI) * 13, 205 + 55 * Math.cos(u * Math.PI))), ...fall(50, u => at(-250 + u * 160, 150)), ...fall(10, u => at(-90, 150 + (BODY - 150) * u))]; };
const LANES = {
  one: () => [coil(130, 1.5)], back: () => [coil(50, -1.5)], heart: () => [half(-1), half(1)],
  two: () => [coil(200, 1.02), coil(20, 1.02)], turned: () => [coil(-20, -1.02), coil(160, -1.02)], three: () => [coil(100, .72), coil(220, .72), coil(340, .72)],
  rear: () => [arm(-24, .47, loop.slice(13)), arm(156, .47, loop.slice(13)), loop],
};
/** Plätze für Geräte: wo zwischen den Bahnen Luft ist, zuerst da, wo am meisten vorbeikommt, und weit genug auseinander für einen Daumen */
function places(lanes, many) {
  const track = lanes.flat().filter((_, i) => i % 3 === 0), room = [];
  for (let y = 110; y < 716; y += 7) for (let x = 34; x < WIDE - 30; x += 7) {
    const out = Math.hypot(x - MIDDLE[0], (y - MIDDLE[1]) / TALL);
    if (out < BODY + 72 || out > PLATE - 26) continue;
    const near = track.reduce((least, [a, b]) => Math.min(least, Math.hypot(a - x, b - y)), 999);
    if (near >= 42) room.push([x, y, track.filter(([a, b]) => Math.hypot(a - x, b - y) < 106).length * 2 + Math.min(near, 50)]);
  }
  const spots = [];
  while (spots.length < many && room.length) {
    const best = room.reduce((a, b) => b[2] > a[2] ? b : a);
    spots.push(best.slice(0, 2));
    room.splice(0, room.length, ...room.filter(([x, y]) => Math.hypot(x - best[0], y - best[1]) >= 104));
  }
  return spots.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

// --- Level ---

/** Eine Welle: [Sorte, wie viele, Abstand in Sekunden, Verspätung, Bahn]. memos: vor welcher Welle eine Rundmail kommt */
const PLANS = [
  { lanes: "one", foe: "bounce", tools: ["klops", "jelly"], spells: ["IDLE"], base: 1.78, tough: .23, might: .7, memos: [], waves: [
    [["pill", 7, 1.4, 0]], [["chip", 12, .4, 0], ["pill", 4, 1.4, 4], ["letter", 1, 1, 5.5]], [["crown", 2, 4, 0], ["pill", 7, 1.1, 1.5], ["letter", 1, 1, 6]], [["boss", 1, 1, 0], ["pill", 8, 1.5, 3], ["chip", 8, .4, 14], ["letter", 1, 1, 10]]] },
  { lanes: "heart", foe: "date", tools: ["klops", "jelly", "shred"], spells: ["IDLE", "EXPUNGE"], base: .8, tough: .2, might: .75, memos: [3], waves: [
    [["pill", 5, 1.5, 0, 0], ["pill", 5, 1.5, .8, 1]], [["chip", 14, .36, 0, 0], ["pill", 5, 1.2, 1, 1], ["letter", 1, 1, 2.5, 1]], [["crown", 2, 4, 0, 1], ["fish", 3, 2, 1, 0], ["pill", 5, 1.2, 2, 0], ["letter", 1, 1, 5, 1]], [["boss", 1, 1, 0, 0], ["parcel", 3, 2.6, 2, 1], ["letter", 1, 1, 7, 1]]] },
  { lanes: "rear", foe: "rear", tools: NAMES, spells: ["IDLE", "EXPUNGE"], base: 1.44, tough: .16, might: 1, memos: [3, 4], waves: [
    [["pill", 5, 1.5, 0, 0], ["pill", 5, 1.5, .8, 1]], [["chip", 13, .36, 0, 1], ["chip", 3, .7, 5, 2], ["letter", 1, 1, 2.5, 0]], [["crown", 2, 4, 0, 1], ["parcel", 3, 2.6, 1, 0], ["pill", 3, .8, 6, 2], ["letter", 1, 1, 5, 0]], [["pill", 5, 1.5, 0, 0], ["fish", 2, 3, 1, 1], ["letter", 1, 1, 9, 0]]] },
];
/** Endlos: vier Wellen, jedes Mal eine andere Platte, und immer zäher. Wie zäh es ist, richtet sich danach, wie lang die Bahnen sind. */
const SHARE = { one: 1, back: 1, two: .62, turned: .62, heart: .55, three: .43 }, LOAD = [300, 460, 620, 760], GAPS = { pill: 1.2, chip: .4, fish: 2, parcel: 2.6, crown: 3.4 };
function endless(round) {
  const random = dice(round * 977), any = list => list[Math.floor(random() * list.length)], lanes = Object.keys(SHARE)[(round * 2 - 2 + Math.floor((round - 1) / 3)) % 6], many = { one: 1, back: 1, three: 3 }[lanes] || 2;
  const waves = LOAD.map((load, w) => {
    const kinds = ["pill", "chip", "fish", "parcel", "crown"].slice(0, 2 + Math.min(3, Math.floor((w + round) / 2))), groups = w > 1 ? 3 : 2;
    return [...Array.from({ length: groups }, (_, i) => { const kind = w ? any(kinds) : i ? any(kinds.slice(0, 3)) : "pill"; return [kind, Math.max(1, Math.round(load / groups / MOBS[kind].hp / (kind === "parcel" ? 1.6 : 1))), GAPS[kind], i * 1.5, (i + w) % many]; }), ...w ? [["letter", 1, 1, 3 + w, Math.floor(random() * many)]] : []];
  });
  return { lanes, foe: "", tools: NAMES, spells: [round % 2 ? "EXPUNGE" : "IDLE"], base: (1.24 + round * .085) * SHARE[lanes], tough: .12, might: 1, memos: round % 2 ? [3] : [2, 4], waves };
}
/** Level k: 1 bis 3 gehören zum Finale, danach geht es endlos weiter. extra: so viele Briefe mehr je Welle */
export function level(k, extra = 0) {
  const plan = k > LAST ? endless(k - LAST) : PLANS[k - 1], tracks = LANES[plan.lanes]().map(even), waves = plan.waves.map(wave => { const post = wave.find(([kind]) => kind === "letter"); return extra && post ? [...wave, ["letter", extra, 1, post[3] + 4, post[4]]] : wave; }), all = waves.flat();
  const sum = value => all.reduce((sum, [kind, many]) => sum + value(kind, many), 0), bad = kind => !MOBS[kind].good;
  return { ...plan, k, waves, tracks, spots: places(tracks, 6), points: sum((kind, many) => bad(kind) ? MOBS[kind].hp * many * (kind === "parcel" ? 1.6 : 1) : 0), letters: sum((kind, many) => bad(kind) ? 0 : many), mails: sum((kind, many) => bad(kind) ? many : 0) };
}
/** Kalorien: für allen Spam zusammen, je freiem Platz, für einen Deckel, der nie geklappert hat, und für Omas Briefe, die alle angekommen sind.
 * So liegen zwei Sterne immer über BAR[0] und drei über BAR[1]. */
export const EATEN = 5000, FREE = 50, SILENT = 2500, POST = 1500, WHOLE = 1000, BAR = [7200, 9700];
/** Womit Oma nach jeder Niederlage hilft, eins kommt zum anderen */
export const GIFTS = { money: 1, slow: 2, device: 3, letter: 4 }, EXTRA = 10;

export class Wall {
  constructor(k, seed = 1, help = 0) {
    this.random = dice(seed);
    this.plan = level(k, help >= GIFTS.letter ? 1 : 0);
    this.tracks = this.plan.tracks;
    Object.assign(this, { k, help, time: 0, wave: 0, next: 1.5, begun: false, money: START + (help >= GIFTS.money ? EXTRA : 0), room: ROOM, score: 0, mobs: [], tools: [], shots: [], queue: [], state: "play", events: [], spells: Object.fromEntries(this.plan.spells.map(name => [name, 1])),
      frozen: 0, waiting: "", post: 0, torn: 0, fed: 0, rattled: false, id: 0, dealt: {}, coming: "", guard: "", gas: 0, risen: false, beaten: false,
      trick: 0, plot: null, pages: 3, notches: 4, salvo: 0, salvos: 0, missed: 0, storm: 0 });   // plot: was der Endgegner gerade vorhat
    if (help >= GIFTS.device) this.place(this.best(), "klops", 0);
  }
  tell(what, more = {}) { this.events.push({ what, ...more }); }
  tool(spot) { return this.tools.find(one => one.spot === spot); }
  price(name, step = 0) { return TOOLS[name].cost[step]; }
  /** Der Platz, an dem am meisten vorbeikommt */
  best() { const cover = this.plan.spots.map(([x, y]) => this.tracks.flat().filter(([a, b]) => Math.hypot(a - x, b - y) < TOOLS.klops.range[0]).length); return cover.indexOf(Math.max(...cover)); }
  get boss() { return this.mobs.find(mob => mob.kind === "boss" && !mob.gone); }
  /** Wie viel vom Endgegner noch übrig ist, 0 bis 1. Der letzte rollt nicht selbst, er verliert Kerben. */
  get life() { const { foe } = this.plan; return !foe || this.beaten ? 0 : foe === "rear" ? Math.max(.1, this.notches / 4) : this.boss ? this.boss.hp / this.boss.full : 1; }
  get left() { return this.queue.filter(one => !MOBS[one.kind].good).length + this.mobs.filter(mob => !mob.good).length + this.plan.waves.slice(this.wave).flat().reduce((sum, [kind, many]) => sum + (MOBS[kind].good ? 0 : many), 0); }
  get power() { return Math.floor(this.gas / BURP.step); }   // welche Stufe der Rülpser gerade hat, 0 bis 3

  // --- Was man tun kann ---

  place(spot, name, paid) {
    const [x, y] = this.plan.spots[spot];
    this.tools.push({ spot, name, x, y, step: 0, wait: .2, turn: 0, shut: 0, lid: 0, paid });
    this.tell("build", { x, y });
  }
  build(spot, name) {
    if (this.state !== "play" || this.tool(spot) || !this.plan.tools.includes(name) || this.money < this.price(name)) return false;
    this.money -= this.price(name);
    this.begun = true;
    this.place(spot, name, this.price(name));
    return true;
  }
  raise(spot) {
    const one = this.tool(spot);
    if (this.state !== "play" || !one || one.step > 1 || this.money < this.price(one.name, one.step + 1)) return false;
    one.step++;
    this.begun = true;
    this.money -= this.price(one.name, one.step);
    one.paid += this.price(one.name, one.step);
    this.tell("raise", one);
    return true;
  }
  sell(spot) {
    const one = this.tool(spot);
    if (this.state !== "play" || !one) return false;
    this.tools = this.tools.filter(other => other !== one);
    this.money += Math.floor(one.paid * BACK);
    this.tell("sell", one);
    return true;
  }
  /** Antippen: Ein abgestempeltes Gerät läuft wieder, ein Schredder bekommt kurz den Deckel drauf. -> ob es etwas zu tun gab */
  tap(spot) {
    const one = this.tool(spot);
    if (!one || this.state !== "play") return false;
    if (one.shut) { one.shut = 0; this.tell("free", one); return true; }
    if (one.name !== "shred" || one.lid) return false;
    one.lid = LID;
    this.tell("lid", one);
    return true;
  }
  /** Nur endlos und nur bei leerer Platte: nicht warten */
  get idle() { return this.k > LAST && this.state === "play" && this.begun && this.wave < this.plan.waves.length && this.next > 1 && !this.queue.length && !this.mobs.length; }
  hurry() { if (!this.idle) return false; this.next = 0; this.tell("hurry"); return true; }
  burp() {
    const { power } = this;
    if (this.state !== "play" || this.waiting || !power) return false;
    this.gas = 0;
    this.blow(power - 1);
    return true;
  }
  /** Schiebt alles zurück, auch Omas Brief, und pustet die Sülze weg. Nur nach hinten wirkt er nicht. */
  blow(power) {
    const range = BURP.range[power];
    let wrong = 0, many = 0;
    this.tell("burp", { power, range });
    for (const mob of [...this.mobs]) {
      if (Math.hypot(mob.x - MIDDLE[0], (mob.y - MIDDLE[1]) / TALL) > range) continue;
      if (mob.rear) { wrong++; continue; }
      many++;
      mob.back = BURP.push[power] * (mob.kind === "boss" ? .35 : 1);
      mob.chill = 0;
      if (power === 2) mob.coat = "";
      if (!mob.good) this.hurt(mob, BURP.hurt[power], true);
    }
    for (const one of this.tools) if (one.shut && Math.hypot(one.x - MIDDLE[0], (one.y - MIDDLE[1]) / TALL) <= range) { one.shut = 0; this.tell("free", one); }
    this.foil(range);
    if (wrong && !many) this.tell("wrong");
  }
  /** Der Moment ist da: Ein Rülpser oder EXPUNGE macht zunichte, was der Endgegner gerade vorhat */
  foil(range = 999) {
    const { boss, plot } = this;
    if (!plot || !boss || Math.hypot(boss.x - MIDDLE[0], (boss.y - MIDDLE[1]) / TALL) > range) return;
    this.plot = null;
    if (this.plan.foe === "date") this.pages--;
    this.tell("foiled", { x: boss.x, y: boss.y });
  }
  cast(spell) {
    if (this.state !== "play" || this.waiting || !this.spells[spell]) return false;
    this.spells[spell]--;
    this.waiting = spell;
    return true;
  }
  /** Das Minispiel ist vorbei. strength: 0 bis 2 */
  release(strength) {
    const spell = this.waiting;
    this.waiting = "";
    if (spell === "FINALE") return this.strike(strength);
    this.tell("cast", { spell, strength });
    if (spell === "IDLE") this.frozen = STILL[strength];
    if (spell !== "EXPUNGE") return;
    this.foil();
    for (const mob of [...this.mobs]) if (!mob.good) this.hurt(mob, BLAST[strength], true);
  }
  /** Der letzte Schlag. Geht er daneben, rappelt sich der Endgegner einmal auf, und durch den Hintern rutscht noch etwas durch. */
  strike(strength) {
    const { boss } = this, late = this.plan.foe === "rear" ? [6, 3, 0][strength] : 0;
    if (strength || this.risen || !boss) {
      this.beaten = true;
      if (boss) this.fell(boss);
      this.tell("beaten", { x: boss?.x ?? MIDDLE[0], y: boss?.y ?? MIDDLE[1] - 60 });
      for (let i = 0; i < late; i++) this.queue.push({ kind: "chip", lane: 2, at: this.time + .4 + i * .5 });
      return;
    }
    this.risen = true;
    Object.assign(boss, { hp: Math.ceil(boss.full * .05), back: 90 });
    this.tell("risen");
  }
  /** Der echte Filter hat mitten in der Runde Spam gefressen: Das macht auch hier Platz. -> wie viele Mails dafür genommen wurden */
  feed(many) {
    const taken = this.state === "play" ? Math.max(0, Math.min(Math.floor(many) || 0, FEED - this.fed, ROOM - this.room)) : 0;
    this.fed += taken;
    this.room += taken;
    return taken;
  }
  /** Verloren, aber im Vorrat war noch etwas, das Platz schafft */
  revive(room) {
    if (this.state !== "lost" || room < 1) return false;
    Object.assign(this, { state: "play", room: Math.min(ROOM, room) });
    this.blow(2);
    return true;
  }

  // --- Was von selbst geschieht ---

  step(seconds) {
    this.events = [];
    for (let left = Math.min(seconds, .5); left > 1e-9 && this.state === "play" && !this.waiting; left -= 1 / 60) this.tick(Math.min(left, 1 / 60));
    return this.events;
  }
  tick(dt) {
    if (!this.begun) return;   // Die Uhr läuft erst, wenn das erste Gerät steht
    const { waves, foe } = this.plan;
    this.time += dt;
    this.next -= dt;
    if (this.next <= 0 && this.wave < waves.length) this.send(waves[this.wave]);
    for (const one of this.queue) if (MOBS[one.kind].good && !one.rung && one.at < this.time + 2) { one.rung = true; this.tell("bell", { lane: one.lane }); }   // Omas Brief klingelt vorher
    this.queue = this.queue.filter(one => one.at > this.time || !this.enter(one));
    this.frozen = Math.max(0, this.frozen - dt);
    if (foe && !this.frozen && !this.beaten) this[foe](dt);
    for (const mob of [...this.mobs]) this.walk(mob, dt);
    for (const one of this.tools) this.work(one, dt);
    for (const shot of this.shots) this.fly(shot, dt);
    this.mobs = this.mobs.filter(mob => !mob.gone);
    this.shots = this.shots.filter(shot => !shot.gone);
    if (this.room <= RATTLE && !this.rattled) { this.rattled = true; this.tell("rattle"); }
    if (this.room <= 0) { this.room = 0; this.state = "lost"; this.tell("lost"); return; }
    if (this.waiting || this.wave < waves.length || this.queue.length || this.mobs.length || foe && !this.beaten) return;
    this.state = "won";
    this.score = EATEN + this.room * FREE + (this.rattled ? 0 : SILENT) + Math.round(POST * this.post / this.plan.letters) + (this.torn ? 0 : WHOLE);
    this.tell("won");
  }
  get stars() { return this.state !== "won" ? 0 : 1 + BAR.filter(least => this.score >= least).length; }
  send(wave) {
    for (const [kind, many, gap, late, lane = 0] of wave) for (let i = 0; i < many; i++) this.queue.push({ kind, lane, at: this.time + late + i * gap });
    this.wave++;
    this.next = PACE;
    this.guard = this.coming;
    this.tell("wave", { wave: this.wave, last: this.wave === this.plan.waves.length, boss: Boolean(this.plan.foe) && this.wave === this.plan.waves.length });
    this.learn();
  }
  /** Hat ein Gerät mehr als die Hälfte des Schadens gemacht? Wer gut mischt, wird belohnt: Dann weiß der Spammer nicht, woran es liegt. */
  learn() {
    this.coming = "";
    if (!this.plan.memos.includes(this.wave + 1)) return;
    const all = Object.values(this.dealt).reduce((sum, one) => sum + one, 0), [name, much] = Object.entries(this.dealt).reduce((a, b) => b[1] > a[1] ? b : a, ["", 0]);
    if (!all) return;
    this.dealt = {};
    this.coming = much > all / 2 ? name : "";
    this.tell("memo", { name: this.coming, wave: this.wave + 1 });
  }
  /** Reicht die Zeit seit dem letzten Mal? Dann kündigt sich an, was der Endgegner vorhat, und nach WARN Sekunden geschieht es. */
  scheme(dt, begin, act) {
    if (this.plot) { this.plot.left -= dt; if (this.plot.left <= 0) { const { plot } = this; this.plot = null; act(plot); } return; }
    this.trick += dt;
    if (this.trick < TRICK[this.plan.foe]) return;
    this.trick = 0;
    const plot = begin();
    if (plot) { this.plot = { left: WARN, ...plot }; this.tell("plot", this.plot); }
  }
  /** „Unzustellbar“ stempelt das nächste Gerät ab, kurz vor dem Ziel zwei auf einmal */
  bounce(dt) {
    const { boss } = this;
    if (!boss || boss.way < 40) return;
    this.scheme(dt, () => {
      const near = this.tools.filter(one => !one.shut && Math.hypot(one.x - boss.x, one.y - boss.y) < 260).sort((a, b) => Math.hypot(a.x - boss.x, a.y - boss.y) - Math.hypot(b.x - boss.x, b.y - boss.y)).slice(0, this.far(boss) < 700 ? 2 : 1);
      return near.length && { spots: near.map(({ spot }) => spot) };
    }, ({ spots }) => { for (const one of this.tools) if (spots.includes(one.spot)) { one.shut = SHUT; this.tell("shut", { x: one.x, y: one.y }); } });
  }
  /** Der Terminkalender klappt auf und reißt ein Blatt ab: Ein Termin wird vorverlegt, beim letzten sind beide Bahnen doppelt gebucht */
  date(dt) {
    const { boss } = this;
    if (!boss || boss.way < 40 || !this.pages) return;
    this.scheme(dt, () => ({}), () => {
      const double = !--this.pages;
      for (const lane of double ? [0, 1] : [1]) for (let i = 0; i < 5; i++) this.queue.push({ kind: double ? "pill" : "chip", lane, at: this.time + .3 + i * (double ? .8 : .4) });
      this.tell("page", { double, x: boss.x, y: boss.y });
    });
  }
  /** Der Hintern schickt vier Salven, und dann alles auf einmal. Wer eine Salve ganz aufhält, schlägt ihm eine Kerbe. */
  rear(dt) {
    if (this.wave < this.plan.waves.length) return;
    const fire = (many, gap, kind) => { this.salvo++; for (let i = 0; i < many; i++) this.queue.push({ kind, lane: 2, salvo: this.salvo, many, at: this.time + i * gap }); }, quiet = !this.queue.length && !this.mobs.some(mob => !mob.good);
    if (this.salvos < 4) { this.scheme(dt, () => ({}), () => { fire(4, .5, this.salvos % 2 ? "chip" : "pill"); this.salvos++; this.tell("puff", {}); }); return; }
    if (!this.storm && quiet) { this.storm = 2; this.tell("hush"); return; }
    if (this.storm > 0) { this.storm -= dt; if (this.storm <= 0) { this.storm = -1; fire(6 + this.notches * 2, .42, "chip"); this.tell("puff", { all: true }); } return; }
    if (this.storm < 0 && quiet) { this.waiting = "FINALE"; this.tell("finale"); }
  }
  enter({ kind, lane, way = 0, salvo = 0, many = 0 }) {
    const { good = false } = MOBS[kind], { base, tough, might, foe } = this.plan, rear = foe === "rear" && lane === 2, hp = Math.round(MOBS[kind].hp * (good ? 1 : kind === "boss" ? might : base * (1 + tough * Math.max(0, this.wave - 1))));   // jede Welle ist zäher
    this.mobs.push({ id: this.id++, kind, lane, way, rear, salvo, many, hp, full: hp, good, hidden: kind === "fish", slow: 1, chill: 0, coat: good || kind === "boss" ? "" : this.guard, off: (this.random() - .5) * 12, x: -99, y: -99, back: 0 });
    if (rear && !way) { this.room = Math.min(ROOM, this.room + (MOBS[kind].bites || 1)); this.tell("out", { kind }); }   // Hinten heraus macht vorn Platz
    return true;
  }
  walk(mob, dt) {
    const line = this.tracks[mob.lane], speed = (MOBS[mob.kind].speed || line.length * FINE / WALK) * (this.help >= GIFTS.slow ? .93 : 1);
    mob.chill -= dt;
    if (mob.chill <= 0) mob.slow = 1;
    if (mob.back) { const step = Math.min(mob.back, 420 * dt); mob.back -= step; mob.way = Math.max(0, mob.way - step); }
    else if (!this.frozen || mob.good) mob.way += speed * mob.slow * dt;
    const i = Math.min(line.length - 2, Math.floor(mob.way / FINE)), [ax, ay] = line[i], [bx, by] = line[i + 1], t = Math.min(1, mob.way / FINE - i);
    mob.x = ax + (bx - ax) * t - (by - ay) / FINE * mob.off;
    mob.y = ay + (by - ay) * t + (bx - ax) / FINE * mob.off;
    if (mob.hidden && mob.way > line.length * FINE * .62) this.unmask(mob);
    if (mob.way < (line.length - 1) * FINE) return;
    mob.gone = true;
    if (mob.good) {   // Omas Kräutertee schafft Platz
      this.post++;
      this.score += Math.round(POST / this.plan.letters);
      this.room = Math.min(ROOM, this.room + TEA);
      this.tell("post", mob);
      return;
    }
    this.room -= MOBS[mob.kind].bites || 1;
    this.missed = mob.salvo || this.missed;
    if (mob.kind === "boss") { this.beaten = true; this.plot = null; }   // gegessen ist auch besiegt
    this.tell("leak", mob);
  }
  unmask(mob) { mob.hidden = false; this.tell("unmask", mob); }
  hurt(mob, much, raw = false, from = "") {
    if (mob.gone || mob.hp <= 0) return;
    if (from && mob.coat === from) much *= DULL[from];
    if (!raw && !mob.good) much = Math.max(1, much - (MOBS[mob.kind].armor || 0));
    if (from && !mob.good) this.dealt[from] = (this.dealt[from] || 0) + Math.min(mob.hp, much);
    mob.hp -= much;
    mob.hit = this.time;
    if (mob.hidden) this.unmask(mob);
    if (mob.hp > 0) return;
    if (mob.good) { mob.gone = true; this.torn++; this.tell("torn", mob); return; }
    if (mob.kind === "boss" && !this.risen) { mob.hp = 1; this.plot = null; if (!this.waiting) { this.waiting = "FINALE"; this.tell("finale"); } return; }
    if (mob.kind === "boss") { this.beaten = true; this.tell("beaten", mob); }
    this.fell(mob);
  }
  fell(mob) {
    const { worth, hp } = MOBS[mob.kind], { power } = this;
    mob.gone = true;
    this.money += worth;
    this.gas = Math.min(BURP.step * 3, this.gas + (this.room <= RATTLE ? 2 : 1));   // Wer am Platzen ist, muss doppelt so schnell rülpsen
    this.score = Math.min(EATEN + POST, this.score + Math.round(EATEN * hp / this.plan.points));
    this.tell("dead", { ...mob, worth, ready: this.power > power ? this.power : 0 });
    if (mob.salvo && !this.mobs.some(other => other.salvo === mob.salvo && !other.gone) && !this.queue.some(one => one.salvo === mob.salvo)) {
      if (this.notches && mob.salvo !== this.missed && this.storm >= 0) { this.notches--; this.tell("notch", { left: this.notches }); }
    }
    if (mob.kind === "parcel") for (let i = 0; i < 3; i++) this.enter({ kind: "chip", lane: mob.lane, way: Math.max(1, mob.way - i * 16) });
  }
  work(one, dt) {
    const kind = TOOLS[one.name], { step } = one, range = kind.range[step];
    if (one.shut) { one.shut = Math.max(0, one.shut - dt); return; }
    one.lid = Math.max(0, one.lid - dt);
    one.wait -= dt;
    if (one.wait > 0 || one.lid) return;
    const near = this.mobs.filter(mob => !mob.gone && Math.hypot(mob.x - one.x, mob.y - one.y) < range + MOBS[mob.kind].size * .4 && Math.hypot(mob.x - MIDDLE[0], (mob.y - MIDDLE[1]) / TALL) < PLATE + 24), bad = near.filter(mob => !mob.good && !mob.hidden);
    if (one.name === "jelly") {   // bremst alles, was kein Brief ist, und verkleidete Fische rutschen aus dem Umschlag
      for (const mob of near) if (!mob.good) { mob.slow = 1 - (1 - kind.slow[step]) * (mob.kind === "boss" ? .5 : 1) * (mob.coat === "jelly" ? DULL.jelly : 1); mob.chill = .7; this.hurt(mob, kind.hurt[step], true, "jelly"); }
      if (near.length) this.tell("jelly", one);
      one.wait = kind.wait[step];
      return;
    }
    if (!bad.length) return;
    const first = bad.reduce((a, b) => this.far(b) < this.far(a) ? b : a), thick = bad.reduce((a, b) => b.hp > a.hp ? b : a);
    one.wait = kind.wait[step];
    one.did = this.time;
    if (one.name === "klops") { one.turn = Math.atan2(first.x - one.x, first.y - one.y); this.shots.push({ x: one.x, y: one.y, to: first, hurt: kind.hurt[step] }); }
    if (one.name === "stamp") { this.hurt(thick, kind.hurt[step], false, "stamp"); if (!thick.gone) thick.back = thick.rear ? 0 : kind.push[step] * (thick.coat === "stamp" ? DULL.stamp : 1) * (thick.kind === "boss" ? .25 : 1); this.tell("stamp", thick); }   // nimmt sich immer den Dicksten vor
    if (one.name === "shred") { for (const mob of near) if (!mob.hidden) this.hurt(mob, kind.hurt[step], false, "shred"); this.tell("shred", one); }   // nimmt keine Rücksicht auf nette Post
  }
  /** Wie weit es für jemanden noch bis zu Dieter ist */
  far(mob) { return this.tracks[mob.lane].length * FINE - mob.way; }
  fly(shot, dt) {
    const dx = shot.to.x - shot.x, dy = shot.to.y - shot.y, far = Math.hypot(dx, dy), step = 520 * dt;
    if (shot.to.gone) { shot.gone = true; return; }
    if (far <= step + 6) { shot.gone = true; this.hurt(shot.to, shot.hurt, false, "klops"); this.tell("hit", { x: shot.x, y: shot.y }); return; }
    shot.x += dx / far * step;
    shot.y += dy / far * step;
  }
}
