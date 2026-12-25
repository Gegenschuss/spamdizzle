// Die Regeln von Klickbetrug: node tests/test_clicker.mjs. Mit „messen SPIELE [Level …]“ spielen stattdessen die drei Bots und sagen, wie oft sie gewinnen.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { Firm, HELP, HOME, LINK, SINCE, plan } = await import("../spamdizzle/static/clicker.js");

/** Drei Spieler. hold: so viel der Zeit wird geklickt, aim: so oft liegt der Finger auf dem Link, every: Sekunden zwischen zwei Käufen, wise: wie gut gekauft wird,
 * see: wie sicher und slow: wie schnell auf etwas reagiert wird, slip: wie oft danebengegriffen wird */
const BOTS = {
  schwach: { hold: .78, aim: .4, every: 1.9, wise: .55, see: .5, slow: 2.8, slip: .22 }, mittel: { hold: .86, aim: .56, every: 1.3, wise: .78, see: .72, slow: 2.1, slip: .1 }, stark: { hold: .94, aim: .72, every: .8, wise: .95, see: .92, slow: 1.5, slip: .03 },
  nurklicken: { hold: .95, aim: .75, every: 1e9, wise: 1, see: .9, slow: 1.5, slip: 0 },
};
/** Der Kauf, der sich am schnellsten lohnt */
function best(firm) {
  const out = firm.flow, { helpers } = firm.plan;
  return helpers.map(name => { const price = firm.price(name); firm.count[name]++; const gain = firm.flow - out; firm.count[name]--; return [price / Math.max(1e-9, gain) + (firm.is("budget") ? 0 : Math.max(0, price - firm.money) / out), name]; }).sort((a, b) => a[0] - b[0])[0][1];
}
const minimal = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
function play(k, bot, seed, more = {}) {
  const random = minimal(seed * 7919 + 11), form = .6 + random() * .8, { hold, every, wise, see, slow, slip } = BOTS[bot], aim = BOTS[bot].aim * form, firm = new Firm(k, { seed, ...more });   // form: Jeder hat gute und schlechte Tage
  let next = 1.5, until = 0, wish = null, blocked = 0, on = false, hits = false;
  const seen = new Map();
  while (firm.state === "play") {
    if (firm.waiting) { const strength = Math.min(2, Math.floor(random() * (1.2 + wise * 1.8))); if (firm.waiting === "finale") firm.finish(strength); else firm.release(strength); continue; }
    if (firm.time > until) { on = random() < hold; hits = random() < aim; until = firm.time + .5; }
    let press = on;
    firm.at = hits ? [...firm.link] : [firm.spot[0], firm.spot[1] + 90];
    for (const one of firm.things) {
      if (!seen.has(one.id)) seen.set(one.id, [firm.time + slow * (.4 + random() * .5), random()]);
      const [when, luck] = seen.get(one.id);
      if (one.kind === "letter" && Math.abs(one.x - firm.at[0]) < 80) press = luck < slip;
      if (firm.time > when && !one.gone && one.kind !== "letter" && Math.abs(one.x - 300) < 300 && luck < (one.kind === "fake" ? slip * 1.5 : see)) firm.grab(one);
    }
    firm.hold(press);
    if (firm.block) {
      if (!blocked) blocked = firm.time + slow * (.6 + random() * .6);
      if (firm.time > blocked) { const { block } = firm, right = block.kind === "cookie" ? 0 : block.kind === "decoy" ? block.real : [...block.want].find(i => !block.got.has(i)); firm.answer(random() < slip ? (right + 1) % (block.want ? 6 : block.real === undefined ? 2 : 4) : right); blocked = firm.block ? firm.time + slow * .25 : 0; }
    } else blocked = 0;
    if (firm.time > next) {
      const { helpers } = firm.plan;
      if (firm.count.intern && firm.awake <= 0 && random() < .3 * wise) firm.buy("intern");
      if (firm.door && firm.money > firm.door) firm.pay();
      wish ??= random() < wise ? best(firm) : helpers[Math.floor(random() * helpers.length)];
      if (firm.buy(wish)) { wish = null; next = firm.time + Math.max(.67, every * (.7 + random() * .6) / form); } else if (random() < .03) wish = null;
    }
    if (firm.spells.EXPUNGE && (firm.floor === firm.floors.length - 1 || firm.block) && random() < .02 * wise) firm.cast("EXPUNGE");
    if (firm.spells.IDLE && firm.time > 15 && random() < .03 * wise) firm.cast("IDLE");
    firm.step(.1);
  }
  return firm;
}

