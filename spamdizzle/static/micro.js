// Vor jedem Zauber drei Sekunden Können: Wie gut man abschneidet, entscheidet, wie stark er wird.
//
// Fünfzig Spiele, alle mit Maus, Finger oder Tastatur: zwanzig hier, dreißig in micro-post.js, micro-office.js und micro-belly.js. Dazu
// der letzte Schlag für jeden Endgegner in micro-boss.js. Die Bühne ist 100 mal 100 groß. Jedes Spiel hat step (was in dt Sekunden
// geschieht), draw, score (0 bis 1) und, wenn es vor der Zeit entschieden ist, over. Läuft eine Pointe unter dem Urteil weiter, auch
// after. test_micro.mjs spielt jedes mit jeder Steuerung.

import { ART, INK, LETTER, MAIL, foe, paint, sheet } from "./art.js";
import { el, number, t } from "./core.js";
import { calm } from "./dieter.js";
import * as noise from "./noise.js";

export const RED = "#e0304f", PINK = "#ff8fa8", GOLD = "#ffd21f", GREEN = "#2fb36a", BLUE = "#4b86f5", STEEL = "#dfe8ec", WHITE = "#fff", TURN = Math.PI * 2;
export { LETTER };
export const MEAT = ART[0], PARCEL = ART[5];
export const TIN = [["M20 20H80V84H20Z", "#fff3dd"], ["M16 12H84V27H16Z", STEEL], ["M16 78H84V92H16Z", STEEL], ["M38 46h.1M62 46h.1", "", WHITE, 18], ["M39 47h.1M61 47h.1", "", INK, 8], ["M35 61H65Q63 74 50 74Q37 74 35 61Z", INK]];
export const OPEN = [["M22 22Q50 -4 78 22Z", PINK], ...TIN];
export const BUG = [["M32 32L20 20M68 32L80 20M26 50H10M74 50H90M32 68L20 80M68 68L80 80", "", INK, 8], ["M50 24A26 26 0 1 1 49.9 24Z", "#7ed957"], ["M40 44h.1M60 44h.1", "", INK, 10], ["M40 62Q50 53 60 62", "", INK, 6]];
export const STAMP = [["M38 6H62L58 40H42Z", "#c98a5e"], ["M18 38H82V62H18Z", "#7d4452"], ["M22 62H78V74H22Z", RED]], COVER = [["M38 48Q50 26 62 48", "", INK, 7], ["M10 48H90V62H10Z", STEEL]];
const HOOK = [["M56 0V60Q56 80 39 80Q24 80 24 62L34 68", "", INK, 17], ["M56 0V60Q56 80 39 80Q24 80 24 62L34 68", "", GOLD, 8]];

