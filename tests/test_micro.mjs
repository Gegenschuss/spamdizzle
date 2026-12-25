// Jedes Minispiel muss sich mit jeder Steuerung perfekt spielen lassen, und wer nichts tut, darf nicht gut abschneiden: node tests/test_micro.mjs [Spiel]
import assert from "node:assert/strict";
import "./stage.mjs";
globalThis.document = { documentElement: { lang: "de", dataset: {}, classList: { contains: () => false } }, querySelector: () => null, getElementById: () => null, addEventListener() {} };
const { GAMES, LONG, grade } = await import("../spamdizzle/static/micro.js");
const { dice } = await import("../spamdizzle/static/match.js");

const DT = 1 / 60, pen = { burst() {} }, WAYS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }, ROUND = Object.keys(WAYS);
const side = (from, to, slack = 2) => to > from + slack ? ["right"] : to < from - slack ? ["left"] : [];
const toward = way => ({ x: 50 + WAYS[way][0] * 30, y: 50 + WAYS[way][1] * 30 });
/** Welche Taste den Rahmen näher an den Platz bringt, der dran ist */
const walk = (game, to) => { const a = game.spots[game.on], b = game.spots[to]; if (game.on === to) return { act: true }; const x = b.x - a.x, y = b.y - a.y; return { hit: Math.abs(x) > Math.abs(y) ? x > 0 ? "right" : "left" : y > 0 ? "down" : "up" }; };
const first = game => game.spots.findIndex(({ gone }) => !gone);

// Was ein geübter Mensch täte. mouse: {x, y, tap}, keys: {hold: [...], hit, act}
const falling = game => game.bites.filter(({ state, y }) => !state && y > -10).sort((a, b) => b.y - a.y)[0] || game.bites.find(({ state }) => !state);
const danger = game => { const near = game.hooks.filter(({ age }) => age < .77), down = near.filter(({ age }) => age > .36), cost = x => Math.abs(x - game.x) + Math.abs(x - 50) * .6;
  return Array.from({ length: 83 }, (_, i) => i + 9).filter(x => near.every(one => Math.abs(one.x - x) > 13) && down.every(one => (one.x - x) * (one.x - game.x) > 0)).sort((a, b) => cost(a) - cost(b))[0] ?? game.x; };
const target = game => game.bugs.find(({ state, from }) => !state && game.clock > from + .25)?.way;
const incoming = game => game.mails.filter(({ state, near }) => !state && near > 0).sort((a, b) => b.near - a.near)[0]?.way;
const drop = (game, pace) => Math.abs(Math.sin((game.clock + DT) * 2.1 * pace) * 36) < 4;
const slot = game => { const at = game.at[game.stopped]; if (at === undefined) return false; const goal = (game.stopped ? Math.round(game.at[0]) : Math.round(at)) % 3; return Math.abs(((at - goal) % 3 + 4.5) % 3 - 1.5) < .3; };
const meat = game => game.swapped > 2 && !game.shown && game.clock > 0 ? game.at[game.meat] : -1;
const sum = game => game.answers.indexOf(game.a + game.b);
const leap = (game, pace) => !game.y && game.mails.some(({ x, hit }) => !hit && x > 26 && x < 34 + 10 * pace);
const tap = (when, x = 50, y = 50) => ({ mouse: (game, pace) => ({ x, y, tap: when(game, pace) }), keys: (game, pace) => ({ act: when(game, pace) }) });
const aim = which => ({ mouse: game => { const to = which(game); return to < 0 ? {} : { ...game.spots[to], tap: true }; }, keys: game => { const to = which(game); return to < 0 ? {} : walk(game, to); } });
const BOTS = {
  stamp: tap(game => !game.down && game.mails.some(({ x, done }) => !done && Math.abs(x - 50) < 8)),
  popups: aim(first),
  nothing: { mouse: () => ({}), keys: () => ({}) },
  catch: { mouse: game => ({ x: falling(game)?.x, y: 80 }), keys: game => ({ hold: side(game.x, falling(game)?.x ?? 50, 4) }) },
  pump: tap(game => game.full < .78),
  dodge: { mouse: game => ({ x: danger(game), y: 80 }), keys: game => ({ hold: side(game.x, danger(game)) }) },
  password: { mouse: game => game.done < 4 ? { x: 14 + ["left", "up", "down", "right"].indexOf(game.code[game.done]) * 24, y: 76, tap: true } : {}, keys: game => ({ hit: game.code[game.done] }) },
  link: { mouse: game => game.age > .3 ? { ...game.link, tap: true } : {}, keys: game => ({ hold: [...side(game.x, game.link.x), ...side(game.y, game.link.y).map(way => way === "right" ? "down" : "up")], act: Math.abs(game.x - game.link.x) < 10 && Math.abs(game.y - game.link.y) < 5 }) },
  slots: tap(slot),
  sort: { mouse: game => ({ x: game.mails[game.at] ? 20 : 80, y: 60, tap: game.at < 5 }), keys: game => ({ hit: game.mails[game.at] ? "left" : "right" }) },
  lid: tap(drop),
  shake: { mouse: (game, _, clock) => ({ x: 50 + Math.sin(clock * 16) * 20, y: 50 }), keys: game => ({ hit: game.way < 0 ? "right" : "left" }) },
  find: aim(game => game.found ? -1 : game.spam),
  balance: { mouse: game => ({ x: 50 - (game.lean * 90 + game.speed * 25), y: 50 }), keys: game => ({ hold: side(game.lean + game.speed * .3, 0, .03) }) },
  shells: aim(meat),
  jump: tap(leap),
  shield: { mouse: game => incoming(game) ? toward(incoming(game)) : {}, keys: game => ({ hit: incoming(game) === game.way ? undefined : incoming(game) }) },
  whack: { mouse: game => target(game) ? { ...toward(target(game)), tap: true } : {}, keys: game => ({ hit: target(game) }) },
  robot: aim(game => game.wait < 0 ? sum(game) : -1),
  opener: { mouse: (game, _, clock) => ({ x: 50 + Math.cos(clock * 7) * 30, y: 50 + Math.sin(clock * 7) * 30 }), keys: game => ({ hit: ROUND[(ROUND.indexOf(game.last) + 1) % 4] }) },
};
/** Ein Spiel von Anfang bis Ende. Zwischen zwei Tastendrücken oder Klicks liegen 180 Tausendstel, und bis zu einem anderen Ziel braucht
 * die Maus ihre Zeit, quer über die Bühne eine halbe Sekunde: Das schafft, wer ein wenig geübt ist. */
