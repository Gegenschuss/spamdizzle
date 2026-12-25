// Jedes Minispiel muss sich mit jeder Steuerung perfekt spielen lassen, und wer nichts tut, darf nicht gut abschneiden: node tests/test_micro.mjs [Spiel]
import assert from "node:assert/strict";
import { BOTS, DT, FINAL, ROUND } from "./bots.mjs";
import "./stage.mjs";
globalThis.document = { documentElement: { lang: "de", dataset: {}, classList: { contains: () => false } }, querySelector: () => null, getElementById: () => null, addEventListener() {} };
const { GAMES, LONG, MORE, grade } = await import("../spamdizzle/static/micro.js"), { FINALES } = await import("../spamdizzle/static/micro-boss.js");
const { dice } = await import("../spamdizzle/static/match.js");

const pen = { burst() {} };
for (const [load, ...names] of MORE) { const part = (await load()).GAMES; assert.deepEqual(Object.keys(part), names); Object.assign(GAMES, part); }
assert.equal(Object.keys(GAMES).length, 50);
const own = Object.keys(FINALES);   // der letzte Schlag gegen die Endgegner
assert.deepEqual([own.length, own.filter(name => GAMES[name])], [9, []]);
Object.assign(GAMES, FINALES);
Object.assign(BOTS, FINAL);
/** Ein Spiel von Anfang bis Ende. Zwischen zwei Tastendrücken oder Klicks liegen 180 Tausendstel, und bis zu einem anderen Ziel braucht
 * die Maus ihre Zeit, quer über die Bühne eine halbe Sekunde: Das schafft, wer ein wenig geübt ist. */
function play(name, how, pace, seed) {
  const { start } = GAMES[name], random = dice(seed), game = start(random, pace), last = { x: 50, y: 50 }, hand = { x: 50, y: 50, mouse: how === "mouse", tap: null, act: false, down: false, keys: new Set(), hits: [] };
  let clock = 0, ready = .35;   // so lange dauert das Hinsehen
  for (; clock < LONG && !game.over; clock += DT) {
    const want = how && clock > .3 ? BOTS[name][how](game, pace, clock) : {}, way = want.tap ? Math.hypot(want.x - last.x, want.y - last.y) / 200 : 0, press = clock >= ready + way && Boolean(want.tap || want.act || want.hit);
    if (press) { ready = clock + .18; if (want.tap) Object.assign(last, { x: want.x, y: want.y }); }
    if (want.x !== undefined) { hand.x = Math.min(100, Math.max(0, want.x)); hand.y = want.y; }
    hand.tap = press && want.tap ? { x: hand.x, y: hand.y } : null;
    hand.act = Boolean(press && want.act);
    hand.hits = press && want.hit ? [want.hit] : [];
    hand.keys = new Set(want.hold);
    // Wer etwas hält oder zieht, sagt es mit down. Sonst ist jede Taste nach acht Hundertsteln wieder oben.
    if (want.down === undefined) hand.down = press && !want.hit || hand.down && clock < ready - .1;
    else if (press) hand.down = want.down;
    else if (want.tap) hand.down &&= Math.hypot(want.x - last.x, want.y - last.y) < 60 && Math.abs(want.x - last.x) < 8;
    else if (want.down !== hand.down && clock >= ready) { hand.down = want.down; ready = clock + .06; }
    game.step(DT, hand, pen);
    assert.ok(game.score >= 0 && game.score <= 1, `${name}: ${game.score}`);
  }
  return { grade: grade(game.score), clock };
}

const only = process.argv[2], loud = Boolean(only) || process.env.LAUT;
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
  Klicken: clock => ({ x: 50, y: 50, tap: beat(clock, .12) }), Halten: clock => ({ down: true, act: clock < DT * 1.5 }), Wischen: clock => ({ x: 50 + Math.sin(clock * 22) * 30, y: 58, tap: beat(clock, .12) }),
}, beat = (clock, gap) => Math.floor(clock / gap) > Math.floor((clock - DT) / gap);
for (const name of Object.keys(GAMES).filter(one => !["pump", "shake", "opener", "shells"].includes(one) && (!only || only === "alle" || only === one))) for (const [how, blind] of Object.entries(BLIND)) for (const pace of [1, 1.45]) {
  let perfect = 0;
  for (let seed = 0; seed < 60; seed++) {
    const { start } = GAMES[name], game = start(dice(seed * 13 + 5), pace);
    for (let clock = DT; clock < LONG && !game.over; clock += DT) { const { x, y, tap: hit, act = false, hits = [], down = clock % .12 < .06 } = blind(clock); game.step(DT, { x: x ?? 50, y: y ?? 50, mouse: x !== undefined, tap: hit ? { x, y } : null, act, down, hits, keys: new Set() }, pen); }
    perfect += grade(game.score) === 2;
  }
  if (perfect > 20 && !(name === "popups" && how === "Kreis und Leertaste")) { console.log(`${name} ${pace}: ${how} genügt in ${perfect} von 60 für perfekt`); process.exitCode = 1; }
}
process.exit();