export const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const WAYS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }, ROUND = Object.keys(WAYS);
export const pressed = hand => Boolean(hand.tap || hand.act);
export const held = hand => (hand.keys.has("right") ? 1 : 0) - (hand.keys.has("left") ? 1 : 0);
/** Hin und her: der Maus nach oder mit den Pfeiltasten */
export const steer = (x, hand, dt, fast = 115) => clamp(hand.mouse ? x + clamp(hand.x - x, -300 * dt, 300 * dt) : x + held(hand) * fast * dt, 9, 91);
/** Dasselbe in beide Richtungen: bewegt game.x und game.y. above: so weit über dem Finger, damit er nichts verdeckt */
export function roam(game, hand, dt, fast = 115, above = 0) {
  const go = (from, to, less, more) => clamp(hand.mouse ? from + clamp(to - from, -400 * dt, 400 * dt) : from + ((hand.keys.has(more) ? 1 : 0) - (hand.keys.has(less) ? 1 : 0)) * fast * dt, 3, 97);
  game.x = go(game.x, hand.x, "left", "right");
  game.y = go(game.y, hand.y - (hand.touch ? above : 0), "up", "down");
}
/** In welche der vier Richtungen es geht: Pfeiltaste, oder wo man von der Mitte aus hintippt */
export const toward = (x, y) => Math.abs(x - 50) > Math.abs(y - 50) ? x > 50 ? "right" : "left" : y > 50 ? "down" : "up";
/** Auswählen: antippen, oder mit den Pfeiltasten hin und mit der Leertaste nehmen. Ergibt den genommenen Platz oder -1. */
export function pick(game, hand, wide, high = wide) {
  const { spots } = game;
  if (hand.tap) {
    const { x, y } = hand.tap, near = spots.map((spot, i) => [Math.hypot(spot.x - x, spot.y - y), i]).filter(([, i]) => !spots[i].gone && Math.abs(spots[i].x - x) < wide && Math.abs(spots[i].y - y) < high).sort(([a], [b]) => a - b)[0];
    if (!near) return -1;
    return game.on = near[1];
  }
  for (const key of hand.hits) {
    const [dx, dy] = WAYS[key], from = spots[game.on];
    const [next] = spots.map((spot, i) => { const x = spot.x - from.x, y = spot.y - from.y, far = x * dx + y * dy; return [far > 2 && !spot.gone ? far + 2.2 * Math.abs(x * dy + y * dx) : Infinity, i]; }).sort(([a], [b]) => a - b);
    if (next[0] < Infinity) { game.on = next[1]; noise.tick(); }
  }
  return hand.act && !spots[game.on].gone ? game.on : -1;   // der Rahmen springt nicht von selbst weiter, sonst genügte blindes Drücken
}
export function mixed(random, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Womit gezeichnet wird, alles in Hundertsteln der Bühne */
export class Pen {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.sheets = new Map();
    this.sparks = [];
  }
  clear(wall) {
    const { ctx, canvas } = this, k = canvas.width / 100;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, 100, 100);
    ctx.lineJoin = ctx.lineCap = "round";
  }
  art(shapes, x, y, size, { turn = 0, wide = 1, high = 1, see = 1 } = {}) {
    const { ctx, canvas, sheets } = this;
    const fine = Math.max(16, Math.ceil(canvas.width * (size > 36 ? .7 : .3)));   // was groß dasteht, soll auch scharf sein
    if (!(sheets.get(shapes)?.width >= fine)) sheets.set(shapes, sheet(fine, brush => paint(brush, shapes)));
    ctx.save();
    ctx.globalAlpha = see;
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(wide, high);
    ctx.drawImage(sheets.get(shapes), -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  box(x, y, wide, high, fill, { round = 3, thick = 1.5, line = INK, turn = 0 } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.roundRect(-wide / 2, -high / 2, wide, high, Math.min(round, wide / 2, high / 2));
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (thick) { ctx.strokeStyle = line; ctx.lineWidth = thick; ctx.stroke(); }
    ctx.restore();
  }
  dot(x, y, big, fill, { thick = 1.5, line = INK, from = 0, to = TURN } = {}) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(x, y, big, from, to);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (thick) { ctx.strokeStyle = line; ctx.lineWidth = thick; ctx.stroke(); }
  }
  line(points, thick = 1.5, color = INK) {
    const { ctx } = this;
    ctx.beginPath();
    points.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.strokeStyle = color;
    ctx.lineWidth = thick;
    ctx.stroke();
  }
  /** Eine eckige Fläche */
  shape(points, fill, { thick = 1.5, line = INK } = {}) {
    const { ctx } = this;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (thick) { ctx.strokeStyle = line; ctx.lineWidth = thick; ctx.stroke(); }
  }
  yes(x, y, size, color = GREEN) { const way = [[x - size * .45, y], [x - size * .1, y + size * .35], [x + size * .5, y - size * .4]]; this.line(way, size * .42); this.line(way, size * .22, color); }
  no(x, y, size, color = RED) { for (const [wide, tint] of [[.42, INK], [.22, color]]) for (const way of [1, -1]) this.line([[x - size * .4, y - size * .4 * way], [x + size * .4, y + size * .4 * way]], size * wide, tint); }
  words(text, x, y, size, { color = INK, most = 90, turn = 0, edge = "", loud = true } = {}) {
    const { ctx } = this, font = big => loud ? `${big}px Shrikhand, Barlow, sans-serif` : `600 ${big}px Barlow, sans-serif`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = font(10);
    ctx.font = font(Math.min(size, most / ctx.measureText(text).width * 10));
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = size * .28; ctx.strokeText(text, 0, 0); }
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  /** Ein Pfeil in eine der vier Richtungen */
  arrow(way, x, y, size, color = INK) {
    const { ctx } = this, [dx, dy] = WAYS[way];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.scale(size / 10, size / 10);
    ctx.beginPath();
    for (const [a, b] of [[4, 0], [-.5, -4], [-.5, -1.5], [-4, -1.5], [-4, 1.5], [-.5, 1.5], [-.5, 4]]) ctx.lineTo(a, b);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
  /** Der Rahmen um das, was gerade mit den Tasten gewählt ist */
  frame(x, y, wide, high = wide) { this.box(x, y, wide, high, "", { round: 4, thick: 2.6, line: WHITE }); this.box(x, y, wide + 2.6, high + 2.6, "", { round: 5, thick: 1.3 }); }
  burst(x, y, color, many = 10) {
    for (let i = 0; i < (calm.matches ? 2 : many); i++) { const way = Math.random() * TURN, fast = 20 + Math.random() * 45; this.sparks.push({ x, y, dx: Math.cos(way) * fast, dy: Math.sin(way) * fast - 20, left: .5 + Math.random() * .3, big: 1 + Math.random() * 2, color }); }
  }
  spray(dt) {
    this.sparks = this.sparks.filter(one => (one.left -= dt) > 0);
    for (const one of this.sparks) { one.dy += 130 * dt; one.x += one.dx * dt; one.y += one.dy * dt; this.box(one.x, one.y, one.big, one.big, one.color, { thick: 0, round: .5, turn: one.left * 9 }); }
  }
}

/** order: was zu tun ist. how: welche Tasten es braucht, tap, hold und pick heißen Leertaste. start(random, pace, fresh): pace ab 1, je höher das
 * Level, desto flotter. fresh: Jemand hat das Spiel höchstens zum zweiten Mal vor sich. */
export const GAMES = {
  stamp: { order: t("Nur Spam stempeln!"), wall: "#8ccbf5", how: "tap", miss: game => game.mails.some(({ good, done }) => good && done) ? t("Oma hat jetzt einen Stempel.") : t("Spam ohne Stempel."), start: (random, pace) => {
    let x = 4 - random() * 6;
    const good = Math.floor(random() * 3);   // einer ist von Oma, der bekommt keinen Stempel
    return {
      mails: [0, 1, 2, 3].map(i => ({ x: i ? x -= (24 + random() * 4) * pace : x, good: i === good, done: false })), down: 0, missed: 0, belt: 0,
      step(dt, hand, pen) {
        this.belt += 48 * pace * dt;
        for (const mail of this.mails) mail.x += 48 * pace * dt;
        this.down = Math.max(0, this.down - dt * 5);
        if (!pressed(hand) || this.down > .4) return;
        this.down = 1;
        const hit = this.mails.find(({ x, done }) => !done && Math.abs(x - 50) < 11);
        if (hit) { hit.done = true; noise.boom(.3); pen.burst(50, 60, hit.good ? "#a5e3c4" : RED); } else this.missed++;
        if (!hit || hit.good) noise.refuse();
      },
      get over() { return this.mails.every(({ x, done }) => done ? x > 58 : x > 64); },
      get score() { return clamp(this.mails.reduce((sum, { good, done }) => sum + (done ? good ? -.6 : 1 / 3 : 0), 0) - this.missed * .25); },
      draw(pen) {
        pen.box(50, 78, 120, 14, "#5a4a52");
        for (let i = -1; i < 11; i++) pen.line([[i * 10 + this.belt % 10, 73], [i * 10 + this.belt % 10 - 4, 83]], 1.2, "#8d7a84");
        for (const { x, good, done } of this.mails) { pen.art(good ? LETTER : MAIL, x, 60, 26); if (done) { pen.box(x, 62, 21, 7, "", { line: RED, thick: 1.3, round: 1, turn: -.2 }); pen.words("SPAM", x, 62.5, 6, { color: RED, turn: -.2 }); } }
        pen.art(STAMP, 50, 20 + this.down * 20, 36);
      },
    };
  } },
  popups: { order: t("Wegklicken!"), wall: "#a5e3c4", how: "cross pick", miss: t("Da sind noch Fenster offen."), start: random => ({
    spots: mixed(random, [0, 1, 2, 3, 4, 5]).slice(0, 4).map((at, i) => ({ x: 25 + at % 3 * 31 + random() * 6 - 3, y: (at < 3 ? 26 : 62) + random() * 8 - 4, text: ["SALE", "WOW", "-90 %", "!!!"][i], wall: [GOLD, PINK, BLUE, GREEN][i], gone: false })), on: 0,
    step(dt, hand, pen) {
      const at = pick(this, hand, 9);
      if (at < 0) return;
      const { x, y, wall } = this.spots[at];
      this.spots[at].gone = true;
      noise.land();
      pen.burst(x - 11, y + 7, wall, 14);
    },
    get over() { return this.spots.every(({ gone }) => gone); },
    get score() { return this.spots.filter(({ gone }) => gone).length / 4; },
    draw(pen, hand) {
      this.spots.forEach(({ x, y, text, wall, gone }, i) => {
        if (!hand.mouse && i === this.on) pen.frame(x - 11, y + 7, 33, 25);
        if (gone) return;
        pen.box(x - 11, y + 7, 31, 23, WHITE);
        pen.box(x - 11, y - 1, 31, 7, wall);
        pen.words(text, x - 11, y + 11, 9, { most: 26 });
        pen.dot(x, y - 1, 4.5, RED);
        pen.line([[x - 1.7, y - 2.7], [x + 1.7, y + .7]], 1.4, WHITE);
        pen.line([[x + 1.7, y - 2.7], [x - 1.7, y + .7]], 1.4, WHITE);
      });
    },
  }) },
  nothing: { order: t("Nicht drücken!"), wall: "#ffd86b", how: "", start: () => ({
    done: false, clock: 0,
    step(dt, hand, pen) { this.clock += dt; if (!pressed(hand) && !hand.hits.length) return; this.done = true; noise.refuse(); pen.burst(50, 52, RED, 30); },
    get over() { return this.done; },
    get score() { return this.done ? 0 : 1; },
    draw(pen) {
      const beat = 1 + Math.sin(this.clock * 9) * .04;
      pen.dot(50, 59, 33 * beat, "#a01530");
      pen.dot(50, this.done ? 58 : 52, 33 * beat, RED);
      pen.dot(50, this.done ? 58 : 52, 28 * beat, "", { line: "#ff7d92", thick: 1.3 });
      pen.words(t("GEWINN"), 50, this.done ? 53 : 47, 12, { color: WHITE, most: 46 });
      pen.words(t("ABHOLEN"), 50, this.done ? 65 : 59, 12, { color: WHITE, most: 46 });
      pen.words(this.done ? t("Reingefallen.") : t("Noch durchhalten: {0}", number.format(Math.max(0, Math.ceil(LONG - this.clock)))), 50, 13, 7, { loud: false });
    },
  }) },
  catch: { order: t("Auffangen!"), wall: "#ffc9a3", how: "sides", touch: "drag", miss: t("Zu viel fallen lassen."), start: (random, pace) => {
    let x = 50, places;
    const next = () => { const far = 20 + random() * 20, way = x + far > 88 || x - far > 12 && random() < .5 ? -1 : 1; return x += way * far; };
    do { x = 50; places = Array.from({ length: 4 }, next); } while (places.filter(place => Math.abs(place - 50) < 15).length > 1);   // sonst fängt auch, wer nur dasteht
    return {
      x: 50, bites: places.map((place, i) => ({ x: place, at: .05 + i * .45 / pace, y: -10, state: "" })), clock: 0, chew: 0, rush: 0,
      /** In voller Fahrt klappt der Deckel zu. Mit den Pfeiltasten wird es nie so schnell. */
      get shut() { return this.rush > 65; },
      step(dt, hand, pen) {
        const { x: before } = this;
        this.clock += dt;
        this.chew = Math.max(0, this.chew - dt * 4);
        this.x = steer(this.x, hand, dt);
        this.rush = hand.mouse ? this.rush + (Math.abs(this.x - before) / dt - this.rush) * Math.min(1, dt * 22) : 0;
        for (const bite of this.bites) {
          if (bite.state || this.clock < bite.at) continue;
          bite.y += 80 * pace * dt;
          if (bite.y > 68 && bite.y < 81 && !this.shut && Math.abs(bite.x - this.x) < 13) { bite.state = "eaten"; this.chew = 1; noise.crunch(1, 3); pen.burst(bite.x, 68, PINK); }
          if (bite.y > 94) { bite.state = "lost"; noise.refuse(); pen.burst(bite.x, 94, PINK, 6); }
        }
      },
      get over() { return this.bites.every(({ state }) => state); },
      get score() { return this.bites.filter(({ state }) => state === "eaten").length / 4; },
      draw(pen) {
        pen.box(50, 97, 110, 8, "#a8623a");
        pen.art(this.shut ? TIN : OPEN, this.x, 80, 27, { high: 1 - this.chew * .15, wide: 1 + this.chew * .1 });
        for (const { x, y, state } of this.bites) if (!state) pen.art(MEAT, x, y, 18, { turn: y * .05 });
      },
    };
  } },
  pump: { order: t("Bis Grün pumpen!"), wall: "#b8f0ee", how: "tap", miss: game => game.burst ? t("Geplatzt.") : t("Zu wenig Luft."), start: () => ({
    full: 0, push: 0, kept: 0, burst: false,
    step(dt, hand, pen) {
      this.push = Math.max(0, this.push - dt * 7);
      if (this.burst) return;
      this.full = Math.max(0, this.full - .05 * dt);
      if (pressed(hand)) { this.full += .11; this.push = 1; noise.land(); }
      this.kept = this.good ? this.kept + dt : 0;
      if (this.full > 1) { this.burst = true; noise.boom(.8); pen.burst(66, 44, PINK, 40); }
    },
    get good() { return this.full > .7 && this.full < .92; },
    get over() { return this.burst || this.kept > .8; },
    get score() { return this.burst ? 0 : this.good ? 1 : this.full > .5 ? .6 : 0; },
    draw(pen) {
      pen.line([[30, 78], [44, 86], [60, 74]], 3);
      if (!this.burst) pen.art(MEAT, 66, 48, 22 + this.full * 42, { turn: this.full > .8 ? Math.sin(this.full * 90 + this.push * 9) * .05 : 0 });
      pen.box(22, 42 + this.push * 14, 5, 40, STEEL);
      pen.box(22, 22 + this.push * 14, 24, 9, RED);
      pen.box(22, 68, 20, 34, "#23c4c0");
      pen.box(22, 87, 34, 8, RED);
      pen.box(92, 50, 7, 70, WHITE);
      pen.box(92, 85 - 70 * .81, 7, 70 * .22, GREEN, { round: 0 });
      pen.box(92, 85 - 70 * clamp(this.full), 13, 3, RED, { round: 1 });
    },
  }) },
  dodge: { order: t("Ausweichen!"), wall: "#8fb8ff", how: "sides", touch: "drag", miss: t("Am Haken gelandet."), start: (random, pace) => ({
    x: 50, hooks: [], casts: mixed(random, [0, 0, 1, 1, 1]).map((beside, i) => ({ beside, at: (.32 + i * .47 + random() * .08) / pace })), clock: 0, hurt: 0, sore: 0,   // 0: einer direkt auf den Brief, 1: links und rechts daneben, da hält man still
    step(dt, hand, pen) {
      this.clock += dt;
      this.sore = Math.max(0, this.sore - dt * 2);
      this.x = steer(this.x, hand, dt, 125);
      if (this.casts[0]?.at < this.clock) for (const off of this.casts.shift().beside ? [-27, 27] : [random() * 10 - 5]) this.hooks.push({ x: this.x + off, age: 0, hit: false });
      for (const hook of this.hooks) {
        hook.age += dt * pace;
        const deep = this.deep(hook.age);
        if (!hook.hit && deep > 70 && Math.abs(hook.x - this.x) < 11) { hook.hit = true; this.hurt++; this.sore = 1; noise.refuse(); pen.burst(this.x, 78, WHITE, 16); }
      }
    },
    /** Erst zeigt sich die Schnur, dann schnellt der Haken herunter, wartet unten, ob jemand hineinschwimmt, und verschwindet wieder */
    deep: age => age < .38 ? 4 : age < .6 ? 4 + (age - .38) / .22 * 78 : age < .86 ? 82 : 82 - (age - .86) * 200,
    get over() { return !this.casts.length && this.hooks.every(({ age }) => age > .92); },
    get score() { return this.clock < 1 ? 1 : clamp(1 - this.hurt * .35); },
    draw(pen) {
      pen.box(50, 97, 110, 10, "#3c5fae");
      pen.art(LETTER, this.x, 81, 22, { turn: this.sore * Math.sin(this.clock * 40) * .3 });
      for (const { x, age } of this.hooks) { const deep = this.deep(age); if (deep < -12) continue; pen.line([[x + 1.2, -5], [x + 1.2, deep - 8]], .9); pen.art(HOOK, x, deep - 7, 20); }
    },
  }) },
  password: { order: t("Passwort eingeben!"), wall: "#d9c8ff", how: "cross", miss: t("Passwort falsch."), start: random => ({
    code: Array.from({ length: 4 }, () => ROUND[Math.floor(random() * 4)]), done: 0, wrong: 0, shake: 0,
    step(dt, hand) {
      this.shake = Math.max(0, this.shake - dt * 4);
      const keys = hand.tap && hand.tap.y > 62 ? [["left", "up", "down", "right"][Math.floor(clamp(hand.tap.x / 100, 0, .999) * 4)]] : hand.hits;
      for (const key of keys) if (this.done < 4) { if (key === this.code[this.done]) { this.done++; noise.star(this.done % 3); } else { this.wrong++; this.shake = 1; noise.refuse(); } }
    },
    get over() { return this.done === 4; },
    get score() { return clamp(this.done / 4 - this.wrong * .2); },
    draw(pen) {
      pen.box(50 + Math.sin(this.shake * 25) * this.shake * 3, 34, 92, 26, WHITE);
      this.code.forEach((way, i) => { const x = 23 + i * 18 + Math.sin(this.shake * 25) * this.shake * 3; if (i < this.done) pen.dot(x, 34, 4, GREEN); else pen.arrow(way, x, 34, i === this.done ? 15 : 12, i === this.done ? RED : INK); });
      ["left", "up", "down", "right"].forEach((way, i) => { pen.box(14 + i * 24, 77, 20, 20, "#f3ecff", { round: 5 }); pen.box(14 + i * 24, 75, 20, 18, WHITE, { round: 5 }); pen.arrow(way, 14 + i * 24, 75, 12); });
    },
  }) },
  link: { order: t("Abmelden!"), wall: "#ffd9df", how: "cross pick", miss: t("Der Link ist entwischt."), start: (random, pace) => ({
    x: 50, y: 76, link: { x: 30, y: 34 }, age: 0, caught: 0,
    hop() {
      const { x, y } = this.link;
      do this.link = { x: 18 + random() * 64, y: 16 + random() * 66 }; while (Math.hypot(this.link.x - x, this.link.y - y) < 24 || Math.hypot(this.link.x - x, this.link.y - y) > 48);
      this.age = 0;
      noise.swap();
    },
    step(dt, hand, pen) {
      this.age += dt;
      if (hand.mouse) { this.x = hand.x; this.y = hand.y; } else { this.x = clamp(this.x + held(hand) * 115 * dt, 3, 97); this.y = clamp(this.y + ((hand.keys.has("down") ? 1 : 0) - (hand.keys.has("up") ? 1 : 0)) * 115 * dt, 3, 97); }
      const { x, y } = hand.tap || this;
      if (pressed(hand) && Math.abs(this.link.x - x) < 17 && Math.abs(this.link.y - y) < 8.5) { this.caught++; noise.star(this.caught - 1); pen.burst(x, y, BLUE, 16); if (this.caught < 2) this.hop(); } else if (this.age > 1.15 / pace) this.hop();
    },
    get over() { return this.caught === 2; },
    get score() { return this.caught / 2; },
    draw(pen, hand) {
      for (let i = 0; i < 8; i++) pen.box(50 - i % 3 * 7, 12 + i * 11, 80 - i % 3 * 14, 3, "#f5b8c3", { thick: 0 });
      const { x, y } = this.link;
      pen.box(x, y, 33, 12, WHITE, { round: 6 });
      pen.words(t("abmelden"), x, y - .3, 6.5, { color: "#2458c5", most: 27, loud: false });
      pen.line([[x - 11, y + 3.3], [x + 11, y + 3.3]], .6, "#2458c5");
      for (let i = 0; i < 2; i++) pen.dot(46 + i * 8, 88, 2.5, i < this.caught ? GREEN : WHITE, { thick: 1 });
      if (!hand.mouse) { pen.line([[this.x - 5, this.y], [this.x + 5, this.y]], 2); pen.line([[this.x, this.y - 5], [this.x, this.y + 5]], 2); }
    },
  }) },
  slots: { order: t("Drei Gleiche stoppen!"), wall: "#2fb36a", how: "tap", miss: t("Keine drei Gleichen."), start: (random, pace) => ({
    at: [0, 1, 2].map(() => random() * 3), stopped: 0, bounce: 0,
    step(dt, hand, pen) {
      this.bounce = Math.max(0, this.bounce - dt * 5);
      for (let i = this.stopped; i < 3; i++) this.at[i] += 3.1 * pace * dt;
      if (!pressed(hand) || this.stopped > 2) return;
      this.at[this.stopped] = Math.round(this.at[this.stopped]);
      this.stopped++;
      this.bounce = 1;
      noise.land();
      if (this.stopped === 3) { if (this.score > .9) { noise.cash(); pen.burst(50, 48, GOLD, 40); } else if (!this.score) noise.refuse(); }
    },
    get over() { return this.stopped === 3; },
    get score() { return this.stopped < 3 ? 0 : [0, 1, .4, 0][new Set(this.at.map(at => at % 3)).size]; },   // zwei Gleiche schafft man auch blind
    draw(pen) {
      pen.box(50, 50, 92, 48, RED, { round: 8, thick: 2 });
      this.at.forEach((at, i) => {
        const x = 22 + i * 28, { ctx } = pen;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x - 12, 32, 24, 36, 3);
        ctx.fillStyle = WHITE;
        ctx.fill();
        ctx.clip();
        for (let k = -1; k < 3; k++) { const one = Math.floor(at) + k; pen.art(ART[[0, 2, 3][((one % 3) + 3) % 3]], x, 50 + (at - one) * 24, 20); }
        ctx.restore();
        pen.box(x, 50, 24, 36, "", { line: i === this.stopped ? GOLD : INK, thick: i === this.stopped ? 2.5 : 1.5 });
      });
      pen.box(50, 84, 26, 11, GOLD, { round: 6 });
      pen.words("STOP", 50, 84.5, 8);
    },
  }) },
  sort: { order: t("Sortieren!"), wall: "#f7e08a", how: "sides", touch: "swipe", miss: t("Zu viel auf der falschen Seite."), start: random => ({
    mails: mixed(random, [true, true, false, false, random() < .5]), at: 0, right: 0, flown: 1, last: null, from: null, x: 50,
    step(dt, hand, pen) {
      this.flown = Math.min(1, this.flown + dt * 6);
      let way = hand.hits.find(key => key === "left" || key === "right");
      // Wer den Brief anfasst, zieht ihn hinüber. Sonst zählt die Seite, auf die man tippt.
      if (hand.tap && Math.abs(hand.tap.x - 50) < 17 && Math.abs(hand.tap.y - 34) < 19) this.from = hand.tap.x; else if (hand.tap) way = hand.tap.x < 50 ? "left" : "right";
      const far = this.from === null ? 0 : hand.x - this.from;
      this.x = 50 + far;
      if (this.from !== null && (Math.abs(far) > 9 || !hand.down)) { if (Math.abs(far) > 3) way = far < 0 ? "left" : "right"; this.from = null; this.x = 50; }
      if (!way || this.at > 4) return;
      const spam = this.mails[this.at++], good = spam === (way === "left");
      this.right += good ? 1 : -1;
      this.last = { spam, way };
      this.flown = 0;
      if (good) noise.pick(); else { noise.refuse(); pen.burst(way === "left" ? 16 : 84, 66, RED, 14); }
    },
    get over() { return this.at > 4 && this.flown === 1; },
    get score() { return clamp(this.right / 5); },
    draw(pen) {
      pen.art(OPEN, 17, 68, 34);
      pen.box(83, 72, 30, 22, BLUE);
      pen.line([[70, 63], [83, 73], [96, 63]], 1.5);
      pen.words("Spam", 17, 90, 7, { most: 28 });
      pen.words(t("Eingang"), 83, 90, 7, { most: 30 });
      if (this.at < 5) pen.art(this.mails[this.at] ? MAIL : LETTER, this.x, 34, 38);
      if (this.last && this.flown < 1) pen.art(this.last.spam ? MAIL : LETTER, 50 + (this.last.way === "left" ? -33 : 33) * this.flown, 34 + 30 * this.flown, 38 - 22 * this.flown);
      for (let i = 0; i < 5; i++) pen.dot(38 + i * 6, 9, 1.9, i < this.at ? INK : WHITE, { thick: 1 });
    },
  }) },
  lid: { order: t("Deckel drauf!"), wall: "#ffb1bd", how: "tap", miss: t("Deckel daneben."), start: (random, pace) => ({
    clock: random() * 3, fall: -1, off: 0,
    step(dt, hand, pen) {
      if (this.fall < 0) { this.clock += dt; this.off = Math.sin(this.clock * 2.1 * pace) * 36; if (pressed(hand)) { this.fall = 0; noise.swap(); } return; }
      const before = this.fall;
      this.fall += dt * 4;
      if (before < 1 && this.fall >= 1) { if (this.score) { noise.boom(.3); pen.burst(50 + this.off, 48, STEEL, 16); } else noise.rattle(); }
    },
    get over() { return this.fall > 1.7; },
    get score() { const far = Math.abs(this.off); return this.fall < 0 ? 0 : far < 6 ? 1 : far < 14 ? .6 : 0; },
    draw(pen) {
      const down = clamp(this.fall), miss = this.fall > 1 && !this.score ? this.fall - 1 : 0;
      pen.box(50, 97, 110, 8, "#d3738a");
      pen.art(OPEN, 50, 73, 50);
      pen.art(COVER, 50 + this.off + miss * Math.sign(this.off) * 14, 18 + down * down * 28 + miss * 60, 44, { turn: miss * 2 * Math.sign(this.off) });
      if (this.fall < 0) pen.line([[50 + this.off, -4], [50 + this.off, 11]], 1);
    },
  }) },
  shake: { order: t("Schütteln!"), wall: "#ffa36b", how: "sides", touch: "swipe", miss: t("Zu lasch geschüttelt."), start: () => ({
    x: 50, way: 0, turned: 0, from: 50, count: 0,
    step(dt, hand, pen) {
      const far = hand.x - this.from;
      let way = 0;
      if (hand.mouse) { if (Math.sign(far) === this.way) this.from = hand.x; else if (Math.abs(far) > 8) way = Math.sign(far); this.x += (hand.x - this.x) * Math.min(1, dt * 25); }
      else { for (const key of hand.hits) if (key === "left" || key === "right") way = key === "left" ? -1 : 1; this.x += (50 + this.way * 20 - this.x) * Math.min(1, dt * 25); }
      if (!way || way === this.way) return;
      this.way = way;
      this.from = hand.x;
      this.count++;
      noise.key();
      if (this.count % 3 === 0) pen.burst(this.x, 36, PINK, 5);
    },
    get over() { return this.count > 9; },
    get score() { return clamp(this.count / 10); },
    draw(pen) {
      pen.box(50, 90, 84, 8, WHITE, { round: 4 });
      if (this.count) pen.box(8 + 42 * this.score, 90, 84 * this.score, 8, RED, { round: 4 });
      if (this.count < 3) for (const way of ["left", "right"]) pen.arrow(way, 50 + WAYS[way][0] * 38, 48, 16, WHITE);
      pen.art(TIN, this.x, 48, 44 + this.score * 10, { turn: this.way * .25 });
    },
  }) },
  find: { order: t("Finde den Spam!"), wall: "#c5e8a0", how: "cross pick", miss: t("Spam übersehen."), start: random => ({
    spots: Array.from({ length: 16 }, (_, i) => ({ x: 17 + i % 4 * 22, y: 15 + Math.floor(i / 4) * 21, turn: random() * .5 - .25, gone: false })), on: 5, spam: Math.floor(random() * 16), clock: 0, found: 0, wrong: 0,
    step(dt, hand, pen) {
      this.clock += dt;
      const at = pick(this, hand, 11);
      if (at < 0 || this.found) return;
      const { x, y } = this.spots[at];
      if (at === this.spam) { this.found = this.clock; noise.star(2); pen.burst(x, y, RED, 24); } else { this.wrong++; this.spots[at].gone = true; noise.refuse(); }
    },
    get over() { return this.found > 0 && this.clock > this.found + .35; },
    get score() { return !this.found ? 0 : clamp((this.found < 2.4 ? 1 : .6) - this.wrong * .3); },
    draw(pen, hand) {
      this.spots.forEach(({ x, y, turn, gone }, i) => { if (!gone) pen.art(i === this.spam ? MAIL : LETTER, x, y, this.found && i === this.spam ? 28 : 19, { turn }); });
      if (!hand.mouse) pen.frame(this.spots[this.on].x, this.spots[this.on].y, 20, 18);
    },
  }) },
  balance: { order: t("Balancieren!"), wall: "#bfe0ff", how: "sides", touch: "drag", miss: t("Umgekippt."), start: (random, pace) => ({
    lean: (random() < .5 ? -1 : 1) * .14, speed: 0, clock: 0, wind: 0, fell: 0,
    step(dt, hand, pen) {
      if (this.fell) return;
      this.clock += dt;
      if (Math.floor(this.clock / .9) > Math.floor((this.clock - dt) / .9)) this.wind = (random() < .5 ? -1 : 1) * (.5 + random() * .9) * pace;
      const help = hand.mouse ? clamp((hand.x - 50) / 25, -1, 1) : held(hand);
      this.speed += (this.lean * 4.5 + help * 5.5 + this.wind - this.speed * 1.5) * dt;
      this.lean += this.speed * dt;
      if (Math.abs(this.lean) > .75) { this.fell = this.clock; noise.boom(.6); pen.burst(50 + this.lean * 50, 50, "#f0913a", 30); }
    },
    get over() { return this.fell > 0; },
    get score() { return !this.fell ? 1 : this.fell > 2.3 ? .6 : 0; },
    draw(pen) {
      const { ctx } = pen, off = this.speed * 6, push = this.fell ? 0 : -Math.sign(this.lean);
      for (const way of ["left", "right"]) { const on = WAYS[way][0] === push; pen.arrow(way, 50 + WAYS[way][0] * 33, 82, on ? 18 : 12, on ? GOLD : WHITE); }   // dahin muss man gegenhalten
      pen.art(TIN, 50, 82, 32);
      if (this.fell) return;
      ctx.save();
      ctx.translate(50, 69);
      ctx.rotate(this.lean);
      for (let i = 0; i < 4; i++) pen.art(i === 3 ? MAIL : PARCEL, Math.sin(this.lean) * i * 3 + off * i * .2, -8 - i * 14, 20, { turn: this.lean * i * .15 });
      ctx.restore();
      if (Math.abs(this.wind) > .1) for (let i = 0; i < 3; i++) { const way = Math.sign(this.wind), x = 50 - way * 40 + way * (this.clock * 50 % 14); pen.line([[x, 20 + i * 12], [x + way * 10, 20 + i * 12]], 1.2, WHITE); }
    },
  }) },
  shells: { order: t("Wo ist das Fleisch?"), wall: "#7fd3b2", how: "sides pick", miss: t("Falsche Dose."), start: (random, pace) => ({
    spots: [22, 50, 78].map(x => ({ x, y: 58, gone: false })), at: [0, 1, 2], meat: Math.floor(random() * 3), on: 1, clock: 0, swaps: Array.from({ length: 3 }, (_, i) => mixed(random, i % 2 ? [0, 2, 1] : [0, 1, 2]).slice(0, 2)), swapped: 0, turn: 0, tries: 0, right: 0, shown: 0,
    step(dt, hand, pen) {
      this.clock += dt;
      if (this.clock < .8) return;
      if (this.swapped < 3) {
        this.turn += dt * 3.3 * pace;
        if (this.turn < 1) return;
        const [a, b] = this.swaps[this.swapped++];
        this.at = this.at.map(at => at === a ? b : at === b ? a : at);
        this.turn = 0;
        noise.swap();
        return;
      }
      if (this.shown) return;
      const place = pick(this, hand, 14, 30);
      if (place < 0) return;
      this.tries++;
      this.spots[place].gone = true;
      if (this.at[this.meat] === place) { this.right = this.tries; this.shown = this.clock; noise.star(2); pen.burst(this.spots[place].x, 66, PINK, 24); } else { noise.refuse(); if (this.tries > 1) this.shown = this.clock; }
    },
    get over() { return this.shown > 0 && this.clock > this.shown + .4; },
    get score() { return [0, 1, .6][this.right]; },
    draw(pen, hand) {
      pen.box(50, 90, 110, 26, "#2c8a68");
      const [a, b] = this.swaps[this.swapped] || [], z = this.turn * this.turn * (3 - 2 * this.turn), up = clamp(1 - (this.clock - .55) * 5);
      const seen = this.at.map((at, i) => {
        const from = this.spots[at].x, to = at === a ? this.spots[b].x : at === b ? this.spots[a].x : from;
        return { i, x: from + (to - from) * z, y: 58 + (from === to ? 0 : Math.sin(z * Math.PI) * (at === a ? 13 : -13)), lift: this.spots[at].gone && this.swapped > 2 ? 1 : up };
      }).sort((one, two) => one.y - two.y);
      for (const { i, x, y, lift } of seen) { if (i === this.meat && lift) pen.art(MEAT, x, 70, 18); pen.art(TIN, x, y - lift * 28, 30, { turn: lift * .15 }); }
      if (!hand.mouse && this.swapped > 2 && !this.shown) pen.frame(this.spots[this.on].x, 58, 30, 36);
    },
  }) },
  jump: { order: t("Springen!"), wall: "#ffe9a8", how: "tap", miss: t("Hängen geblieben."), start: (random, pace) => {
    const high = Math.floor(random() * 3);   // ein Papierflieger ist dabei, unter dem bleibt man unten
    let x = 32;
    return {
      y: 0, speed: 0, clock: 0, hurt: 0, sore: 0, wild: 0, idle: 0, useful: false, mails: [50 + random() * 22, ...mixed(random, [51, 74])].map((gap, i) => ({ x: x += (gap + random() * 4) * pace, flies: i === high, hit: false })),
      step(dt, hand, pen) {
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 2);
        if (pressed(hand)) if (this.y) this.wild++; else { this.speed = 104; this.y = .01; this.useful = false; noise.swap(); }   // wild: in der Luft gestrampelt, idle: über nichts gesprungen
        if (this.y) { this.speed -= 320 * dt; this.y += this.speed * dt; if (this.y <= 0) { this.y = 0; if (!this.useful) this.idle++; noise.land(); } }
        for (const mail of this.mails) {
          mail.x -= 74 * pace * dt;
          if (Math.abs(mail.x - 26) > 8) continue;
          if (this.y && !mail.flies) this.useful = true;
          if (!mail.hit && (mail.flies ? this.y > 6 : this.y < 8.5)) { mail.hit = true; this.hurt++; this.sore = 1; noise.refuse(); pen.burst(28, 74, WHITE, 16); }
        }
      },
      get over() { return this.mails.at(-1).x < 10; },
      get score() { return this.mails[0].x > 26 ? 1 : clamp(1 - this.hurt * .35 - Math.max(0, this.wild - 1) * .15 - this.idle * .25); },
      draw(pen) {
        pen.box(50, 94, 110, 20, "#c98a5e");
        for (let i = 0; i < 6; i++) { const at = (i * 22 + 200 - this.clock * 74 * pace % 22) % 132 - 16; pen.line([[at, 90], [at + 8, 90]], 1.2, "#a8623a"); }
        for (const { x, flies, hit } of this.mails) if (x < 115) {
          if (!flies) { pen.art(MAIL, x, hit ? 82 : 77, 17, { turn: hit ? 1 : 0 }); continue; }
          const y = (hit ? 58 : 44) + Math.sin(this.clock * 9);
          pen.shape([[x - 12, y + 2], [x + 10, y - 6], [x + 3, y + 7], [x, y + 2]], WHITE);
          pen.line([[x - 12, y + 2], [x, y + 2], [x + 10, y - 6]], 1.2);
        }
        pen.art(TIN, 26, 71 - this.y, 29, { turn: this.y ? .2 : Math.sin(this.clock * 22) * .07, see: this.sore && Math.floor(this.sore * 12) % 2 ? .4 : 1 });
      },
    };
  } },
  shield: { order: t("Abwehren!"), wall: "#ff9e8a", how: "cross", miss: t("Zu viel durchgelassen."), start: (random, pace) => ({
    way: "up", mails: mixed(random, ROUND).map((way, i) => ({ way, at: .05 + i * .5 / pace, near: 0, state: "" })), clock: 0, flash: 0,
    step(dt, hand, pen) {
      this.clock += dt;
      this.flash = Math.max(0, this.flash - dt * 5);
      if (hand.mouse) this.way = toward(hand.x, hand.y);
      for (const key of hand.hits) this.way = key;
      for (const mail of this.mails) {
        if (mail.state || this.clock < mail.at) continue;
        mail.near += dt * pace * 1.1;
        if (mail.near < 1) continue;
        const [dx, dy] = WAYS[mail.way];
        mail.state = mail.way === this.way ? "stopped" : "through";
        if (mail.state === "stopped") { this.flash = 1; noise.zap(0); pen.burst(50 + dx * 20, 50 + dy * 20, WHITE, 12); } else { noise.refuse(); pen.burst(50, 50, RED, 14); }
      }
    },
    get over() { return this.mails.every(({ state }) => state); },
    get score() { return this.mails.filter(({ state }) => state === "stopped").length / 4; },
    draw(pen) {
      for (const [dx, dy] of Object.values(WAYS)) pen.line([[50 + dx * 24, 50 + dy * 24], [50 + dx * 60, 50 + dy * 60]], 13, "#ffb8a8");
      for (const { way, near, state, at } of this.mails) { if (state || this.clock < at) continue; const [dx, dy] = WAYS[way], far = 58 - near * 38; pen.art(MAIL, 50 + dx * far, 50 + dy * far, 17); }
      pen.art(TIN, 50, 50, 27);
      const [dx, dy] = WAYS[this.way];
      pen.box(50 + dx * 19, 50 + dy * 19, dx ? 5 : 32, dy ? 5 : 32, this.flash ? GOLD : BLUE, { round: 2.5 });
    },
  }) },
  whack: { order: t("Draufhauen!"), wall: "#a78bd6", how: "cross", miss: t("Zu viele Käfer entwischt."), start: (random, pace) => {
    let last = "";
    return {
      bugs: Array.from({ length: 4 }, (_, i) => { last = mixed(random, ROUND.filter(way => way !== last))[0]; return { way: last, from: .05 + i * .56 / pace, state: "" }; }), clock: 0, missed: 0, hits: Object.fromEntries(ROUND.map(way => [way, 0])),
      step(dt, hand, pen) {
        this.clock += dt;
        for (const way of ROUND) this.hits[way] = Math.max(0, this.hits[way] - dt * 5);
        for (const bug of this.bugs) if (!bug.state && this.clock > bug.from + 1.15 / pace) bug.state = "away";
        for (const way of hand.tap ? [toward(hand.tap.x, hand.tap.y)] : hand.hits) {
          this.hits[way] = 1;
          const bug = this.bugs.find(one => one.way === way && !one.state && this.clock >= one.from), [dx, dy] = WAYS[way];
          if (bug) { bug.state = "flat"; noise.boom(.3); pen.burst(50 + dx * 30, 50 + dy * 30, "#7ed957", 16); } else { this.missed++; noise.land(); }
        }
      },
      get over() { return this.bugs.every(({ state }) => state); },
      get score() { return clamp(this.bugs.filter(({ state }) => state === "flat").length / 4 - Math.max(0, this.missed - 2) * .1); },   // blind drauflos hilft nicht
      draw(pen) {
        for (const way of ROUND) {
          const [dx, dy] = WAYS[way], x = 50 + dx * 31, y = 50 + dy * 31;
          pen.dot(x, y, 14.5, "#4b2d7a");
          const bug = this.bugs.find(one => one.way === way && !one.state && this.clock >= one.from);
          if (bug) pen.art(BUG, x, y, 26 * clamp((this.clock - bug.from) * 9), { turn: Math.sin(this.clock * 14) * .15 });
          if (this.hits[way]) { pen.box(x + 8, y - 12 - this.hits[way] * 6, 6, 26, "#c98a5e", { turn: .8 }); pen.box(x - 1, y - 2 - this.hits[way] * 8, 24, 13, RED, { turn: .15 }); }
        }
        pen.arrow("up", 50, 45, 6, WHITE); pen.arrow("down", 50, 55, 6, WHITE); pen.arrow("left", 45, 50, 6, WHITE); pen.arrow("right", 55, 50, 6, WHITE);
      },
    };
  } },
  robot: { order: t("Rechnen!"), wall: "#d7dde4", how: "sides pick", miss: t("Verrechnet."), start: random => {
    const a = 3 + Math.floor(random() * 7), b = 3 + Math.floor(random() * 7), answers = mixed(random, [0, ...mixed(random, [-2, -1, 1, 2, 10]).slice(0, 3)]).map(off => a + b + off);
    return {
      a, b, answers, on: 1, spots: [14, 38, 62, 86].map(x => ({ x, y: 72, gone: false })), wait: -1, good: false, tries: 0,
      step(dt, hand, pen) {
        if (this.wait >= 0) { this.wait = Math.max(0, this.wait - dt); return; }
        const place = pick(this, hand, 12, 14);
        if (place < 0) return;
        this.good = answers[place] === a + b;
        this.tries++;
        if (this.good) { noise.star(1); pen.burst(this.spots[place].x, 72, GREEN, 18); } else { this.spots[place].gone = true; noise.refuse(); }
        if (this.good || this.tries > 1) this.wait = .4;
      },
      get over() { return !this.wait; },
      get score() { return this.good ? this.tries > 1 ? .6 : 1 : 0; },
      draw(pen, hand) {
        pen.box(50, 32, 88, 38, WHITE, { round: 4 });
        pen.words(t("Beweise, dass du kein Bot bist."), 50, 20, 6, { loud: false, most: 80 });
        if (this.wait >= 0) pen.words(this.good ? "✓" : "✗", 50, 37, 22, { color: this.good ? GREEN : RED, loud: false });
        else pen.words(`${number.format(a)} + ${number.format(b)} = ?`, 50, 38, 18, { most: 76 });
        this.spots.forEach(({ x, y, gone }, i) => { pen.box(x, y, 21, 22, gone ? "#b4bec7" : GOLD, { round: 5 }); pen.words(number.format(answers[i]), x, y + 1, 13, { color: gone ? "#8a7a80" : INK }); if (gone) pen.no(x, y, 15); });
        if (!hand.mouse) pen.frame(this.spots[this.on].x, 72, 23, 24);
      },
    };
  } },
  opener: { order: t("Aufkurbeln!"), wall: "#ffc4d6", how: "cross", touch: "turn", miss: t("Die Dose ist noch zu."), start: () => ({
    turned: 0, angle: -Math.PI / 2, seen: -Math.PI / 2, last: "up",
    step(dt, hand, pen) {
      let more = 0;
      if (hand.mouse) {
        const angle = Math.atan2(hand.y - 50, hand.x - 50), far = Math.hypot(hand.x - 50, hand.y - 50);
        more = ((angle - this.angle) % TURN + TURN * 1.5) % TURN - Math.PI;
        this.angle = angle;
        if (far < 7) more = 0;
      }
      else for (const key of hand.hits) if (!this.turned || key === ROUND[(ROUND.indexOf(this.last) + 1) % 4]) { this.last = key; more += TURN / 4; this.angle += TURN / 4; }   // anfangen darf man überall
      this.seen += (((this.angle - this.seen) % TURN + TURN * 1.5) % TURN - Math.PI) * Math.min(1, dt * 18);
      const before = Math.floor(this.turned / 1.2);
      this.turned = clamp(this.turned + clamp(more, -1.6, 1.6), 0, TURN * 2);
      if (Math.floor(this.turned / 1.2) > before) { noise.key(); pen.burst(50 + Math.cos(this.seen) * 34, 50 + Math.sin(this.seen) * 34, STEEL, 3); }
    },
    get over() { return this.turned >= TURN * 2 - .01; },
    get score() { return clamp(this.turned / TURN / 2); },
    draw(pen) {
      pen.dot(50, 50, 40, STEEL, { thick: 2 });
      pen.dot(50, 50, 34, "#c9d4da");
      if (this.score > .02) { pen.ctx.save(); pen.ctx.beginPath(); pen.ctx.moveTo(50, 50); pen.ctx.arc(50, 50, 33, -Math.PI / 2, -Math.PI / 2 + TURN * this.score); pen.ctx.closePath(); pen.ctx.fillStyle = PINK; pen.ctx.fill(); pen.ctx.restore(); }
      const x = 50 + Math.cos(this.seen) * 27, y = 50 + Math.sin(this.seen) * 27;
      pen.line([[50, 50], [x, y]], 7);
      pen.line([[50, 50], [x, y]], 4, RED);
      pen.dot(50, 50, 6, WHITE);
      pen.dot(x, y, 6, GOLD);
      pen.dot(50, 50, 45, "", { from: this.seen + .4, to: this.seen + 1.2, thick: 2, line: WHITE });
      const tip = this.seen + 1.2;
      pen.line([[50 + Math.cos(tip - .12) * 41, 50 + Math.sin(tip - .12) * 41], [50 + Math.cos(tip) * 45, 50 + Math.sin(tip) * 45], [50 + Math.cos(tip - .12) * 49, 50 + Math.sin(tip - .12) * 49]], 2, WHITE);
    },
  }) },
};

