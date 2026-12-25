// Die Regeln vom Dosenwall: node tests/test_wall.mjs. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";

const { BACK, BAR, BODY, BURP, EXTRA, GIFTS, LAST, LID, MIDDLE, MOBS, NAMES, ROOM, SHUT, SPARE, TALL, TEA, TOOLS, WIDE, Wall, level } = await import("../spamdizzle/static/wall.js");

const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d), out = ([x, y]) => Math.hypot(x - MIDDLE[0], (y - MIDDLE[1]) / TALL);
/** Ein Wall, in dem nichts von selbst geschieht: Die Uhr läuft, aber es kommt keine Welle */
function quiet(k = 3, help = 0) {
  const wall = new Wall(k, 7, help);
  Object.assign(wall, { begun: true, next: 1e9, money: 1000 });
  return wall;
}
const run = (wall, seconds, each = () => {}) => { const heard = []; for (let t = 0; t < seconds; t += .1) { heard.push(...wall.step(.1)); each(wall); } return heard; };
const put = (wall, kind, lane = 0, more = {}) => { wall.enter({ kind, lane, way: 400, ...more }); return Object.assign(wall.mobs.at(-1), more); };
/** Stellt jemanden auf die Bahn, die an diesem Platz am dichtesten vorbeiführt, mit etwas Weg bis zu Dieter */
function near(wall, mob, spot) {
  const [lane, i] = wall.tracks.slice(0, 2).flatMap((line, lane) => line.slice(0, -45).map((at, i) => [lane, i, far(at, spot)])).reduce((a, b) => b[2] < a[2] ? b : a);
  Object.assign(mob, { lane, way: i * 4 });
}
/** Wer einigermaßen aufpasst: baut gemischt an den besten Plätzen, baut aus und rülpst, wenn es eng wird */
function play(k, seed, help, think = 1.6) {
  const wall = new Wall(k, seed, help), cover = wall.plan.spots.map(([x, y]) => wall.tracks.flat().filter(at => far(at, [x, y]) < 130).length), order = cover.map((_, i) => i).sort((a, b) => cover[b] - cover[a]);
  let wait = .5, time = 0;
  for (; wall.state === "play" && time < 300; time += .1) {
    if (wall.waiting) wall.release(1);
    if ((wait -= .1) <= 0) {
      wait = think;
      const spot = order.find(i => !wall.tool(i)), kinds = ["klops", "jelly", "shred", "klops", "stamp", "klops"].filter(name => wall.plan.tools.includes(name)), shut = wall.tools.find(one => one.shut), up = wall.tools.find(one => one.step < 2 && wall.price(one.name, one.step + 1) <= wall.money);
      if (wall.mobs.filter(mob => !mob.good && !mob.rear && wall.far(mob) < 200).length > 2 && wall.burp() || shut && wall.tap(shut.spot)) continue;
      if (wall.tools.length < 4) wall.build(spot, kinds[wall.tools.length % kinds.length]); else if (up) wall.raise(up.spot); else if (spot !== undefined) wall.build(spot, "klops");
    }
    wall.step(.115);
    assert.ok(wall.room >= 0 && wall.room <= ROOM && Number.isInteger(wall.room), `Platz ${wall.room}`);
    assert.ok(wall.money >= 0 && wall.gas >= 0 && wall.gas <= BURP.step * 3);
    assert.ok(wall.mobs.every(mob => Number.isFinite(mob.x + mob.y + mob.hp + mob.way) && mob.way >= 0));
  }
  return Object.assign(wall, { seconds: time });
}

