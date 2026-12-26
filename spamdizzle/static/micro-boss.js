// Der letzte Schlag: Ist der Balken eines Endgegners leer, entscheidet ein eigenes Minispiel, ob er liegen bleibt. Eins für jeden
// Endgegner, siehe BLOWS am Ende. micro.js lädt sie erst dann und erklärt, wie sie gebaut sind.

import { INK, MAIL, STUFF } from "./art.js";
import { t } from "./core.js";
import { calm } from "./dieter.js";
import { BLUE, GOLD, GREEN, LETTER, MEAT, PINK, RED, STAMP, STEEL, TURN, WHITE, clamp, mixed, pressed, roam, steer } from "./micro.js";
import * as noise from "./noise.js";

/** Der Endgegner. hurt: wie sehr ihn gerade etwas getroffen hat, down: er liegt */
function foe(pen, art, x, y, size, { hurt = 0, down = false, wide = 1, high = 1, clock = 0 } = {}) {
  pen.art(art, x + Math.sin(hurt * 30) * hurt * 3, y + (down ? size * .12 : Math.sin(clock * 4) * .8), size, { turn: down ? .5 : Math.sin(hurt * 24) * hurt * .15, wide: wide * (1 + hurt * .06), high: high * (1 - hurt * .1) });
  if (down) for (let i = 0; i < 3; i++) pen.words("★", x + Math.cos(clock * 5 + i * TURN / 3) * size * .4, y - size * .42 + Math.sin(clock * 5 + i * TURN / 3) * 3, 9, { color: GOLD, edge: INK, loud: false });
}

