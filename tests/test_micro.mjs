// Jedes Minispiel muss sich mit jeder Steuerung perfekt spielen lassen, und wer nichts tut, darf nicht gut abschneiden: node tests/test_micro.mjs [Spiel]
import assert from "node:assert/strict";
import { BOTS, DT, FINAL, ROUND } from "./bots.mjs";
import { Node } from "./stage.mjs";
globalThis.document = { documentElement: { lang: "de", dataset: {}, classList: { contains: () => false } }, querySelector: () => null, getElementById: () => null, createElement: tag => new Node(tag), addEventListener() {} };
const { GAMES, KIN, LONG, MORE, Pen, WAYS, draw, grade } = await import("../spamdizzle/static/micro.js"), { BLOWS, FINALES, blow } = await import("../spamdizzle/static/micro-boss.js");
const { dice } = await import("../spamdizzle/static/match.js"), { foe } = await import("../spamdizzle/static/art.js");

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
const side = (from, to, slack = 2) => to > from + slack ? ["right"] : to < from - slack ? ["left"] : [];
const tap = when => ({ mouse: game => ({ x: 50, y: 60, tap: Boolean(when(game)) }), keys: game => ({ act: Boolean(when(game)) }) }), hold = when => ({ mouse: game => ({ x: 50, y: 60, down: Boolean(when(game)) }), keys: game => ({ down: Boolean(when(game)) }) });
const walk = (game, to) => { const a = game.spots[game.on], b = game.spots[to]; if (game.on === to) return { act: true }; const x = b.x - a.x, y = b.y - a.y; return { hit: Math.abs(x) > Math.abs(y) ? x > 0 ? "right" : "left" : y > 0 ? "down" : "up" }; };
const aim = which => ({ mouse: game => { const to = which(game); return to < 0 ? {} : { x: game.spots[to].x, y: game.spots[to].y, tap: true }; }, keys: game => { const to = which(game); return to < 0 ? {} : walk(game, to); } });
/** Wohin der Kettenbrief abbiegen muss: erst quer, dann hin, nie rückwärts */
const bend = game => { const [head] = game.body, goal = game.goals[game.eaten]; if (!goal) return ""; const x = goal.x - head.x, y = goal.y - head.y, wants = [x && (x > 0 ? "right" : "left"), y && (y > 0 ? "down" : "up")].filter(Boolean), flat = WAYS[game.way][0] !== 0, turns = way => flat !== (WAYS[way][0] !== 0);
  return wants.includes(game.way) ? "" : wants.find(turns) || (wants.length ? flat ? "down" : "right" : ""); };
const place = (game, way) => { const [head] = game.body; return { x: Math.min(98, Math.max(2, 11 + head.x * 13 + WAYS[way][0] * 24)), y: Math.min(98, Math.max(2, 12 + head.y * 13 + WAYS[way][1] * 24)) }; };
/** Der nächste Brief von „Unzustellbar“, der zurückgehört */
const coming = game => game.letters.find(({ his, state }) => his && !state);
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
  cloth: { mouse: game => !game.laid || game.pulled ? {} : game.from === null ? { x: 50 - game.dx * 25, y: 75, tap: true, down: true } : { x: game.at + game.dx * 4.5, y: 75, down: true }, keys: game => !game.laid || game.pulled ? {} : { hit: game.way } },
  disguise: aim(game => game.shown ? -1 : game.who),
  cookies: { mouse: game => { const bar = game.bars[game.held], to = slider(game); return bar ? { x: bar.x, y: 70, down: game.held === to } : { x: game.bars[to].x, y: game.bars[to].y, tap: true, down: true }; }, keys: game => { const to = slider(game); return to === game.on ? { hold: ["down"] } : { hit: to > game.on ? "right" : "left" }; } },
  plug: tap(game => game.quiet && !game.soon && !game.out),
  post: { mouse: game => { const one = coming(game); return one ? { x: 50 + one.side * 15, y: 70, tap: one.at - game.clock < .07 } : {}; }, keys: game => { const one = coming(game); return one && one.at - game.clock < .07 ? { hit: one.side < 0 ? "left" : "right" } : {}; } },
  cancel: { mouse: game => { const date = game.dates[game.at]; return !date ? {} : date.keep ? { x: 50, y: 60, tap: true } : { ...game.no, tap: true }; }, keys: game => { const date = game.dates[game.at]; return !date ? {} : date.keep === !game.on ? { act: true } : { hit: "left" }; } },
});
const LIFT = { scan: 14, lens: 14, scratch: 10 };   // so weit über dem Finger sitzt das Werkzeug

