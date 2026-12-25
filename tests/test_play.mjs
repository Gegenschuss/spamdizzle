// Dosenrausch als Ganzes, ohne Browser: node tests/test_play.mjs [Fall [Startwert]]. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";
import { $, byText, card, clock, errors, fireWindow, intervals, load, pointer, run, server, settle, swap, waitingFrames, windowListeners } from "./stage.mjs";
const { dice } = await import("../spamdizzle/static/match.js");

const HOUR = 36e5, Real = Date;
let time = Real.UTC(2026, 11, 20, 11), offset = -60;
globalThis.Date = class extends Real {
  constructor(...a) { if (a.length) super(...a); else super(time); }
  getTimezoneOffset() { return offset; }
  static now() { return time; }
};
const today = () => Math.floor((time - offset * 6e4) / (24 * HOUR));
const stand = more => ({ level: 3, stars: "33", mails: [1, 2], spells: { search: 2, move: 2, expunge: 2, store: 1, idle: 1, sort: 1 }, sound: true, music: true, fails: 0, moves: 20, counted: 0, spent: 0,
  day: today(), streak: 1, best: [[5000, 2, 20000]], open: false, rev: 4, ...more });
const start = async peek => { byText("Los geht’s").click(); assert.equal(await settle(peek), "frei"); return peek().match; };
const hide = async () => { document.hidden = true; document.fire("visibilitychange"); await run(50); document.hidden = false; document.fire("visibilitychange"); };
const spell = name => [...$("view-spiel").all()].find(n => n.className.split(" ")[0] === "spell" && n.textContent.startsWith(name));
/** Nur noch ein Zug bis zum Sieg */
async function win(peek) {
  const { match } = peek();
  match.aspic.fill(0);
  peek().run.aspic.fill(0);
  swap(...match.possible()[0]);
  while (peek().run.started) await run(33);
}
const meal = async () => { while (card().hidden) await run(33); await run(100); };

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
    assert.deepEqual([level, stars.length, best.length, best.some(([, n, day]) => n === 3 && day === today())], [4, 3, 2, true]);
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
      assert.equal(server.games[""].level, 3);
      server.fail = 0;
      await run(12000);   // von selbst
      assert.equal(server.games[""].level, 4, how);
      server.fail = how;
      byText("Nächstes Level").click();
      peek().run.trophy.click();
      const tick = [...document.body.querySelector("dialog").all()].find(n => n.type === "checkbox");
      tick.checked = true;
      tick.fire("change");
      await run(50);
      game.leave();
      await run(50);
      server.fail = 0;
      assert.equal(server.games[""].open, false);
      await game.enter();   // spätestens beim nächsten Besuch
      await hide();
      assert.equal(server.games[""].open, true);
    }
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
    assert.deepEqual([server.games.bert, server.reloads], [bert, 1]);
  },
  async two_devices() {
    const { game, peek } = await load(stand({ open: true }));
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
    assert.deepEqual([await visit(1), await visit(13), gifts()], [["Level 3", 6], ["Tagesration", 7], 12]);
    assert.deepEqual([await visit(1, 300), gifts()], [["Level 3", 7], 12]);   // nach New York geflogen, dort ist noch gestern
    byText("Los geht’s").click();
    await settle(peek);
    time += 24 * HOUR;   // der Tab bleibt über Nacht offen
    await win(peek);
    await meal();
    assert.equal(peek().saved.best.find(([, n]) => n === 3)[2], today());
    byText("Nächstes Level").click();
    await run(50);
    assert.equal(title(), "Level 4");   // für diesen Tag gab es sie schon in Berlin
    time += 24 * HOUR;
    byText("‹").click();
    assert.deepEqual([title(), peek().saved.streak], ["Tagesration", 8]);
    byText("Einpacken").click();
    assert.equal(title(), "Level 3");
    offset = -60;
  },
  async music_plays_again_on_the_second_visit() {
    const node = () => new Proxy({ connect: x => x }, { get: (o, key) => key in o ? o[key] : ["gain", "frequency", "Q", "threshold", "ratio"].includes(key) ? { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} } : () => {}, set: () => true });
    globalThis.AudioContext = class {
      constructor() { this.born = clock.now; this.state = "running"; this.sampleRate = 100; for (const name of ["DynamicsCompressor", "Gain", "Oscillator", "BiquadFilter", "BufferSource"]) this["create" + name] = node; }
      get currentTime() { return (clock.now - this.born) / 1000; }
      createBuffer() { return { getChannelData: () => new Float32Array(100) }; }
      resume() {}
      suspend() {}
      async close() {}
    };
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
    delete globalThis.AudioContext;
  },
  /** Klickt sich zufällig durch alles, auch mitten in Animationen. Danach muss das Bild zu den Regeln passen, und nichts darf übrig bleiben. */
  async random_player() {
    const random = dice(Number(process.argv[3]) || 7), any = list => list[Math.floor(random() * list.length)];
    const { game, peek } = await load(stand({ level: 11, stars: "3".repeat(10), spells: { search: 60, move: 60, expunge: 60, store: 60, idle: 60, sort: 60 } }));
    await game.enter();
    const listeners = windowListeners();
    let compared = 0;
    for (let i = 0; i < 260; i++) {
      const { run: now, match } = peek();
      if (!now.card.hidden) {
        any([...now.card.all()].filter(n => n.tag === "button" && !n.disabled))?.click();
        await run(any([33, 100, 1500]));
        continue;
      }
      const state = random() < .3 ? "" : await settle(peek);
      assert.notEqual(state, "HÄNGT");
      if (state === "frei") {
        await run(400);
        if (!now.busy) {
          compared++;
          assert.deepEqual(match.cells.map((_, at) => { const { kind, power, spam, locked, x, y } = now.pieces.get(now.board[at]); return [now.board[at], kind, power, spam, locked, Math.round(x * 100), Math.round(y * 100)]; }),
            match.cells.map(({ id, kind, power, spam, locked }, at) => [id, kind, power, spam, locked, at % 8 * 100 + 50, Math.floor(at / 8) * 100 + 50]));
          assert.deepEqual([now.pieces.size, now.aspic, now.tally.textContent, now.score], [64, match.aspic, String(match.moves), match.score]);
        }
      }
      if (!now.card.hidden) continue;
      const what = random();
      if (what < .6) { const list = match.possible(); if (list.length) swap(...any(list)); }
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
    assert.ok(compared > 40, compared);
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