/** Die übrigen dreißig, nach Dateien. Geladen wird eine erst, wenn eins ihrer Spiele an die Reihe kommt; von da an steht es auch in GAMES. */
export const MORE = [
  [() => import("./micro-post.js"), "captcha", "caps", "scan", "usb", "tear", "chain", "ticks", "filter", "ten", "gull"],
  [() => import("./micro-office.js"), "hangup", "queue", "lens", "flap", "tug", "scratch", "rocket", "jam", "bingo", "quit"],
  [() => import("./micro-belly.js"), "pills", "pipes", "count", "toss", "half", "pairs", "hatch", "cloth", "disguise", "cookies"],
];
/** Sippen: Was sich fast gleich spielt, kommt nie direkt hintereinander. Steht hier, weil draw es vor dem Laden wissen muss. */
export const KIN = [
  "stamp lid slots queue rocket tug hatch gull", "find captcha shells pairs bingo disguise", "catch dodge balance half", "caps jam toss quit", "usb opener filter pipes", "shake tear hangup cloth",
  "password shield whack", "popups count link", "scan lens scratch", "nothing pump ten", "robot pills", "jump flap", "ticks cookies", "sort", "chain",
].map(names => names.split(" "));
const HERE = Object.keys(GAMES);
async function load(name) {
  if (!GAMES[name]) Object.assign(GAMES, (await MORE.find(part => part.includes(name))[0]()).GAMES);
  return GAMES[name];
}

