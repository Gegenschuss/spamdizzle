// Die Kapelle, ohne Lautsprecher: node tests/test_noise.mjs. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../spamdizzle/static/noise.js", import.meta.url), "utf8");
const noise = await import("data:text/javascript;base64," + Buffer.from(source + "\nexport const peek = () => ({ SONGS, JINGLES, VOICES, song, beat, next, playing, band, level });\n").toString("base64"));
const { SONGS, JINGLES, VOICES } = noise.peek(), PIECES = { ...SONGS, ...JINGLES }, NAMES = ["c", "c#", "d", "eb", "e", "f", "f#", "g", "g#", "a", "bb", "b"];
const LOW = 48, HIGH = 96, MANY = 24;   // c3 bis c7, und so viele Oszillatoren höchstens
const key = tone => Math.round(69 + 12 * Math.log2(tone / 440)), called = tone => NAMES[key(tone) % 12] + (Math.floor(key(tone) / 12) - 1);
const partsOf = piece => piece.form ? [...new Set(piece.form)].map(name => [name, piece[name]]) : [["", piece]];
/** Alle Töne einer Stimme der Reihe nach: Schritt, Ton, Ziel */
const line = steps => (steps || []).flatMap((notes, i) => notes.filter(([, from]) => from).map(([off, from, , to]) => ({ at: i + off, from, to })));
const chordAt = (piece, part, at) => { const bar = part.chords[Math.floor(at / piece.steps) % part.chords.length]; return bar[Math.floor(at % piece.steps / piece.steps * bar.length)]; };
const fits = (chord, tone) => chord.tones.some(one => (key(one) - key(tone)) % 12 === 0);

