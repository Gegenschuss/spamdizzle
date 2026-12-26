// Die Feier nach jedem Level, in allen vier Spielen dieselbe: Titel, Raketen aus dem, was übrig ist, Sterne, Goldregen und Dieter mittendrin.
// Meistens in anderthalb Sekunden vorbei. Die lange Fassung gibt es nur, wenn es wirklich etwas zu feiern gibt.

import { portraits } from "./arcade.js";
import { CREAM, INK, paint } from "./art.js";
import { el, number } from "./core.js";
import * as noise from "./noise.js";

const WIDE = 600, FLOOR = 14, GOLD = "#ffd21f", SPARKS = [GOLD, "#ff5f86", "#8dffb9", "#9cc0ff", "#ffb27a", "#fff"];
const some = list => list[Math.floor(Math.random() * list.length)], between = (from, to) => from + Math.random() * (to - from);
const ease = t => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3, back = t => { const u = Math.min(1, Math.max(0, t)) - 1; return 1 + 2.7 * u ** 3 + 1.7 * u ** 2; };
const STAR = `M${Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 29 : 62, a = i * Math.PI / 5 - Math.PI / 2; return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; }).join("L")}Z`;

/** Einmal malen, dann nur noch stempeln */
function stamp(wide, high, scale, draw) {
  const one = el("canvas", { width: Math.ceil(wide * scale), height: Math.ceil(high * scale) }), c = one.getContext("2d");
  c.scale(scale, scale); c.translate(wide / 2, high / 2); c.lineJoin = c.lineCap = "round";
  draw(c);
  return (ctx, x, y, size = 1) => ctx.drawImage(one, x - wide * size / 2, y - high * size / 2, wide * size, high * size);
}