export const LONG = 3;
const INTRO = .8, OUTRO = .6, SHORT = .5, GLANCE = .25, READ = .5;   // SHORT: für die Ansage und das Urteil, wenn jemand das Spiel schon kennt. GLANCE: So lange steht das Urteil auf jeden Fall
const met = new Map();
/** 0: schwach, 1: normal, 2: stark */
export const grade = score => score > .99 ? 2 : score >= .5 ? 1 : 0;
const VERDICT = [t("Na ja."), t("Gut!"), t("Perfekt!")], EFFECT = [t("Schwacher Zauber"), t("Voller Zauber"), t("Starker Zauber")];

const KEYS = { ArrowUp: "up", ArrowRight: "right", ArrowDown: "down", ArrowLeft: "left", w: "up", d: "right", s: "down", a: "left", " ": "act", Enter: "act" };
const coarse = matchMedia("(pointer: coarse)"), GESTURE = { tap: t("tippen"), hold: t("halten"), drag: t("ziehen"), pull: t("ziehen"), swipe: t("wischen"), turn: t("kreisen") };
/** Am Handy steht unter der Ansage ein Finger, der die Geste vormacht. at: Sekunden, seit sie dasteht */
function finger(pen, touch, y, at) {
  const beat = calm.matches ? .3 : at, text = GESTURE[touch], wave = Math.sin(beat * 9), press = touch === "tap" ? clamp(wave) : 1;
  const [x, dy] = { drag: [wave * 6, 0], pull: [0, (beat * 1.6 % 1) * 8 - 4], swipe: [Math.sin(beat * 16) * 7, 0], turn: [Math.cos(beat * 9) * 4.5, wave * 3] }[touch] || [0, (1 - press) * -2.5], mid = 29;
  if (touch === "tap") pen.dot(mid, y, 2 + press * 4, "", { thick: 1.2, line: RED });
  else if (touch === "hold") { pen.dot(mid, y, 6, "#ffe3e8", { thick: 1 }); pen.dot(mid, y, 6, "", { thick: 2, line: RED, from: -TURN / 4, to: -TURN / 4 + TURN * clamp(beat * 1.6) }); }
  else if (touch === "turn") pen.dot(mid, y, 6, "", { thick: 1.4, line: RED, from: -.4, to: 4.4 });
  else for (const way of touch === "pull" ? ["down"] : ["left", "right"]) pen.arrow(way, mid + (WAYS[way][0] || -1) * 13, y + (touch === "pull" ? 6 : 2), 7, RED);
  pen.box(mid + x + 2.2, y + dy + 9.6, 10, 8, "#ffd9b8", { round: 3, thick: 1.2 });
  pen.box(mid + x, y + dy + 5, 4.6, 12, "#ffd9b8", { round: 2.3, thick: 1.2 });
  pen.box(mid + x + .6, y + dy + 9.4, 3.2, 4, "#ffd9b8", { round: 0, thick: 0 });
  pen.words(text, 66, y + 5, 10, { most: 34, loud: false });
}
/** Was unter der Ansage steht: welche Tasten es sind, daneben die Maus */
function hint(pen, how, y) {
  const cap = (x, wide, way) => { pen.box(x, y + 1, wide, 9, "#c9d4da", { round: 2, thick: 1.1 }); pen.box(x, y, wide, 8.5, WHITE, { round: 2, thick: 1.1 }); if (way) pen.arrow(way, x, y, 6); };
  const down = x => { pen.box(x, y + 1.5, 23, 9, "#c9d4da", { round: 2, thick: 1.1 }); pen.box(x, y + 2, 23, 8, "#a5e3c4", { round: 2, thick: 1.1 }); pen.line([[x - 9, y + 9], [x + 9, y + 9]], 1.6); };   // gedrückt halten
  if (!how) return;
  const [first, more] = how.split(" "), ways = { sides: ["left", "right"], cross: ["left", "up", "down", "right"] }[first] || [], space = !ways.length || more, wide = ways.length * 10 + (space ? 26 : 0) + 13;
  let x = 50 - wide / 2;
  for (const way of ways) { cap(x + 5, 9, way); x += 10; }
  if (space) { if (first === "hold") down(x + 12.5); else cap(x + 12.5, 23); x += 26; }
  pen.ctx.save();
  pen.ctx.translate(x + 5, y - 5);
  pen.ctx.beginPath();
  for (const [a, b] of [[0, 0], [0, 10], [2.5, 7.8], [4.3, 11.5], [6, 10.7], [4.3, 7.1], [7.5, 7]]) pen.ctx.lineTo(a, b);
  pen.ctx.closePath();
  pen.ctx.fillStyle = WHITE;
  pen.ctx.fill();
  pen.ctx.strokeStyle = INK;
  pen.ctx.lineWidth = 1.1;
  pen.ctx.stroke();
  pen.ctx.restore();
}
/** Die Zündschnur zeigt, wie viel Zeit noch ist */
function fuse(pen, left) {
  const end = 10 + 84 * left;
  pen.line([[10, 96], [end, 96]], 2.4);
  pen.line([[10, 96], [end, 96]], 1.2, "#f3d9a4");
  pen.dot(6, 96, 3.6, INK, { thick: 0 });
  if (left > 0) { pen.dot(end, 96, calm.matches ? 2.4 : 1.8 + Math.random() * 1.2, GOLD, { thick: 0 }); pen.dot(end, 96, 1, WHITE, { thick: 0 }); }
}