const tests = {
  levels() {
    for (let k = 1; k <= 60; k++) {
      const plan = level(k), name = `Level ${k}`;
      assert.equal(plan.waves.length, 4, name);
      assert.ok(plan.spots.length >= 5 && plan.spots.length <= 6, `${name}: ${plan.spots.length} Plätze`);
      plan.spots.forEach((spot, i) => {
        assert.ok(plan.spots.slice(i + 1).every(other => far(spot, other) >= 95), `${name}: Plätze zu dicht`);
        assert.ok(out(spot) > BODY + 40 && spot[0] > 30 && spot[0] < WIDE - 30 && spot[1] > 110 && spot[1] < 720, `${name}: Platz ${spot}`);
        assert.ok(plan.tracks.flat().every(at => far(at, spot) >= 40), `${name}: Platz auf der Bahn`);
      });
      plan.tracks.forEach((line, i) => {
        assert.ok(line.slice(1).every((at, n) => far(at, line[n]) < 4.01), `${name}: Bahn ${i} springt`);
        assert.ok(Math.abs(out(line.at(-1)) - BODY) < 6, `${name}: Bahn ${i} endet nicht bei Dieter`);
        const [x, y] = line[0], inside = x > -10 && x < WIDE + 10 && y > 60 && y < 790;
        assert.equal(inside, plan.lanes === "rear" && i === 2, `${name}: Bahn ${i} beginnt bei ${x}, ${y}`);   // nur eine fängt mitten auf der Platte an, nämlich hinter Dieter
      });
      for (const [kind, many, gap, late, lane = 0] of plan.waves.flat()) assert.ok(MOBS[kind] && many > 0 && Number.isInteger(many) && gap > 0 && late >= 0 && plan.tracks[lane], `${name}: ${kind}`);
      assert.ok(plan.letters >= 3 && !plan.waves[0].some(([kind]) => MOBS[kind].good), name);
      assert.ok(plan.tools.every(tool => NAMES.includes(tool)) && plan.memos.every(wave => wave > 1 && wave <= 4), name);
      assert.equal(Boolean(plan.foe), k <= LAST);
    }
    assert.deepEqual([1, 2, 3].map(k => level(k).memos.length), [0, 1, 2]);
    assert.ok(level(60).base > level(10).base * 1.5);
  },
  stars() {   // Ein Stern für den Sieg, einer für einen Deckel, der nie geklappert hat, einer für alle Briefe
    const wall = quiet(1), score = (room, silent, post) => { Object.assign(wall, { state: "won", score: 5000 + room * 50 + (silent ? 2500 : 0) + Math.round(1500 * post / 3) + (post === 3 ? 1000 : 0) }); return wall.stars; };
    for (let room = 1; room <= ROOM; room++) { assert.equal(score(room, false, 2), 1); assert.equal(score(room, true, 2), 2); assert.equal(score(room, false, 3), 2); assert.equal(score(room, true, 3), 3); }
    assert.ok(BAR[0] < BAR[1]);
    wall.state = "lost";
    assert.equal(wall.stars, 0);
  },
  clock() {   // Die Uhr läuft erst mit dem ersten Gerät
    const wall = new Wall(1, 1);
    run(wall, 20);
    assert.equal(wall.time + wall.wave, 0);
    assert.ok(wall.build(0, "klops"));
    run(wall, 3);
    assert.equal(wall.wave, 1);
  },
  shop() {
    const wall = quiet(1), { money } = wall;
    assert.ok(!wall.build(0, "stamp") && !wall.build(0, "shred"));   // gibt es in Level 1 noch nicht
    assert.ok(wall.build(0, "klops") && !wall.build(0, "jelly"));
    assert.ok(wall.raise(0) && wall.raise(0) && !wall.raise(0) && !wall.raise(1));
    const paid = TOOLS.klops.cost.reduce((a, b) => a + b);
    assert.equal(wall.money, money - paid);
    assert.ok(wall.sell(0) && !wall.sell(0));
    assert.equal(wall.money, money - paid + Math.floor(paid * BACK));
    wall.money = 10;
    assert.ok(!wall.build(0, "klops") && !wall.tools.length);
  },
  belly() {
    const wall = quiet(1), end = kind => { put(wall, kind).way = 1e5; wall.step(.1); };
    end("pill"); assert.equal(wall.room, ROOM - 1);
    end("crown"); assert.equal(wall.room, ROOM - 3);
    end("letter"); assert.equal(wall.room, ROOM - 3 + TEA);
    end("boss"); assert.equal(wall.room, ROOM - 5);   // tut weh, ist aber nicht das Ende
    assert.ok(wall.beaten && !wall.rattled);
    end("crown"); end("crown");
    assert.ok(wall.rattled && wall.state === "play");
    end("pill");
    assert.equal(wall.state, "lost");
    assert.ok(!wall.build(0, "klops") && !wall.burp() && !wall.revive(0));
    assert.ok(wall.revive(SPARE) && wall.state === "play");
    assert.equal(wall.room, SPARE);
  },
  feed() {   // Der echte Filter macht Platz, höchstens dreimal je Runde und nie mehr, als hineinpasst
    const wall = quiet(5);
    assert.equal(wall.feed(5), 0);
    wall.room = 9;
    assert.equal(wall.feed(5), 1);
    wall.room = 4;
    assert.deepEqual([wall.feed(1), wall.feed(9), wall.feed(1)], [1, 1, 0]);
    assert.equal(wall.room, 6);
    assert.deepEqual([wall.feed(-2), wall.feed(NaN), wall.feed(undefined)], [0, 0, 0]);
    const lost = quiet(5);
    Object.assign(lost, { room: 0, state: "lost" });
    assert.equal(lost.feed(2), 0);
  },
  burp() {
    const wall = quiet(1), mob = put(wall, "pill"), letter = put(wall, "letter"), line = wall.tracks[0].length * 4;
    assert.ok(!wall.burp());
    for (const one of [mob, letter]) one.way = line - 150;
    wall.step(.01);
    Object.assign(mob, { slow: .5, chill: 5 });
    wall.gas = BURP.step;
    assert.ok(wall.burp() && wall.gas === 0);
    assert.ok(mob.back > 0 && letter.back > 0 && mob.chill === 0 && letter.hp === letter.full);   // auch Oma muss warten, aber es tut ihr nichts
    const way = mob.way;
    run(wall, .3);
    assert.ok(mob.way < way - 40);
    const wide = quiet(1), coat = put(wide, "crown", 0, { coat: "klops" });
    wide.step(.01);
    wide.gas = BURP.step * 3;
    assert.ok(wide.burp() && !coat.coat);   // der große reißt die Verkleidung ab
    const rim = quiet(1), calm = quiet(1);
    rim.room = 2;
    for (const one of [rim, calm]) one.hurt(put(one, "pill"), 999);
    assert.equal(rim.gas, calm.gas * 2);
  },
  shredder() {
    const wall = quiet(3), spot = 0, letter = put(wall, "letter");
    wall.build(spot, "shred");
    near(wall, letter, wall.plan.spots[spot]);
    assert.ok(wall.tap(spot) && !wall.tap(spot));
    run(wall, 1);
    assert.equal(letter.hp, letter.full);
    const { room } = wall, torn = quiet(3), poor = put(torn, "letter", 0, { slow: 0, chill: 99 });
    torn.build(spot, "shred");
    near(torn, poor, torn.plan.spots[spot]);
    run(torn, 1);
    assert.equal(poor.hp, poor.full);   // Ohne Spam in der Nähe läuft er gar nicht erst an
    Object.assign(put(torn, "crown"), { lane: poor.lane, way: poor.way, slow: 0, chill: 99 });
    run(torn, 3);
    assert.equal(torn.torn, 1);
    assert.equal(torn.room, room);   // kostet den Tee und den Stern, aber keinen Platz
    run(wall, LID);
    assert.equal(wall.tool(spot).lid, 0);
  },
  tools() {
    for (const [name, kind] of [["klops", "pill"], ["shred", "chip"], ["stamp", "crown"]]) {
      const wall = quiet(3), mob = put(wall, kind);
      wall.build(0, name);
      near(wall, mob, wall.plan.spots[0]);
      run(wall, 1.5);
      assert.ok(mob.hp < mob.full, name);
    }
    const wall = quiet(3), pill = put(wall, "pill"), fish = put(wall, "fish"), letter = put(wall, "letter");
    wall.build(0, "jelly");
    for (const mob of [pill, fish, letter]) near(wall, mob, wall.plan.spots[0]);
    wall.step(.4);
    assert.ok(pill.slow < 1 && !fish.hidden && letter.slow === 1);
  },
  learning() {   // Wer sich auf ein Gerät verlässt, bekommt Verkleidete. Wer mischt, nicht.
    const wall = new Wall(2, 3);
    wall.wave = 2;
    wall.dealt = { klops: 60, shred: 40 };
    wall.learn();
    assert.equal(wall.coming, "klops");
    wall.wave = 2;
    wall.dealt = { klops: 40, shred: 35, jelly: 25 };
    wall.learn();
    assert.equal(wall.coming, "");
    const one = quiet(3), plain = put(one, "parcel"), coat = put(one, "parcel", 0, { coat: "klops" });
    for (const mob of [plain, coat]) one.hurt(mob, 20, false, "klops");
    assert.equal((plain.full - plain.hp) / (coat.full - coat.hp), 2);
  },
  bounce() {   // „Unzustellbar“ stempelt Geräte ab. Antippen oder ein Rülpser im richtigen Moment hilft.
    const make = () => { const wall = quiet(1); wall.plan.spots.forEach((_, i) => wall.build(i, "jelly")); wall.tools.forEach(one => { one.wait = 1e9; }); const boss = put(wall, "boss", 0, { hp: 1e6, full: 1e6 }); boss.way = 700; return wall; };
    const wall = make(), heard = run(wall, 9);
    assert.ok(heard.some(({ what }) => what === "plot") && heard.some(({ what }) => what === "shut"));
    const shut = wall.tools.find(one => one.shut);
    assert.ok(shut && shut.shut <= SHUT && wall.tap(shut.spot) && !shut.shut);
    const foiled = make();
    run(foiled, 9, one => { one.gas = BURP.step * 3; if (one.plot) one.burp(); });
    assert.ok(foiled.tools.every(one => !one.shut));
  },
  date() {   // Der Terminkalender hat drei Blätter, beim letzten sind beide Seiten dran
    const wall = quiet(2);
    put(wall, "boss", 0, { hp: 1e6, full: 1e6, way: 40 });
    const pages = run(wall, 27).filter(({ what }) => what === "page");
    assert.deepEqual(pages.map(({ double }) => double), [false, false, true]);
    assert.equal(wall.pages, 0);
  },
  rear() {   // Was hinten herauskommt, macht Platz, und vorn füllt es ihn wieder
    const wall = quiet(3);
    wall.room = 5;
    wall.enter({ kind: "pill", lane: 2 });
    assert.equal(wall.room, 6);
    const mob = wall.mobs[0];
    wall.step(.01);
    assert.ok(out([mob.x, mob.y]) < BODY + 30);
    wall.gas = BURP.step * 3;
    assert.ok(wall.burp() && !mob.back);   // falsche Seite
    run(wall, 14);
    assert.equal(wall.room, 5);
    wall.wave = 4;
    wall.build(0, "klops");
    const heard = run(wall, 90, one => { for (const other of [...one.mobs]) one.hurt(other, 999, true); });
    assert.equal(wall.notches, 0);
    assert.ok(heard.some(({ what }) => what === "hush"));
    assert.equal(wall.waiting, "FINALE");
    wall.release(2);
    run(wall, 1);
    assert.equal(wall.state, "won");
  },
  finale() {   // Geht der letzte Schlag daneben, steht der Endgegner genau einmal wieder auf
    const wall = quiet(1), boss = put(wall, "boss");
    wall.hurt(boss, 1e6);
    assert.equal(wall.waiting, "FINALE");
    wall.release(0);
    assert.ok(!wall.beaten && boss.hp > 0 && boss.hp <= boss.full * .06);
    wall.hurt(boss, 1e6);
    assert.ok(wall.beaten && !wall.waiting && !wall.boss);
    for (const [strength, late] of [[0, 6], [1, 3], [2, 0]]) { const end = quiet(3); end.waiting = "FINALE"; end.release(strength); assert.equal(end.queue.length, late); assert.ok(end.beaten); }
  },
  spells() {
    const wall = quiet(2), mob = put(wall, "crown"), letter = put(wall, "letter");
    assert.ok(wall.cast("EXPUNGE") && !wall.cast("IDLE"));
    assert.equal(wall.step(.1).length, 0);   // steht still, solange das Minispiel läuft
    wall.release(2);
    assert.ok(mob.hp < mob.full && letter.hp === letter.full && !wall.cast("EXPUNGE"));
    assert.ok(wall.cast("IDLE"));
    wall.release(1);
    const { way } = mob;
    run(wall, 1);
    assert.ok(mob.way === way && letter.way > 400);   // Omas Brief geht weiter
  },
  hurry() {   // Vorspulen gibt es nur endlos und nur bei leerer Platte
    const wall = quiet(1), endless = quiet(LAST + 1);
    assert.ok(!wall.hurry() && endless.hurry());
    endless.next = 9;
    put(endless, "pill");
    assert.ok(!endless.hurry());
  },
  gifts() {   // Oma hilft nach jeder Niederlage ein bisschen mehr
    const all = [0, 1, 2, 3, 4].map(help => new Wall(2, 1, help)), rush = help => { const wall = quiet(1, help), mob = put(wall, "pill"); run(wall, 1); return mob.way; };
    assert.deepEqual(all.map(({ money }) => money - all[0].money), [0, EXTRA, EXTRA, EXTRA, EXTRA]);
    assert.deepEqual(all.map(({ tools }) => tools.length), [0, 0, 0, 1, 1]);
    assert.ok(all[4].plan.letters > all[3].plan.letters);
    assert.ok(rush(GIFTS.slow) < rush(GIFTS.slow - 1));
  },
  seeds() {
    const [a, b] = [play(2, 5, 0), play(2, 5, 0)];
    assert.deepEqual([a.score, a.room, a.time, a.money], [b.score, b.room, b.time, b.money]);
  },
  rounds() {   // Schaffbar, nicht geschenkt, und nicht zu lang
    for (let k = 1; k <= LAST; k++) {
      const games = Array.from({ length: 12 }, (_, i) => play(k, 40 + i, 0)), helped = Array.from({ length: 6 }, (_, i) => play(k, 40 + i, 4)), long = games.map(({ seconds }) => seconds).sort((a, b) => a - b)[6];
      const won = games.filter(({ state }) => state === "won").length;
      assert.ok(won >= 6, `Level ${k}: nur ${won} von 12 gewonnen`);
      assert.ok(helped.every(({ state }) => state === "won"), `Level ${k}: trotz aller Hilfe verloren`);
      assert.ok(long > 50 && long < 105, `Level ${k} dauert ${Math.round(long)} s`);
      for (const game of games) { assert.ok(game.state !== "play"); if (game.state === "won") assert.ok(game.stars >= 1 && game.score >= 5000 && game.score <= 10500); }
      const idle = new Wall(k, 1);   // Wer nur ein Gerät hinstellt, verliert
      idle.build(0, "klops");
      for (let t = 0; t < 300 && idle.state === "play"; t += .1) { if (idle.waiting) idle.release(1); idle.step(.115); }
      assert.equal(idle.state, "lost", `Level ${k}`);
    }
    assert.equal(play(LAST + 1, 3, 0).state, "won");
    assert.equal(play(LAST + 40, 3, 0).state, "lost");
  },
};
for (const [name, test] of Object.entries(tests)) {
  try { test(); } catch (error) { console.log(`${name}: ${error.stack}`); process.exitCode = 1; }
}