export const FINALES = {
  /** 12, Abwesenheitsnotiz: Der Stempel folgt der Hand, der Umschlag springt nach jedem Treffer weg */
  away: { order: t("Abstempeln!"), wall: "#8ccbf5", how: "sides pick", miss: t("Zu wenig gestempelt."), start: (random, pace, art = MAIL) => ({
    x: 50, foe: 50 + (random() < .5 ? -1 : 1) * (20 + random() * 9), to: null, age: 0, marks: [], missed: 0, down: 0, hurt: 0, clock: 0,
    hop() { let to; do to = 20 + random() * 60; while (Math.abs(to - this.foe) < 24); this.to = to; this.age = 0; },
    step(dt, hand, pen) {
      this.clock += dt;
      this.age += dt;
      this.down = Math.max(0, this.down - dt * 5.5);
      this.hurt = Math.max(0, this.hurt - dt * 3);
      if (this.to !== null) { this.foe += clamp(this.to - this.foe, -190 * dt, 190 * dt); if (Math.abs(this.to - this.foe) < 1) this.to = null; }
      this.x = steer(this.x, hand, dt, 125);
      if (hand.tap) this.x = clamp(hand.tap.x, 9, 91);
      if (pressed(hand) && this.down < .35) {
        this.down = 1;
        const off = this.x - this.foe;
        if (Math.abs(off) < 14) { this.marks.push(clamp(off, -9, 9)); this.hurt = 1; noise.boom(.5); noise.star(this.marks.length - 1); pen.burst(this.x, 60, RED, 18); if (!this.over) this.hop(); return; }
        this.missed++;
        noise.refuse();
      }
      if (this.age > 1.25 / pace && this.to === null) { this.hop(); noise.swap(); }
    },
    get over() { return this.marks.length === 3; },
    get score() { return clamp(this.marks.length / 3 - Math.max(0, this.missed - 1) * .1); },
    draw(pen) {
      pen.box(50, 95, 110, 24, "#a8623a");
      foe(pen, art, this.foe, 65, 44, { hurt: this.hurt, clock: this.clock });
      this.marks.forEach((off, i) => { pen.box(this.foe + off, 56 + i * 9, 32, 8, "rgb(255 255 255 / .85)", { line: RED, thick: 1.4, round: 1, turn: [-.2, .14, -.05][i] }); pen.words(t("ABWESEND"), this.foe + off, 56.4 + i * 9, 6, { color: RED, most: 28, turn: [-.2, .14, -.05][i], loud: false }); });
      pen.art(STAMP, this.x, 20 + this.down * 24, 36);
      for (let i = 0; i < 3; i++) pen.dot(43 + i * 7, 89, 2.4, i < this.marks.length ? GREEN : WHITE, { thick: 1 });
    },
  }) },
  /** 24, Datenschutzbestimmungen: neunzig Seiten blättern, und zweimal will jemand eine Zustimmung */
  pages: { order: t("90 Seiten blättern!"), wall: "#c3d3f7", how: "cross", miss: t("Nicht bis Seite 90 gekommen."), start: (random, pace, art = MAIL) => ({
    page: 0, agreed: 0, asked: 0, asks: [30, 60].map(at => ({ at, no: random() < .5 ? "left" : "right", done: false })), flip: 0, sore: 0, hurt: 0, clock: 0,
    get ask() { return this.asks.find(({ at, done }) => !done && this.page >= at); },
    step(dt, hand, pen) {
      this.clock += dt;
      this.flip = Math.max(0, this.flip - dt * 7);
      this.sore = Math.max(0, this.sore - dt * 4);
      this.hurt = Math.max(0, this.hurt - dt * 3);
      const { ask } = this;
      this.asked = ask ? this.asked + dt : 0;
      if (ask) {   // wer noch im Schwung weiterblättert, hat damit nicht zugestimmt. Wer zustimmt, bekommt fünfzehn Seiten Anlagen dazu.
        const way = this.asked < .12 ? "" : hand.tap ? hand.tap.y > 65 && Math.abs(hand.tap.x - 50) > 4 ? hand.tap.x < 50 ? "left" : "right" : "" : hand.hits.find(key => key === "left" || key === "right");
        if (way === ask.no) { ask.done = true; this.hurt = 1; noise.star(1); pen.burst(way === "left" ? 29 : 71, 76, GREEN, 14); } else if (way) { ask.done = true; this.agreed++; this.page -= 15; this.sore = 1; noise.refuse(); } else if (this.asked > .12 && (hand.act || hand.tap || hand.hits.length)) { this.sore = 1; noise.key(); }
        return;
      }
      if (!hand.tap && !hand.act && !hand.hits.includes("down")) return;
      this.page = Math.min(90, this.page + 15);
      this.flip = 1;
      noise.swap();
      if (this.over) { noise.boom(.7); pen.burst(50, 50, WHITE, 40); }
    },
    get over() { return this.page === 90; },
    get score() { return clamp(this.page / 90 - this.agreed * .3); },
    draw(pen) {
      const shy = Math.sin(this.sore * 25) * this.sore * 2, { ask } = this;
      foe(pen, art, 50, 25, 46, { hurt: this.hurt, down: this.over, clock: this.clock });
      const left = Math.ceil((90 - this.page) / 15);
      for (let i = left; i; i--) pen.box(50 + i * 1.2, 66 + i * 1.2, 76, 52, WHITE, { round: 1, thick: 1 });
      if (!this.over) pen.box(50, 66, 76, 52, "#fffdf6", { round: 1 });
      if (!this.over) for (let i = 0; i < 8; i++) pen.line([[18, 50 + i * 5], [82 - i * 37 % 23, 50 + i * 5]], 1.3, "#b9c3d6");
      if (this.over) return;
      if (this.flip) pen.shape([[12, 40], [88, 40], [88 - this.flip * 10, 40 - this.flip * 26], [12 + this.flip * 10, 40 - this.flip * 26]], WHITE);
      pen.words(t("Seite {0} von {1}", this.page, 90), 50, 45, 7, { most: 60, color: RED, loud: false });
      if (!ask) { pen.arrow("down", 50, 74 + Math.sin(this.clock * 14) * 2, 22, RED); return; }
      pen.box(50 + shy, 66, 84, 42, GOLD, { round: 4 });
      pen.words(t("Alles erlauben?"), 50 + shy, 53, 9, { most: 74 });
      for (const way of ["left", "right"]) { const no = way === ask.no, x = (way === "left" ? 29 : 71) + shy; pen.box(x, 76, 36, 16, no ? WHITE : "#7ed957", { round: 5 }); pen.words(no ? t("NIEMALS") : t("OH JA!"), x, 76.5, 9, { most: 30 }); }
    },
  }) },
  /** 36, Noreply: Der Knopf weicht aus, bis ihm die Puste ausgeht. Vorher hilft auch der schnellste Finger nicht. */
  reply: { order: t("Trotzdem antworten!"), wall: "#d9c8ff", how: "cross pick", miss: t("Keine Antwort losgeworden."), start: (random, pace, art = MAIL) => ({
    x: 50, y: 60, button: { x: random() < .5 ? 24 : 76, y: 56 + random() * 26 }, to: null, breath: 2, rest: 0, caught: false, missed: 0, clock: 0,
    step(dt, hand, pen) {
      this.clock += dt;
      this.rest = Math.max(0, this.rest - dt);
      const { button } = this;
      if (this.to) { for (const axis of ["x", "y"]) button[axis] += clamp(this.to[axis] - button[axis], -260 * dt, 260 * dt); if (Math.hypot(this.to.x - button.x, this.to.y - button.y) < 1) this.to = null; }
      if (hand.mouse) { this.x = hand.x; this.y = hand.y; } else roam(this, hand, dt, 120);
      const near = Math.max(Math.abs(button.x - this.x) / 19, Math.abs(button.y - this.y) / 10);
      const hit = pressed(hand) && near < 1;
      if (hit && !this.breath && !this.to) { this.caught = true; noise.boom(.6); noise.star(2); pen.burst(button.x, button.y, GOLD, 36); return; }
      if (pressed(hand) && !hit) { this.missed++; noise.refuse(); }
      if (near > 1.25 || !this.breath || this.to || this.rest && !hit) return;
      let to;
      do to = { x: 22 + random() * 56, y: 50 + random() * 36 }; while (Math.hypot(to.x - button.x, to.y - button.y) < 28 || Math.abs(to.x - this.x) < 20 && Math.abs(to.y - this.y) < 14);
      this.to = to;
      this.breath--;
      this.rest = .42 / Math.sqrt(pace);
      noise.swap();
    },
    get over() { return this.caught; },
    get score() { return this.caught ? clamp(1 - this.missed * .15) : 0; },
    draw(pen, hand) {
      const { button, breath, caught } = this, tired = !breath && !this.to;
      foe(pen, art, 50, 24, 46, { down: caught, clock: this.clock });
      if (!caught) { pen.box(74, 9, 44, 11, WHITE, { round: 5 }); pen.words(t("Nicht antworten!"), 74, 9.4, 6, { most: 38, loud: false }); }
      const y = button.y + (tired ? Math.sin(this.clock * 16) * 1 : 0);
      if (this.to) for (let i = 1; i < 4; i++) pen.box(button.x - (this.to.x - button.x) * i * .1, button.y - (this.to.y - button.y) * i * .1, 34, 14, `rgb(75 134 245 / ${.3 - i * .08})`, { thick: 0, round: 7 });
      for (const side of [-1, 1]) pen.line([[button.x + side * 7, y + 6], [button.x + side * (8 + (this.to ? 4 : 0)), y + 12]], 2.4);
      pen.box(button.x, y, 36, 15, caught ? GREEN : tired ? "#a8c4f8" : BLUE, { round: 7 });
      pen.words(t("Antworten"), button.x, y + .5, 8, { color: WHITE, most: 30, loud: false });
      if (tired && !caught) for (const side of [-1, 1]) pen.shape([[button.x + side * 20, y - 10], [button.x + side * 22, y - 5], [button.x + side * 18, y - 5]], "#8ccbf5", { thick: 1 });
      if (!hand.mouse) { pen.line([[this.x - 6, this.y], [this.x + 6, this.y]], 2.2); pen.line([[this.x, this.y - 6], [this.x, this.y + 6]], 2.2); }
    },
  }) },
  /** 48, das Modem: Es pfeift rauf und runter, und nur beim markierten Ton geht der Stecker heraus */
  modem: { order: t("Bei Grün drücken!"), wall: "#23384a", how: "tap", miss: t("Bei Rot gedrückt."), start: (random, pace, art = MAIL) => {
    const first = 38 + random() * 14, zones = mixed(random, [first, first + 22 + random() * 6 > 68 ? first - 16 : first + 20]), swing = random() < .5 ? -1 : 1;
    return {
      zones, clock: 0, pulled: 0, wrong: 0, hurt: 0, sore: 0, swing,
      get pitch() { return 50 + Math.sin(this.clock * 3.3 * Math.sqrt(pace)) * 34 * swing; },
      get right() { return Math.abs(this.pitch - zones[this.pulled]) < 9.5; },
      step(dt, hand, pen) {
        const before = this.clock;
        this.clock += dt;
        this.hurt = Math.max(0, this.hurt - dt * 2.5);
        this.sore = Math.max(0, this.sore - dt * 4);
        if (Math.floor(this.clock / .07) > Math.floor(before / .07)) noise.voice(1500 - this.pitch * 11);
        if (!pressed(hand)) return;
        if (this.right) { noise.boom(.5); noise.star(this.pulled); pen.burst(26 + this.pulled * 48, 88, GOLD, 24); this.pulled++; this.hurt = 1; } else { this.wrong++; this.sore = 1; noise.zap(0); noise.refuse(); }
      },
      get over() { return this.pulled === 2; },
      get score() { return clamp(this.pulled / 2 - this.wrong * .2); },
      draw(pen) {
        const { pitch, pulled } = this, shy = Math.sin(this.sore * 25) * this.sore * 2;
        foe(pen, art, 40 + shy, 48, 50, { hurt: this.hurt, down: this.over, clock: this.clock });
        for (const i of [0, 1]) {
          const out = i < pulled, x = 26 + i * 28, y = out ? 92 : 80;
          pen.line([[x, y + 6], [x + (out ? 8 : 2), 106]], 5);
          pen.line([[x, y + 6], [x + (out ? 8 : 2), 106]], 2.6, i ? PINK : "#8ccbf5");
          pen.box(x, y, 9, 13, out ? STEEL : GOLD, { round: 2 });
          for (const side of [-2, 2]) pen.line([[x + side, y - 7], [x + side, y - 11]], 1.6, out ? STEEL : INK);
        }
        pen.box(85, 50, 16, 80, "#1e2233", { round: 5 });
        if (!this.over) pen.box(85, zones[pulled], 14, 19, this.right ? "#7ed957" : "#3f8f5a", { round: 2, thick: 1 });
        for (let i = 0; i < 9; i++) pen.line([[79, 16 + i * 8.5], [82, 16 + i * 8.5]], .8, "#8fa3ad");
        pen.box(85, pitch, 21, 4.4, RED, { round: 2 });
        for (let i = 0; i < 3; i++) pen.dot(68 - i, pitch * .3 + 20, 5 + i * 4 + this.clock * 30 % 4, "", { line: `rgb(255 255 255 / ${.55 - i * .16})`, thick: 1.2, from: -.7, to: .7 });
      },
    };
  } },
  /** 60, der Großrechner: Lochkarten passend drehen und einstecken */
  card: { order: t("Lochkarte einstecken!"), wall: "#e9dfc8", how: "sides pick", miss: t("Falsche Löcher."), start: (random, pace, art = MAIL) => {
    const cards = [0, 1].map(() => { const want = Math.floor(random() * 4); return { want, turn: want + 1 + Math.floor(random() * 3), holes: Array.from({ length: 9 }, () => random() < .5) }; });
    return {
      cards, at: 0, shown: cards[0].turn, wrong: 0, sore: 0, hurt: 0, slide: 0, clock: 0, print: 0,
      fits: ({ want, turn }) => ((turn - want) % 4 + 4) % 4 === 0,
      step(dt, hand, pen) {
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 4);
        this.hurt = Math.max(0, this.hurt - dt * 3);
        this.after(dt);
        const card = cards[this.at];
        if (this.slide) { this.slide += dt * 6; if (this.slide > 1) { this.slide = 0; this.at++; if (!cards[this.at]) { this.print = .001; noise.zap(0); noise.shuffle(); } this.hurt = 1; noise.star(this.at - 1); pen.burst(50, 40, GOLD, 24); if (cards[this.at]) this.shown = cards[this.at].turn; } return; }
        if (!card) return;
        this.shown += clamp(card.turn - this.shown, -13 * dt, 13 * dt);
        const spin = hand.tap ? hand.tap.y > 55 && Math.abs(hand.tap.x - 50) >= 18 ? hand.tap.x < 50 ? -1 : 1 : 0 : hand.hits.includes("left") ? -1 : hand.hits.includes("right") ? 1 : 0;
        if (spin) { card.turn += spin; noise.tick(); return; }
        if (!pressed(hand) && !hand.hits.includes("up")) return;
        if (this.fits(card)) { this.shown = card.turn; this.slide = .01; noise.land(); } else { this.wrong++; this.sore = 1; noise.refuse(); }
      },
      after(dt) { if (this.print) this.print += dt; },
      get over() { return this.print > .8; },
      get score() { return clamp(this.at / 2 - this.wrong * .3); },
      draw(pen) {
        const shy = Math.sin(this.sore * 25) * this.sore * 2, { ctx } = pen, card = cards[this.at];
        const sheet = (x, y, turn, k, fill, holes) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(turn * TURN / 4);
          ctx.scale(k, k);
          pen.shape([[-6, -11], [13, -11], [13, 11], [-13, 11], [-13, -4]], fill, { thick: fill ? 1.5 : 1.2, line: fill ? INK : "#8a7a58" });
          if (holes) holes.forEach((hole, i) => { if (hole) pen.box(-7 + i % 3 * 7, -3 + Math.floor(i / 3) * 5, 3, 3.2, INK, { thick: 0, round: .6 }); });
          ctx.restore();
        };
        foe(pen, art, 21, 27, 38, { hurt: this.hurt, down: this.print > 0, clock: this.clock + this.print });
        pen.box(67, 28, 46, 42, "#5d7f91", { round: 5 });
        for (let i = 0; i < 5; i++) pen.dot(50 + i * 8.5, 12, 1.7, (this.clock * 7 + i) % 3 > 1.5 ? GOLD : "#36505e", { thick: .8 });
        pen.box(67, 31, 36, 31, "#24333c", { round: 3 });
        if (card) sheet(67, 31, card.want, 1, "", null);
        if (card) {
          sheet(50 + 17 * this.slide + shy, 73 - 42 * this.slide, this.shown, 1.35 - .35 * this.slide, "#fff3cf", card.holes);
          for (const [way, x] of [["left", 14], ["right", 86]]) { pen.dot(x, 74, 9, WHITE); pen.arrow(way, x, 74, 12, RED); }
          if (!this.slide) { const y = 53 + Math.sin(this.clock * 11) * 1.8; pen.arrow("up", 53, y, 17); pen.arrow("up", 53, y, 12, this.fits(card) ? "#7ed957" : WHITE); }   // dort hinein, antippen genügt
        }
        if (!this.print) return;
        // Zum Schluss spuckt er Endlospapier aus, quer über den ganzen Schreibtisch
        const long = clamp(this.print * 2.6), row = z => [51 - z * 47, 85 + z * 12, 46 + z * 47], strip = (from, to, fill, thick) => { const [a, b, y] = row(from), [c, d, e] = row(to); pen.shape([[a, y], [b, y], [d, e], [c, e]], fill, { thick }); };
        strip(0, long, WHITE, 1.5);
        for (let z = .08; z + .1 < long; z += .2) strip(z, z + .1, "#d5f0e2", 0);
        for (let z = .06; z < long; z += .12) { const [a, b, y] = row(z); for (const x of [a + 2.5, b - 2.5]) pen.dot(x, y, .9, "#8a7a58", { thick: 0 }); }
        pen.box(68, 46, 40, 4, "#24333c", { round: 2 });
        if (long > .72) pen.words(t("SYNTAX ERROR"), 55, 76, 15, { most: 66, color: RED });
        if (long === 1) pen.words(t("Bitte 1978 neu starten."), 52, 87, 7.4, { most: 76, loud: false });
      },
    };
  } },
  /** 72, der Wikingerchor: im Takt das Maul stopfen */
  choir: { order: t("Im Takt stopfen!"), wall: "#8fb8ff", how: "cross", miss: t("Aus dem Takt."), start: (random, pace, art = MAIL) => {
    const gap = .45 / pace ** .25, notes = [];
    while (notes.length < 5) { const lane = Math.floor(random() * 3); if (lane !== notes.at(-1)?.lane) notes.push({ lane, at: .65 + notes.length * gap, state: "" }); }
    return {
      notes, clock: 0, wrong: 0, full: [0, 0, 0], sore: 0,
      step(dt, hand, pen) {
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 4);
        this.full = this.full.map(one => Math.max(0, one - dt * 2.4));
        for (const note of notes) if (!note.state && this.clock > note.at + .15) { note.state = "missed"; noise.growl(); }
        const lane = hand.tap ? hand.tap.x < 34 ? 0 : hand.tap.x > 66 ? 2 : 1 : hand.hits.length ? { left: 0, up: 1, down: 1, right: 2 }[hand.hits[0]] : -1;
        if (lane < 0) return;
        const note = notes.find(one => !one.state && one.lane === lane && Math.abs(one.at - this.clock) < .15);
        if (note) { note.state = "hit"; this.full[lane] = 1; noise.crunch(1, 3); noise.star(this.hits - 1); pen.burst(18 + lane * 32, 62, PINK, 12); } else { this.wrong++; this.sore = 1; noise.refuse(); }
      },
      get hits() { return notes.filter(({ state }) => state === "hit").length; },
      get over() { return notes.every(({ state }) => state); },
      get score() { return clamp(this.hits / 5 - this.wrong * .15); },
      draw(pen) {
        pen.box(50, 95, 110, 20, "#7d4452");
        for (const lane of [1, 0, 2]) {
          const x = 18 + lane * 32, y = (lane === 1 ? 44 : 52) + Math.sin(this.clock * 9 + lane) * .8, note = notes.find(one => !one.state && one.lane === lane), near = note ? note.at - this.clock : 9, open = near < .5 ? clamp((.5 - near) * 5) : 0;
          pen.art(art, x, y, 40, { high: 1 + open * .05 });
          if (this.full[lane]) { pen.art(MEAT, x, y + 11, 17); continue; }
          if (!open) continue;
          pen.dot(x, y + 11, 3 + open * 4, INK);
          pen.dot(x, y + 14, 2.6, PINK, { thick: 0 });
          const ring = 8 + clamp(near, 0, .5) * 40;
          pen.dot(x, y + 11, ring, "", { thick: 3.4 });
          pen.dot(x, y + 11, ring, "", { line: near < .15 ? "#7ed957" : GOLD, thick: 1.8 });
        }
        for (const lane of [0, 1, 2]) { const x = 18 + lane * 32; pen.box(x, 88, 18, 13, WHITE, { round: 4 }); pen.arrow(["left", "up", "right"][lane], x, 88, 9); }
        for (let i = 0; i < 5; i++) pen.dot(36 + i * 7, 9, 2.4, { hit: GREEN, missed: RED }[notes[i].state] || WHITE, { thick: 1 });
      },
    };
  } },
  /** 84, Sodbrennen: jede Flamme löschen, bevor sie wieder wächst */
  burn: { order: t("Löschen!"), wall: "#ffb59e", how: "sides", touch: "drag", miss: t("Es brennt noch."), start: (random, pace, art = MAIL) => ({
    x: 50, flames: mixed(random, [1, .9, 1, .8, 1]).map((life, i) => ({ x: [23, 41, 59, 77, random() < .5 ? 7 : 93][i], life })),   // keine steht dort, wo der Löscher anfängt
    clock: 0, hurt: 0, bath: 0,
    step(dt, hand, pen) {
      this.hurt = Math.max(0, this.hurt - dt * 3);
      this.after(dt);
      if (this.bath) return;
      this.x = steer(this.x, hand, dt, 150);
      for (const flame of this.flames) {
        if (!flame.life) continue;
        if (Math.abs(flame.x - this.x) < 8.5) {
          flame.life = Math.max(0, flame.life - 3.6 * dt);
          if (!flame.life) { this.hurt = 1; noise.star(4 - this.left); pen.burst(flame.x, 60, WHITE, 16); }
        } else flame.life = Math.min(1, flame.life + 1.2 * dt);
      }
      if (Math.floor(this.clock / .09) > Math.floor((this.clock - dt) / .09)) noise.key();
      if (!this.left) { this.bath = .001; noise.boom(.4); }
    },
    after(dt) { this.clock += dt; if (this.bath) this.bath += dt; },
    get left() { return this.flames.filter(({ life }) => life).length; },
    get over() { return this.bath > .8; },
    get score() { return clamp(1 - this.left / 5); },
    draw(pen) {
      const { bath } = this, z = clamp(bath * 3.2);
      foe(pen, art, 50 - z * 15, 31 + z * 40, 54 - z * 14, { hurt: this.hurt, clock: this.clock });
      for (const { x, life } of this.flames) {
        if (!life) { pen.dot(x, 68, 3, "rgb(255 255 255 / .7)", { thick: 0 }); pen.dot(x + 3, 62, 2, "rgb(255 255 255 / .5)", { thick: 0 }); continue; }
        const { ctx } = pen, sway = Math.sin(this.clock * 13 + x) * 3;
        for (const [k, color] of [[1, "#ff5d1f"], [.6, GOLD]]) {
          const big = (.45 + life * .55) * k, y = 73;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.bezierCurveTo(x - 15 * big, y, x - 9 * big, y - 18 * big, x + sway * big, y - 32 * big);
          ctx.bezierCurveTo(x + 6 * big, y - 20 * big, x + 15 * big, y, x, y);
          ctx.fillStyle = color;
          ctx.fill();
          if (k === 1) { ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); }
        }
      }
      if (!bath) for (let i = 0; i < 9; i++) { const z = (this.clock * 3 + i / 9) % 1; pen.dot(this.x + Math.sin(i * 7) * z * 7, 86 - z * 26, 2.8 - z, i % 2 ? WHITE : "#cfeaff", { thick: .7 }); }
      pen.box(this.x, 93, 11, 15, WHITE, { round: 2 });
      pen.box(this.x, 95, 11, 6, BLUE, { round: 1, thick: 1 });
      pen.box(this.x, 85, 6, 4, STEEL, { round: 1 });
      if (!bath) return;
      // Es ist gelöscht und sitzt jetzt im Schaumbad, mit Schaumhaube und Gummiente
      const top = 104 - z * 20, x = 50 - z * 15, y = 31 + z * 40;
      for (const [a, b, big] of [[-9, 2, 5.5], [9, 2, 5.5], [-4, -3, 6.5], [5, -4, 6]]) pen.dot(x + a, y - 15 + b, big * z, WHITE, { line: "#a9d8f5", thick: 1 });
      pen.art(STUFF[0], 77, top - 5 + Math.sin(this.clock * 5) * 1.2, 27, { turn: Math.sin(this.clock * 4) * .08 });
      for (let i = 0; i < 15; i++) pen.dot(i * 7.4 - 2, top + 3 + Math.sin(i * 2.4) * 2.6, 7.5, WHITE, { line: "#a9d8f5", thick: 1.2 });
      pen.box(50, top + 18, 120, 28, WHITE, { thick: 0, round: 0 });
      for (let i = 0; i < 9; i++) { const up = (this.clock * .5 + i * .37) % 1; pen.dot(8 + i * 41 % 86, top - up * 34, 1.6 + i % 3, "rgb(255 255 255 / .45)", { line: "#a9d8f5", thick: .8 }); }
    },
  }) },
  /** 96, die Blähung: das Ventil im grünen Bereich halten, dann geht ihr die Luft aus */
  valve: { order: t("Hebel im Grünen halten!"), wall: "#d9e89a", how: "sides", touch: "drag", miss: t("Hebel nicht im Grünen."), start: (random, pace, art = MAIL) => {
    const from = random() * TURN;
    return {
      x: 9, gone: 0, clock: 0, sore: 0, wait: 0,
      get zone() { return 52 + Math.sin(from + this.clock * 1.5 * pace) * 25; },
      get good() { return Math.abs(this.x - this.zone) < 12; },
      step(dt, hand, pen) {
        this.clock += dt;
        this.sore = Math.max(0, this.sore - dt * 3);
        this.wait -= dt;
        this.x = steer(this.x, hand, dt, 90);
        this.gone = this.good ? this.gone + dt / 1.45 : Math.max(0, this.gone - .22 * dt);   // sonst bläht es sich langsam wieder auf
        if (this.wait <= 0 && this.good) { this.wait = .14; noise.voice(120 + this.zone); pen.burst(80, 28, "#f4ffc9", 2); }
        if (this.wait <= 0 && this.x > this.zone + 12) { this.wait = .3; this.sore = 1; noise.burp(.25); pen.burst(80, 28, "#c9b13a", 12); }
        if (this.over) { noise.burp(.9); pen.burst(50, 35, "#7ed957", 40); }
      },
      get over() { return this.gone >= 1; },
      get score() { return clamp(this.gone); },
      draw(pen) {
        const { zone, x, gone } = this, turn = one => Math.PI * (1 + one / 100), { ctx } = pen, big = 60 - gone * 26;
        foe(pen, art, 42, 30 + gone * 10, big, { wide: 1.12 - gone * .1 + Math.sin(this.clock * 22) * .015, hurt: this.sore, down: this.over, clock: this.clock });
        pen.line([[42 + big * .36, 34], [74, 28]], 6);
        pen.line([[42 + big * .36, 34], [74, 28]], 3, STEEL);
        for (let i = 0; i < 3; i++) { const z = (this.clock * 1.6 + i / 3) % 1; if (x > 14) pen.dot(80 + z * 16, 28 - z * 10 + i * 2, 2 + z * 5 * x / 70, `rgb(244 255 201 / ${.9 - z * .8})`, { thick: 0 }); }
        ctx.save();
        ctx.translate(74, 28);
        ctx.rotate(x / 16);
        for (let i = 0; i < 3; i++) { ctx.rotate(TURN / 6); pen.line([[-8, 0], [8, 0]], 2.4); }
        ctx.restore();
        pen.dot(74, 28, 8.5, "", { thick: 4.4 });
        pen.dot(74, 28, 8.5, "", { line: RED, thick: 2.2 });
        const arc = (from, to, wide, color) => pen.dot(50, 90, 32, "", { line: color, thick: wide, from: turn(from), to: turn(to) });
        arc(4, 96, 15, INK);
        arc(4, 96, 12, WHITE);
        arc(Math.min(96, zone + 12), 96, 12, PINK);
        arc(zone - 12, zone + 12, 12, this.good ? "#7ed957" : GREEN);
        const [a, b] = [Math.cos(turn(x)), Math.sin(turn(x))];
        pen.line([[50, 90], [50 + a * 39, 90 + b * 39]], 4.4);
        pen.line([[50, 90], [50 + a * 38, 90 + b * 38]], 2, GOLD);
        pen.dot(50, 90, 5, RED);
      },
    };
  } },
  /** 108, das verschimmelte Rechenzentrum im Magen: ziehen, solange die Funken Pause machen */
  plug: { order: t("Drücken ohne Funken!"), wall: "#a9c0a6", how: "tap", miss: t("Das hat gefunkt."), start: (random, pace, art = MAIL) => {
    const k = Math.sqrt(pace), ends = [];
    for (let i = 0, at = 0; i < 9; i++) ends.push(at += i % 2 ? (.32 + random() * .12) * k ** .5 : (.5 + random() * .16) / k);
    return {
      pulled: 0, shown: 0, tug: 0, sore: 0, clock: 0, out: 0, hurt: 0,
      get phase() { return ends.findIndex(end => this.clock < end); },
      get quiet() { return this.phase % 2 === 0; },
      /** Kurz vorher knistert es schon */
      get soon() { return this.quiet && ends[this.phase] - this.clock < .14; },
      step(dt, hand, pen) {
        const before = this.quiet;
        this.clock += dt;
        this.tug = Math.max(0, this.tug - dt * 4.6);
        this.sore = Math.max(0, this.sore - dt * 3);
        this.hurt = Math.max(0, this.hurt - dt * 3);
        this.shown += (this.pulled - this.shown) * Math.min(1, dt * 14);
        if (this.out) { this.out += dt; return; }
        if (before && !this.quiet) { noise.zap(0); noise.zap(.07); }
        this.pulled = Math.max(0, this.pulled - .15 * dt);
        if (!pressed(hand) || this.tug > .2) return;   // so schnell greift niemand nach
        if (!this.quiet) { this.pulled = Math.max(0, this.pulled - 2.5); this.sore = 1; noise.zap(0); noise.refuse(); pen.burst(24, 78, GOLD, 16); return; }
        this.pulled++;
        this.tug = this.hurt = 1;
        noise.land();
        if (this.pulled < 3.6) return;
        this.pulled = 4;
        this.out = .001;
        noise.boom(.6);
        noise.rumble();
        pen.burst(30, 78, GOLD, 30);
      },
      get over() { return this.out > .8; },
      get score() { return clamp(this.pulled / 4); },
      draw(pen) {
        const { ctx } = pen, { clock, out, quiet, soon, sore } = this, dark = clamp(out * 5), shy = Math.sin(sore * 28) * sore * 2.4, x = 33 + this.shown * 6 + this.tug * 2 + (out ? 10 : 0) + shy, y = 78 + (out ? clamp(out * 4) ** 2 * 6 : 0);
        pen.box(50, 96, 110, 16, "#7f9c7a");
        // An einem einzigen Stecker hängen der Rechner und der Kühlschrank
        for (const [wide, color] of [[5, INK], [2.6, "#4a4f66"]]) for (const to of [34, 82]) { ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.bezierCurveTo(x + 34, y + 6, to, 82, to, 56); ctx.strokeStyle = color; ctx.lineWidth = wide; ctx.stroke(); }
        foe(pen, art, 34, 33, 52, { hurt: this.hurt + sore, clock: out ? 0 : clock });
        for (const [a, b, r] of [[13, 48, 3.4], [17, 53, 2.2], [53, 17, 2.8], [56, 22, 1.9], [51, 51, 3], [14, 15, 2.2]]) { pen.dot(a, b, r, "#7fa04a", { thick: .9 }); pen.dot(a - r * .3, b - r * .3, r * .3, "#c5dc8a", { thick: 0 }); }   // Schimmel
        pen.box(82, 36, 27, 46, WHITE, { round: 4 });
        pen.line([[69.5, 28], [94.5, 28]], 1.3);
        for (const at of [22, 37]) pen.line([[74, at], [74, at + (at > 30 ? 9 : 3)]], 2);
        pen.box(86, 42, 9, 7, GOLD, { round: .5, thick: .9, turn: .1 });
        pen.dot(82, 17.6, 1.4, "#7ed957", { thick: .7 });
        // Steckdose und Stecker
        pen.box(14, 78, 20, 24, "#fff3dd", { round: 4 });
        pen.dot(14, 78, 7.6, "#e0d3b8", { thick: 1.2 });
        for (const side of [-3, 3]) { pen.line([[x - 8, y + side], [x - 17, y + side]], 3); pen.line([[x - 8, y + side], [x - 17, y + side]], 1.3, STEEL); }
        pen.box(x, y, 17, 17, quiet ? sore ? PINK : WHITE : "#ffd0c8", { round: 4 });
        pen.box(x + 9, y, 5, 9, "#c9d4da", { round: 1.5, thick: 1.2 });
        for (const side of [-1, 1]) pen.dot(x + 1, y + side * 8.6, 3.4, "#ffd9a0", { thick: 1.2 });
        if (!out && (!quiet || soon)) for (let i = 0; i < (quiet ? 2 : 6); i++) {
          const way = i * 1.05 + Math.floor(clock * (calm.matches ? 3 : 18)) * .7, big = quiet ? 6 : 13, [a, b] = [22 + Math.cos(way) * 4, 78 + Math.sin(way) * 5], zig = [[a, b], [a + Math.cos(way + .5) * big * .5, b + Math.sin(way + .5) * big * .5], [a + Math.cos(way - .2) * big * .6, b + Math.sin(way - .2) * big * .6], [a + Math.cos(way) * big, b + Math.sin(way) * big]];
          pen.line(zig, 3.2);
          pen.line(zig, 1.5, i % 2 ? WHITE : GOLD);
        }
        if (!out && !quiet) pen.words(t("BZZZT!"), 72, 72, 12, { color: GOLD, edge: INK, turn: -.08, most: 44 });
        if (!out && quiet && !soon) { const at = x + 23 + Math.sin(clock * 16) * 2.4; pen.arrow("right", at, 66, 20); pen.arrow("right", at, 66, 15, "#7ed957"); }
        if (!out) return;
        ctx.fillStyle = `rgb(24 16 44 / ${dark * .8})`;
        ctx.fillRect(0, 0, 100, 100);
        if (out < .25) return;
        pen.dot(34, 12, 2.4 + Math.sin(out * 14) * .4, "#7ed957", { thick: 1 });
        pen.shape([[38, 14], [46, 12], [46, 18]], WHITE, { thick: 1.2 });
        pen.box(68, 15, 58, 14, WHITE, { round: 7 });
        pen.words(t("Endlich Wochenende."), 68, 15.4, 8, { most: 51, loud: false });
      },
    };
  } },
  /** 112, Unzustellbar: Es wirft Post zurück, links und rechts. Mit der Pfanne kommt sie postwendend retour, nur Omas Briefe lässt man durch. */
  post: { order: t("Spam zurückschlagen!"), wall: "#d9c8ff", how: "sides", miss: t("Zu viel Spam kam durch."), start: (random, pace, art = MAIL) => {
    const gap = .46 / pace ** .3, first = .78 + random() * .12, flight = .62, kinds = [...mixed(random, [true, true, false]), true], sides = kinds.map(() => random() < .5 ? -1 : 1);
    const mine = sides.filter((_, i) => kinds[i]);
    if (mine.every(side => side === mine[0])) sides[3] *= -1;   // nie alles auf eine Seite
    const letters = kinds.map((his, i) => ({ his, side: sides[i], at: first + i * gap, state: "", back: 0 }));
    return {
      letters, clock: 0, missed: 0, swing: 0, side: 1, hurt: 0, stuck: 0, end: 0,
      step(dt, hand, pen) {
        this.hurt = Math.max(0, this.hurt - dt * 3);
        this.swing = Math.max(0, this.swing - dt * 5);
        this.after(dt);
        for (const letter of letters) {
          if (!letter.state && this.clock > letter.at + .15) { letter.state = "through"; if (letter.his) noise.growl(); else { noise.letter(); pen.burst(50 + letter.side * 27, 74, GREEN, 8); } }
          if (!letter.back || letter.back >= 1) continue;
          letter.back = Math.min(1, letter.back + dt * 5);
          if (letter.back < 1) continue;
          this.stuck++;
          this.hurt = 1;
          noise.star(this.stuck - 1);
          pen.burst(50, 26, WHITE, 14);
        }
        if (!this.end && letters.every(({ state, back }) => state && (!back || back === 1))) { this.end = .001; if (this.score >= .5) { noise.boom(.7); noise.cash(); } }
        const side = hand.tap ? hand.tap.x < 50 ? -1 : 1 : hand.hits.includes("left") ? -1 : hand.hits.includes("right") ? 1 : 0;
        if (!side || this.end) return;
        this.side = side;
        this.swing = 1;
        const hit = letters.find(one => !one.state && one.side === side && Math.abs(one.at - this.clock) < .15);
        if (!hit) { this.missed++; noise.swap(); return; }
        hit.state = hit.his ? "sent" : "spoilt";
        noise.boom(.3);
        if (hit.his) { hit.back = .001; pen.burst(50 + side * 27, 68, GOLD, 12); } else { noise.refuse(); pen.burst(50 + side * 27, 68, "#a5e3c4", 14); }
      },
      after(dt) { this.clock += dt; if (this.end) this.end += dt; },
      get over() { return this.end > .75; },
      get score() { const count = kind => letters.filter(({ state }) => state === kind).length; return clamp(count("sent") / 3 - count("spoilt") * .4 - Math.max(0, this.missed - 1) * .2); },
      draw(pen) {
        const { clock, end, side, swing } = this, won = end > 0 && this.score >= .5, z = won ? clamp(end * 3) : 0, { ctx } = pen;
        pen.box(50, 98, 110, 20, "#a8623a");
        if (won) {   // Der Briefkasten wächst aus dem Tisch, und wer unzustellbar war, steckt kopfüber darin
          const y = 116 - clamp(end * 5) * 34;
          const fall = z * z, turn = Math.PI * fall, kick = z === 1 ? Math.sin(clock * 16) * (calm.matches ? 0 : .05) : 0;
          pen.box(50, y - 13, 60, 8, "#c99a10", { round: 3 });
          ctx.save();
          ctx.beginPath();
          ctx.rect(-10, -30, 120, y - 13 + 30);
          ctx.clip();
          pen.art(art, 50, 26 + fall * (y - 13 - 26 - 12) - Math.sin(z * Math.PI) * 14, 48, { turn: turn + kick });
          ctx.restore();
          pen.box(50, y + 6, 66, 36, GOLD, { round: 5 });
          pen.box(50, y - 9, 56, 5, INK, { round: 2, thick: 0 });
          if (z === 1) { const k = 1 + clamp(1 - (end - .34) * 8) * .6; pen.box(50, y + 5, 58 * k, 13 * k, WHITE, { round: 2, line: GREEN, thick: 2.2, turn: -.06 }); pen.words(t("ZUGESTELLT!"), 50, y + 5.5, 11 * k, { most: 50 * k, color: "#1d7a47", turn: -.06 }); }
          return;
        }
        foe(pen, art, 50, 25, 46, { hurt: this.hurt, clock });
        for (let i = 0; i < this.stuck; i++) pen.art(MAIL, [35, 66, 50][i], [15, 17, 40][i], 15, { turn: [-.4, .5, .1][i] });   // was zurückkam, klebt fest
        // Wo die Post ankommt: Füllt sie den Umriss aus, ist es so weit
        for (const way of [-1, 1]) {
          const x = 50 + way * 27, next = letters.find(one => !one.state && one.side === way), near = next && Math.abs(next.at - clock) < .15;
          pen.box(x, 71, 27, 18, near && next.his ? "rgb(126 217 87 / .75)" : "rgb(255 255 255 / .35)", { round: 2, thick: 1.6, line: near && next.his ? INK : "#8f7fc0" });
          pen.arrow(way < 0 ? "left" : "right", x, 90, 9);
        }
        for (const { his, side: way, at, state, back } of letters) {
          const x = 50 + way * 27, kind = his ? MAIL : LETTER;
          if (state === "sent") { if (back < 1) pen.art(kind, x + (50 - x) * back, 71 - 45 * back, 29 - 14 * back, { turn: back * 9 }); continue; }
          if (state) { const gone = clock - at - .15; if (his || state === "spoilt") pen.art(kind, x + way * 3, 80, 25, { turn: way * .3, high: his ? 1 : .6 }); else if (gone < .3) pen.art(kind, x + way * gone * 90, 71 + gone * 60, 29, { see: 1 - gone * 3 }); continue; }
          const k = 1 - (at - clock) / flight;
          if (k > 0) pen.art(kind, 50 + way * 27 * k, 27 + 44 * k - Math.sin(clamp(k) * Math.PI) * 13, 9 + 20 * k, { turn: (1 - clamp(k)) * way * 3 });
        }
        // Die Pfanne
        const go = swing ? Math.sin(clamp(swing * 1.2) * Math.PI / 2) : 0, px = 50 + side * go * 24, py = 82 - go * 10, lean = side * (go * .9 - .25);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(lean);
        pen.line([[0, 8], [0, 22]], 5.4);
        pen.line([[0, 8], [0, 22]], 2.6, "#c98a5e");
        pen.dot(0, 0, 10, "#4a4f66", { thick: 1.8 });
        pen.dot(0, 0, 7, "#6b728c", { thick: 0 });
        ctx.restore();
      },
    };
  } },
  /** 116, das Organisationsteam des Prinzen: allem absagen, nur dem Kaffee nicht */
  cancel: { order: t("Absagen!"), wall: "#c3d3f7", how: "sides pick", miss: t("Aus Versehen zugesagt."), start: (random, pace, art = MAIL) => {
    const dull = mixed(random, [t("Sitzung zur Sitzung"), t("Kurz abstimmen"), t("Rundruf für alle"), t("Lagebild, ganztägig")]).slice(0, 2).map(text => ({ text, keep: false })), dates = mixed(random, [...dull, { text: t("Kaffee bei Elfriede"), keep: true }]);
    return {
      dates, at: 0, age: 0, way: random(), spin: random() < .5 ? -1 : 1, on: 0, right: 0, wrong: 0, sore: 0, hurt: 0, last: null, clock: 0, done: 0, cold: false, rash: 0,
      /** „Absagen“ wandert um den Rand der Einladung, „Zusagen“ steht breit in der Mitte */
      get no() { const z = (this.way % 1 + 1) % 1 * 4, side = Math.floor(z), run = (z - side) * 2 - 1; return [{ x: 50 + run * 36, y: 24 }, { x: 85, y: 50.5 + run * 26.5 }, { x: 50 - run * 36, y: 77 }, { x: 15, y: 50.5 - run * 26.5 }][side]; },
      step(dt, hand, pen) {
        this.clock += dt;
        this.age += dt;
        this.way += this.spin * .16 * pace * dt;
        this.sore = Math.max(0, this.sore - dt * 4);
        this.hurt = Math.max(0, this.hurt - dt * 3);
        const date = dates[this.at];
        if (!date) return;
        if (this.age < .16) { if (hand.act || hand.tap) this.rash++; return; }   // so schnell hat das niemand gelesen
        let take = -1;
        if (hand.tap) { const { x, y } = hand.tap, { no } = this; take = Math.abs(x - no.x) < 16 && Math.abs(y - no.y) < 9 ? 1 : Math.abs(x - 50) < 25 && Math.abs(y - 60) < 11.5 ? 0 : -1; } else {
          if (hand.hits.length) { this.on = 1 - this.on; noise.tick(); }
          if (hand.act) take = this.on;
        }
        if (take < 0) return;
        const good = date.keep === !take, { no } = this;
        this.last = { yes: !take, good };
        if (good) { this.right++; this.hurt = take; noise.star(this.right - 1); if (take) noise.swap(); pen.burst(take ? no.x : 50, take ? no.y : 60, take ? RED : GREEN, 18); } else { this.wrong++; this.cold ||= date.keep; this.sore = 1; noise.refuse(); }
        this.at++;
        this.age = this.on = 0;
        this.way += .3 + random() * .4;
        if (this.at === 3) { this.done = this.clock; noise.shuffle(); }
      },
      get over() { return this.done > 0 && this.clock > this.done + .7; },
      /** Einen Termin zu viel verzeiht man. Dem Kaffee abzusagen nicht, sonst genügte blindes Absagen. */
      get score() { return clamp(this.right / 3 - this.wrong * .15 - (this.cold ? .1 : 0) - Math.max(0, this.rash - 1) * .2); },
      draw(pen, hand) {
        const { age, done, sore, last } = this, date = dates[this.at], pop = 1 + clamp(1 - age * 8) * .12, shy = Math.sin(sore * 25) * sore * 2;
        foe(pen, art, 50, 13, 30, { hurt: this.hurt, down: done > 0, clock: this.clock });
        for (let i = 2 - this.at; i > 0; i--) pen.box(50 + i * 2.6, 52 + i * 2.6, 72, 52, "#e3eaf5", { round: 4, thick: 1.1 });   // was noch kommt
        if (last && age < .25 && !done) pen.box(50 + (last.yes ? 1 : -1) * age * 300, 50 + age * 60, 72, 52, last.good ? "#d5f0e2" : "#ffd9df", { round: 4, turn: age * (last.yes ? 2 : -2) });
        pen.box(50 + shy, 50, 72 * pop, 52 * pop, WHITE, { round: 4 });
        if (!date) {   // zum Schluss sagt sich der Kalender selbst ab
          pen.box(50 + shy, 31, 72, 14, RED, { round: 4 });
          for (const x of [30, 70]) pen.box(x, 25, 4, 9, STEEL, { round: 2, thick: 1.1 });
          for (let i = 0; i < 15; i++) pen.box(26 + i % 5 * 12, 44 + Math.floor(i / 5) * 9, 9, 6.4, "#e3eaf5", { round: 1, thick: .7 });
          const z = clamp((this.clock - done - .1) * 6);
          if (z) { pen.box(50, 80, 88, 17, WHITE, { round: 2, line: RED, thick: 2.2, turn: -.06 }); pen.words(t("Der Kalender sagt ab."), 50, 80.6, 9.5 * (1.6 - z * .6), { most: 80, color: RED, turn: -.06 }); }
          return;
        }
        pen.box(50 + shy, 29.5, 72 * pop, 11, BLUE, { round: 4 });
        pen.words(t("Einladung"), 50 + shy, 30, 7, { color: WHITE, most: 40, loud: false });
        pen.words(date.text, 50 + shy, 42, 8.4, { most: 42, loud: false });
        pen.box(50 + shy, 61.5, 46, 20, "#1d7a47", { round: 6 });
        pen.box(50 + shy, 60, 46, 20, GREEN, { round: 6 });
        pen.words(t("ZUSAGEN"), 50 + shy, 60.8, 13, { color: WHITE, most: 40 });
        const { x, y } = this.no;
        pen.box(x, y, 28, 11, "#eef1f4", { round: 5, thick: 1.4 });
        pen.words(t("absagen"), x, y + .3, 6.6, { most: 24, color: "#5a4a52", loud: false });
        if (hand.mouse) return;
        if (this.on) pen.frame(x, y, 30, 13); else pen.frame(50 + shy, 60, 48, 22);
      },
    };
  } },
  /** 120, der Hintern: zukneifen, solange es rumort, und keinen Augenblick kürzer */
  squeeze: { order: t("Kneifen, wenn es rumort!"), wall: "#f7b9c4", how: "hold", miss: game => game.leak > game.tired ? t("Losgelassen, als es rumorte.") : t("Zu lange gekniffen."), start: (random, pace, art = MAIL) => {
    const k = Math.sqrt(pace), first = .62 + random() * .12, long = .42 + random() * .12, next = first + long + .42 + random() * .08, slack = .15 / Math.sqrt(k);
    const waves = [[first, first + long], [next, Math.min(2.62, next + .72 + random() * .2)]], whole = waves.reduce((sum, [from, to]) => sum + to - from - 2 * slack, 0);
    return {
      waves, clock: 0, push: 0, leak: 0, tired: 0, puff: 0, wait: 0, sweat: [], drip: 0,
      get storm() { return waves.some(([from, to]) => this.clock > from && this.clock < to); },
      step(dt, hand, pen) {
        this.clock += dt;
        this.wait -= dt;
        this.push = clamp(this.push + (hand.down ? 11 : -11) * dt);
        this.puff = Math.max(0, this.puff - dt * 2);
        const inside = by => waves.some(([from, to]) => this.clock > from - by && this.clock < to + by);
        if (!hand.down && inside(-slack)) { this.leak += dt; this.puff = 1; if (this.wait <= 0) { this.wait = .3; noise.burp(.3); pen.burst(50, 62, "#c9b13a", 10); } }
        if (hand.down && !waves.some(([from, to]) => this.clock > from - slack * 1.4 && this.clock < to + slack * .5)) this.tired += dt;   // früh zukneifen darf man, danach heißt es loslassen
        if (this.storm && this.wait <= 0) { this.wait = .3; noise.rumble(); }
        // Kneifen treibt den Schweiß heraus
        this.drip -= dt * (this.push > .5 ? this.storm ? 2 : 1 : 0);
        if (this.drip <= 0 && this.push > .5) { this.drip = calm.matches ? .5 : .14; const way = this.sweat.length % 2 ? 1 : -1; this.sweat.push({ x: 50 + way * (17 + Math.random() * 8), y: 12 + Math.random() * 7, dx: way * (14 + Math.random() * 22), dy: -26 - Math.random() * 16 }); }
        for (const drop of this.sweat) { drop.dy += 150 * dt; drop.x += drop.dx * dt; drop.y += drop.dy * dt; }
        if (this.over && this.score > .9) { noise.star(2); pen.burst(50, 40, GOLD, 40); }
      },
      get over() { return this.clock > waves[1][1] + slack * 1.4; },
      get score() { return this.over ? clamp(1 - Math.max(0, this.leak - .03) / whole * 1.3 - Math.max(0, this.tired - .03) * 5) : 0; },   // einfach draufbleiben reicht nicht
      draw(pen) {
        const { push, storm, clock, puff } = this, hard = push * (storm ? 1 : .35), shake = storm && !calm.matches ? Math.sin(clock * 55) * (1.6 - push) + Math.sin(clock * 83) * push * .8 : 0, { ctx } = pen;
        // Je fester, desto enger wird die Welt
        if (hard > .05) { const ring = ctx.createRadialGradient(50, 38, 30, 50, 38, 72); ring.addColorStop(0, "rgb(143 58 78 / 0)"); ring.addColorStop(1, `rgb(143 58 78 / ${hard * .75})`); ctx.fillStyle = ring; ctx.fillRect(0, 0, 100, 100); }
        if (storm) for (let i = 0; i < 10; i++) { const way = i * TURN / 10 + .3, far = 42 + (calm.matches ? 0 : Math.sin(clock * 30 + i * 2) * 3); pen.line([[50 + Math.cos(way) * far, 38 + Math.sin(way) * far], [50 + Math.cos(way) * (far + 9), 38 + Math.sin(way) * (far + 9)]], 2, "rgb(255 255 255 / .7)"); }
        if (puff) for (let i = 0; i < 5; i++) pen.dot(50 + Math.cos(i * 1.4 + 2.6) * (30 + (1 - puff) * 18), 40 + Math.sin(i * 1.4 + 2.6) * (20 + (1 - puff) * 14), 9 + i % 2 * 3, `rgb(201 177 58 / ${puff * .55})`, { thick: 0 });
        foe(pen, art, 50 + shake, 38 - hard * 1.5, 58, { wide: 1 - push * .16, high: 1 + push * .07, clock });
        for (const { x, y } of this.sweat) if (y < 74) { pen.shape([[x, y - 4], [x + 2.2, y], [x + 1.4, y + 2], [x - 1.4, y + 2], [x - 2.2, y]], "#8ccbf5", { thick: 1 }); }
        if (push > .3) for (const side of [-1, 1]) for (const [a, b] of [[-14, 0], [0, 3], [14, 0]]) pen.line([[50 + side * (34 + b - push * 3), 38 + a], [50 + side * (41 + b), 38 + a * 1.25]], 2.2);
        if (puff > .2) pen.words("PFFFT!", 50, 13, 17, { color: "#8a7418", edge: WHITE, turn: -.08 });
        // Wie bei Noten auf einem Band: Was rumort, zieht unter dem Strich durch
        const at = time => 28 + (time - clock) * 46;
        pen.box(50, 82, 104, 19, "#8f3a4e", { round: 0 });
        for (const [from, to] of waves) if (at(to) > -4) {
          pen.box((at(from) + at(to)) / 2, 82, at(to) - at(from), 13, storm && clock > from && clock < to ? push > .5 ? "#7ed957" : GOLD : "#ff8fa8", { round: 5 });
          for (let x = at(from) + 5; x < at(to) - 3; x += 6) pen.line([[x, 79 + Math.sin(x + clock * 30) * 1.5], [x + 3, 85 + Math.sin(x + clock * 30) * 1.5]], 1.4);
        }
        pen.line([[28, 69], [28, 95]], 4);
        pen.line([[28, 69], [28, 95]], 1.8, WHITE);
      },
    };
  } },
};

/** Wer mit welchem Schlag fällt. Unbekannte Nummern zählen nach derselben Reihe weiter. */
export const BLOWS = { 12: "away", 24: "pages", 36: "reply", 48: "modem", 60: "card", 72: "choir", 84: "burn", 96: "valve", 108: "plug", 112: "post", 116: "cancel", 120: "squeeze" };
export function blow(level) { const row = Object.values(BLOWS); return FINALES[BLOWS[level] || row[(Math.ceil(level / 12) - 1) % row.length]]; }
