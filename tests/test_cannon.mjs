// Die Regeln der Klopskanone: node tests/test_cannon.mjs. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.document = { documentElement: { lang: "de", dataset: {}, classList: { contains: () => false } } };   // cannon-view.js braucht beim Laden nur die Sprache
const { BALL, BODY, BURP, Board, CLASSICS, FULL, HIGH, LAST, MOUTH, PEG, SINCE, SLOTS, THICK, WIDE, WISH, YIELD, bars, classic, dice, plan, special } = await import("../spamdizzle/static/cannon.js");
const { Round, TITLES, album, brief } = await import("../spamdizzle/static/cannon-view.js");

const ALL = Array.from({ length: LAST }, (_, i) => i + 1), BOSSES = [12, 24, 36];
const named = k => `Brett ${k}`, count = (board, test) => board.pegs.filter(one => !one.gone && test(one)).length;
/** Ein Brett nur mit diesen Stiften. Weit draußen liegen die zwei Spam, die sich am Ende ergeben. */
function field(pegs, change = {}) {
  const board = new Board(1, { change: { spell: "", ...change } });
  pegs = [...pegs, ...Array.from({ length: YIELD }, (_, i) => spam(-900, -900 * (i + 1)))];
  board.pegs = pegs.map((one, id) => ({ half: 0, turn: 0, kind: "mail", sort: 1, lock: 0, mask: false, hit: false, gone: false, off: false, vx: 0, vy: 0, when: -9, id, ...one }));
  return board;
}
/** Schießt und rechnet bis zum Ende des Schusses -> alles, was gemeldet wurde */
function shoot(board, angle = 0, long = 60) {
  const said = [];
  assert.ok(board.fire(angle), "Schuss angenommen");
  let time = 0;
  for (; board.state === "fly" && !board.waiting && time < long; time += .02) said.push(...board.step(.02));
  assert.ok(time < 32, "hängt");
  return said;
}
const told = (said, kind) => said.filter(one => one.kind === kind);
const spam = (x, y, more) => ({ kind: "spam", x, y, ...more });

