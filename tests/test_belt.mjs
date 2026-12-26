// Die Regeln der Fleischbeschau: node tests/test_belt.mjs. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.document = { documentElement: { lang: "de", dataset: {}, classList: { contains: () => false } } };   // belt-view.js braucht beim Laden nur die Sprache
const { BOOKS, CHARGE, EAT, GOLD, HOLD, HOUSE, LAST, NEWS, NOTES, NUGGETS, PASS, SEATS, SICK, SPAM, STEPS, Shift, bars, grade, judge, plan, read, roster } = await import("../spamdizzle/static/belt.js");
const { FACE, MOTIF, SPOT, TAIL, WEAR, because, describe, dress, note, target } = await import("../spamdizzle/static/belt-mails.js");
const { Round, brief, paper } = await import("../spamdizzle/static/belt-view.js");
const { FIRST, LETTERS, next } = await import("../spamdizzle/static/granny.js");
const { dice } = await import("../spamdizzle/static/match.js");

const ALL = Array.from({ length: LAST }, (_, i) => i + 1), BOSSES = [12, 24, 36], ENDLESS = Array.from({ length: 24 }, (_, i) => LAST + 1 + i), named = k => `Level ${k}`;
const deck = shift => [...shift.belt, ...shift.deck], wait = shift => { const said = []; for (let i = 0; i < 400 && shift.state === "play" && !shift.waiting && (shift.wait > 0 || shift.pause > 0 || shift.deaf > 0 || shift.bulletin); i++) said.push(...shift.step(.02)); return said; };
/** Eine Schicht mit genau diesen Mails */
function stack(k, texts, change = {}) {
  const shift = new Shift(k, { seed: 1, change: { spam: texts.length, many: texts.length, goal: 1, news: [], flood: [], notes: [], ...change } });
  shift.ids = 0;
  shift.belt = texts.map((text, n) => shift.make(text, n)); shift.deck = [];
  shift.begin(); wait(shift);
  return shift;
}
const put = (shift, to) => { const taken = shift.decide(to), said = shift.step(0); return [taken, ...said, ...wait(shift)]; }, told = (said, kind) => said.filter(one => one.kind === kind), other = way => way === EAT ? PASS : EAT;

// --- Bots mit Reaktionszeit. Der schwache braucht 1,7 Sekunden und irrt sich bei zwölf von hundert Mails ---
const BOTS = { weak: [1.7, .12], middle: [1.2, .06], strong: [.85, .025] }, row = { from: .22, mark: .28, motif: .55, tail: .75 };
function game(k, bot, seed, more) {
  const shift = new Shift(k, { seed, ...more }), random = dice(seed * 7919 + 13), form = Math.exp((random() + random() + random() - 1.5) * .28), [slow, slip] = BOTS[bot] || [.3, 0], { look, load } = shift.plan;
  let turn = 0, at = 0, id = null;
  shift.begin();
  for (let i = 0; i < 9000 && shift.state === "play"; i++) {
    if (shift.waiting) { const strength = Math.floor(random() * 3); if (shift.waiting === "spell") shift.release(strength); else shift.finish(strength); continue; }
    const mail = shift.front, rules = shift.notes.length;
    if (mail && mail.id !== id) {
      id = mail.id; at = (slow + .1 * rules) * form * (.75 + random() * .5) * (mail.rush ? .7 : 1) * (shift.beam ? .85 : 1) + (look === "lamp" ? .3 : look === "flicker" ? .25 : 0) + (shift.flipped ? .08 : 0);
      if (load) at = Math.max(at * .8, (mail.scan > 0 ? row[mail.field] : 1.15 - row[mail.field]) * load + at * .3);
    }
    if (mail && shift.wait <= 0 && shift.age >= at) {
      const wrong = random() < (slip + .01 * rules + (look === "fade" && at > 2.2 ? .4 : 0) + (shift.flipped ? .015 : 0)) * Math.sqrt(form) * (shift.beam ? .4 : 1), motif = SPAM.includes(mail.motif) ? EAT : PASS, gut = shift.feel(mail);
      if (BOTS[bot] && shift.ready && random() < .5) { shift.cast(); continue; }
      if (BOTS[bot] && wrong && shift.seats && random() < .4) shift.decide(HOLD);
      else shift.decide({ left: EAT, right: PASS, turns: [EAT, PASS][turn++ % 2], gut: gut === 2 ? EAT : gut === 0 ? PASS : motif, motif }[bot] || (wrong ? mail.way === HOLD ? EAT : other(mail.way) : mail.way));
      id = null;
    }
    shift.step(.04);
  }
  assert.notEqual(shift.state, "play", `${named(k)}: ${bot} hängt`);
  return shift;
}
const wins = (k, bot, games, more) => { let won = 0; for (let seed = 1; seed <= games; seed++) won += game(k, bot, seed, more).state === "won"; return won / games; };

