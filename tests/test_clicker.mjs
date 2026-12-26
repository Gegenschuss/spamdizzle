// Klickbetrug, der Betrieb: node tests/test_clicker.mjs. Erst die Regeln, dann ein paar Besuche auf der Bühne aus Pappe.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { $, clock, errors, fireWindow, load, run, waitingFrames, windowListeners } from "./stage.mjs";

const { EXTRA, FIRMS, FLOORS, HARD, HOME, LAST, PACTS, SHAPE, SHOWS, SINCE, SOUP, SPELLS, STAFF, TIERS, VOWS, Works, sane } = await import("../spamdizzle/static/clicker.js");
const HOUR = 3600, near = (a, b, why) => assert.ok(Math.abs(a - b) <= Math.abs(b) * 1e-9 + 1e-6, `${why}: ${a} statt ${b}`);
const minimal = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
/** Spielt, bis firms Firmen pleite sind. own: Klickt der Bot auch selbst? greedy: kauft immer das Teuerste, was gerade geht */
function works({ own = false, greedy = false, seed = 3, stars = 216, saved = null, firms = LAST, most = 3e4, watch = () => {} } = {}) {
  const random = minimal(seed * 7 + 1), w = new Works({ stars, seed, saved });
  let t = 0, next = 0, gap = 0, last = 0;
  for (let on = true; w.firm <= firms && t < most; t += .1) {
    if (w.waiting === "finale") w.finish(1); else if (w.waiting) w.release(1);
    if (own) {
      if (random() < .01) on = random() < .6;
      w.at = on ? random() < .4 ? [...w.link] : [w.spot[0] + 100, w.spot[1] + 60] : null; w.hold(on);
      for (const one of w.things) if (one.kind === "gold" && one.age > 2.5 && one.n % 5 < 3) w.grab(one);
      if (random() < .006) for (const spell of SPELLS) if (w.cast(spell)) { w.release(1); break; }
    }
    watch(w, w.step(.1), t);
    if (t <= next) continue;
    next = t + 2.5 * (.7 + random() * .6);
    for (let n = 0; n < 3; n++) {
      const { advice } = w, can = advice.filter(([, price]) => price <= w.money), pick = greedy ? can.sort((a, b) => b[1] - a[1])[0] : random() < .85 ? advice[0] : can[0];
      if (!pick || pick[1] > w.money || !pick[2]()) break;
      gap = Math.max(gap, t - last); last = t;
    }
  }
  return { w, t, gap };
}
const JUNK = [undefined, null, "", "Betrieb", 7, NaN, true, [], [1], {}, { v: 2 }, { v: "1" }, () => 1];
/** Ein Betrieb mitten im Leben */
const middle = (more = {}) => new Works({ stars: 216, seed: 4, saved: { ...works({ firms: 6 }).w.save(1e12), part: .4, ...more } });