let bag = [], last = "", stop = null, gone = 0, loose = () => {};
/** Alle fünfzig kommen einmal dran, bevor sich eins wiederholt, und nie zwei aus einer Sippe hintereinander */
export function draw() {
  const all = [...HERE, ...MORE.flatMap(part => part.slice(1))], kin = KIN.find(names => names.includes(last)) || [], next = () => bag.findLastIndex(name => !kin.includes(name));
  if (next() < 0) bag = [...mixed(Math.random, all.filter(name => !bag.includes(name))), ...bag];
  [last] = bag.splice(next(), 1);
  return last;
}
/** Bricht ab, wenn jemand geht, auch wenn das Spiel noch unterwegs ist */
export const quit = () => { gone++; stop?.(null); loose(); };

/** Spielt eins vor tray. Ergibt, wie gut es war (siehe grade), oder null, wenn jemand geht. Kommt eine der anderen Dateien nicht an,
 * gibt es eben eins von hier. */
export async function duel(tray, { name = draw(), ...more } = {}) {
  const mine = gone, game = GAMES[name] || await load(name).catch(() => GAMES[HERE[Math.floor(Math.random() * HERE.length)]]);
  if (mine !== gone) return null;
  met.set(game, (met.get(game) || 0) + 1);
  return play(tray, game, { quick: met.get(game) > 1, fresh: met.get(game) < 3, ...more });
}
/** Der letzte Schlag gegen einen Endgegner, siehe BLOWS in micro-boss.js. sure: Er bleibt auch dann liegen, wenn es misslingt. */
export async function finale(tray, level, { sure = false, ...more } = {}) {
  const mine = gone, game = (await import("./micro-boss.js")).blow(level), quick = met.has(game);
  met.set(game, 1);
  const effect = [sure ? t("Fällt trotzdem um.") : t("Rappelt sich auf!"), t("Liegt flach!"), t("Knock-out!")];
  return mine === gone ? play(tray, { ...game, start: (random, pace) => game.start(random, pace, foe(level)) }, { quick, ...more, effect }) : null;
}
/** say: was ein Vorleseprogramm erfährt. effect: was es bewirkt, von schwach bis stark */
function play(tray, { order, wall, how, start, touch = how.startsWith("hold") ? "hold" : "tap", miss }, { pace = 1, keys = false, say = () => {}, effect = EFFECT, quick = false, fresh = false }) {
  const intro = quick ? SHORT : INTRO, outro = quick ? SHORT : OUTRO;
  const canvas = el("canvas", { id: "micro", "aria-hidden": "true" }), pen = new Pen(canvas), game = start(Math.random, pace, fresh);
  // Die Hand liegt dort, wo das Spiel steht, sonst führe es schon ohne Zutun los. down: Maus, Finger oder Leertaste gerade gedrückt
  const hand = { x: game.x ?? 50, y: game.y ?? 50, mouse: !keys, touch: false, tap: null, act: false, down: false, keys: new Set(), hits: [] };
  let next = 0, clock = -intro, before = performance.now(), result = -1, ticked = 0, still = null, why = "";
  const fit = () => { const { width } = tray.getBoundingClientRect(); if (width) canvas.width = canvas.height = Math.round(width * Math.min(devicePixelRatio || 1, 2)); pen.sheets.clear(); };
  const point = event => { const box = canvas.getBoundingClientRect(); Object.assign(hand, { x: clamp((event.clientX - box.left) / box.width * 100, 0, 100), y: clamp((event.clientY - box.top) / box.height * 100, 0, 100), mouse: true, touch: event.pointerType === "touch" }); };
  // Wer mit den Tasten spielt, streift die Maus manchmal nur. Sie übernimmt erst, wenn sie sich wirklich bewegt.
  const move = event => {
    if (hand.keys.size) return;
    still ??= [event.clientX, event.clientY];
    if (hand.mouse || Math.hypot(event.clientX - still[0], event.clientY - still[1]) > 12) point(event);
  };
  const press = event => { if (event.button) return; event.preventDefault(); point(event); hand.tap = { x: hand.x, y: hand.y }; hand.down = true; canvas.setPointerCapture?.(event.pointerId); };
  const lift = () => { hand.down = false; };
  const known = event => KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key], lying = new Set();
  const key = event => {
    const one = known(event);
    if (event.type === "keyup") {   // losgelassen ist losgelassen, auch mit Strg oder hinter einem Fenster. Das Spiel darunter muss es auch erfahren.
      if (lying.delete(one)) event.preventDefault();
      hand.keys.delete(one);
      if (one === "act") lift();
      return;
    }
    if (!one || event.ctrlKey || event.metaKey || event.altKey || busy()) return;
    event.preventDefault();
    event.stopPropagation();
    lying.add(one);
    if (event.repeat) return;
    hand.mouse = false;
    still = null;
    if (one === "act") hand.act = hand.down = true; else { hand.keys.add(one); hand.hits.push(one); }
  };
  const blur = () => { hand.keys.clear(); lift(); }, busy = () => document.querySelector("dialog[open]");   // solange jemand in der Speisekarte liest, steht die Zeit
  for (const [type, act] of [["pointerdown", press], ["pointermove", move], ["pointerup", lift], ["pointercancel", lift]]) canvas.addEventListener(type, act);
  loose();
  for (const type of ["keydown", "keyup"]) addEventListener(type, key, true);
  addEventListener("blur", blur);
  addEventListener("resize", fit);
  tray.append(canvas);
  fit();
  say(order);
  noise.alarm();
  return new Promise((done, failed) => {
    const end = (outcome, error) => {
      stop = null;
      cancelAnimationFrame(next);
      for (const type of ["keydown", "keyup"]) removeEventListener(type, key, true);
      removeEventListener("blur", blur);
      removeEventListener("resize", fit);
      canvas.remove();
      // Liegt noch ein Finger auf einer Taste, gehen ihre Wiederholungen das Spiel darunter nichts an
      const tail = event => {
        const one = known(event);
        if (event.type === "keydown" && event.repeat && lying.has(one)) { event.preventDefault(); event.stopPropagation(); return; }
        if (lying.delete(one) && event.type === "keyup") event.preventDefault();
        if (!lying.size) loose();
      };
      loose = () => { for (const type of ["keydown", "keyup"]) removeEventListener(type, tail, true); };
      if (lying.size && outcome !== null) for (const type of ["keydown", "keyup"]) addEventListener(type, tail, true);
      if (error) failed(error); else done(outcome);
    };
    stop = end;
    const show = now => {
      const dt = busy() ? 0 : Math.min(.05, (now - before) / 1000);
      before = now;
      clock += dt;
      if (clock > 0 && result < 0) {
        game.step(dt, hand, pen);
        if (clock > LONG - 1.5 + ticked * .5) { ticked++; noise.tick(); }
        if (clock >= LONG || game.over) {
          result = grade(game.score);
          clock = LONG;
          [noise.refuse, () => noise.star(1), () => noise.cheer(1)][result]();
          if (result === 2) for (const color of [RED, GOLD, GREEN, BLUE]) pen.burst(50, 45, color, 14);
          if (!result) why = typeof miss === "function" ? miss(game) : miss || "";
          say(`${VERDICT[result]} ${why} ${effect[result]}`);
        }
      }
      // Antippen beendet das Urteil, bei einem bekannten Spiel auch die Ansage. Der Tipper zählt dann nicht im Spiel.
      if (hand.tap || hand.act) { if (result >= 0 && clock > LONG + GLANCE) clock = LONG + outro + READ + 1; else if (quick && clock < 0) clock = 0; }
      if (result >= 0) game.after?.(dt);   // manche Pointe läuft unter dem Urteil zu Ende
      Object.assign(hand, { tap: null, act: false, hits: [] });   // jeder Druck zählt genau ein Bild lang
      pen.clear(wall);
      game.draw(pen, hand);
      pen.spray(dt);
      fuse(pen, result < 0 ? clamp(1 - clock / LONG) : 0);
      if (clock < .25) {   // die Ansage knallt herein und verschwindet, sobald es losgeht
        const z = clamp((clock + intro) / .18), away = clamp(clock / .25), size = calm.matches ? 17 : 17 * (3 - 2 * z) * (1 + away);
        pen.ctx.globalAlpha = 1 - away;
        // Oben, damit darunter schon zu sehen ist, worum es geht
        pen.box(50, 21, 130, how ? 38 : 26, WHITE, { thick: 2, turn: -.03 });
        pen.words(order, 50, how ? 13 : 21, size, { most: 90 * Math.max(1, size / 17), turn: -.03, color: RED });
        if (how && coarse.matches && !keys) finger(pen, touch, 25, clock + intro); else hint(pen, how, 30);
        pen.ctx.globalAlpha = 1;
      }
      if (result >= 0) {
        const z = calm.matches ? 1 : clamp((clock - LONG) / .16);
        pen.words(VERDICT[result], 50, 42, 24 * (2 - z), { edge: INK, color: [WHITE, GOLD, "#a5e3c4"][result], turn: -.07 });
        if (why) pen.words(why, 50, 61, 9, { edge: INK, color: WHITE, loud: false });
        pen.words(effect[result], 50, why ? 73 : 62, why ? 7 : 8, { edge: INK, color: why ? "#ffd9df" : WHITE, loud: false });
        if (clock > LONG + outro + (why ? READ : 0)) end(result);
      }
    };
    const frame = now => { next = requestAnimationFrame(frame); try { show(now); } catch (error) { end(null, error); } };
    next = requestAnimationFrame(frame);
  });
}