function play(name, how, pace, seed) {
  const { start } = GAMES[name], random = dice(seed), game = start(random, pace), last = { x: 50, y: 50 }, hand = { x: 50, y: 50, mouse: how === "mouse", tap: null, act: false, keys: new Set(), hits: [] };
  let clock = 0, ready = .35;   // so lange dauert das Hinsehen
  for (; clock < LONG && !game.over; clock += DT) {
    const want = how && clock > .3 ? BOTS[name][how](game, pace, clock) : {}, way = want.tap ? Math.hypot(want.x - last.x, want.y - last.y) / 200 : 0, press = clock >= ready + way && Boolean(want.tap || want.act || want.hit);
    if (press) { ready = clock + .18; if (want.tap) Object.assign(last, { x: want.x, y: want.y }); }
    if (want.x !== undefined) { hand.x = Math.min(100, Math.max(0, want.x)); hand.y = want.y; }
    hand.tap = press && want.tap ? { x: hand.x, y: hand.y } : null;
    hand.act = Boolean(press && want.act);
    hand.hits = press && want.hit ? [want.hit] : [];
    hand.keys = new Set(want.hold);
    game.step(DT, hand, pen);
    assert.ok(game.score >= 0 && game.score <= 1, `${name}: ${game.score}`);
  }
  return { grade: grade(game.score), clock };
}

const only = process.argv[2], loud = Boolean(only) || process.env.LAUT;
assert.equal(Object.keys(GAMES).length, 20);
for (const name of Object.keys(GAMES)) {
  if (only && only !== "alle" && name !== only) continue;
  for (const pace of [1, 1.45]) for (const how of ["mouse", "keys", ""]) {
    const all = Array.from({ length: 60 }, (_, i) => play(name, how, pace, i * 7 + 1)), share = least => all.filter(one => one.grade >= least).length / all.length;
    if (loud) console.log(name.padEnd(9), pace, (how || "nichts").padEnd(6), "perfekt", share(2).toFixed(2), "gut", share(1).toFixed(2), "Dauer", (all.reduce((sum, { clock }) => sum + clock, 0) / all.length).toFixed(1));
    const fine = how || name === "nothing" ? share(2) >= .85 : share(1) <= .1;
    if (!fine) { console.log(`${name} ${pace} ${how || "nichts"}: perfekt ${share(2)}, gut ${share(1)}`); process.exitCode = 1; }
  }
}
// Ohne hinzusehen darf man nichts perfekt spielen. Ausgenommen, was nur schnell gehen muss, und wo man auch raten kann.
const BLIND = {
  Leertaste: clock => ({ act: beat(clock, .12) }), Kreis: clock => beat(clock, .1) ? { hits: [ROUND[Math.floor(clock / .1) % 4]] } : {}, "Kreis und Leertaste": clock => beat(clock, .1) ? { hits: [ROUND[Math.floor(clock / .1) % 4]], act: true } : {},
  Klicken: clock => ({ x: 50, y: 50, tap: beat(clock, .12) }), Wischen: clock => ({ x: 50 + Math.sin(clock * 22) * 30, y: 58, tap: beat(clock, .12) }),
}, beat = (clock, gap) => Math.floor(clock / gap) > Math.floor((clock - DT) / gap);
for (const name of Object.keys(GAMES).filter(one => !["pump", "shake", "opener", "shells"].includes(one) && (!only || only === "alle" || only === one))) for (const [how, blind] of Object.entries(BLIND)) for (const pace of [1, 1.45]) {
  let perfect = 0;
  for (let seed = 0; seed < 60; seed++) {
    const { start } = GAMES[name], game = start(dice(seed * 13 + 5), pace);
    for (let clock = DT; clock < LONG && !game.over; clock += DT) { const { x, y, tap: hit, act = false, hits = [] } = blind(clock); game.step(DT, { x: x ?? 50, y: y ?? 50, mouse: x !== undefined, tap: hit ? { x, y } : null, act, hits, keys: new Set() }, pen); }
    perfect += grade(game.score) === 2;
  }
  if (perfect > 20 && !(name === "popups" && how === "Kreis und Leertaste")) { console.log(`${name} ${pace}: ${how} genügt in ${perfect} von 60 für perfekt`); process.exitCode = 1; }
}
process.exit();