const tests = {
  every_board() {
    for (const k of ALL) {
      const board = new Board(k, { seed: k }), { spam: many, need, triples, titles, points, boss, spell, locks = 0, masks = 0, dears = 0, quit } = board.plan, goal = need || triples || titles || points, name = named(k);
      assert.equal(count(board, one => one.kind === "spam"), many, name);
      assert.deepEqual([count(board, one => one.lock), count(board, one => one.mask), count(board, one => one.kind === "dear"), count(board, one => one.kind === "quit")], [locks, masks, dears, quit ? 1 : 0], name);
      assert.equal(count(board, one => one.kind === "spell"), spell ? k > 12 && goal ? 1 : 2 : 0, name);
      assert.ok([need, triples, titles, points, boss].filter(Boolean).length < 2, name);
      assert.ok(board.left.every(n => n > 0) && board.share === 1 && board.gain === 1, name);
      for (const [sort, n] of Object.entries(need || {})) assert.ok(count(board, one => one.sort === +sort) > 0 && n > 0, `${name}: Sorte ${sort}`);
      const [two, three] = bars(k);
      assert.ok(two > 0 && three > two, name);
      assert.ok(BOSSES.includes(k) ? boss : !boss, name);
    }
  },
  /** Nichts steht am Rand, im Mund oder in der Fangdose, und wo ein Klops hindurchpassen soll, passt er */
  /** Was die Kantine im Endlosmodus auftischt, siehe canteen.js */
  canteen() {
    const count = (board, what) => board.pegs.filter(one => one[what]).length, todo = board => board.left.reduce((a, b) => a + b, 0);
    for (let k = 37; k < 90; k++) {
      const plain = new Board(k, { seed: k }), fed = new Board(k, { seed: k, sides: { ball: 2, pick: 1, onion: 1, kids: 1 } });
      assert.equal(fed.balls, plain.balls + 2);
      assert.deepEqual([count(fed, "lock"), fed.burps], [Math.floor(count(plain, "lock") / 2), 2], String(k));
      assert.ok(todo(fed) < todo(plain) && todo(fed) > 0, `Brett ${k}: ${todo(fed)} statt ${todo(plain)}`);
      const full = new Board(k, { seed: k, sides: { ball: 9, pick: 9, onion: 9, kids: 9 } }); assert.ok(todo(full) > 0 && full.burps <= 3);
    }
  },
  inside_the_frame() {
    const ends = one => one.half ? [-1, 0, 1].map(k => [one.x + Math.cos(one.turn) * one.half * k, one.y + Math.sin(one.turn) * one.half * k]) : [[one.x, one.y]];
    for (const k of ALL) {
      const board = new Board(k), belts = k === 21, belt = one => belts && (one.x < 60 || one.x > WIDE - 60);   // Fließbänder laufen über den Rand hinaus
      for (let time = 0; time < 24; time += .4) {
        for (const one of board.pegs) for (const [x, y] of ends(one)) {
          assert.ok(y > 140 && y < HIGH - 80, `${named(k)}: ${Math.round(x)}/${Math.round(y)} zur Zeit ${time.toFixed(1)}`);
          assert.ok(x > 8 && x < WIDE - 8 || belt(one), `${named(k)}: ${Math.round(x)}/${Math.round(y)}`);
          assert.ok(Math.hypot(x - MOUTH.x, y - MOUTH.y) > 60, `${named(k)}: im Mund`);
        }
        board.step(.4);
      }
      const still = new Board(k).pegs;
      still.forEach((a, i) => still.slice(i + 1).forEach(b => {
        if (a.half && b.half) return;   // Textzeilen dürfen aneinanderstoßen
        const gap = Math.min(...ends(a).flatMap(p => ends(b).map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))) - (a.half ? THICK : PEG) - (b.half ? THICK : PEG);
        assert.ok(gap > -1, `${named(k)}: ${Math.round(a.x)}/${Math.round(a.y)} und ${Math.round(b.x)}/${Math.round(b.y)} liegen übereinander (${gap.toFixed(1)})`);
      }));
    }
  },
  /** Die ersten drei Bretter sind schlicht, dann kommt eins nach dem anderen dazu */
  one_thing_at_a_time() {
    const parts = k => { const one = plan(k), pegs = one.pegs(); return Object.entries({ bars: pegs.some(peg => peg.half && peg.kind === "mail"), moves: pegs.some(peg => peg.way), rocks: pegs.some(peg => peg.kind === "rock"), springs: pegs.some(peg => peg.kind === "spring"), fire: pegs.some(peg => peg.kind === "fire"),
      blinks: pegs.some(peg => peg.blink), locks: one.locks, chains: one.links > 1, masks: one.masks, dears: one.dears, quit: one.quit, spread: one.spread, fog: one.fog, pipes: one.pipes, magnets: one.magnets }).filter(([, has]) => has).map(([name]) => name); };
    const seen = new Set(), fresh = {};
    for (let k = 1; k <= LAST; k++) for (const part of parts(k)) if (!seen.has(part)) { seen.add(part); (fresh[k] ||= []).push(part); }
    assert.ok(parts(1).length === 0 && parts(2).length < 2 && parts(3).length < 2, JSON.stringify([1, 2, 3].map(parts)));
    for (const [k, list] of Object.entries(fresh)) { assert.ok(list.length < 2, `Brett ${k}: ${list}`); assert.ok(k < 2 || brief(+k).fresh || brief(+k).how.includes("Endgegner"), `Brett ${k} sagt nichts zu: ${list}`); }
    assert.equal(seen.size, 15);
    for (const [name, k] of Object.entries(SINCE)) { assert.equal(plan(k).spell, name); assert.ok(brief(k).fresh.includes(name)); for (let i = 1; i < k; i++) assert.notEqual(plan(i).spell, name); }
    assert.equal(new Set(ALL.map(k => JSON.stringify(new Board(k).pegs.map(one => [Math.round(one.x), Math.round(one.y), one.half])))).size, ALL.length);   // keins gleicht dem anderen
  },
  /** Gleicher Samen, gleiche Schüsse, gleiches Spiel */
  repeatable() {
    const run = () => { const board = new Board(16, { seed: 5 }), log = []; board.auto = 1; for (const angle of [.3, -.4, .8, -1]) { if (board.state !== "aim") break; log.push(shoot(board, angle).length, board.score); board.clear(); } return log; };
    assert.deepEqual(run(), run());
    assert.deepEqual(Array.from({ length: 3 }, dice(7)), Array.from({ length: 3 }, dice(7)));
  },
  /** Jeder Schuss auf jedem Brett endet, und niemand bringt die Rechnung durcheinander */
  every_shot_ends() {
    const random = dice(3);
    for (const k of [...ALL, 37, 60, 90]) {
      const board = new Board(k, { seed: k });
      board.auto = k % 3;
      for (let i = 0; i < 6 && board.state === "aim"; i++) {
        shoot(board, (random() - .5) * 2.8);
        assert.ok(Number.isFinite(board.score) && board.pegs.every(one => Number.isFinite(one.x + one.y)) && board.left.every(n => n >= 0) && board.share >= 0, named(k));
        board.clear();
        assert.equal(board.flying.length, 0);
      }
    }
  },
  aims_where_you_point() {
    const board = field([]);
    for (const [x, y] of [[300, 400], [120, 500], [500, 300], [60, 650]]) {
      const near = board.path(board.aim(x, y), 0, 2).some(([a, b], i, all) => { const [c, d] = all[i + 1] || [a, b], long = Math.hypot(c - a, d - b) || 1, part = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / long ** 2)); return Math.hypot(a + (c - a) * part - x, b + (d - b) * part - y) < 12; });
      assert.ok(near, `${x}/${y}`);
    }
    assert.ok(!board.fire.call({ ...board, state: "fly" }) && board.state === "aim");
  },
  /** Drei Gleiche mit einem Klops platzen und reißen mit, was ringsum liegt */
  triples_burst() {
    const board = field([spam(300, 400), spam(150, 600, { sort: 2 }), { x: 340, y: 430 }, { x: 560, y: 650 }]);
    board.shot = { hits: [], sorts: { 1: 2 }, triples: 0, sum: 0, spam: 2, long: 0, blasts: [], blasting: false, time: 1 };
    board.state = "fly";
    board.hit(board.pegs[0], null);
    assert.deepEqual([board.triples, board.pegs.slice(0, 4).map(one => one.hit)], [1, [true, false, true, false]]);
    assert.equal(told(board.events, "triple").length, 1);
  },
  chains_masks_and_letters() {
    const locked = field([spam(300, 400, { lock: 2 }), spam(90, 600)]);
    let said = shoot(locked);
    assert.ok(told(said, "clank").length >= 1 && told(said, "clank")[0].left === 1 && !told(said, "hit").some(({ peg }) => peg.id === 0) || told(said, "clank").length === 2);
    const masked = field([{ x: 300, y: 400 }, spam(370, 440, { mask: true }), spam(90, 600, { mask: true })]);
    said = shoot(masked);
    assert.deepEqual(told(said, "unmask").map(({ peg }) => peg.id), [1]);
    const dear = field([{ x: 300, y: 400, kind: "dear" }, spam(90, 600)]), before = dear.balls;
    said = shoot(dear);
    assert.deepEqual(told(said, "alarm").map(({ lost }) => lost), [1]);
    assert.equal(dear.balls, before - 2 + told(said, "caught").length + told(said, "landed")[0].extra);
    const bounced = field([{ x: 300, y: 400 }, { x: 300, y: 300, kind: "dear" }, spam(90, 600)]);
    bounced.fire(0); bounced.shot.touched = true;
    assert.equal(told(bounced.step(.6), "alarm")[0].lost, 0);
  },
  rocks_springs_and_fire() {
    const rock = field([{ x: 300, y: 400, half: 40, kind: "rock" }, spam(90, 600)]), spring = field([{ x: 300, y: 400, kind: "spring" }, spam(90, 600)]);
    assert.ok(told(shoot(rock), "rock").length && !rock.pegs[0].hit && told(shoot(spring), "spring").length && !spring.pegs[0].hit);
    const direct = field([{ x: 300, y: 500, half: 60, kind: "fire" }, spam(90, 600)]), later = field([{ x: 300, y: 500, half: 60, kind: "fire" }, { x: 300, y: 300, kind: "rock" }, { x: 330, y: 330 }, { x: 270, y: 330 }]);
    assert.ok(told(shoot(direct), "burnt").length === 1 && direct.missed === 0 && direct.burnt === 1, "direkt hinein: verkohlt, kein Fehlschuss");
    later.fire(0); later.shot.touched = true; later.flying[0].y = 440;
    assert.ok(told(later.step(.3), "singed").length === 1 && later.flying.length === 1, "abgeprallt: nur heiß");
  },
  blinking_lets_through() {
    const board = field([{ x: 300, y: 400, blink: [1, 1e6, 1.5] }, spam(90, 600)]);
    assert.equal(told(shoot(board), "hit").length, 0);
  },
  pipes_and_whirlpools() {
    const board = field([spam(90, 600)], { pipes: [[[300, 400], [500, 300]]] }), [pipe] = told(shoot(board), "pipe");
    assert.deepEqual([pipe.from, pipe.to], [[300, 400], [500, 300]]);
    const straight = field([]), drawn = field([], { magnets: [[420, 400, 200, 1500]] }), at = board => { board.fire(0); board.step(.8); return board.flying[0]?.x ?? 300; };
    assert.ok(at(drawn) > at(straight) + 5);
  },
  /** Wie stark ein Zauber wirkt, entscheidet das Minispiel */
  spells() {
    const caught = strength => { const board = field([{ x: 300, y: 400, kind: "spell" }, ...Array.from({ length: 12 }, (_, i) => ({ x: 300 + (i % 2 ? 1 : -1) * (45 + i * 9), y: 420 })), spam(40, 650)], { spell: "EXPUNGE" }); shoot(board); assert.equal(board.waiting.spell, "EXPUNGE"); board.release(strength); return count(board, one => one.hit); };
    assert.ok(caught(0) < caught(1) && caught(1) < caught(2));
    const cast = (spell, strength) => { const board = field([{ x: 300, y: 400, kind: "spell" }, spam(420, 500, { mask: true })], { spell }); shoot(board); const at = [board.time]; board.step(.5); assert.equal(board.time, at[0]); board.release(strength); return board; };
    assert.deepEqual([0, 1, 2].map(strength => cast("COPY", strength).flying.length), [2, 3, 4]);
    assert.deepEqual([0, 1, 2].map(strength => cast("SEARCH", strength).guide), [2, 3, 5]);
    assert.ok(!cast("SEARCH", 0).pegs[1].mask);
    assert.deepEqual([0, 1, 2].map(strength => cast("MOVE", strength).again), [1, 1, 2]);
    const lifted = strength => { const board = cast("MOVE", strength), said = []; board.tin = () => -900; for (let i = 0; i < 900 && !told(said, "again").length; i++) said.push(...board.step(.02)); return told(said, "again")[0].y; };
    assert.ok(lifted(0) > HIGH / 2 && lifted(1) < 20 && lifted(2) < 20);   // schwach: nur halb hoch
    assert.ok(cast("FETCH", 0).shot.pull < cast("FETCH", 2).shot.pull);
  },
  /** Bei bestellten Sorten, Dreiern und Kalorien geht das Futter nicht aus */
  goals_refill() {
    for (const k of [7, 8, 13]) {
      const board = new Board(k, { seed: 2 }), { spam: many } = board.plan;
      board.auto = 0;
      for (const angle of [.2, -.5, .9]) { if (board.state !== "aim") break; shoot(board, angle); board.clear(); if (board.state === "aim") assert.ok(count(board, one => one.kind === "spam") >= Math.floor(many * .55), `Brett ${k}`); }
    }
    const spread = field([{ x: 300, y: 400 }, { x: 200, y: 400 }, spam(20, 160, { lock: 9 })], { spread: true, sorts: [2] });
    shoot(spread); spread.clear();
    assert.equal(count(spread, one => one.kind === "spam" && one.x > 0), 2);
  },
  /** Der erste Schuss ganz daneben kommt zurück, weitere nie. Direkt gefangen ist nicht daneben */
  misses_come_back_once() {
    const board = field([spam(20, 700, { lock: 9 })]), balls = [];
    for (let i = 0; i < 3; i++) { board.balls = 5; const said = shoot(board, 1.2); board.clear(); balls.push(board.balls - told(said, "caught").length); }
    assert.ok(balls[0] === 5 && balls.slice(1).every(n => n === 4) || board.missed < 3, JSON.stringify(balls));
    assert.equal(field([]).missed, 0);
  },
  /** Kalorien fürs Können: Spam zuerst treffen, viel Spam mit einem Klops */
  skill_pays() {
    const board = field([spam(300, 400)], {}), said = shoot(board);
    assert.equal(told(said, "bull").length, 1);
    const land = many => { const one = field([spam(20, 700)]); one.state = "fly"; one.shot = { hits: [], sorts: { 1: many }, triples: 0, sum: 0, spam: many, caught: 0, done: true }; one.landed(); return told(one.events, "landed")[0]; };
    assert.deepEqual([2, 3, 6, 10].map(many => [land(many).bonus, land(many).extra]), [[0, 0], [150, 0], [600, 1], [1200, 2]]);
    assert.equal(Math.max(...Array.from({ length: 101 }, (_, i) => Object.defineProperty(new Board(1), "share", { value: i / 100 }).gain)), 3);
  },
  /** Je Schuss ein Minispiel: Der zweite Zauber wirkt gleich so stark wie der erste */
  one_minigame_per_shot() {
    const board = field([{ x: 300, y: 400, kind: "spell" }, { x: 500, y: 600, kind: "spell" }, spam(90, 600)], { spell: "MOVE" });
    shoot(board); board.release(2);
    board.hit(board.pegs[1], board.flying[0]);
    assert.ok(!board.waiting && board.again === 4);
  },
  /** Ein Knall sprengt Schlösser mit */
  bangs_open_locks() {
    const board = field([spam(300, 400), spam(330, 440, { lock: 2, sort: 2 }), spam(90, 600)]);
    board.fire(0); board.burst(board.pegs[0], 98);
    assert.ok(board.pegs[1].hit && !board.pegs[1].lock);
  },
  special_goals() {
    const goals = Array.from({ length: LAST }, (_, i) => { const { need, triples, titles, points, boss } = plan(i + 1); return need ? "need" : triples ? "triples" : titles ? "titles" : points ? "points" : boss ? "boss" : "all"; });
    assert.ok(!/(all,){4}/.test(goals.join() + ","), "nie mehr als drei gleiche hintereinander");
    assert.ok(goals.filter(goal => goal !== "all").length >= LAST / 3);
    for (const k of ALL) { const { fog, masks } = plan(k); assert.ok(!fog || !masks, named(k)); }
  },
  /** Betreffzeilen als Ziel: Jede zählt einmal, und solange eine neue passt, kommt keine doppelte */
  subject_lines() {
    const drop = (board, sorts) => { const spam = Object.values(sorts).reduce((a, b) => a + b, 0); board.state = "fly"; board.shot = { hits: board.pegs.filter(one => one.kind === "spam" && !one.gone).slice(0, spam), sorts, triples: 0, sum: 10, spam, caught: 0, done: true }; board.landed(); const [{ found, again }] = told(board.events, "landed"); board.clear(); return [found, again, board.left[0]]; };
    const board = new Board(16, { change: { wish: -1 } }), title = needs => CLASSICS.findIndex(one => JSON.stringify(one) === JSON.stringify(needs));
    assert.deepEqual(board.left, [4]);
    assert.deepEqual(drop(board, { 3: 1 }), [-1, false, 4]);   // eine Mail allein ist noch keine Masche
    assert.deepEqual(drop(board, { 1: 1, 3: 1, 5: 1 }), [title({ 1: 1, 3: 1, 5: 1 }), false, 3]);
    assert.deepEqual(drop(board, { 1: 1, 3: 1, 5: 1 }).slice(1), [false, 2]);   // dieselben drei: Es gibt auch kleinere Lügen
    assert.deepEqual(drop(board, { 1: 3 }), [title({ 1: 3 }), false, 1]);
    assert.deepEqual(drop(board, { 1: 3 }), [title({ 1: 3 }), true, 1]);
    assert.ok(count(board, one => one.kind === "spam" && !one.gone) > 5, "Es kommt etwas nach");
    const twin = board.twin(); twin.titles.add(99); assert.ok(!board.titles.has(99));
    drop(board, { 3: 3 });
    assert.equal(board.state, "won");
    assert.equal(classic({ 1: 1, 3: 1, 5: 1 }), title({ 1: 1, 3: 1, 5: 1 }));
    for (const k of ALL) { const { titles, sorts } = plan(k); if (titles) assert.ok(CLASSICS.filter(({ many, ...needs }) => !many && Object.keys(needs).every(sort => sorts.includes(+sort))).length > titles + 1, named(k)); }
  },
  /** Die Ware „Extraklops", und was der echte Filter mitten in der Runde nachliefert */
  extra_balls_from_outside() {
    for (const k of [1, 24, 40]) assert.equal(new Board(k, { extra: 1 }).balls, plan(k).balls + 1);
    const board = new Board(40), { balls } = board;
    assert.deepEqual([2, 0, 5, 1].map(n => board.feed(n)), [2, 0, 1, 0]);
    assert.equal(board.balls, balls + 3);
    const over = new Board(1); over.fever = true;
    assert.equal(over.feed(2) + Object.assign(new Board(1), { state: "lost" }).feed(2), 0);
  },
  /** Heißt das Ziel „aller Spam“, muss niemand die letzten zwei einzeln jagen */
  the_last_two_surrender() {
    const board = field([spam(300, 400), spam(60, 700)]);
    assert.deepEqual([board.left, field([]).left], [[2], [0]]);
    assert.ok(!told(shoot(board), "fever").length && board.left[0] === 1);
    const easy = field([spam(300, 400)]);
    assert.ok(told(shoot(easy), "fever").length === 1 && easy.pegs.filter(one => !one.hit).length === YIELD);
    const rich = field([spam(300, 400)]), paid = told(shoot(rich), "ransom"); assert.deepEqual([paid.length, paid[0].worth], [YIELD, 100]);
    const { spam: many } = plan(9);
    assert.deepEqual([new Board(9).left, new Board(9).share], [[many - YIELD], 1]);
  },
  /** Was gesucht wird, liegt von Anfang an oft genug da, auch wenn andere Sorten bestellt sind */
  wishes_can_come_true() {
    for (let k = WISH; k < 100; k++) for (const seed of [1, 2, 3]) {
      const board = new Board(k, { seed }), { many, ...wish } = CLASSICS[board.plan.wish] || {};
      for (const [sort, n] of Object.entries(wish)) assert.ok(count(board, one => one.kind === "spam" && one.sort === +sort) >= n, `${named(k)}: Sorte ${sort}`);
    }
    // Und fehlt sie zwischendurch, kommt sie wieder
    const board = new Board(23), [sort] = Object.keys(CLASSICS[board.plan.wish]).map(Number);
    for (const one of board.pegs) if (one.sort === sort) one.gone = true;
    assert.ok(!board.plan.need[sort] && Array.from({ length: 60 }, () => board.wanted()).includes(sort));
    board.wished = true;
    assert.ok(!Array.from({ length: 60 }, () => board.wanted()).includes(sort));
  },
  every_spell_gets_its_turn() {
    const seen = {};
    for (let k = SINCE.FETCH; k <= LAST; k++) { const { spell } = plan(k); assert.notEqual(spell, plan(k - 1).spell, named(k)); seen[spell] = (seen[spell] || 0) + 1; }
    assert.ok(Object.keys(SINCE).every(name => seen[name] >= 2), JSON.stringify(seen));
  },
  /** Im Sülzfieber fragt niemand mehr nach einem Minispiel, und wer erst bei der Abrechnung gewinnt, bekommt trotzdem seine Dose */
  nothing_interrupts_the_feast() {
    const board = field([spam(300, 400), { x: 300, y: 500, kind: "spell" }], { spell: "COPY" });
    board.fire(0);
    board.hit(board.pegs[0], board.flying[0]);
    board.hit(board.pegs[1], board.flying[0]);
    assert.ok(board.fever && !board.waiting && board.flying.length === 3);
    const boss = new Board(12);
    Object.assign(boss.boss, { hp: 10, x: 300 });
    boss.auto = 1;
    boss.fire(1.5);
    boss.flying = [];
    boss.shot.sum = 50; boss.shot.hits = [{ kind: "mail" }];
    boss.landed();
    assert.ok(boss.fever && boss.score >= SLOTS[2] && told(boss.events, "slot").length === 1);
  },
  /** Die Beipackzettel kreisen in der Vorschau um denselben Punkt wie im Ernst */
  the_preview_knows_the_shield() {
    const board = new Board(36, { seed: 3 });
    board.boss.acts = 1;
    board.shots = 3;
    board.answer();
    for (let i = 0; i < 40; i++) {
      board.step(.37);
      const twin = board.twin({ dry: true });
      for (let n = 0; n < 240; n++) twin.move(1 / 300);
      const page = twin.pegs.find(one => one.page), far = Math.hypot(page.x - twin.boss.x, page.y - twin.boss.y);
      assert.ok(Math.abs(far - 98) < 1.5, String(far));
    }
  },
  winning_and_losing() {
    const board = field([spam(300, 400)]), said = shoot(board);
    assert.equal(told(said, "fever").length, 1);
    assert.ok(told(said, "slot").every(({ worth }) => SLOTS.includes(worth)));
    const { score } = board, { balls } = board;
    assert.equal(board.clear(), "won");
    assert.ok(board.score > score && balls > 0, "übrige Klopse zählen");
    const lost = field([spam(20, 700, { lock: 9 })]);
    while (lost.state === "aim") { shoot(lost, 1.2); lost.clear(); }
    assert.ok(lost.state === "lost" && !lost.fire(0));
    lost.more(3);
    assert.ok(lost.state === "aim" && lost.balls === 3 && lost.fire(0));
  },
  bosses_fight_back() {
    for (const k of BOSSES) {
      const board = new Board(k, { seed: 4 }), { full } = board.boss, { every, acts } = board.plan.boss, seen = [];
      board.boss.hp = board.boss.full = 1e6;
      for (let i = 0; i < every * acts.length; i++) {
        board.balls = 9; board.auto = 0;
        const { hp } = board.boss, { score } = board;
        shoot(board, (i % 5 - 2) * .3);
        assert.equal(hp - board.boss.hp, board.score - score, "Jede Kalorie tut ihm weh");
        board.clear();
        for (const { what } of told(board.events, "act")) {
          seen.push(what);
          if (what === "shield") assert.equal(count(board, one => one.page), 8);
          if (what === "chain") assert.ok(count(board, one => one.lock) > 0);
          assert.equal(board.boss.away, what === "away");
        }
      }
      assert.deepEqual(seen, acts, `Brett ${k}`);
      board.auto = null; board.boss.away = false; board.boss.full = full; board.boss.hp = 1; board.balls = 1; board.state = "aim";
      board.fire(0); board.earn(5);
      assert.ok(board.waiting.boss && !board.fever);
      board.beaten(0);
      assert.ok(board.boss.hp === Math.round(full * .05) && board.balls >= 1 && !board.fever, "steht wieder auf");
      board.earn(full); board.beaten(1);
      assert.ok(board.fever && !board.waiting);
    }
    const away = new Board(12); away.pegs = []; away.boss.away = true;
    assert.equal(told(shoot(away), "hurt").length, 0);
    const here = new Board(24); here.pegs = [];
    assert.ok(told(shoot(here, here.aim(here.boss.x, here.boss.y - BODY - BALL)), "hurt").length > 0);
  },
  /** Was ein Klops spät im Flug berührt hat, wirkt beim nächsten Klops trotzdem sofort */
  touches_do_not_outlive_the_shot() {
    const late = (board, touch) => { board.fire(0); board.shot.time = 6; board.shot.touched = true; board.flying = [board.ball(300, 300, 0, 0)]; touch(board.flying[0]); Object.assign(board, { state: "aim", flying: [], events: [], balls: 5 }); board.step(.5); };
    const boss = new Board(24); boss.pegs = [];
    late(boss, ball => boss.strike(ball));
    assert.ok(told(shoot(boss), "hurt").length, "Endgegner");
    const fire = field([{ x: 300, y: 500, half: 60, kind: "fire" }, spam(90, 600)]);
    late(fire, ball => fire.hit(fire.pegs[0], ball));
    assert.equal(told(shoot(fire), "burnt").length, 1, "Firewall");
    const lock = field([spam(300, 400, { lock: 2 }), spam(20, 700, { lock: 9 })]);
    late(lock, ball => lock.hit(lock.pegs[0], ball));
    assert.equal(told(shoot(lock), "clank")[0]?.left, 0, "zweites Schloss");
    for (const kind of ["rock", "spring"]) { const one = field([{ x: 300, y: 400, kind }, spam(90, 600)]); late(one, ball => one.hit(one.pegs[0], ball)); assert.ok(told(shoot(one), kind).length, kind); }
  },
  /** Wer beim letzten Schlag patzt, bekommt es genau einmal wieder mit ihm zu tun */
  bosses_rise_once() {
    for (const k of BOSSES) {
      const board = new Board(k);
      board.fire(0); board.earn(1e6); board.beaten(0);
      assert.ok(board.boss.risen && board.boss.hp && !board.fever, named(k));
      board.earn(1e6); board.beaten(0);
      assert.ok(board.fever && !board.waiting && !board.boss.hp, `${named(k)}: bleibt liegen`);
    }
  },
  /** Zauber und letzter Schlag im selben Augenblick: Der Zauber wirkt, gefragt wird nach dem Schlag */
  spell_meets_last_blow() {
    const board = new Board(24, { change: { spell: "SEARCH" } }), one = board.pegs.find(peg => peg.kind === "spell");
    board.fire(0); board.cast(one, board.flying[0]); board.earn(1e6);
    assert.ok(board.waiting.boss && board.guide === 3);
    board.beaten(1);
    assert.ok(board.fever && !board.waiting);
    const other = new Board(24, { change: { spell: "SEARCH" } });
    other.fire(0); other.earn(1e6); other.cast(one, other.flying[0]);
    assert.ok(other.waiting.boss && other.guide === 3);
  },
  /** Die Beipackzettel kreisen, ohne einen Stift zu streifen oder einen Klops einzuklemmen */
  leaflets_keep_clear() {
    for (const k of BOSSES.filter(one => plan(one).boss.acts.includes("shield"))) {
      const board = new Board(k);
      Object.assign(board, { shots: board.plan.boss.every }); board.boss.acts = board.plan.boss.acts.indexOf("shield"); board.answer();
      const pages = board.pegs.filter(one => one.page), rest = board.pegs.filter(one => !one.page);
      assert.equal(pages.length, 8);
      for (let time = 0; time < 30; time += .1) {
        board.move(.1);
        for (const a of pages) for (const side of [-1, 0, 1]) for (const b of rest) { const gap = Math.hypot(a.x + Math.cos(a.turn) * a.half * side - b.x, a.y + Math.sin(a.turn) * a.half * side - b.y) - THICK - PEG; assert.ok(gap > BALL * 2, `${named(k)}: ${gap.toFixed(1)} bei ${Math.round(b.x)}/${Math.round(b.y)}`); }
      }
    }
  },
  /** Ein gesprengtes Schloss zählt als Treffer, dann leitet sich kein Newsletter weiter */
  locks_stop_newsletters() {
    const board = field([spam(300, 400, { lock: 9 }), { x: 60, y: 200 }, { x: 540, y: 200 }], { spread: true, sorts: [2] });
    assert.ok(told(shoot(board), "clank").length);
    board.clear();
    assert.equal(count(board, one => one.kind === "spam" && one.x > 0), 1);
  },
  /** MOVE stellt die Uhr zurück, nach der jeder Klops verschwinden muss. Verschwindet er in der Luft, wird das gemeldet */
  move_starts_over() {
    const board = field([spam(20, 700, { lock: 9 })]);
    board.fire(0); board.again = 1; board.shot.time = 13.9;
    Object.assign(board.flying[0], { x: 300, y: HIGH + 14, vy: 50, vx: 0 }); board.tin = () => 80;
    const said = board.step(.9);
    assert.ok(told(said, "again").length === 1 && !told(said, "out").length && board.flying.length === 1);
    board.shot.time += 14; Object.assign(board.flying[0], { x: 300, y: 200, vy: 0, rest: 1 });
    assert.ok(told(board.step(.02), "out")[0].air);
    const plain = field([spam(20, 700, { lock: 9 })]); plain.tin = () => 80;
    assert.ok(told(shoot(plain), "out").every(one => !one.air));
  },
  /** Allein die Kalorien zählen, übrige Klopse sind darin schon verrechnet */
  stars() {
    const at = (k, score, balls) => Object.assign(new Board(k), { state: "won", score, balls }).stars, [two, three] = bars(13);
    assert.deepEqual([at(1, 0, 0), at(13, two - 1, 9), at(13, two, 0), at(13, three - 1, 9), at(13, three, 0), new Board(1).stars], [1, 1, 2, 2, 3, 0]);
  },
  help_helps() {
    for (const k of [5, 15, 24]) {
      const boards = [0, 1, 2, 3, 4].map(help => new Board(k, { help }));
      for (let i = 1; i < 5; i++) assert.ok(boards[i].balls >= boards[i - 1].balls && boards[i].wide > boards[i - 1].wide && boards[i].left[0] <= boards[i - 1].left[0]);
      assert.deepEqual(boards.map(one => one.balls - boards[0].balls), [0, 1, 2, 3, 4]);
      assert.ok(boards.every(one => one.spare === Math.min(9, boards[0].balls)), "Trostklopse zählen nicht als gespart");
    }
  },
  /** Der Rülpser hebt alles, was fliegt, kostet einen, und nur ein Dreier je Klops bringt Nachschub */
  burps() {
    assert.deepEqual([1, BURP - 1, BURP, 40].map(k => new Board(k).burps), [0, 0, 1, 1]);
    const board = new Board(BURP);
    assert.ok(!board.burp(300) && board.burps === 1);   // es fliegt nichts
    board.fire(.4);
    for (let i = 0; i < 40; i++) board.step(.01);
    const [ball] = board.flying, { y } = ball;
    assert.ok(ball.vy > 0 && board.burp(0));
    assert.ok(ball.vy < 0 && ball.vx < .4 * 640 && board.burps === 0 && !board.burp(0));
    assert.deepEqual(board.events.map(({ kind }) => kind).filter(kind => kind === "burp"), ["burp"]);
    for (let i = 0; i < 12; i++) board.step(.01);
    assert.ok(ball.y < y);
    const full = new Board(BURP), bad = full.pegs.filter(({ kind }) => kind === "mail").slice(0, 24);
    for (const one of bad) full.spoil(one, 1);
    for (let n = 0; n < 6; n++) { full.state = "aim"; full.balls = 9; full.fire(0); for (const one of bad.slice(n * 3, n * 3 + 3)) if (!one.hit) full.hit(one, null); }
    assert.equal(full.burps, FULL);
    const once = new Board(BURP), six = once.pegs.filter(({ kind }) => kind === "mail").slice(0, 6);
    for (const one of six) once.spoil(one, 1);
    once.fire(0);
    for (const one of six) if (!one.hit) once.hit(one, null);
    assert.equal(once.burps, 2);
  },
  endless_gets_harder() {
    let before = plan(LAST + 1);
    for (let k = LAST + 2; k < 200; k++) { const now = plan(k); assert.ok(now.pace > before.pace && now.balls >= 4 && now.balls <= 11 && !now.boss); before = now; }
    assert.ok(before.locks >= 10 && before.balls < plan(LAST + 1).balls);
    for (let k = LAST + 1; k < 200; k++) {   // was auf der Karte steht, liegt auch auf dem Brett
      const { need, triples, titles, points, spam: many, locks, dears, quit } = plan(k), board = new Board(k, { seed: k }), has = kind => count(board, one => one.kind === kind);
      assert.deepEqual([has("spam"), count(board, one => one.lock), has("dear"), has("quit"), has("spell")], [many, locks, dears, quit ? 1 : 0, need || triples || titles || points ? 1 : 2], named(k));
    }
    assert.ok(brief(80).how && bars(80)[1] > 0);
  },
  classics() {
    assert.equal(TITLES.length, CLASSICS.length);
    assert.deepEqual(album().map(([i]) => i), CLASSICS.flatMap((goal, i) => goal.many || Object.values(goal).reduce((a, b) => a + b, 0) > 2 ? [i] : []));   // Zweierlei passiert von allein
    assert.deepEqual([...new Set(ALL.map(k => plan(k).wish))].sort((a, b) => a - b), [-1, ...album().map(([i]) => i).slice(0, -1)]);   // jede wird irgendwo gesucht, nur Bingo nicht
    for (const k of [...ALL, 37, 50]) {
      const { wish, sorts } = plan(k), goal = CLASSICS[wish];
      assert.equal(Boolean(goal), k >= WISH, named(k));
      if (goal) assert.ok(Object.keys(goal).every(sort => sorts.includes(+sort)) && album().some(([i]) => i === wish), named(k));
    }
    const board = field([], { wish: 10 }), before = board.balls;
    for (let i = 0; i < 2; i++) { board.state = "fly"; board.shot = { hits: [], sorts: { 1: 3 }, triples: 0, sum: 0, spam: 3, caught: 0, done: true }; board.landed(); }
    assert.ok(board.wished && board.balls === before + 1, "nur einmal belohnt");
    assert.equal(new Set(TITLES).size, TITLES.length);
    const index = goal => CLASSICS.findIndex(one => JSON.stringify(one) === JSON.stringify(goal));
    assert.equal(classic({ 2: 1, 5: 1 }), index({ 2: 1, 5: 1 }));
    assert.equal(classic({ 1: 3 }), index({ 1: 3 }));
    assert.equal(classic({}), -1);
    assert.equal(classic({ 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 }), CLASSICS.length - 1);
  },
  /** Die Firewall ist kein Fehlschuss, und auf der Karte einer Bestellung steht nur, was zählt */
  /** Was weg muss, steht als Bild auf der Karte, und auf dem Brett leuchtet genau das, bevor jemand zielt */
  shows_what_to_hit() {
    for (const k of ALL) {
      const one = plan(k), [[, shapes]] = brief(k).aims;
      if (!one.boss && !one.points && !one.titles) assert.ok(shapes.length && shapes.every(sign => Array.isArray(sign[0]) && typeof sign[0][0] === "string"), named(k));
      if (!special(one)) assert.equal(shapes.length, new Board(k, { seed: 4 }).pegs.reduce((all, { sort }) => sort ? all.add(sort) : all, new Set()).size, named(k));
    }
    const wanted = (plan, peg) => Round.prototype.wanted.call({ board: { plan } }, { kind: "spam", sort: 2, mask: false, ...peg });
    assert.deepEqual([wanted({}, {}), wanted({}, { kind: "mail" }), wanted({}, { mask: true }), wanted({ need: { 2: 8 } }, {}), wanted({ need: { 5: 8 } }, {})], [true, false, false, true, false]);
    const view = { board: { state: "aim", shots: 0 }, clock: 1, still: 0, point: 0, down: true, calm: true }, point = more => { Object.assign(view, more); Round.prototype.pointing.call(view, .1); return view.point; };
    assert.deepEqual([point({}), point({ clock: 3 }), point({ down: false, still: 2 }), point({ still: 0 })], [1, 0, 1, 0]);   // zu Beginn immer, dann nur, solange niemand zielt
    view.board.shots = 3;
    assert.deepEqual([point({ still: 3 }), point({ still: 7 })], [0, 1]);
    view.board.state = "fly"; assert.equal(point({ still: 9 }), 0);
  },
  says_what_went_wrong() {
    const why = more => Round.prototype.why.call({ board: { missed: 0, burnt: 0, best: 5, left: [4], pegs: [], plan: {}, ...more } });
    assert.match(why({ burnt: 4, missed: 2 }), /^4 Klopse sind in der Firewall verkohlt/); assert.match(why({ burnt: 1, missed: 2 }), /^2 Klopse gingen ganz daneben/);
    for (const k of ALL) assert.ok(!plan(k).need || !brief(k).wish.length, named(k));
  },
  briefs() {
    for (const k of [...ALL, 37]) {
      const { how, count: balls, label, per, aims, fresh } = brief(k), one = plan(k);
      assert.ok(how.length > 20 && balls === one.balls && label === "Klopse" && per === 2, named(k));
      assert.ok(aims.length && aims.every(([name, shapes, n]) => name && Array.isArray(shapes) && Array.isArray(shapes[0]) && n > 0), named(k));
      assert.ok([fresh].flat().every(one => one === undefined || one.startsWith("Neu: ")) && [fresh].flat().length === (k === BURP ? 2 : 1), named(k));
    }
  },
  /** Ein schlichter Testspieler, der auf irgendeinen Spam zielt, soll am Anfang gewinnen können und am Ende nicht immer */
  fair() {
    const wins = (k, games) => { let won = 0; for (let seed = 1; seed <= games; seed++) { const board = new Board(k, { seed }); board.auto = 1; while (board.state === "aim") { const list = board.pegs.filter(one => one.kind === "spam" && !one.gone), one = list[Math.floor(board.random() * list.length)]; shoot(board, board.aim(one.x, one.y)); board.clear(); } won += board.state === "won"; } return won / games; };
    assert.ok(wins(1, 12) > .6, "Brett 1");
    assert.ok(wins(35, 12) < .95, "Brett 35");
  },
  clean_code() {
    for (const file of ["cannon.js", "cannon-view.js"]) {
      const text = readFileSync(new URL(`../spamdizzle/static/${file}`, import.meta.url), "utf8");
      for (const word of ["innerHTML", "insertAdjacentHTML", "eval(", "localStorage", "http:", "https:", "TODO"]) assert.ok(!text.includes(word), `${file}: ${word}`);
      assert.ok(!/t\(`|t\([a-z]/.test(text.replace(/\b[\w.]+t\(/g, "")), `${file}: t() mit etwas anderem als einem Text`);
    }
    assert.ok(!/Math\.random|document|window/.test(readFileSync(new URL("../spamdizzle/static/cannon.js", import.meta.url), "utf8")));
  },
};
for (const [name, test] of Object.entries(tests)) {
  try { test(); } catch (error) { console.log(`${name}: ${error.stack}`); process.exitCode = 1; }
}