const paper = new Pen(Object.assign(new Node("canvas"), { width: 300, height: 300 }));
paper.burst = () => {};
/** Beim letzten Schlag steht der richtige Endgegner da, sonst sähe niemand, wenn seine Zeichnung nicht passt */
const begin = (name, random, pace, fresh = false) => GAMES[name].start(random, pace, FINALES[name] ? foe(Number(Object.keys(BLOWS).find(level => BLOWS[level] === name))) : fresh);
/** Ein Spiel von Anfang bis Ende. Zwischen zwei Tastendrücken oder Klicks liegen 180 Tausendstel, und bis zu einem anderen Ziel braucht
 * die Maus ihre Zeit, quer über die Bühne eine halbe Sekunde: Das schafft, wer ein wenig geübt ist. Ein Finger ist nur da, wo er tippt oder zieht. */
function play(name, how, pace, seed, { fresh = false, show = false } = {}) {
  const random = dice(seed), game = begin(name, random, pace, fresh), last = { x: 50, y: 50 }, finger = how === "finger", bot = how && (BOTS[name][how] || BOTS[name].mouse);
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
  // Manche Pointe läuft unter dem Urteil weiter. An der Note ändert das nichts mehr.
  const before = grade(game.score);
  if (show) for (let i = 0; i < 60; i++) { game.after?.(DT); game.draw(paper, hand); }
  assert.equal(grade(game.score), before, name);
  return { grade: before, clock };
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

// Am Handy geht auch, was naheliegt: den Brief zur Seite ziehen, und beim Telefon erst auf den Hörer tippen und dann aufs Gerät
const touch = (game, x, y, more) => game.step(DT, { x, y, mouse: true, touch: true, tap: null, act: false, down: false, keys: new Set(), hits: [], ...more }, pen);
if (names.includes("sort")) for (let seed = 0; seed < 20; seed++) {
  const game = begin("sort", dice(seed), 1);
  while (game.at < 5) { const { at } = game, way = game.mails[at] ? -1 : 1; touch(game, 50 - way * 8, 34, { tap: { x: 50 - way * 8, y: 34 }, down: true }); if (game.at > at) fail("sort: schon das Anfassen zählt"); for (let i = 1; i < 6; i++) touch(game, 50 - way * 8 + way * i * 3, 34, { down: game.at === at }); }
  if (grade(game.score) < 2) fail(`sort: gezogen, Note ${grade(game.score)}`);
}
if (names.includes("hangup")) for (let seed = 0; seed < 20; seed++) {
  const game = begin("hangup", dice(seed), 1);
  for (let clock = 0, turn = 0; clock < LONG && !game.over; clock += DT * 10, turn++) { const [x, y] = turn % 2 ? [game.base, 72] : [game.x, game.y]; touch(game, x, y, { tap: { x, y }, down: true }); for (let i = 0; i < 9; i++) touch(game, x, y); }
  if (grade(game.score) < 2) fail(`hangup: getippt, Note ${grade(game.score)}`);
}

// Die Tischdecke fasst jeder woanders an, auch ganz am Rand. Mit den Tasten zählt nur die gezeigte Richtung.
if (names.includes("cloth")) for (const off of [-30, -14, 0, 14, 28, 35]) for (let seed = 0; seed < 10; seed++) {
  const game = begin("cloth", dice(seed), 1), from = 50 + game.dx * off;
  for (let clock = DT, x = from; clock < LONG && !game.over; clock += DT) { const pull = clock > 1.2, tap = pull && clock <= 1.2 + DT; if (pull && !tap) x = Math.min(100, Math.max(0, x + game.dx * 250 * DT)); game.step(DT, { x, y: 75, mouse: true, touch: true, tap: tap ? { x, y: 75 } : null, act: false, down: pull, hits: [], keys: new Set() }, pen); }
  if (grade(game.score) < 2) fail(`cloth: angefasst bei ${off}, Note ${grade(game.score)}`);
}

// Ohne hinzusehen darf man nichts perfekt spielen. Ausgenommen ist, was nur schnell gehen muss, und wo man auch raten kann.
const beat = (clock, gap, from = 0) => clock >= from && Math.floor((clock - from) / gap) > Math.floor((clock - from - DT) / gap), once = (clock, from) => clock >= from && clock < from + DT * 1.5, BLIND = {};
for (const from of [0, .5, 1]) for (const gap of [.12, .2, .35, .7]) {
  BLIND[`Leertaste alle ${gap} ab ${from}`] = clock => ({ act: beat(clock, gap, from) });
  if (gap !== .35) BLIND[`Klick in die Mitte alle ${gap} ab ${from}`] = clock => ({ x: 50, y: 60, tap: beat(clock, gap, from) });
}
for (const from of [0, .8]) {
  BLIND[`Leertaste halten ab ${from}`] = clock => ({ down: clock >= from, act: once(clock, from) });
  BLIND[`Finger liegt ab ${from}`] = clock => ({ x: 50, y: 62, down: clock >= from, tap: once(clock, from) });
  for (const gap of [.1, .2, .35]) {
    const at = clock => Math.floor(clock / gap);
    BLIND[`links und rechts alle ${gap} ab ${from}`] = clock => beat(clock, gap, from) ? { hits: [["left", "right"][at(clock) % 2]] } : {};
    BLIND[`Kreis und Leertaste alle ${gap} ab ${from}`] = clock => beat(clock, gap, from) ? { hits: [ROUND[at(clock) % 4]], act: true } : {};
    BLIND[`rechts, Leertaste alle ${gap} ab ${from}`] = clock => beat(clock, gap, from) ? at(clock) % 2 ? { hits: ["right"] } : { act: true } : {};
  }
}
for (const key of ROUND) BLIND[`Pfeil ${key} halten`] = clock => ({ keys: [key], hits: once(clock, 0) ? [key] : [] });
for (const x of [15, 85]) for (const y of [45, 80]) BLIND[`Klick bei ${x}, ${y}`] = clock => ({ x, y, tap: beat(clock, .3, .6) });
for (const fast of [4, 9, 22]) for (const down of [false, true]) {
  const held = down ? " gedrückt" : "", push = clock => ({ down, tap: down && once(clock, 0) });
  BLIND[`Wischen ${fast}${held}`] = clock => ({ x: 50 + Math.sin(clock * fast) * 40, y: 60, ...push(clock) });
  BLIND[`Kreisen ${fast}${held}`] = clock => ({ x: 50 + Math.cos(clock * fast) * 30, y: 50 + Math.sin(clock * fast) * 30, ...push(clock) });
}
BLIND["Wischen mit Klicks"] = clock => ({ x: 50 + Math.sin(clock * 9) * 40, y: 60, tap: beat(clock, .15) });
// Hier genügt es, flott zu sein, oder das Drücken im Takt ist schon das ganze Spiel. Beim Raten trifft man manchmal.
const QUICK = ["pump", "shake", "opener", "shells"], RIGHT = { popups: /^Kreis und/, nothing: /./, ten: /0\.(2|35|7) ab|^Klick bei/, quit: / ab 0\.8/ };
// Diese lassen sich blind nicht einmal „gut“ spielen, höchstens mit Glück in einem von drei Fällen, und das streut bei sechzig Läufen
const STRICT = ["slots", "pipes", "chain", "ticks", "filter", "ten", "gull", "quit", "hatch", "cloth", "disguise", "cookies", "stamp", "catch", "dodge", "jump", "queue", "flap", "tug", "rocket", "reply", "card", "burn", "valve", "plug", "post", "cancel", "squeeze"];
const MORE_LUCK = { chain: 36, pipes: 32, filter: 32 };   // hier trifft auch das Raten öfter
for (const name of names.filter(one => !QUICK.includes(one))) for (const pace of [1, 1.45]) {
  let most = 0, best = "";
  for (const [how, blind] of Object.entries(BLIND)) {
    if (RIGHT[name]?.test(how)) continue;
    const marks = [0, 0, 0];
    for (let seed = 0; seed < 60; seed++) {
      const game = begin(name, dice(seed * 29 + 3), pace), rest = { x: game.x ?? 50, y: game.y ?? 50 };
      for (let clock = DT; clock < LONG && !game.over; clock += DT) { const { x, y, tap: hit, act = false, hits = [], keys = [], down = Boolean(hit || act) } = blind(clock); game.step(DT, { x: x ?? rest.x, y: y ?? rest.y, mouse: x !== undefined, touch: false, tap: hit ? { x, y } : null, act, down, hits, keys: new Set(keys) }, pen); }
      marks[grade(game.score)]++;
    }
    if (marks[1] + marks[2] > most) { most = marks[1] + marks[2]; best = how; }
    if (marks[2] > 25) fail(`${name} ${pace}: ${how} genügt in ${marks[2]} von 60 für perfekt`);
    if (STRICT.includes(name) && marks[1] + marks[2] > (MORE_LUCK[name] || 27)) fail(`${name} ${pace}: ${how} genügt in ${marks[1] + marks[2]} von 60 für gut`);
  }
  if (loud) console.log(name.padEnd(9), pace, "blind mindestens gut", most, "von 60", best);
}
process.exit();