const average = list => list.reduce((sum, one) => sum + one, 0) / (list.length || 1);
/** Was die drei schaffen sollen: am Anfang, in der Mitte, am Ende. Endgegner etwas darunter. */
function wanted(k, hard) {
  if (hard) return [.4, .7, .89];
  const part = Math.min(1, (k - 1) / 35), between = ([a, b, c]) => part < .5 ? a + (b - a) * part * 2 : b + (c - b) * (part * 2 - 1);
  return [[.88, .7, .45], [.97, .87, .8], [.98, .93, .92]].map(list => between(list) - (plan(k).boss ? .06 : 0));
}
const quota = (k, bot, many, more) => average(Array.from({ length: many }, (_, i) => Number(play(k, bot, i + 1, more).state === "won")));
/** So viele Runden schafft ein Bot endlos hintereinander */
function endless(bot, seed) { let round = 0; while (round < 60 && play(37 + round, bot, seed * 97 + round).state === "won") round++; return round; }
if (process.argv[2] === "endlos") {
  const many = Number(process.argv[3]) || 40;
  for (const bot of ["schwach", "mittel", "stark"]) { const all = Array.from({ length: many }, (_, i) => endless(bot, i + 1)).sort((a, b) => a - b); console.log(bot, "im Mittel", average(all).toFixed(1), "Runden, die Hälfte schafft", all[many >> 1], "die beste Partie", all.at(-1)); }
  process.exit();
}
if (process.argv[2]) {
  const [, , what, count, ...some] = process.argv, many = Number(count) || 60, hard = process.env.HART === "1", bots = ["schwach", "mittel", "stark"];
  for (const k of some.length ? some.map(Number) : Array.from({ length: hard ? 3 : 36 }, (_, i) => i + 1)) {
    let { goal } = plan(k, hard);
    if (what === "eichen") {   // Welche Zehnerpotenz trifft die Wunschquoten am besten?
      const want = wanted(k, hard); let low = 1.5, high = 14;
      for (let i = 0; i < 9; i++) { goal = (low + high) / 2; const over = bots.slice(0, 2).reduce((sum, bot, j) => sum + quota(k, bot, many, { hard, goal }) - want[j], 0); if (over > 0) low = goal; else high = goal; }
      goal = Math.round(goal * 100) / 100;
    }
    const line = Object.keys(BOTS).map(bot => { const all = Array.from({ length: many }, (_, i) => play(k, bot, i + 1, { hard, goal })), won = all.filter(one => one.state === "won"); return `${bot} ${String(Math.round(won.length / many * 100)).padStart(3)}% ${average(won.map(one => one.stars)).toFixed(1)}* ${Math.round(average(won.map(one => one.time)))}s ${Math.round(average(all.map(one => one.buys)))}K`; });
    console.log(String(k).padStart(2), plan(k, hard).name.padEnd(9), goal, line.join(" | "));
  }
  process.exit();
}

/** Eine Firma, in der nur passiert, was die Prüfung will. Sie hält ewig, wenn goal nichts anderes sagt. */
const firmly = (k, more = {}) => { const firm = new Firm(k, { seed: 5, goal: 30, ...more }); firm.nextGold = firm.nextLetter = firm.nextMemo = 1e9; return firm; };
/** Lässt die Zeit laufen und sammelt, was geschieht */
const run = (firm, seconds, each = () => {}) => { const all = []; for (let i = 0; i < seconds * 20 && firm.state === "play"; i++) { each(firm); all.push(...firm.step(.05)); } return all; };
const near = (a, b, far = 1e-6) => assert.ok(Math.abs(a - b) <= far * Math.max(1, Math.abs(b)), `${a} statt ${b}`);