class Gala {
  constructor(tray, { title, score, rockets, stars, record, grand }, face) {
    const box = tray.getBoundingClientRect();
    Object.assign(this, { title, score, stars, record, grand, face, high: Math.round(WIDE * box.height / box.width), rockets: Math.min(grand ? 12 : 4, rockets), time: 0, last: 0, shake: 0, sum: 0, next: 0, sparks: [], flying: [], rings: [], coins: [], settled: [], landed: [], heap: new Float32Array(WIDE / 12) });
    this.canvas = el("canvas", { className: "gala", "aria-hidden": "true" });
    this.canvas.width = Math.round(box.width * Math.min(2, devicePixelRatio || 1));
    this.scale = this.canvas.width / WIDE;
    this.canvas.height = Math.round(this.high * this.scale);
    this.ctx = this.canvas.getContext("2d");
    const { scale } = this, down = this.high - WIDE;   // auf dem hohen Brett ist überall etwas mehr Luft
    this.at = { title: 78 + down * .07, score: 140 + down * .09, stars: 232 + down * .2, dieter: 470 + down * .55 };
    this.gold = stamp(150, 150, scale, c => paint(c, [[STAR, GOLD, INK, 10]]));
    this.dull = stamp(150, 150, scale, c => paint(c, [[STAR, "#00000055", "#ffffff40"]], false));
    this.coin = stamp(28, 28, scale, c => paint(c, [["M-11 0a11 11 0 1 0 22 0a11 11 0 1 0 -22 0", GOLD, INK, 2], ["M-5 -5l4 -3", "", "#fff", 2]], false));
    this.flat = stamp(30, 16, scale, c => paint(c, [["M-11 0a11 5 0 1 0 22 0a11 5 0 1 0 -22 0", "#f2a900", INK, 2]], false));
    this.rays = stamp(840, 840, scale / 2, c => {
      const shade = c.createRadialGradient(0, 0, 30, 0, 0, 410);
      shade.addColorStop(0, "#ffd21fcc"); shade.addColorStop(.5, "#ffd21f44"); shade.addColorStop(1, "#ffd21f00");
      c.fillStyle = shade;
      for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 410, a, a + Math.PI / 14); c.fill(); }
    });
    // Der Ablauf: erst rattern die Kalorien, dann steigen die Raketen, dann schlagen die Sterne ein
    const plan = [];
    let at = grand ? .6 : .35;
    for (let i = 0; i < this.rockets; i++) { plan.push([at, () => this.launch(i)]); at += grand ? Math.min(.2, 1.4 / this.rockets) : .09; }
    if (this.rockets) at += grand ? .3 : .2;
    for (let i = 0; i < stars; i++) { plan.push([at, () => this.slam(i)]); at += grand ? .35 : .2; }
    if (record) { plan.push([at, () => { this.stamped = this.time; this.shake = .8; noise.boom(.8); noise.cash(); this.pop(WIDE * .8, this.at.dieter - 60, 40, 260); }]); at += .5; }
    plan.push([at + (grand ? .5 : .3), () => this.finish()]);
    this.plan = plan;
    this.done = new Promise(done => { this.finish = () => { this.over ||= this.time || 1; done(); }; });
  }
  launch(i) {
    const side = i % 2 ? 1 : -1;
    this.spit = this.time;
    this.flying.push({ x: WIDE / 2 + side * 14, y: this.at.dieter, tx: WIDE / 2 + side * between(110, 240), ty: between(120, this.high * .5), age: 0, color: SPARKS[i % SPARKS.length] });
    noise.zap(0);
  }
  place(i) { return [WIDE / 2 + (i - 1) * 138, this.at.stars - (i === 1 ? 20 : 0)]; }
  slam(i) {
    const [x, y] = this.place(i);
    this.landed[i] = this.time;
    this.shake = this.grand ? .5 + i * .3 : .3;
    noise.star(i + 1);
    if (this.grand) noise.boom(.3 + i * .15);
    this.pop(x, y, this.grand ? 26 + i * 12 : 16, 260 + i * 60);
    this.rings.push({ x, y, age: 0 });
  }
  pop(x, y, many, fast, color) {
    for (let i = 0; i < many && this.sparks.length < 380; i++) { const a = i / many * 6.283 + Math.random() * .3, v = fast * between(.55, 1.05); this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, long: between(.6, 1.2), color: color && Math.random() < .75 ? color : some(SPARKS) }); }
  }
  skip() {
    if (this.over) return;
    this.plan = [];
    this.flying = [];
    this.landed = Array.from({ length: this.stars }, (_, i) => this.landed[i] ?? -9);
    if (this.record) this.stamped ??= -9;
    noise.star(this.stars);
    this.finish();
  }
  step(dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 2.4);
    while (this.plan.length && this.plan[0][0] <= this.time) this.plan.shift()[1]();
    this.sum = this.over ? this.score : this.score * ease((this.time - .1) / (this.grand ? 1.1 : .5));
    for (const one of [...this.flying]) {
      one.age += dt / .5;
      if (one.age < 1) { this.sparks.push({ x: one.px ?? one.x, y: one.py ?? one.y, vx: between(-20, 20), vy: 60, age: 0, long: .28, color: "#ffb27a" }); continue; }
      this.flying.splice(this.flying.indexOf(one), 1);
      this.pop(one.tx, one.ty, 40, 300, one.color);
      this.rings.push({ x: one.tx, y: one.ty, age: 0 });
      noise.crunch(1, 3);
    }
    if (this.over && this.grand && this.time < this.over + 8 && this.time > (this.more ??= this.over + .9)) {   // hinter der Karte steigt noch eine Weile ab und zu eine auf
      this.more = this.time + between(.8, 1.6);
      const x = between(80, WIDE - 80);
      this.flying.push({ x, y: this.high * .7, tx: x + between(-60, 60), ty: between(60, this.high * .4), age: 0, color: some(SPARKS) });
    }
    for (const one of this.sparks) { one.age += dt; one.vx *= 1 - 1.6 * dt; one.vy = one.vy * (1 - 1.6 * dt) + 260 * dt; one.x += one.vx * dt; one.y += one.vy * dt; }
    this.sparks = this.sparks.filter(one => one.age < one.long);
    this.rings = this.rings.filter(one => (one.age += dt) < .5);
    // Goldregen: Pfandmünzen prallen einmal ab und bleiben als Haufen liegen
    if (this.landed.length && this.settled.length + this.coins.length < (this.grand ? 240 : 70) && (this.next -= dt) <= 0) { this.next = .024; this.coins.push({ x: between(20, WIDE - 20), y: -20, vx: between(-30, 30), vy: between(120, 280), turn: between(0, 7) }); }
    for (const one of this.coins) {
      one.vy += 620 * dt; one.x = Math.max(12, Math.min(WIDE - 12, one.x + one.vx * dt)); one.y += one.vy * dt; one.turn += 9 * dt;
      const slot = Math.min(this.heap.length - 1, Math.floor(one.x / 12)), floor = this.high - FLOOR - this.heap[slot];
      if (one.vy < 0 || one.y < floor) continue;
      if (!one.once) { one.once = true; one.y = floor; one.vy *= -.32; if (Math.random() < .15) noise.land(); continue; }
      one.gone = true;
      this.settled.push([one.x, floor]);
      for (const [by, up] of [[-1, 2.2], [0, 4.2], [1, 2.2]]) if (this.heap[slot + by] !== undefined) this.heap[slot + by] = Math.min(70, this.heap[slot + by] + up);
    }
    this.coins = this.coins.filter(one => !one.gone);
  }
  text(text, x, y, size, fill) {
    const { ctx } = this;
    ctx.font = `${size}px Shrikhand`; ctx.lineWidth = Math.max(5, size * .26); ctx.strokeStyle = INK; ctx.fillStyle = fill;
    ctx.strokeText(text, x, y); ctx.fillText(text, x, y);
  }
  draw() {
    const { ctx, time: t, high, scale, at } = this, mid = WIDE / 2, jolt = this.shake * 9;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, WIDE, high);
    ctx.globalAlpha = Math.min(1, t * 4) * .82; ctx.fillStyle = "#24040f"; ctx.fillRect(0, 0, WIDE, high);
    ctx.translate(between(-.5, .5) * jolt, between(-.5, .5) * jolt);
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = ctx.lineCap = "round";
    ctx.globalAlpha = Math.min(1, t * 2) * (.55 + this.landed.length * .15);
    ctx.save(); ctx.translate(mid, at.dieter); ctx.rotate(t * .35); this.rays(ctx, 0, 0); ctx.restore();
    // Dieter tanzt, und bei jeder Rakete geht der Deckel
    const beat = Math.abs(Math.sin(t * 5.2)), spit = this.spit === undefined ? 0 : Math.max(0, 1 - (t - this.spit) * 6), grow = Math.max(.05, back(t / .4)), size = 210 * grow, wide = size * (1 + spit * .14), tall = size * (1 - spit * .16);
    ctx.globalAlpha = .35; ctx.beginPath(); ctx.ellipse(mid, at.dieter + 104, 78 - beat * 14, 12, 0, 0, 7); ctx.fillStyle = "#000"; ctx.fill(); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(mid, at.dieter + 105 - beat * 24); ctx.rotate(Math.sin(t * 2.6) * .16); ctx.drawImage(this.face, -wide / 2, -tall, wide, tall); ctx.restore();
    for (let i = 0; i < 3; i++) {
      const [x, y] = this.place(i), when = this.landed[i], age = t - when;
      ctx.save(); ctx.translate(x, y); ctx.rotate((i - 1) * .16); if (i === 1) ctx.scale(1.18, 1.18);
      ctx.globalAlpha = Math.min(1, t * 3); this.dull(ctx, 0, 0); ctx.globalAlpha = 1;
      if (when !== undefined) this.gold(ctx, 0, 0, age < .16 ? 3.4 - 2.4 * (age / .16) : 1 + Math.sin(Math.min(1, (age - .16) / .3) * Math.PI) * .14);
      ctx.restore();
    }
    // Die Buchstaben fallen einzeln herein und wippen dann
    const big = Math.min(60, 560 / (this.title.length * .56)); ctx.font = `${big}px Shrikhand`;
    const widths = [...this.title].map(one => ctx.measureText(one).width); let x = mid - widths.reduce((a, b) => a + b, 0) / 2;
    const letters = [...this.title].map((one, i) => { const place = [one, x + widths[i] / 2, at.title - (1 - back((t - .02 - i * .02) / .34)) * 150 + Math.sin(t * 4 + i * .6) * 3]; x += widths[i]; return place; });
    ctx.strokeStyle = INK; ctx.lineWidth = big * .28;
    for (const [one, left, y] of letters) ctx.strokeText(one, left, y);
    const gloss = t * .55 % 1.6 * this.title.length;
    letters.forEach(([one, left, y], i) => { ctx.fillStyle = Math.abs(i - gloss) < 1.2 ? "#fff" : GOLD; ctx.fillText(one, left, y); });
    this.text(number.format(Math.round(this.sum)), mid, at.score, 40, CREAM);
    ctx.strokeStyle = "#fff";
    for (const one of this.rings) { ctx.globalAlpha = (1 - one.age / .5) * .7; ctx.lineWidth = 5 * (1 - one.age / .5) + .5; ctx.beginPath(); ctx.arc(one.x, one.y, 30 + one.age * 260, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (const one of this.flying) { const k = ease(one.age); one.px = one.x + (one.tx - one.x) * k; one.py = one.y + (one.ty - one.y) * k; ctx.beginPath(); ctx.arc(one.px, one.py, 7, 0, 7); ctx.fillStyle = one.color; ctx.fill(); }
    ctx.lineWidth = 3.4;
    for (const one of this.sparks) { ctx.globalAlpha = 1 - one.age / one.long; ctx.strokeStyle = one.color; ctx.beginPath(); ctx.moveTo(one.x, one.y); ctx.lineTo(one.x - one.vx * .045, one.y - one.vy * .045); ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (const [left, y] of this.settled) this.flat(ctx, left, y + 5);
    for (const one of this.coins) { ctx.save(); ctx.translate(one.x, one.y); ctx.scale(Math.max(.14, Math.abs(Math.cos(one.turn))), 1); this.coin(ctx, 0, 0); ctx.restore(); }
    if (this.stamped !== undefined) {
      const age = t - this.stamped, much = age < .14 ? 2.6 - 1.6 * age / .14 : 1;
      ctx.save(); ctx.translate(WIDE * .8, at.dieter - 70); ctx.rotate(-.2); ctx.scale(much, much); ctx.globalAlpha = Math.min(1, age * 9); this.text(this.record, 0, 0, Math.min(38, 330 / this.record.length), "#ff8fa8"); ctx.restore();
    }
  }
  tick(now) {
    if (this.gone) return;
    this.frame = requestAnimationFrame(later => this.tick(later));
    this.step(Math.min(.05, (now - (this.last || now)) / 1000));
    this.last = now;
    this.draw();
  }
  close() {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.canvas.remove();
    this.canvas.width = this.canvas.height = this.face.width = this.face.height = 0;
    this.finish();
  }
}

/** Die Leertaste und ihre Freunde spulen vor, sonst drücken sie nichts */
const hasten = (show, event) => {
  if (![" ", "Enter", "Escape"].includes(event.key) || show.over || show.gone) return;
  event.preventDefault(); event.stopPropagation();
  if (!event.repeat && show.time > .3) show.skip();
};

/** what: title, score, rockets (was übrig war), stars (1 bis 3), record (der Stempel oder null), grand: die lange Fassung
 * -> { done: wenn die Karte kommen kann, skip(): vorspulen, close(): alles weg } */
export async function celebrate(tray, what) {
  const faces = await portraits(420), show = new Gala(tray, what, faces.glad);
  for (const [mood, canvas] of Object.entries(faces)) if (mood !== "glad") canvas.width = canvas.height = 0;
  show.canvas.addEventListener("pointerdown", () => { if (show.time > .3) show.skip(); });
  const keys = event => hasten(show, event);
  addEventListener("keydown", keys, true);
  show.done.then(() => removeEventListener("keydown", keys, true));
  tray.append(show.canvas);
  show.frame = requestAnimationFrame(now => show.tick(now));
  return show;
}
