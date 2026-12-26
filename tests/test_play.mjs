// Dosenrausch als Ganzes, ohne Browser: node tests/test_play.mjs [Fall [Startwert]]. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Node, $, byText, card, clock, errors, fireWindow, intervals, load, onward, pointer, run, server, settle, stage, swap, waitingFrames, windowListeners } from "./stage.mjs";
const { dice } = await import("../spamdizzle/static/match.js");

const HOUR = 36e5, Real = Date;
let time = Real.UTC(2026, 10, 9, 11), offset = -60;   // ein Tag, an dem nichts gefeiert wird
globalThis.Date = class extends Real {
  constructor(...a) { if (a.length) super(...a); else super(time); }
  getTimezoneOffset() { return offset; }
  static now() { return time; }
};
const today = () => Math.floor((time - offset * 6e4) / (24 * HOUR));
const stand = more => { const level = more?.level || 33; return { ways: [Math.min(36, level - 1), 0, 0, 0], told: Array(5).fill(99), endless: Array(4).fill(0), chapter: 0, level: 33, stars: "3".repeat(32), mails: [1, 2], spells: { search: 2, move: 2, expunge: 2, store: 1, idle: 1, sort: 1 }, sound: true, music: true, fails: Array(4).fill(0), moves: 20, counted: 0, spent: 0,
  day: today(), streak: 1, best: [[5000, 2, 20000]], open: false, seen: 999, rev: 4, ...more }; };
const start = async peek => { byText("Los geht’s").click(); assert.equal(await settle(peek), "frei"); return peek().match; };
/** Endlos: Runde k gewinnen und bis zur nächsten warten. Macht die Kantine auf, kommt das Erstbeste auf den Teller */
const onwards = async (peek, k, first = true) => { if (first) await win(peek); for (let i = 0; i < 400 && peek().run.number !== 1001 + k; i++) { await run(33); if (peek().run.lunch) { await run(700); card().querySelector(".side").click(); } } await settle(peek); };
const hide = async () => { document.hidden = true; document.fire("visibilitychange"); await run(50); document.hidden = false; document.fire("visibilitychange"); };
const barred = node => node.getAttribute("aria-disabled") === "true";   // gesperrt, aber antippbar
const spell = name => [...$("view-spiel").all()].find(n => n.className.split(" ")[0] === "spell" && n.textContent.startsWith(name));
/** Eine Tonausgabe, die alles annimmt und nichts von sich gibt */
const quietAudio = () => {
  const node = () => new Proxy({ connect: x => x }, { get: (o, key) => key in o ? o[key] : ["gain", "frequency", "Q", "threshold", "ratio"].includes(key) ? { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} } : () => {}, set: () => true });
  return class {
    constructor() { this.born = clock.now; this.state = "running"; this.sampleRate = 100; for (const name of ["DynamicsCompressor", "Gain", "Oscillator", "BiquadFilter", "BufferSource"]) this["create" + name] = node; }
    get currentTime() { return (clock.now - this.born) / 1000; }
    createBuffer() { return { getChannelData: () => new Float32Array(100) }; }
    resume() {}
    suspend() {}
    async close() {}
  };
};
/** Nur noch ein Zug bis zum Sieg */
async function win(peek) {
  const { match } = peek();
  Object.assign(match.goal, { eat: [], spam: 0, locks: 0, offers: 0, solid: 0, letters: 0, calories: 0 });
  for (const cell of match.cells) cell.locked = false;
  match.aspic.fill(0);
  peek().run.aspic.fill(0);
  if (match.goal.boss) match.hurt = match.goal.boss - 1;
  swap(...match.possible()[0]);
  while (peek().run.started) await run(33);
}
/** Die Geschichte lädt erst, wenn sie gebraucht wird */
const opened = async () => { for (let i = 0; i < 500 && !stage(); i++) await run(1, 1); assert.ok(stage()); await run(360); };   // ein Doppelklick auf den Knopf davor zählt nicht
const meal = async () => { while (card().hidden) await run(33); await run(100); };
/** Der Verdauungsplan oder was sonst gerade darüberliegt. Nach einem Sieg geht es dort ein Feld weiter. */
const sheet = () => document.body.querySelector("dialog[open]");
/** Die Karte wird erst geladen, wenn sie jemand aufschlägt. was: die, die eben noch dalag */
const ground = () => sheet()?.querySelector(".land"), unrolled = async (was = null) => { for (let i = 0; i < 500 && (!ground() || ground() === was); i++) await run(1, 1); assert.ok(ground() && ground() !== was); };
const walked = async () => { await unrolled(); for (let i = 0; i < 90 && sheet(); i++) await run(33); assert.ok(!sheet()); await run(50); };
/** Die Wahl zwischen den Kapiteln, und von dort das Regal mit den drei Dosen */
const posters = async () => { for (let i = 0; i < 500 && !sheet()?.querySelector(".poster"); i++) await run(1, 1); return sheet(); };
const chooser = async () => { byText("Andere Spiele").click(); for (let i = 0; i < 500 && !sheet()?.querySelector(".poster"); i++) await run(1, 1); return sheet(); };
const shelf = async () => { if (!sheet()?.querySelector(".poster")) await chooser(); byText("Spielstände").click(); for (let i = 0; i < 500 && !sheet()?.querySelector(".cupboard"); i++) await run(1, 1); assert.ok(sheet().querySelector(".cupboard")); };
const onto = async () => { byText("Nächstes Level").click(); await walked(); };