const tests = {
  same_seed_same_game() {
    const [a, b] = [1, 2].map(() => play(24, "mittel", 9));
    assert.deepEqual([a.time, a.got, a.score, a.buys], [b.time, b.got, b.score, b.buys]);
    assert.notEqual(play(24, "mittel", 10).got, a.got);
  },
  every_level_has_its_plan() {
    for (let k = 1; k <= 60; k++) {
      const one = plan(k), names = [...one.helpers, ...one.crew];
      assert.ok(one.time >= 30 && one.time <= 75 && one.floors >= 3 && one.goal > 2, `Level ${k}`);
      assert.ok(one.helpers.length <= 4 && one.helpers[0] === "fork" && new Set(names).size === names.length, `Regal in ${k}`);
      if (k <= 36) assert.deepEqual([...names].sort(), HELP.filter(name => SINCE[name] <= k).sort(), `Helfer in ${k}`);
      assert.equal(one.boss, [12, 24, 36].includes(k));
    }
    for (const k of [1, 2, 3]) assert.ok(!plan(k, true).boss && plan(k, true).rules.size === 2, "Püree: zwei Regeln, kein Endgegner");
    assert.ok([...plan(41).rules].filter(Boolean).length === 1 && plan(37).goal < plan(55).goal);
  },
  numbers_grow() {
    const firm = play(4, "stark", 3);
    assert.ok(firm.got > 1e4 && HELP.some(name => firm.count[name] > 2));
  },
  clicking_alone_wins_only_at_first() {
    assert.ok(quota(1, "nurklicken", 10) > .5);
    for (const k of [4, 12, 20, 36]) assert.equal(quota(k, "nurklicken", 6), 0, `Level ${k}`);
  },
  most_people_win() {
    for (const [k, weak, middle] of [[6, .5, .85], [18, .35, .8], [30, .2, .7], [36, .1, .65]]) { const got = ["schwach", "mittel", "stark"].map(bot => quota(k, bot, 24)); assert.ok(got[0] >= weak && got[0] < 1 && got[1] >= middle && got[2] >= .85, `Level ${k}: ${got}`); }
    for (const k of [1, 2, 3]) { const hard = ["schwach", "mittel", "stark"].map(bot => quota(k, bot, 24, { hard: true })); assert.ok(hard[0] < .6 && hard[1] >= .5 && hard[1] < 1 && hard[2] >= .7, `Püree ${k}: ${hard}`); assert.ok(quota(k, "schwach", 24, { hard: true, help: 2 }) > hard[0] + .1, `Hilfe im Püree ${k}`); }
  },
  link_counts_three_times() {
    const firm = firmly(8), bite = at => { firm.at = at; firm.time += 1; firm.press(); return firm.events.at(-1); };
    const on = bite([...firm.link]), off = bite([firm.link[0] - 2 * LINK, firm.link[1]]);
    assert.ok(on.spot && !off.spot && on.much > off.much * 2.9);
    assert.ok(firm.heap > 0, "der Haufen wächst mit");
    assert.equal(firm.press(), false, "wer hämmert, klickt nicht schneller");
    firm.at = [20, 20]; firm.time += 1;
    assert.equal(firm.press(), false, "daneben");
    assert.ok(!firmly(1).linked, "im ersten Level erst ab der zweiten Etage");
  },
  heap_pays_and_shrinks() {
    const firm = firmly(8), plain = firm.boost;
    firm.pile(2); near(firm.boost, plain * 1.5);
    run(firm, 10); assert.ok(firm.heap < .7);
  },
  holding_clicks_and_coasts() {
    const firm = firmly(8), bites = list => list.filter(one => one.kind === "bite").length;
    firm.hold(true); const held = bites(run(firm, 2)); assert.ok(held >= 13 && held <= 15, held);
    firm.hold(false); const more = bites(run(firm, 2)); assert.ok(more === 2 || more === 3, "klickt nach dem Loslassen kurz weiter");
  },
  buying_and_prices() {
    const firm = firmly(3); firm.money = 1e6;
    const first = firm.price("oma"), before = firm.work;
    assert.ok(firm.buy("oma") && firm.work > before); near(firm.price("oma"), first * 5, .01);
    assert.equal(firm.buy("hole"), false, "gibt es noch nicht");
    firm.money = 0; assert.equal(firm.buy("oma"), false);
  },
  first_level_waits_for_the_first_buy() {
    const firm = firmly(1); run(firm, 5); assert.equal(firm.left, plan(1).time);
    firm.money = 100; firm.buy("fork"); run(firm, 5); near(firm.left, plan(1).time - 5, .01);
  },
  extra_seconds() { assert.equal(new Firm(5, { extra: 10 }).left, plan(5).time + 10); },
  real_spam_feeds() {
    const firm = firmly(5), { left } = firm;
    assert.deepEqual([firm.feed(2), firm.feed(4), firm.feed(1)], [2, 1, 0]);
    assert.equal(firm.left, left + 15);
    firm.state = "lost"; firm.fed = 0; assert.equal(firm.feed(1), 0);
  },
  rescue_goes_on() {
    const firm = firmly(5); run(firm, 100); assert.equal(firm.state, "lost");
    firm.rescue(15); assert.deepEqual([firm.state, firm.left], ["play", 15]);
  },
  help_makes_it_smaller() { const [a, b] = [0, 1].map(help => new Firm(9, { help }).floors.reduce((x, y) => x + y)); near(b, a / 2); },
  intern_sleeps_until_poked() {
    const firm = firmly(4); firm.money = 1e6; firm.buy("intern");
    assert.ok(run(firm, 11).some(one => one.kind === "sleep")); assert.equal(firm.rate("intern"), 0);
    firm.money = 0; assert.ok(firm.buy("intern")); assert.ok(firm.rate("intern") > 0 && firm.count.intern === 1);
  },
  letters_want_a_lifted_finger() {
    for (const held of [true, false]) {
      const firm = firmly(8), { left } = firm; firm.at = [HOME[0], HOME[1] + 100]; firm.hold(held);
      firm.spawn("letter", { x: -50, y: HOME[1] - 60, vx: 160, wide: 40, high: 36 });
      const kinds = run(firm, 5.5).map(one => one.kind);
      assert.deepEqual([kinds.includes("letter"), kinds.includes("post")], [held, !held], "nur die Breite zählt");
      near(left - firm.left, held ? 8.5 : 5.5, .02);
      if (held) assert.ok(firm.slips === 1 && firm.bonus < 0);
    }
  },
  headlines_true_and_fake() {
    const firm = firmly(9); firm.bait(120, false); assert.ok(firm.snatch() && firm.turbo > 0); near(firm.boost, 3);
    firm.things = []; firm.turbo = 0; firm.bait(120, true); firm.snatch(); near(firm.boost, .5);
    run(firm, 4.2); near(firm.boost, 1);
  },
  tricks_follow_the_rules() {
    for (let seed = 1; seed < 12; seed++) {
      const firm = new Firm(23, { seed, goal: 40 }), strikes = []; firm.nextGold = firm.nextLetter = 1e9; let said = 0, open = 0, longest = 0;
      firm.money = 0; firm.count.bots = 2;
      for (const one of run(firm, 50, () => { open = firm.block ? open + .05 : 0; longest = Math.max(longest, open); })) { if (one.kind === "memo") said++; if (one.kind === "strike") strikes.push(one.trick); }
      assert.ok(said >= 2 && said <= 3 && strikes.length <= 3, `${said} Rundmails`);
      assert.ok(strikes.every((one, i) => one !== strikes[i - 1]), strikes.join());
      assert.ok(longest < 8, `stand ${longest} Sekunden im Weg`);
    }
  },
  new_trick_comes_first() { for (const [k, trick] of [[5, "cookie"], [10, "captcha"], [14, "price"], [18, "flee"], [21, "decoy"]]) { const firm = new Firm(k, { seed: 3, goal: 40 }); firm.count.oma = firm.count[plan(k).helpers.at(-1)] = 1; assert.equal(run(firm, 12).find(one => one.kind === "memo")?.trick, trick, `Level ${k}`); } },
  tricks_can_be_answered() {
    const firm = firmly(23);
    firm.strike("cookie", "fork"); firm.time += 1; assert.equal(firm.press(true), false, "der Banner steht im Weg"); assert.ok(firm.answer(0) && !firm.block);
    firm.strike("cookie", "fork"); assert.ok(!firm.answer(1) && firm.slips === 1); run(firm, 5.5); assert.equal(firm.block?.kind, "cookie", "wer annimmt, bekommt ihn noch einmal"); firm.block = null;
    firm.strike("decoy", "fork"); const { real } = firm.block; assert.ok(!firm.answer((real + 1) % 4)); assert.equal(firm.answer(real), false, "kurz gesperrt"); firm.time += 2; assert.ok(firm.answer(real) && !firm.block);
    firm.count.bots = 1; firm.strike("captcha", "bots"); assert.equal(firm.rate("bots"), 0); firm.time += 1; assert.ok(firm.press(true), "beim Captcha klickt die Hand weiter"); for (const i of firm.block.want) firm.answer(i); assert.ok(!firm.block && firm.rate("bots") > 0);
    const cheap = firm.price("bots"); firm.strike("price", "bots"); near(firm.price("bots"), cheap * 3, .01);
  },
  spells() {
    for (const [strength, part] of [[0, .25], [1, .45], [2, .7]]) {
      const firm = firmly(23); firm.strike("decoy", "fork"); assert.ok(firm.cast("EXPUNGE") && !firm.cast("EXPUNGE")); const { hp } = firm; assert.equal(firm.step(1).length, 0, "die Uhr wartet"); firm.release(strength);
      near(hp - firm.hp, firm.floors[0] * part); assert.equal(firm.block, null, "räumt auf");
    }
    const firm = firmly(23); firm.cast("IDLE"); firm.release(2); assert.ok(run(firm, 3).some(one => one.kind === "bite" && one.spot), "klickt von selbst, und zwar auf den Link");
  },
  boss_needs_a_last_blow() {
    const firm = firmly(12, { goal: 1 }); firm.hold(true); run(firm, 3); assert.equal(firm.waiting, "finale");
    firm.finish(0); assert.equal(firm.state, "play"); near(firm.hp, firm.floors.at(-1) * .05);
    run(firm, 5); firm.finish(1); assert.equal(firm.state, "won"); assert.ok(firm.stars >= 1 && firm.spare <= 9);
  },
  house_rules() {
    const ring = firmly(12); ring.count.oma = 1; ring.time = 10; assert.equal(ring.work, 0);
    const refill = firmly(15); refill.earn(refill.floors[0] * 1.01, "fork"); assert.deepEqual([refill.floor, refill.left], [1, plan(15).time + 5]);
    const sale = firmly(17), full = sale.price("fork"); sale.time += 20; assert.ok(sale.price("fork") < full * .6);
    const course = firmly(19), prices = Array.from({ length: 70 }, (_, i) => { course.time = i / 10; return course.price("fork"); }); near(Math.max(...prices) / Math.min(...prices), 4, .05);
    const budget = firmly(23), { money } = budget; budget.hold(true); run(budget, 2); assert.equal(budget.money, money);
    const memory = firmly(24); memory.money = 1e40; for (const name of plan(24).helpers.slice(1)) memory.buy(name); run(memory, 2); assert.equal(plan(24).helpers.slice(1).filter(name => memory.count[name]).length, 2);
    const caps = firmly(25), loud = caps.hand; caps.time = 9; assert.ok(loud > caps.hand * 2);
    const regrow = firmly(27); regrow.hp = 1; run(regrow, 1); assert.ok(regrow.hp > 1);
    const orbit = firmly(28), away = []; run(orbit, 8, () => away.push(Math.abs(orbit.spot[0] - HOME[0]))); assert.ok(Math.max(...away) > 50);
    const fee = firmly(31, { goal: 8 }); fee.money = 0; fee.earn(fee.floors[0] * 1.01, "fork"); assert.ok(fee.door > 0 && fee.floor === 0); fee.money = fee.door; assert.ok(fee.pay() && fee.floor === 1 && !fee.door);
    const chain = firmly(32); chain.bait(100, false); chain.snatch(); assert.equal(chain.things.filter(one => !one.gone).length, 2);
    const coffee = firmly(33); coffee.count.oma = 1; coffee.bait(100, false); coffee.snatch(); assert.ok(coffee.turbo > 8); run(coffee, 9.2); assert.ok(coffee.flat > 0 && coffee.work === 0);
    const title = firmly(34); title.money = 1e60; const [, name] = plan(34).helpers; for (let i = 0; i < 5; i++) title.buy(name); assert.equal(title.count[name], 3);
    const ink = firmly(35), before = ink.price(plan(35).helpers[1]); ink.money = 1e60; ink.buy("fork"); near(ink.price(plan(35).helpers[1]), before * 1.1, .01);
    const choir = new Firm(36, { goal: 10, seed: 2 }); assert.equal(choir.singers, 4);
  },
  reasons_fit() {
    const lost = play(12, "nurklicken", 1); assert.equal(lost.state, "lost"); assert.equal(lost.why, "lazy");
    const idle = firmly(5); run(idle, 100); assert.equal(idle.why, "hold");
    const blind = firmly(5); blind.at = [HOME[0], HOME[1] + 140]; blind.hold(true); blind.count.fork = 0; run(blind, 100, () => { blind.money = 0; }); assert.equal(blind.why, "link");
  },
};
/** Auf der Bühne aus Pappe: einmal ganz durchspielen, mit allem, was der Rahmen dazugibt */
const { errors, fireWindow, load, run: wait, waitingFrames, windowListeners } = await import("./stage.mjs");
const { folder } = await load(), view = await import(pathToFileURL(join(folder, "clicker-view.js"))), texts = await import(pathToFileURL(join(folder, "clicker-firms.js"))), { WORLD } = await import(pathToFileURL(join(folder, "town.js")));
const quiet = new Proxy({}, { get: () => () => {} }), told = [];
function begin(k, more = {}) {
  const stage = document.createElement("div"), box = { stage, listeners: windowListeners(), said: [] }; document.body.append(stage); told.length = 0;
  const signal = Object.assign(document.createElement("i"), { aborted: false }), g = { hard: false, help: 0, calm: { matches: false }, noise: quiet, some: list => list[0], signal, paused: () => box.halt, show: one => told.push(one), say: text => box.said.push(text), shout() {}, spell: async () => 2, finale: async () => 2, more: async () => 0, face: () => ({ width: 200, height: 200 }), ...more };
  box.end = null; box.signal = signal; view.play(stage, k, g).then(end => { box.end = end; }, error => { box.end = error; errors.push(error.stack); });
  return box;
}
const gone = ({ stage, listeners }) => { assert.equal(stage.childNodes.length, 0, "Bühne leer"); assert.equal(windowListeners(), listeners, "keine Lauscher mehr"); assert.deepEqual(errors, []); };
Object.assign(tests, {
  briefs() {
    for (const [k, hard] of [...Array.from({ length: 48 }, (_, i) => [i + 1]), [1, true], [2, true], [3, true]]) {
      const { how, count, label, per, aims: [[name, shapes, floors]] } = view.brief(k, hard);
      assert.ok(how.length > 20 && how.length < 230 && name && shapes.length && floors >= 3 && label === "Sekunden", `Level ${k}`);
      assert.equal(count, plan(k, hard).time); assert.equal(per, 15);
    }
    assert.ok(Object.values(SINCE).filter(k => k > 1).every(k => view.brief(k).fresh), "Neues wird angekündigt");
  },
  houses_are_on_the_map() {   // clicker-firms.js schneidet sie aus der Stadtkarte aus
    const map = WORLD.draw(), all = [...map.matchAll(/translate\((\S+) (\S+)\)/g)];
    for (let k = 1; k <= 36; k++) { const { place, art, name } = texts.firmOf(k); assert.ok(name, `Level ${k}`); if (art) continue; const [, , x, y] = WORLD.places[place]; assert.ok(all.some(at => Math.hypot(at[1] - x, at[2] - y) < 40), `Level ${k}: ${name}`); }
  },
  every_reason_has_words() { for (const why of ["close", "door", "lazy", "letter", "fake", "block", "hold", "link", "plan"]) assert.ok(texts.WHY[why]); },
  async wins_on_stage() {
    let feed = null; const box = begin(1, { extra: 1, fed: f => { feed = f; } }), root = box.stage.childNodes[0], canvas = root.childNodes[0];
    assert.equal(told[0].count, plan(1).time + 10, "zehn Sekunden mehr, gleich zu Beginn"); assert.deepEqual([feed(2), feed(2)], [2, 1]);
    await wait(100); fireWindow("keydown", { key: " ", target: canvas, preventDefault() {} });
    for (let i = 0; i < 90 && !box.end; i++) { fireWindow("keydown", { key: "1", target: canvas, preventDefault() {} }); fireWindow("keyup", { key: "1" }); await wait(1000); }
    assert.ok(box.end?.won && box.end.stars >= 1 && box.end.score > 5000 && box.end.spare >= 0 && !("why" in box.end), JSON.stringify(box.end)); assert.equal(told.at(-1).score, box.end.score); gone(box);
  },
  async boss_on_stage() {
    let blows = 0; const box = begin(12, { help: 4, finale: async () => blows++ ? 2 : 0 }), canvas = box.stage.childNodes[0].childNodes[0], press = key => { fireWindow("keydown", { key, target: canvas, preventDefault() {} }); fireWindow("keyup", { key }); };
    await wait(100); fireWindow("keydown", { key: " ", target: canvas, preventDefault() {} });
    for (let i = 0; i < 90 && !box.end; i++) { press("4"); press("3"); press("2"); press("1"); await wait(800); }
    assert.ok(blows >= 2 && box.end?.won, `${blows} Schläge, ${JSON.stringify(box.end)}`); gone(box);
  },
  async loses_with_a_reason() {
    let asked = 0; const box = begin(8, { more: async () => asked++ ? 0 : 5 }); await wait(63000);
    assert.equal(asked, 2, "einmal gerettet"); assert.ok(box.end && !box.end.won && box.end.stars === 0 && Object.values(texts.WHY).includes(box.end.why), JSON.stringify(box.end)); gone(box);
  },
  async pause_and_quit() {
    const box = begin(36); await wait(50); assert.deepEqual(errors, []); const { count } = told[0]; box.halt = true; await wait(3000); assert.equal(told.at(-1).count, count, "in der Pause steht die Uhr");
    box.halt = false; await wait(5000); assert.ok(told.at(-1).count < count); box.signal.fire("abort"); await wait(100); assert.equal(box.end.won, false); assert.equal(waitingFrames(), 0); gone(box);
  },
  async wild_and_calm() { for (const [k, more] of [[24, {}], [2, { hard: true }], [50, { calm: { matches: true } }]]) { const box = begin(k, more), canvas = box.stage.childNodes[0].childNodes[0]; fireWindow("keydown", { key: " ", target: canvas, preventDefault() {} }); for (const key of ["i", "e", "s", "2", "3", "4"]) { fireWindow("keydown", { key, target: canvas, preventDefault() {} }); await wait(3000); } box.signal.fire("abort"); await wait(100); gone(box); } },
  clean_files() {
    for (const name of ["clicker", "clicker-view", "clicker-crowd", "clicker-firms"]) { const code = readFileSync(new URL(`../spamdizzle/static/${name}.js`, import.meta.url), "utf-8"); assert.doesNotMatch(code, /innerHTML\s*=|insertAdjacentHTML|\beval\(|localStorage|sessionStorage|indexedDB|https?:/); }
    assert.doesNotMatch(readFileSync(new URL("../spamdizzle/static/clicker.js", import.meta.url), "utf-8"), /Math\.random|document|window/);
  },
});
for (const [name, test] of Object.entries(tests)) {
  try { await test(); } catch (error) { process.stdout.write(`${name}: ${error.stack}\n`); process.exitCode = 1; }
}
