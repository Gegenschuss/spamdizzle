// Die Regeln von Dosenrausch: node tests/test_match.mjs. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";

const { CELLS, KINDS, Match, SIZE, SPELLS, dice, level, near } = await import("../spamdizzle/static/match.js");

/** Ein Spielfeld aus Text: 0 bis 5 sind Teile, S eine Spammail, k ein Kettenbrief. Der Rest ist so gefüllt, dass nichts zusammenpasst. */
function field(...lines) {
  const match = new Match(level(1), dice(1));
  const text = [...lines, ...Array(SIZE - lines.length).fill("")].map(line => line.padEnd(SIZE, ".")).join("");
  match.cells = [...text].map((one, at) => ({ id: at + 1, kind: one === "S" ? -1 : /\d/.test(one) ? +one : one === "k" ? 5 : 10 + (at % SIZE + Math.floor(at / SIZE) * 3) % 7, power: "", locked: one === "k", spam: one === "S" }));
  return match;
}
const cleared = steps => steps.filter(({ what }) => what === "clear");
const tests = {
  levels() {
    for (let n = 1; n <= 500; n++) {
      const goal = level(n), match = new Match(goal, dice(n));
      assert.ok(goal.moves >= 20 && (goal.eat.length || goal.spam || goal.aspic || goal.locks || goal.boss), `Level ${n}`);
      assert.equal(new Set(goal.eat.map(([kind]) => kind)).size, goal.eat.length);
      assert.ok(goal.eat.every(([kind, many]) => kind < goal.kinds && many > 0 && Number.isInteger(many)));
      assert.ok(match.possible().length && !match.groups().length && !match.won, `Level ${n}`);
      const left = match.left();
      assert.deepEqual([left.locks, left.spam], [goal.locks, goal.spam], `Level ${n}`);
      assert.ok(left.aspic >= goal.aspic);
    }
  },
  three_in_a_row() {
    const match = field("001", "..0");
    const [swap, clear, fall] = match.swap(2, 10);
    assert.deepEqual([swap.what, clear.what, fall.what], ["swap", "clear", "fall"]);
    assert.deepEqual([clear.gone.map(({ at }) => at).sort(), clear.made, clear.points], [[0, 1, 2], [], 60]);
    assert.deepEqual([match.moves, match.eaten[0] >= 3], [19, true]);
  },
  nothing_fits() {
    const match = field("01"), before = JSON.stringify(match.cells);
    assert.deepEqual(match.swap(0, 1), [{ what: "refuse", a: 0, b: 1, locked: false }]);
    assert.deepEqual([match.swap(0, 2), match.swap(7, 8)], [[], []]);   // nicht nebeneinander, auch nicht über den Rand hinweg
    assert.deepEqual([JSON.stringify(match.cells), match.moves], [before, 20]);
  },
  longer_rows_leave_something() {
    for (const [lines, a, b, power, kind, many] of [
      [["0010", "..0"], 2, 10, "col", 0, 4],                     // vier nebeneinander: räumt später die Spalte
      [["0", "0", "10", "0"], 16, 17, "row", 0, 4],              // vier übereinander: die Zeile
      [["00100", "..0"], 2, 10, "all", -1, 5],                   // fünf: alle einer Sorte
    ]) {
      const [clear] = cleared(field(...lines).swap(a, b));
      assert.deepEqual([clear.made.map(({ at, power, kind }) => [at, power, kind]), clear.gone.length], [[[a, power, kind]], many], lines.join("/"));
    }
  },
  the_game_cheats_both_ways() {
    // Wer vorn liegt, bekommt es schwerer, wer zurückliegt, leichter, und nach jedem Fehlversuch hilft das Spiel etwas mehr
    const at = (turns, eaten, patience = 0) => { const match = new Match(level(1), dice(1), patience); match.turns = turns; match.moves = 20 - turns; for (const [kind] of match.goal.eat) match.eaten[kind] = eaten; match.steer(); return match.luck; };
    assert.equal(at(0, 0), 0);
    assert.ok(at(10, 2) > .5 && at(10, 13) < -.5 && Math.abs(at(10, 7)) < .15, "Kurve");
    assert.ok(at(2, 0) < at(6, 0) && at(6, 0) < at(12, 0), "wächst");
    assert.ok(at(5, 4, 3) - at(5, 4) > .4, "Geduld");
    assert.deepEqual([at(19, 1), at(18, 13), at(2, 15)], [1, 1, -.8]);   // hoffnungslos zurück, fast geschafft, uneinholbar vorn
    for (let n = 1; n < 40; n++) assert.ok(Math.abs(new Match(level(n), dice(n)).luck) < 1e-9, `Level ${n} fängt neutral an`);
    const promise = luck => {
      let sum = 0;
      for (let game = 0; game < 40; game++) {
        const match = new Match(level(4), dice(game));
        match.luck = luck;
        const step = match.clear([...match.cells.keys()].slice(0, 24).filter(i => !match.cells[i].spam && !match.cells[i].power), 1) && match.fall();
        sum += match.promise(step.fresh);
      }
      return sum / 40;
    };
    const [bad, plain, good] = [-.8, 0, 1].map(promise);
    assert.ok(bad < plain * .8 && good > plain * 1.3, `Nachschub: ${bad} ${plain} ${good}`);
  },
  corners_become_bombs() {
    const match = field(".0", ".0", "0100", ".0");   // oben zwei, rechts zwei, und die Null von unten schließt die Ecke
    const [bend] = cleared(match.swap(17, 25));
    assert.deepEqual([bend.made.map(({ at, power, kind }) => [at, power, kind]), bend.gone.length], [[[17, "bomb", 0]], 6]);
  },
  powers_take_others_along() {
    for (const [power, many] of [["row", 8], ["col", 12], ["bomb", 7]]) {
      const match = field("00100", "..0");
      match.cells[0].power = power;
      const [clear] = cleared(match.swap(2, 10));
      assert.equal(clear.gone.length, many, power);
      assert.deepEqual(clear.shots.map(({ power, at }) => [power, at]), [[power, 0]]);
    }
  },
  two_powers_at_once() {
    for (const [one, two, least] of [["row", "col", 15], ["row", "row", 15], ["bomb", "bomb", 15], ["bomb", "col", 30], ["all", "all", CELLS]]) {
      const match = field();
      match.cells[27].power = one;
      match.cells[28].power = two;
      for (const at of [27, 28]) if (match.cells[at].power === "all") match.cells[at].kind = -1;
      const [clear] = cleared(match.swap(27, 28));
      assert.ok(clear.gone.length >= least, `${one} und ${two}: ${clear.gone.length}`);
      assert.equal(match.moves, 19);
    }
    const match = field("0.0.0.0.", "........", "...0");
    match.cells[63] = { ...match.cells[63], kind: -1, power: "all" };
    match.cells[62].kind = 0;
    const [clear] = cleared(match.swap(63, 62));
    assert.equal(clear.gone.filter(({ kind }) => kind === 0).length, 6);
    const armed = field("0.0.0.0.");
    armed.cells[63] = { ...armed.cells[63], kind: -1, power: "all" };
    armed.cells[62] = { ...armed.cells[62], kind: 0, power: "bomb" };
    const steps = armed.swap(63, 62);
    assert.deepEqual([steps[1].what, steps[1].made.length, steps[1].made.every(({ power }) => power === "bomb")], ["made", 4, true]);
    assert.ok(cleared(steps)[0].gone.length >= 14);
  },
  chain_letters_and_spam() {
    const match = field("0010", "k.0S", "S");
    assert.deepEqual(match.swap(8, 9), [{ what: "refuse", a: 8, b: 9, locked: true }]);
    assert.deepEqual(match.swap(16, 17), [{ what: "refuse", a: 16, b: 17, locked: true }]);
    const steps = match.swap(2, 10), [clear] = cleared(steps);
    assert.deepEqual([clear.opened, match.mails], [[8], 1]);   // beide lagen daneben, die zweite Mail nicht
    assert.equal(steps.some(({ what }) => what === "forward"), false);
    const other = field("0010", "..0", "", "", "", "S");
    const forward = other.swap(2, 10).find(({ what }) => what === "forward");
    assert.ok(forward && near(forward.from, forward.at) && other.count("spam") === 2);   // keine gefressen: Sie leitet sich weiter
  },
  spells() {
    for (const [spell, least] of [["expunge", 13], ["move", 8], ["search", 5]]) {
      const match = field("", "", "", "0.0..0.0", "...0");
      const [clear] = cleared(match.cast(spell, 27));
      assert.ok(clear.gone.length >= least, `${spell}: ${clear.gone.length}`);
      assert.equal(match.moves, 20);
    }
    for (const [spell, sizes] of Object.entries({ expunge: [5, 13, 25], move: [4, 8, 16] })) assert.deepEqual([0, 1, 2].map(strength => new Match(level(1), dice(3)).reach(spell, 27, strength).length), sizes);
    const three = [0, 1, 2].map(strength => new Match(level(1), dice(3)).reach("search", 27, strength).length);
    assert.ok(three[0] < three[1] && three[1] < three[2], three);
    assert.deepEqual([0, 1, 2].map(strength => new Match(level(3), dice(3)).cast("store", 0, strength)[0].made.length), [1, 3, 5]);
    assert.deepEqual([0, 1, 2].map(strength => new Match(level(3), dice(3)).cast("sort", 0, strength)[1]?.made.length), [undefined, 1, 3]);
    assert.deepEqual([0, 1, 2].map(strength => new Match(level(3), dice(3)).cast("idle", 0, strength)[0].more), [2, 5, 8]);
    const match = new Match(level(3), dice(3)), [{ made }] = match.cast("store");
    assert.deepEqual([made.length, match.count("power")], [3, 3]);
    match.cast("idle");
    assert.equal(match.moves, level(3).moves + 5);
    const ids = match.cells.map(({ id }) => id), [{ what }] = match.cast("sort");
    assert.equal(what, "shuffle");
    assert.notDeepEqual(match.cells.map(({ id }) => id), ids);
    assert.deepEqual(match.cells.map(({ id }) => id).sort((a, b) => a - b), ids.sort((a, b) => a - b));
  },
  the_boss_strikes_back() {
    const match = new Match(level(12), dice(4)), told = [];
    assert.ok(level(12).boss && level(24).boss > level(12).boss && !level(6).boss && !level(13).boss);
    for (let turn = 1; turn < 7 && !match.won; turn++) {
      const before = match.left().boss, steps = match.swap(...match.possible().at(-1)), hurt = cleared(steps).reduce((sum, step) => sum + step.hurt, 0), eaten = cleared(steps).flatMap(({ gone }) => gone).filter(({ spam }) => spam).length;
      assert.equal(match.left().boss, Math.max(0, before - hurt));
      assert.equal(hurt, cleared(steps).reduce((sum, { points }) => sum + points, 0) + eaten * 150);
      const attack = steps.find(({ what }) => what === "attack");
      assert.equal(Boolean(attack), turn % 3 === 0);
      if (attack) { told.push(attack.chains); assert.ok(attack.hit.every(({ at, id }) => match.cells[at].id === id && match.cells[at][attack.chains ? "locked" : "spam"])); }
    }
    assert.deepEqual(told, [false, true]);
    match.hurt = 1e6;
    assert.ok(match.won);
  },
  spam_never_fills_the_board() {
    for (const n of [2, 5, 6, 12, 24, 36]) {
      const goal = { ...level(n), moves: 300 }, endless = goal.boss ? { boss: 1e9 } : { spam: 1e6 }, match = new Match({ ...goal, ...endless }, dice(n));
      while (match.moves > 0) { match.swap(...match.possible().at(-1)); assert.ok(match.count("spam") + match.count("locked") < 30, `Level ${n}`); }   // der schlechteste Zug, jedes Mal
    }
  },
  any_game_stays_sound() {
    for (let game = 0; game < 240; game++) {
      const random = dice(game), n = 1 + game % 60, match = new Match(level(n), random), any = list => list[Math.floor(random() * list.length)];
      const check = what => {
        assert.ok(match.cells.length === CELLS && match.cells.every(Boolean), `${what}: Lücke`);
        assert.equal(new Set(match.cells.map(({ id }) => id)).size, CELLS, `${what}: doppelt`);
        assert.ok(match.cells.every(({ kind, power, spam }) => spam || power === "all" ? kind === -1 : kind >= 0 && kind < KINDS), `${what}: Sorte`);
        assert.ok(match.possible().length, `${what}: kein Zug mehr`);
        assert.equal(match.groups().length, 0, `${what}: da passt noch etwas`);
        assert.ok(match.aspic.every(one => one >= 0 && one < 3));
      };
      // Was gezeigt wird, muss genau auf dasselbe Feld hinauslaufen wie das, womit weitergerechnet wird
      const shown = match.cells.map(({ id }) => id);
      const follow = steps => {
        for (const step of steps) {
          if (step.what === "swap") [shown[step.a], shown[step.b]] = [shown[step.b], shown[step.a]];
          if (step.what === "clear") {
            for (const { at, id } of step.gone) { assert.equal(shown[at], id); shown[at] = null; }
            for (const { at, id } of step.made) { assert.equal(shown[at], null); shown[at] = id; }
          }
          if (step.what === "fall") {
            for (const { id, from, to } of step.moved) { assert.equal(shown[from], id); assert.equal(shown[to], null); shown[to] = id; shown[from] = null; }
            for (const { id, to } of step.fresh) { assert.equal(shown[to], null); shown[to] = id; }
          }
          if (step.what === "forward") shown[step.at] = step.id;
          if (step.what === "attack") for (const { at, id } of step.hit) shown[at] = id;
          if (step.what === "shuffle") step.places.forEach(({ id }, at) => { shown[at] = id; });
        }
        assert.deepEqual(shown, match.cells.map(({ id }) => id));
      };
      while (!match.won && match.moves > 0) {
        const before = match.moves, [a, b] = any(match.possible());
        follow(match.swap(a, b));
        assert.equal(match.moves, before - 1);
        check(`Spiel ${game}`);
        if (random() < .15) { const spell = any(SPELLS); follow(match.cast(spell, Math.floor(random() * CELLS), Math.floor(random() * 3))); check(spell); }
      }
      if (match.won) { follow(match.dessert()); check("Nachtisch"); assert.equal(match.moves, 0); assert.ok(match.stars > 0); }
    }
  },
};
for (const [name, test] of Object.entries(tests)) {
  try { test(); } catch (error) { console.log(`${name}: ${error.stack}`); process.exitCode = 1; }
}
