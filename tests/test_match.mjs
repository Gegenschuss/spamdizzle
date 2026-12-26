// Die Regeln von Dosenrausch: node tests/test_match.mjs. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";

const { CELLS, CONSENT, DEAR, HEAL, HURRY, KINDS, LEARNS, Match, NEED, REFILTERS, OFFERS, PRICE, SHAPED, SINCE, SIZE, SLIP, SOLID, SPELLS, START, SUSPECT, TWIST, dice, known, level, near, supply } = await import("../spamdizzle/static/match.js");

/** Ein Spielfeld aus Text: 0 bis 5 sind Teile, S eine Spammail, k ein Kettenbrief, u etwas Unverdauliches. Der Rest ist so gefüllt, dass nichts zusammenpasst. */
function field(...lines) {
  const match = new Match(level(1), dice(1));
  match.moves = 18;
  const text = [...lines, ...Array(SIZE - lines.length).fill("")].map(line => line.padEnd(SIZE, ".")).join("");
  match.cells = [...text].map((one, at) => ({ id: at + 1, kind: "Su".includes(one) ? -1 : /\d/.test(one) ? +one : one === "k" ? 5 : 10 + (at % SIZE + Math.floor(at / SIZE) * 3) % 7, power: "", locked: one === "k", spam: one === "S", timer: 0, solid: one === "u" }));
  return match;
}
const cleared = steps => steps.filter(({ what }) => what === "clear");
const tests = {
  /** Felder mit Lücken: Dort liegt nie etwas, nichts trifft sie, und was fällt, kommt darunter wieder heraus */
  shapes() {
    for (let n = 1; n < 120; n++) assert.equal(level(n).holes.length > 0, n >= SHAPED && n % 2 === 1, `Level ${n}`);
    assert.deepEqual([0, 2, 4, 6, 8, 10].map(i => level(SHAPED + i).shape), [0, 1, 2, 3, 4, 5]);
    for (let n = SHAPED; n < 80; n += 2) {
      const { holes } = level(n), match = new Match(level(n), dice(n)), walls = () => match.cells.flatMap((cell, at) => cell?.wall ? [at] : []), ids = holes.map(at => match.cells[at].id);
      const sound = () => { assert.deepEqual([walls(), holes.map(at => match.cells[at].id)], [holes, ids]); assert.ok(match.cells.every(cell => cell && (!cell.wall || cell.kind < 0 && !cell.power && !cell.locked && !cell.spam && !cell.timer && !cell.solid))); };
      assert.ok(holes.every(at => !match.aspic[at]));
      sound();
      for (const spell of ["expunge", "move", "store", "sort"]) { match.cast(spell, match.plain()[0], 2); sound(); }
      for (let i = 0; i < 40; i++) { match.moves = 9; match.swap(...match.possible()[0]); sound(); }
      const at = holes[0], next = match.beside(at)[0], { moves } = match;
      assert.deepEqual([match.swap(at, next), match.swap(next, at), match.moves], [[], [], moves]);
    }
    // Omas Brief ist angekommen, wo die Spalte aufhört
    const rim = new Match(level(SHAPED + 6), dice(3)), low = rim.open(0)[0];
    assert.equal(low, 5 * SIZE);
    rim.cells = rim.cells.map(cell => cell.dear ? rim.fresh() : cell);
    rim.cells[low] = rim.letter();
    const steps = [];
    rim.release(steps);
    assert.deepEqual([steps[0].what, steps[0].at], ["saved", low]);
  },
  /** Endlos: ein Zügekonto für alle Runden. Gespartes geht mit, die Kalorien laufen weiter, und Sparen macht das Spiel nicht strenger */
  one_account() {
    assert.deepEqual([START, supply(2), supply(3), supply(4), supply(22), supply(999)], [30, 17, 17, 16, 7, 7]);
    const rich = new Match(level(40), dice(4)), poor = new Match(level(40), dice(4));
    rich.carry(90, 1234);
    poor.carry(12);
    assert.deepEqual([rich.moves, rich.score, poor.moves, poor.score], [90, 1234, 12, 0]);
    for (const match of [rich, poor]) { match.turns = 5; match.steer(); }
    assert.equal(rich.luck, poor.luck);
    rich.swap(...rich.possible()[0]);
    assert.ok(rich.moves <= 90 && rich.moves >= 86 && rich.score > 1234);
  },
  /** Die Sorte auf dem Filter: eine Reihe weniger, Ketten zählen mit, doppelte Kalorien, und ein Irrtum kostet einen Zug mehr */
  suspects() {
    const learned = (suspect, taught, ...lines) => { const match = field(...lines); match.goal = { ...match.goal, number: 9 }; match.suspect = suspect; match.taught[0] = taught; const steps = match.swap(2, 10); return [match, steps.find(({ what }) => what === "learned"), steps]; };
    assert.equal(learned(-1, NEED - 2, "0010", "..0", "", "", "", "", "0", "")[1], undefined);
    const [, early, steps] = learned(0, NEED - 2, "0010", "..0", "", "", "", "", "0", "");
    assert.ok(early.sure && early.kind === 0 && steps[steps.indexOf(early) + 1].chain === 2);
    const [, plain, usual] = learned(-1, NEED - 1, "0010", "..0", "", "", "", "", "0", "");
    assert.ok(!plain.sure && usual[usual.indexOf(plain) + 1].chain === 1);
    const chained = field(""), kinds = [{ what: "clear", chain: 2, groups: [[5, 6, 7], [1, 2, 3]], gone: [{ at: 5, kind: 0 }, { at: 1, kind: 2 }] }];
    chained.goal = { ...chained.goal, number: 9 };
    chained.suspect = 0;
    chained.learn(kinds, [3]);
    assert.deepEqual(chained.taught.slice(0, 4), [1, 0, 0, 1]);
    for (let n = SUSPECT; n < 50; n++) { const match = new Match(level(n), dice(n)), { eat, kinds: many } = match.goal, kind = match.guess(); assert.ok(kind >= 0 && kind < many && (!eat.length || kind === eat[0][0])); }
  },
  /** Umstempeln kostet nichts, geht zweimal, und Geübtes bleibt geübt. Bringt erst eine Kette die letzte Reihe, bleibt Omas Brief liegen. */
  refilters() {
    const match = new Match(level(9), dice(3)); match.suspect = 1; match.taught[2] = 2;
    assert.deepEqual([match.refilter(1), match.refilter(-1), match.refilter(undefined), match.refilters], [false, false, false, REFILTERS]);
    assert.deepEqual([match.refilter(2), match.suspect, match.taught[2], match.moves, match.refilter(3), match.refilter(1), match.suspect], [true, 2, 2, level(9).moves, true, false, 3]);
    const lesson = own => { const one = field("0", "", "0", "", "", "", "0"); one.goal = { ...one.goal, number: 9 }; one.moves = 9; one.suspect = 0; one.cells[8].dear = true; one.cells[8].kind = -1; one.taught[0] = NEED - 2;
      const steps = [{ what: "clear", chain: 2, groups: own ? [] : [[5]], gone: own ? [] : [{ at: 5, kind: 0 }] }]; one.learn(steps, own ? [0] : []); return steps.find(({ what }) => what === "learned"); };
    assert.equal(lesson(true).lost, SLIP + 1); assert.deepEqual([lesson(false).lost, lesson(false).slip], [0, undefined]);
  },
  levels() {
    for (let n = 1; n <= 500; n++) {
      const goal = level(n), match = new Match(goal, dice(n));
      assert.ok(goal.moves >= (n > 36 ? 7 : 12) && (goal.eat.length || goal.spam || goal.aspic || goal.locks || goal.offers || goal.solid || goal.letters || goal.calories || goal.boss), `Level ${n}`);
      assert.equal(new Set(goal.eat.map(([kind]) => kind)).size, goal.eat.length);
      assert.ok(goal.eat.every(([kind, many]) => kind < goal.kinds && many > 0 && Number.isInteger(many)));
      assert.ok(match.possible().length && !match.groups().length && !match.won, `Level ${n}`);
      const left = match.left();
      assert.deepEqual([left.locks, left.spam, left.offers, left.solid, left.letters, left.calories], [goal.locks, goal.spam, goal.offers, goal.solid, goal.letters, goal.calories], `Level ${n}`);
      assert.ok(Number.isInteger(goal.letters) && Number.isInteger(goal.calories) && goal.stars.every(Number.isInteger) && goal.stars[0] < goal.stars[1] && goal.calories < goal.stars[0], `Level ${n}`);
      assert.ok(left.aspic >= goal.aspic);
    }
  },
  /** Erst nur fressen, dann kommt eins nach dem anderen dazu, und mit jeder Karte etwas Neues */
  one_thing_at_a_time() {
    const parts = n => { const { eat, ...goal } = level(n); return [eat.length && "eat", ...["spam", "aspic", "locks", "offers", "solid", "letters", "calories", "boss"].filter(what => goal[what])].filter(Boolean); }, all = (from, to) => new Set(Array.from({ length: to - from + 1 }, (_, i) => parts(from + i)).flat());
    assert.deepEqual([1, 2, 4, 6, 12].map(parts), [["eat"], ["spam"], ["eat", "locks"], ["aspic"], ["boss"]]);
    const thick = n => Array.from({ length: 9 }, (_, seed) => new Match(level(n), dice(seed + 1))).some(({ aspic }) => aspic.includes(2));
    assert.deepEqual([6, 9, 11, 15].map(thick), [false, false, false, true]);   // das erklärt die Karte von THICK an
    for (let n = 1; n < 11; n++) assert.ok(parts(n).length < 3, `Level ${n}`);
    assert.deepEqual([[1, OFFERS - 1], [OFFERS, SOLID - 1], [SOLID, 36], [37, 72]].map(([from, to]) => ["offers", "solid"].filter(what => all(from, to).has(what))), [[], ["offers"], ["offers", "solid"], ["offers", "solid"]]);
    assert.deepEqual([14, 15, 17, TWIST, 23, 27, 29, 33, 35].map(n => parts(n)[0]), ["spam", "aspic", "eat", "letters", "calories", "aspic", "eat", "letters", "calories"]);   // nie zweimal hintereinander dasselbe
    assert.ok(parts(OFFERS).includes("offers") && parts(SOLID).includes("solid"));
    assert.deepEqual([known(3), known(4), known(21).length, known(22)], [[], ["expunge"], 5, SPELLS]);
    assert.equal(new Set(Object.values(SINCE)).size, SPELLS.length);   // nie zwei auf einmal
  },
  offers_run_out() {
    const match = field("0010", "..0", "", "", "", "", "", "......1");
    match.goal = { ...match.goal, offers: 3 };
    Object.assign(match.cells[62], { timer: 2 });
    Object.assign(match.cells[2 + 8], { timer: 1 });
    const steps = match.swap(2, 10), tick = steps.find(({ what }) => what === "tick");
    assert.deepEqual([match.caught, match.moves], [1, 17]);   // die eine ist gefressen, bevor sie abläuft
    assert.deepEqual([tick.late, tick.lost, match.cells.find(({ id }) => id === 63).timer], [[], 0, 1]);
    assert.ok(tick.left.every(([id, timer]) => match.cells.find(cell => cell.id === id).timer === timer) && match.cells.filter(({ timer }) => timer).every(({ id, timer }) => id === 63 || timer === HURRY));   // was eben erst kam, zählt noch nicht
    match.moves = 2;   // nach diesem Zug bleibt einer, und mehr kann das Angebot nicht kosten
    const again = match.swap(...match.possible().find(pair => pair.slice(0, 2).every(at => at < 5 * SIZE))).find(({ what }) => what === "tick");
    if (again.late.length) assert.deepEqual([again.late.map(({ id }) => id), again.lost, match.moves], [[63], 1, 0]);
    else assert.equal(match.caught, 2);
    assert.equal(PRICE, 2);
  },
  solids_go_out_below() {
    const match = field("", "", "", "", "", "", "0u", "101.23");
    match.goal = { ...match.goal, solid: 1 };
    const { length } = match.hints(), before = match.cells[49].id;
    assert.ok(length > match.possible().length);
    // SEARCH, Sprengstoff und das Rad fressen es nicht
    for (const spell of ["expunge", "move"]) { const other = field("", "", "", "...u"); other.goal = { ...other.goal, solid: 1 }; other.cast(spell, 27); assert.deepEqual([other.count("solid"), other.passed], [1, 0], spell); }
    const wild = field("...u");
    wild.cells[2] = { ...wild.cells[2], kind: -1, power: "all" };
    assert.deepEqual(wild.swap(2, 3).map(({ what }) => what).filter(what => what === "clear").length, 0);
    // Schieben geht auch, wenn nichts zusammenpasst, und unten geht es hinaus
    const steps = match.swap(49, 57), exit = steps.find(({ what }) => what === "exit");
    assert.deepEqual([exit.gone, match.passed, match.count("solid"), match.moves], [[{ at: 57, id: before }], 1, 0, 17]);
    assert.ok(match.score >= 500 && match.left().solid === 0);
    // Eine Mail daneben oder zwei davon übereinander: Da hilft auch Schieben nicht
    const stuck = field("uS", "u");
    assert.deepEqual([stuck.swap(0, 1)[0].what, stuck.swap(0, 8)[0].what], ["refuse", "refuse"]);
    // Beim Mischen bleibt es liegen, und wer oft scheitert, fängt weiter unten an
    const mixed = field("", "", "u......u");
    mixed.shuffle();
    assert.ok(mixed.cells[16].solid && mixed.cells[23].solid);
    const high = patience => { const { cells } = new Match(level(SOLID), dice(5), patience); return cells.flatMap(({ solid }, at) => solid ? [Math.floor(at / SIZE)] : []); };
    assert.deepEqual([high(0), high(2), high(9)], [[0, 0], [2, 2], [4, 4]]);
  },
  three_in_a_row() {
    const match = field("001", "..0");
    const [swap, clear, fall] = match.swap(2, 10);
    assert.deepEqual([swap.what, clear.what, fall.what], ["swap", "clear", "fall"]);
    assert.deepEqual([clear.gone.map(({ at }) => at).sort(), clear.made, clear.points], [[0, 1, 2], [], 60]);
    assert.deepEqual([match.moves, match.eaten[0] >= 3], [17, true]);
  },
  nothing_fits() {
    const match = field("01"), before = JSON.stringify(match.cells);
    assert.deepEqual(match.swap(0, 1), [{ what: "refuse", a: 0, b: 1, locked: false }]);
    assert.deepEqual([match.swap(0, 2), match.swap(7, 8)], [[], []]);   // nicht nebeneinander, auch nicht über den Rand hinweg
    assert.deepEqual([JSON.stringify(match.cells), match.moves], [before, 18]);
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
    const goal = { ...level(1), moves: 20, eat: level(1).eat.map(([kind]) => [kind, 15]) };
    const at = (turns, eaten, patience = 0) => { const match = new Match(goal, dice(1), patience); match.turns = turns; match.moves = 20 - turns; for (const [kind] of match.goal.eat) match.eaten[kind] = eaten; match.steer(); return match.luck; };
    assert.equal(at(0, 0), 0);
    assert.ok(at(10, 2) > .5 && at(10, 13) < -.5 && Math.abs(at(10, 7)) < .15, "Kurve");
    assert.ok(at(2, 0) < at(6, 0) && at(6, 0) < at(12, 0), "wächst");
    assert.ok(at(5, 4, 3) - at(5, 4) > .4, "Geduld");
    assert.equal(at(5, 4, 4), at(5, 4, 40));   // mehr als vier Niederlagen helfen nicht noch mehr
    const earned = patience => new Match(goal, dice(1), patience).earn(1400);
    assert.deepEqual([0, 1, 4, 9].map(earned), [1400, 1270, 1000, 1000]);   // und umsonst ist die Hilfe nicht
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
  dieter_learns() {
    // Nach NEED Reihen derselben Sorte holt sich Dieter alle davon, auch die an der Kette werden dabei frei
    const lesson = (...lines) => { const match = field(...lines); match.goal = { ...match.goal, number: LEARNS }; match.taught[0] = NEED - 1; match.shuffle = () => ({ what: "shuffle", places: [] }); let next = 100; match.delivery = () => ({ ...match.fresh(), kind: next++ }); return match; };   // nachkommen soll nichts, was dazugehört
    const match = lesson("00.0", "", "0....0", ".......0"), steps = match.swap(2, 3).filter(({ what }) => what !== "shuffle"), grab = steps.find(({ what }) => what === "learned");
    assert.deepEqual([steps.map(({ what }) => what).slice(0, 7), grab.cells.length, match.taught[0]], [["swap", "clear", "fall", "taught", "learned", "clear", "fall"], 3, 0]);
    assert.ok(steps[5].gone.every(({ kind }) => kind === 0) && match.eaten[0] >= 6);
    const first = lesson("00.0", "", "0....0");   // davor merkt sich Dieter nur, dass es wieder eine war
    first.taught[0] = 0;
    assert.deepEqual([first.swap(2, 3).some(({ what }) => what === "learned"), first.taught[0]], [false, 1]);
    const early = lesson("00.0");
    early.goal.number = LEARNS - 1;
    assert.ok(!early.swap(2, 3).some(({ what }) => what === "taught"));
    // Omas Brief geht mit unter, wenn er daneben liegt, aber nie der letzte Zug
    for (const [moves, lost] of [[10, SLIP], [2, 0], [3, 1]]) {
      const near = lesson("00.0", "", "0u"), before = near.cells[17].id;
      Object.assign(near.cells[17], { dear: true });
      near.moves = moves;
      const slip = near.swap(2, 3).find(({ what }) => what === "learned");
      assert.deepEqual([slip.slip, slip.id, slip.lost, near.count("dear")], [17, before, lost, 0], String(moves));
    }
    const eager = lesson("00.0", "", "0u");
    eager.cells[17].dear = true;
    eager.moves = 10;
    eager.suspect = 0;
    assert.equal(eager.swap(2, 3).find(({ what }) => what === "learned").lost, SLIP + 1);
    const far = lesson("00.0", "", "0..u");
    far.cells[19].dear = true;
    assert.equal(far.swap(2, 3).find(({ what }) => what === "learned").slip, undefined);
    // Unten ist er sicher, und das bringt einen Zug
    const safe = field("", "", "", "", "", "", "u");
    safe.cells[48].dear = true;
    const { moves } = safe, saved = safe.swap(48, 56).find(({ what }) => what === "saved");
    assert.deepEqual([saved.at, saved.more, saved.points, safe.moves, safe.passed, safe.count("dear")], [56, 1, 500, moves, 0, 0]);
    for (let n = 1; n < 120; n++) assert.equal(new Match(level(n), dice(n)).count("dear"), Math.min(3, level(n).letters) || Number(n >= DEAR && !level(n).solid), `Level ${n}`);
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
      assert.equal(match.moves, 17);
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
      assert.equal(match.moves, 18);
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
  /** Omas Post retten: Alle Briefe müssen unten ankommen, schieben geht immer */
  letters_come_home() {
    const match = field("", "", "", "", "", "", "u", ""), [at] = [48];
    match.goal = { ...match.goal, eat: [], spam: 0, letters: 2 };
    match.cells[at].dear = true;
    assert.deepEqual([match.left().letters, match.won, match.hints().some(([a, b]) => a === at && b === at + SIZE)], [2, false, true]);
    const saved = match.swap(at, at + SIZE).find(({ what }) => what === "saved");
    assert.deepEqual([saved.at, match.left().letters, match.homed], [56, 1, 1]);
    match.homed = 2;
    assert.ok(match.won);
    let most = 0;
    for (let game = 0; game < 20; game++) { const one = new Match(level(33), dice(game)); while (!one.won && one.moves > 0) { one.swap(...one.hints()[0]); most = Math.max(most, one.count("dear")); assert.ok(one.count("dear") + one.homed <= Math.max(3, one.goal.letters)); } }
    assert.ok(most > 0 && most < 4);
  },
  /** Kalorienziel: Gezählt wird, was gefressen ist, auch wenn es nach Niederlagen für die Sterne weniger zählt */
  calories_are_the_goal() {
    const match = new Match(level(23), dice(3), 4), before = match.left().calories;
    match.earn(1000);
    assert.deepEqual([before - match.left().calories, match.score], [1000, 710]);
    match.earn(before);
    assert.ok(match.won);
    for (let patience = 0; patience < 5; patience++) for (let points = 20; points < 9000; points += 20) { const one = new Match(level(23), dice(3), patience); assert.equal(one.raw(one.earn(points)), points, "die Marke zeigt sonst bis zum Zugende etwas anderes"); }
  },
  /** Der Datenschutz: Was liegen bleibt, gilt als Zustimmung und heilt ihn, kostet aber keinen Zug. Nie über das hinaus, was er am Anfang hatte. */
  consent_heals_the_boss() {
    const give = (hurt, trick) => { const match = field("0010", "..0", "", "", "", "", "", ""); match.goal = { ...match.goal, boss: 9000, trick }; match.hurt = hurt; match.cells[63].timer = match.cells[56].timer = 1; const { moves } = match, steps = []; match.tick(steps, new Set(match.cells.map(({ id }) => id))); return [steps[0].late.length, steps[0].healed, match.hurt, moves - match.moves]; };
    assert.deepEqual([give(5000, "consent"), give(700, "consent"), give(5000, "")], [[2, 2 * HEAL, 5000 - 2 * HEAL, 0], [2, 700, 0, 0], [2, 0, 5000, 2 * PRICE]]);
    const match = new Match(level(24), dice(2)), told = [];
    for (let turn = 1; turn < 10 && !match.won; turn++) for (const { what, how, timer } of match.swap(...match.possible().at(-1))) if (what === "attack") told.push([how, timer]);
    assert.deepEqual(told, Array(3).fill(["consent", CONSENT]));
  },
  /** „Allen antworten“: Jede Spammail leitet sich weiter, aber das Feld läuft nie über */
  reply_to_all() {
    const match = field("S", "", "", "...S", "", "", "", ".......S");
    match.goal = { ...match.goal, number: 36, trick: "reply", boss: 9000 };
    match.turns = 6;
    const steps = [];
    match.attack(steps);
    assert.deepEqual([steps[0].how, steps[0].hit.length, match.count("spam")], ["reply", 3, 6]);
    assert.ok(steps[0].hit.every(({ at, from, id }) => near(at, from) && match.cells.some(cell => cell.id === id && cell.spam)));
    for (let i = 0; i < 9; i++) match.attack([]);
    assert.ok(match.count("spam") <= 26);
    const empty = field("", "", "", "", "", "", "", ""), other = [];
    empty.goal = { ...match.goal };
    empty.turns = 6;
    empty.attack(other);
    assert.equal(other[0].how, "chains");   // ohne Spam gibt es nichts zu beantworten
    const stuck = field("Sk", "kk"), third = [];
    stuck.goal = { ...match.goal };
    stuck.turns = 6;
    stuck.attack(third);
    assert.equal(third[0].how, "chains");   // eingebauter Spam erreicht niemanden
  },
  the_boss_strikes_back() {
    for (const [n, turns, ways] of [[12, 7, ["spam", "chains"]], [24, 10, ["consent", "consent", "consent"]], [36, 13, ["spam", "reply", "spam", "reply"]]]) {
      const match = new Match(level(n), dice(4)), told = [];
      assert.ok(level(12).boss && level(24).boss > level(12).boss && !level(6).boss && !level(13).boss);
      for (let turn = 1; turn < turns && !match.won; turn++) {
        const before = match.left().boss, steps = match.swap(...match.possible().at(-1)), hurt = cleared(steps).reduce((sum, step) => sum + step.hurt, 0), eaten = cleared(steps).flatMap(({ gone }) => gone).filter(({ spam }) => spam).length;
        const { healed = 0 } = steps.find(({ what }) => what === "tick") || {};
        assert.equal(match.left().boss, Math.max(0, before - hurt + healed));
        assert.equal(hurt, cleared(steps).reduce((sum, { points }) => sum + points, 0) + eaten * (n === 36 ? 0 : 150));
        const attack = steps.find(({ what }) => what === "attack");
        assert.equal(Boolean(attack), turn % 3 === 0);
        if (attack) { told.push(attack.how); assert.ok(attack.hit.every(({ id }) => match.cells.find(cell => cell.id === id)[{ chains: "locked", consent: "timer", spam: "spam", reply: "spam" }[attack.how]])); }
      }
      assert.deepEqual(told, ways);
      match.hurt = 1e6;
      assert.ok(match.won);
    }
  },
  spam_never_fills_the_board() {
    for (const n of [2, 5, 6, 12, 24, 36, 60]) {
      const goal = { ...level(n), moves: 300 }, endless = goal.boss ? { boss: 1e9 } : { spam: 1e6 }, match = new Match({ ...goal, ...endless }, dice(n));
      while (match.moves > 0) { match.swap(...match.possible().at(-1)); assert.ok(match.count("spam") + match.count("locked") < 30, `Level ${n}`); }   // der schlechteste Zug, jedes Mal
    }
  },
  any_game_stays_sound() {
    for (let game = 0; game < 240; game++) {
      const random = dice(game), n = 1 + game % 120, match = new Match(level(n), random), any = list => list[Math.floor(random() * list.length)];
      const check = what => {
        assert.ok(match.cells.length === CELLS && match.cells.every(Boolean), `${what}: Lücke`);
        assert.equal(new Set(match.cells.map(({ id }) => id)).size, CELLS, `${what}: doppelt`);
        assert.ok(match.cells.every(({ kind, power, spam, solid, wall }) => spam || solid || wall || power === "all" ? kind === -1 : kind >= 0 && kind < KINDS), `${what}: Sorte`);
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
          if (step.what === "exit") for (const { at, id } of step.gone) { assert.ok(at >= CELLS - SIZE); assert.equal(shown[at], id); shown[at] = null; }
          if (step.what === "saved") { assert.equal(step.at, match.open(step.at % SIZE)[0]); assert.equal(shown[step.at], step.id); shown[step.at] = null; }
          if (step.what === "learned") {
            assert.deepEqual(step.cells, match.cells.length === CELLS && step.cells.filter(at => shown[at]));
            if (step.slip !== undefined) { assert.equal(shown[step.slip], step.id); assert.ok(step.cells.some(at => near(at, step.slip))); shown[step.slip] = null; }
          }
          if (step.what === "tick") { assert.ok(step.late.every(({ at, id }) => shown[at] === id)); assert.deepEqual(step.left.length, new Set(step.left.map(([id]) => id)).size); }
          if (step.what === "forward") shown[step.at] = step.id;
          if (step.what === "attack") for (const { at, id } of step.hit) shown[at] = id;
          if (step.what === "shuffle") step.places.forEach(({ id }, at) => { shown[at] = id; });
        }
        assert.deepEqual(shown, match.cells.map(({ id }) => id));
      };
      while (!match.won && match.moves > 0) {
        const before = match.moves, [a, b] = any(match.hints()), steps = match.swap(a, b);
        follow(steps);
        assert.equal(match.moves, steps.reduce((sum, { what, lost = 0, more = 0 }) => sum - lost + (what === "saved" ? more : 0), before - 1));
        assert.ok(match.count("dear") <= (match.goal.letters ? 3 : match.goal.dear ? 1 : 0));
        assert.ok(match.moves >= 0 && match.passed + match.count("solid") - match.count("dear") <= match.goal.solid && !match.cells.slice(-SIZE).some(({ solid }) => solid));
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