const tests = {
  async a_win_counts_even_if_you_leave_during_dessert() {
    const { game, peek } = await load(stand());
    await game.enter();
    await start(peek);
    await win(peek);
    assert.ok(card().hidden);
    game.leave();
    await run(50);
    const { level, stars, best } = server.games[""];
    assert.deepEqual([level, stars.length, best.length, best.some(([, n, day]) => n === 33 && day === today())], [34, 33, 2, true]);
  },
  async all_moves_left_are_eaten() {
    const { game, peek } = await load(stand());
    await game.enter();
    const match = await start(peek);
    match.moves = 84;
    await win(peek);
    await meal();
    assert.deepEqual([match.moves, peek().run.tally.textContent, peek().run.score], [0, "0", match.score]);
  },
  async a_failed_save_is_repeated() {
    for (const how of ["net", 500, 401]) {
      const { game, peek } = await load(stand());
      await game.enter();
      await start(peek);
      server.fail = how;
      await win(peek);
      await meal();
      assert.equal(server.games[""].level, 33);
      server.fail = 0;
      await run(12000);   // von selbst
      assert.equal(server.games[""].level, 34, how);
      server.fail = how;
      await onto();
      [...$("view-spiel").all()].find(one => one.attrs["aria-label"] === "Speisekarte und Sammelalbum").click();
      const tick = [...sheet().all()].find(n => n.type === "checkbox");
      tick.checked = true;
      tick.fire("change");
      await run(50);
      game.leave();
      await run(50);
      server.fail = 0;
      assert.equal(server.games[""].plain, false);
      await game.enter();   // spätestens beim nächsten Besuch
      await hide();
      assert.equal(server.games[""].plain, true);
    }
  },
  /** Mit den anderen vergleichen gilt sofort und für den ganzen Zugang, nicht für den Spielstand. Klappt es nicht, steht der Haken wieder, wie er war. */
  async comparing_is_decided_once() {
    const { game, peek } = await load(stand());
    await game.enter();
    peek().run.trophy.click();
    const tick = [...sheet().all()].find(n => n.type === "checkbox"), wish = async yes => { tick.checked = yes; tick.fire("change"); await run(50); return [tick.checked, server.open[""], peek().saved.open]; };
    assert.deepEqual([await wish(true), await wish(false)], [[true, true, true], [false, false, false]]);
    server.fail = 500;
    assert.deepEqual(await wish(true), [false, false, false]);
    server.fail = 0;
    await wish(true);
    byText("Zuklappen").click();
    await run(50);
    await shelf();
    sheet().querySelector(".cupboard").children[1].querySelector(".grab").click();
    await run(500);
    assert.deepEqual([peek().saved.tin, peek().saved.open], [1, true]);
    game.leave();
  },
  async nobody_plays_into_someone_elses_game() {
    const anna = stand(), bert = stand({ level: 40, stars: "3".repeat(39), rev: 4 });
    const { game, peek } = await load();
    Object.assign(server, { who: "anna", games: { anna, bert } });
    await game.enter();
    await start(peek);
    server.who = "bert";
    server.overview.total.eaten++;
    await run(1500);
    await hide();
    assert.deepEqual([server.games.bert, server.reloads > 0], [bert, true]);
    game.leave();
    await run(50);
  },
  async two_devices() {
    const { game, peek } = await load(stand({ level: 3, stars: "33", open: true }));
    await game.enter();
    await start(peek);
    server.games[""] = stand({ level: 9, stars: "32233333", best: [[88888, 8, 20000]], mails: [7], moves: 3, rev: 9 });
    server.overview.total.eaten++;
    await run(1500);
    await hide();
    const { level, stars, best, mails, moves, rev } = server.games[""];
    assert.deepEqual([level, stars, best, mails, moves, rev], [9, "33233333", [[88888, 8, 20000], [5000, 2, 20000]], [7, 1, 2], 3, 10]);
    assert.equal(server.reloads, 0);
  },
  async leaving_and_coming_back_at_once() {
    const { game, peek } = await load(stand());
    await game.enter();
    await start(peek);
    spell("SORT").click();
    await settle(peek);
    server.delay = { get: 20, post: 300 };
    game.leave();
    const back = game.enter();
    await run(500);
    await back;
    assert.deepEqual([peek().saved.spells.sort, server.games[""].spells.sort], [0, 0]);
  },
  async nothing_is_played_by_itself() {
    const { game, peek } = await load(stand({ spells: {} }));
    await game.enter();
    const match = await start(peek);
    match.moves = 1;
    swap(...match.possible().at(-1));
    await run(66);
    swap(...match.possible()[0]);   // schon vorgemerkt, dann sind die Züge alle
    assert.equal(await settle(peek), "karte");
    assert.match(peek().run.spoken.textContent, /^Teller nicht leer, .*: \d/);
    assert.match(card().querySelector(".why").textContent, /^Omas Briefe müssen nach ganz unten\./);   // und ein Rat, was hilft
    byText("5 Züge aus dem Vorrat").click();
    await settle(peek);
    await run(3000);
    assert.equal(match.moves, 5);
    spell("NOOP").click();
    await run(33);
    swap(...match.possible()[0]);   // während NOOP noch tippt: kommt gleich danach dran
    await run(6000);
    assert.equal(match.moves, 4);
  },
  async only_the_finger_that_grabbed() {
    const { game, peek } = await load(stand());
    await game.enter();
    const match = await start(peek), [, b] = match.possible().find(([a, b]) => b === a + 1 && a % 8 > 1), rest = Math.floor(b / 8) * 8;
    pointer("pointerdown", rest);
    pointer("pointerdown", b, { pointerId: 2 });
    pointer("pointermove", rest);
    await run(500);
    assert.equal(match.moves, match.goal.moves);
    pointer("pointermove", b - 1, { pointerId: 2 });
    await run(500);
    assert.equal(match.moves, match.goal.moves - 1);
  },
  async a_hidden_page_does_not_break_it() {
    const { game, peek } = await load(stand());
    await game.enter();
    await start(peek);
    $("app").append($("view-spiel"));
    $("app").hidden = true;
    fireWindow("resize");
    await run(200);
    assert.deepEqual([Boolean(peek().run), errors], [true, []]);
  },
  async daily_ration() {
    const { game, peek } = await load(stand({ day: 0, streak: 0, spells: { search: 0, move: 0, expunge: 0, store: 0, idle: 0, sort: 0 } })), title = () => card().querySelector("h2").textContent, gifts = () => Object.values(peek().saved.spells).reduce((a, b) => a + b);
    const visit = async (hours, west = offset) => { game.leave(); await run(50); time += hours * HOUR; offset = west; await game.enter(); return [title(), peek().saved.streak]; };
    await game.enter();
    assert.deepEqual([title(), gifts()], ["Tagesration", 1]);
    for (let i = 2; i < 7; i++) assert.deepEqual(await visit(24), ["Tagesration", i]);
    assert.deepEqual([await visit(1), await visit(13), gifts()], [["Level 33", 6], ["Tagesration", 7], 12]);
    assert.deepEqual([await visit(1, 300), gifts()], [["Level 33", 7], 12]);   // nach New York geflogen, dort ist noch gestern
    byText("Los geht’s").click();
    await settle(peek);
    time += 24 * HOUR;   // der Tab bleibt über Nacht offen
    await win(peek);
    await meal();
    assert.equal(peek().saved.best.find(([, n]) => n === 33)[2], today());
    await onto();
    assert.equal(title(), "Level 34");   // für diesen Tag gab es sie schon in Berlin
    time += 24 * HOUR;
    byText("‹").click();
    assert.deepEqual([title(), peek().saved.streak], ["Tagesration", 8]);
    byText("Einpacken").click();
    assert.equal(title(), "Level 33");
    offset = -60;
  },
  /** Jeder Hut schenkt einmal im Level seinen Zauber, auch wenn davon keiner mehr da ist. Der Vorrat bleibt unberührt. */
  async a_hat_helps_once_per_level() {
    const { core, game, folder, peek } = await load(stand({ plain: true, spells: { search: 2, move: 2, expunge: 0, store: 1, idle: 1, sort: 0 } })), { HATS } = await import(`${folder}/parts.js`);
    assert.deepEqual(Object.values(game.PERKS).join(" ").split(" ").sort(), Object.keys(HATS).sort());
    core.state.settings = { dieter: { on: { hat: "crown#f7c232" } } };
    await game.enter();
    assert.ok(card().textContent.includes("SORT"));
    await start(peek);
    for (const casts of [1, 1]) {
      const before = server.games[""]?.spells.sort;
      let cast = 0;
      for (let i = 0; i < 2; i++) { spell("SORT").click(); if (peek().run.busy) { cast++; await settle(peek); } }
      assert.deepEqual([cast, peek().saved.spells.sort, before ?? 0], [casts, 0, 0]);
      assert.ok(spell("SORT").className.includes("none"));
      game.leave();
      await game.enter();
      await start(peek);
    }
    game.leave();
    core.state.settings = { dieter: { on: {} } };
    await game.enter();
    await start(peek);
    assert.ok(spell("SORT").className.includes("none"));
    game.leave();
    const before = time;
    time = Real.UTC(2026, 11, 25, 11);   // die Weihnachtsmütze zählt auch
    await (await load(stand())).game.enter();
    time = before;
    assert.ok(card().textContent.includes("STORE"));
  },
  /** Eine Meldung lässt sich wegtippen. Hängt ein Knopf dran, bleibt sie stehen, wenn jemand daneben tippt */
  async message_goes_with_a_tap() {
    const { core } = await load(stand()), box = $("toast");
    core.complain(new Error("klemmt"));
    assert.equal(box.hidden, false); box.click(); assert.equal(box.hidden, true);
    core.toast("Verschoben", false, { label: "Rückgängig", run() {} });
    box.click(); assert.equal(box.hidden, false);
    core.toast("Danach"); box.click(); assert.equal(box.hidden, true);
  },
  /** Im Spiel tauchen echte Spammer auf, aber nur wer Spam geschickt hat und nicht verborgen ist */
  async real_spam_is_eaten_too() {
    const { core, game, peek } = await load(stand({ mails: Array.from({ length: 99 }, (_, i) => i) }));
    await game.enter();
    await start(peek);
    const shown = async () => {
      const seen = new Set();
      for (let i = 0; i < 40; i++) {
        peek().eatMail(5, 0);
        await run(60);
        seen.add(peek().run.letter.querySelector("strong").textContent);
        assert.ok(peek().run.desk.children.includes(peek().run.letter) && !peek().run.tray.children.includes(peek().run.letter), "Die Mail liegt über dem Spielfeld");
        await run(2500, 100);
      }
      return seen;
    };
    assert.ok(![...await shown()].some(one => one.includes(".example")));
    core.state.dots = [["gewinn.example", "spam"], ["", "spam"], ["freund.example", "spam", "ham"], ["erwischt.example", "ham", "spam"]].map(([from, label, truth]) => ({ from, label, truth, ts: time / 1000 }));
    const seen = await shown();
    assert.deepEqual(["gewinn.example", "erwischt.example", "freund.example", ""].map(one => seen.has(one)), [true, true, false, false]);
    assert.ok(seen.size > 5);   // die erfundenen gibt es weiter
  },
  /** Der Eingang ist der Mund: Dunkel wird es nur, bis das Spiel da ist, und auch dann nicht für immer, wenn es nie kommt */
  async swallowed_and_spat_out() {
    const { dieter, game, peek } = await load(stand({ day: 0 })), root = document.documentElement, moves = [];
    $("app").animate = frames => { const move = { frames, gone: false, finished: Promise.resolve(), cancel() { this.gone = true; } }; moves.push(move); return move; };
    const dark = () => moves.some(({ frames, gone }) => Array.isArray(frames) && !gone);
    location.hash = "#uebersicht";
    $("beware").click();
    $("beware").click();   // ein Doppelklick verschluckt nur einmal
    await run(600);
    assert.deepEqual([location.hash.replace("#", ""), dark(), root.classList.contains("gulp"), moves.length], ["spiel", true, true, 3]);
    // Solange das Bild vergrößert ist, misst das Spiel ein riesiges Feld aus, und kein Zug trifft mehr
    assert.ok(moves.every(({ frames, gone }) => gone || !frames.translate && !frames.some?.(({ transform }) => transform)));
    location.hash = "#spiel";
    await game.enter();
    dieter.surface();
    await run(50);
    assert.deepEqual([dark(), root.classList.contains("gulp"), peek().run.banter.textContent], [false, false, "Willkommen in meinem Bauch. Frag nicht, wie ich selbst hier hineinpasse."]);
    game.leave();
    await run(2500);
    location.hash = "#uebersicht";
    dieter.swallow();
    await run(100);
    location.hash = "#mails";   // zurück im Browser, noch bevor es dunkel wird
    await run(1500);
    assert.deepEqual([location.hash, dark(), root.classList.contains("gulp")], ["#mails", false, false]);
    location.hash = "#uebersicht";
    dieter.swallow("Nanu");
    await run(1500);   // länger als 4 Sekunden seit dem ersten Mal
    assert.ok(dark());
    await run(5000, 100);
    assert.deepEqual([dark(), root.classList.contains("gulp")], [false, false]);
    location.hash = "#spiel";
    await game.enter();
    assert.equal(peek().run.banter.textContent, "Nanu");
  },
  /** Der Nachtisch kann vierzig Runden dauern. Er wird von selbst schneller, und Antippen spult vor. */
  async dessert_can_be_fast_forwarded() {
    const served = async (tap = () => {}) => {
      const { game, peek } = await load(stand({ plain: true }));
      await game.enter();
      await start(peek);
      const { match, run: r } = peek(), dessert = match.dessert.bind(match);
      let since = 0, rounds = 0, eaten = 0;
      match.dessert = () => { match.moves = 20; const steps = dessert(); rounds = steps.filter(({ what }) => what === "clear").length; since = clock.now; return steps; };
      Object.defineProperty(match, "won", { get: () => true });
      swap(...match.possible()[0]);
      for (let i = 0; i < 4000 && r.card.hidden; i++) { await run(33); if (r.feast) { tap(); eaten = clock.now; } }
      assert.ok(!r.card.hidden);
      assert.deepEqual([r.speed, r.feast, r.hurry], [1, false, false]);
      return (eaten - since) / rounds;
    };
    const slow = await served(), mouse = await served(() => pointer("pointerdown", 9)), keys = await served(() => $("field").fire("keydown", { key: "Enter" }));
    assert.ok(mouse < slow * .6 && keys < slow * .6, [slow, mouse, keys].join());
  },
  /** Kurz nach dem Spiel liest die Übersicht neu, was ihm quer liegt. Sein Abschied bleibt trotzdem stehen. */
  async the_farewell_is_not_talked_over() {
    const { core, dieter } = await load(stand()), says = () => { dieter.wakeDieter(); return $("say").textContent; };
    $("app").animate = () => ({ finished: Promise.resolve(), cancel() {} });
    core.state.overview = { ...server.overview, accounts: [{}], learned: { spam: 500, ham: 500 }, need: 100, medals: [], active: true, belly: 7 };
    core.state.dots = [];
    assert.ok(says().startsWith("7 Spammails"));
    dieter.placeDieter("poke");   // er kommt aus dem Spiel zurück
    dieter.spitOut("Tschüs");
    assert.equal(says(), "Tschüs");
    core.state.overview.belly = 0;
    await run(3000);
    assert.equal(says(), "Tschüs");
    core.state.overview.accounts[0].problem = "weg";   // das ist wichtiger
    assert.ok(says().startsWith("Mir ist schlecht"));
    core.state.overview.accounts[0].problem = "";
    await run(6000);
    assert.ok(!/schlecht|Tschüs/.test(says()));
  },
  async music_plays_again_on_the_second_visit() {
    globalThis.AudioContext = quietAudio();
    const { game, noise, peek } = await load(stand());
    await game.enter();
    await start(peek);
    await run(60000, 100);
    game.leave();
    await game.enter();
    await start(peek);
    const { beat } = noise.peek();
    await run(10000, 100);
    assert.ok(noise.peek().beat - beat > 20);
    // In einem anderen Tab steht die Uhr der Tonausgabe. Was bis dahin bestellt wird, ginge beim Zurückkommen auf einen Schlag los.
    const { audio } = noise.peek(), ordered = async () => {
      let count = 0;
      const make = audio.createOscillator;
      audio.createOscillator = () => { count++; return make(); };
      for (const sound of [noise.tick, noise.burp, noise.pick, noise.alarm]) sound();
      audio.createOscillator = make;
      return count;
    };
    assert.ok(await ordered() > 3);
    noise.pause(true);
    audio.state = "suspended";
    assert.equal(await ordered(), 0);
    noise.pause(false);
    assert.ok(await ordered() > 3);   // wacht gerade auf, da soll der erste Klick schon zu hören sein
    await run(1500, 100);
    assert.equal(await ordered(), 0);
    audio.state = "running";
    assert.ok(await ordered() > 3);
    delete globalThis.AudioContext;
  },
  async the_story() {
    const { game, story, peek } = await load(stand({ level: 1, stars: "", told: [0, 0, 0, 0, 0], day: 0 }));
    assert.deepEqual(Object.keys(story.SCENES).map(Number).filter(n => n <= 120), game.SCENES);
    for (const [key, [, ...lines]] of Object.entries(story.SCENES)) {
      assert.ok(lines.length >= 4 && lines.length <= 6 && lines.some(([who]) => who === "dieter") && lines.some(([who]) => who !== "dieter"), key);
      assert.ok(lines.every(([, text]) => text.length < 125), key);
    }
    const before = windowListeners(), told = [];
    await game.enter();
    await opened();
    const listeners = windowListeners();
    for (; stage(); onward()) { await run(1600); told.push(stage().querySelector(".talk").querySelector("p").textContent); assert.equal(stage().querySelector(".rest").textContent, ""); }
    await run(50);
    assert.deepEqual([told, card().hidden, $("dieter").parentNode.id, peek().saved.told], [story.SCENES[1].slice(1).map(([, text]) => text), false, "stand", [1, 0, 0, 0, 0]]);
    assert.ok(byText("Szene noch mal ansehen"));
    byText("Szene noch mal ansehen").click();
    await opened();
    stage().fire("keydown", { key: "Escape" });
    await run(50);
    await start(peek);
    game.leave();
    await run(50);
    assert.deepEqual(server.games[""].told, [1, 0, 0, 0, 0]);
    // Wer schon weiter ist, bekommt erst den Anfang. Wer mittendrin geht, sieht die Szene beim nächsten Mal wieder.
    Object.assign(server.games[""], { level: 12, ways: [11, 0, 0, 0], stars: "3".repeat(11), told: [0, 0, 0, 0, 0] });
    await game.enter();
    await opened();
    onward(true);
    await opened();
    onward();
    onward();
    assert.equal(stage().querySelector(".talk").querySelector("p").textContent, story.SCENES[12][2][1]);
    game.leave();
    await run(50);
    assert.deepEqual([stage(), waitingFrames(), intervals(), $("dieter").parentNode.id, server.games[""].told[0], windowListeners()], [null, 0, 0, "poke", 1, before]);
    await game.enter();
    await opened();
    assert.equal(windowListeners(), listeners);
    onward(true);
    await run(50);
    assert.deepEqual([card().hidden, peek().saved.told], [false, [12, 0, 0, 0, 0]]);
  },
  async a_scene_is_not_skipped_by_accident() {
    const { game } = await load(stand({ level: 1, stars: "", told: [0, 0, 0, 0, 0], day: 0 }));
    await game.enter();
    for (let i = 0; i < 500 && !stage(); i++) await run(1, 1);
    const speaker = () => stage().querySelector(".dots").children.filter(dot => dot.classList.contains("lit")).length, held = [];
    onward();   // der zweite Klick eines Doppelklicks
    assert.equal(speaker(), 1);
    await run(360, 10);
    onward();   // der erste Tipp schreibt den Satz zu Ende, der zweite blättert um
    assert.equal(speaker(), 1);
    onward();
    assert.equal(speaker(), 2);
    for (const repeat of [false, true, true]) stage().fire("keydown", { key: "Enter", repeat, preventDefault: () => held.push(repeat) });
    assert.deepEqual(held, [true, true]);
    // Was dahinter liegt, ist so lange nicht erreichbar
    const behind = $("view-spiel").children.filter(node => node !== stage());
    assert.ok(behind.length > 2 && behind.every(node => node.inert));
    onward(true);
    assert.ok(behind.every(node => !node.inert));
  },
  async another_device_plays_meanwhile() {
    const { game, peek } = await load(stand({ spells: { sort: 1 } })), knob = name => [...$("view-spiel").all()].find(node => node.attrs["aria-label"] === name);
    const hide = async () => { for (const hidden of [true, false]) { document.hidden = hidden; document.fire("visibilitychange"); await run(50); } };
    await game.enter();
    await start(peek);
    // Der letzte Zauber wird anderswo verbraucht, während hier das Minispiel läuft. Umgestelltes bleibt umgestellt.
    knob("Musik").click();
    const { music } = peek().saved;
    server.games[""] = { ...stand({ spells: { sort: 0 } }), music: !music, rev: 70 };
    spell("SORT").click();
    await run(1500);
    await hide();
    await settle(peek);
    assert.deepEqual([peek().saved.spells.sort, peek().saved.music], [0, music]);
    knob("Speisekarte und Sammelalbum").click();
    server.games[""] = { ...server.games[""], rev: 80, plain: false };
    const box = document.body.querySelector(".album").querySelector("input");
    box.checked = true;
    box.fire("change");
    await run(50);
    assert.deepEqual([peek().saved.plain, server.games[""].plain, server.games[""].music], [true, true, music]);
    server.games[""] = { ...server.games[""], rev: 90, plain: false };   // später anderswo wieder eingeschaltet: Das gilt
    knob("Ton").click();
    await hide();
    assert.equal(peek().saved.plain, false);
    // Wieder am Gerät, und hier ist nichts ungespeichert: Dann gilt sofort, was anderswo gespielt wurde
    server.games[""] = { ...server.games[""], rev: 95, moves: 44, spells: { ...server.games[""].spells, move: 9 } };
    await hide();
    assert.deepEqual([peek().saved.moves, peek().saved.spells.move, peek().saved.rev], [44, 9, 95]);
    game.leave();
    await run(50);
    // Die Geschichte läuft nicht rückwärts, und das Geschenk zum Schluss gibt es nur einmal
    server.games[""] = stand({ level: 12, stars: "3".repeat(11), seen: 9, told: [9, 0, 0, 0, 0], spells: { sort: 5 } });
    await game.enter();
    await opened();
    peek().saved.told[0] = 36;
    onward(true);
    await run(50);
    assert.equal(peek().saved.told[0], 36);
    game.leave();
    await run(50);
    server.games[""] = stand({ level: 36, stars: "3".repeat(35), told: [34, 0, 0, 0, 0], spells: { sort: 5 } });
    await game.enter();
    await opened();
    peek().saved.told[0] = 36;
    onward(true);
    await run(50);
    assert.deepEqual([peek().saved.spells.sort, card().hidden], [5, false]);
  },
  async keys_and_mouse_do_not_fight() {
    const { micro } = await load(), tray = new Node("div"), key = (type, name, more) => fireWindow(type, { key: name, stopPropagation() {}, ...more });
    let hand;
    micro.GAMES.catch.start = () => ({ step(_, now) { hand = now; }, draw() {}, score: 1, over: false });
    document.body.append(tray);
    const done = micro.duel(tray, { name: "catch", keys: true }), canvas = tray.querySelector("canvas"), move = x => canvas.fire("pointermove", { clientX: x, clientY: 20 });
    await run(1200);
    key("keydown", "ArrowRight");
    for (const x of [10, 40]) move(x);   // solange eine Taste gehalten wird, zählt die Maus nicht
    assert.deepEqual([hand.mouse, [...hand.keys]], [false, ["right"]]);
    key("keyup", "ArrowRight", { ctrlKey: true });
    assert.equal(hand.keys.size, 0);
    for (const x of [20, 24, 28]) move(x);
    assert.equal(hand.mouse, false);   // nur gestreift
    move(40);
    assert.equal(hand.mouse, true);
    micro.quit();
    assert.equal(await done, null);
  },
  /** Das Urteil nach dem Minispiel geht mit einem Tipper weg, aber nicht mit dem letzten aus dem Spiel. Kennt man es schon, gilt das auch für die Ansage. */
  async verdict_goes_with_a_tap() {
    const { micro } = await load(), tray = new Node("div"), taps = [];
    let steps = 0, over = false;
    micro.GAMES.catch.start = () => ({ step(_, now) { steps++; if (now.tap) taps.push(steps); }, draw() {}, score: 1, get over() { return over; } });
    document.body.append(tray);
    const tap = () => tray.querySelector("canvas").fire("pointerdown", { clientX: 5, clientY: 5, button: 0, preventDefault() {} }), shown = () => Boolean(tray.querySelector("canvas"));
    const round = async known => {
      steps = 0; over = false;
      const done = micro.duel(tray, { name: "catch" });
      await run(100); tap(); await run(100);
      assert.equal(steps > 0, known);   // beim ersten Mal liest man, was zu tun ist
      if (!known) await run(1000);
      assert.deepEqual(taps, []);   // der Tipper gegen die Ansage zählt nicht im Spiel
      over = true;
      await run(100); tap(); await run(50);
      assert.ok(shown());   // gerade noch wild getippt
      await run(200); tap(); await run(50);
      assert.ok(!shown());
      assert.equal(await done, 2);
    };
    await round(false);
    await round(true);
  },
  /** Jedes Kapitel steht für sich: Man fängt an, womit man will, und wer eins schafft, spielt dessen Spiel endlos weiter */
  async chapters_stand_alone() {
    const { game, peek, story } = await load(null), dealt = async () => { for (let i = 0; i < 500 && card().hidden; i++) await run(1, 1); await run(50); };
    const through = async key => { await opened(); const text = stage().querySelector(".talk").querySelector("p").textContent, first = story.SCENES[key][1][1]; assert.equal(text.slice(0, 20), first.slice(0, 20)); onward(true); await run(50); };
    const posters = () => [...sheet().querySelectorAll(".poster")].map(one => [one.querySelector("h3").textContent, [...one.querySelectorAll("button")].map(one => one.textContent)]);
    const appears = async () => { for (let i = 0; i < 500 && !sheet()?.querySelector(".poster"); i++) await run(1, 1); };
    // Beim ersten Mal wird gefragt, und vom Finale ist noch keine Rede
    await game.enter();
    await appears();
    assert.deepEqual(posters(), [["Das Spam-Meer", ["Anfangen"]], ["Bad Klischee", ["Anfangen"]], ["Verdauung", ["Anfangen"]]]);
    byText("Anfangen").click();   // der letzte Knopf: Kapitel 3
    await through(73);
    await dealt();
    assert.deepEqual([peek().run.number, peek().run.other, peek().saved.chapter, peek().saved.told], [73, "cannon", 2, [0, 0, 1, 0, 0]]);
    game.leave();
    await run(50);
    // Das letzte Level eines Kapitels: wie es ausgeht, ein Geschenk, und der Endlosmodus ist offen
    server.games[""] = stand({ plain: true, told: [36, 0, 0, 0, 0], ways: [35, 0, 0, 0], level: 36, stars: "3".repeat(35), spells: {} });
    await game.enter();
    await start(peek);
    await win(peek);
    await meal();
    assert.deepEqual([server.games[""].ways, server.games[""].level], [[36, 0, 0, 0], 37]);
    byText("Weiter").click();
    await through(201);
    await dealt();
    assert.match(card().textContent, /^Kapitel geschafft!Das Spam-Meer.*Endlosmodus für Dreierlei/);
    byText("Weiter fressen").click();
    await appears();
    assert.deepEqual(posters().map(([, buttons]) => buttons), [["Noch mal ansehen", "Endlosmodus"], ["Anfangen"], ["Anfangen"], []]);
    // Endlos: Runde für Runde ohne Karte dazwischen, und am Ende zählt, wie weit man kam
    byText("Endlosmodus").click();
    await through(206);
    await dealt();
    assert.equal(card().querySelector("h2").textContent, "Runde 1");
    assert.match(card().textContent, /30 Züge für alles.*höchstens 3 Zauber/);
    await start(peek);
    await win(peek);
    const saving = peek().match.moves, calories = peek().match.score;
    await onwards(peek, 1, false);
    assert.deepEqual([peek().match.moves, peek().match.score, peek().run.score], [saving + 17 + (peek().run.sides.soup ? 6 : 0), calories, calories]);   // Runde 2 legt 17 nach, das Übrige und die Kalorien bleiben
    assert.ok(saving > 5 && calories && peek().match.suspect >= 0);
    await settle(peek);
    delete peek().run.sides.spice;   // das Gewürzregal erlaubt mehr
    peek().run.casts = 3;
    peek().run.spells.expunge.click();
    assert.deepEqual([peek().run.aim, /Drei Zauber je Lauf/.test(peek().run.banter.textContent)], ["", true]);
    assert.deepEqual([peek().run.number, card().hidden, peek().saved.endless, peek().saved.ways, peek().saved.stars.length], [1002, true, [1, 0, 0, 0], [36, 0, 0, 0], 36]);
    peek().match.moves = 1;
    peek().match.goal.eat = [[0, 900]];
    while (card().hidden) { if (!peek().run.busy) swap(...peek().match.possible()[0]); await run(33); }
    assert.match(card().textContent, /^Endstation.*1 Runde geschafft.*Verhungert vor vollem Teller.*So weit bist du noch nie gekommen/);
    assert.ok(card().querySelector(".why").textContent.length > 30);   // auch hier steht, was gefehlt hat
    assert.equal(peek().saved.best.length, 2);   // die Bestenliste zählt nur Level
    game.leave();
  },
  /** Im Endlosmodus gibt es keine Siegkarte. Omas Brief hält ihn kurz an, und Dieters erster Satz zum Rekord bleibt stehen. */
  async endless_mail_from_grandma() {
    const instead = { "belt-view.js": `export const brief = () => ({ how: "So geht es.", count: 5, label: "Sekunden", per: 2, aims: [["Endgegner", [["M0 0h9", "#fff"]], 30]] });
      export const album = () => [];
      export const play = (stage, k, g) => new Promise(done => { globalThis.act = { k, g, done }; g.say("Hunger."); g.signal.addEventListener("abort", () => done(null)); });` };
    const { game, peek } = await load(stand({ level: 37, chapter: 1, ways: [0, 36, 0, 0], stars: "0".repeat(36) + "1".repeat(36), endless: [0, 2, 0, 0], moves: 9 }), { instead });
    await game.enter();
    for (let i = 0; i < 500 && !byText("Endlosmodus, Rekord: Runde 2"); i++) { if (byText("Andere Spiele")) byText("Andere Spiele").click(); await run(33); }
    byText("Endlosmodus, Rekord: Runde 2").click();
    for (let i = 0; i < 500 && !byText("Los geht’s"); i++) await run(1, 1);
    const act = async () => { for (let i = 0; i < 900 && !globalThis.act; i++) await run(33, 1); return globalThis.act; };
    globalThis.act = null;
    byText("Los geht’s").click();
    const first = await act();
    assert.equal(peek().run.banter.textContent, "Hunger.");
    globalThis.act = null;
    first.done({ won: true, score: 900, stars: 1, spare: 0, found: [40], post: { i: 0, text: "Brief eins.", face: [["M0 0h9", "#fff"]] } });
    for (let i = 0; i < 900 && card().hidden; i++) await run(33);
    assert.match(card().textContent, /^Post von Oma, Brief 1Brief eins\.Beigelegt: 3 Züge für den Vorrat\.Weiter$/);
    byText("Weiter").click();
    await run(100);
    assert.equal(globalThis.act, null, "ein Tipper aus dem Spiel blättert den Brief nicht weg");
    await run(700);
    byText("Weiter").click();
    for (let i = 0; i < 900 && !globalThis.act; i++) { card().querySelector(".side")?.click(); await run(33, 1); }
    assert.match(peek().run.banter.textContent, /Noch eine Runde bis zum Rekord/);
    await run(3000);
    globalThis.act.g.say("Hunger.");
    assert.equal(peek().run.banter.textContent, "Hunger.");
    // Die Marke des Endgegners leert sich
    globalThis.act.g.show({ aims: [["Endgegner", [["M0 0h9", "#fff"]], 12]] });
    peek().run.aims.children[0].classList.add("boss");
    globalThis.act.g.show({ aims: [["Endgegner", [["M0 0h9", "#fff"]], 3]] });
    assert.equal(Number(peek().run.aims.children[0].style["--life"]), .25);
    game.leave();
  },
  /** Oma schreibt zurück: Der Brief liegt auf der Karte, die Züge im Vorrat, und im Album kann man nachlesen */
  async grandma_encloses_moves() {
    const instead = { "belt-view.js": `export const brief = () => ({ how: "So geht es.", count: 5, label: "Sekunden", per: 2, aims: [] });
      export const album = () => ({ face: [["M0 0h9", "#fff"]], letters: [[40, "Brief eins."], [41, "Brief zwei."], [42, "Brief drei."]] });
      export const play = (stage, k, g) => new Promise(done => { globalThis.act = { k, g, done }; g.signal.addEventListener("abort", () => done(null)); });` };
    const { game, peek } = await load(stand({ level: 5, chapter: 1, ways: [0, 4, 0, 0], stars: "0".repeat(36) + "1111", poems: [40], moves: 9 }), { instead }), kept = () => server.games[""];
    const round = async (out, go = "Los geht’s") => { for (let i = 0; i < 500 && !byText(go); i++) await run(1, 1); globalThis.act = null; byText(go).click(); for (let i = 0; i < 500 && !globalThis.act; i++) await run(1, 1); const { g } = globalThis.act; globalThis.act.done({ won: true, score: 900, stars: 1, spare: 0, ...out }); for (let i = 0; i < 900 && card().hidden; i++) await run(33); await run(50); return g; };
    await game.enter();
    const g = await round({ found: [41], post: { i: 1, text: "Brief zwei.", face: [["M0 0h9", "#fff"]] } });
    assert.deepEqual([g.album.has(40), g.album.has(41), kept().poems, kept().moves], [true, true, [40, 41], 12]);
    assert.match(card().querySelector(".gran").textContent, /Post von Oma, Brief 2Brief zwei\.Beigelegt: 3 Züge für den Vorrat/);
    await round({}, "Noch mal");   // ohne die Karte vor dem Level
    assert.deepEqual([card().querySelector(".gran"), kept().poems, kept().moves], [null, [40, 41], 12]);
    [...$("view-spiel").all()].find(one => one.attrs["aria-label"] === "Speisekarte und Sammelalbum").click();
    await run(50);
    const pages = globalThis.document.querySelector("dialog.album").querySelectorAll(".gran").map(one => one.textContent);
    assert.deepEqual(pages, ["Post von Oma, Brief 2Brief zwei.", "Post von Oma, Brief 1Brief eins."]);   // der neueste liegt obenauf
    game.leave();
  },
  /** Was die anderen Spiele melden, landet da, wo es bei Dreierlei auch landet. Das Spiel selbst ist hier nur ein Statist. */
  async other_games_report_back() {
    const instead = { "cannon-view.js": `export const brief = () => ({ how: "So geht es.", count: 5, label: "Klopse", per: 2, aims: [["Spammails", [["M0 0h9", "#fff"]], 3]] });
      export const album = () => [];
      export const play = (stage, k, g) => new Promise((done, fail) => { globalThis.act = { stage, k, g, done, fail }; g.signal.addEventListener("abort", () => done(null)); });` };
    const { game, peek } = await load(stand({ level: 4, chapter: 2, ways: [0, 0, 3, 0], stars: "0".repeat(72) + "111", fails: [0, 0, 1, 0], spells: { ball: 2 }, poems: [2], moves: 9 }), { instead });
    const dealt = async () => { for (let i = 0; i < 900 && card().hidden; i++) await run(33); }, title = () => card().querySelector("h2").textContent, kept = () => server.games[""];
    const begin = async () => { globalThis.act = null; byText("Los geht’s").click(); for (let i = 0; i < 500 && !globalThis.act; i++) await run(1, 1); return globalThis.act; };
    await game.enter();
    for (let i = 0; i < 500 && !byText("Los geht’s"); i++) await run(1, 1);
    assert.match(card().textContent, /Spammails: 3.*So geht es\..*Dafür hast du 5 Klopse\..*Extraklops mitnehmen.*Im Gepäck: 2/);
    const { g, k, stage: arena } = await begin();
    assert.deepEqual([k, g.extra, g.help, peek().saved.spells.ball, g.album.has(2), g.album.has(3), arena.isConnected ?? true], [4, 1, 1, 1, true, false, true]);   // nach einer Niederlage ist die Ware schon vorgemerkt
    g.show({ count: 4, score: 1200, bar: [2000, 4000], aims: [["Spammails", [["M0 0h9", "#fff"]], 1]] });
    assert.deepEqual([peek().run.tally.textContent, peek().run.figure.textContent, peek().run.aims.children[0].lastChild.textContent], ["4", "1.200", "1"]);
    g.log("* 550 5.7.1", "good");   // das Protokoll im Terminal
    assert.deepEqual([peek().run.terminal.lastChild.textContent, peek().run.terminal.lastChild.className], ["* 550 5.7.1", "good"]);
    // Es fehlt etwas: Vorrat gegen Klopse, oder aufgeben
    const more = g.more("Klopse", "Zu wenig Klopse.");
    assert.equal(title(), "Fast!");
    assert.ok(card().textContent.includes("Zu wenig Klopse."));   // warum Schluss ist, steht dabei
    peek().run.lid.click();   // Der Deckel und die Karte sind Umwege, keine Aufgabe
    assert.equal(title(), "Fast!");
    peek().run.title.click();
    await unrolled();
    sheet().querySelectorAll(".stop").find(one => one.textContent.trim() === "2").click();
    await run(600);
    assert.equal(title(), "Mitten im Essen aufstehen?");
    byText("Weiterspielen").click();
    assert.deepEqual([title(), peek().run.started], ["Fast!", true]);
    byText("2 Klopse aus dem Vorrat (kostet 5 Züge)").click();
    assert.deepEqual([await more, peek().saved.moves], [2, 4]);
    const none = g.more();
    byText("Aufgeben").click();
    assert.deepEqual([await none, await g.more()], [0, 0]);   // öfter als zweimal wird nicht gefragt
    globalThis.act.done({ won: false, score: 1200, stars: 0, spare: 0, why: "Zu viel Oma getroffen.", found: [5, 2, 5, 7] });
    await dealt();
    await run(50);
    assert.match(card().textContent, /^Teller nicht leer.*Zu viel Oma getroffen\..*Spammails: 1/);
    assert.deepEqual([kept().fails, kept().ways, [...kept().poems].sort()], [[0, 0, 2, 0], [0, 0, 3, 0], [2, 5, 7]]);
    // Gewonnen: Stern, Weg und Vorrat gehören zum dritten Kapitel
    byText("Noch mal von vorn").click();
    for (let i = 0; i < 500 && !byText("Los geht’s"); i++) await run(1, 1);
    await begin();
    globalThis.act.done({ won: true, score: 8000, stars: 2, spare: 3 });
    await dealt();
    await run(50);
    assert.match(card().textContent, /^Restlos verputzt!8\.000 Kalorien/);
    assert.deepEqual([kept().ways, kept().fails, kept().stars.slice(72), kept().level, kept().best[0].slice(0, 2)], [[0, 0, 4, 0], [0, 0, 0, 0], "1112", 5, [8000, 76]]);
    // Wer geht, lässt nichts zurück
    byText("Nächstes Level").click();
    await walked();
    for (let i = 0; i < 500 && !byText("Los geht’s"); i++) await run(1, 1);
    const { g: last } = await begin();
    game.leave();
    await run(50);
    assert.deepEqual([last.signal.aborted, waitingFrames(), intervals(), errors], [true, 0, 0, []]);
    // Fenster zu mitten im letzten Schlag: gewonnen ist gewonnen
    await game.enter();
    for (let i = 0; i < 500 && !byText("Los geht’s"); i++) await run(1, 1);
    const { g: blow } = await begin(), from = kept().ways[2];
    blow.show({ score: 3000, bar: [2000, 4000] });
    blow.finale();
    await run(100);
    fireWindow("pagehide");
    await run(50);
    assert.deepEqual([kept().ways[2] - from, kept().stars.at(-1), kept().best.some(([score]) => score === 3000)], [1, "1", true]);
    game.leave();
    await run(1000);
    assert.equal(kept().ways[2] - from, 1);
    // Geht das Spiel kaputt, geht nur das Spiel zu
    await game.enter();
    for (let i = 0; i < 500 && !byText("Los geht’s"); i++) await run(1, 1);
    await begin();
    globalThis.act.fail(new Error("kaputt"));
    await run(200);
    assert.deepEqual([peek().run, errors.length, waitingFrames()], [null, 1, 0]);
    errors.length = 0;
  },
  /** Wer mitten in der Schlussszene geht, bekommt sie beim nächsten Mal, und das Geschenk genau einmal */
  async the_end_of_a_chapter_is_never_lost() {
    const { game, peek } = await load(stand({ plain: true, told: [36, 0, 0, 0, 0], ways: [35, 0, 0, 0], level: 36, stars: "3".repeat(35) })), goods = () => Object.values(peek().saved.spells).reduce((sum, n) => sum + n, 0), scene = async () => { for (let i = 0; i < 500 && !stage(); i++) await run(1, 1); assert.ok(stage()); await run(360); };
    await game.enter();
    await start(peek);
    await win(peek);
    while (card().hidden) await run(33);
    await run(100);
    const before = goods();
    byText("Weiter").click();
    await scene();
    game.leave();
    await run(50);
    await game.enter();
    await scene();
    onward(true);
    for (let i = 0; i < 500 && (card().hidden || !card().textContent.startsWith("Kapitel geschafft!")); i++) await run(1, 1);
    assert.deepEqual([goods() - before, peek().saved.told[0], server.games[""].told[0]], [6, 37, 37]);   // von jedem Zauber einen
    game.leave();
    await run(50);
    await game.enter();
    await posters();   // und danach nie wieder
    assert.equal(stage(), null);
  },
  /** Räumen Ketten die markierte Sorte öfter ab, als Dieter Lektionen braucht, wird trotzdem weitergemalt */
  /** FILTER stempelt mitten im Level um, zweimal, ohne Zug und ohne Vorrat. Im Endloslauf sind nach drei Zaubern die Knöpfe zu. */
  async stamp_another_kind() {
    const { game, peek } = await load(stand({ level: 9, stars: "2".repeat(8), told: [9, 9, 9, 9, 9] }));
    await game.enter();
    await run(100);
    byText("Los geht’s").click();
    await run(2500);
    const { run: now, match } = peek(), field = now.field, { moves } = match, press = async at => { const [x, y] = [now.left + (at % 8 + .5) * now.cell, now.top + (Math.floor(at / 8) + .5) * now.cell]; field.fire("pointerdown", { clientX: x, clientY: y, button: 0, pointerId: 1 }); await run(1500); };
    const other = not => match.cells.findIndex(({ kind }) => kind >= 0 && kind !== match.suspect && kind !== not), was = match.suspect;
    assert.deepEqual([now.refile.hidden, barred(now.refile), now.refile.querySelector("b").textContent], [false, false, "2"]);
    now.refile.click();
    await press(match.cells.findIndex(({ kind }) => kind === was));
    assert.deepEqual([match.suspect, match.refilters, now.aim], [was, 2, "filter"]);
    const first = other(was), { kind } = match.cells[first];
    await press(first);
    assert.deepEqual([match.suspect, match.refilters, now.aim, now.busy, match.moves, now.refile.querySelector("b").textContent], [kind, 1, "", false, moves, "1"]);
    now.refile.click();
    await press(other(was));
    assert.deepEqual([match.refilters, barred(now.refile)], [0, true]);
    now.refile.click();
    assert.match(now.banter.textContent, /Mehr als zweimal umstempeln/);   // Der gesperrte Knopf sagt, warum
    game.leave();
    await run(50);
    assert.deepEqual(errors, []);
  },
  async more_lessons_than_dots() {
    const { game, peek } = await load(stand({ ways: [36, 0, 0, 0], level: 37, stars: "3".repeat(36), wins: 3 }));
    await game.enter();
    await chooser();
    byText("Endlosmodus").click();
    await run(200);
    await start(peek);
    await settle(peek);
    peek().run.taught.fill(9);
    for (let i = 0; i < 20; i++) await run(33);
    assert.ok(card().hidden, card().textContent);
    peek().match.moves = 1;
    peek().match.goal.eat = peek().match.goal.eat.map(([kind]) => [kind, 900]);
    while (card().hidden) { if (!peek().run.busy) swap(...peek().match.possible()[0]); await run(33); }
    assert.match(card().textContent, /^EndstationGleich in Runde 1/);
    byText("Andere Spiele").click();
    await run(200);
    assert.equal(peek().saved.wins, 3, "Endlos kostet keine Siegesserie");
  },
  /** Endlos heißt ohne Pause: Kein Umweg führt nach der Endstation in dieselbe Runde zurück */
  async endless_starts_over() {
    const { game, peek } = await load(stand({ ways: [36, 0, 0, 0], level: 37, stars: "3".repeat(36), endless: [2, 0, 0, 0] }));
    await game.enter();
    await chooser();
    byText("Endlosmodus, Rekord: Runde 2").click();
    await run(200);
    await start(peek);
    const heard = [];
    for (let k = 1; k < 4; k++) { await onwards(peek, k); heard.push(peek().run.banter.textContent); }
    assert.match(heard[0], /Noch eine Runde bis zum Rekord/);
    assert.match(heard[1], /Genau hier war beim Rekord Schluss/);   // in Runde 3 war man schon, nur geschafft hat man sie nicht
    assert.match(heard[2], /So weit warst du noch nie/);
    peek().match.moves = 1;
    peek().match.goal.eat = peek().match.goal.eat.map(([kind]) => [kind, 900]);
    while (card().hidden) { if (!peek().run.busy) swap(...peek().match.possible()[0]); await run(33); }
    assert.match(card().textContent, /^Endstation3 Runden geschafft/);
    byText("Andere Spiele").click();
    (await chooser()).close();
    await run(200);
    assert.equal(peek().run.number, 1001);
  },
  /** Auch mitten im Endlosmodus lässt sich die Karte ausrollen */
  async map_while_endless() {
    const { game, peek } = await load(stand({ ways: [0, 36, 0, 0], chapter: 1, level: 37, stars: "0".repeat(36) + "3".repeat(36), endless: [0, 2, 0, 0] }));
    await game.enter();
    for (let i = 0; i < 500 && !byText("Andere Spiele"); i++) await run(1, 1);
    await chooser();
    byText("Endlosmodus, Rekord: Runde 2").click();
    await run(200);
    assert.equal(peek().run.number, 2001);
    peek().run.title.click();
    await unrolled();
    assert.equal(sheet().querySelectorAll(".stop").length, 36);
    sheet().close();
    game.leave();
    await run(50);
    assert.deepEqual(errors, []);
  },
  /** Nach der dritten Endlosrunde macht die Kantine auf. Die Beilage gilt, bis der Lauf zu Ende ist. */
  /** Das Tagesgericht: eine Runde am Tag, für alle dieselbe, und nur der erste Teller zählt */
  async dish_of_the_day() {
    while (today() % 3) time += 24 * HOUR;   // jeden dritten Tag ist Dreierlei dran
    const { game, peek } = await load(stand({ dish: [today() - 1, 2, 4000, ...Array(8).fill(3)], wins: 2 }));
    const course = await import("../spamdizzle/static/chapters.js"), dish = await import("../spamdizzle/static/dish.js"), { level } = await import("../spamdizzle/static/match.js"), n = course.menu(today());
    for (let day = 20000; day < 20100; day++) {
      const n = course.menu(day), c = course.chapter(n);
      assert.ok(course.dish(n) && !course.endless(n) && !course.boss(n) && c < 3 && course.place(n) > 6 && course.place(n) < 36 && course.place(n) % 12 && course.step(n) === course.place(n) && dish.named(day));
      assert.ok(c === course.chapter(course.menu(day + 3)) && c !== course.chapter(course.menu(day + 1)));
    }
    for (const [one, other, best] of [[[], [], 0], [[5, 1, 9], [], 0], [[], [5, 1, 9], 1], [[5, 1, 9, 1], [6, 0, 9], 1], [[6, 3, 9, 1, 2], [6, 0, 9, 1], 0], [[6, 3, 9, 1], [6, 0, 9, 1, 1], 1], [[6, 2, 9], [6, 2, 9, ...Array(9).fill(1)], 0], [[6, 0, 9], [6, 1, 9, 1], 1]]) assert.equal(dish.fresher(one, other), [one, other][best]);
    const full = { dish: [1, 0, 0] };
    assert.deepEqual([2, 3, 1, 0, 3, 3, 3, 3, 3, 3].map((stars, i) => dish.serve(full, i + 2, stars, 100)), Array(10).fill(null));
    assert.deepEqual([full.dish, dish.serve(full, 12, 2, 1e9), full.dish], [[11, 3, 100, 2, 3, 1, 3, 3, 3, 3, 3, 3], [2, 3, 1, 3, 3, 3, 3, 3, 3, 2], [12, 2, 1e7]]);

    assert.equal(course.game(n), "match");
    await game.enter();
    const board = (await chooser()).querySelector(".slate");
    assert.ok(board.textContent.includes(dish.named(today())) && board.querySelectorAll(".inked").length === 8);
    byText("Bestellen").click();
    await run(200);
    assert.deepEqual([peek().run.number, card().querySelector("h2").textContent, peek().saved.chapter], [n, "Tagesgericht", 0]);
    assert.equal(peek().run.title.textContent, "Tagesgericht");   // für den Namen des Spiels daneben ist auf dem Handy kein Platz
    await start(peek);
    const first = peek().match.cells.map(({ kind }) => kind).join("");
    assert.deepEqual([peek().match.moves, peek().match.cells.some(({ power }) => power), barred(spell("EXPUNGE"))], [level(course.step(n)).moves, false, true]);   // kein Sprengstoff aus der Siegesserie, keine Zauber
    peek().run.lid.click();
    assert.ok(card().hidden);   // auch kein Vorrat
    const before = { ...peek().saved, spells: { ...peek().saved.spells } };
    await win(peek);
    await meal();
    const { saved, run: now } = peek(), { score, stars } = { score: now.booked.score, stars: now.booked.now };
    assert.deepEqual(saved.dish, [today(), stars, score, ...Array(8).fill(3), stars]);
    assert.deepEqual([saved.wins, saved.stars, saved.ways, saved.best, saved.level, saved.spells], [before.wins, before.stars, before.ways, before.best, before.level, before.spells]);
    assert.ok(card().querySelector("textarea").value.includes(dish.named(today())) && card().querySelectorAll(".inked").length === 9);
    byText("Kopieren und angeben").click();
    await run(50);
    byText("Nachschlag").click();
    await run(100);
    await start(peek);
    assert.equal(peek().match.cells.map(({ kind }) => kind).join(""), first);   // derselbe Teller
    peek().match.moves = 1;
    peek().match.goal.spam = 99;
    swap(...peek().match.possible()[0]);
    for (let i = 0; i < 900 && peek().run.fared !== "lost"; i++) await run(33);
    await run(100);
    assert.deepEqual([card().querySelector("h2").textContent, card().querySelector("textarea") ?? null, saved.dish.length], ["Teller nicht leer", null, 12]);
    assert.ok(card().querySelector(".why").textContent.length > 30);
    byText("Andere Spiele").click();
    assert.ok((await posters()).querySelector(".slate").textContent.includes("Heute schon verputzt"));
    sheet().close();
    await run(100);

    time += 72 * HOUR;   // drei Tage später gibt es wieder Dreierlei, und die Karte wird voll
    peek().saved.day = today();
    await chooser();
    byText("Bestellen").click();
    await run(200);
    await start(peek);
    const many = Object.values(saved.spells).reduce((sum, one) => sum + one, 0);
    await win(peek);
    await meal();
    assert.deepEqual([saved.dish.length, Object.values(saved.spells).reduce((sum, one) => sum + one, 0) - many, card().querySelectorAll(".inked").length, card().querySelectorAll(".inked")[0].textContent], [3, 3, 10, "★★★"]);
    byText("Weiter fressen").click();
    await run(100);
    assert.equal(peek().run.number, 33);
    // Morgen ist ein Spiel dran, das noch niemand kennt: Der Teller wartet, bis Level 1 probiert ist
    time += 24 * HOUR;
    peek().saved.day = today();
    await chooser();
    byText("Bestellen").click();
    for (let i = 0; i < 500 && !byText("Erst Level 1 probieren"); i++) await run(1, 1);
    const c = course.chapter(course.menu(today()));
    assert.deepEqual([c > 0, /Zum ersten Mal hier\? .*bis Mitternacht/.test(card().textContent), peek().run.unit.textContent, peek().run.trophy.hidden], [true, true, "Kalorien", false]);
    byText("Erst Level 1 probieren").click();
    await run(200);
    assert.deepEqual([peek().run.number, dish.eaten(peek().saved, today())], [course.first(c), false]);
    time -= 96 * HOUR;
    game.leave();
    await run(50);
    assert.deepEqual(errors, []);
  },
  async canteen() {
    const { game, peek } = await load(stand({ ways: [36, 0, 0, 0], level: 37, stars: "3".repeat(36), endless: [2, 0, 0, 0] })), { MOST, SIDES, menu } = await import("../spamdizzle/static/canteen.js"), { supply } = await import("../spamdizzle/static/match.js");
    for (const name of Object.keys(SIDES)) for (let i = 0; i < 50; i++) { const two = menu(name), full = menu(name, MOST); assert.ok(new Set(two).size === 2 && two.every(key => SIDES[name][key].length === 3) && new Set(full).size === 2 && !full.some(key => MOST[key])); }   // was nichts mehr bringt, steht nicht mehr zur Wahl
    await game.enter();
    await chooser();
    byText("Endlosmodus, Rekord: Runde 2").click();
    await run(200);
    await start(peek);
    await win(peek);   // schon nach der ersten Runde
    for (let i = 0; i < 400 && card().hidden; i++) await run(33);
    const choices = card().querySelectorAll(".side"), key = Object.keys(SIDES.match).find(one => SIDES.match[one][0] === choices[0].querySelector("strong").textContent), { moves } = peek().match;
    assert.deepEqual([choices.length, card().querySelector("h2").textContent, card().querySelector(".eaten-sides") ?? null], [2, "Die Kantine hat auf", null]);
    choices[0].click();   // zu früh: Das galt noch dem Spiel
    peek().run.title.click();
    assert.deepEqual([card().hidden, peek().run.sides, sheet() ?? null], [false, {}, null]);
    await run(700);
    choices[0].click();
    for (let i = 0; i < 400 && peek().run.number !== 1002; i++) await run(33);
    await settle(peek);
    const { run: now, match } = peek();
    assert.deepEqual(now.sides, { [key]: 1 });
    assert.deepEqual([match.refilters, match.mercy, match.cells.some(({ power }) => power)], [key === "pad" ? 3 : 2, key === "bless", key === "crust"]);
    assert.equal(match.moves - moves, supply(2) + (key === "soup" ? 6 : 0));
    game.leave();
    await run(50);
    assert.deepEqual(errors, []);
  },
  /** Ein anderes Gerät hat inzwischen gespeichert: Was hier gewonnen wurde, kommt dazu, was beide schon verbucht haben, nur einmal */
  async what_two_devices_won() {
    const { game, peek } = await load(stand({ plain: true, level: 12, ways: [11, 0, 0, 0], stars: "3".repeat(11), wins: 2 })), goods = one => Object.values(one.spells).reduce((sum, n) => sum + n, 0);
    await game.enter();
    await start(peek);
    const before = goods(peek().saved), mine = { ...peek().saved };
    server.games[""] = { ...structuredClone(server.games[""]), ways: [11, 0, 1, 0], level: 13, stars: "3".repeat(11).padEnd(72, "0") + "2", chapter: 2, moves: 25, rev: 5 };
    Object.assign(server.games[""], { day: today() - 1, streak: 4 });   // dort war heute noch niemand
    await win(peek);
    while (card().hidden) await run(33);
    await run(300);
    const there = server.games[""];
    assert.deepEqual([there.day, there.streak, peek().saved.day], [today(), mine.streak, today()]);   // sonst gäbe es die Tagesration noch einmal
    assert.deepEqual([there.ways, there.wins, there.moves >= 25, goods(there) > before, goods(there) - goods(peek().saved)], [[12, 0, 1, 0], 3, true, true, 0]);
    // Zwei Betriebe lassen sich nicht mischen: Es gilt der, der weiter ist
    for (const [mine, theirs, best, vows] of [[{ v: 1, sum: 5 }, null, 5], [{ v: 1, sum: 5 }, { v: 1, sum: 9 }, 9], [{ v: 1, sum: 5, runs: 1 }, { v: 1, sum: 9 }, 5], [null, { v: 1, sum: 9 }, 9], [{ v: 1, sum: 5, vows: 1 }, { v: 1, sum: 9, vows: 4 }, 9, 5], [{ v: 1, sum: 5, runs: 1 }, { v: 1, sum: 9, vows: 2 }, 5, 2]]) {
      peek().saved.firm = mine;
      Object.assign(server.games[""], { firm: theirs, rev: server.games[""].rev + 1 });
      [...$("view-spiel").all()].find(node => node.attrs["aria-label"] === "Musik").click();
      await hide();
      await run(300);
      assert.deepEqual([server.games[""].firm.sum, peek().saved.firm.sum, server.games[""].firm.vows], [best, best, vows]);   // erfüllte Auflagen gelten aus beiden
    }
    // Anderswo weggeworfen: Sie kommt nicht zurück
    delete server.games[""];
    peek().run.card.querySelector(".go").focus();
    [...$("view-spiel").all()].find(node => node.attrs["aria-label"] === "Musik").click();
    await hide();
    await run(300);
    assert.deepEqual([server.games[""], server.reloads > 0], [undefined, true]);
  },
  /** Ein altes Level noch einmal: Die Serie zählt, aber die Speisekammer füllt sich davon nicht */
  /** Eine Übersicht von vor dem letzten Speichern sieht aus, als wäre das Gelernte gelöscht. Das ist es erst, wenn es die nächste auch sagt. */
  async an_old_overview_is_no_loss() {
    const { core, game, peek } = await load(stand({ level: 5, stars: "3333", counted: 50, moves: 10 }), { eaten: 40 }), told = async eaten => { core.state.overview = { ...core.state.overview, total: { eaten } }; await run(1500); return [peek().saved.counted, peek().saved.moves]; };
    await game.enter();
    await start(peek);
    await run(1500);
    assert.deepEqual([peek().saved.counted, peek().saved.moves], [50, 10]);
    assert.deepEqual([await told(52), await told(3), await told(3), await told(5)].map(([counted]) => counted), [52, 52, 3, 5]);
    game.leave();
    await run(50);
  },
  /** Eine weggeworfene Dose ist weg, auch wenn anderswo schon eine neue angefangen wurde, und auch, wenn deren Zählung zufällig passt */
  async thrown_away_is_gone() {
    const { game, peek } = await load(stand({ level: 12, ways: [11, 0, 0, 0], stars: "3".repeat(11), rev: 5 })), music = () => [...$("view-spiel").all()].find(node => node.attrs["aria-label"] === "Musik");
    await game.enter();
    server.games[""] = stand({ level: 2, ways: [1, 0, 0, 0], stars: "1", rev: 1e6 + 5 });
    const { reloads = 0 } = server;
    music().click();
    await hide();
    await run(300);
    assert.deepEqual([server.games[""].level, server.reloads > reloads, peek().dirty], [2, true, false]);
    game.leave();
    await run(50);
    await game.enter();
    assert.equal(peek().saved.level, 2);
  },
  /** Der Server hat gespeichert, nur seine Antwort ging verloren: Gewonnenes zählt nicht doppelt, auch wenn dazwischen ein anderes Gerät dran war */
  async a_lost_answer_counts_once() {
    for (const between of [false, true]) {
      const { game, peek } = await load(stand({ plain: true, spells: { sort: 3, search: 5 }, moves: 10 })), hurry = async () => { for (let i = 0; i < 40; i++) await run(400); };
      await game.enter();
      server.lost = 1;
      peek().saved.spells.sort += 2;
      peek().saved.moves -= 4;
      peek().touch();
      await run(300);
      assert.deepEqual([server.lost, server.games[""].spells.sort, server.games[""].moves, peek().dirty], [0, 5, 6, true]);
      if (between) Object.assign(server.games[""], { rev: server.games[""].rev + 1, moves: 7, spells: { ...server.games[""].spells, search: 4 }, marks: [...server.games[""].marks, 77] });   // legt einen Zug dazu und verzaubert einen
      await hurry();
      assert.deepEqual([server.games[""].spells.sort, server.games[""].moves, server.games[""].spells.search, peek().saved.spells.sort, peek().dirty], [5, between ? 7 : 6, between ? 4 : 5, 5, false]);
      game.leave();
      await run(50);
    }
    errors.length = 0;
  },
  /** Was auf zwei Geräten verbraucht wurde, ist auf beiden weg. Und mitgenommen wird nur, was noch da ist. */
  async spent_is_spent() {
    const instead = { "cannon-view.js": `export const brief = () => ({ how: "", count: 5, label: "Klopse", per: 2, aims: [] });
      export const play = (stage, k, g) => new Promise(done => { globalThis.act = { g }; g.signal.addEventListener("abort", () => done(null)); });` };
    const { game, peek } = await load(stand({ level: 4, chapter: 2, ways: [0, 0, 3, 0], stars: "0".repeat(72) + "111", fails: [0, 0, 2, 0], spells: { sort: 3, ball: 1 }, moves: 20 }), { instead });
    await game.enter();
    for (let i = 0; i < 500 && !byText("Los geht’s"); i++) await run(1, 1);
    assert.ok(peek().run.pack);
    peek().saved.spells.sort--;
    peek().touch(false);
    Object.assign(server.games[""], { rev: 9, moves: 15, spells: { sort: 3, ball: 0 } });
    await hide();
    await run(300);
    assert.deepEqual([server.games[""].spells.sort, server.games[""].moves, server.games[""].spells.ball], [2, 15, 0]);
    globalThis.act = null;
    byText("Los geht’s").click();
    for (let i = 0; i < 500 && !globalThis.act; i++) await run(1, 1);
    assert.deepEqual([peek().saved.spells.ball, peek().run.pack, globalThis.act.g.extra], [0, false, 0]);
    game.leave();
    await run(50);
    assert.deepEqual([server.games[""].spells.ball, peek().dirty], [0, false]);
  },
  async old_levels_are_no_farm() {
    const { game, peek } = await load(stand({ wins: 0, seen: 999 })), all = () => Object.values(peek().saved.spells).reduce((sum, n) => sum + n, 0);
    await game.enter();
    for (let i = 0; i < 40 && card().querySelector("h2").textContent !== "Level 1"; i++) { card().querySelector(".turn").click(); await run(60); }
    const before = all(), { pig, meat } = peek().saved;
    byText("Los geht’s").click();
    for (let i = 0; i < 5; i++) { await settle(peek); await win(peek); while (card().hidden) await run(33); await run(100); byText("Noch mal").click(); await run(100); }
    assert.deepEqual([peek().saved.pig - pig, peek().saved.meat - meat, peek().saved.wins], [0, 5, 5]);
    assert.ok(all() - before <= 2);   // fünf Sterne sind eine Stufe im Fleischpass
  },
  /** Wer verliert, will sofort wieder rein: keine Karte mehr, die man eben erst gelesen hat. Gibt es etwas zu entscheiden, steht nur das da. */
  async again_without_reading() {
    for (const [level, cards] of [[3, false], [20, true]]) {
      const { game, peek } = await load(stand({ level, stars: "3".repeat(level - 1) }));
      await game.enter();
      await start(peek);
      const { match } = peek();
      match.moves = 1;
      match.goal.eat = match.goal.eat.map(([kind]) => [kind, 900]); match.goal.mail &&= 900;
      while (card().hidden) { if (!peek().run.busy) swap(...match.possible()[0]); await run(33); }
      assert.equal(card().querySelector("h2").textContent, "Teller nicht leer");
      const all = card().querySelectorAll("button").map(one => one.textContent), first = all.findIndex(text => text === "Noch mal von vorn");
      assert.ok(first >= 0 && first < all.findIndex(text => text === "Zum Laden"), all.join(" | "));   // erst weiterspielen, dann der Laden
      byText("Noch mal von vorn").click();
      assert.equal(card().hidden, !cards, String(level));
      if (cards) { assert.ok(card().querySelector(".suspects") && !card().querySelector(".perk") && !card().querySelector(".subject")); byText("Los geht’s").click(); }
      assert.match(peek().run.banter.textContent, /^Hier ging es schon schief, also wird jetzt für dich geschummelt\. Dafür zählen/);
      assert.equal(await settle(peek), "frei");
      assert.equal(peek().run.number, level);
      game.leave();
    }
  },
  /** Bei langen Ketten bleibt ein Spruch lange genug stehen, um gelesen zu werden. Was wichtig ist, kommt trotzdem sofort. */
  async bubble_can_be_read() {
    const { game, peek } = await load(stand());
    await game.enter();
    await start(peek);
    const { run: here, chat, say } = peek(), told = [];
    await run(2000);
    for (const text of ["eins", "zwei", "drei", "vier"]) { chat([text]); told.push(here.banter.textContent); await run(700); }
    assert.deepEqual(told, ["eins", "eins", "eins", "vier"]);
    say("Wichtig!"); assert.equal(here.banter.textContent, "Wichtig!");
    game.leave();
  },
  /** Auf jeder Karte steht der Fokus auf etwas, sonst fängt die Tastatur ganz oben an. Und Vorleser hören, wie die Karte heißt. */
  async cards_keep_the_focus() {
    const { game, peek } = await load(stand()), where = () => document.activeElement?.textContent;
    await game.enter();
    await start(peek);
    const { match } = peek();
    match.moves = 1;
    match.goal.eat = match.goal.eat.map(([kind]) => [kind, 900]);
    while (card().hidden) { if (!peek().run.busy) swap(...match.possible()[0]); await run(33); }
    byText("Zum Laden").click();
    assert.ok(card().contains(document.activeElement) && document.activeElement.className.startsWith("deal"), where());
    assert.deepEqual([card().attrs["aria-labelledby"], card().querySelector("h2").id], ["card-title", "card-title"]);
    byText("Lieber selber spielen").click();
    assert.ok(card().contains(document.activeElement));
  },
  /** Das Finale ist ein einziges Level: Der Betrieb wird laufend gespeichert, jede Pleite rückt auf der Karte weiter, und nach der zwölften
   * kommen Schluss, Abspann und noch eine Szene. Wer im Abspann geht, sieht alles noch einmal. */
  async the_finale() {
    const instead = { "clicker-view.js": `export const brief = () => ({ how: "Ein Betrieb, der bleibt.", aims: [["Pleiten", [["M0 0h9", "#fff"]], 12]] });
      export const play = (stage, k, g) => new Promise(done => { globalThis.act = { g, done }; g.signal.addEventListener("abort", () => { g.store(globalThis.act.last); done(null); }); });` };
    const { game, peek, story } = await load(stand({ ways: [36, 36, 36, 0], level: 109, chapter: 3, stars: "3".repeat(106) + "21", told: [36, 36, 36, 0, 0], counted: 100 }), { eaten: 100, instead }), kept = () => server.games[""];
    const dealt = async () => { for (let i = 0; i < 900 && card().hidden; i++) await run(33); await run(50); }, title = () => card().querySelector("h2").textContent, ready = async () => { for (let i = 0; i < 500 && !/Firma|Betrieb/.test(card().querySelector("h2")?.textContent || ""); i++) await run(1, 1); };
    const through = async key => { await opened(); assert.equal(stage().querySelector(".talk").querySelector("p").textContent, story.SCENES[key][1][1]); onward(true); await run(50); };
    const work = async name => { await ready(); globalThis.act = null; byText(name).click(); for (let i = 0; i < 500 && !globalThis.act; i++) await run(1, 1); return globalThis.act; };
    await game.enter();
    globalThis.act = null;
    await through(109);   // beim ersten Mal geht es ohne weitere Karte in den Betrieb, dort steht alles Nötige
    for (let i = 0; i < 500 && !globalThis.act; i++) await run(1, 1);
    assert.deepEqual([card().hidden, peek().run.title.textContent, peek().run.other, document.documentElement.classList.contains("mash")], [true, "Klickbetrug: Firma 1", "clicker", true]);
    const one = globalThis.act, firm = globalThis.act.last = { v: 1, sum: 500, firm: 1, runs: 0, staff: [3, 0] };
    assert.deepEqual([one.g.firm, one.g.stars, one.g.paused()], [null, 321, false]);
    // Buchstabensuppe: Der Titel verschwindet Portion für Portion und kommt wieder
    const name = document.getElementById("view-spiel").querySelector("h1"), holes = () => name.querySelectorAll(".nibbled").length, stolen = [];
    for (let n = 1; n <= 9; n++) stolen.push(one.g.nibble(n));
    assert.deepEqual([stolen.every(Boolean), [...stolen.join("")].sort().join(""), holes(), name.textContent], [true, [..."DOSENRAUSCH"].sort().join(""), 11, "Dosenrausch"]);
    one.g.nibble(0); assert.deepEqual([holes(), name.textContent], [0, "Dosenrausch"]);
    // Oben steht die Zeit, denn die zählt hier, und kein Highscore aus einem anderen Spiel
    one.g.show({ count: 12, score: 5000, time: 3725, bar: [8760, 10020], aims: [] });
    assert.deepEqual([peek().run.figure.textContent, peek().run.unit.textContent, peek().run.trophy.hidden], ["1:02:05", "Spielzeit", true]);
    // Die Frist für die Sterne zählt herunter, und ist sie um, verschwindet ein Stern
    const star = [["M0 0h9", "#fff"]], due = () => { const [chip] = peek().run.aims.children; return [chip.querySelectorAll("svg").length, chip.lastChild.textContent]; }, still = (stars, text) => { one.g.show({ count: 12, score: 5000, time: 3726, bar: [8760, 10020], aims: [["Sterne", Array(stars).fill(star), stars, text]] }); return due(); };
    assert.deepEqual([still(3, "noch 50 min"), still(3, "noch 49 min"), still(2, "noch 5 min"), still(2, "noch 4 min")], [[3, "noch 50 min"], [3, "noch 49 min"], [2, "noch 5 min"], [2, "noch 4 min"]]);
    // Drei Minuten Arbeit sind höchstens zwölf Speicherungen, eine Pleite zählt sofort
    const { rev = 0 } = kept();
    for (let i = 0; i < 60; i++) { one.g.store({ ...firm, sum: 500 + i }); await run(100); }
    assert.ok((kept().rev || 0) - rev <= 1);
    one.g.store({ ...firm, sum: 9000, firm: 3 });
    await run(50);
    assert.deepEqual([kept().ways, kept().level, kept().firm.sum, kept().firm.eaten, peek().run.title.textContent], [[36, 36, 36, 2], 111, 9000, 100, "Klickbetrug: Firma 3"]);
    // Vor Firma 3 wird erzählt, einmal
    const told = one.g.scene(3);
    await through(111);
    await told;
    await one.g.scene(3);
    assert.deepEqual([peek().saved.told[3], sheet()?.querySelector?.(".talk") ?? null], [3, null]);
    // Ein anderes Gerät war inzwischen fleißiger: Dessen Betrieb gilt, und das Spiel macht mit ihm weiter
    server.games[""] = { ...structuredClone(server.games[""]), firm: { ...firm, sum: 9400, firm: 3, staff: [30, 9], eaten: 100 }, rev: server.games[""].rev + 1 };
    const before = globalThis.act; one.g.store({ ...firm, sum: 9100, firm: 3 }); await peek().keep?.(); for (let i = 0; i < 40 && globalThis.act === before; i++) { one.g.store({ ...firm, sum: 9100 + i, firm: 3 }); await run(2000); }
    assert.notEqual(globalThis.act, before, "die Runde fängt mit dem neueren Betrieb neu an"); assert.deepEqual([globalThis.act.g.firm.sum, globalThis.act.g.firm.staff], [9400, [30, 9]]); assert.equal(kept().firm.sum, 9400);
    // Erfüllte Auflagen gelten von beiden Geräten, egal welcher Betrieb weiter ist
    server.games[""] = { ...structuredClone(server.games[""]), firm: { ...firm, sum: 9000, firm: 3, vows: 2 }, rev: server.games[""].rev + 1 };
    const { g } = globalThis.act; for (let i = 0; i < 20; i++) { g.store({ ...firm, sum: 9450 + i, firm: 3, vows: 1 }); await run(2000); }
    assert.ok(kept().firm.sum >= 9450); assert.equal(kept().firm.vows, 3);
    globalThis.act.last = before.last;
    // Gehen und wiederkommen: Es geht weiter, wo der Betrieb steht, und was inzwischen gefressen wurde, zählt dort
    globalThis.act.last = { ...firm, sum: 9500, firm: 3 };
    game.leave();
    await run(50);
    assert.deepEqual([kept().firm.sum, waitingFrames(), errors], [9500, 0, []]);
    server.overview.total.eaten = 107;
    await game.enter();
    const two = await work("An die Arbeit"), fed = [];
    two.g.fed(n => fed.push(n));
    assert.deepEqual([two.g.firm.sum, title(), fed], [9500, "Firma 3 von 12", fed.length ? [7] : []]);
    // Alle zwölf sind weg: Das steht fest, bevor gefeiert wird
    two.g.show({ count: 1, score: 11000, bar: [8040, 9480], aims: [["Pleiten", [["M0 0h9", "#fff"]], 1]] });
    assert.deepEqual([peek().run.score, errors], [11000, []]);
    two.g.store({ ...firm, sum: 1e12, firm: 13 }, 2);
    await run(50);
    assert.deepEqual([kept().ways[3], kept().level, kept().stars.slice(105)], [12, 121, "321" + "2".repeat(12)]);
    two.done({ won: true, stars: 2, score: 70000, lines: ["Siebzig Minuten."] });
    await dealt();
    assert.match(card().textContent, /^Alle zwölf pleite!.*Siebzig Minuten\..*Dazu gibt es:/);
    byText("Weiter").click();
    await through(204);
    await dealt();
    assert.match(card().textContent, /^Abspann/);
    byText("Weiter").click();
    await through(205);
    await dealt();
    assert.match(card().textContent, /^Geschichte geschafft!.*meldet Insolvenz an/);
    // Danach läuft der Betrieb weiter, und gezählt werden die Insolvenzen
    byText("Weiter fressen").click();
    await posters();
    assert.deepEqual([...sheet().querySelectorAll(".poster").at(-1).querySelectorAll("button")].map(one => one.textContent), ["Weiter"]);
    sheet().querySelectorAll(".poster").at(-1).querySelector(".solid").click();
    const three = await work("An die Arbeit");
    assert.equal(three.g.firm.firm, 13);
    // Beim nächsten Mal geht es von der Siegkarte gleich zur Insolvenz
    three.g.store({ ...firm, sum: 2e12, firm: 13, runs: 1 }, 2);
    three.done({ won: true, stars: 2, score: 70000, lines: ["Neun Minuten."] });
    await dealt();
    assert.match(card().textContent, /^Alle zwölf pleite!.*Insolvenz anmeldenWeiter$/);
    globalThis.act = null; byText("Insolvenz anmelden").click();
    for (let i = 0; i < 500 && !globalThis.act; i++) await run(1, 1);
    const four = globalThis.act;
    assert.deepEqual([four.g.bust, four.g.firm.firm, three.g.bust], [true, 13, false]);
    four.g.store(globalThis.act.last = { ...firm, sum: 2e12, firm: 2, runs: 2 });
    await run(50);
    game.leave();
    await run(50);
    assert.deepEqual([kept().endless, kept().ways[3], errors, waitingFrames()], [[0, 0, 0, 2], 12, [], 0]);
  },
  async a_mini_game_decides_how_strong_a_spell_is() {
    const { game, micro, peek } = await load(stand({ spells: { sort: 9, idle: 9 } }));
    const before = windowListeners();
    await game.enter();
    const match = await start(peek), press = key => { for (const type of ["keydown", "keyup"]) fireWindow(type, { key, stopPropagation() {} }); }, idle = () => spell("IDLE").click(), seen = new Set();
    let score = 0;
    for (const [load] of micro.MORE) Object.assign(micro.GAMES, (await load()).GAMES);
    for (const one of Object.values(micro.GAMES)) one.start = () => ({ step(dt, hand) { if (hand.act) score = 1; }, draw() { seen.add(one); }, get score() { return score; }, over: false });
    for (const [want, more, wait] of [[0, 2, 0], [.6, 5, 0], [1, 8, 0], [0, 8, 1]]) {
      const { moves } = match;
      score = want;
      idle();
      await run(1500);
      assert.deepEqual([peek().run.busy, match.moves], [true, moves]);
      if (wait) press(" ");
      assert.equal(await settle(peek), "frei");
      assert.equal(match.moves - moves, more);
    }
    assert.equal(seen.size, 4);   // jedes Mal ein anderes
    // Wer mittendrin geht, behält den Zauber
    const listeners = windowListeners();
    idle();
    await run(1500);
    assert.equal(windowListeners(), listeners + 4);
    game.leave();
    await run(50);
    assert.deepEqual([server.games[""].spells.idle, windowListeners(), waitingFrames(), $("micro")], [5, before, 0, null]);
    // Klemmt es, wirkt der Zauber normal
    await game.enter();
    const { match: next } = { match: await start(peek) }, { moves } = next;
    for (const one of Object.values(micro.GAMES)) one.start = () => ({ step() { throw new Error("Absicht"); }, draw() {}, score: 0, over: false });
    idle();
    await settle(peek);
    assert.deepEqual([next.moves - moves, errors.length, $("micro")], [5, 1, null]);
    errors.length = 0;
    peek().saved.plain = true;   // abgeschaltet
    idle();
    await run(33);
    assert.equal($("micro"), null);
    await settle(peek);
    assert.equal(next.moves - moves, 10);
  },
  /** Kommt eine der Dateien mit den übrigen Minispielen nicht an, gibt es eins, das schon da ist */
  async a_missing_file_does_not_cost_the_spell() {
    const { game, micro, peek } = await load(stand({ spells: { idle: 9 } }));
    await game.enter();
    const match = await start(peek), { moves } = match;
    for (const part of micro.MORE) part[0] = async () => { throw new Error("weg"); };
    for (let i = 0; i < 6; i++) { spell("IDLE").click(); assert.equal(await settle(peek), "frei"); }
    assert.ok(match.moves >= moves + 12);
    game.leave();
  },
  /** Ist der Balken eines Endgegners leer, entscheidet ein eigenes Minispiel. Eine Sackgasse ist es nie. */
  async the_last_blow() {
    for (const [name, { marks = [], moves = 9, plain = false, leave = false, broken = false }, want] of [
      ["Treffer", { marks: [1] }, { bonus: 2000, tries: 1 }], ["ganz gut", { marks: [.6] }, { bonus: 1000, tries: 1 }], ["erst daneben", { marks: [0, 1] }, { bonus: 2000, tries: 2 }], ["zweimal daneben", { marks: [0, 0] }, { bonus: 0, tries: 2 }],
      ["ohne Züge", { marks: [0], moves: 1 }, { bonus: 0, tries: 1 }], ["abgeschaltet", { plain: true }, { bonus: 0, tries: 0 }], ["weggegangen", { leave: true, marks: [0] }, { bonus: 0, tries: 1 }], ["kaputt", { broken: true }, { bonus: 0, tries: 1 }],
    ]) {
      const { folder, game, peek } = await load(stand({ level: 12, stars: "3".repeat(11), plain })), { FINALES } = await import(pathToFileURL(join(folder, "micro-boss.js"))), before = windowListeners();
      let tries = 0;
      for (const [boss, one] of Object.entries(FINALES)) one.start = (random, pace, art) => { const score = marks[tries++] || 0; assert.ok(boss === "away" && art.length); return { step() { if (broken) throw new Error("Absicht"); }, draw() {}, score, over: false }; };
      await game.enter();
      const match = await start(peek), { boss } = match.goal, empty = async () => { match.hurt = boss - 1; match.moves = moves; swap(...match.possible()[0]); while (!match.won) await run(33); };
      /** Was der letzte Schlag eingebracht hat, bevor der Nachtisch kommt */
      const reward = async () => { const { score } = match, { terminal } = peek().run; for (let i = 0; i < 400 && match.won && match.score === score && !terminal.textContent.includes("abgemeldet"); i++) { await run(33); if (peek().run.fared === "won") return 0; } return match.score - score; };
      await empty();
      if (leave) {
        while (!$("micro")) await run(33);
        await run(1500);
        game.leave();
        await run(50);
        assert.deepEqual([windowListeners(), waitingFrames(), $("micro")], [before, 0, null], name);
      } else {
        if (marks.length < 2) assert.equal(await reward(), want.bonus, name);
        assert.equal(await settle(peek), marks.length > 1 ? "frei" : "karte", name);
        if (marks.length > 1) {   // er rappelt sich auf, mit einem kleinen Rest und mit den Zügen, die noch da sind
          const { run: now } = peek();
          assert.deepEqual([match.left().boss, match.moves, now.started, now.aims.firstChild.dataset.left], [Math.ceil(boss * .05), moves - 1, true, Math.ceil(boss * .05)], name);
          await empty();
          assert.equal(await reward(), want.bonus, name);
          assert.equal(await settle(peek), "karte", name);
        }
        assert.equal(peek().run.fared, "won", name);
        assert.equal(peek().run.score, match.score, name);
      }
      assert.equal(server.games[""].level, 13, name);
      assert.equal(tries, want.tries, name);
      const { [""]: { best } } = server.games, blow = best.some(([score, n]) => n === 12 && score === match.score);
      assert.ok(leave || blow, name);
      if (broken) { assert.equal(errors.length, 1); errors.length = 0; }
      game.leave();
      await run(50);
    }
  },
  /** Wer mitten im letzten Schlag das Fenster schließt, hat gewonnen, und zwar genau einmal */
  async closing_the_window_in_the_last_blow() {
    const { game, peek } = await load(stand({ level: 12, stars: "3".repeat(11) }));
    await game.enter();
    const match = await start(peek);
    match.hurt = match.goal.boss - 1;
    match.moves = 9;
    swap(...match.possible()[0]);
    while (!$("micro")) await run(33);
    await run(500);
    fireWindow("pagehide");
    await run(50);
    const { level, wins, best } = server.games[""];
    assert.deepEqual([level, wins, best.length], [13, 1, 2]);
    assert.equal(await settle(peek), "karte");   // das Fenster ist doch noch da: Dann geht die Feier weiter, eingetragen wird nicht noch einmal
    assert.deepEqual([peek().run.fared, server.games[""].level, server.games[""].wins, server.games[""].best.length], ["won", 13, 1, 2]);
    game.leave();
  },
  async the_map() {
    const { game, peek } = await load(stand({ level: 34, stars: "3".repeat(33) })), node = n => [...sheet().all()].find(one => one.attrs["aria-label"]?.startsWith(`Level ${n},`)), pill = () => peek().run.title.click();
    const stops = () => [...sheet().all()].filter(one => one.classList.contains("stop")), open = async () => { pill(); await unrolled(); }, leaf = async sign => { const was = ground(); byText(sign).click(); await unrolled(was); }, there = () => run(1200);
    await game.enter();
    await open();
    assert.deepEqual([stops().length, stops()[0].textContent, node(34).disabled, node(35).disabled, node(33).disabled, $("dieter").parentNode.id, byText("‹").disabled], [36, "1", false, true, false, "map-dieter", true]);
    await leaf("›");   // das nächste Kapitel hat noch niemand angefangen, sein erstes Level ist trotzdem offen
    assert.deepEqual([stops()[0].textContent, node(1).disabled, node(2).disabled, byText("‹").disabled], ["1", false, true, false]);
    await leaf("›");
    assert.ok(byText("›").disabled);   // das Püree ist noch nicht angerichtet
    await leaf("‹");
    await leaf("‹");
    node(12).click();
    await run(200);
    assert.ok(sheet().open && $("map-dieter").classList.contains("walks"));   // Dieter ist noch unterwegs
    await there();
    assert.deepEqual([sheet(), card().querySelector("h2").textContent, $("dieter").parentNode.id], [null, "Level 12", "stand"]);
    await start(peek);
    await open();
    node(12).click();   // dasselbe Level: nichts passiert
    await run(50);
    assert.ok(peek().run.started && card().hidden);
    await open();
    node(20).click();
    await there();
    byText("Weiterspielen").click();
    assert.deepEqual([peek().run.number, peek().run.started], [12, true]);
    await open();
    node(20).click();
    await there();
    byText("Trotzdem gehen").click();
    assert.deepEqual([peek().run.number, card().querySelector("h2").textContent], [20, "Level 20"]);
    await open();
    game.leave();
    await run(50);
    assert.equal(sheet(), null);
    // Auch wenn mitten im Level eine Karte offen ist, geht es nicht stillschweigend verloren
    await game.enter();
    const match = await start(peek), title = () => card().querySelector("h2").textContent, { number } = peek().run;
    peek().run.lid.click();
    await open();
    node(number).click();
    await run(50);
    assert.deepEqual([peek().match === match, title()], [true, "Züge nachlegen"]);
    for (let i = 0; i < 2; i++) {
      await open();
      node(number - 1).click();
      await there();
      assert.deepEqual([peek().match === match, title()], [true, "Mitten im Essen aufstehen?"]);
    }
    byText("Weiterspielen").click();   // zurück zur Karte davor, denn auf der könnten gekaufte Züge liegen
    byText("Weiterspielen").click();
    assert.deepEqual([title(), peek().match === match], ["Züge nachlegen", true]);
    byText("Weiterspielen").click();
    assert.deepEqual([peek().run.started, card().hidden], [true, true]);
    pill();
    game.leave();
    await run(50);
    assert.deepEqual([sheet(), $("dieter").parentNode.id, errors], [null, "poke", []]);
  },
  /** Sieg für Sieg liegt mehr auf dem Feld. Vorbei ist die Serie erst, wenn jemand aufgibt. */
  async winning_streak() {
    const { game, peek } = await load(stand({ wins: 1 })), powers = () => peek().match.cells.filter(({ power }) => power).length, lose = async () => {
      const { match } = await (byText("Los geht’s").click(), await settle(peek), peek());
      match.moves = 1;
      while (card().hidden) { if (!peek().run.busy) swap(...match.possible()[0]); await run(33); }   // Omas Brief kann einen Zug dazugeben
    };
    await game.enter();
    assert.equal(powers(), 1);
    await start(peek);
    await win(peek);
    await meal();
    assert.equal(peek().saved.wins, 2);
    await onto();
    assert.equal(powers(), 2);
    await lose();
    assert.equal(peek().saved.wins, 2);   // noch zu retten
    byText("5 Züge aus dem Vorrat").click();
    await run(1500);
    assert.equal(peek().saved.wins, 2);
    await win(peek);
    await meal();
    assert.equal(peek().saved.wins, 3);
    await onto();
    await lose();
    byText("Noch mal von vorn").click();
    assert.deepEqual([peek().saved.wins, powers()], [0, 0]);
    peek().saved.wins = 7;
    await lose();
    game.leave();
    await run(50);
    assert.equal(server.games[""].wins, 0);
  },
  /** Sparschwein, Fleischpass und Dose: Eingetragen ist alles, bevor gefeiert wird, und ein gekaufter Sieg bringt nichts davon */
  /** Jedes neue Level sagt nur einen Satz mehr. Der neue Zauber geht aufs Haus und winkt, bis er einmal benutzt ist. */
  async first_steps() {
    const { game, peek } = await load(stand({ level: 4, ways: [3, 0, 0, 0], stars: "111", wins: 0, spells: { expunge: 3 } }));
    await game.enter();
    const cheat = () => $("view-spiel").querySelector(".cheat").hidden;
    const match = await start(peek), { run: mine } = peek();
    assert.deepEqual([mine.free, cheat(), mine.spells.expunge.classList.contains("beckons")], ["expunge", true, false]);
    match.goal.eat = match.goal.eat.map(([kind]) => [kind, 900]);
    for (let i = 0; i < 3; i++) { swap(...match.possible()[0]); for (let j = 0; j < 400 && peek().run.busy; j++) await run(33); await run(50); }
    assert.deepEqual([mine.spells.expunge.classList.contains("beckons"), mine.banter.textContent], [true, "Tipp auf EXPUNGE, dann aufs Feld. Kostet nichts."]);
    const { quip } = await import("../spamdizzle/static/core.js"), all = ["a", "b", "c"], said = Array.from({ length: 60 }, () => quip(all));
    for (let i = 0; i < 60; i += 3) assert.equal(new Set(said.slice(i, i + 3)).size, 3);
    assert.ok(said.every((one, i) => one !== said[i + 1]) && quip(["x"]) === "x", said.join(""));
    game.leave();
  },
  async takings() {
    const month = () => { const now = new Date(); return now.getFullYear() * 12 + now.getMonth(); }, spells = saved => Object.values(saved.spells).reduce((a, b) => a + b);
    const { game, peek } = await load(stand({ wins: 4, pig: 26, season: month(), meat: 4, moves: 80 }));
    await game.enter();
    const match = await start(peek), before = spells(peek().saved);
    match.moves = 9;
    await win(peek);
    const { saved } = peek(), now = Number(saved.stars[32]);
    assert.deepEqual([saved.wins, saved.pig, saved.meat, spells(saved) - before], [5, 30, 4 + now, Number(now === 3) + 1 + 2]);
    await meal();
    byText("Überraschungsdose öffnen").focus();
    byText("Überraschungsdose öffnen").click();
    assert.equal(document.activeElement.textContent, "Nächstes Level");
    assert.equal(card().querySelector(".tin").querySelectorAll("code").length, 2);
    peek().run.title.click();
    await unrolled();
    [...sheet().all()].filter(n => n.classList.contains("tent"))[1].click();
    byText("Mit dem Dosenöffner knacken").click();
    assert.equal(document.activeElement.textContent, "Zurück zur Karte");   // der Knopf ist jetzt gesperrt, mit der Tastatur geht es daneben weiter
    assert.deepEqual([saved.moves, saved.pig], [99, 11]);   // mehr als 99 passen nicht in den Vorrat, der Rest bleibt im Schwein
    byText("Zurück zur Karte").click();
    [...sheet().all()].filter(n => n.classList.contains("tent"))[2].click();
    byText("Goldstufe: statt 99,99 € für nichts").click();
    await run(50);
    assert.deepEqual([server.games[""].gold, server.games[""].moves, server.games[""].pig], [true, 99, 11]);
    game.leave();
    time += 40 * 24 * HOUR;   // nächster Monat, neuer Pass
    await game.enter();
    byText("Einpacken").click();
    byText("Los geht’s").click();
    await settle(peek);
    peek().run.bought = 1;
    const old = structuredClone(peek().saved);
    await win(peek);
    assert.deepEqual([peek().saved.wins, peek().saved.pig, peek().saved.meat, peek().saved.season], [old.wins, old.pig, old.meat, old.season]);
    time -= 40 * 24 * HOUR;
  },
  /** Während die Karte offen ist, frisst der Filter weiter. In den Vorrat passen trotzdem nur 99, mehr nähme der Server nicht an. */
  async the_larder_never_overflows() {
    const { game, peek } = await load(stand({ pig: 30, moves: 80 })), tent = i => [...sheet().all()].filter(n => n.classList.contains("tent"))[i].click();
    await game.enter();
    await start(peek);
    peek().run.title.click();
    await unrolled();
    tent(1);
    server.overview.total.eaten = 20;
    await run(1500);
    assert.equal(peek().saved.moves, 95);
    byText("Mit dem Dosenöffner knacken").click();
    await run(50);
    assert.deepEqual([server.games[""].moves, server.games[""].pig], [99, 26]);
    sheet().close();
    // Ein anderes Gerät war schneller
    server.overview.total.eaten = 0;
    Object.assign(peek().saved, { pig: 30, moves: 0 });
    peek().run.title.click();
    await unrolled();
    tent(1);
    Object.assign(peek().saved, { pig: 0, moves: 30 });
    byText("Mit dem Dosenöffner knacken").click();
    assert.deepEqual([peek().saved.moves, peek().saved.pig], [30, 0]);
    game.leave();
  },
  /** Was es auf dem Jahrmarkt gab, rettet auch ein verlorenes Level: Die Karte darunter weiß davon */
  async the_fair_saves_a_lost_level() {
    const { game, peek } = await load(stand({ pig: 30, moves: 0, spells: { search: 0, move: 0, expunge: 0, store: 0, idle: 0, sort: 0 } }));
    await game.enter();
    const match = await start(peek);
    match.moves = 1;
    match.aspic.fill(2);
    swap(...match.possible()[0]);
    while (card().hidden) await run(33);
    assert.ok(!byText("5 Züge aus dem Vorrat"));
    peek().run.title.click();
    await unrolled();
    [...sheet().all()].filter(n => n.classList.contains("tent"))[1].click();
    byText("Mit dem Dosenöffner knacken").click();
    sheet().close();
    await run(50);
    // Und wenn ein anderes Gerät den Vorrat gerade geleert hat, geht es nicht mit null Zügen weiter
    const more = byText("5 Züge aus dem Vorrat");
    peek().saved.moves = 0;
    more.click();
    assert.deepEqual([match.moves, peek().run.started, Boolean(byText("5 Züge aus dem Vorrat"))], [0, false, false]);
    peek().saved.moves = 7;
    peek().run.title.click();
    await unrolled();
    sheet().close();
    await run(50);
    byText("5 Züge aus dem Vorrat").click();
    await run(1200);
    assert.deepEqual([match.moves, peek().run.started, peek().saved.moves], [5, true, 2]);
    game.leave();
  },
  /** Das Rad dreht sich einmal am Tag, zeigt danach immer auf den Trostpreis neben dem Hauptgewinn, und wer mittendrin geht, hat ihn trotzdem */
  async wheel() {
    const { game, peek } = await load(stand({ day: 0 })), spells = () => Object.values(peek().saved.spells).reduce((a, b) => a + b), angle = () => Number(/[\d.]+/.exec(sheet().querySelector(".wheel").children[0].style.transform || "0")[0]);
    await game.enter();
    byText("Zum Glücksrad").click();
    for (let i = 0; i < 500 && !sheet(); i++) await run(1, 1);
    const before = spells();
    byText("Drehen").click();
    assert.deepEqual([spells(), peek().saved.wheel, byText("Drehen").disabled], [before + 1, today(), true]);
    let far = 0;
    for (let i = 0; i < 200; i++) { await run(33); far = Math.max(far, angle()); }
    assert.ok(far % 360 > 336 && far % 360 < 337.5, String(far));   // beinahe: Bei 337,5 finge der Hauptgewinn an
    assert.ok(far - angle() > 8 && far - angle() < 10, String(angle()));   // und dann doch nicht
    byText("Zurück zur Karte").click();
    [...sheet().all()].find(n => n.classList.contains("tent")).click();
    assert.ok(byText("Drehen").disabled);
    sheet().close();
    await run(50);
    byText("Einpacken").click();
    game.leave();
    time += 24 * HOUR;
    await game.enter();
    byText("Zum Glücksrad").click();
    for (let i = 0; i < 500 && !sheet(); i++) await run(1, 1);
    byText("Drehen").click();
    await run(700);
    game.leave();
    await run(50);
    assert.equal(server.games[""].wheel, today());
    // Auch auf einem veralteten Stand zählt der Trostpreis, und gedreht wird nur einmal am Tag
    await game.enter();
    server.games[""] = { ...server.games[""], wheel: 0, rev: 90 };
    peek().saved.wheel = 0;
    peek().run.title.click();
    await unrolled();
    [...sheet().all()].find(n => n.classList.contains("tent")).click();
    byText("Drehen").click();
    await run(700);
    assert.equal(server.games[""].wheel, today());
    game.leave();
    await run(50);
    time -= 24 * HOUR;
  },
  /** Zwischen zwei Leveln kommt höchstens eine Nummer: nach Level 5 Reklame, nach Level 7 die Bewertung. Das X läuft viermal weg. */
  async advert_and_rating() {
    for (const level of [15, 19]) {
      const { game, peek } = await load(stand({ level, stars: "3".repeat(level - 1) }));
      await game.enter();
      await start(peek);
      await win(peek);
      await meal();
      byText("Nächstes Level").click();
      if (level === 15) {
        const cross = card().querySelector(".flee");
        assert.ok(cross.hidden);
        await run(5600);
        assert.ok(!cross.hidden);
        for (let i = 0; i < 4; i++) {
          cross.fire("pointerenter");
          cross.fire("click", { detail: 1 });
          assert.equal(card().querySelector(".flee"), cross);
          await run(400);
        }
        cross.fire("pointerenter");
        cross.fire("click", { detail: 1 });
        assert.equal(card().querySelector("h2").textContent, "Weggeklickt!");
      } else {
        const stars = card().querySelector(".poll").children, before = peek().saved.spells.expunge;
        for (const star of stars.slice(0, 4)) star.click();
        assert.equal(peek().saved.spells.expunge, before);
        stars[4].click();
        assert.deepEqual([peek().saved.spells.expunge, stars[0].disabled], [before + 1, true]);
      }
      byText("Weiter").click();
      await walked();
      assert.equal(card().querySelector("h2").textContent, `Level ${level + 1}`);
      game.leave();
    }
  },
  /** Nach der dritten Niederlage am selben Level: ein Tag Wartezeit, den niemand abwarten muss */
  async out_of_lives() {
    const { game, peek } = await load(stand({ fails: [2, 0, 0, 0] }));
    await game.enter();
    const match = await start(peek);
    match.moves = 1;
    match.aspic.fill(2);
    swap(...match.possible()[0]);
    while (card().hidden) await run(33);
    byText("Reklame ansehen: 3 Züge").click();
    await run(5600);
    card().querySelector(".flee").click();   // mit der Tastatur gleich beim ersten Mal
    byText("Weiter").click();
    await run(1200);
    assert.deepEqual([match.moves, peek().run.started], [3, true]);
    match.moves = 1;
    swap(...match.possible()[0]);
    while (card().hidden) await run(33);
    assert.ok(!byText("Reklame ansehen: 3 Züge"));
    byText("Noch mal von vorn").click();
    const clock = card().querySelector(".countdown");
    assert.equal(clock.textContent, "23:59:59");
    await run(3300);
    assert.equal(clock.textContent, "23:59:56");
    byText("Brav warten").click();
    byText("Einfach weiterspielen").click();
    assert.equal(card().querySelector("h2").textContent, "Level 33");
  },
  async feasts() {
    const { fair, game, peek } = await load(stand({ day: today() - 40, streak: 3 })), on = (...date) => fair.feast(new Date(...date));
    const days = { xmas: [[2026, 11, 1], [2026, 11, 26, 23]], "": [[2026, 11, 27], [2026, 2, 31], [2027, 0, 2], [2026, 10, 26], [2026, 3, 2], [2026, 3, 7]], party: [[2026, 11, 31], [2027, 0, 1]], halloween: [[2026, 9, 25], [2026, 9, 31]],
      fools: [[2027, 3, 1]], easter: [[2026, 3, 3], [2026, 3, 6], [2024, 2, 31], [2038, 3, 25]], sale: [[2026, 10, 27], [2026, 10, 30], [2027, 10, 26], [2024, 10, 29], [2030, 10, 29]] };
    for (const [name, dates] of Object.entries(days)) for (const date of dates) assert.equal(on(...date), name, String(date));
    const spells = () => Object.values(peek().saved.spells).reduce((a, b) => a + b), before = 9, was = time;
    time = Real.UTC(2026, 11, 24, 11);
    await game.enter();
    assert.equal(spells(), before + 2);   // an Feiertagen doppelt
    time = was;
  },
  async every_section_has_its_song() {
    globalThis.AudioContext = quietAudio();
    for (const [level, song] of [[1, "shanty"], [12, "noreply"], [13, "calypso"], [24, "consent"], [25, "fog"], [36, "noreply"]]) {
      const { game, noise, peek } = await load(stand({ level, stars: "1".repeat(level - 1), seen: 999 }));
      await game.enter();
      await start(peek);
      assert.deepEqual([level, noise.peek().song], [level, song]);
    }
    delete globalThis.AudioContext;
  },
  async typed_commands() {
    const { game, peek } = await load(stand());
    await game.enter();
    const { terminal, cli } = peek().run, type = async line => { while (terminal.firstChild) terminal.firstChild.remove(); cli.value = line; [...$("view-spiel").all()].find(n => n.className === "cli").fire("submit", {}); for (let i = 0; i < 20; i++) await run(33); return terminal.children.map(n => n.textContent); };
    assert.deepEqual(await type("search"), ["> search", "* Erst das Level anfangen, dann zaubern."]);
    await start(peek);
    swap(...peek().match.possible()[0]);   // es kracht noch
    await run(33);
    assert.equal((await type("search"))[1], "* Moment, Dieter kaut noch.");
    assert.equal(await settle(peek), "frei");
    await run(3000);
    assert.deepEqual(await type("   "), []);
    assert.deepEqual(await type("a001 Look"), ["> a001 Look", "* Du bist in einem Labyrinth aus lauter gleichen Darmschlingen.", "* Geheimnis 1 von 52"]);
    assert.deepEqual(await type("LOOK"), ["> LOOK", "* Du bist in einem Labyrinth aus lauter gleichen Darmschlingen."]);   // kein zweites Mal gezählt
    assert.deepEqual((await type("sudo make me a sandwich")).at(-1), "* Geheimnis 2 von 52");
    assert.deepEqual(await type("<b>constructor</b>"), ["> <b>constructor</b>", "* <B>CONSTRUCTOR</B>: Befehl nicht gefunden. Vermutlich gegessen."]);
    assert.equal((await type("help")).at(-2), "* Gefunden: 2 von 52. Dein Rang: Krümel");
    assert.deepEqual(server.games[""].lore, [0, 5]);
    const { sort } = peek().saved.spells;   // ein getippter Zauber ist ein echter
    await type("SORT");
    assert.equal(await settle(peek), "frei");
    assert.equal(peek().saved.spells.sort, sort - 1);
    peek().saved.lore.push(...Array.from({ length: 52 }, (_, i) => i).filter(i => ![0, 5, 11].includes(i)));
    assert.match((await type("cat")).at(-1), /Root/);
    assert.ok(cli.classList.contains("root"));
    assert.match((await type("help")).at(-1), /52 von 52. Dein Rang: Wurzelgemüse/);
    const { tray } = peek().run, tube = () => tray.classList.contains("tube");
    await type("CRT");
    assert.ok(tube());
    await type("röhre");
    assert.ok(!tube());
    for (let i = 0; i < 60; i++) assert.match((await type("w20"))[1], /^\* Du würfelst eine (1?\d|20)\. /);
    assert.match((await type("STATS"))[1], /Dose der Stufe 33\. /);
    for (const [line, reply] of [["café", /418/], ["thé", /418/], ["Olá", /250/], ["brew install dieter", /kuh/], ["'; DROP TABLE mails", /Tisch/], [":(){ :|:& };:", /Gabelbombe/], ["127.0.0.1", /schönsten/], ["select * from mails", /Tisch/], ["cd", /schönsten/]]) assert.match((await type(line))[1], reply);
    game.leave();
  },
  async secret_keys() {
    const { game, peek } = await load(stand());
    await game.enter();
    const { field, tray } = peek().run, press = key => field.fire("keydown", { key }), way = "ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a".split(" ");
    await start(peek);
    const fine = field.width;
    for (const key of way.slice(1)) press(key);
    assert.equal(field.width, fine);   // eine fehlt
    for (const key of ["ArrowUp", ...way]) press(key);
    assert.ok(tray.classList.contains("pixel") && field.width < fine, `${field.width} statt ${fine}`);
    await win(peek);
    for (const key of way) press(key);
    assert.equal(field.width, fine);
    game.leave();
  },
  /** Am Anfang wird nur gefressen. Zauber und Buden kommen nach und nach, und wer noch nicht zaubern kann, bekommt Züge. */
  async spells_arrive_one_by_one() {
    const { game, peek } = await load(stand({ level: 2, stars: "3", day: today() - 1, moves: 0, wins: 1, spells: {} }));
    const seen = () => Object.entries(peek().run.spells).filter(([, button]) => !button.hidden).map(([name, button]) => [name, barred(button), button.querySelector("code").textContent, button.querySelector("small").textContent]), all = () => Object.values(peek().saved.spells).reduce((a, b) => a + b);
    await game.enter();
    assert.deepEqual([card().querySelector("h2").textContent, card().querySelector(".gifts").textContent, peek().saved.moves, all(), byText("Zum Glücksrad")], ["Tagesration", "3 Züge", 3, 0, undefined]);
    byText("Einpacken").click();
    assert.doesNotMatch(card().textContent, /Hut|Siegesserie/);
    assert.deepEqual(seen(), [["expunge", true, "???", "ab Level 4"]]);
    for (let n = 2; n < 3; n++) {
      await start(peek);
      const cli = $("view-spiel").querySelector(".cli");
      cli.querySelector("input").value = "expunge";
      cli.fire("submit");
      await run(50);
      assert.match(peek().run.terminal.lastChild.textContent, /versiegelt/);
      await win(peek);
      await meal();
      assert.equal(all(), 0);
      assert.equal(/Dazu gibt es:[36] Züge/.test(card().textContent), peek().saved.stars.endsWith("3"));   // geschenkt wird nur für drei Sterne, und Zauber gibt es noch keine
      assert.doesNotMatch(card().textContent, /Sparschwein|Fleischpass/);
      await onto();
    }
    await start(peek);
    await win(peek);
    await meal();
    const { expunge } = peek().saved.spells;
    assert.deepEqual([expunge, all()], [3, 3]);   // drei zum Einstand. Geschenkt wird hier sonst nichts, denn erklärt wird der Zauber erst auf der nächsten Karte
    assert.deepEqual(seen(), [["expunge", false, "EXPUNGE", "Sprengt ein Loch ins Postfach"], ["search", true, "???", "ab Level 7"]]);
    byText("Nächstes Level").click();
    assert.match(card().textContent, /^Neuer Zauber!EXPUNGE.*Minispiel/);
    byText("Einpacken").click();
    await walked();
    assert.match(card().textContent, /Neu: EXPUNGE\. Sprengt ein Loch/);
    peek().run.title.click();
    await unrolled();
    assert.deepEqual([...sheet().querySelectorAll(".tent")].map(tent => [tent.disabled, tent.children[2].textContent]), [[true, "nach 13 Leveln"], [true, "nach 8 Leveln"], [true, "nach 5 Leveln"]]);
    sheet().close();
    Object.assign(peek().saved, { level: 5, ways: [4, 0, 0, 0], stars: "3333" });
    await start(peek);
    peek().run.number = 5;
    await win(peek);
    await meal();
    byText("Nächstes Level").click();
    assert.match(card().textContent, /^Neu auf der Karte!Fleischpass/);
    byText("Weiter fressen").click();
    await walked();
    game.leave();
  },
  /** Dieter lernt mit: Zu sehen ist immer, was gilt, und Omas Brief kostet oder bringt Züge */
  async dieter_learns() {
    const { game, peek } = await load(stand({ level: 8, stars: "3".repeat(7) }));
    await game.enter();
    assert.ok([...card().all()].some(({ textContent }) => /^Neu: Omas Brief/.test(textContent)));
    const match = await start(peek), { run: now } = peek(), letter = () => match.cells.findIndex(({ dear }) => dear);
    const same = () => assert.deepEqual([now.board, now.taught, now.tally.textContent, match.cells.map(({ id }) => { const { dear, solid } = now.pieces.get(id); return [dear, solid]; })], [match.cells.map(({ id }) => id), match.taught, String(match.moves), match.cells.map(({ dear, solid }) => [dear, solid])]);
    same();
    let learned = 0, slips = 0;
    for (let i = 0; i < 40 && !(learned && slips); i++) {
      match.moves = 20;
      now.tally.textContent = now.tally.dataset.left = 20;
      match.goal.eat[0][1] = 9000;
      match.taught.fill(3);
      now.taught = [...match.taught];
      swap(...match.possible()[0]);
      await settle(peek);
      same();
      learned = (now.terminal.textContent.match(/LEARNED/g) || []).length;
      slips = (now.terminal.textContent.match(/FALSEPOSITIVE/g) || []).length;
    }
    assert.ok(learned && slips, `${learned} ${slips}`);
    // Omas Brief kommt an: ein Stück nach unten, und der Zug ist wieder da
    const at = 48, old = match.cells[at], under = match.cells[at + 8];
    for (const cell of match.cells) if (cell.dear) Object.assign(cell, { dear: false, solid: false, kind: 1 }), Object.assign(now.pieces.get(cell.id), { dear: false, solid: false, kind: 1 });
    for (const cell of [old, now.pieces.get(old.id)]) Object.assign(cell, { dear: true, solid: true, kind: -1, power: "", locked: false, spam: false });
    for (const cell of [under, now.pieces.get(under.id)]) Object.assign(cell, { kind: 0, power: "", locked: false, spam: false });
    match.taught.fill(0);
    now.taught = [...match.taught];
    match.moves = 7;
    now.cursor = at + 1;
    $("field").fire("keydown", { key: "ArrowLeft" });
    assert.match(now.spoken.textContent, /^Omas Brief, Zeile 7/);
    swap(at, at + 8);
    await settle(peek);
    assert.match(now.terminal.textContent, /DELIVERED\] oma\.eml/);
    assert.ok(match.moves >= 7 && letter() !== at + 8);
    same();
    game.leave();
    assert.deepEqual(errors, []);
  },
  /** Angebote zählen herunter und kosten Züge, Unverdauliches geht unten hinaus, und zu sehen ist immer, was gilt */
  async offers_and_solids() {
    const { game, peek } = await load(stand({ level: 30, stars: "3".repeat(29) })), chip = name => [...peek().run.aims.children].find(one => one.title === name).lastChild.textContent;
    await game.enter();
    const match = await start(peek), { run: now } = peek(), shown = () => match.cells.map(({ id }) => { const { timer, solid } = now.pieces.get(id); return [timer, solid]; }), real = () => match.cells.map(({ timer, solid }) => [timer, solid]);
    assert.deepEqual([shown(), chip("Angebote"), chip("Unverdauliches")], [real(), "3", "2"]);
    const at = match.cells.findIndex(({ timer }) => timer), left = match.moves, [a, b] = match.possible().find(pair => !pair.slice(0, 2).includes(at)) || match.possible()[0], many = match.cells.filter(({ timer }) => timer).length;
    for (const cell of match.cells) if (cell.timer) { cell.timer = 1; now.pieces.get(cell.id).timer = 1; }
    swap(a, b);
    assert.equal(now.tally.textContent, String(left - 1));   // abgebucht wird erst, wenn das Schild fällt
    await settle(peek);
    assert.deepEqual([shown(), now.tally.textContent], [real(), String(match.moves)]);
    assert.equal(left - 1 - match.moves, (many - match.caught) * 2);
    if (match.moves < left - 1) assert.match(now.terminal.textContent, /Angebot abgelaufen/);
    // Schieben geht immer, auch wenn nichts zusammenpasst
    for (let i = 0; match.passed < 1 && i < 30; i++) { match.moves = 20; const from = match.cells.map(({ solid }, at) => solid ? at : -1).reduce((a, b) => Math.max(a, b)); const under = match.cells[from + 8]; if (under.locked || under.spam) { under.locked = under.spam = false; under.kind = Math.max(0, under.kind); } swap(from, from + 8); assert.equal(await settle(peek), "frei"); }
    assert.deepEqual([match.passed, chip("Unverdauliches"), shown()], [1, "1", real()]);
    // SEARCH frisst nichts Unverdauliches
    const { search } = peek().saved.spells, solid = match.cells.findIndex(one => one.solid);
    spell("SEARCH").click();
    pointer("pointerdown", solid);
    await run(100);
    assert.deepEqual([peek().saved.spells.search, now.casting, now.aim], [search, false, "search"]);
    now.cursor = solid - (solid % 8 ? 1 : -1);
    $("field").fire("keydown", { key: solid % 8 ? "ArrowRight" : "ArrowLeft" });
    assert.match(now.spoken.textContent, /^(Gummiente|Schlüssel|Löffel|Fernbedienung), Zeile/);
    game.leave();
  },
  /** Die beiden Aufgaben ab Level 21: Auf der Marke steht nach jedem Zug, was wirklich noch fehlt */
  async letters_and_calories() {
    for (const [level, name] of [[21, "Omas Briefe"], [23, "Fehlende Kalorien"]]) {
      const { game, peek } = await load(stand({ level, stars: "3".repeat(level - 1), fails: [2, 0, 0, 0] }));
      await game.enter();
      const match = await start(peek), { run: now } = peek(), chip = () => now.aims.firstChild, left = () => match.left()[level === 21 ? "letters" : "calories"];
      assert.deepEqual([now.aims.children.length, chip().title, Number(chip().dataset.left)], [1, name, left()]);
      const before = left();
      for (let i = 0; i < 3 && !match.won; i++) { swap(...match.hints()[0]); assert.equal(await settle(peek), "frei"); assert.equal(Number(chip().dataset.left), left()); }
      if (level === 23) assert.ok(left() < before);
      if (level === 21) {   // nur der Brief zittert, neben dem gleich zugeschnappt wird
        const letters = match.cells.flatMap(({ dear }, at) => dear ? [at] : []), at = letters.at(-1), beside = match.beside(at).find(i => match.cells[i].kind >= 0), { kind } = match.cells[beside];
        match.taught.fill(0);
        match.taught[kind] = match.need(kind) - 1;
        const dull = match.cells.findIndex(({ dear, wall, kind: one }, i) => !dear && !wall && one >= 0 && i % 8 < 7 && match.cells[i + 1].kind >= 0 && !match.possible().some(([a, b]) => a === i && b === i + 1));
        swap(dull, dull + 1);
        await settle(peek);
        assert.deepEqual([...now.worried].sort(), letters.filter(i => match.beside(i).some(one => match.cells[one].kind === kind)).map(i => match.cells[i].id).sort());
        assert.ok(now.worried.has(match.cells[at].id));
        const hole = match.cells.findIndex(({ wall }) => wall), above = hole - 8;
        Object.assign(match.cells[above], { dear: true, solid: true });
        swap(above, hole);
        assert.match(now.banter.textContent, /Da ist ein Loch/);
      }
      game.leave();
    }
  },
  /** Mitten im Zug ist der Endgegner nie leerer als hinterher, sonst sieht er besiegt aus und steht wieder auf */
  async bosses_lose_calories_once() {
    const { game, peek } = await load(stand({ level: 24, stars: "3".repeat(23) }));
    await game.enter();
    const match = await start(peek), { run: now } = peek(), chip = now.aims.firstChild;
    for (let k = 0; k < 7 && match.moves > 1 && !match.won; k++) {
      const { back = 0 } = match, seen = [];
      swap(...match.possible()[0]);
      while (seen.length < 6 || now.busy) { await run(33); seen.push(Number(chip.dataset.left)); if (seen.length > 900) break; }
      if ((match.back || 0) === back && !now.terminal.textContent.includes("CONSENT")) assert.ok(Math.min(...seen) >= match.left().boss, `Zug ${k}: ${Math.min(...seen)} statt ${match.left().boss}`);
      assert.equal(seen.at(-1), match.left().boss);
    }
    assert.deepEqual(errors, []);
  },
  /** Der Datenschutz bekommt Kalorien zurück, wenn eine Einwilligung liegen bleibt, und Noreply antwortet allen */
  async bosses_play_dirty() {
    const { game, peek } = await load(stand({ level: 24, stars: "3".repeat(23) }));
    await game.enter();
    const match = await start(peek), { run: now } = peek(), chip = now.aims.firstChild;
    match.hurt = 5000;
    match.turns = 1;
    chip.dataset.left = match.left().boss;
    const at = match.cells.findIndex(({ kind, power, locked }, at) => kind >= 0 && !power && !locked && !match.possible()[0].includes(at));
    match.cells[at].timer = now.pieces.get(match.cells[at].id).timer = 1;
    swap(...match.possible()[0]);
    await settle(peek);
    if (now.terminal.textContent.includes("[CONSENT]")) assert.match(now.terminal.textContent, /Zugestimmt\. Der Gegner bekommt 600 Kalorien zurück/);
    assert.equal(Number(chip.dataset.left), match.left().boss);
    match.turns = 2;
    swap(...match.possible()[0]);
    await settle(peek);
    assert.deepEqual(match.cells.map(({ id }) => now.pieces.get(id).timer), match.cells.map(({ timer }) => timer));
    game.leave();
    const last = await load(stand({ level: 36, stars: "3".repeat(35) }));
    await last.game.enter();
    const end = await start(last.peek), { run: there } = last.peek();
    for (const at of end.plain().slice(0, 3)) { Object.assign(end.cells[at], { kind: -1, spam: true }); Object.assign(there.pieces.get(end.cells[at].id), { kind: -1, spam: true }); }
    end.turns = 5;
    swap(...end.possible().at(-1));
    await settle(last.peek);
    assert.deepEqual([there.board, end.cells.map(({ id }) => there.pieces.get(id).spam)], [end.cells.map(({ id }) => id), end.cells.map(({ spam }) => spam)]);
    last.game.leave();
  },
  /** Die Medaillen aus dem Spiel stehen im Spielstand, ohne dass sie eigens gemerkt würden */
  async medals_from_the_game() {
    const { folder, game, peek } = await load(stand({ level: 12, stars: "3".repeat(11), plain: true, best: [], mails: [...Array(23).keys()], lore: [...Array(51).keys()] })), { COUNT, cabinet, earned, haul } = await import(pathToFileURL(join(folder, "feats.js")));
    assert.deepEqual(haul(stand({ level: 7, stars: "321303", day: 20812, lore: [0, 5], mails: [0, 5, 23], best: [[700, 7, 20812]], poems: [2, 12, 40, 41], firm: { runs: 2 } })), [7, 12, 20812, 3, 2, 3, 700, [6, 0, 0, 0], [0, 0, 0, 0], 2, 1, 2]);   // dieselben Zahlen wie in test_unit.py
    const row = (level, threes = 0, ways = [0, 0, 0, 0], ...rest) => [level, 0, 0, threes, rest[0] || 0, rest[1] || 0, rest[2] || 0, ways, rest[3] || [0, 0, 0, 0], rest[4] || 0, rest[5] || 0, rest[6] || 0];
    assert.deepEqual([earned([]), earned([row(1)]), earned([row(121, 120, [36, 36, 36, 12], 52, 24, 50000, [0, 0, 10, 0], 16, 11, 3)]).length], [[], [], COUNT]);
    assert.equal(earned([row(1, 0, [0, 0, 0, 0], 0, 0, 0, [0, 0, 0, 10])]).length, 0);   // Insolvenzen sind keine Runden
    assert.deepEqual(earned([row(37, 0, [0, 36, 0, 0]), row(2, 0, [1, 0, 0, 0], 52)]).length, 4);   // der beste der drei Spielstände zählt
    assert.deepEqual([...cabinet([row(13, 9, [12, 0, 0, 0])]).children].filter(one => one.className === "missing").length, COUNT - 2);
    await game.enter();
    const match = await start(peek), { cli, terminal } = peek().run;
    peek().saved.lore = [...Array(52).keys()].filter(i => i !== 0);
    cli.value = "look";
    [...$("view-spiel").all()].find(n => n.className === "cli").fire("submit", {});
    for (let i = 0; i < 20; i++) await run(33);
    assert.equal(peek().saved.lore.length, 52);
    assert.match(terminal.textContent, /\[MEDAL\] Neue Medaille: Root/);
    peek().saved.mails = [...Array(24).keys()];
    match.hurt = match.goal.boss - 1;
    swap(...match.possible()[0]);
    assert.equal(await settle(peek), "karte");
    assert.match(card().textContent, /Neue Medaille: Hörner gestutzt.*Neue Medaille: Einmal quer durchs Postfach/);
    assert.doesNotMatch(card().textContent, /Erster Biss/);
    byText("Noch mal").click();
    game.leave();
  },
  async three_tins() {
    /** Eine neue Dose fängt mit der Wahl des Kapitels an */
    const begun = async () => { for (let i = 0; i < 500 && !sheet()?.querySelector(".poster"); i++) await run(1, 1); sheet().querySelector(".poster").querySelector(".solid").click(); await opened(); onward(true); };
    const { game, peek } = await load(stand({ level: 5, stars: "3333", sound: false, open: true, spells: { sort: 7 } }));
    const rack = () => [...sheet().querySelector(".cupboard").children].map(tin => [...tin.children].map(part => part.textContent)), take = async n => { sheet().querySelector(".cupboard").children[n].querySelector(".grab").click(); await run(200); };
    await game.enter();
    assert.equal(sheet(), null);   // Es gibt nur einen Spielstand: Da ist nichts zu wählen
    const before = [windowListeners(), intervals()];
    await shelf();
    const date = new Intl.DateTimeFormat("de", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(today() * 24 * HOUR));
    assert.deepEqual(rack().map(([text]) => text), [`4Dose 1, 4 geschaffte LevelMeer: 412 Sternezuletzt am ${date}`, "Dose 2, LeerNeues Spiel", "Dose 3, LeerNeues Spiel"]);
    await take(0);
    assert.deepEqual([sheet(), peek().saved.level, server.tins[""]], [null, 5, undefined]);
    await shelf();
    await take(2);
    // Ein neues Spiel, aber Ton und Vergleich bleiben, wie sie waren
    assert.deepEqual([peek().saved.level, peek().saved.sound, peek().saved.open, peek().saved.spells.sort, server.tins[""], windowListeners(), intervals()], [1, false, true, 0, 2, ...before]);
    assert.equal(server.games[""].level, 5);
    await begun();
    await run(400);
    game.leave();
    await run(50);
    assert.deepEqual([server.games["#3"].level, server.games["#3"].sound, server.games[""].spells.sort], [1, false, 7]);
    await game.enter();
    assert.equal(sheet(), null);   // eben erst gewählt
    // Ein anderes Gerät spielt aus der ersten Dose. Hier bleibt es bei der dritten.
    server.tins[""] = 0;
    await hide();
    assert.deepEqual([peek().saved.tin, peek().saved.level, server.tins[""]], [2, 1, 2]);
    game.leave();
    await run(50);
    // Beim nächsten Besuch wird gefragt, und wer nichts wählt, bleibt bei der letzten
    const again = await load(null);
    Object.assign(server, { games: { "": stand({ level: 5, stars: "3333" }), "#2": stand({ level: 34, stars: "2".repeat(33), rev: 8 }) }, tins: { "": 1 } });
    await again.game.enter();
    for (let i = 0; i < 500 && !sheet(); i++) await run(1, 1);
    assert.deepEqual([rack().map(([text]) => text.slice(0, 8)), again.peek().match, waitingFrames()], [["4Dose 1,", "33Dose 2", "Dose 3, "], null, 0]);
    sheet().close();
    await run(100);
    assert.deepEqual([again.peek().match.level ?? again.peek().run.number, waitingFrames()], [34, 1]);
    // Wegwerfen: erst fragen, dann ist sie leer. Auch die, aus der gerade gespielt wird.
    await shelf();
    const drop = async (n, answer) => { sheet().querySelector(".cupboard").children[n].children[1].click(); await run(20); $(answer).click(); await run(200); };
    await drop(0, "confirm-no");
    assert.equal(server.games[""].level, 5);
    await drop(0, "confirm-yes");
    assert.deepEqual([server.games[""], rack()[0]], [{ rev: 1e6 }, ["Dose 1, LeerNeues Spiel"]]);
    await drop(1, "confirm-yes");
    assert.deepEqual([again.peek().saved.level, again.peek().saved.tin, again.peek().saved.sound], [1, 1, true]);
    // Nicht gespeichert: Dann bleibt es bei der alten Dose, und nichts geht verloren
    await begun();
    await run(400);
    [...$("view-spiel").all()].find(node => node.attrs["aria-label"] === "Musik").click();
    await shelf();
    server.fail = 500;
    await take(0);
    server.fail = 0;
    assert.deepEqual([sheet(), again.peek().saved.tin, again.peek().dirty], [null, 1, true]);
    assert.ok(again.peek().run);
    await shelf();
    await take(0);
    assert.deepEqual([again.peek().saved.tin, again.peek().saved.music, server.games["#2"].music], [0, false, false]);
    again.game.leave();
    await run(50);
    assert.deepEqual([waitingFrames(), intervals(), location.hash], [0, 0, "#spiel"]);
  },
  async random_player() {
    const random = dice(Number(process.argv[3]) || 5), any = list => list[Math.floor(random() * list.length)];
    // Die anderen Spiele haben ihre eigenen Tests. Hier gehen sie nach zwei Sekunden irgendwie aus, und der Betrieb im Finale wächst.
    const brief = `export const album = () => [], brief = () => ({ how: "So geht es.", count: 9, label: "Dinge", per: 2, aims: [["Spam", [["M0 0h9", "#fff"]], 3]] }); const wait = (g, step, ms) => { const id = setInterval(step, ms); g.signal.addEventListener("abort", () => clearInterval(id)); return id; };`;
    const round = `${brief} export const play = (stage, k, g) => new Promise(done => { g.signal.addEventListener("abort", () => done(null)); g.show({ count: 5, score: 900, bar: [2000, 4000] });
      const id = wait(g, async () => { clearInterval(id); const won = Math.random() < .5; if (won && k % 12 === 0) await g.finale(); else if (!won) await g.more(); done({ won, score: 4500, stars: won ? 2 : 0, spare: 1 }); }, 2000); });`;
    const works = `${brief} export const play = (stage, k, g) => new Promise(done => { const firm = { v: 1, sum: 1, runs: 0, firm: 1, ...g.firm }, out = () => { g.store(firm); done(null); }; g.signal.addEventListener("abort", out);
      const id = wait(g, async () => { firm.sum *= 2; if (firm.firm > 12) Object.assign(firm, { firm: 1, runs: firm.runs + 1 }); firm.firm++; g.store(firm, firm.firm > 12 ? 2 : 0); if (firm.firm > 12) { clearInterval(id); done({ won: true, stars: 2, score: 70000, lines: ["Fertig."] }); } else await g.scene(firm.firm); }, 1500); });`;
    const instead = { "belt-view.js": round, "cannon-view.js": round, "clicker-view.js": works };
    const { game, peek } = await load(stand({ level: any([12, 13, 30, 31]), stars: "3".repeat(30), told: [0, 0, 0, 0, 0], spells: { search: 60, move: 60, expunge: 60, store: 60, idle: 60, sort: 60 } }), { instead });
    await game.enter();
    const listeners = windowListeners();
    let compared = 0, away = 0;
    for (let i = 0; i < 420; i++) {
      const { run: now, match } = peek();
      if (!now) {   // gerade kommt eine andere Dose aus dem Regal, oder jemand ist vor der Kapitelwahl weggelaufen und kommt wieder
        await run(33);
        if (++away > 3) { location.hash = "#spiel"; await game.enter(); away = 0; }
        continue;
      }
      if (sheet()) { any([...sheet().all()].filter(n => n.tag === "button" && !n.disabled && n.textContent !== "Wegwerfen"))?.click(); await run(any([33, 100, 1500])); continue; }
      if (stage()) { onward(random() < .2); await run(any([33, 200])); continue; }
      if (!now.card.hidden) {
        any([...now.card.all()].filter(n => n.tag === "button" && !n.disabled))?.click();
        await run(any([33, 100, 1500]));
        continue;
      }
      if (!match) {   // in einem der anderen Spiele, die haben ihre eigenen Tests: zusehen, dann zurück zu Dreierlei
        await run(any([100, 500]));
        if (random() < .5) { game.leave(); await run(50); assert.deepEqual([waitingFrames(), intervals()], [0, 0]); server.games[""].chapter = 0; await game.enter(); }
        continue;
      }
      if ($("micro") && random() < .8) for (let k = 0; k < 20 && $("micro"); k++) { fireWindow(random() < .5 ? "keydown" : "keyup", { key: any(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "a"]), stopPropagation() {} }); $("micro")?.fire(any(["pointerdown", "pointermove"]), { clientX: 10 + random() * 40, clientY: 10 + random() * 40, button: 0, pointerId: 1 }); await run(any([33, 100, 300])); }
      const state = random() < .3 ? "" : await settle(peek);
      assert.notEqual(state, "HÄNGT");
      if (state === "frei") {
        await run(400);
        if (!now.busy) {
          compared++;
          assert.deepEqual(match.cells.map((_, at) => { const { kind, power, spam, locked, timer, solid, x, y } = now.pieces.get(now.board[at]); return [now.board[at], kind, power, spam, locked, timer, solid, Math.round(x * 100), Math.round(y * 100)]; }),
            match.cells.map(({ id, kind, power, spam, locked, timer, solid }, at) => [id, kind, power, spam, locked, timer, solid, at % 8 * 100 + 50, Math.floor(at / 8) * 100 + 50]));
          assert.deepEqual([now.pieces.size, now.aspic, now.tally.textContent, now.score], [64, match.aspic, String(match.moves), match.score]);
        }
      }
      if (!now.card.hidden) continue;
      const what = random();
      if (what < .6) { const list = match.hints(); if (list.length) swap(...any(list)); }
      else if (what < .75) { any(Object.values(now.spells)).click(); if (now.aim) pointer("pointerdown", Math.floor(random() * 64)); }
      else if (what < .8) for (let k = 0; k < 6; k++) { $("field").fire("keydown", { key: any(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter", "Escape"]) }); await run(33); }
      else if (what < .84) server.overview.total.eaten += Math.floor(random() * 9);
      else if (what < .87) now.lid.click();
      else if (what < .89) { now.trophy.click(); await run(100); byText("Zuklappen").click(); }
      else if (what < .92) await hide();
      else if (what < .95) { game.leave(); assert.deepEqual([waitingFrames(), intervals()], [0, 0]); await game.enter(); assert.equal(windowListeners(), listeners); }
      else spell("NOOP").click();
      await run(any([33, 33, 100, 400, 1200]));
    }
    assert.ok(compared > 40 || process.argv[3], String(compared));   // mit anderem Startwert wandert manch einer nur auf der Karte herum
  },
};
const only = process.argv[2];
for (const [name, test] of Object.entries(tests)) {
  if (only && only !== name) continue;
  Math.random = dice(5);
  try {
    await test();
    assert.deepEqual(errors, []);
  } catch (error) {
    console.log(`${name}: ${error.stack}`);
    process.exitCode = 1;
  }
}
process.exit();
