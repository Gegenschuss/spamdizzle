// Jedes Minispiel muss sich mit jeder Steuerung perfekt spielen lassen, und wer nichts tut, darf nicht gut abschneiden: node tests/test_micro.mjs [Spiel]
import assert from "node:assert/strict";
import { BOTS, DT, FINAL, ROUND } from "./bots.mjs";
import { Node } from "./stage.mjs";
globalThis.document = { documentElement: { lang: "de", dataset: {}, classList: { contains: () => false } }, querySelector: () => null, getElementById: () => null, createElement: tag => new Node(tag), addEventListener() {} };
const { GAMES, KIN, LONG, MORE, Pen, WAYS, draw, grade } = await import("../spamdizzle/static/micro.js"), { BLOWS, FINALES, blow } = await import("../spamdizzle/static/micro-boss.js");
const { dice } = await import("../spamdizzle/static/match.js");

const pen = { burst() {} };
for (const [load, ...names] of MORE) { const part = (await load()).GAMES; assert.deepEqual(Object.keys(part), names); Object.assign(GAMES, part); }
assert.equal(Object.keys(GAMES).length, 50);
// Jedes Spiel hat genau eine Sippe, und zwei aus derselben kommen nie hintereinander
assert.deepEqual(KIN.flat().sort(), Object.keys(GAMES).sort());
const drawn = Array.from({ length: 5000 }, draw), kin = name => KIN.findIndex(names => names.includes(name));
assert.ok(drawn.every((name, i) => !i || kin(name) !== kin(drawn[i - 1])));
assert.ok(Object.keys(GAMES).every(name => { const many = drawn.filter(one => one === name).length; return many > 95 && many < 105; }));
assert.equal(new Set(drawn.slice(0, 40)).size, 40);
// Der letzte Schlag gegen die Endgegner
const own = Object.keys(FINALES);
assert.deepEqual([own.length, own.filter(name => GAMES[name])], [12, []]);
assert.deepEqual(Object.values(BLOWS).sort(), [...own].sort());
for (const [level, name] of Object.entries({ 12: "away", 24: "pages", 36: "reply", 48: "modem", 60: "card", 72: "choir", 84: "burn", 96: "valve", 108: "plug", 112: "post", 116: "cancel", 120: "squeeze", 132: "cancel", 144: "squeeze", 156: "away" })) assert.equal(blow(Number(level)), FINALES[name], level);
Object.assign(GAMES, FINALES);
Object.assign(BOTS, FINAL);

// Wie ein geübter Mensch die neuen Spiele spielt. Die übrigen stehen in bots.mjs.
const side = (from, to, slack = 2) => to > from + slack ? ["right"] : to < from - slack ? ["left"] : [], away = { left: "right", right: "left" };
const tap = when => ({ mouse: game => ({ x: 50, y: 60, tap: Boolean(when(game)) }), keys: game => ({ act: Boolean(when(game)) }) }), hold = when => ({ mouse: game => ({ x: 50, y: 60, down: Boolean(when(game)) }), keys: game => ({ down: Boolean(when(game)) }) });
const walk = (game, to) => { const a = game.spots[game.on], b = game.spots[to]; if (game.on === to) return { act: true }; const x = b.x - a.x, y = b.y - a.y; return { hit: Math.abs(x) > Math.abs(y) ? x > 0 ? "right" : "left" : y > 0 ? "down" : "up" }; };
const aim = which => ({ mouse: game => { const to = which(game); return to < 0 ? {} : { x: game.spots[to].x, y: game.spots[to].y, tap: true }; }, keys: game => { const to = which(game); return to < 0 ? {} : walk(game, to); } });
/** Wohin der Kettenbrief abbiegen muss: erst quer, dann hin, nie rückwärts */
const bend = game => { const [head] = game.body, goal = game.goals[game.eaten]; if (!goal) return ""; const x = goal.x - head.x, y = goal.y - head.y, wants = [x && (x > 0 ? "right" : "left"), y && (y > 0 ? "down" : "up")].filter(Boolean), flat = WAYS[game.way][0] !== 0, turns = way => flat !== (WAYS[way][0] !== 0);
  return wants.includes(game.way) ? "" : wants.find(turns) || (wants.length ? flat ? "down" : "right" : ""); };