/** Eine Tonausgabe, die nur mitschreibt, wer wann klingt */
function recorder() {
  const heard = [], node = kind => {
    const param = () => ({ value: 0, events: [], setTargetAtTime(...a) { this.events.push(a); }, setValueAtTime(...a) { this.events.push(a); }, linearRampToValueAtTime(...a) { this.events.push(a); }, exponentialRampToValueAtTime(...a) { this.events.push(a); } });
    const one = { kind, gain: param(), frequency: param(), Q: param(), threshold: param(), knee: param(), ratio: param(), connect(to) { one.to = to; return to; }, start(at, off, long) { one.from = at; if (long) { one.until = at + long; heard.push(one); } }, stop(at) { one.until = at; heard.push(one); } };
    return one;
  };
  const audio = { heard, state: "running", sampleRate: 100, currentTime: 0, createBuffer: () => ({ getChannelData: () => new Float32Array(100) }), close: async () => {} };
  for (const kind of ["DynamicsCompressor", "Gain", "Oscillator", "BiquadFilter", "BufferSource"]) audio["create" + kind] = () => node(kind);
  return audio;
}
/** Von vorn. Dasselbe Stück noch einmal spielte sonst weiter, wo es aufgehört hat. */
const fresh = name => { noise.music(true, name === "polka" ? "waltz" : "polka"); noise.music(true, name); };
/** Spielt ein Stück von vorn: was erklingt und wie lange ein Durchgang dauert */
function played(name, { mood = 0, stage = 1, rounds = 1 } = {}) {
  const audio = recorder();
  noise.close();
  noise.open(audio);
  noise.mood(mood);
  noise.stage(stage);
  fresh(name);
  noise.music(false);
  const { length } = SONGS[name].plan;
  while (noise.peek().beat < length * rounds) noise.perform(noise.peek().next + .001);
  const { next } = noise.peek();
  noise.close();
  return { heard: audio.heard, long: next / rounds };
}
/** So viele Oszillatoren klingen höchstens zugleich */
function crowd(heard) {
  let now = 0, most = 0;
  for (const [, by] of heard.filter(({ kind }) => kind === "Oscillator").flatMap(({ from, until }) => [[from, 1], [until, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1])) most = Math.max(most, now += by);
  return most;
}
const WAYS = name => SONGS[name].build ? SONGS[name].fast ? [{}, { mood: .5 }, { mood: 1 }] : [{ stage: 1 }, { stage: 2 }, { stage: 3 }] : [{}, ...SONGS[name].fast ? [{ mood: 1 }] : []];

const tests = {
  /** Jeder Takt ist voll, und jedes Muster geht in Takten auf */
  bars_add_up() {
    for (const text of source.match(/"[^"\n]* \| [^"\n]*"/g)) {
      const bars = text.slice(1, -1).split("|").map(bar => bar.trim().split(" ").filter(Boolean).length).filter(Boolean);
      assert.ok([6, 8].includes(bars[0]) && bars.every(many => many === bars[0]), `${bars}: ${text}`);
    }
    for (const [name, piece] of Object.entries(PIECES)) for (const [section, part] of partsOf(piece)) {
      const now = { ...piece, ...part };
      for (const steps of [part.tune, part.alt]) if (steps) assert.equal(steps.length, part.chords.length * piece.steps, name + section);
      for (const pattern of [now, ...piece.build || []].flatMap(one => ["bass", "chop", "kick", "snap", "hat", "fill"].map(what => one[what]).filter(Boolean))) assert.equal(pattern.length % piece.steps, 0, `${name}${section}: ${pattern}`);
      for (const voice of [now, ...piece.build || []].flatMap(one => [...one.waves || [], ...one.alto || [], one.comp, one.low]).filter(Boolean)) assert.ok(VOICES[voice], `${name}: ${voice}`);
      assert.ok(!part.alt || now.alto, name);
    }
  },
  tones_stay_in_reach() {
    for (const [name, piece] of Object.entries(PIECES)) for (const [section, part] of partsOf(piece)) for (const { at, from, to } of [...line(part.tune), ...line(part.alt)])
      for (const tone of [from, to]) assert.ok(key(tone) >= LOW && key(tone) + (piece.climb || 0) <= HIGH, `${name}${section}, Schritt ${at}: ${called(tone)}`);
  },
  /** Auf betonten Zeiten ein Ton aus dem Akkord oder einer, der sich sofort in einen auflöst */
  strong_beats_fit() {
    const wrong = [];
    for (const [name, piece] of Object.entries(PIECES)) for (const [section, part] of partsOf(piece)) for (const [voice, steps] of [["tune", part.tune], ["alt", part.alt]]) line(steps).forEach(({ at, from }, i, all) => {
      if (at % (piece.form ? piece.steps / 2 : piece.steps) || fits(chordAt(piece, part, at), from)) return;
      const next = all[(i + 1) % all.length];
      if (Math.abs(key(next.from) - key(from)) > 2 || !fits(chordAt(piece, part, next.at), next.from)) wrong.push(`${name} ${section} ${voice}, Takt ${Math.floor(at / piece.steps) + 1}, Schritt ${at % piece.steps + 1}: ${called(from)} über ${chordAt(piece, part, at).tones.map(called).join(" ")}`);
    });
    assert.deepEqual(wrong, []);
  },
  /** Setzen beide Stimmen zugleich ein, reibt sich nichts, was nicht im Akkord steht */
  voices_agree() {
    const wrong = [];
    for (const [name, piece] of Object.entries(PIECES)) for (const [section, part] of partsOf(piece)) for (const { at, from } of line(part.alt)) for (const other of line(part.tune).filter(one => one.at === at)) {
      const apart = Math.abs(key(from) - key(other.from)) % 12, chord = chordAt(piece, part, at);
      if ([1, 2, 6, 10, 11].includes(apart) && !(fits(chord, from) && fits(chord, other.from))) wrong.push(`${name} ${section}, Takt ${Math.floor(at / piece.steps) + 1}, Schritt ${at % piece.steps + 1}: ${called(from)} gegen ${called(other.from)}`);
    }
    assert.deepEqual(wrong, []);
  },
  /** Dieters Motiv, die Stufen 3 1 5 6 4 2 1 in Dur oder Moll, am Stück und in jeder Tonart */
  the_motif_runs_through() {
    const found = Object.entries(PIECES).filter(([, piece]) => partsOf(piece).some(([, part]) => [part.tune, part.alt].some(steps => {
      const keys = line(steps).map(({ from }) => key(from));
      return keys.concat(keys).some((_, i, all) => /^[34],0,7,[89],5,2,0$/.test(all.slice(i, i + 7).map(one => (one - all[i + 6] + 120) % 12).join()));
    }))).map(([name]) => name);
    assert.deepEqual(Object.keys(PIECES).filter(name => !found.includes(name)), ["waltz", "cha", "tango", "vikings"]);
  },
  few_voices_at_once() {
    for (const name of Object.keys(SONGS)) for (const way of WAYS(name)) for (const hurried of [false, true]) {
      noise.rushed(hurried);
      const { heard } = played(name, { ...way, rounds: 3 });
      assert.ok(crowd(heard) <= MANY, `${name} ${JSON.stringify(way)}: ${crowd(heard)}`);
      assert.ok(heard.every(({ from, until, frequency }) => until > from && until - from < 5 && frequency.events.every(([tone]) => tone > 30)), name);
    }
    noise.rushed(false);
  },
  mood_drives_the_clicker() {
    for (const [name, { fast, climb }] of Object.entries(SONGS)) {
      const [slow, middle, quick] = [0, .5, 1].map(mood => played(name, { mood }).long);
      if (!fast) { assert.ok(Math.abs(slow - quick) < 1e-6, name); continue; }
      assert.ok(slow > middle && middle > quick && Math.abs(slow / quick - fast) < 1e-6, name);
      noise.mood(1);
      assert.ok(climb > 0);
    }
    assert.deepEqual(Object.keys(SONGS).filter(name => SONGS[name].fast), ["spa", "lift", "seventies", "modem"]);
    noise.mood(0);
  },
  /** Jede Stufe legt etwas drauf, und zwar erst am Taktstrich */
  the_march_builds_up() {
    const [one, two, three] = [1, 2, 3].map(stage => played("march", { stage }));
    assert.ok(one.heard.length < two.heard.length && two.heard.length < three.heard.length && one.long > two.long && two.long > three.long);
    const audio = recorder();
    noise.open(audio);
    noise.stage(1);
    fresh("march");
    while (noise.peek().beat < 3) noise.perform(noise.peek().next + .001);
    noise.stage(3);
    const levels = [];
    while (noise.peek().beat < 10) { noise.perform(noise.peek().next + .001); levels.push(noise.peek().level); }
    assert.deepEqual(levels, [1, 1, 1, 1, 1, 3, 3]);
    noise.close();
    for (const [asked, level] of [[0, 1], [7, 3], [NaN, 1], [2, 2]]) { noise.stage(asked); assert.equal(played("march", { stage: asked }).long, played("march", { stage: level }).long); }
    noise.stage(1);
  },
  silence_is_silence() {
    const audio = recorder();
    noise.open(audio);
    noise.music(true, "shanty");
    noise.perform(5);
    const { band, beat } = noise.peek(), { length } = audio.heard;
    audio.currentTime = 4;
    noise.music(true, "shanty");   // spielt schon
    noise.music(true);
    assert.deepEqual([noise.peek().band === band, noise.peek().beat], [true, beat]);
    noise.music(false);
    assert.deepEqual([noise.peek().playing, audio.heard.length, band.gain.events.at(-1)[0]], [0, length, 0]);
    assert.ok(band.gain.events.at(-1)[1] < 4.1 && noise.peek().band !== band);   // auch was schon bestellt war, ist weg
    noise.win();
    const tray = audio.heard.filter(({ kind }) => kind === "Oscillator").at(-1).to.to;
    noise.music(true);   // das nächste Level fängt an, bevor der Tusch zu Ende ist
    assert.equal(tray.gain.events.at(-1)[0], 0);
    noise.music(true, "gibt es nicht");
    assert.equal(noise.peek().song, SONGS.shanty);
    noise.close();
    noise.win();   // ohne Tonausgabe bleibt es still
  },
  /** Bestellt, bevor jemand geklickt hat: Sie fängt an, sobald es darf */
  ordered_before_the_first_click() {
    const audio = recorder(), start = globalThis.setInterval;
    let ticks = 0;
    globalThis.AudioContext = function () { return audio; };
    globalThis.setInterval = tick => { ticks++; tick(); return 0; };
    try {
      noise.music(true, "map");
      assert.equal(ticks, 0);
      noise.open();
      assert.ok(ticks === 1 && noise.peek().song === SONGS.map && audio.heard.length);
      noise.close();
      noise.music(false);
      noise.open();
      assert.equal(ticks, 1);   // abbestellt ist abbestellt
    } finally { globalThis.setInterval = start; delete globalThis.AudioContext; }
  },
  /** Ton aus bricht ab, was schon bestellt war, und eine Fanfare lässt die andere ausreden */
  sounds_make_room() {
    const audio = recorder();
    noise.open(audio);
    noise.music(true, "polka");
    assert.equal(noise.feast(), true);
    const over = Math.max(...audio.heard.map(({ until }) => until)), many = audio.heard.length;
    noise.win();
    assert.ok(Math.min(...audio.heard.slice(many).map(({ from }) => from)) > over - 1.2);
    noise.mute(true);
    assert.equal(noise.feast(), false);
    noise.mute(false);
    for (const odd of [0, -3, .25, undefined]) noise.ping(odd);   // daneben gegriffen ist kein Absturz
  },
  jingles_are_short() {
    for (const [name, least, most] of [["win", 2, 4], ["lose", 2, 4], ["gala", 6, 9]]) {
      const audio = recorder();
      noise.open(audio);
      noise[name]();
      const end = Math.max(...audio.heard.map(({ until }) => until));
      assert.ok(end >= least && end <= most && crowd(audio.heard) <= MANY, `${name}: ${end} s, ${crowd(audio.heard)}`);
      noise.close();
    }
  },
};
for (const [name, test] of Object.entries(tests)) {
  try { test(); } catch (error) { console.log(`${name}: ${error.stack}`); process.exitCode = 1; }
  noise.close();   // sonst spielt die Kapelle nach einem Fehler weiter, und node wartet auf sie
}