const TESTS = {
  // --- Speichern ---
  save_and_load() {
    for (const firms of [1, 5, 9]) {
      const one = works({ firms }).w, text = JSON.stringify(one.save(1.7e12)), other = new Works({ saved: JSON.parse(text), stars: 216 });
      assert.equal(JSON.stringify(other.save(1.7e12)), text);
      near(other.flow, one.flow, "Ertrag"); assert.ok(Math.abs(other.price(3) / other.course / (one.price(3) / one.course) - 1) < 1e-6, "Preis");
    }
  },
  shape_fits_the_frame() {   // was der Rahmen annimmt: höchstens 40 Felder, 99 Einträge, 1e30, Namen aus Kleinbuchstaben
    const all = Object.entries(SHAPE);
    assert.ok(all.length <= 40 && JSON.stringify(middle().save(1.7e12)).length < 1500);
    for (const [key, [low, high, , long = 0]] of all) assert.ok(/^[a-z]{1,12}$/.test(key) && low <= high && high <= 1e30 && long <= 99, key);
    for (const key of ["v", "runs", "firm", "sum"]) assert.ok(key in SHAPE, key);
    assert.equal(SHAPE.staff[3], STAFF.length); assert.equal(SHAPE.tier[3], STAFF.length); assert.equal(SHAPE.extra[3], EXTRA.length);
  },
  sane_against_junk() {
    for (const junk of JUNK) assert.equal(sane(junk), null);
    const good = middle().save(5);
    for (const key of Object.keys(SHAPE)) for (const junk of [...JUNK, -1, -1e300, 1e300, Infinity, -Infinity, .5, "9", [NaN, "3", -5, 1e99, {}], Array(500).fill(7)]) {
      const one = sane({ ...good, [key]: junk });
      if (key === "v") { if (junk !== 1) assert.equal(one, null); continue; }
      assert.deepEqual(sane(one), one, key);
      for (const [name, [low, high, whole, long]] of Object.entries(SHAPE)) for (const n of long ? one[name] : [one[name]]) assert.ok(Number.isFinite(n) && n >= low && n <= high && (!whole || Number.isInteger(n)), `${key} -> ${name}: ${n}`);
      const w = new Works({ saved: one, stars: junk });
      for (let i = 0; i < 10; i++) { w.step(.1); if (w.waiting) w.finish(junk); }
      for (const n of [w.money, w.sum, w.flow, w.done, w.price(0), w.score, w.medal]) assert.ok(Number.isFinite(n), `${key}: ${n}`);
    }
    assert.deepEqual(Object.keys(sane({ ...good, eaten: 12, fremd: "x" })), Object.keys(SHAPE));
  },
  same_seed_same_game() {
    const [a, b] = [1, 2].map(() => JSON.stringify(works({ own: true, firms: 2, seed: 9 }).w.save(0)));
    assert.equal(a, b);
  },

  // --- Weg sein und echter Spam ---
  away() {
    const { flow } = middle(), earned = seconds => { const w = middle(), { money, sum, firm } = w, { time, much } = w.away(seconds); near(w.money - money, much, "Pfand"); assert.equal(w.sum, sum); assert.equal(w.firm, firm); assert.ok(w.done < 1); return [time, much]; };
    for (const none of [0, -5, -1e9, NaN, -Infinity, undefined, "60"]) assert.deepEqual(earned(none), [0, 0]);
    near(earned(300)[1], flow * 150, "fünf Minuten"); near(earned(8 * HOUR)[1], flow * 4 * HOUR, "acht Stunden");
    for (const long of [72 * HOUR, 1e12]) assert.deepEqual(earned(long), earned(8 * HOUR));
    assert.deepEqual(earned(Infinity), [0, 0]);
  },
  last_blow_is_seen() {   // Wegsein und Spam bringen eine Firma nie ganz um
    for (let firm = 1; firm <= LAST; firm++) {
      const w = middle({ firm, part: .9 });
      w.away(8 * HOUR); w.feed(1e9); w.away(8 * HOUR);
      assert.ok(w.firm === firm && w.done > .9 && w.done < .9999 && !w.waiting, `Firma ${firm}: ${w.done}`);
      w.earn(w.whole * .1); if (firm % 4 === 0) { assert.equal(w.waiting, "finale"); w.finish(0); }
      assert.ok(w.firm === firm + 1 && w.events.some(({ kind }) => kind === "fall"), `Firma ${firm} fällt nicht`);
    }
  },
  real_spam() {
    const w = middle(), { flow, money } = w;
    assert.equal(w.feed(3).took, 3); near(w.money - money, flow * 90, "drei Mails");
    const old = w.money, { all, took, much } = w.feed(500);
    assert.deepEqual([all, took, w.mails], [500, 20, 503]); near(much, flow * 600, "zwanzig Mails"); near(w.money - old, much, "Pfand");
    for (const junk of [0, -3, NaN, undefined, "x"]) assert.equal(w.feed(junk).took, 0);
  },

  // --- Durchspielen ---
  playable_and_never_stuck() {
    const human = works({ own: true }), lazy = works(), greedy = works({ greedy: true });
    for (const [name, { w, gap }] of Object.entries({ human, lazy, greedy })) { assert.ok(w.won, `${name} wird nicht fertig`); assert.ok(gap < 100, `${name}: ${Math.round(gap)} s nichts zu kaufen`); }
    assert.ok(human.t > 40 * 60 && human.t < 65 * 60, `Mensch: ${Math.round(human.t / 60)} min`);
    assert.ok(lazy.t / human.t < 1.7, `ohne Klicken ${(lazy.t / human.t).toFixed(2)}-mal so lang`);
    assert.ok(greedy.t < 2.5 * HOUR, `wer nie spart und nie klickt: ${Math.round(greedy.t / 60)} min`);
    assert.equal(human.w.medal, 3); near(human.w.first, human.w.time, "erstes Durchspielen");
    assert.ok(human.w.score > 1000 && human.w.score < 1e7);
  },
  no_stars_needed() { const { w, t } = works({ own: true, stars: 0 }); assert.ok(w.won && t < 2 * HOUR, `${Math.round(t / 60)} min`); },
  sum_and_runs_never_fall() {
    let last = 0, floors = 0;
    const watch = (w, events) => { assert.ok(w.sum >= last); last = w.sum; floors += events.filter(({ kind }) => kind === "floor").length; };
    const { w } = works({ own: true, watch });
    assert.equal(floors, LAST * (FLOORS - 1));
    const { sum, first, mails } = w;
    assert.ok(w.bankrupt());
    assert.deepEqual([w.runs, w.sum, w.first, w.mails, w.firm, w.money, w.many, w.auto, w.scene], [1, sum, first, mails, 1, 0, 0, 1, w.scene]);
    works({ saved: w.save(0), firms: 3, watch });
  },
  bankruptcy() {
    const w = middle(); assert.equal(w.bankrupt(), false);
    const time = runs => works({ own: true, saved: { v: 1, runs, auto: 1 } }).t, all = [1, 2, 5, 6, 20].map(time);
    assert.ok(all[0] < 35 * 60 && all[1] < all[0] && all[2] < all[1], all.map(Math.round).join()); assert.ok(all[4] > all[3] * .9 && all[4] < 25 * 60, all.map(Math.round).join());
    const at = runs => new Works({ saved: { v: 1, runs, firm: 5 } });
    assert.deepEqual([0, 1, 2].map(runs => at(runs).rules.length), [1, 1, 2]);
    for (let firm = 1; firm <= LAST; firm++) { const one = new Works({ saved: { v: 1, runs: 2, firm } }); for (const rule of one.rules) assert.ok(STAFF.indexOf(rule) < one.known, `Firma ${firm} wirbt für ${rule}, das gibt es dort nicht`); }
    assert.deepEqual([2, 3].map(runs => new Works({ saved: { v: 1, runs, firm: 12 } }).known), [12, 13]);
    assert.ok(at(HARD).whole > at(HARD - 1).whole && at(1).whole === at(0).whole);
    assert.ok(Number.isFinite(at(1e6).whole) && at(1e6).whole <= 1e28);
  },
  orders_from_the_liquidator() {   // ab der zweiten Insolvenz: ein Leben lang auf etwas verzichten, hinterher für immer mehr davon
    const at = (what, more = {}) => new Works({ saved: { ...middle({ runs: 2, firm: 9, money: 1e30, soup: 0 }).save(1), vow: VOWS.indexOf(what) + 1, ...more } }), paid = (...names) => at("", { vows: names.reduce((bits, name) => bits | 1 << VOWS.indexOf(name), 0) }), free = at(""), i = STAFF.indexOf("bots");
    assert.deepEqual(new Works({ saved: { v: 1, firm: 13, runs: 0 } }).terms, []); assert.deepEqual(new Works({ saved: { v: 1, firm: 12, runs: 3 } }).terms, []);
    let w = new Works({ saved: { v: 1, firm: 13, runs: 1 } }); const seen = [];
    while (w.terms.length) { const [what] = w.terms; seen.push(what); assert.ok(w.bankrupt(what)); assert.equal(VOWS[w.vow - 1], what); w = new Works({ saved: { ...w.save(1), firm: 12, part: .5 } }); assert.ok(!w.did(what)); w.eaten = w.whole; w.fall(1); assert.ok(w.did(what)); }
    assert.deepEqual(seen, VOWS); assert.equal(w.vows, 2 ** VOWS.length - 1); assert.ok(w.bankrupt("bare")); assert.equal(w.vow, 0, "nur was zur Wahl steht"); assert.equal(w.vows, 2 ** VOWS.length - 1);
    const over = new Works({ saved: { v: 1, runs: 2, vow: 1, vows: 1, firm: 13 } }); assert.ok(over.won && !over.sworn("hands") && over.hand > 0 && over.room(i) > 0, "nach dem Sieg ist sie abgegolten");
    const strict = at("power"), had = strict.staff[i]; assert.ok(!strict.buy(i) && !strict.buy(i, Infinity) && strict.staff[i] === had && strict.buy(0)); near(paid("power").strength(i), 3 * free.strength(i), "Maschinen"); assert.equal(paid("power").strength(0), free.strength(0));
    const idle = at("hands"), { sum } = idle; idle.at = [...idle.spot]; assert.ok(!idle.press() && idle.hand === 0 && !idle.cast("IDLE")); assert.equal(idle.sum, sum); near(paid("hands").hand, 3 * free.hand, "Klicks"); assert.ok(free.cast("IDLE"));
    assert.ok(!idle.offers.some(({ kind }) => kind === "fork")); idle.show = null; for (let n = 0; n < 900; n++) idle.step(.1); assert.ok(!idle.things.some(({ kind }) => kind === "gold"));
    const rare = at("scarce"); assert.ok(rare.price(0) > free.price(0)); const n = rare.most(9); rare.money = rare.price(9, n || 1); assert.equal(rare.most(9), n || 1); const fresh = new Works({ saved: { v: 1, runs: 3, vows: 4 } }); const said = fresh.step(.1); assert.equal(fresh.staff[0], 10); assert.deepEqual(said.filter(one => one.kind === "buy").map(({ from, to }) => [from, to]), [[0, 10]]);
    assert.ok(at("bare").offers.every(({ kind }) => kind === "staff")); near(paid("bare").offers.find(({ kind }) => kind === "all").price * 2, free.offers.find(({ kind }) => kind === "all").price + 1, "halber Preis");
    const life = vow => works({ own: true, saved: { v: 1, runs: 2, vow } }).t, bare = life(0); for (const vow of VOWS.map((_, n) => n + 1)) { const t = life(vow); assert.ok(t > bare * 1.05 && t < bare * 3, `${VOWS[vow - 1]}: ${Math.round(t)} statt ${Math.round(bare)} s`); }
  },
  clerk_buys_alone() {
    const saved = { v: 1, runs: 1, auto: 1 }, w = new Works({ saved }), off = new Works({ saved: { ...saved, auto: 0 } });
    for (let i = 0; i < 1200; i++) { w.step(.1); off.step(.1); }
    assert.ok(w.many > 10); assert.equal(off.many, 0);
  },

  // --- Einzelheiten ---
  bosses_wait_for_the_blow() {
    for (const junk of [0, 1, 2, null, undefined, NaN, 99, "x"]) {
      const w = middle({ firm: 4, part: .999 });
      while (!w.waiting) w.step(.1);
      const { sum } = w; w.step(5); assert.equal(w.sum, sum);
      w.finish(junk); assert.equal(w.firm, 5);
    }
  },
  buying() {
    const w = middle(), i = 2; w.money = 1e12;
    let one = 0; const many = w.price(i, 10), copy = new Works({ saved: w.save(0), stars: 216 });
    for (let n = 0; n < 10; n++) { one += copy.price(i); copy.staff[i]++; }
    assert.ok(Math.abs(one - many) < 12, `${one} gegen ${many}`);
    const top = w.most(i); assert.ok(w.price(i, top) <= w.money && w.price(i, top + 1) > w.money);
    const old = w.staff[i], left = w.money - w.price(i, top); assert.ok(w.buy(i, Infinity)); assert.equal(w.staff[i], old + top); near(w.money, left, "Rest");
    w.money = 0; for (const bad of [0, -1, 12, 99, NaN, undefined]) assert.equal(w.buy(bad), false);
    assert.equal(w.build("oma9"), false);
  },
  upgrades_all_come() {
    const { w } = works(); assert.ok(w.extra.every(Boolean) || w.offers.length, "Ausbauten fehlen");
    w.money = 1e30; w.staff = w.staff.map((_, i) => i < 12 ? 100 : 0);
    for (let n = 0; n < 200 && w.offers.length; n++) assert.ok(w.build(w.offers[0].id));
    assert.ok(w.extra.every(Boolean)); assert.ok(w.tier.slice(0, 12).every(n => n === TIERS.length));
    near(w.strength(0), 100 * 2 ** TIERS.length * w.bonus, "Oma voll ausgebaut");
  },
  link_needs_a_hand() {   // weder das Maskottchen noch das ruhende Fadenkreuz treffen den Link
    const w = new Works({ seed: 2 }); let spots = 0; w.hold(true);
    for (let i = 0; i < 1200; i++) for (const one of w.step(.1)) spots += Number(Boolean(one.spot));
    assert.equal(spots, 0);
    w.at = [...w.link]; assert.ok(w.onLink); w.at = null; w.steer(1, 0); w.aim = [...w.link]; assert.ok(w.onLink);
  },
  tricks_block_nothing() {
    for (const trick of ["cookie", "captcha", "decoy", "price"]) {
      const w = middle(); w.strike(trick, 3);
      const { sum } = w; w.at = [...HOME]; w.last = -9; assert.ok(w.press()); w.money = 1e12; assert.ok(w.buy(0)); w.step(1); assert.ok(w.sum > sum);
      for (let i = 0; i < 400; i++) w.step(.1);
      assert.ok(!w.dull || w.dull.until > w.clock); assert.ok(!w.block || w.block.until > w.clock, trick);
    }
  },
  big_events() {   // zweimal je Firma, in der letzten auf jeder Etage, nie neben einer Schikane, und wer nur zusieht, verliert nichts
    const seen = {}, idle = works({ firms: LAST, watch: (w, events) => {
      assert.ok(!w.show || !w.block && !w.memo);
      for (const { kind, name, won, much } of events) { if (kind === "show") (seen[w.firm] ??= []).push(name); if (kind === "shown") assert.ok(!won && much === 0); }
    } });
    assert.deepEqual(Object.keys(seen).map(Number), Object.keys(SHOWS).map(name => FIRMS.findIndex(([one]) => one === name) + 1)); assert.ok(Object.values(seen).every((names, i, { length }) => names.length <= (i === length - 1 ? FLOORS - 1 : 2) && names.every(name => name === names[0])), JSON.stringify(seen));
    assert.ok(Object.values(seen).filter(names => names.length === 2).length >= 5, JSON.stringify(seen)); assert.ok(!("show" in idle.w.save(1)) && !("due" in idle.w.save(1)));
    for (const name of Object.keys(SHOWS)) for (const eager of [true, false]) {
      const firm = FIRMS.findIndex(([one]) => one === name) + 1, w = middle({ firm, part: .3 }), all = []; w.due = true; w.nextMemo = 1e9; w.at = [...HOME];
      for (let i = 0; i < 400; i++) {
        w.eaten = w.whole * .3; if (i) w.due = false; all.push(...w.step(.05));
        if (eager && w.show?.way === "rush") w.press(true);
        if (eager) for (const one of w.things) if (one.kind === "prop" && one.age > .5) w.grab(one);
      }
      const end = all.filter(({ kind }) => kind === "shown"), got = all.filter(({ kind }) => kind === "prop");
      assert.equal(end.length, 1); assert.equal(end[0].won, eager, name); assert.equal(got.length, eager ? SHOWS[name][1] : 0); assert.ok(!w.things.some(({ kind }) => kind === "prop") && !w.show);
      const paid = got.reduce((sum, { much }) => sum + much, end[0].much); assert.ok(paid <= w.flow * 60, `${name}: ${paid / w.flow} s`);
    }
    const w = middle({ firm: 6, part: .3 }); w.due = true; w.step(.1); assert.ok(w.show); w.earn(w.whole); assert.ok(!w.show && !w.due && w.firm === 7);   // pleite mitten im Ereignis
  },
  works_meeting() {   // nach der dritten, sechsten und neunten Firma, zwei verschiedene zur Wahl, auch nach dem Neuladen dieselben, und bis zur Insolvenz
    const w = middle({ firm: 3 }); assert.deepEqual([w.meeting, w.agenda, w.vote(0)], [-1, [], false]);
    w.firm = 4; const { agenda } = w; assert.equal(new Set(agenda).size, 2); assert.ok(agenda.every(one => PACTS.includes(one)));
    assert.deepEqual(new Works({ stars: w.stars, saved: JSON.parse(JSON.stringify(w.save(1))) }).agenda, agenda); assert.ok(!w.vote(2) && w.vote(1) && w.agreed(agenda[1]) && !w.agreed(agenda[0])); assert.equal(w.meeting, -1);
    w.firm = 10; assert.equal(w.meeting, 1); assert.ok(!w.agenda.includes(agenda[1])); w.vote(0); w.vote(0); assert.deepEqual([w.meeting, new Set(w.pact).size, w.pact.includes(0)], [-1, 3, false]);
    w.firm = 13; assert.ok(w.bankrupt()); assert.deepEqual(w.pact, [0, 0, 0]);
    const seen = new Set(); for (let stars = 0; stars < 60; stars++) for (const one of new Works({ stars, saved: { ...w.save(1), firm: 5, pact: [0, 0, 0] } }).agenda) seen.add(one); assert.equal(seen.size, PACTS.length);
    const with_ = name => middle({ firm: 6, part: .3, pact: [PACTS.indexOf(name) + 1, 0, 0] }), plain = middle({ firm: 6, part: .3 }); for (const one of [plain, ...PACTS.map(with_)]) one.heap = .5;
    assert.ok(with_("grans").flow > plain.flow && with_("fresh").flow > plain.flow && with_("bulk").price(2) < plain.price(2) && with_("hand").hand > plain.hand && with_("home").away(100).much > plain.away(100).much * 1.5 && with_("party").treat > 1);
    const heaped = with_("messy"); heaped.heap = .5; assert.ok(heaped.boost > plain.boost); const papers = one => { let n = 0; for (let i = 0; i < 3000; i++) { n += one.step(.1).filter(({ kind, what }) => kind === "spawn" && what === "gold").length; if (one.waiting) one.finish(1); } return n; }; assert.ok(papers(with_("front")) > papers(middle({ firm: 6, part: .3 })) * 1.8);
  },
  async voting() {   // die Karte hält alles an, lässt sich mit einem Klick wählen, und wer sich nicht rührt, enthält sich
    const v = await visit({ voted: false, firm: { ...middle({ firm: 7 }).save(Date.now()), scene: 12 } }); await run(1000);
    const choices = () => v.card()?.querySelectorAll(".clicker-pact"); assert.equal(choices().length, 2); choices()[1].click(); await run(1000);
    assert.equal(v.last().pact.filter(Boolean).length, 1); assert.equal(choices().length, 2, "die zweite Versammlung wird nachgeholt");
    await run(33000); assert.equal(v.card(), null); assert.equal(v.last().pact.filter(Boolean).length, 2); v.halt.abort(); await run(50); v.gone();
  },
  /** Wer noch auf die Firma einhämmert, wenn die Karte kommt, wählt nichts aus Versehen, und was beschlossen ist, bleibt stehen, bis es gelesen ist */
  async no_vote_by_accident() {
    const v = await visit({ voted: false, firm: { ...middle({ firm: 4 }).save(Date.now()), scene: 12 } }), choices = () => v.card()?.querySelectorAll(".clicker-pact"), memo = () => { const one = v.root().querySelector(".clicker-memo"); return one.hidden ? "" : one.textContent; };
    for (let i = 0; i < 8; i++) { choices()[0].click(); await run(150); } assert.equal(choices()?.length, 2, "gehämmert");
    let stopped = 0; v.card().fire("keydown", { key: "Enter", repeat: true, preventDefault: () => { stopped++; } }); assert.equal(stopped, 1, "gehaltene Taste");
    await run(800); choices()[1].click(); await run(500); assert.equal(v.card(), null); assert.match(memo(), /^Beschlossen/);
    await run(6000); assert.doesNotMatch(memo(), /^Beschlossen/); assert.ok(memo().length > 20, "danach stellt sich die Firma vor"); v.halt.abort(); await run(50); v.gone();
  },
  async the_clerk_can_be_stopped() {   // nach der ersten Insolvenz kauft jemand von allein ein, also steht da, wie man das abstellt
    const v = await visit({ firm: { ...middle({ firm: 13 }).save(Date.now()), scene: 12 } }), seen = new Set(); await run(500); v.root().querySelector(".clicker-door").click(); await run(800); v.yes(); await run(100); assert.equal(v.last().runs, 1);
    for (let i = 0; i < 40; i++) { await run(500); const one = v.root().querySelector(".clicker-memo"); if (!one.hidden) seen.add(one.textContent); }
    assert.ok([...seen].some(text => text.includes("schickt ihn in die Pause")), [...seen].join(" | ")); v.halt.abort(); await run(50); v.gone();
  },
  alphabet_soup() {   // ab Firma 10: Wer die Diebe laufen lässt, wird schneller, wer sie erwischt, bekommt Finderlohn. Neun gehen hinein, nach der Insolvenz ist der Topf leer.
    const run = (w, seconds, grab) => { const heard = {}; for (let i = 0; i < seconds * 10; i++) { for (const { kind } of w.step(.1)) heard[kind] = (heard[kind] || 0) + 1; if (w.waiting) w.finish(1); const one = w.things.find(({ kind }) => kind === "thief"); if (grab && one?.age > 1) w.grab(one); w.eaten = Math.min(w.eaten, w.whole * .5); } return heard; };
    const early = middle({ firm: 9, part: .1 }); assert.ok(!run(early, 200).soup && !early.soup);
    const w = middle({ firm: 10, part: .1 }), before = w.bonus, heard = run(w, 600); assert.deepEqual([w.soup, heard.soup, heard.caught], [SOUP, SOUP, undefined]); assert.ok(Math.abs(w.bonus / before - 1.18) < .001, w.bonus / before);
    const strict = middle({ firm: 10, part: .1 }), found = run(strict, 300, true); assert.ok(strict.soup === 0 && found.caught > 5); const keys = middle({ firm: 10, part: .1 }); while (!keys.things.some(({ kind, x }) => kind === "thief" && x > 0 && x < 600)) keys.step(.1); keys.things = keys.things.filter(({ kind }) => kind === "thief"); assert.ok(keys.snatch() && !keys.snatch(), "Taste S erwischt ihn auch");
    assert.equal(new Works({ saved: JSON.parse(JSON.stringify(w.save(1))) }).soup, SOUP); w.firm = 13; assert.ok(w.bankrupt()); assert.equal(w.soup, 0);
  },
  async clock_turned_back() {   // Uhr vor, Uhr zurück: Die Zeit gibt es nur einmal, aber eine einmal völlig falsche Uhr sperrt nichts
    for (const [ahead, kept] of [[7 * 36e5, true], [40 * 864e5, false]]) { const at = Date.now() + ahead, v = await visit({ firm: { ...middle({ firm: 7 }).save(at), scene: 12 } }); await run(5000); assert.equal(v.last().at === at, kept); v.halt.abort(); await run(50); v.gone(); }
  },
  link_streak() {   // fünf eigene Treffer in vier Sekunden, dann eine Pause. Gehalten zählt nicht.
    const w = middle({ firm: 6, part: .3 }), hit = auto => { w.at = [...w.link]; w.last = -9; return w.press(auto); };
    for (let i = 0; i < 12; i++) { hit(true); w.step(.2); } assert.equal(w.frenzy, 0);
    const { boost } = w; for (let i = 0; i < 5; i++) { hit(false); w.step(.2); } assert.ok(w.frenzy > 7 && w.boost > boost * 1.9, `${w.frenzy}`);
    for (let i = 0; i < 90; i++) w.step(.1); assert.equal(w.frenzy, 0); for (let i = 0; i < 8; i++) { hit(false); w.step(.2); } assert.equal(w.frenzy, 0, "erst eine Pause");
  },
  last_floor_is_faster() {
    const at = (firm, part) => middle({ firm, part }).boost; assert.ok(Math.abs(at(6, .85) / at(6, .5) - 2) < 1e-9); assert.equal(at(2, .85), at(2, .5)); assert.equal(at(13, .85), at(13, .5));
  },
  spells_rest_through_a_reload() {
    const w = middle({ firm: 7 }); w.step(.1); assert.ok(w.cast("IDLE")); w.release(1); const again = new Works({ saved: JSON.parse(JSON.stringify(w.save(1))) }); again.step(.1); assert.ok(!again.cast("IDLE") && again.cast("EXPUNGE"));
    const twice = middle({ firm: 13, runs: 2, auto: 0 }); assert.ok(twice.bankrupt()); assert.equal(twice.auto, 0, "der Prokurist bleibt aus"); const first = middle({ firm: 13, runs: 0, auto: 0 }); first.bankrupt(); assert.equal(first.auto, 1);
  },
  nothing_comes_too_early() {
    const w = works({ firms: 1 }).w; assert.deepEqual(Object.keys(SINCE).filter(what => w.has(what)).sort(), ["IDLE", "gold", "letter"]);
    assert.equal(new Works({}).known, 1); assert.equal(FIRMS.length, LAST + 1);
  },

  // --- Auf der Bühne ---
  async numbers_never_nan() {
    const { firms: { count, digits, inflate, short, unit } } = await open();
    for (const junk of [NaN, undefined, null, -5, -Infinity, "x", 0]) { assert.equal(digits(junk), "0"); assert.equal(short(junk), "0"); }
    for (let e = -2; e < 40; e += .01) { const text = short(10 ** e) + unit(10 ** e); assert.ok(!/NaN|undefined|∞.*∞|1\.000 [kMGTPEZY]|Infinity/.test(text), `1e${e.toFixed(2)}: ${text}`); }
    assert.ok(short(Infinity) && unit(Infinity)); assert.equal(short(999999), "1 M"); assert.equal(short(9999), "9.999");
    for (const n of [1e21, 1e24, 1e27, 1e30, 1e33]) assert.ok(short(n).length < 8 && unit(n));
    // Inflation: nur die Anzeige, ab der neunten Firma je eine Stufe, nach einer Insolvenz eine mehr
    assert.deepEqual([inflate(8, 0), short(5)], [false, "5"]);
    assert.deepEqual([inflate(9, 0), short(5), count(5), inflate(9, 0)], [true, "5.000", "5", false]);
    inflate(LAST, 0); assert.match(unit(FIRMS[LAST - 1][1]), /Dosillionen/);
    inflate(LAST + 1, 0); assert.match(unit(FIRMS[LAST][1]), /Rülpsillionen/);
    inflate(LAST + 1, 7); assert.match(short(FIRMS[LAST][1]), /^1 ∞$/); assert.ok(short(FIRMS[LAST][1] * 40).length < 8);
    assert.deepEqual([inflate(1, 0), short(5)], [false, "5"]);
  },
  async first_visit() {
    const v = await visit();
    assert.ok(v.card().textContent.includes("Dein Betrieb")); assert.deepEqual(v.scenes, [1]);
    await run(800); v.yes(); await run(2000);
    assert.equal(v.count(), 0); await run(16000);
    v.tiles()[0].click(); assert.equal(v.count(), 1); assert.equal(v.last().staff[0], 1);   // jeder Kauf wird gleich gespeichert
    fireWindow("keydown", { key: " ", target: v.field() }); await run(3000); fireWindow("keyup", { key: " " });
    const kept = v.stored.length; v.halt.abort(); await run(50);
    assert.equal(v.stored.length, kept + 1); assert.equal(v.out, null); v.gone();
  },
  async coming_back() {
    const firm = middle().save(Date.now() - 8 * HOUR * 1000), v = await visit({ firm, mails: 7 });
    assert.ok(v.card().textContent.includes("Während du weg warst") && v.card().textContent.includes("7 echte Spammails"), v.card().textContent);
    assert.ok(v.last().money > firm.money && v.last().firm === firm.firm && v.last().mails === firm.mails + 7);
    await run(800); v.yes(); await run(500); v.halt.abort(); await run(50); v.gone();
    const soon = await visit({ firm: { ...firm, at: Date.now() - 20000 } }); assert.equal(soon.card(), null); soon.halt.abort(); await run(50); soon.gone();
    const ahead = await visit({ firm: { ...firm, at: Date.now() + 1e9 } }); assert.equal(ahead.card(), null); assert.ok(ahead.last().money < firm.money * 1.02, "Uhr zurück"); ahead.halt.abort(); await run(50); ahead.gone();
  },
  /** Wer zum ersten Mal hier ist, sieht, was zu tun ist: Die Kachel winkt, sobald sie bezahlbar ist, und oben steht, wie lange es noch drei Sterne gibt */
  async first_minute_is_clear() {
    const v = await visit({ firm: { ...middle().save(Date.now()), firm: 1, runs: 0, part: 0, money: 0, sum: 0, time: 65, staff: [], tier: [], extra: [], scene: 1, auto: 0 } }), tile = () => v.root().querySelectorAll(".clicker-buy")[0];
    await run(200); const [first] = v.aims; assert.deepEqual([first[0], first[1].length, first[3]], ["Sterne", 3, "noch 54 min"]);
    for (let i = 0; i < 200 && !tile().classList.contains("clicker-first"); i++) await run(100);
    assert.ok(tile().classList.contains("clicker-first")); assert.match(document.querySelector(".clicker-memo").textContent, /^OmaKostet 12 Pfand\./);
    tile().click(); await run(300); assert.ok(!tile().classList.contains("clicker-first")); v.halt.abort(); await run(50); v.gone();
  },
  /** Der erste Buchstabendieb wird erklärt */
  async the_thief_is_explained() {
    const v = await visit({ firm: { ...works({ firms: 8 }).w.save(Date.now()), firm: 9, runs: 0, scene: 12, soup: 0, part: .985 } }), said = [], memo = document.querySelector(".clicker-memo");
    for (let i = 0; i < 1500 && !said.some(text => text.includes("Omas Suppe")); i++) { await run(100); if (!memo.hidden && said.at(-1) !== memo.textContent) said.push(memo.textContent); }
    v.halt.abort(); await run(50); v.gone();
    assert.match(said.at(-1), /^Gut zu wissenPraktikanten klauen Buchstaben/);
  },
  /** Ab dem zweiten Leben hält der letzte Schlag nicht mehr auf, und von der Siegkarte geht es gleich zur Insolvenz */
  async later_lives_are_quicker() {
    const over = async runs => { const v = await visit({ firm: { ...middle({ runs }).save(Date.now()), firm: 12, part: .999999999, scene: 12, auto: 0 }, strength: 2 }); let waited = 0; while (!v.out && waited < 12000) { await run(100); waited += 100; } assert.ok(v.out?.won); v.gone(); return [v, waited]; };
    const [one, long] = await over(0), [two, short] = await over(1);
    assert.deepEqual([one.finales, two.finales], [1, 0]); assert.ok(short < long - 1200, `${short} ${long}`);
    const third = await visit({ firm: two.last(), bust: true });
    assert.match(third.card().textContent, /^Insolvenz anmelden\?Alles weg, wie beim letzten Mal\. .* 3-mal so viel\./);
    third.card().querySelector(".clicker-no").click(); assert.ok(third.card().classList.contains("clicker-early"), "blass, solange es nicht zählt");
    await run(800); assert.ok(!third.card().classList.contains("clicker-early")); third.card().querySelector(".clicker-no").click(); await run(300);
    assert.deepEqual([third.card(), third.last().runs], [null, 1]); third.halt.abort(); await run(50); third.gone();   // man darf es sich noch anders überlegen
  },
  async all_twelve_then_bankruptcy() {
    const v = await visit({ firm: { ...middle().save(Date.now()), firm: 12, part: .999999999, scene: 11 }, strength: 2 });
    await run(12000);
    assert.deepEqual(v.scenes, [12]); assert.equal(v.finales, 1);
    assert.ok(v.out?.won && v.out.stars >= 1 && v.out.stars <= 3 && v.out.score > 0 && v.out.score <= 1e7 && v.out.lines.length <= 3, JSON.stringify(v.out));
    assert.equal(v.rated.at(-1), v.out.stars); assert.ok(v.rated.slice(0, -2).includes(undefined)); v.gone();
    const again = await visit({ firm: v.last() });
    await run(500); again.root().querySelector(".clicker-door").click(); assert.ok(again.card()); again.yes(); assert.ok(again.card(), "zu früh, das galt noch der Firma"); await run(800); again.yes(); await run(3000);
    assert.equal(again.last().runs, 1); assert.equal(again.last().firm, 1); assert.ok(again.last().sum >= v.last().sum); again.halt.abort(); await run(50); again.gone();
    // Ab der zweiten Insolvenz gibt es eine Auflage zur Wahl, und sie steht hinterher auf der Schlusskarte
    const third = await visit({ firm: { ...v.last(), runs: 1 } }); await run(500); third.root().querySelector(".clicker-door").click(); await run(800); third.yes(); await run(800);
    const choice = third.root().querySelectorAll(".clicker-pact"); assert.equal(choice.length, 2); choice[1].click(); await run(3000); assert.equal(VOWS[third.last().vow - 1], "power"); third.halt.abort(); await run(50); third.gone();
    const kept = await visit({ firm: { ...middle({ runs: 2 }).save(Date.now()), firm: 12, part: .999999999, scene: 12, vow: 2 }, strength: 1 }); await run(12000); assert.ok(kept.out.lines.length <= 3 && kept.out.lines[2].includes("Stromausfall"), JSON.stringify(kept.out)); assert.equal(kept.last().vows, 2); kept.gone();
  },
  async leaving_any_time() {   // auch während einer Karte, eines Zaubers und des letzten Schlags
    for (const [firm, act] of [[undefined, () => {}], [middle().save(Date.now()), v => v.root().querySelector(".clicker-idle").click()], [{ ...middle().save(Date.now()), firm: 4, part: .999999, scene: 4 }, () => run(2000)]]) {
      const v = await visit({ firm, slow: true }); await act(v); await run(300); v.halt.abort(); await run(300); assert.equal(v.out, null); await run(9000); v.gone();
    }
  },
  async hidden_tab() {
    const v = await visit({ firm: { ...middle().save(Date.now()), scene: 12 } }); await run(500);
    const real = Date.now, { money } = v.last(), kept = v.stored.length;
    document.hidden = true; await run(5000); assert.equal(v.stored.length, kept);
    Date.now = () => real() + 600000; document.hidden = false; await run(200); Date.now = real;
    assert.ok(v.card()?.textContent.includes("10 Minuten"), v.card()?.textContent); assert.ok(v.last().money > money);
    // Liegt beim Weggehen eine Karte darüber, wird die Zeit gutgeschrieben, sobald sie weg ist
    const had = v.last().money; let ahead = 1200000; document.hidden = true; await run(200); Date.now = () => real() + ahead; document.hidden = false; await run(200);
    ahead += 3600000; await run(200); await run(800); v.yes(); await run(300); Date.now = real;
    assert.ok(v.card()?.textContent.includes("70 Minuten"), v.card()?.textContent); assert.ok(v.last().money > had * 1.0001); v.halt.abort(); await run(50); v.gone();
  },
  shop_beside_the_stage() {   // Telefon quer: Das Regal steht neben der Bühne, und die Nachrichten stehen überall außerhalb. Schneidet die Bühne ab, was übersteht, kann man nichts kaufen und nichts lesen.
    const css = readFileSync(new URL("../spamdizzle/static/game.css", import.meta.url), "utf8"), [root] = css.match(/^\.clicker-root \{[^}]*/m);
    assert.ok(!root.includes("overflow") && /^\.arena:has\(\.clicker-root\) \{ overflow: visible/m.test(css) && css.includes(".clicker-shop { left: calc(100%"));
    for (const [rule] of css.matchAll(/\.clicker-block \{[^}]*/g)) if (/left/.test(rule)) assert.ok(/(left|bottom): calc\(100% \+/.test(rule), "über den Leuten: " + rule);
  },
  sources_are_clean() {
    for (const name of ["clicker.js", "clicker-view.js", "clicker-crowd.js", "clicker-firms.js"]) {
      const text = readFileSync(new URL("../spamdizzle/static/" + name, import.meta.url), "utf8");
      assert.ok(!/innerHTML\s*=|insertAdjacentHTML|\beval\(|localStorage|sessionStorage|indexedDB|https?:/.test(text), name);
      if (name === "clicker.js") assert.ok(!/Math\.random|document|window/.test(text), name);
    }
  },
};

/** Frisch geladene Module auf einer leeren Bühne */
async function open() {
  const { folder } = await load(), get = name => import(pathToFileURL(join(folder, name)));
  globalThis.document.hidden = false;
  return { view: await get("clicker-view.js"), firms: await get("clicker-firms.js"), art: await get("art.js") };
}
/** Ein Besuch im Betrieb. firm: was gespeichert war, mails: so viel echter Spam wartet schon, slow: Minispiele werden nie fertig */
async function visit({ firm = null, mails = 0, strength = 1, slow = false, voted = true, bust = false } = {}) {
  if (firm && voted) firm.pact = [6, 7, 8];   // sonst käme erst die Betriebsversammlung
  const { view } = await open(), before = windowListeners(), stage = document.createElement("div"), halt = new AbortController(), face = document.createElement("canvas");
  Object.assign(stage, { clientWidth: 390 }); face.width = face.height = 200; $("view-spiel").append(stage);
  const quiet = new Proxy({}, { get: () => () => {} }), v = { halt, stored: [], rated: [], scenes: [], aims: [], finales: 0, out: undefined };
  const wait = value => slow ? new Promise(() => {}) : Promise.resolve(value);
  view.play(stage, 1, {
    firm, bust, stars: 216, calm: { matches: false }, noise: quiet, some: list => list[0], say() {}, shout() {}, hurry() {}, show: ({ count, score, bar, aims }) => { assert.ok(count >= 0 && score > 0 && bar[0] < bar[1], "Der Rahmen braucht Punkte und Sternmarken"); v.aims.push(aims[0]); }, paused: () => false, face: () => face, signal: halt.signal,
    store: (one, stars) => { assert.ok(view.sane(one)); assert.deepEqual(view.sane(one), one); v.stored.push(one); v.rated.push(stars); }, scene: async i => { v.scenes.push(i); }, fed: take => { if (mails) take(mails); }, spell: () => wait(strength), finale: () => { v.finales++; return wait(strength); },
  }).then(out => { v.out = out; }, error => errors.push(String(error.stack)));
  Object.assign(v, { root: () => stage.querySelector(".clicker-root"), field: () => stage.querySelector(".clicker-field"), tiles: () => stage.querySelectorAll(".clicker-buy"), last: () => v.stored.at(-1), count: () => Number(v.tiles()[0].children[3].hidden ? 0 : v.tiles()[0].children[3].textContent),
    card: () => { const one = stage.querySelector(".clicker-card"); return one && !one.hidden ? one : null; }, yes: () => v.card().querySelector(".clicker-yes").click(),
    gone: () => { assert.equal(stage.children.length, 0, "Reste auf der Bühne"); assert.equal(windowListeners(), before, "Horcher bleiben"); assert.equal(waitingFrames(), 0, "es malt weiter"); stage.remove(); assert.deepEqual(errors, []); } });
  await run(200);
  return v;
}

const only = process.argv[2], from = process.hrtime.bigint();
let failed = 0, count = 0;
for (const [name, test] of Object.entries(TESTS)) {
  if (only && name !== only) continue;
  count++;
  const start = process.hrtime.bigint();
  try { await test(); if (only || process.env.ZEIT) console.log(name, Number(process.hrtime.bigint() - start) / 1e9); } catch (error) { failed++; process.stdout.write(`FEHLER ${name}: ${error.stack.split("\n").slice(0, 5).join("\n")}\n`); }
}
if (failed || only || process.env.ZEIT) console.log(`${count - failed} von ${count} Tests zu Klickbetrug bestanden, ${(Number(process.hrtime.bigint() - from) / 1e9).toFixed(1)} s, Uhr ${Math.round(clock.now / 1000)} s`);
process.exitCode = failed ? 1 : 0;