const place = (game, way) => { const [head] = game.body; return { x: Math.min(98, Math.max(2, 11 + head.x * 13 + WAYS[way][0] * 24)), y: Math.min(98, Math.max(2, 12 + head.y * 13 + WAYS[way][1] * 24)) }; };
const slider = game => { const open = game.bars.findIndex(({ y, sly }) => !sly && y < 61); return open < 0 ? game.bars.findIndex(({ sly }) => sly) : open; };
Object.assign(BOTS, {
  chain: { mouse: game => place(game, bend(game) || game.way), finger: game => { const way = bend(game), [head] = game.body; return way && !game.ways.length && !game.from ? { x: WAYS[way][0] ? 11 + head.x * 13 + WAYS[way][0] * 15 : 50, y: WAYS[way][1] ? 12 + head.y * 13 + WAYS[way][1] * 15 : 50, tap: true } : {}; }, keys: game => bend(game) && !game.ways.length ? { hit: bend(game) } : {} },
  lens: { ...BOTS.lens, finger: game => ({ ...game.spot, tap: !game.from, down: true }) },
  ticks: aim(game => game.spots.findIndex(({ ticked, keep }) => ticked !== keep)),
  filter: { mouse: game => ({ x: 50 + Math.sin(game.want / 180 * Math.PI) * 26, y: 66 - Math.cos(game.want / 180 * Math.PI) * 26 }), keys: game => ({ hold: side(game.at, game.want, 3) }) },
  ten: tap(game => game.left > 0),
  gull: tap(game => game.sits && !game.hit),
  quit: hold(game => game.ready),
  hatch: tap(game => game.off === null && game.roll > game.goal - 1),
  cloth: { mouse: game => !game.laid || game.pulled ? {} : game.from === null ? { x: 50 - game.dx * 25, y: 75, tap: true, down: true } : { x: game.at + game.dx * 4.5, y: 75, down: true }, keys: game => !game.laid || game.pulled ? {} : { hit: game.wound ? game.way : away[game.way] } },
  disguise: aim(game => game.shown ? -1 : game.who),
  cookies: { mouse: game => { const bar = game.bars[game.held], to = slider(game); return bar ? { x: bar.x, y: 70, down: game.held === to } : { x: game.bars[to].x, y: game.bars[to].y, tap: true, down: true }; }, keys: game => { const to = slider(game); return to === game.on ? { hold: ["down"] } : { hit: to > game.on ? "right" : "left" }; } },
  plug: tap(game => game.quiet && !game.soon && !game.out),
  post: tap(game => game.letters.some(({ his, sent, x }) => his && !sent && Math.abs(x - 50) < 7)),
  cancel: { mouse: game => { const date = game.dates[game.at]; return !date ? {} : date.keep ? { x: 50, y: 60, tap: true } : { ...game.no, tap: true }; }, keys: game => { const date = game.dates[game.at]; return !date ? {} : date.keep === !game.on ? { act: true } : { hit: "left" }; } },
});
const LIFT = { scan: 14, lens: 14, scratch: 10 };   // so weit über dem Finger sitzt das Werkzeug

const paper = new Pen(Object.assign(new Node("canvas"), { width: 300, height: 300 }));
paper.burst = () => {};
/** Ein Spiel von Anfang bis Ende. Zwischen zwei Tastendrücken oder Klicks liegen 180 Tausendstel, und bis zu einem anderen Ziel braucht
 * die Maus ihre Zeit, quer über die Bühne eine halbe Sekunde: Das schafft, wer ein wenig geübt ist. Ein Finger ist nur da, wo er tippt oder zieht. */
function play(name, how, pace, seed, { fresh = false, show = false } = {}) {
  const { start } = GAMES[name], random = dice(seed), game = FINALES[name] ? start(random, pace) : start(random, pace, fresh), last = { x: 50, y: 50 }, finger = how === "finger", bot = how && (BOTS[name][how] || BOTS[name].mouse);
  const hand = { x: game.x ?? 50, y: game.y ?? 50, mouse: how === "mouse" || finger, touch: finger, tap: null, act: false, down: false, keys: new Set(), hits: [] };
  let clock = 0, ready = .35;   // so lange dauert das Hinsehen
  for (; clock < LONG && !game.over; clock += DT) {
    const want = how && clock > .3 ? { ...bot(game, pace, clock) } : {}, way = want.tap ? Math.hypot(want.x - last.x, want.y - last.y) / 200 : 0, press = clock >= ready + way && Boolean(want.tap || want.act || want.hit), drag = finger && want.x !== undefined && want.tap === undefined && want.down === undefined;
    if (finger && want.y !== undefined) want.y += LIFT[name] || 0;
    if (press) { ready = clock + .18; if (want.tap) Object.assign(last, { x: want.x, y: want.y }); }
    if (want.x !== undefined && (!finger || press || drag || hand.down || want.down)) { hand.x = Math.min(100, Math.max(0, want.x)); hand.y = Math.min(100, Math.max(0, want.y)); }
    hand.tap = press && want.tap || drag && !hand.down ? { x: hand.x, y: hand.y } : null;
    hand.act = Boolean(press && want.act);
    hand.hits = press && want.hit ? [want.hit] : [];
    hand.keys = new Set(want.hold);
    // Wer etwas hält oder zieht, sagt es mit down. Sonst ist jede Taste nach acht Hundertsteln wieder oben.
    if (drag) hand.down = true;
    else if (want.down === undefined) hand.down = press && !want.hit || hand.down && clock < ready - .1;
    else if (press) hand.down = want.down;
    else if (want.tap) hand.down &&= Math.hypot(want.x - last.x, want.y - last.y) < 60 && Math.abs(want.x - last.x) < 8;
    else if (want.down !== hand.down && clock >= ready) { hand.down = want.down; ready = clock + .06; }
    game.step(DT, hand, pen);
    if (show) game.draw(paper, hand);
    assert.ok(game.score >= 0 && game.score <= 1, `${name}: ${game.score}`);
  }
  return { grade: grade(game.score), clock };
}