const tests = {
  /** Das Arbeitszeugnis passt zu dem, was war, und jede Stufe hat mehr als einen Satz */
  reference() {
    const at = (missed, complaints, best) => grade({ missed, complaints, best });
    assert.deepEqual([at(0, 0, 40), at(1, 1, 8), at(1, 3, 7), at(3, 1, 19), at(2, 2, 0)], [[0, 0], [1, 1], [2, 2], [3, 0], [3, 2]]);
    const said = new Set();
    for (const [missed, complaints] of [[0, 0], [1, 0], [0, 4], [4, 0]]) for (const best of [0, 9, 30]) for (let score = 0; score < 320; score += 10) {
      const lines = paper({ missed, complaints, best, score });
      assert.ok(lines.length === 3 && lines.flat().every(one => typeof one === "string" && one.endsWith(".")));
      for (const [one] of lines) said.add(one);
    }
    assert.equal(said.size, 8 + 6 + 4);
  },
  /** Oma antwortet, wenn ihre Post ankam und keine davon gefressen wurde. Die Briefe kommen der Reihe nach, frühestens alle zwei Level */
  grandma_writes_back() {
    const mails = ["sock", "pill", "sock", "pill"], play = ways => { const shift = stack(4, mails); assert.equal(shift.belt.filter(one => one.note === "oma").length, 2); for (const way of ways) put(shift, way); return shift.dear; };
    assert.deepEqual([play([PASS, EAT, PASS, EAT]), play([PASS, EAT, EAT]), play([])], [true, false, false]);
    const has = (...list) => n => list.includes(n - FIRST);
    assert.deepEqual([next(1, has()), next(2, has()), next(3, has(0)), next(4, has(0)), next(40, has(0, 2)), next(99, () => true)], [-1, 0, -1, 1, 1, -1]);
    assert.ok(LETTERS.length === 16 && FIRST + LETTERS.length < 60 && LETTERS.every(one => one.length < 220) && new Set(LETTERS).size === 16);
    let got = 0;
    for (const k of ALL) if (next(k, n => n < FIRST + got) >= 0) got++;
    assert.equal(got, 16, "Wer kein Level auslässt, hat am Ende alle");
  },
  every_level() {
    for (const k of [...ALL, ...ENDLESS]) {
      const { notes, news, plain, lure, held, spam, many, goal, boss, time, seats, holds, letters } = plan(k), name = named(k), [two, three] = bars(k);
      assert.equal(boss, k > LAST ? (k - LAST) % 5 === 0 : BOSSES.includes(k), name);
      assert.ok(notes.length < 4 && time > 20 && two > 0 && three > two && letters > 1, name);
      for (const one of [...notes, ...news.filter(([, slot, text]) => slot >= 0 && text).map(one => one[2])]) assert.ok(NOTES[one] && note(one).text, `${name}: ${one}`);
      for (const text of [...plain, ...lure, ...held]) { const { motif, from, mark, tail, link } = read(text); assert.ok(MOTIF[motif] && FACE[from] && (!mark || FACE[mark]) && (!tail || TAIL[tail]) && MOTIF[link], `${name}: ${text}`); }
      if (boss) continue;
      assert.equal(goal, spam - (k < 7 ? 3 : 2), name);
      assert.ok(many - spam >= 5 && (many - spam) / many >= .25, `${name}: genug echte Post`);
      assert.ok(!holds || seats === SEATS, `${name}: Ablage`);
    }
  },
  /** Endlos: ruhiger Anfang, jede fünfte Runde ein Endgegner, sonst alles einmal, bevor sich etwas wiederholt, und morgen anders */
  endless_roster() {
    const days = [20813, 20814, 20815].map(day => Array.from({ length: 48 }, (_, i) => roster(i + 1, day)));
    for (const list of days) {
      assert.ok(list.slice(0, 3).every(k => k > 6 && k < 19 && k !== 12), list.slice(0, 3).join());
      assert.deepEqual(list.filter((_, i) => i % 5 === 4), [12, 24, 36, 12, 24, 36, 12, 24, 36]);
      const small = list.filter((_, i) => i % 5 !== 4).slice(0, 27); assert.equal(new Set(small).size, 27);
    }
    assert.notDeepEqual(days[0], days[1]); assert.notDeepEqual(days[1].slice(0, 3), days[2].slice(0, 3)); assert.deepEqual(plan(LAST + 5), plan(LAST + 5)); assert.ok(plan(LAST + 5).boss && !plan(LAST + 1).boss);
  },
  /** Ein Motiv sagt nicht zweimal hintereinander dasselbe */
  subjects_take_turns() {
    for (const k of [6, 10, 13, 22]) { const seen = {}; for (const mail of deck(new Shift(k, { seed: k }))) { const { subject } = dress(mail); if (mail.from === "oma" || mail.wear || mail.copy || mail.tail === "clock") continue; assert.notEqual(subject, seen[mail.motif], named(k)); seen[mail.motif] = subject; } }
  },
  /** Was die Kantine im Endlosmodus auftischt, siehe canteen.js */
  canteen() {
    const plain = new Shift(40, { seed: 3 }), fed = new Shift(40, { seed: 3, sides: { nap: 2, polite: 1, tea: 1, flask: 1 } });
    assert.deepEqual([fed.time - plain.time, fed.letters - plain.letters, fed.ready, plain.ready], [12, 1, true, false]);
    assert.equal(plain.plan.lies - fed.plan.lies, plain.plan.boss ? 0 : 3);
    for (let k = 37; k < 90; k++) assert.ok(new Shift(k, { seed: k, sides: { nap: 9, polite: 9, tea: 9, flask: 9 } }).belt.length, String(k));
  },
  every_deck() {
    for (const k of [...ALL, ...ENDLESS]) for (let seed = 1; seed < 9 && !plan(k).boss; seed++) {
      const shift = new Shift(k, { seed }), mails = deck(shift), { many, spam, holds, flood, lies, first } = shift.plan, name = `${named(k)}, Saat ${seed}`, count = way => mails.filter(one => one.way === way).length;
      assert.deepEqual([mails.length, count(EAT), count(HOLD)], [many, spam, holds], name);
      assert.ok(mails.filter(one => one.lie).length >= lies - 1, `${name}: Finten`);
      assert.deepEqual(mails.slice(0, first.length).map(one => one.text), first, name);
      mails.forEach((mail, i) => { const [way, field, rule] = judge(mail, shift.valid(i)); assert.deepEqual([mail.id, mail.way, mail.field, mail.note], [i, way, field, rule], name); });
      const wild = i => flood.some(([from, long]) => i >= from && i <= from + long + 3);
      for (let i = 4; i < many; i++) assert.ok(wild(i) || i < first.length + 4 || mails[i].way === HOLD || mails.slice(i - 5, i + 1).some(one => one.way !== mails[i].way), `${name}: zu viele gleiche ab ${i}`);
    }
    assert.deepEqual(deck(new Shift(20, { seed: 7 })), deck(new Shift(20, { seed: 7 })), "dieselbe Saat, dieselbe Schicht");
  },
  read_short_forms() {
    assert.deepEqual(read("cake"), { motif: "cake", from: "elfriede", wear: "", mark: "", tail: "", link: "cake", copy: false, fake: false });
    assert.deepEqual(read("cat@oma!#own~to_fish*"), { motif: "cat", from: "oma", wear: "beard", mark: "oma", tail: "to", link: "fish", copy: true, fake: false });
    assert.ok(read("sock").mark === "oma" && read("cake#angela").fake && !read("cake#own").fake && read("cat^").wear === "hat");
    assert.deepEqual(Object.keys(HOUSE).filter(one => !MOTIF[one] || !FACE[HOUSE[one]]), []);
  },
  rules() {
    const way = (text, ...notes) => judge(read(text), notes)[0];
    assert.deepEqual(["pill", "cake", "chip@oma", "chain"].map(one => way(one)), [EAT, PASS, PASS, EAT]);
    assert.deepEqual([way("pill", "pills"), way("parcel", "postage"), way("parcel#own", "postage"), way("cake~heart", "hearts"), way("sock~heart", "hearts")], [PASS, EAT, PASS, EAT, PASS]);
    assert.deepEqual([way("sock@oma#angela", "fakes"), way("sock!", "masks"), way("sock*", "copies"), way("sock", "copies")], [EAT, EAT, EAT, PASS], "die falsche Oma");
    assert.deepEqual([way("cake~to", "links"), way("cake~to_fish", "links"), way("pill~seal", "seals"), way("pill~crack", "seals")], [PASS, EAT, PASS, EAT]);
    assert.deepEqual([way("offer@chief", "chief"), way("chain", "chains"), way("cake^", "hats"), way("tin@viking", "vikings")], [HOLD, HOLD, EAT, PASS]);
    assert.deepEqual([way("cactus~heart", "cacti", "hearts"), way("cactus~heart", "hearts", "cacti")], [EAT, PASS], "höhere Nummer sticht");
    assert.deepEqual([way("crown", "crowns", "crowd"), way("crown", "crowns", "crowd", "void"), way("cake~crowd", "crowns", "crowd", "void")], [PASS, EAT, EAT], "Zettel 1 gilt nicht");
    for (const book of Object.keys(BOOKS)) assert.ok(BOOKS[book].every(one => judge({ ...read("pill"), from: one }, [book])[0] === PASS));
  },
  chord() {
    const shift = stack(1, Array(24).fill("pill"));
    let last = 0;
    for (let i = 1; i <= 19; i++) { const said = put(shift, EAT); assert.equal(shift.gain, 1 + STEPS.filter(step => i >= step).length); assert.equal(told(said, "gain").length, Number(STEPS.includes(i))); assert.ok(shift.score > last); last = shift.score; }
    put(shift, PASS); assert.equal(shift.streak, 9, "der erste Fehler halbiert");
    put(shift, PASS); assert.equal(shift.streak, 0, "der zweite löscht");
    put(shift, EAT); assert.equal(shift.streak, 1);
  },
  mistakes() {
    const shift = stack(1, "pill cake cake cake cake cake cake cake cake".split(" ")), { time } = shift;
    put(shift, PASS); assert.ok(Math.abs(time - shift.time - SICK - .42) < .1, "Bauchweh kostet Zeit");
    assert.deepEqual([shift.missed, shift.complaints], [1, 0]);
    put(shift, EAT); assert.deepEqual([shift.missed, shift.complaints], [1, 1]);
    for (let i = 0; i < 3; i++) { put(shift, shift.front.way); put(shift, other(shift.front.way)); }
    shift.step(.02); assert.equal(shift.state, "lost"); assert.ok(shift.complaints > shift.letters);
    assert.ok(shift.more(15) && shift.state === "play" && shift.complaints === shift.letters, "Nachschlag");
    const end = stack(1, Array(shift.letters + 1).fill("cake")); while (end.front) put(end, EAT);
    end.step(.02); assert.deepEqual([end.state, end.front ?? null], ["lost", null]);
    assert.ok(end.more(15), "Nachschlag nach der letzten Mail"); end.step(1); assert.equal(end.state, "won");
    const spam = stack(8, Array(9).fill("pill"), { goal: 7 }); for (let i = 0; i < 3; i++) put(spam, PASS); spam.step(.02);
    assert.equal(spam.state, "lost", "zu viel Spam durch");
  },
  /** Was falsch lag, kommt noch einmal. Liegt es dann richtig, ist der Fehler vergeben. */
  returns() {
    const texts = ["pill", "cake", "cat", "pill", "cake", "pill", "cat", "cake", "pill", "cake", "pill"], shift = stack(5, texts), all = shift.open, seen = [];
    assert.deepEqual(told(put(shift, PASS), "wrong").length, 1); assert.deepEqual([shift.missed, shift.open, shift.returns], [1, all, 1]);
    assert.equal(told(put(shift, EAT), "wrong").length, 1); assert.deepEqual([shift.complaints, shift.open, shift.returns], [1, all, 2]);
    put(shift, EAT); assert.deepEqual([shift.complaints, shift.open], [2, all - 1], "nur zweimal je Schicht");
    while (shift.state === "play" && shift.front) { const { front } = shift, before = shift.missed + shift.complaints, said = put(shift, front.way); if (front.back) { seen.push(front.motif); assert.equal(told(said, "mercy").length, 1); assert.equal(shift.missed + shift.complaints, before - 1); } }
    assert.deepEqual([seen, shift.missed, shift.complaints, shift.state], [["pill", "cake"], 0, 1, "won"]);
    // Wer denselben Fehler noch einmal macht, hat ihn doppelt, und ein dritter Versuch kommt nicht
    const again = stack(5, texts); put(again, PASS); while (!again.front.back) put(again, again.front.way); put(again, PASS); assert.deepEqual([again.missed, again.returns], [2, 1]);
    // In den ersten Leveln und beim Endgegner gibt es das nicht
    for (const k of [2, 12]) { const one = new Shift(k, { seed: 3 }); one.begin(); wait(one); put(one, other(one.front.way)); assert.equal(one.returns, 0); }
    // Hat sich der Zettel inzwischen geändert, gilt der neue
    const news = stack(7, ["rocket", ...texts], { notes: ["rise"], news: [[2, 0, "fall"]] }); assert.equal(news.front.way, PASS); put(news, EAT); const { way } = news.belt.find(({ back }) => back); assert.equal(way, EAT);
  },
  /** Der vergebene Fehler gibt auch zurück, was er vom Akkord gekostet hat, egal ob von Hand sortiert oder mit EXPUNGE */
  returns_give_back_the_chain() {
    const texts = ["pill", "cake", "pill", "cat", "pill", "cake", "pill", "cat", "cake", "pill", "cake", "pill"], shift = stack(5, texts), right = n => { for (let i = 0; i < n; i++) put(shift, shift.front.way); };
    right(5); put(shift, other(shift.front.way)); assert.deepEqual([shift.streak, shift.belt.find(({ back }) => back).lost], [2, 3]);
    right(3); assert.ok(shift.front.back); assert.equal(shift.streak, 5);
    right(1); assert.deepEqual([shift.streak, shift.best, shift.missed + shift.complaints], [9, 9, 0]);
    const swept = stack(8, texts); put(swept, other(swept.front.way)); assert.equal(swept.missed, 1); swept.sweep = 5; const said = []; for (let i = 0; i < 9; i++) said.push(...swept.step(.1));
    assert.deepEqual([swept.missed, told(said, "mercy").length], [0, 1], "EXPUNGE vergibt auch");
    const late = stack(5, texts, { double: 6 }), heard = []; while (late.open > 7) heard.push(...put(late, late.front.way)); heard.push(...put(late, late.front.way)); heard.push(...put(late, other(late.front.way))); while (late.state === "play" && late.front) heard.push(...put(late, late.front.way));
    assert.equal(told(heard, "spurt").length, 1, "Der Schlussspurt wird nur einmal angesagt");
  },
  clock() {
    const shift = stack(1, ["pill", "pill", "pill"], { goal: 2 }); shift.time = .5; for (let i = 0; i < 60; i++) shift.step(.02); assert.equal(shift.state, "lost");
    const full = stack(1, ["pill", "pill", "pill"], { goal: 1 }); put(full, EAT); full.time = .5; for (let i = 0; i < 60; i++) full.step(.02); assert.equal(full.state, "won", "Soll geschafft, Zeit um");
    const quick = stack(1, ["pill"]); put(quick, EAT); quick.step(.02); assert.ok(quick.state === "won" && quick.rest > 1000, "übrige Sekunden zählen");
    assert.equal(new Shift(3, { extra: 10 }).time, plan(3).time + 10); assert.ok(new Shift(3, { help: 2 }).time > plan(3).time * 1.2);
  },
  buffered() {
    const shift = stack(1, ["pill", "cake", "pill"]);
    shift.decide(EAT); assert.ok(shift.wait > 0 && shift.decide(PASS), "gilt für die nächste"); wait(shift); shift.step(.02);
    assert.deepEqual([shift.right, shift.complaints + shift.missed], [2, 0]);
    const slip = stack(1, ["pill", "cake", "pill"]); slip.decide(PASS); assert.equal(slip.decide(EAT), false, "ein Wisch im Schreck zählt nicht");
  },
  news() {
    const shift = stack(7, ["rocket", "rocket", "rocket"], { notes: ["rise"], news: [[1, 0, "fall"]] });
    assert.equal(shift.front.way, PASS); shift.decide(PASS);
    const said = shift.step(0), { time } = shift; for (let i = 0; i < 40; i++) said.push(...shift.step(.02));
    assert.equal(told(said, "news").length, 1); assert.deepEqual(shift.notes, ["fall"]); assert.equal(shift.time, time, "die Uhr steht"); assert.equal(shift.decide(EAT), false);
    for (let i = 0; i < NEWS / .02; i++) shift.step(.02); wait(shift); assert.equal(shift.front.way, EAT); assert.equal(put(shift, EAT)[0], true);
    const calls = stack(20, Array(12).fill("pill"), { news: [[1, -1, "flip"], [2, -1, "coffee"], [3, -1, "audit"]] }), before = calls.time;
    put(calls, EAT); assert.ok(calls.flipped); put(calls, EAT); assert.ok(calls.time > before + 3); put(calls, EAT); assert.ok(calls.twice);
  },
  shelf() {
    const shift = stack(20, ["pill@chief", "pill", "cake", "cake", "offer@chief", "pill"], { notes: ["chief"], goal: 2 });
    assert.equal(told(put(shift, HOLD), "right").length, 1); assert.equal(shift.seats, SEATS, "Chefpost braucht keinen Platz");
    put(shift, HOLD); assert.deepEqual([shift.seats, shift.plan.goal, shift.missed, shift.complaints], [1, 1, 0, 0]);
    put(shift, HOLD); assert.equal(shift.seats, 0); assert.equal(shift.plan.goal, 1);
    const [taken, full] = put(shift, HOLD); assert.equal(taken, false); assert.equal(full.kind, "full"); put(shift, PASS);
    put(shift, PASS); assert.equal(shift.complaints, 1, "Chefpost weitergeleitet");
    assert.equal(stack(5, ["pill"]).decide(HOLD), false, "vor Level 19 gibt es keine Ablage");
  },
  spells() {
    const load = (k, change) => { const shift = stack(k, "pill cake pill pill cake pill cake pill pill cake pill cake cake pill pill".split(" "), change); for (let i = 0; i < CHARGE; i++) put(shift, shift.front.way); assert.ok(shift.ready && shift.cast() && !shift.cast()); return shift; };
    const search = load(7, { spell: "SEARCH" }); search.release(2); assert.equal(search.beam, 8); put(search, search.front.way); assert.equal(search.beam, 7);
    const purge = load(17, { spell: "EXPUNGE" }), { right } = purge; purge.release(1); assert.equal(purge.right, right + 4); assert.equal(told(purge.step(0), "cast")[0].swept.length, 4); assert.equal(purge.complaints + purge.missed, 0);
    const idle = load(22, { spell: "IDLE" }); idle.release(0); wait(idle); const { time } = idle; for (let i = 0; i < 100; i++) idle.step(.02); assert.equal(idle.time, time); for (let i = 0; i < 300; i++) idle.step(.02); assert.ok(idle.time < time);
    const news = stack(17, Array(9).fill("pill"), { spell: "EXPUNGE", news: [[2, 0, "pills"]] }); news.charge = CHARGE; news.cast(); news.release(2); assert.equal(news.right, 2, "erst kommt die Eilmeldung"); for (let i = 0; i < 100 && news.right < 5; i++) news.step(.02); assert.deepEqual([news.right, news.complaints + news.missed, news.sweep], [5, 0, 0], "danach geht es weiter");
    const early = stack(17, Array(9).fill("pill"), { spell: "EXPUNGE" }); early.charge = CHARGE; early.decide(EAT); assert.ok(early.wait > 0 && early.decide(EAT) && early.cast()); early.release(0); wait(early); early.step(.02); assert.equal(early.right, 4, "eine vorgemerkte Entscheidung verfällt");
  },
  nuggets() {
    const shift = new Shift(4, { seed: 3 }), { time } = shift, many = shift.open; assert.equal(shift.feed(2), 2); assert.equal(shift.feed(5), NUGGETS - 2); assert.equal(shift.time, time + NUGGETS * GOLD, "die Sekunden gibt es sofort"); assert.equal(shift.feed(1), 0); assert.equal(shift.open, many + NUGGETS);
    shift.begin(); wait(shift); while (!shift.front.gold) put(shift, shift.front.way);
    assert.equal(shift.feel(shift.front), 2); const { eaten } = shift; put(shift, EAT); assert.equal(shift.eaten, eaten + 2, "echter Spam zählt doppelt");
    const boss = new Shift(24, { seed: 3 }), { ids } = boss; boss.feed(1); assert.equal(boss.ids, ids, "goldene Mails verschieben keine Eilmeldung");
  },
  bosses() {
    for (const k of BOSSES) {
      const shift = new Shift(k, { seed: 2 }); shift.begin(); wait(shift); shift.age = 1; const { hp } = shift; put(shift, shift.front.way); assert.equal(shift.hp, hp - 1, named(k));
      shift.age = 1; put(shift, shift.front.way === HOLD ? EAT : other(shift.front.way)); assert.ok(shift.hp > hp - 2 && shift.complaints === 1 && shift.missed === 0, named(k));
      shift.hp = 1; shift.age = 1; put(shift, shift.front.way); shift.step(.02); assert.equal(shift.waiting, "finale"); shift.time = .2; shift.finish(0); assert.equal(shift.hp, 2); assert.equal(shift.state, "play"); assert.ok(shift.time >= 5, "es bleibt Zeit für den zweiten Versuch");
      shift.hp = 0; shift.step(.02); shift.finish(0); assert.equal(shift.state, "won", "beim zweiten Mal bleibt er liegen");
    }
    const modem = new Shift(12, { seed: 2 }); modem.begin(); wait(modem); const { hp } = modem; put(modem, modem.front.way); assert.equal(modem.hp, hp - 2, "früh trifft doppelt");
  },
  /** Das Bauchgefühl kennt keine Zettel, rät bei Fremden und sagt nichts, wenn eine Ecke fehlt */
  gut() {
    const shift = new Shift(10, { seed: 1 }), mails = Array.from({ length: 200 }, (_, i) => ({ ...read("pill"), n: i })), feel = () => [0, 1, 2].map(what => mails.filter(one => shift.feel(one) === what).length);
    assert.deepEqual(feel(), [80, 40, 80]); shift.met.add("doc"); assert.deepEqual(feel(), [0, 24, 176]);
    assert.equal(shift.feel({ ...mails[0], torn: true }), null);
    for (const k of [10, 25, 33]) assert.ok(deck(new Shift(k, { seed: 1 })).some(one => one.torn), named(k));
    assert.ok(ALL.filter(k => k < 10).every(k => !plan(k).gut));
  },
  words() {
    for (const k of [...ALL, ...ENDLESS.slice(0, 3)]) {
      const { how, count, label, per, aims, fresh } = brief(k), one = plan(k);
      assert.ok(how.length > 20 && count === one.time && label === "Sekunden" && per > 0, named(k)); assert.ok(aims.length === 1 && aims[0][0] && Array.isArray(aims[0][1][0]) && aims[0][2] === one.goal, named(k)); const [news] = [fresh].flat(); assert.ok(news === undefined || news.startsWith("Neu: ") || news.startsWith("Endgegner! "), named(k));
      for (const text of [...one.plain, ...one.lure, ...one.held]) for (let n = 0; n < 3; n++) { const mail = { ...read(text), n, text }, { name, subject } = dress(mail, one); [, , mail.note] = judge(mail, one.notes); assert.ok(name && subject && subject.length < 30 && describe(mail, true).length > 5 && because(mail), text); }
    }
    for (const name of [...Object.keys(NOTES), "flip", "coffee", "audit"]) { const { text, art } = note(name); assert.ok(text.length <= 38 && art.length, `${name}: ${text.length}`); for (const one of art) assert.ok(typeof one === "string" || typeof (one.on || one.sign || one)[0][0] === "string", `${name}: Zeichnung`); }
    assert.ok([EAT, PASS, HOLD].every(way => Array.isArray(target(way)))); assert.ok(Object.keys(WEAR).length === 2 && ALL.every(k => !SPOT[plan(k).name] || SPOT[plan(k).name].length));
  },
  /** Dumme Strategien gewinnen nicht. Ab Level 6 reicht das Motiv allein nicht mehr, ab Level 10 auch das Bauchgefühl nicht */
  /** Eine Eilmeldung lässt sich wegwischen, sobald man sie lesen konnte, und der Wisch entscheidet noch nichts */
  news_can_be_skipped() {
    const shift = new Shift(7, { seed: 3 }), [[at]] = shift.plan.news; shift.begin();
    for (let i = 0; i < 4000 && !(shift.pause > 0); i++) { if (shift.front && shift.wait <= 0) shift.decide(shift.front.way); shift.step(.05); }
    assert.ok(shift.pause > 1 && shift.front.id === at, "Eilmeldung"); const { time, front } = shift, age = more => { const view = { shift, g: {}, bulletin: { age: more }, heard() {} }; Round.prototype.decide.call(view, front.way); return view.bulletin.age; };
    assert.equal(age(.3), .3); assert.ok(shift.pause > 1, "zu früh");
    assert.ok(age(.7) > 1 && shift.pause <= .15); assert.deepEqual([shift.time, shift.front.id], [time, front.id]);
  },
  /** Die Schlusskarte nennt den Grund, an dem es wirklich lag */
  blames_the_right_thing() {
    const why = shift => Round.prototype.why.call({ shift: { notes: ["pills"], complaints: 0, letters: 3, missed: 0, spare: 2, time: 9, why: {}, ...shift } });
    assert.match(why({ time: 0, why: { oma: 3, pills: 2 } }), /^Die Zeit war um/);
    assert.match(why({ why: { pills: 2 } }), /^Meistens lag es an diesem Zettel/); assert.doesNotMatch(why({ missed: 3, why: { pills: 1 } }), /Zettel/);
    assert.match(why({ why: { oma: 2 } }), /Mehrmals/); assert.match(why({ why: { oma: 1 } }), /^Oma wurde gefressen\. Sie/);
    assert.match(why({ complaints: 4 }), /^Zu viel echte Post/); assert.match(why({ missed: 3 }), /^Zu viel Spam/);
  },
  dumb() {
    for (const k of ALL) for (const bot of ["left", "right", ...k > 1 ? ["turns"] : [], ...k > 5 ? ["motif"] : [], ...k > 9 ? ["gut"] : []]) assert.ok(wins(k, bot, 12) < .26, `${named(k)}: ${bot}`);
  },
  fair() {
    const mean = (list, bot, games) => list.reduce((sum, k) => sum + wins(k, bot, games), 0) / list.length, part = (from, to) => ALL.filter(k => k >= from && k <= to && !BOSSES.includes(k));
    for (const [from, to, weak, middle, strong] of [[1, 12, .72, .93, .97], [13, 24, .5, .82, .94], [25, 36, .36, .78, .93]]) {
      const list = part(from, to), got = [mean(list, "weak", 14), mean(list, "middle", 10), mean(list, "strong", 8)];
      assert.ok(got[0] > weak && got[1] > middle && got[2] > strong && got[0] < got[1] + .02, `Level ${from} bis ${to}: ${got.map(one => Math.round(one * 100))}`);
    }
    for (const k of BOSSES) { const weak = wins(k, "weak", 40), strong = wins(k, "strong", 20); assert.ok(weak > .25 && weak < .7 && strong > .84, `${named(k)}: ${weak} ${strong}`); }
    assert.ok(wins(24, "weak", 40, { help: 3 }) > wins(24, "weak", 40), "Hilfe hilft");
  },
  clean_code() {
    for (const file of ["belt.js", "belt-mails.js", "belt-view.js", "granny.js"]) {
      const text = readFileSync(new URL(`../spamdizzle/static/${file}`, import.meta.url), "utf8");
      for (const word of ["innerHTML", "insertAdjacentHTML", "eval(", "localStorage", "http", "window.", "TODO"]) assert.ok(!text.includes(word), `${file}: ${word}`);
      assert.ok(!/\bt\((?!")/.test(text), `${file}: t() mit etwas anderem als einem Text`);
    }
    assert.ok(!/Math\.random|document|window/.test(readFileSync(new URL("../spamdizzle/static/belt.js", import.meta.url), "utf8")));
  },
};
for (const [name, test] of Object.entries(tests)) {
  const from = Date.now();
  try { test(); } catch (error) { console.log(`${name}: ${error.stack}`); process.exitCode = 1; }
  if (process.env.TIMES) console.log(name, Date.now() - from, "ms");
}