const only = process.argv[2], loud = Boolean(only) || process.env.LAUT, names = Object.keys(GAMES).filter(name => !only || only === "alle" || name === only);
const fail = text => { console.log(text); process.exitCode = 1; };
for (const name of names) {
  for (const pace of [1, 1.45]) for (const how of ["mouse", "finger", "keys", ""]) {
    const all = Array.from({ length: 60 }, (_, i) => play(name, how, pace, i * 7 + 1)), share = least => all.filter(one => one.grade >= least).length / all.length;
    if (loud) console.log(name.padEnd(9), pace, (how || "nichts").padEnd(6), "perfekt", share(2).toFixed(2), "gut", share(1).toFixed(2), "Dauer", (all.reduce((sum, { clock }) => sum + clock, 0) / all.length).toFixed(1));
    if (!(how || name === "nothing" ? share(2) >= .85 : share(1) <= .1)) fail(`${name} ${pace} ${how || "nichts"}: perfekt ${share(2)}, gut ${share(1)}`);
  }
  for (const how of ["mouse", "finger", "keys", ""]) play(name, how, 1.2, 5, { show: true, fresh: true });   // gezeichnet wird ohne Fehler
}
// Beim ersten und zweiten Mal ist „Flattern!“ langsamer, muss sich aber genauso schaffen lassen
if (names.includes("flap")) for (const pace of [1, 1.45]) for (const how of ["mouse", "keys"]) { const all = Array.from({ length: 60 }, (_, i) => play("flap", how, pace, i * 7 + 1, { fresh: true })).filter(one => one.grade === 2).length; if (all < 51) fail(`flap ${pace} ${how}, zum ersten Mal: perfekt ${all} von 60`); }

// Ohne hinzusehen darf man nichts perfekt spielen. Ausgenommen, was nur schnell gehen muss, und wo man auch raten kann.
const beat = (clock, gap) => Math.floor(clock / gap) > Math.floor((clock - DT) / gap), BLIND = {
  Leertaste: clock => ({ act: beat(clock, .12) }), Kreis: clock => beat(clock, .1) ? { hits: [ROUND[Math.floor(clock / .1) % 4]] } : {}, "Kreis und Leertaste": clock => beat(clock, .1) ? { hits: [ROUND[Math.floor(clock / .1) % 4]], act: true } : {},
  Klicken: clock => ({ x: 50, y: 50, tap: beat(clock, .12) }), Halten: clock => ({ down: true, act: clock < DT * 1.5 }), Wischen: clock => ({ x: 50 + Math.sin(clock * 22) * 30, y: 58, tap: beat(clock, .12) }),
  "Finger liegt": clock => ({ x: 50, y: 60, tap: clock < DT * 1.5, down: true }), "Langsam klicken": clock => ({ x: 50, y: 62, tap: beat(clock, .35) }), "Langsame Leertaste": clock => ({ act: beat(clock, .35) }), "Hin und her": clock => beat(clock, .1) ? { hits: [["left", "right"][Math.floor(clock / .1) % 2]] } : {},
};
// Die neuen und überarbeiteten lassen sich blind nicht einmal „gut“ spielen. Langsam klicken ist bei „Genau zehn Klicks!“ schon richtig.
const STRICT = ["slots", "pipes", "chain", "ticks", "filter", "ten", "gull", "quit", "hatch", "cloth", "disguise", "cookies", "reply", "card", "burn", "valve", "plug", "post", "cancel", "squeeze"];
for (const name of names.filter(one => !["pump", "shake", "opener", "shells"].includes(one))) for (const [how, blind] of Object.entries(BLIND)) for (const pace of [1, 1.45]) {
  const marks = [0, 0, 0];
  for (let seed = 0; seed < 60; seed++) {
    const { start } = GAMES[name], game = start(dice(seed * 13 + 5), pace);
    for (let clock = DT; clock < LONG && !game.over; clock += DT) { const { x, y, tap: hit, act = false, hits = [], down = clock % .12 < .06 } = blind(clock); game.step(DT, { x: x ?? 50, y: y ?? 50, mouse: x !== undefined, touch: false, tap: hit ? { x, y } : null, act, down, hits, keys: new Set() }, pen); }
    marks[grade(game.score)]++;
  }
  if (loud && STRICT.includes(name)) console.log(name.padEnd(9), pace, how.padEnd(20), "blind perfekt", marks[2], "gut", marks[1]);
  if (marks[2] > 20 && !(name === "popups" && how === "Kreis und Leertaste")) fail(`${name} ${pace}: ${how} genügt in ${marks[2]} von 60 für perfekt`);
  if (STRICT.includes(name) && !(name === "ten" && how.startsWith("Langsam")) && marks[1] + marks[2] > 20) fail(`${name} ${pace}: ${how} genügt in ${marks[1] + marks[2]} von 60 für gut`);
}
process.exit();
